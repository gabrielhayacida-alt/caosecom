import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { URL } from "node:url";
import net from "node:net";
import tls from "node:tls";
import { query } from "./db.mjs";

const PORT = Number(process.env.PORT || 8787);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const PRODUCT_STORE_PATH = resolve("database/products.store.json");
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CART_ABANDONED_AFTER_HOURS = Number(process.env.CART_ABANDONED_AFTER_HOURS || 48);
const CART_AUTOMATION_INTERVAL_MS = Number(process.env.CART_AUTOMATION_INTERVAL_MS || 1000 * 60 * 30);
let memoryProducts = [];
let automationStarted = false;
let automationRunning = false;

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(body));
}

function hashPassword(password) {
  // Temporario para desenvolvimento. Em producao use bcrypt/argon2 no backend real.
  return createHash("sha256").update(String(password)).digest("hex");
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

async function ensureAutomationSchema() {
  await query("alter table carts add column if not exists abandoned_email_sent_at timestamptz");
  await query("alter table carts add column if not exists completed_at timestamptz");
  await query(`
    create table if not exists email_outbox (
      id uuid primary key default gen_random_uuid(),
      recipient text not null,
      subject text not null,
      body text not null,
      status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
      reason text,
      created_at timestamptz not null default now(),
      sent_at timestamptz
    )
  `);
  await query("create index if not exists carts_abandoned_lookup_idx on carts(updated_at, completed_at, abandoned_email_sent_at)");
}

function formatCartEmail(cart) {
  const items = cart.items || [];
  const itemLines = items.map((item) => {
    const quantity = Number(item.quantity || 1);
    const price = Number(item.price_snapshot || 0);
    return `- ${item.product_name}${item.size ? ` (${item.size})` : ""} x${quantity} - \u00a5${Math.round(price * quantity).toLocaleString("ja-JP")}`;
  });
  const total = items.reduce((sum, item) => sum + Number(item.price_snapshot || 0) * Number(item.quantity || 1), 0);

  return {
    subject: "Seu carrinho da CAOS ainda esta esperando por voce",
    body: [
      "Oi, tudo bem?",
      "",
      "Voce deixou estes itens no carrinho ha alguns dias:",
      "",
      ...itemLines,
      "",
      `Total: \u00a5${Math.round(total).toLocaleString("ja-JP")}`,
      "",
      "Para finalizar, volte para a loja e continue o checkout:",
      "http://127.0.0.1:5173/cart",
      "",
      "CAOS",
    ].join("\n"),
  };
}

function createSmtpClient({ host, port, secure }) {
  let socket;
  let buffer = "";

  function connectSocket() {
    return new Promise((resolveConnect, rejectConnect) => {
      socket = secure
        ? tls.connect(port, host, { servername: host }, resolveConnect)
        : net.connect(port, host, resolveConnect);
      socket.setEncoding("utf8");
      socket.on("data", (chunk) => {
        buffer += chunk;
      });
      socket.on("error", rejectConnect);
    });
  }

  async function readResponse() {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const lines = buffer.split(/\r?\n/).filter(Boolean);
      const lastLine = lines[lines.length - 1] || "";
      if (/^\d{3} /.test(lastLine)) {
        const response = buffer;
        buffer = "";
        return response;
      }
      await new Promise((resolveWait) => setTimeout(resolveWait, 30));
    }
    throw new Error("SMTP sem resposta.");
  }

  async function command(line, expected = /^[23]/) {
    socket.write(`${line}\r\n`);
    const response = await readResponse();
    if (!expected.test(response)) {
      throw new Error(`SMTP recusou ${line}: ${response.trim()}`);
    }
    return response;
  }

  async function startTls() {
    await command("STARTTLS");
    socket = tls.connect({ socket, servername: host });
    socket.setEncoding("utf8");
    buffer = "";
    socket.on("data", (chunk) => {
      buffer += chunk;
    });
  }

  return { connectSocket, readResponse, command, startTls, close: () => socket?.end() };
}

async function sendEmail({ to, subject, body }) {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !user || !pass || !from) {
    await query(
      `insert into email_outbox (recipient, subject, body, status, reason)
       values ($1, $2, $3, 'pending', $4)`,
      [to, subject, body, "SMTP nao configurado. Preencha SMTP_HOST, SMTP_USER, SMTP_PASS e SMTP_FROM."],
    );
    return { sent: false, reason: "SMTP nao configurado" };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
  const client = createSmtpClient({ host, port, secure });
  const message = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    body,
  ].join("\r\n");

  try {
    await client.connectSocket();
    await client.readResponse();
    await client.command(`EHLO ${process.env.SMTP_DOMAIN || "localhost"}`);
    if (!secure && String(process.env.SMTP_STARTTLS || "true").toLowerCase() !== "false") {
      await client.startTls();
      await client.command(`EHLO ${process.env.SMTP_DOMAIN || "localhost"}`);
    }
    await client.command("AUTH LOGIN", /^334/);
    await client.command(Buffer.from(user).toString("base64"), /^334/);
    await client.command(Buffer.from(pass).toString("base64"));
    await client.command(`MAIL FROM:<${from}>`);
    await client.command(`RCPT TO:<${to}>`);
    await client.command("DATA", /^354/);
    await client.command(`${message}\r\n.`, /^250/);
    await client.command("QUIT", /^221/);
    await query(
      `insert into email_outbox (recipient, subject, body, status, sent_at)
       values ($1, $2, $3, 'sent', now())`,
      [to, subject, body],
    );
    return { sent: true };
  } catch (error) {
    await query(
      `insert into email_outbox (recipient, subject, body, status, reason)
       values ($1, $2, $3, 'failed', $4)`,
      [to, subject, body, error.message],
    );
    return { sent: false, reason: error.message };
  } finally {
    client.close();
  }
}

async function runAbandonedCartAutomation() {
  if (automationRunning) return;
  automationRunning = true;

  try {
    await ensureAutomationSchema();
    const candidates = await query(
      `select c.*
       from carts c
       where c.email is not null
         and c.completed_at is null
         and c.abandoned_email_sent_at is null
         and c.updated_at <= now() - ($1::text || ' hours')::interval
         and exists (select 1 from cart_items ci where ci.cart_id = c.id)
       order by c.updated_at asc
       limit 20`,
      [String(CART_ABANDONED_AFTER_HOURS)],
    );

    for (const cart of candidates.rows) {
      if (!isValidEmail(cart.email)) continue;
      const items = await query("select * from cart_items where cart_id = $1 order by id asc", [cart.id]);
      const { subject, body } = formatCartEmail({ ...cart, items: items.rows });
      await sendEmail({ to: cart.email, subject, body });
      await query("update carts set abandoned_email_sent_at = now() where id = $1", [cart.id]);
    }
  } finally {
    automationRunning = false;
  }
}

export function startAbandonedCartAutomation() {
  if (automationStarted) return;
  automationStarted = true;
  runAbandonedCartAutomation().catch((error) => console.warn(`Automacao de carrinho falhou: ${error.message}`));
  setInterval(() => {
    runAbandonedCartAutomation().catch((error) => console.warn(`Automacao de carrinho falhou: ${error.message}`));
  }, CART_AUTOMATION_INTERVAL_MS);
}

async function listProducts() {
  const products = await query("select * from products order by created_at desc");
  const productIds = products.rows.map((product) => product.id);

  if (productIds.length === 0) return [];

  const images = await query(
    "select * from product_images where product_id = any($1::uuid[]) order by position asc",
    [productIds],
  );
  const sizes = await query(
    "select * from product_sizes where product_id = any($1::uuid[]) order by size asc",
    [productIds],
  );

  return products.rows.map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description,
    category: product.category,
    color: product.color,
    price: product.price,
    sale_price: product.sale_price,
    status: product.status,
    images: images.rows.filter((image) => image.product_id === product.id),
    sizes: sizes.rows.filter((size) => size.product_id === product.id),
  }));
}

function readFileProducts() {
  if (memoryProducts.length) {
    return memoryProducts;
  }

  try {
    if (!existsSync(PRODUCT_STORE_PATH)) {
      return [];
    }

    const parsed = JSON.parse(readFileSync(PRODUCT_STORE_PATH, "utf8"));
    return Array.isArray(parsed.products) ? parsed.products : [];
  } catch {
    return [];
  }
}

function writeFileProducts(products) {
  memoryProducts = products;

  try {
    mkdirSync(dirname(PRODUCT_STORE_PATH), { recursive: true });
    writeFileSync(PRODUCT_STORE_PATH, JSON.stringify({ products, updatedAt: new Date().toISOString() }, null, 2));
  } catch {
    // Some sandboxed launches cannot write to disk. Memory still keeps every browser synced while this server runs.
  }
}

function apiProductFromStoreProduct(product) {
  const images = Array.isArray(product.images)
    ? product.images.map((image, position) => ({
        id: `${product.id || "product"}-image-${position}`,
        product_id: product.id,
        image_url: typeof image === "string" ? image : image.image_url || image.url,
        image_role: Number(product.hoverImageIndex) === position ? "hover" : position === 0 ? "main" : "gallery",
        position,
      })).filter((image) => image.image_url)
    : [];
  const sizes = String(product.size || "")
    .split(",")
    .map((size) => size.trim())
    .filter(Boolean)
    .map((size) => ({
      id: `${product.id || "product"}-size-${size}`,
      product_id: product.id,
      size,
      stock: Number(product.sizeStock?.[size] || 0),
    }));

  return {
    id: String(product.id || randomUUID()),
    name: product.name,
    description: product.description || "",
    category: product.category || "T-Shirts",
    color: product.color || "",
    price: Number(product.price || 0),
    sale_price: product.salePrice ? Number(product.salePrice) : null,
    status: product.status === "Inativo" || product.status === "inactive" ? "inactive" : "active",
    images,
    sizes,
  };
}

function storeProductFromApiPayload(product, id = "") {
  const productId = id || String(product.id || `local-${Date.now()}`);
  const images = Array.isArray(product.images)
    ? product.images.map((image) => typeof image === "string" ? image : image.image_url || image.url).filter(Boolean)
    : product.image
      ? [product.image]
      : [];
  const sizes = String(product.size || "")
    .split(",")
    .map((size) => size.trim())
    .filter(Boolean);
  const sizeStock = sizes.reduce((stockBySize, size) => {
    stockBySize[size] = Number(product.sizeStock?.[size] || 0);
    return stockBySize;
  }, {});
  const stock = Object.values(sizeStock).reduce((sum, value) => sum + Number(value || 0), 0);
  const rawHoverIndex = Number(product.hoverImageIndex);
  const hoverImageIndex = Number.isInteger(rawHoverIndex) && rawHoverIndex >= 0 && rawHoverIndex < images.length
    ? rawHoverIndex
    : images.length > 1
      ? 1
      : 0;

  return {
    id: productId,
    image: images[0] || "",
    images,
    hoverImage: images[hoverImageIndex] || images[1] || images[0] || "",
    hoverImageIndex,
    name: product.name || "CAOS Product",
    description: product.description || "",
    category: product.category || "T-Shirts",
    size: sizes.length ? sizes.join(", ") : "S, M, L, XL",
    color: product.color || "",
    price: String(product.price || "0"),
    salePrice: product.salePrice || product.sale_price || "",
    stock,
    sizeStock,
    status: product.status === "inactive" || product.status === "Inativo" ? "Inativo" : "Ativo",
  };
}

async function listProductsSafe() {
  try {
    const products = await listProducts();
    if (products.length) {
      writeFileProducts(products.map((product) => storeProductFromApiPayload({
        ...product,
        images: product.images?.map((image) => image.image_url) || [],
        hoverImageIndex: product.images?.findIndex((image) => image.image_role === "hover") ?? 0,
        size: product.sizes?.map((size) => size.size).join(", "),
        sizeStock: product.sizes?.reduce((stockBySize, size) => {
          stockBySize[size.size] = Number(size.stock || 0);
          return stockBySize;
        }, {}),
        salePrice: product.sale_price || "",
      }, product.id)));
    }
    return products;
  } catch {
    return readFileProducts().map(apiProductFromStoreProduct);
  }
}

async function saveProduct(product, id) {
  const isUpdate = Boolean(id);
  const productId = id || randomUUID();
  const sizeList = Array.isArray(product.sizes)
    ? product.sizes
    : String(product.size || "")
      .split(",")
      .map((size) => size.trim())
      .filter(Boolean)
      .map((size) => ({ size, stock: Number(product.sizeStock?.[size] || 0) }));
  const imageList = Array.isArray(product.images) && product.images.length
    ? product.images
    : product.image
      ? [product.image]
      : [];
  const payload = {
    name: product.name,
    description: product.description || "",
    category: product.category || "T-Shirts",
    color: product.color || "",
    price: Number(product.price || 0),
    salePrice: product.salePrice || product.sale_price || null,
    status: product.status === "Inativo" || product.status === "inactive" ? "inactive" : "active",
    images: imageList,
    sizes: sizeList,
  };

  if (!payload.name) {
    const error = new Error("Nome do produto obrigatorio.");
    error.statusCode = 400;
    throw error;
  }

  if (isUpdate) {
    await query(
      `update products
       set name = $1, description = $2, category = $3, color = $4, price = $5, sale_price = $6, status = $7, updated_at = now()
       where id = $8`,
      [payload.name, payload.description, payload.category, payload.color, payload.price, payload.salePrice, payload.status, productId],
    );
    await query("delete from product_images where product_id = $1", [productId]);
    await query("delete from product_sizes where product_id = $1", [productId]);
  } else {
    await query(
      `insert into products (id, name, description, category, color, price, sale_price, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [productId, payload.name, payload.description, payload.category, payload.color, payload.price, payload.salePrice, payload.status],
    );
  }

  for (const [position, image] of payload.images.entries()) {
    const imageUrl = typeof image === "string" ? image : image.image_url || image.url;
    const imageRole = Number(product.hoverImageIndex) === position ? "hover" : position === 0 ? "main" : "gallery";
    if (imageUrl) {
      await query(
        "insert into product_images (product_id, image_url, image_role, position) values ($1, $2, $3, $4)",
        [productId, imageUrl, imageRole, position],
      );
    }
  }

  for (const size of payload.sizes) {
    if (size.size) {
      await query(
        "insert into product_sizes (product_id, size, stock) values ($1, $2, $3)",
        [productId, size.size, Number(size.stock || 0)],
      );
    }
  }

  return (await listProducts()).find((item) => item.id === productId);
}

async function saveProductSafe(product, id) {
  try {
    return await saveProduct(product, UUID_PATTERN.test(String(id || product.id || "")) ? id : "");
  } catch {
    const products = readFileProducts();
    const productId = id || product.id || `local-${Date.now()}`;
    const saved = storeProductFromApiPayload(product, productId);
    const nextProducts = products.some((item) => String(item.id) === String(productId))
      ? products.map((item) => String(item.id) === String(productId) ? saved : item)
      : [saved, ...products];
    writeFileProducts(nextProducts);
    return apiProductFromStoreProduct(saved);
  }
}

async function deleteProductSafe(productId) {
  try {
    if (UUID_PATTERN.test(String(productId))) {
      await query("delete from products where id = $1", [productId]);
      return;
    }
  } catch {
    // Continue with file store fallback.
  }

  writeFileProducts(readFileProducts().filter((product) => String(product.id) !== String(productId)));
}

async function getOrCreateCart(email, customerId = null) {
  const existing = await query(
    `select * from carts
     where completed_at is null
       and (coalesce(customer_id::text, '') = coalesce($1, '') or lower(email) = lower($2))
     order by updated_at desc
     limit 1`,
    [customerId, email || ""],
  );

  if (existing.rows[0]) return existing.rows[0];

  const created = await query(
    "insert into carts (customer_id, email) values ($1, $2) returning *",
    [customerId, email],
  );
  return created.rows[0];
}

async function getCart(email) {
  const customer = email
    ? await query("select id from customers where lower(email) = lower($1)", [email])
    : { rows: [] };
  const cart = await getOrCreateCart(email, customer.rows[0]?.id || null);
  const items = await query("select * from cart_items where cart_id = $1 order by id asc", [cart.id]);
  return { ...cart, items: items.rows };
}

async function syncCart(email, items = []) {
  if (!isValidEmail(email)) {
    const error = new Error("Email valido obrigatorio para salvar o carrinho.");
    error.statusCode = 400;
    throw error;
  }

  const customer = await query("select id from customers where lower(email) = lower($1)", [email]);
  const cart = await getOrCreateCart(email, customer.rows[0]?.id || null);
  await query(
    `update carts
     set email = lower($1), customer_id = coalesce($2, customer_id), updated_at = now(), abandoned_email_sent_at = null
     where id = $3`,
    [email, customer.rows[0]?.id || null, cart.id],
  );
  await query("delete from cart_items where cart_id = $1", [cart.id]);

  for (const item of items) {
    await query(
      `insert into cart_items (cart_id, product_id, product_name, product_image, size, quantity, price_snapshot)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        cart.id,
        UUID_PATTERN.test(String(item.productId || "")) ? item.productId : null,
        item.name,
        item.image || null,
        item.size || null,
        Number(item.quantity || 1),
        Number(item.price || 0),
      ],
    );
  }

  return getCart(email);
}

async function markCartCompleted(email) {
  if (!isValidEmail(email)) return;
  await query(
    `update carts
     set completed_at = now(), updated_at = now()
     where lower(email) = lower($1) and completed_at is null`,
    [email],
  );
}

export async function handleApiRequest(req, res) {
  if (req.method === "OPTIONS") return send(res, 204, {});

  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const path = url.pathname;

    if (req.method === "GET" && path === "/api/products") {
      return send(res, 200, { products: await listProductsSafe() });
    }

    if (req.method === "POST" && path === "/api/products") {
      return send(res, 201, { product: await saveProductSafe(await readJson(req)) });
    }

    const productMatch = path.match(/^\/api\/products\/([^/]+)$/i);
    if (productMatch && req.method === "PUT") {
      return send(res, 200, { product: await saveProductSafe(await readJson(req), productMatch[1]) });
    }

    if (productMatch && req.method === "DELETE") {
      await deleteProductSafe(productMatch[1]);
      return send(res, 200, { ok: true });
    }

    if (req.method === "POST" && path === "/api/account/create") {
      const body = await readJson(req);
      if (!body.email || !body.password) return send(res, 400, { error: "Email e senha obrigatorios." });
      const passwordHash = hashPassword(body.password);
      const customer = await query(
        `insert into customers (email, password_hash, last_login_at)
         values (lower($1), $2, now())
         on conflict (email) do nothing
         returning id, email, status`,
        [body.email, passwordHash],
      );
      if (!customer.rows[0]) return send(res, 409, { error: "Conta ja existe." });
      return send(res, 201, { customer: customer.rows[0], cart: await getCart(body.email) });
    }

    if (req.method === "POST" && path === "/api/account/login") {
      const body = await readJson(req);
      const customer = await query(
        "select id, email, status from customers where lower(email) = lower($1) and password_hash = $2",
        [body.email, hashPassword(body.password || "")],
      );
      if (!customer.rows[0]) return send(res, 401, { error: "Login invalido." });
      await query("update customers set last_login_at = now() where id = $1", [customer.rows[0].id]);
      return send(res, 200, { customer: customer.rows[0], cart: await getCart(body.email) });
    }

    if (req.method === "GET" && path === "/api/cart") {
      return send(res, 200, { cart: await getCart(url.searchParams.get("email")) });
    }

    if (req.method === "POST" && path === "/api/cart/sync") {
      const body = await readJson(req);
      return send(res, 200, { cart: await syncCart(body.email, body.items || []) });
    }

    if (req.method === "POST" && path === "/api/cart/items") {
      const body = await readJson(req);
      const cart = await getCart(body.email);
      await query(
        `insert into cart_items (cart_id, product_id, product_name, product_image, size, quantity, price_snapshot)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (cart_id, product_id, size)
         do update set quantity = cart_items.quantity + excluded.quantity`,
        [cart.id, body.productId || null, body.name, body.image || null, body.size || null, Number(body.quantity || 1), Number(body.price || 0)],
      );
      return send(res, 200, { cart: await getCart(body.email) });
    }

    if (req.method === "POST" && path === "/api/orders") {
      const body = await readJson(req);
      const customer = body.email
        ? await query("select id from customers where lower(email) = lower($1)", [body.email])
        : { rows: [] };
      const orderNumber = `CAOS-${Date.now()}`;
      const order = await query(
        `insert into orders (order_number, customer_id, email, status, subtotal, shipping, discount, total, payment_method, delivery)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         returning *`,
        [
          orderNumber,
          customer.rows[0]?.id || null,
          body.email,
          body.status || "pending",
          Number(body.subtotal || 0),
          Number(body.shipping || 0),
          Number(body.discount || 0),
          Number(body.total || 0),
          body.paymentMethod || "manual",
          JSON.stringify(body.delivery || {}),
        ],
      );

      for (const item of body.items || []) {
        await query(
          `insert into order_items (order_id, product_id, product_name, product_image, size, quantity, price_snapshot)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [
            order.rows[0].id,
            UUID_PATTERN.test(String(item.productId || "")) ? item.productId : null,
            item.name,
            item.image || null,
            item.size || null,
            Number(item.quantity || 1),
            Number(item.price || 0),
          ],
        );
      }

      await markCartCompleted(body.email);
      return send(res, 201, { order: order.rows[0] });
    }

    if (req.method === "GET" && path === "/api/admin/orders") {
      const orders = await query("select * from orders order by created_at desc");
      return send(res, 200, { orders: orders.rows });
    }

    if (req.method === "GET" && path === "/api/admin/customers") {
      const customers = await query("select id, email, status, created_at, last_login_at from customers order by created_at desc");
      return send(res, 200, { customers: customers.rows });
    }

    if (req.method === "POST" && path === "/api/discount") {
      const body = await readJson(req);
      if (!isValidEmail(body.email)) return send(res, 400, { error: "Email valido obrigatorio." });
      const lead = await query(
        `insert into discount_leads (email, coupon_code)
         values (lower($1), 'CAOS10')
         on conflict (email) do update set coupon_code = excluded.coupon_code
         returning *`,
        [body.email],
      );
      return send(res, 200, { coupon: lead.rows[0].coupon_code });
    }

    return send(res, 404, { error: "Rota nao encontrada." });
  } catch (error) {
    return send(res, error.statusCode || 500, { error: error.message || "Erro interno." });
  }
}

startAbandonedCartAutomation();

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = http.createServer(handleApiRequest);

  server.listen(PORT, () => {
    console.log(`CAOS API rodando em http://127.0.0.1:${PORT}`);
  });
}
