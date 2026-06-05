const API_BASE = "";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function apiProductToStoreProduct(product, index = 0) {
  const images = Array.isArray(product.images)
    ? product.images.map((image) => typeof image === "string" ? image : image.image_url || image.url).filter(Boolean)
    : [];
  const hoverIndexFromRole = Array.isArray(product.images)
    ? product.images.findIndex((image) => image.image_role === "hover" || image.role === "hover")
    : -1;
  const sizeStock = Array.isArray(product.sizes)
    ? product.sizes.reduce((stockBySize, size) => {
        stockBySize[size.size] = Number(size.stock || 0);
        return stockBySize;
      }, {})
    : {};
  const sizes = Object.keys(sizeStock);
  const stock = Object.values(sizeStock).reduce((sum, value) => sum + Number(value || 0), 0);
  const hoverImageIndex = hoverIndexFromRole >= 0 ? hoverIndexFromRole : images.length > 1 ? 1 : 0;

  return {
    id: product.id || `product-${index + 1}`,
    image: images[0] || product.image || "",
    images,
    hoverImage: images[hoverImageIndex] || images[1] || images[0] || "",
    hoverImageIndex,
    name: product.name || `CAOS Product ${index + 1}`,
    description: product.description || "",
    category: product.category || "T-Shirts",
    size: sizes.length ? sizes.join(", ") : product.size || "S, M, L, XL",
    color: product.color || "",
    price: String(product.price || "0"),
    salePrice: product.sale_price ? String(product.sale_price) : product.salePrice || "",
    stock,
    sizeStock,
    status: product.status === "inactive" ? "Inativo" : "Ativo",
  };
}

export async function fetchApiProducts() {
  const response = await fetch(`${API_BASE}/api/products`);
  if (!response.ok) {
    throw new Error("Nao foi possivel carregar os produtos do banco.");
  }

  const data = await response.json();
  return Array.isArray(data.products) ? data.products.map(apiProductToStoreProduct) : [];
}

export async function saveApiProduct(product) {
  const hasDatabaseId = product.id && UUID_PATTERN.test(String(product.id));
  const method = hasDatabaseId ? "PUT" : "POST";
  const url = hasDatabaseId ? `${API_BASE}/api/products/${product.id}` : `${API_BASE}/api/products`;
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(product),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Nao foi possivel salvar no banco.");
  }

  const data = await response.json();
  return apiProductToStoreProduct(data.product || product);
}

export async function deleteApiProduct(productId) {
  const response = await fetch(`${API_BASE}/api/products/${productId}`, { method: "DELETE" });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Nao foi possivel excluir no banco.");
  }
  return true;
}

export async function syncApiCart(email, items) {
  if (!email) return null;

  const response = await fetch(`${API_BASE}/api/cart/sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, items }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Nao foi possivel salvar o carrinho.");
  }

  const data = await response.json();
  return data.cart || null;
}

export async function createApiOrder(order) {
  const response = await fetch(`${API_BASE}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Nao foi possivel registrar o pedido.");
  }

  const data = await response.json();
  return data.order || null;
}

export async function saveDiscountLead(email) {
  const response = await fetch(`${API_BASE}/api/discount`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Nao foi possivel salvar o e-mail.");
  }

  const data = await response.json();
  return data.coupon || "CAOS10";
}
