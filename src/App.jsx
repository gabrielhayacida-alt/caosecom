import { useEffect, useState } from "react";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";

// Troque este arquivo pela imagem final da logo quando quiser.
// Exemplo: substitua assets/brand-logo-caos.png mantendo o mesmo nome.
import caosLogo from "../assets/brand-logo-caos.png";
import teeClock from "../assets/caos-tee-clock.png";
import teeOrigin from "../assets/caos-tee-origin.png";
import teeOffWhite from "../assets/tee-one.png";
import teeGrey from "../assets/tee-two.png";
import AdminDashboard from "./AdminDashboard.jsx";
import { createApiOrder, fetchApiProducts, saveDiscountLead, syncApiCart } from "./dataApi.js";
import "./admin.css";

// Altere esta data para mudar o countdown do proximo drop.
const NEXT_DROP_DATE = "2026-07-01T21:00:00-03:00";
const PRODUCT_SYNC_INTERVAL_MS = 15000;

const timeUnits = [
  ["days", "DAYS"],
  ["hours", "HOURS"],
  ["minutes", "MIN"],
  ["seconds", "SEC"],
];

const products = [
  {
    id: "origin-of-chaos-boxy-off-white",
    name: "The Origin Of Chaos Boxy Tee",
    price: "7200",
    image: teeOffWhite,
    images: [teeOffWhite, teeOrigin],
    hoverImageIndex: 1,
    description: "Off-white boxy tee with origin artwork.",
    category: "T-Shirts",
    size: "S, M, L, XL",
    color: "Off White",
    stock: 30,
    sizeStock: { S: 7, M: 8, L: 8, XL: 7 },
    status: "Ativo",
  },
  {
    id: "born-in-chaos-tee",
    name: "Born In Chaos Tee",
    price: "9800",
    image: teeClock,
    images: [teeClock, teeGrey],
    hoverImageIndex: 1,
    description: "Oversized black tee with clock artwork.",
    category: "T-Shirts",
    size: "S, M, L, XL",
    color: "Black",
    stock: 42,
    sizeStock: { S: 10, M: 12, L: 12, XL: 8 },
    status: "Ativo",
  },
  {
    id: "origin-of-chaos-tee",
    name: "The Origin Of Chaos Tee",
    price: "10800",
    image: teeOrigin,
    images: [teeOrigin, teeOffWhite],
    hoverImageIndex: 1,
    description: "Black tee with origin artwork.",
    category: "T-Shirts",
    size: "S, M, L, XL",
    color: "Black",
    stock: 28,
    sizeStock: { S: 7, M: 8, L: 8, XL: 5 },
    status: "Ativo",
  },
];

function formatYen(value) {
  const number = Number(String(value || "0").replace(/[^\d.]/g, ""));
  return `\u00a5${Math.round(number).toLocaleString("ja-JP")}`;
}

function normalizeShopProduct(product, index = 0) {
  if (!product || typeof product !== "object") {
    return null;
  }

  const images = Array.isArray(product.images)
    ? product.images.filter(Boolean)
    : product.image
      ? [product.image]
      : [];
  const rawHoverIndex = Number(product.hoverImageIndex);
  const hoverImageIndex = Number.isInteger(rawHoverIndex) && rawHoverIndex >= 0 && rawHoverIndex < images.length
    ? rawHoverIndex
    : images.length > 1
      ? 1
      : 0;
  const sizes = String(product.size || "S, M, L, XL")
    .split(",")
    .map((size) => size.trim())
    .filter(Boolean);
  const existingSizeStock = product.sizeStock && typeof product.sizeStock === "object" ? product.sizeStock : {};
  const hasSizeStock = Object.keys(existingSizeStock).length > 0;
  const fallbackStock = Number(product.stock || 0);
  const sizeStock = sizes.reduce((stockBySize, size) => {
    const index = sizes.indexOf(size);
    const splitStock = Math.floor(fallbackStock / Math.max(sizes.length, 1)) + (index < fallbackStock % Math.max(sizes.length, 1) ? 1 : 0);
    stockBySize[size] = Number(hasSizeStock ? existingSizeStock[size] ?? 0 : splitStock);
    return stockBySize;
  }, {});
  const stock = Object.values(sizeStock).reduce((sum, value) => sum + Number(value || 0), 0);

  return {
    ...product,
    id: product.id ?? `product-${index + 1}`,
    name: product.name || `CAOS Product ${index + 1}`,
    price: product.price || "0",
    image: images[0] || product.image || "",
    images,
    hoverImage: images[hoverImageIndex] || product.hoverImage || images[1] || images[0] || "",
    hoverImageIndex,
    size: sizes.join(", "),
    sizeStock,
    stock,
  };
}

function readStoredProducts() {
  try {
    const value = window.localStorage.getItem("caos-admin-products");
    const parsed = value ? JSON.parse(value) : null;
    const source = Array.isArray(parsed) && parsed.length ? parsed : products;
    return source.map(normalizeShopProduct).filter(Boolean);
  } catch {
    return products.map(normalizeShopProduct).filter(Boolean);
  }
}

function findProductBySlug(productList, slug) {
  if (!slug) {
    return null;
  }

  const productById = productList.find((product) => String(product.id) === slug);
  if (productById) {
    return productById;
  }

  const productIndex = Number(slug) - 1;
  if (Number.isInteger(productIndex) && productIndex >= 0 && productIndex < productList.length) {
    return productList[productIndex];
  }

  return productList[0] || null;
}

function readStoredCart() {
  try {
    const value = window.localStorage.getItem("caos-cart-items");
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readSessionCart(email) {
  const account = readCustomerAccounts().find((item) => item.email === email);
  return account?.cart || readStoredCart();
}

function readCustomerAccounts() {
  try {
    const value = window.localStorage.getItem("caos-customer-accounts");
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCustomerAccounts(accounts) {
  try {
    window.localStorage.setItem("caos-customer-accounts", JSON.stringify(accounts));
  } catch {
    // Prototype-only customer storage. Move this to a backend before launch.
  }
}

async function hashPassword(email, password) {
  const value = `${email.toLowerCase()}:${password}`;

  if (!window.crypto?.subtle) {
    return btoa(value);
  }

  const bytes = new TextEncoder().encode(value);
  const hash = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function writeStoredCart(items) {
  try {
    window.localStorage.setItem("caos-cart-items", JSON.stringify(items));
  } catch {
    // Cart remains visible in the current session if storage is full.
  }
}

function cartApiPayload(items) {
  return items.map((item) => ({
    productId: item.productId,
    name: item.name,
    image: item.image,
    size: item.size,
    quantity: Number(item.quantity || 1),
    price: Number(item.price || 0),
  }));
}

function readStoredAccount() {
  try {
    return window.localStorage.getItem("caos-account-email") || "";
  } catch {
    return "";
  }
}

function writeStoredAccount(email) {
  try {
    if (email) {
      window.localStorage.setItem("caos-account-email", email);
    } else {
      window.localStorage.removeItem("caos-account-email");
    }
  } catch {
    // Future auth can replace this local-only storage with a real customer account provider.
  }
}

function readDiscountEmails() {
  try {
    const value = window.localStorage.getItem("caos-discount-emails");
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readDiscountClaim() {
  try {
    return window.localStorage.getItem("caos-discount-claimed-email") || "";
  } catch {
    return "";
  }
}

function writeDiscountClaim(email) {
  try {
    if (email) {
      window.localStorage.setItem("caos-discount-claimed-email", email);
    }
  } catch {
    // Local-only discount claim marker for this prototype.
  }
}

function writeDiscountEmails(emails) {
  try {
    window.localStorage.setItem("caos-discount-emails", JSON.stringify(emails));
  } catch {
    // Temporary lead capture storage. Connect this to an email tool or backend later.
  }
}

function getTimeLeft() {
  const distance = Math.max(new Date(NEXT_DROP_DATE).getTime() - Date.now(), 0);

  return {
    days: Math.floor(distance / (1000 * 60 * 60 * 24)),
    hours: Math.floor((distance / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((distance / (1000 * 60)) % 60),
    seconds: Math.floor((distance / 1000) % 60),
  };
}

function Countdown() {
  const [timeLeft, setTimeLeft] = useState(getTimeLeft);

  useEffect(() => {
    const timer = window.setInterval(() => setTimeLeft(getTimeLeft()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="grid w-full max-w-xl grid-cols-4">
      {timeUnits.map(([key, label]) => (
        <div
          className="px-3 py-3 text-center sm:px-6 sm:py-4"
          key={key}
        >
          <span className="block text-2xl font-semibold leading-none tracking-none text-black sm:text-4xl">
            {String(timeLeft[key]).padStart(2, "0")}
          </span>
          <span className="mt-2 block text-[0.62rem] font-bold uppercase tracking-[0.18em] text-neutral-500 sm:text-xs">
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}

function EmailSignup({ onSubmit }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setSubmitting] = useState(false);

  async function submitEmail(event) {
    event.preventDefault();
    const nextEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      setError("Enter a valid email");
      setMessage("");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await onSubmit(nextEmail);
      setMessage("You're on the list. Coupon CAOS10 unlocked.");
      setEmail("");
    } catch {
      setError("Could not save your email. Try again.");
      setMessage("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="mt-14 w-full max-w-md sm:mt-16" onSubmit={submitEmail}>
      <div className="grid grid-cols-[1fr_auto] overflow-hidden rounded-full border border-black/15 bg-white">
      <label className="sr-only" htmlFor="drop-email">
        E-mail
      </label>
      <input
        autoComplete="email"
        className="h-12 min-w-0 border-0 bg-white px-6 text-sm font-medium text-black outline-none transition placeholder:text-neutral-400"
        id="drop-email"
        name="email"
        onChange={(event) => setEmail(event.target.value)}
        placeholder="E-mail"
        type="email"
        value={email}
      />
      <button
        aria-label="Send e-mail"
        className="flex h-12 w-14 items-center justify-center bg-transparent text-black transition hover:translate-x-0.5 hover:opacity-55 disabled:cursor-not-allowed disabled:opacity-35"
        disabled={isSubmitting}
        type="submit"
      >
        <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
          <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
        </svg>
      </button>
      </div>
      {error && <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-red-600">{error}</p>}
      {message && <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">{message}</p>}
    </form>
  );
}

function TiltLogo({ pointerX, pointerY }) {
  const smoothX = useSpring(pointerX, { stiffness: 95, damping: 18, mass: 0.5 });
  const smoothY = useSpring(pointerY, { stiffness: 95, damping: 18, mass: 0.5 });

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-14, 14]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [10, -10]);
  const moveX = useTransform(smoothX, [-0.5, 0.5], [-22, 22]);
  const moveY = useTransform(smoothY, [-0.5, 0.5], [-12, 12]);

  return (
    <div
      className="relative mx-auto -mt-20 flex w-full max-w-[430px] items-center justify-center px-16 py-14 [perspective:1250px] sm:-mt-24 sm:max-w-[500px] sm:px-24 sm:py-16"
    >
      <motion.div
        className="absolute inset-x-[18%] top-1/2 h-8 -translate-y-1/2 rounded-full bg-black/[0.06] blur-3xl"
        style={{ x: moveX, y: moveY }}
      />
      <motion.img
        alt="CAOS"
        className="relative z-10 mx-auto block w-full select-none object-contain mix-blend-multiply drop-shadow-[0_18px_22px_rgba(0,0,0,0.09)]"
        draggable="false"
        src={caosLogo}
        style={{
          rotateX,
          rotateY,
          x: moveX,
          y: moveY,
          transformOrigin: "50% 50%",
          transformStyle: "preserve-3d",
        }}
        transition={{ type: "spring", stiffness: 95, damping: 18 }}
        whileHover={{ scale: 1.018 }}
        whileTap={{ scale: 0.99 }}
      />
    </div>
  );
}

function HomePage({ discountClaimed, onDiscountOpen, onDiscountSubmit }) {
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  function handlePagePointerMove(event) {
    pointerX.set(event.clientX / window.innerWidth - 0.5);
    pointerY.set(event.clientY / window.innerHeight - 0.5);
  }

  function resetPageTilt() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <main
      className="relative flex min-h-screen flex-col overflow-hidden bg-white text-black"
      onPointerLeave={resetPageTilt}
      onPointerMove={handlePagePointerMove}
    >
      <a
        className="fixed right-5 top-5 z-20 text-xs font-extrabold uppercase tracking-[0.2em] text-black no-underline transition hover:-translate-y-px hover:opacity-55 sm:right-8 sm:top-8"
        href="/shop"
      >
        Shop
      </a>

      <DiscountButton hidden={discountClaimed} onClick={onDiscountOpen} />

      <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col items-center justify-center px-5 py-24 text-center sm:px-8">
        <motion.div
          className="flex w-full justify-center"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.08, ease: "easeOut" }}
        >
          <TiltLogo pointerX={pointerX} pointerY={pointerY} />
        </motion.div>

        <motion.p
          className="-mt-4 font-['Times_New_Roman',serif] text-sm font-semibold uppercase tracking-[0.22em] text-black sm:mt-0 sm:text-base"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.12, ease: "easeOut" }}
        >
          COMING SOON
        </motion.p>

        <motion.div
          className="mt-10 flex w-full flex-col items-center gap-7 sm:mt-12"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.18, ease: "easeOut" }}
        >
          <Countdown />
          <EmailSignup onSubmit={onDiscountSubmit} />
        </motion.div>
      </section>
    </main>
  );
}

function DiscountButton({ hidden = false, onClick }) {
  if (hidden) {
    return null;
  }

  return (
    <button
      className="fixed bottom-5 left-5 z-30 rounded-full bg-black px-4 py-2 text-[0.62rem] font-black uppercase tracking-[0.04em] text-white shadow-[0_10px_24px_rgba(0,0,0,0.16)] transition hover:-translate-y-px hover:bg-neutral-800 sm:bottom-7 sm:left-7"
      onClick={onClick}
      type="button"
    >
      Get 10% Off
    </button>
  );
}

function ShopHeader({ accountEmail = "", cartCount = 0, onAccountOpen, onCartOpen }) {
  const linkClass =
    "text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-black transition hover:-translate-y-px hover:opacity-55 sm:text-[0.7rem] sm:tracking-[0.18em]";

  return (
    <header className="fixed inset-x-0 top-0 z-20 grid grid-cols-2 items-center gap-x-4 gap-y-3 bg-white/90 px-4 py-4 backdrop-blur sm:grid-cols-[1fr_auto_1fr] sm:px-8 sm:py-6">
      <nav className="order-2 col-span-2 flex items-center justify-center gap-4 sm:order-1 sm:col-span-1 sm:justify-start sm:gap-7" aria-label="Primary navigation">
        <a className={linkClass} href="/">
          Home
        </a>
        <a className={linkClass} href="/shop">
          Catalog
        </a>
        <a className={linkClass} href="/shop#contact">
          Contact
        </a>
      </nav>

      <a className="order-1 flex w-24 items-center justify-start sm:order-2 sm:w-36 sm:justify-center" href="/" aria-label="CAOS Home">
        <img className="block w-full mix-blend-multiply" src={caosLogo} alt="CAOS" />
      </a>

      <nav className="order-1 flex items-center justify-end gap-4 sm:order-3 sm:gap-7" aria-label="Customer navigation">
        <a
          className={linkClass}
          href="/account"
          onClick={(event) => {
            event.preventDefault();
            onAccountOpen?.();
          }}
        >
          Account{accountEmail ? " (Saved)" : ""}
        </a>
        <a
          className={linkClass}
          href="/cart"
          onClick={(event) => {
            event.preventDefault();
            onCartOpen?.();
          }}
        >
          Cart{cartCount ? ` (${cartCount})` : ""}
        </a>
      </nav>
    </header>
  );
}

function ProductCard({ product }) {
  const primaryImage = product.images?.[0] || product.image;
  const hoverImage = product.hoverImage || product.images?.[product.hoverImageIndex] || product.images?.[1] || primaryImage;
  const hasHoverImage = hoverImage && hoverImage !== primaryImage;

  return (
    <motion.article
      className="group min-w-0"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.65, ease: "easeOut" }}
    >
      <a className="block" href={`/shop/${product.id}`} aria-label={`Open ${product.name}`}>
        <div className="relative aspect-[4/5] overflow-hidden bg-neutral-100">
          <img
            className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.025] ${hasHoverImage ? "group-hover:opacity-0" : "group-hover:opacity-90"}`}
            src={primaryImage}
            alt={product.name}
          />
          {hasHoverImage && (
            <img
              className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-500 group-hover:scale-[1.025] group-hover:opacity-100"
              src={hoverImage}
              alt={`${product.name} hover`}
            />
          )}
        </div>
      </a>
      <a className="mt-5 block text-left" href={`/shop/${product.id}`}>
        <div className="text-left">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.12em] text-black">
            {product.name}
          </h2>
          <p className="mt-2 text-xs font-bold uppercase tracking-[0.12em] text-neutral-500">
            {formatYen(product.salePrice || product.price)}
          </p>
        </div>
      </a>
    </motion.article>
  );
}

function ProductDetailPage({ accountEmail, cartCount, onAccountOpen, onAddToCart, onCartOpen, product }) {
  const images = product?.images?.length ? product.images : product?.image ? [product.image] : [];
  const extraImages = images.slice(1);
  const sizes = String(product?.size || "P, M, G, GG, XG, XGG")
    .split(",")
    .map((size) => size.trim())
    .filter(Boolean);
  const sizeStock = product?.sizeStock || {};
  const firstAvailableSize = sizes.find((size) => Number(sizeStock[size] ?? product?.stock ?? 0) > 0) || sizes[0] || "";
  const [selectedSize, setSelectedSize] = useState(firstAvailableSize);
  const selectedSizeStock = Number(sizeStock[selectedSize] ?? product?.stock ?? 0);

  useEffect(() => {
    setSelectedSize(firstAvailableSize);
  }, [product?.id]);

  if (!product) {
    return (
      <main className="min-h-screen bg-white px-5 py-24 text-center text-black">
        <ShopHeader accountEmail={accountEmail} cartCount={cartCount} onAccountOpen={onAccountOpen} onCartOpen={onCartOpen} />
        <p className="mt-24 text-sm font-bold uppercase tracking-[0.16em] text-neutral-500">Product not found</p>
        <a className="mt-6 inline-block text-xs font-extrabold uppercase tracking-[0.18em] hover:opacity-55" href="/shop">Back to shop</a>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white text-black">
      <ShopHeader accountEmail={accountEmail} cartCount={cartCount} onAccountOpen={onAccountOpen} onCartOpen={onCartOpen} />
      <section className="mx-auto grid min-h-screen w-full max-w-6xl gap-8 px-4 pb-16 pt-36 sm:px-8 sm:pt-32 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        <div className="space-y-4">
          <div className="overflow-hidden bg-neutral-100">
            <img className="h-full w-full object-cover" src={images[0]} alt={product.name} />
          </div>
          {extraImages.length > 0 && (
            <div className="space-y-4">
              {extraImages.map((image, index) => (
                <div className="overflow-hidden bg-neutral-100" key={`${image}-${index}`}>
                  <img className="h-full w-full object-cover" src={image} alt={`${product.name} ${index + 2}`} />
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="text-left lg:sticky lg:top-32">
          <a className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-neutral-500 transition hover:text-black" href="/shop">Back to catalog</a>
          <h1 className="mt-8 text-2xl font-black uppercase tracking-[0.04em] text-black sm:text-3xl">{product.name}</h1>
          <p className="mt-5 text-sm font-medium tracking-[0.08em] text-black">{formatYen(product.salePrice || product.price)}</p>

          <div className="mt-9">
            <p className="text-sm lowercase tracking-[0.12em] text-neutral-600">size</p>
            <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-3">
              {sizes.map((size, index) => (
                <button
                  aria-pressed={selectedSize === size}
                  className={`h-11 border text-xs font-medium uppercase tracking-[0.14em] transition ${Number(sizeStock[size] ?? product.stock ?? 0) <= 0 ? "cursor-not-allowed border-black/10 bg-neutral-50 text-neutral-300 line-through" : selectedSize === size ? "border-black bg-black text-white" : "border-black/15 bg-white text-black hover:border-black hover:bg-black hover:text-white"}`}
                  disabled={Number(sizeStock[size] ?? product.stock ?? 0) <= 0}
                  key={size}
                  onClick={() => setSelectedSize(size)}
                  type="button"
                >
                  {size}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-neutral-500">
              {selectedSizeStock > 0 ? `${selectedSizeStock} in stock` : "Out of stock"}
            </p>
          </div>

          <button
            className="mt-9 w-full bg-neutral-900 px-6 py-5 text-sm font-medium uppercase tracking-[0.16em] text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!selectedSize || selectedSizeStock <= 0}
            onClick={() => onAddToCart(product, selectedSize)}
            type="button"
          >
            Add to cart
          </button>
        </div>
      </section>
    </main>
  );
}

function ContactSection() {
  return (
    <section
      className="mt-24 border-t border-black/10 pt-12 text-left sm:mt-32 sm:pt-16"
      id="contact"
      aria-label="Contact"
    >
      <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr]">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-neutral-500">
            Contact
          </p>
          <h2 className="mt-5 text-3xl font-black uppercase tracking-[0.04em] text-black sm:text-5xl">
            Talk to CAOS
          </h2>
          <p className="mt-5 max-w-md text-sm leading-7 tracking-[0.04em] text-neutral-500">
            For orders, drops, sizing and collaboration inquiries.
          </p>

          <div className="mt-10 space-y-5 text-sm font-bold uppercase tracking-[0.12em]">
            <a className="block transition hover:opacity-55" href="mailto:contact@caos.com">
              contact@caos.com
            </a>
            <div className="flex flex-wrap gap-6">
              <a className="transition hover:opacity-55" href="https://instagram.com/" target="_blank" rel="noreferrer">
                Instagram
              </a>
              <a className="transition hover:opacity-55" href="https://www.tiktok.com/" target="_blank" rel="noreferrer">
                TikTok
              </a>
            </div>
          </div>
        </div>

        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            event.currentTarget.reset();
          }}
        >
          <input
            className="h-14 border border-black/15 bg-white px-5 text-sm outline-none transition placeholder:text-neutral-400 focus:border-black"
            name="name"
            placeholder="Name"
            type="text"
          />
          <input
            className="h-14 border border-black/15 bg-white px-5 text-sm outline-none transition placeholder:text-neutral-400 focus:border-black"
            name="email"
            placeholder="E-mail"
            type="email"
          />
          <textarea
            className="min-h-36 resize-none border border-black/15 bg-white px-5 py-4 text-sm outline-none transition placeholder:text-neutral-400 focus:border-black"
            name="message"
            placeholder="Message"
          />
          <button
            className="mt-2 bg-black px-6 py-5 text-xs font-bold uppercase tracking-[0.18em] text-white transition hover:bg-neutral-800"
            type="submit"
          >
            Send Message
          </button>
        </form>
      </div>
    </section>
  );
}

function ShopPage({ accountEmail, cartCount, discountClaimed, onAccountOpen, onCartOpen, onDiscountOpen, shopProducts }) {
  return (
    <main className="min-h-screen bg-white text-black">
      <ShopHeader accountEmail={accountEmail} cartCount={cartCount} onAccountOpen={onAccountOpen} onCartOpen={onCartOpen} />
      <DiscountButton hidden={discountClaimed} onClick={onDiscountOpen} />

      <motion.section
        className="mx-auto flex min-h-screen w-full max-w-7xl flex-col justify-center px-4 pb-20 pt-40 sm:px-8 sm:pt-32 lg:pt-36"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
          {shopProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        <ContactSection />
      </motion.section>
    </main>
  );
}

function CloseButton({ label = "Close", onClick }) {
  return (
    <button
      aria-label={label}
      className="grid h-10 w-10 place-items-center text-3xl leading-none text-black transition hover:opacity-45"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick?.();
      }}
      type="button"
    >
      x
    </button>
  );
}

function AccountModal({ accountEmail, isOpen, onClose, onCreateAccount, onLogin, onLogout }) {
  const [mode, setMode] = useState("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setLoginEmail(accountEmail);
      setLoginPassword("");
      setCreateEmail("");
      setCreatePassword("");
      setConfirmPassword("");
      setMessage("");
      setError("");
    }
  }, [accountEmail, isOpen]);

  function resetFeedback() {
    setError("");
    setMessage("");
  }

  async function submitLogin(event) {
    event.preventDefault();
    const email = loginEmail.trim().toLowerCase();

    if (!email || !loginPassword) {
      setError("Fill email and password");
      setMessage("");
      return;
    }

    const passwordHash = await hashPassword(email, loginPassword);
    const result = onLogin(email, passwordHash);

    if (!result.ok) {
      setError(result.message);
      setMessage("");
      return;
    }

    setError("");
    setMessage("Logged in");
    setLoginPassword("");
  }

  async function submitCreateAccount(event) {
    event.preventDefault();
    const email = createEmail.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid email");
      setMessage("");
      return;
    }

    if (!createPassword || !confirmPassword) {
      setError("Fill password and confirmation");
      setMessage("");
      return;
    }

    if (createPassword !== confirmPassword) {
      setError("Passwords do not match");
      setMessage("");
      return;
    }

    if (createPassword.length < 6) {
      setError("Password must have at least 6 characters");
      setMessage("");
      return;
    }

    const passwordHash = await hashPassword(email, createPassword);
    const result = onCreateAccount(email, passwordHash);

    if (!result.ok) {
      setError(result.message);
      setMessage("");
      return;
    }

    setError("");
    setMessage("Account created");
    setCreatePassword("");
    setConfirmPassword("");
  }

  function logout() {
    onLogout();
    setMessage("Logged out");
    setError("");
    setMode("login");
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/20 p-5 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              onClose();
            }
          }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <motion.div
            className="max-h-[92vh] w-full max-w-md overflow-auto bg-white p-5 text-black shadow-[0_24px_90px_rgba(0,0,0,0.12)] sm:p-8"
            initial={{ y: 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 18, opacity: 0 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
          >
            <div className="flex items-start justify-between gap-6">
              <div>
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-neutral-500">Account</p>
                <h2 className="mt-3 text-2xl font-black uppercase tracking-[0.06em]">Customer access</h2>
              </div>
              <CloseButton label="Close account" onClick={onClose} />
            </div>

            {accountEmail && (
              <div className="mt-6 border border-black/10 p-4">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-neutral-500">Logged in</p>
                <p className="mt-2 break-all text-sm font-bold tracking-[0.08em] text-black">{accountEmail}</p>
                <button className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-neutral-500 transition hover:text-black" onClick={logout} type="button">
                  Logout
                </button>
              </div>
            )}

            <div className="mt-7 grid grid-cols-2 border border-black/10">
              {["login", "create"].map((item) => (
                <button
                  className={`h-12 text-xs font-bold uppercase tracking-[0.16em] transition ${mode === item ? "bg-black text-white" : "bg-white text-black hover:bg-neutral-50"}`}
                  key={item}
                  onClick={() => {
                    setMode(item);
                    resetFeedback();
                  }}
                  type="button"
                >
                  {item === "login" ? "Login" : "Create Account"}
                </button>
              ))}
            </div>

            {mode === "login" ? (
              <form className="mt-7" onSubmit={submitLogin}>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">E-mail</span>
                  <input
                    autoComplete="email"
                    className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black"
                    onChange={(event) => setLoginEmail(event.target.value)}
                    placeholder="you@email.com"
                    type="email"
                    value={loginEmail}
                  />
                </label>
                <label className="mt-5 block">
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">Password</span>
                  <input
                    autoComplete="current-password"
                    className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black"
                    onChange={(event) => setLoginPassword(event.target.value)}
                    placeholder="password"
                    type="password"
                    value={loginPassword}
                  />
                </label>
                <button className="mt-8 w-full bg-black px-6 py-4 text-xs font-bold uppercase tracking-[0.16em] text-white transition hover:bg-neutral-800" type="submit">
                  Login
                </button>
              </form>
            ) : (
              <form className="mt-7" onSubmit={submitCreateAccount}>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">E-mail</span>
                  <input
                    autoComplete="email"
                    className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black"
                    onChange={(event) => setCreateEmail(event.target.value)}
                    placeholder="you@email.com"
                    type="email"
                    value={createEmail}
                  />
                </label>
                <label className="mt-5 block">
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">Password</span>
                  <input
                    autoComplete="new-password"
                    className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black"
                    onChange={(event) => setCreatePassword(event.target.value)}
                    placeholder="minimum 6 characters"
                    type="password"
                    value={createPassword}
                  />
                </label>
                <label className="mt-5 block">
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">Confirm password</span>
                  <input
                    autoComplete="new-password"
                    className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black"
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="repeat password"
                    type="password"
                    value={confirmPassword}
                  />
                </label>
                <button className="mt-8 w-full bg-black px-6 py-4 text-xs font-bold uppercase tracking-[0.16em] text-white transition hover:bg-neutral-800" type="submit">
                  Create Account
                </button>
              </form>
            )}

            {error && <p className="mt-4 text-xs font-bold uppercase tracking-[0.12em] text-red-600">{error}</p>}
            {message && <p className="mt-4 text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">{message}</p>}

            <p className="mt-6 text-[0.66rem] font-bold uppercase leading-5 tracking-[0.14em] text-neutral-400">
              Prototype only. LocalStorage is temporary and should be replaced with Supabase, Firebase, Shopify Customer Accounts, or a real backend before launch.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function DiscountModal({ isOpen, onClose, onSubmit }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [couponVisible, setCouponVisible] = useState(false);
  const [isSubmitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMessage("");
      setError("");
      setCouponVisible(false);
      setSubmitting(false);
    }
  }, [isOpen]);

  async function submitDiscount(event) {
    event.preventDefault();
    const nextEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      setError("Enter a valid email");
      setMessage("");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await onSubmit(nextEmail);
      setMessage("Coupon unlocked");
      setCouponVisible(true);
      setEmail("");
    } catch {
      setError("Could not save your email. Try again.");
      setMessage("");
      setCouponVisible(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/20 p-5 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              onClose();
            }
          }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <motion.form
            className="max-h-[92vh] w-full max-w-md overflow-auto bg-white p-5 text-black shadow-[0_24px_90px_rgba(0,0,0,0.12)] sm:p-8"
            initial={{ y: 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 18, opacity: 0 }}
            onSubmit={submitDiscount}
            transition={{ duration: 0.24, ease: "easeOut" }}
          >
            <div className="flex items-start justify-between gap-6">
              <div>
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-neutral-500">CAOS</p>
                <h2 className="mt-3 text-2xl font-black uppercase tracking-[0.06em]">Get 10% Off</h2>
              </div>
              <CloseButton label="Close discount popup" onClick={onClose} />
            </div>

            <p className="mt-6 text-sm leading-6 text-neutral-600">
              Enter your email and unlock your discount coupon now.
            </p>

            <label className="mt-7 block">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">E-mail</span>
              <input
                autoComplete="email"
                className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@email.com"
                type="email"
                value={email}
              />
            </label>

            {error && <p className="mt-4 text-xs font-bold uppercase tracking-[0.12em] text-red-600">{error}</p>}
            {message && <p className="mt-4 text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">{message}</p>}
            {couponVisible && (
              <div className="mt-6 border border-black p-5 text-center">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-neutral-500">Your coupon</p>
                <p className="mt-3 text-3xl font-black uppercase tracking-[0.16em]">CAOS10</p>
                <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-neutral-500">Use it at checkout for 10% off</p>
              </div>
            )}

            <button className="mt-8 w-full bg-black px-6 py-4 text-xs font-bold uppercase tracking-[0.16em] text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40" disabled={isSubmitting} type="submit">
              {isSubmitting ? "Saving" : "Unlock coupon"}
            </button>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CheckoutModal({ cartItems, discountClaimed = false, initialEmail = "", isOpen, onClose, onPlaceOrder }) {
  const subtotal = cartItems.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
  const shipping = cartItems.length ? 900 : 0;
  const [couponCode, setCouponCode] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);
  const discount = couponApplied ? Math.round(subtotal * 0.1) : 0;
  const total = Math.max(subtotal + shipping - discount, 0);
  const [form, setForm] = useState({
    email: initialEmail,
    fullName: "",
    phone: "",
    zip: "",
    street: "",
    number: "",
    complement: "",
    city: "",
    state: "",
    payment: "Pix",
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (isOpen) {
      setForm((current) => ({ ...current, email: initialEmail }));
      setCouponApplied(false);
      setCouponCode("");
      setError("");
      setMessage("");
    }
  }, [initialEmail, isOpen]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function applyCoupon() {
    if (couponCode.trim().toUpperCase() !== "CAOS10") {
      setError("Invalid coupon");
      return;
    }

    if (!discountClaimed) {
      setError("Unlock this coupon with Get 10% Off first");
      return;
    }

    setCouponApplied(true);
    setError("");
  }

  function placeOrder(event) {
    event.preventDefault();

    if (!cartItems.length) {
      setError("Your cart is empty");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Enter a valid email");
      return;
    }

    if (!form.fullName.trim() || !form.phone.trim() || !form.zip.trim() || !form.street.trim() || !form.number.trim() || !form.city.trim() || !form.state.trim()) {
      setError("Fill all delivery fields");
      return;
    }

    onPlaceOrder({
      contact: { email: form.email.trim().toLowerCase() },
      delivery: {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        zip: form.zip.trim(),
        street: form.street.trim(),
        number: form.number.trim(),
        complement: form.complement.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
      },
      payment: form.payment,
      subtotal,
      shipping,
      discount,
      total,
    });

    setError("");
    setMessage("Order placed");
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 overflow-auto bg-white text-black"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <form className="mx-auto grid min-h-screen w-full max-w-7xl gap-8 px-4 py-6 sm:px-8 lg:grid-cols-[1fr_420px] lg:gap-10 lg:py-12" onSubmit={placeOrder}>
            <section className="pb-10">
              <div className="flex items-start justify-between gap-6">
                <div>
                  <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-neutral-500">CAOS Checkout</p>
                  <h1 className="mt-3 text-3xl font-black uppercase tracking-[0.05em]">Checkout</h1>
                </div>
                <CloseButton label="Close checkout" onClick={onClose} />
              </div>

              <div className="mt-9 grid grid-cols-2 gap-2 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-neutral-500 sm:grid-cols-4">
                {["Cart", "Contact", "Delivery", "Payment"].map((step) => (
                  <span className="border border-black/10 px-3 py-3 text-center" key={step}>{step}</span>
                ))}
              </div>

              <div className="mt-10 space-y-10">
                <section>
                  <h2 className="text-sm font-black uppercase tracking-[0.16em]">Contact</h2>
                  <label className="mt-4 block">
                    <span className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">E-mail</span>
                    <input className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black" autoComplete="email" onChange={(event) => update("email", event.target.value)} placeholder="you@email.com" type="email" value={form.email} />
                  </label>
                </section>

                <section>
                  <h2 className="text-sm font-black uppercase tracking-[0.16em]">Delivery</h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <input className="h-12 border border-black/15 px-4 text-sm outline-none focus:border-black" onChange={(event) => update("fullName", event.target.value)} placeholder="Full name" value={form.fullName} />
                    <input className="h-12 border border-black/15 px-4 text-sm outline-none focus:border-black" onChange={(event) => update("phone", event.target.value)} placeholder="Phone" value={form.phone} />
                    <input className="h-12 border border-black/15 px-4 text-sm outline-none focus:border-black" onChange={(event) => update("zip", event.target.value)} placeholder="ZIP / CEP" value={form.zip} />
                    <input className="h-12 border border-black/15 px-4 text-sm outline-none focus:border-black" onChange={(event) => update("street", event.target.value)} placeholder="Street" value={form.street} />
                    <input className="h-12 border border-black/15 px-4 text-sm outline-none focus:border-black" onChange={(event) => update("number", event.target.value)} placeholder="Number" value={form.number} />
                    <input className="h-12 border border-black/15 px-4 text-sm outline-none focus:border-black" onChange={(event) => update("complement", event.target.value)} placeholder="Complement" value={form.complement} />
                    <input className="h-12 border border-black/15 px-4 text-sm outline-none focus:border-black" onChange={(event) => update("city", event.target.value)} placeholder="City" value={form.city} />
                    <input className="h-12 border border-black/15 px-4 text-sm outline-none focus:border-black" onChange={(event) => update("state", event.target.value)} placeholder="State" value={form.state} />
                  </div>
                </section>

                <section>
                  <h2 className="text-sm font-black uppercase tracking-[0.16em]">Payment method</h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    {["Pix", "Credit card", "Boleto"].map((payment) => (
                      <button className={`h-12 border text-xs font-bold uppercase tracking-[0.14em] transition ${form.payment === payment ? "border-black bg-black text-white" : "border-black/15 bg-white text-black hover:border-black"}`} key={payment} onClick={() => update("payment", payment)} type="button">
                        {payment}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-neutral-500">Visual prototype only. No payment is charged yet.</p>
                </section>

                <section>
                  <h2 className="text-sm font-black uppercase tracking-[0.16em]">Coupon</h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
                    <input className="h-12 border border-black/15 px-4 text-sm uppercase outline-none focus:border-black" onChange={(event) => setCouponCode(event.target.value)} placeholder="CAOS10" value={couponCode} />
                    <button className="h-12 border border-black px-6 text-xs font-bold uppercase tracking-[0.14em] transition hover:bg-black hover:text-white" onClick={applyCoupon} type="button">
                      Apply
                    </button>
                  </div>
                  {couponApplied && <p className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">10% discount applied</p>}
                </section>
              </div>
            </section>

            <aside className="order-first h-fit border border-black/10 p-4 sm:p-5 lg:order-none lg:sticky lg:top-8">
              <h2 className="text-sm font-black uppercase tracking-[0.16em]">Order review</h2>
              <div className="mt-6 space-y-5">
                {cartItems.map((item) => (
                  <div className="grid grid-cols-[72px_1fr] gap-4" key={item.cartId}>
                    <img className="aspect-square w-full object-cover" src={item.image} alt={item.name} />
                    <div>
                      <p className="text-xs font-black uppercase leading-5 tracking-[0.12em]">{item.name}</p>
                      <p className="mt-2 text-xs text-neutral-500">Size: {item.size || "-"} / Qty: {item.quantity || 1}</p>
                      <p className="mt-2 text-xs font-bold">{formatYen(Number(item.price || 0) * Number(item.quantity || 1))}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-8 space-y-3 border-t border-black/10 pt-5 text-sm">
                <p className="flex justify-between"><span>Subtotal</span><span>{formatYen(subtotal)}</span></p>
                <p className="flex justify-between"><span>Shipping</span><span>{formatYen(shipping)}</span></p>
                <p className="flex justify-between"><span>Discount</span><span>-{formatYen(discount)}</span></p>
                <p className="flex justify-between border-t border-black/10 pt-4 font-black uppercase tracking-[0.12em]"><span>Total</span><span>{formatYen(total)}</span></p>
              </div>

              {error && <p className="mt-5 text-xs font-bold uppercase tracking-[0.12em] text-red-600">{error}</p>}
              {message && <p className="mt-5 text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">{message}</p>}

              <button className="mt-6 w-full bg-black px-6 py-5 text-xs font-bold uppercase tracking-[0.16em] text-white transition hover:bg-neutral-800" type="submit">
                Place Order
              </button>
            </aside>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CartPopup({ accountEmail = "", cartItems, isOpen, onCheckout, onClose, onQuantityChange, onRemove }) {
  const latestItem = cartItems[0];
  const total = cartItems.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
  const [checkoutEmail, setCheckoutEmail] = useState(accountEmail);

  useEffect(() => {
    if (isOpen) {
      setCheckoutEmail(accountEmail);
    }
  }, [accountEmail, isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          className="fixed inset-0 z-50 flex h-screen w-full flex-col bg-white p-5 text-black shadow-[-20px_0_80px_rgba(0,0,0,0.08)] sm:inset-y-0 sm:left-auto sm:right-0 sm:max-w-[520px] sm:border-l sm:border-black/10 sm:p-10"
          initial={{ x: "100%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "100%", opacity: 0 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
        >
          <div className="flex items-center justify-between gap-6">
            <p className="text-sm tracking-[0.08em] text-neutral-700">
              <span className="mr-3 text-xl leading-none">{"\u2713"}</span>
              {latestItem ? "Item added to cart" : "Cart"}
            </p>
            <button
              aria-label="Close cart"
              className="grid h-10 w-10 place-items-center text-black transition hover:opacity-45"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onClose();
              }}
              type="button"
            >
              <svg aria-hidden="true" className="h-8 w-8" fill="none" viewBox="0 0 24 24">
                <path d="m5 5 14 14M19 5 5 19" stroke="currentColor" strokeLinecap="round" strokeWidth="1.2" />
              </svg>
            </button>
          </div>

          <div className="mt-10 flex-1 overflow-auto">
            {cartItems.length ? (
              <div className="space-y-6">
                {cartItems.map((item) => (
                  <div className="grid grid-cols-[68px_1fr] gap-4 sm:grid-cols-[76px_1fr_auto] sm:gap-5" key={item.cartId}>
                    <div className="aspect-square overflow-hidden bg-neutral-100">
                      <img className="h-full w-full object-cover" src={item.image} alt={item.name} />
                    </div>
                    <div>
                      <h2 className="text-lg font-black uppercase leading-tight tracking-[0.08em]">{item.name}</h2>
                      <p className="mt-3 text-sm tracking-[0.08em] text-neutral-600">Size: {item.size || "-"}</p>
                      <p className="mt-2 text-xs font-bold uppercase tracking-[0.14em] text-neutral-500">{formatYen(item.price)}</p>
                      <div className="mt-4 inline-grid grid-cols-[36px_44px_36px] border border-black/10 text-center">
                        <button className="h-9 text-sm transition hover:bg-neutral-100" onClick={() => onQuantityChange(item.cartId, Math.max(1, Number(item.quantity || 1) - 1))} type="button">-</button>
                        <span className="grid h-9 place-items-center border-x border-black/10 text-xs font-bold">{item.quantity || 1}</span>
                        <button className="h-9 text-sm transition hover:bg-neutral-100" onClick={() => onQuantityChange(item.cartId, Number(item.quantity || 1) + 1)} type="button">+</button>
                      </div>
                    </div>
                    <button
                      className="col-span-2 justify-self-start text-xs font-bold uppercase tracking-[0.14em] text-neutral-400 transition hover:text-black sm:col-span-1 sm:self-start"
                      onClick={() => onRemove(item.cartId)}
                      type="button"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid min-h-60 place-items-center text-center">
                <p className="text-sm font-bold uppercase tracking-[0.16em] text-neutral-500">Your cart is empty</p>
              </div>
            )}
          </div>

          <div className="border-t border-black/10 pt-6">
            <label className="mb-5 block">
              <span className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-neutral-500">Checkout email</span>
              <input
                autoComplete="email"
                className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black"
                onChange={(event) => setCheckoutEmail(event.target.value)}
                placeholder="you@email.com"
                type="email"
                value={checkoutEmail}
              />
            </label>
            {cartItems.length > 0 && (
              <div className="mb-5 flex items-center justify-between text-sm font-bold uppercase tracking-[0.14em]">
                <span>Total</span>
                <span>{formatYen(total)}</span>
              </div>
            )}
            <button
              className="w-full bg-neutral-900 px-6 py-5 text-sm font-medium tracking-[0.14em] text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!cartItems.length}
              onClick={() => onCheckout(checkoutEmail)}
              type="button"
            >
              Checkout
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function AdminGate() {
  const adminPassword = import.meta.env.VITE_ADMIN_PASSWORD || "caos-admin";
  const [isUnlocked, setUnlocked] = useState(() => {
    try {
      return window.sessionStorage.getItem("caos-admin-unlocked") === "true";
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function submitAdminPassword(event) {
    event.preventDefault();

    if (password !== adminPassword) {
      setError("Senha incorreta");
      return;
    }

    try {
      window.sessionStorage.setItem("caos-admin-unlocked", "true");
    } catch {
      // Session-only gate still unlocks for this render.
    }

    setUnlocked(true);
    setPassword("");
    setError("");
  }

  if (isUnlocked) {
    return <AdminDashboard />;
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f6f5f2] px-5 text-black">
      <form className="w-full max-w-sm bg-white p-6 shadow-[0_18px_60px_rgba(0,0,0,0.06)]" onSubmit={submitAdminPassword}>
        <img className="mb-8 w-28 mix-blend-multiply" src={caosLogo} alt="CAOS" />
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-500">Admin</p>
        <h1 className="mt-3 text-2xl font-black uppercase tracking-[0.08em]">Acesso restrito</h1>
        <label className="mt-8 block">
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">Senha</span>
          <input
            autoComplete="current-password"
            className="mt-3 h-12 w-full border border-black/15 bg-white px-4 text-sm outline-none transition focus:border-black"
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            value={password}
          />
        </label>
        {error && <p className="mt-4 text-xs font-bold uppercase tracking-[0.12em] text-red-600">{error}</p>}
        <button className="mt-7 w-full bg-black px-5 py-4 text-xs font-bold uppercase tracking-[0.16em] text-white transition hover:bg-neutral-800" type="submit">
          Entrar
        </button>
      </form>
    </main>
  );
}

export default function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [storeProducts, setStoreProducts] = useState(readStoredProducts);
  const [accountEmail, setAccountEmail] = useState(readStoredAccount);
  const [customerAccounts, setCustomerAccounts] = useState(readCustomerAccounts);
  const [isAccountOpen, setAccountOpen] = useState(() => window.location.pathname.startsWith("/account"));
  const [isDiscountOpen, setDiscountOpen] = useState(false);
  const [discountEmails, setDiscountEmails] = useState(readDiscountEmails);
  const [discountClaimEmail, setDiscountClaimEmail] = useState(readDiscountClaim);
  const [cartItems, setCartItems] = useState(() => readSessionCart(readStoredAccount()));
  const [isCartOpen, setCartOpen] = useState(() => window.location.pathname.startsWith("/cart"));
  const [isCheckoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutEmail, setCheckoutEmail] = useState(accountEmail);
  const currentPage = path.startsWith("/admin") ? "admin" : path.startsWith("/shop") || path.startsWith("/cart") || path.startsWith("/account") ? "shop" : "home";
  const productSlug = path.startsWith("/shop/") ? decodeURIComponent(path.replace("/shop/", "")) : "";
  const detailProduct = findProductBySlug(storeProducts, productSlug);
  const cartCount = cartItems.reduce((sum, item) => sum + Number(item.quantity || 1), 0);

  useEffect(() => {
    let cancelled = false;
    let lastProductStorageValue = "";

    async function syncProducts() {
      try {
        const apiProducts = await fetchApiProducts();
        if (!cancelled && apiProducts.length) {
          setStoreProducts(apiProducts.map(normalizeShopProduct).filter(Boolean));
          window.localStorage.setItem("caos-admin-products", JSON.stringify(apiProducts));
          return;
        }
      } catch {
        // If the database/API is offline, keep using the browser fallback.
      }

      const productStorageValue = window.localStorage.getItem("caos-admin-products") || "";
      if (productStorageValue === lastProductStorageValue && lastProductStorageValue) {
        return;
      }

      lastProductStorageValue = productStorageValue;
      if (!cancelled) {
        setStoreProducts(readStoredProducts());
      }
    }

    function syncProductsWhenVisible() {
      if (!document.hidden) {
        syncProducts();
      }
    }

    syncProducts();
    const syncTimer = window.setInterval(syncProducts, PRODUCT_SYNC_INTERVAL_MS);
    window.addEventListener("storage", syncProducts);
    window.addEventListener("focus", syncProducts);
    window.addEventListener("pageshow", syncProducts);
    window.addEventListener("caos-products-updated", syncProducts);
    document.addEventListener("visibilitychange", syncProductsWhenVisible);

    return () => {
      cancelled = true;
      window.clearInterval(syncTimer);
      window.removeEventListener("storage", syncProducts);
      window.removeEventListener("focus", syncProducts);
      window.removeEventListener("pageshow", syncProducts);
      window.removeEventListener("caos-products-updated", syncProducts);
      document.removeEventListener("visibilitychange", syncProductsWhenVisible);
    };
  }, []);

  useEffect(() => {
    writeStoredCart(cartItems);
  }, [cartItems]);

  useEffect(() => {
    writeStoredAccount(accountEmail);
  }, [accountEmail]);

  useEffect(() => {
    writeCustomerAccounts(customerAccounts);
  }, [customerAccounts]);

  useEffect(() => {
    writeDiscountEmails(discountEmails);
  }, [discountEmails]);

  useEffect(() => {
    writeDiscountClaim(discountClaimEmail);
  }, [discountClaimEmail]);

  useEffect(() => {
    if (!accountEmail) {
      return;
    }

    setCustomerAccounts((current) => current.map((account) => (
      account.email === accountEmail ? { ...account, cart: cartItems, lastSeenAt: new Date().toISOString() } : account
    )));
  }, [accountEmail, cartItems]);

  useEffect(() => {
    if (!accountEmail || !cartItems.length) {
      return;
    }

    const syncTimer = window.setTimeout(() => {
      syncApiCart(accountEmail, cartApiPayload(cartItems)).catch(() => {
        // The browser cart still works if the local API is offline.
      });
    }, 500);

    return () => window.clearTimeout(syncTimer);
  }, [accountEmail, cartItems]);

  function addToCart(product, size) {
    const images = product.images?.length ? product.images : product.image ? [product.image] : [];
    const cartItem = {
      cartId: `${product.id}-${size || "one-size"}-${Date.now()}`,
      productId: product.id,
      name: product.name,
      price: product.salePrice || product.price,
      image: images[0] || product.image,
      size,
      quantity: 1,
    };

    setCartItems((current) => [cartItem, ...current]);
    setCartOpen(true);
  }

  function removeFromCart(cartId) {
    setCartItems((current) => current.filter((item) => item.cartId !== cartId));
  }

  function updateCartQuantity(cartId, quantity) {
    setCartItems((current) => current.map((item) => (
      item.cartId === cartId ? { ...item, quantity } : item
    )));
  }

  function loginAccount(email, passwordHash) {
    const existing = customerAccounts.find((account) => account.email === email);

    if (!existing) {
      return { ok: false, message: "Account not found" };
    }

    if (existing.passwordHash !== passwordHash) {
      return { ok: false, message: "Wrong password for this email" };
    }

    setCartItems(existing.cart || []);
    setAccountEmail(email);
    setCustomerAccounts((current) => current.map((account) => (
      account.email === email ? { ...account, lastLoginAt: new Date().toISOString() } : account
    )));

    return { ok: true };
  }

  function createAccount(email, passwordHash) {
    const existing = customerAccounts.find((account) => account.email === email);

    if (existing) {
      return { ok: false, message: "Account already exists. Use login." };
    }

    setCustomerAccounts((current) => [
      ...current,
      {
        email,
        passwordHash,
        cart: cartItems,
        orders: [],
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      },
    ]);
    setAccountEmail(email);
    return { ok: true };
  }

  function logoutAccount() {
    setAccountEmail("");
    setCartItems([]);
  }

  function openCheckout(email) {
    const nextEmail = (email || accountEmail).trim().toLowerCase();
    setCheckoutEmail(nextEmail);
    if (nextEmail && cartItems.length) {
      syncApiCart(nextEmail, cartApiPayload(cartItems)).catch(() => {
        // Checkout can continue with the local cart if the API is offline.
      });
    }
    setCartOpen(false);
    setCheckoutOpen(true);
  }

  function checkoutCart(orderDetails) {
    const orderEmail = (orderDetails.contact?.email || accountEmail).trim().toLowerCase();

    if (!cartItems.length) {
      return;
    }

    const order = {
      id: `#${Date.now().toString().slice(-6)}`,
      email: orderEmail,
      items: cartItems,
      contact: orderDetails.contact,
      delivery: orderDetails.delivery,
      payment: orderDetails.payment,
      subtotal: orderDetails.subtotal,
      shipping: orderDetails.shipping,
      discount: orderDetails.discount,
      total: orderDetails.total,
      createdAt: new Date().toISOString(),
      status: "Pendente",
    };

    createApiOrder({
      email: orderEmail,
      status: "pending",
      items: cartApiPayload(cartItems),
      subtotal: orderDetails.subtotal,
      shipping: orderDetails.shipping,
      discount: orderDetails.discount,
      total: orderDetails.total,
      paymentMethod: orderDetails.payment,
      delivery: orderDetails.delivery,
    }).catch(() => {
      // Keep the local order flow usable if the database is unavailable.
    });

    setCustomerAccounts((current) => {
      const existing = current.find((account) => account.email === orderEmail);

      if (existing) {
        return current.map((account) => (
          account.email === orderEmail
            ? { ...account, cart: [], orders: [order, ...(account.orders || [])] }
            : account
        ));
      }

      return [
        ...current,
        {
          email: orderEmail,
          passwordHash: "",
          cart: [],
          orders: [order],
          createdAt: new Date().toISOString(),
          lastLoginAt: "",
          guest: true,
        },
      ];
    });

    try {
      const storedProducts = readStoredProducts();
      const nextProducts = storedProducts.map((product) => {
        const boughtQuantity = cartItems
          .filter((item) => String(item.productId) === String(product.id))
          .reduce((sum, item) => sum + Number(item.quantity || 1), 0);

        if (!boughtQuantity) {
          return product;
        }

        const nextSizeStock = { ...(product.sizeStock || {}) };
        cartItems
          .filter((item) => String(item.productId) === String(product.id))
          .forEach((item) => {
            if (item.size) {
              nextSizeStock[item.size] = Math.max(0, Number(nextSizeStock[item.size] ?? product.stock ?? 0) - Number(item.quantity || 1));
            }
          });
        const nextStock = Object.values(nextSizeStock).reduce((sum, value) => sum + Number(value || 0), 0);

        return { ...product, sizeStock: nextSizeStock, stock: nextStock };
      });
      window.localStorage.setItem("caos-admin-products", JSON.stringify(nextProducts));
    } catch {
      // Stock sync is local-only in this prototype.
    }

    setCartItems([]);
    setCheckoutOpen(false);
  }

  async function saveDiscountEmail(email) {
    try {
      await saveDiscountLead(email);
    } catch {
      // Keep the campaign usable while the local API/database is offline.
    }

    setDiscountClaimEmail(email);
    setDiscountEmails((current) => {
      if (current.some((item) => item.email === email)) {
        return current;
      }

      return [{ email, coupon: "CAOS10", createdAt: new Date().toISOString() }, ...current];
    });
  }

  useEffect(() => {
    function handleClick(event) {
      if (event.defaultPrevented) {
        return;
      }

      if (!(event.target instanceof Element)) {
        return;
      }

      const link = event.target.closest("a");
      if (!link || link.target === "_blank" || link.origin !== window.location.origin) {
        return;
      }

      const url = new URL(link.href);
      const isAppRoute = url.pathname === "/" || url.pathname.startsWith("/shop") || url.pathname.startsWith("/admin") || url.pathname.startsWith("/cart") || url.pathname.startsWith("/account");

      if (isAppRoute) {
        event.preventDefault();
        if (url.pathname.startsWith("/cart")) {
          setCartOpen(true);
          return;
        }
        if (url.pathname.startsWith("/account")) {
          setAccountOpen(true);
          return;
        }
        window.history.pushState({}, "", `${url.pathname}${url.hash}`);
        setPath(url.pathname);
        if (url.hash) {
          window.setTimeout(() => {
            document.querySelector(url.hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 80);
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }
    }

    function handlePopState() {
      setPath(window.location.pathname);
    }

    document.addEventListener("click", handleClick);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleClick);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  return (
    <>
      <AnimatePresence mode="wait">
        <motion.div
          key={currentPage}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          {currentPage === "admin" ? (
            <AdminGate />
          ) : productSlug ? (
            <ProductDetailPage accountEmail={accountEmail} cartCount={cartCount} onAccountOpen={() => setAccountOpen(true)} onAddToCart={addToCart} onCartOpen={() => setCartOpen(true)} product={detailProduct} />
          ) : currentPage === "shop" ? (
            <ShopPage accountEmail={accountEmail} cartCount={cartCount} discountClaimed={Boolean(discountClaimEmail)} onAccountOpen={() => setAccountOpen(true)} onCartOpen={() => setCartOpen(true)} onDiscountOpen={() => setDiscountOpen(true)} shopProducts={storeProducts} />
          ) : (
            <HomePage discountClaimed={Boolean(discountClaimEmail)} onDiscountOpen={() => setDiscountOpen(true)} onDiscountSubmit={saveDiscountEmail} />
          )}
        </motion.div>
      </AnimatePresence>
      <AccountModal accountEmail={accountEmail} isOpen={isAccountOpen} onClose={() => setAccountOpen(false)} onCreateAccount={createAccount} onLogin={loginAccount} onLogout={logoutAccount} />
      <DiscountModal isOpen={isDiscountOpen} onClose={() => setDiscountOpen(false)} onSubmit={saveDiscountEmail} />
      <CartPopup accountEmail={accountEmail} cartItems={cartItems} isOpen={isCartOpen} onCheckout={openCheckout} onClose={() => setCartOpen(false)} onQuantityChange={updateCartQuantity} onRemove={removeFromCart} />
      <CheckoutModal cartItems={cartItems} discountClaimed={Boolean(discountClaimEmail)} initialEmail={checkoutEmail || accountEmail} isOpen={isCheckoutOpen} onClose={() => setCheckoutOpen(false)} onPlaceOrder={checkoutCart} />
    </>
  );
}
