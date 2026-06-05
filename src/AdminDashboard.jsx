import { useEffect, useMemo, useState } from "react";
import caosLogo from "../assets/brand-logo-caos.png";
import teeClock from "../assets/caos-tee-clock.png";
import teeOrigin from "../assets/caos-tee-origin.png";
import teeOffWhite from "../assets/tee-one.png";
import teeGrey from "../assets/tee-two.png";
import { deleteApiProduct, fetchApiProducts, saveApiProduct } from "./dataApi.js";

const menuItems = ["Dashboard", "Produtos", "Promocoes", "Clientes", "Pedidos", "Configuracoes"];

const blankProduct = {
  image: "",
  hoverImageIndex: 1,
  name: "",
  description: "",
  category: "T-Shirts",
  size: "S, M, L, XL",
  color: "Black",
  price: "",
  salePrice: "",
  stock: "",
  sizeStock: { S: 0, M: 0, L: 0, XL: 0 },
  status: "Ativo",
};

const blankPromotion = {
  name: "",
  type: "Porcentagem",
  value: "",
  products: "All products",
  starts: "",
  ends: "",
  status: "Ativa",
};

const initialProducts = [
  {
    id: "origin-of-chaos-boxy-off-white",
    image: teeOffWhite,
    images: [teeOffWhite, teeOrigin],
    hoverImageIndex: 1,
    name: "The Origin Of Chaos Boxy Tee",
    description: "Off-white boxy tee with origin artwork.",
    category: "T-Shirts",
    size: "S, M, L, XL",
    color: "Off White",
    price: "7200",
    salePrice: "",
    stock: 30,
    sizeStock: { S: 7, M: 8, L: 8, XL: 7 },
    status: "Ativo",
  },
  {
    id: 1,
    image: teeClock,
    images: [teeClock, teeGrey],
    hoverImageIndex: 1,
    name: "Born In Chaos Tee",
    description: "Oversized black tee with clock artwork.",
    category: "T-Shirts",
    size: "S, M, L, XL",
    color: "Black",
    price: "9800",
    salePrice: "",
    stock: 42,
    sizeStock: { S: 10, M: 12, L: 12, XL: 8 },
    status: "Ativo",
  },
  {
    id: 2,
    image: teeOrigin,
    images: [teeOrigin, teeOffWhite],
    hoverImageIndex: 1,
    name: "The Origin Of Chaos Tee",
    description: "Black tee with origin artwork.",
    category: "T-Shirts",
    size: "S, M, L, XL",
    color: "Black",
    price: "10800",
    salePrice: "9800",
    stock: 28,
    sizeStock: { S: 7, M: 8, L: 8, XL: 5 },
    status: "Ativo",
  },
];

const initialPromotions = [
  { id: 1, name: "First Drop", type: "Porcentagem", value: "10%", products: "All tees", starts: "2026-07-01", ends: "2026-07-10", status: "Ativa" },
  { id: 2, name: "VIP Early Access", type: "Valor fixo", value: "$12", products: "Origin Tee", starts: "2026-07-05", ends: "2026-07-12", status: "Pausada" },
];

const initialCustomers = [
  { id: 1, name: "Maya Reed", email: "maya@email.com", phone: "+1 555 0211", orders: 4, spent: "$348", status: "VIP", address: "120 Market St, NY", notes: "Interested in early drops." },
  { id: 2, name: "Noah Stone", email: "noah@email.com", phone: "+1 555 0148", orders: 2, spent: "$142", status: "Ativo", address: "48 Bowery, NY", notes: "Prefers black tees." },
  { id: 3, name: "Lia Carter", email: "lia@email.com", phone: "+1 555 0190", orders: 0, spent: "$0", status: "Inativo", address: "88 Spring St, NY", notes: "No notes yet." },
];

const initialOrders = [
  { id: "#1008", customer: "Maya Reed", product: "Born In Chaos Tee", value: "\u00a59,800", status: "Pago", date: "Jun 28" },
  { id: "#1007", customer: "Noah Stone", product: "Origin Of Chaos Tee", value: "\u00a510,800", status: "Enviado", date: "Jun 27" },
  { id: "#1006", customer: "Lia Carter", product: "Born In Chaos Tee", value: "\u00a59,800", status: "Pendente", date: "Jun 26" },
];

const salesData = [18, 26, 22, 34, 48, 42, 58];
const barData = [["Origin", 62], ["Born", 48], ["Caps", 24], ["Hoodie", 18]];
const pieData = [["T-Shirts", 58], ["Accessories", 24], ["Hoodies", 18]];

function formatYen(value) {
  const number = Number(String(value || "0").replace(/[^\d.]/g, ""));
  return `\u00a5${Math.round(number).toLocaleString("ja-JP")}`;
}

function readStorage(key, fallback) {
  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function useStoredState(key, fallback) {
  const [value, setValue] = useState(() => readStorage(key, fallback));

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // The dashboard still works if storage is unavailable.
    }
  }, [key, value]);

  return [value, setValue];
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function compressDataUrl(source, maxSize = 1100, quality = 0.86) {
  if (!String(source).startsWith("data:image")) {
    return Promise.resolve(source);
  }

  return new Promise((resolve) => {
    const image = new Image();

    image.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");

      canvas.width = width;
      canvas.height = height;

      if (!context) {
        resolve(source);
        return;
      }

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };

    image.onerror = () => resolve(source);
    image.src = source;
  });
}

function compressImage(file) {
  return new Promise((resolve) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);

      const maxSize = 1100;
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");

      canvas.width = width;
      canvas.height = height;

      if (!context) {
        fileToDataUrl(file).then(resolve);
        return;
      }

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.86));
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      fileToDataUrl(file).then(resolve);
    };

    image.src = objectUrl;
  });
}

function Icon({ name }) {
  const paths = {
    Dashboard: "M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z",
    Produtos: "M6 7h12l-1 13H7L6 7Zm3-3h6l1 3H8l1-3Z",
    Promocoes: "M20 12 12 20 4 12l8-8 8 8Zm-8-3h.01M12 15h.01",
    Clientes: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM4 21a8 8 0 0 1 16 0",
    Pedidos: "M6 3h12v18H6V3Zm3 5h6M9 12h6M9 16h4",
    Configuracoes: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v3m0 12v3m9-9h-3M6 12H3",
  };

  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
    </svg>
  );
}

function Card({ children, className = "" }) {
  return <div className={`rounded-2xl border border-black/5 bg-white shadow-[0_18px_60px_rgba(0,0,0,0.05)] ${className}`}>{children}</div>;
}

function Status({ value }) {
  const tone = value === "Ativo" || value === "Ativa" || value === "Pago" || value === "Enviado" || value === "Entregue" || value === "VIP"
    ? "bg-emerald-50 text-emerald-700"
    : value === "Pendente" || value === "Pausada"
      ? "bg-amber-50 text-amber-700"
      : "bg-neutral-100 text-neutral-500";

  return <span className={`rounded-full px-3 py-1 text-[0.68rem] font-bold uppercase tracking-[0.12em] ${tone}`}>{value}</span>;
}

function LineChart() {
  const points = salesData.map((value, index) => `${index * 52},${110 - value * 1.45}`).join(" ");
  return (
    <svg viewBox="0 0 312 130" className="h-48 w-full overflow-visible">
      <path d="M0 110H312M0 74H312M0 38H312" stroke="#eeeeee" />
      <polyline points={points} fill="none" stroke="#050505" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
      {salesData.map((value, index) => <circle key={index} cx={index * 52} cy={110 - value * 1.45} r="4" fill="#050505" />)}
    </svg>
  );
}

function BarChart() {
  return (
    <div className="flex h-48 items-end gap-4">
      {barData.map(([label, value]) => (
        <div className="flex flex-1 flex-col items-center gap-3" key={label}>
          <div className="w-full rounded-t-xl bg-black transition hover:opacity-70" style={{ height: `${value * 2}px` }} />
          <span className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-neutral-500">{label}</span>
        </div>
      ))}
    </div>
  );
}

function PieChart() {
  return (
    <div className="flex h-48 items-center justify-center gap-6">
      <div className="h-32 w-32 rounded-full" style={{ background: "conic-gradient(#050505 0 58%, #777 58% 82%, #ddd 82% 100%)" }} />
      <div className="space-y-3">
        {pieData.map(([label, value], index) => (
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neutral-600" key={label}>
            <span className={["bg-black", "bg-neutral-500", "bg-neutral-300"][index] + " mr-2 inline-block h-2 w-2 rounded-full"} />
            {label} {value}%
          </p>
        ))}
      </div>
    </div>
  );
}

function ProductModal({ product, onClose, onSave }) {
  const [form, setForm] = useState(() => {
    const value = product || blankProduct;
    const images = value.images?.length ? value.images : value.image ? [value.image] : [];
    const sizes = String(value.size || blankProduct.size).split(",").map((size) => size.trim()).filter(Boolean);
    const existingSizeStock = value.sizeStock && typeof value.sizeStock === "object" ? value.sizeStock : {};
    const hasSizeStock = Object.keys(existingSizeStock).length > 0;
    const fallbackStock = Number(value.stock || 0);
    const sizeStock = sizes.reduce((stockBySize, size) => {
      const index = sizes.indexOf(size);
      const splitStock = Math.floor(fallbackStock / Math.max(sizes.length, 1)) + (index < fallbackStock % Math.max(sizes.length, 1) ? 1 : 0);
      stockBySize[size] = Number(hasSizeStock ? existingSizeStock[size] ?? 0 : splitStock);
      return stockBySize;
    }, {});
    const rawHoverIndex = Number(value.hoverImageIndex);
    const hoverImageIndex = Number.isInteger(rawHoverIndex) && rawHoverIndex >= 0 && rawHoverIndex < images.length
      ? rawHoverIndex
      : images.length > 1
        ? 1
        : 0;
    return { ...value, images, hoverImageIndex, size: sizes.join(", "), sizeStock };
  });
  const [draggedImageIndex, setDraggedImageIndex] = useState(null);
  const imageInputId = `product-images-${product?.id || "new"}`;

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function productSizes(value = form.size) {
    return String(value || "").split(",").map((size) => size.trim()).filter(Boolean);
  }

  function updateSizes(value) {
    setForm((current) => {
      const sizes = productSizes(value);
      const nextSizeStock = sizes.reduce((stockBySize, size) => {
        stockBySize[size] = Number(current.sizeStock?.[size] ?? 0);
        return stockBySize;
      }, {});

      return { ...current, size: value, sizeStock: nextSizeStock, stock: Object.values(nextSizeStock).reduce((sum, stock) => sum + Number(stock || 0), 0) };
    });
  }

  function updateSizeStock(size, value) {
    setForm((current) => {
      const nextSizeStock = { ...(current.sizeStock || {}), [size]: Number(value) || 0 };
      return { ...current, sizeStock: nextSizeStock, stock: Object.values(nextSizeStock).reduce((sum, stock) => sum + Number(stock || 0), 0) };
    });
  }

  function handleImages(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    Promise.all(files.map(compressImage)).then((images) => {
      setForm((current) => {
        const nextImages = [...(current.images || []), ...images];
        const hasHoverChoice = Number.isInteger(Number(current.hoverImageIndex)) && nextImages[Number(current.hoverImageIndex)];
        return { ...current, images: nextImages, image: nextImages[0], hoverImageIndex: hasHoverChoice ? Number(current.hoverImageIndex) : nextImages.length > 1 ? 1 : 0 };
      });
      event.target.value = "";
    });
  }

  function removeImage(index) {
    setForm((current) => {
      const currentHoverIndex = Number(current.hoverImageIndex) || 0;
      const nextImages = (current.images || []).filter((_, imageIndex) => imageIndex !== index);
      const nextHoverIndex = !nextImages.length
        ? 0
        : index === currentHoverIndex
          ? Math.min(index, nextImages.length - 1)
          : index < currentHoverIndex
            ? currentHoverIndex - 1
            : currentHoverIndex;
      return { ...current, images: nextImages, image: nextImages[0] || "", hoverImageIndex: nextHoverIndex };
    });
  }

  function reorderImages(fromIndex, toIndex) {
    if (fromIndex === null || fromIndex === toIndex) {
      return;
    }

    setForm((current) => {
      const nextImages = [...(current.images || [])];
      const hoverImage = nextImages[Number(current.hoverImageIndex) || 0];
      const [movedImage] = nextImages.splice(fromIndex, 1);
      nextImages.splice(toIndex, 0, movedImage);
      const nextHoverIndex = Math.max(0, nextImages.findIndex((image) => image === hoverImage));
      return { ...current, images: nextImages, image: nextImages[0] || "", hoverImageIndex: nextHoverIndex };
    });
  }

  function setHoverImage(index) {
    setForm((current) => ({ ...current, hoverImageIndex: index }));
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-2 backdrop-blur-sm sm:p-4">
      <Card className="max-h-[94vh] w-full max-w-3xl overflow-auto p-4 sm:p-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-500">Produto</p>
            <h2 className="mt-2 text-2xl font-black">{product ? "Editar produto" : "Adicionar produto"}</h2>
          </div>
          <button className="text-sm font-bold uppercase tracking-[0.16em] hover:opacity-50" onClick={onClose}>Fechar</button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="admin-label">Upload de imagens</span>
            <div className="grid gap-3">
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {(form.images || []).map((image, index) => (
                  <div
                    className={`group relative h-24 cursor-grab overflow-hidden rounded-2xl bg-neutral-100 transition active:cursor-grabbing ${draggedImageIndex === index ? "scale-95 opacity-50" : "hover:-translate-y-0.5"}`}
                    draggable
                    key={`${image}-${index}`}
                    onDragEnd={() => setDraggedImageIndex(null)}
                    onDragOver={(event) => event.preventDefault()}
                    onDragStart={(event) => {
                      setDraggedImageIndex(index);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      reorderImages(draggedImageIndex, index);
                      setDraggedImageIndex(null);
                    }}
                  >
                    <img className="h-full w-full object-cover" src={image} alt="" />
                    <button
                      className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white text-xs font-black opacity-0 shadow transition group-hover:opacity-100"
                      draggable="false"
                      onClick={(event) => {
                        event.stopPropagation();
                        removeImage(index);
                      }}
                      type="button"
                    >
                      x
                    </button>
                    {index === 0 && <span className="absolute bottom-2 left-2 rounded-full bg-black px-2 py-1 text-[0.55rem] font-bold uppercase tracking-[0.1em] text-white">Main</span>}
                    <button
                      className={`absolute bottom-2 right-2 rounded-full px-2 py-1 text-[0.55rem] font-bold uppercase tracking-[0.1em] shadow transition ${Number(form.hoverImageIndex) === index ? "bg-black text-white" : "bg-white text-black opacity-0 group-hover:opacity-100"}`}
                      draggable="false"
                      onClick={(event) => {
                        event.stopPropagation();
                        setHoverImage(index);
                      }}
                      type="button"
                    >
                      Hover
                    </button>
                  </div>
                ))}
                {!(form.images || []).length && (
                  <div className="grid h-24 place-items-center rounded-2xl bg-neutral-100 text-xs font-bold text-neutral-400">
                    Preview
                  </div>
                )}
              </div>
              {(form.images || []).length > 0 && (
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.14em] text-neutral-500">
                  {(form.images || []).length} foto{(form.images || []).length > 1 ? "s" : ""} salva{(form.images || []).length > 1 ? "s" : ""} neste produto. Arraste para mudar a ordem e marque Hover para a imagem do mouse.
                </p>
              )}
              <input className="sr-only" id={imageInputId} type="file" accept="image/*" multiple onChange={handleImages} />
              <label
                className="inline-flex w-fit cursor-pointer items-center justify-center rounded-xl bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white transition hover:bg-neutral-800"
                htmlFor={imageInputId}
              >
                Adicionar fotos
              </label>
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.14em] text-neutral-400">
                Sem limite no formulario: somente as fotos escolhidas entram no produto
              </p>
            </div>
          </label>
          {[
            ["name", "Nome do produto"],
            ["category", "Categoria"],
            ["color", "Cor"],
            ["price", "Preco"],
            ["salePrice", "Preco promocional opcional"],
          ].map(([field, label]) => (
            <label key={field}>
              <span className="admin-label">{label}</span>
              <input className="admin-input" value={form[field]} onChange={(event) => update(field, event.target.value)} />
            </label>
          ))}
          <label className="sm:col-span-2">
            <span className="admin-label">Tamanhos</span>
            <input className="admin-input" value={form.size} onChange={(event) => updateSizes(event.target.value)} />
          </label>
          <div className="sm:col-span-2">
            <span className="admin-label">Estoque por tamanho</span>
            <div className="grid gap-3 sm:grid-cols-4">
              {productSizes().map((size) => (
                <label className="rounded-2xl border border-black/10 p-3" key={size}>
                  <span className="text-[0.65rem] font-black uppercase tracking-[0.14em] text-neutral-500">{size}</span>
                  <input
                    className="mt-2 h-11 w-full rounded-xl border border-black/10 px-3 text-sm outline-none focus:border-black"
                    min="0"
                    onChange={(event) => updateSizeStock(size, event.target.value)}
                    type="number"
                    value={form.sizeStock?.[size] ?? 0}
                  />
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-neutral-500">Estoque total: {Object.values(form.sizeStock || {}).reduce((sum, stock) => sum + Number(stock || 0), 0)}</p>
          </div>
          <label>
            <span className="admin-label">Status</span>
            <select className="admin-input" value={form.status} onChange={(event) => update("status", event.target.value)}>
              <option>Ativo</option>
              <option>Inativo</option>
            </select>
          </label>
          <label className="sm:col-span-2">
            <span className="admin-label">Descricao</span>
            <textarea className="admin-input min-h-28" value={form.description} onChange={(event) => update("description", event.target.value)} />
          </label>
        </div>

        <div className="mt-6 grid gap-3 sm:flex sm:justify-end">
          <button className="rounded-xl border border-black/10 px-5 py-3 text-xs font-bold uppercase tracking-[0.14em]" onClick={onClose}>Cancelar</button>
          <button className="rounded-xl bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white" onClick={() => onSave(form)}>Salvar</button>
        </div>
      </Card>
    </div>
  );
}

function AdminDashboard() {
  const [active, setActive] = useState("Dashboard");
  const [products, setProducts] = useStoredState("caos-admin-products", initialProducts);
  const [promotions, setPromotions] = useStoredState("caos-admin-promotions", initialPromotions);
  const [customers, setCustomers] = useStoredState("caos-admin-customers", initialCustomers);
  const [customerAccounts, setCustomerAccounts] = useState(() => readStorage("caos-customer-accounts", []));
  const [orders, setOrders] = useStoredState("caos-admin-orders", initialOrders);
  const [settings, setSettings] = useStoredState("caos-admin-settings", { storeName: "CAOS", supportEmail: "contact@caos.com" });
  const [productModal, setProductModal] = useState(null);
  const [isProductModalOpen, setProductModalOpen] = useState(false);
  const [promotionForm, setPromotionForm] = useState(blankPromotion);
  const [editingPromotionId, setEditingPromotionId] = useState(null);
  const [customerFilter, setCustomerFilter] = useState("Todos");
  const [customerSearch, setCustomerSearch] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [databaseStatus, setDatabaseStatus] = useState("checking");

  useEffect(() => {
    window.dispatchEvent(new Event("caos-products-updated"));
  }, [products]);

  useEffect(() => {
    let cancelled = false;

    async function loadProductsFromDatabase() {
      try {
        const apiProducts = await fetchApiProducts();
        if (cancelled) return;
        if (apiProducts.length) {
          setProducts(apiProducts);
          window.localStorage.setItem("caos-admin-products", JSON.stringify(apiProducts));
        } else if (products.length) {
          const seededProducts = await Promise.all(products.map((product) => saveApiProduct(product)));
          if (!cancelled) {
            setProducts(seededProducts);
            window.localStorage.setItem("caos-admin-products", JSON.stringify(seededProducts));
          }
        }
        setDatabaseStatus("online");
      } catch {
        if (!cancelled) {
          setDatabaseStatus("offline");
        }
      }
    }

    loadProductsFromDatabase();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function syncCustomerAccounts() {
      setCustomerAccounts(readStorage("caos-customer-accounts", []));
    }

    window.addEventListener("storage", syncCustomerAccounts);
    window.addEventListener("focus", syncCustomerAccounts);

    return () => {
      window.removeEventListener("storage", syncCustomerAccounts);
      window.removeEventListener("focus", syncCustomerAccounts);
    };
  }, []);

  const accountCustomers = useMemo(() => {
    return customerAccounts.map((account) => {
      const orderTotal = (account.orders || []).reduce((sum, order) => sum + Number(order.total || 0), 0);

      return {
        id: `account-${account.email}`,
        name: account.email.split("@")[0],
        email: account.email,
        phone: "-",
        orders: account.orders?.length || 0,
        spent: formatYen(orderTotal),
        status: "Ativo",
        address: "Storefront account",
        notes: `Cart items saved: ${account.cart?.length || 0}`,
      };
    });
  }, [customerAccounts]);

  const customerRows = useMemo(() => [...customers, ...accountCustomers], [accountCustomers, customers]);

  const storefrontOrders = useMemo(() => {
    return customerAccounts.flatMap((account) => (account.orders || []).map((order) => ({
      id: order.id,
      customer: account.email,
      product: (order.items || []).map((item) => item.name).join(", "),
      value: formatYen(order.total),
      status: order.status || "Pendente",
      date: order.createdAt ? new Date(order.createdAt).toLocaleDateString("pt-BR") : "-",
    })));
  }, [customerAccounts]);

  const orderRows = useMemo(() => [...storefrontOrders, ...orders], [orders, storefrontOrders]);

  const filteredCustomers = useMemo(() => {
    return customerRows.filter((customer) => {
      const matchesStatus = customerFilter === "Todos" || customer.status === customerFilter;
      const text = `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase();
      return matchesStatus && text.includes(customerSearch.toLowerCase());
    });
  }, [customerFilter, customerRows, customerSearch]);

  const searchedProducts = useMemo(() => {
    const query = globalSearch.toLowerCase();
    return products.filter((product) => `${product.name} ${product.category} ${product.status}`.toLowerCase().includes(query));
  }, [products, globalSearch]);

  const searchedPromotions = useMemo(() => {
    const query = globalSearch.toLowerCase();
    return promotions.filter((promotion) => `${promotion.name} ${promotion.type} ${promotion.status}`.toLowerCase().includes(query));
  }, [promotions, globalSearch]);

  const searchedOrders = useMemo(() => {
    const query = globalSearch.toLowerCase();
    return orderRows.filter((order) => `${order.id} ${order.customer} ${order.product} ${order.status}`.toLowerCase().includes(query));
  }, [globalSearch, orderRows]);

  function showToast(message) {
    setToast(message);
    window.setTimeout(() => setToast(""), 1800);
  }

  async function deleteProduct(productId) {
    const nextProducts = products.filter((item) => item.id !== productId);
    setProducts(nextProducts);
    try {
      window.localStorage.setItem("caos-admin-products", JSON.stringify(nextProducts));
    } catch {
      // useStoredState will try again; the UI still updates locally.
    }
    try {
      await deleteApiProduct(productId);
      setDatabaseStatus("online");
    } catch {
      setDatabaseStatus("offline");
    }
    window.dispatchEvent(new Event("caos-products-updated"));
    showToast("Produto excluido");
  }

  async function saveProduct(product) {
    const rawImages = product.images?.length ? product.images : product.image ? [product.image] : [teeClock];
    const images = await Promise.all(rawImages.map((image) => compressDataUrl(image)));
    const rawHoverIndex = Number(product.hoverImageIndex);
    const hoverImageIndex = Number.isInteger(rawHoverIndex) && rawHoverIndex >= 0 && rawHoverIndex < images.length
      ? rawHoverIndex
      : images.length > 1
        ? 1
        : 0;
    const sizes = String(product.size || "").split(",").map((size) => size.trim()).filter(Boolean);
    const sizeStock = sizes.reduce((stockBySize, size) => {
      stockBySize[size] = Number(product.sizeStock?.[size] || 0);
      return stockBySize;
    }, {});
    const stock = Object.values(sizeStock).reduce((sum, value) => sum + Number(value || 0), 0);
    const normalized = { ...product, images, image: images[0], hoverImage: images[hoverImageIndex], hoverImageIndex, size: sizes.join(", "), sizeStock, stock };
    let savedProduct = { ...normalized, id: product.id || Date.now() };

    try {
      savedProduct = await saveApiProduct(normalized);
      setDatabaseStatus("online");
    } catch {
      setDatabaseStatus("offline");
    }

    const nextProducts = product.id
      ? products.map((item) => item.id === product.id ? savedProduct : item)
      : [savedProduct, ...products];

    try {
      window.localStorage.setItem("caos-admin-products", JSON.stringify(nextProducts));
    } catch {
      showToast("Fotos muito pesadas. Remova algumas ou use imagens menores.");
      return;
    }

    if (product.id) {
      setProducts(nextProducts);
    } else {
      setProducts(nextProducts);
    }
    window.dispatchEvent(new Event("caos-products-updated"));
    setProductModalOpen(false);
    setProductModal(null);
    showToast(databaseStatus === "offline" ? "Produto salvo neste navegador" : product.id ? "Produto atualizado na base compartilhada" : "Produto criado na base compartilhada");
  }

  function savePromotion() {
    if (!promotionForm.name.trim()) return;
    if (editingPromotionId) {
      setPromotions((current) => current.map((promo) => promo.id === editingPromotionId ? { ...promotionForm, id: editingPromotionId } : promo));
    } else {
      setPromotions((current) => [{ ...promotionForm, id: Date.now() }, ...current]);
    }
    setPromotionForm(blankPromotion);
    setEditingPromotionId(null);
    showToast(editingPromotionId ? "Promocao atualizada" : "Promocao criada");
  }

  function editPromotion(promotion) {
    setPromotionForm(promotion);
    setEditingPromotionId(promotion.id);
  }

  function togglePromotion(id) {
    setPromotions((current) => current.map((promo) => promo.id === id ? { ...promo, status: promo.status === "Ativa" ? "Pausada" : "Ativa" } : promo));
    showToast("Status da promocao atualizado");
  }

  function markVip(customer) {
    const updated = { ...customer, status: "VIP" };
    setCustomers((current) => current.map((item) => item.id === customer.id ? updated : item));
    setSelectedCustomer(updated);
    showToast("Cliente marcado como VIP");
  }

  function updateOrderStatus(id, status) {
    setOrders((current) => current.map((order) => order.id === id ? { ...order, status } : order));
    showToast("Pedido atualizado");
  }

  function exportStoreData() {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      products,
      promotions,
      customers,
      orders,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `caos-store-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Backup exportado");
  }

  function importStoreData(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const payload = JSON.parse(String(reader.result || "{}"));
        if (Array.isArray(payload.products)) setProducts(payload.products);
        if (Array.isArray(payload.promotions)) setPromotions(payload.promotions);
        if (Array.isArray(payload.customers)) setCustomers(payload.customers);
        if (Array.isArray(payload.orders)) setOrders(payload.orders);
        if (payload.settings && typeof payload.settings === "object") setSettings(payload.settings);
        window.dispatchEvent(new Event("caos-products-updated"));
        showToast("Dados importados");
      } catch {
        showToast("Arquivo invalido");
      } finally {
        event.target.value = "";
      }
    };
    reader.readAsText(file);
  }

  return (
    <main className="min-h-screen bg-[#f6f5f2] text-black">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-black/5 bg-white p-6 lg:block">
        <img src={caosLogo} alt="CAOS" className="mb-10 w-32 mix-blend-multiply" />
        <nav className="space-y-2">
          {menuItems.map((item) => (
            <button className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${active === item ? "bg-black text-white" : "text-neutral-500 hover:bg-neutral-100 hover:text-black"}`} key={item} onClick={() => setActive(item)}>
              <Icon name={item} />
              {item}
            </button>
          ))}
        </nav>
      </aside>

      <section className="lg:pl-72">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-black/5 bg-[#f6f5f2]/90 px-4 py-4 backdrop-blur lg:px-8 lg:py-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">CAOS Admin</p>
            <h1 className="mt-1 text-2xl font-black">{active}</h1>
            <p className={`mt-2 text-[0.62rem] font-black uppercase tracking-[0.18em] ${databaseStatus === "online" ? "text-emerald-600" : databaseStatus === "offline" ? "text-red-500" : "text-neutral-400"}`}>
              Base {databaseStatus === "online" ? "compartilhada conectada" : databaseStatus === "offline" ? "offline, usando este navegador" : "checando"}
            </p>
          </div>
          <div className="flex flex-1 items-center justify-end gap-3">
            <input className="order-last h-11 w-full rounded-full border border-black/10 bg-white px-5 text-sm outline-none focus:border-black sm:order-none sm:max-w-xs" placeholder="Search dashboard" value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} />
            <div className="relative">
              <button className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm" onClick={() => setNoticeOpen((open) => !open)}>!</button>
              {noticeOpen && (
                <Card className="absolute right-0 top-14 w-72 p-4">
                  <p className="text-xs font-black uppercase tracking-[0.16em]">Notifications</p>
                  <div className="mt-4 space-y-3 text-sm text-neutral-600">
                    <p>2 produtos com estoque baixo.</p>
                    <p>3 pedidos aguardando pagamento.</p>
                    <p>Promocao First Drop ativa.</p>
                  </div>
                </Card>
              )}
            </div>
            <div className="relative">
            <button className="flex items-center gap-3 rounded-full bg-white py-2 pl-2 pr-4 shadow-sm" onClick={() => setProfileOpen((open) => !open)}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-black text-xs font-bold text-white">A</span>
              <span className="hidden text-sm font-bold sm:inline">Admin</span>
            </button>
              {profileOpen && (
                <Card className="absolute right-0 top-14 w-64 p-4">
                  <p className="text-sm font-black">Admin User</p>
                  <p className="mt-1 text-xs text-neutral-500">{settings.supportEmail}</p>
                  <button className="mt-4 w-full rounded-xl bg-black px-4 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white" onClick={() => setActive("Configuracoes")}>Configuracoes</button>
                </Card>
              )}
            </div>
          </div>
        </header>

        <div className="p-4 lg:p-8">
          <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:hidden">
            {menuItems.map((item) => (
              <button className={`rounded-xl px-3 py-3 text-xs font-bold ${active === item ? "bg-black text-white" : "bg-white"}`} key={item} onClick={() => setActive(item)}>{item}</button>
            ))}
          </div>

          {active === "Dashboard" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {[["Vendas totais", "\u00a52.8M"], ["Pedidos do mes", orderRows.length], ["Receita mensal", "\u00a51.1M"], ["Clientes cadastrados", customerRows.length], ["Produtos ativos", products.filter((item) => item.status === "Ativo").length]].map(([label, value]) => (
                  <Card className="p-5" key={label}>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">{label}</p>
                    <strong className="mt-4 block text-3xl font-black">{value}</strong>
                  </Card>
                ))}
              </div>
              <div className="grid gap-6 xl:grid-cols-3">
                <Card className="p-6 xl:col-span-2"><h2 className="admin-title">Vendas por dia</h2><LineChart /></Card>
                <Card className="p-6"><h2 className="admin-title">Categorias</h2><PieChart /></Card>
                <Card className="p-6 xl:col-span-3"><h2 className="admin-title">Produtos mais vendidos</h2><BarChart /></Card>
              </div>
            </div>
          )}

          {active === "Produtos" && (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between p-6">
                <h2 className="admin-title">Produtos cadastrados</h2>
                <button className="rounded-xl bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white" onClick={() => { setProductModal(null); setProductModalOpen(true); }}>Adicionar Produto</button>
              </div>
              <div className="overflow-x-auto">
                <table className="admin-table">
                  <thead><tr>{["Imagem", "Nome", "Categoria", "Preco", "Estoque", "Status", "Acoes"].map((head) => <th key={head}>{head}</th>)}</tr></thead>
                  <tbody>
                    {searchedProducts.map((product) => (
                      <tr key={product.id}>
                        <td><img src={product.image} alt={product.name} className="h-16 w-16 rounded-xl object-cover" /></td>
                        <td>{product.name}</td>
                        <td>{product.category}</td>
                        <td>{formatYen(product.salePrice || product.price)}</td>
                        <td>{product.stock}</td>
                        <td><Status value={product.status} /></td>
                        <td className="space-x-3">
                          <button className="admin-action" onClick={() => { setProductModal(product); setProductModalOpen(true); }}>Editar</button>
                          <button className="admin-action" onClick={() => deleteProduct(product.id)}>Excluir</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {active === "Promocoes" && (
            <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
              <Card className="p-6">
                <h2 className="admin-title">{editingPromotionId ? "Editar promocao" : "Criar promocao"}</h2>
                <div className="mt-5 grid gap-4">
                  <input className="admin-input" placeholder="Nome da promocao" value={promotionForm.name} onChange={(event) => setPromotionForm((current) => ({ ...current, name: event.target.value }))} />
                  <select className="admin-input" value={promotionForm.type} onChange={(event) => setPromotionForm((current) => ({ ...current, type: event.target.value }))}><option>Porcentagem</option><option>Valor fixo</option></select>
                  <input className="admin-input" placeholder="Valor do desconto" value={promotionForm.value} onChange={(event) => setPromotionForm((current) => ({ ...current, value: event.target.value }))} />
                  <input className="admin-input" placeholder="Produtos aplicados" value={promotionForm.products} onChange={(event) => setPromotionForm((current) => ({ ...current, products: event.target.value }))} />
                  <input className="admin-input" type="date" value={promotionForm.starts} onChange={(event) => setPromotionForm((current) => ({ ...current, starts: event.target.value }))} />
                  <input className="admin-input" type="date" value={promotionForm.ends} onChange={(event) => setPromotionForm((current) => ({ ...current, ends: event.target.value }))} />
                  <select className="admin-input" value={promotionForm.status} onChange={(event) => setPromotionForm((current) => ({ ...current, status: event.target.value }))}><option>Ativa</option><option>Pausada</option><option>Inativa</option></select>
                  <button className="rounded-xl bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white" onClick={savePromotion}>{editingPromotionId ? "Atualizar promocao" : "Salvar promocao"}</button>
                </div>
              </Card>
              <Card className="overflow-hidden">
                <div className="p-6"><h2 className="admin-title">Promocoes criadas</h2></div>
                <table className="admin-table">
                  <tbody>{searchedPromotions.map((promo) => <tr key={promo.id}><td>{promo.name}</td><td>{promo.type}</td><td>{promo.value}</td><td><Status value={promo.status} /></td><td className="space-x-3"><button className="admin-action" onClick={() => editPromotion(promo)}>Editar</button><button className="admin-action" onClick={() => togglePromotion(promo.id)}>{promo.status === "Ativa" ? "Pausar" : "Ativar"}</button><button className="admin-action" onClick={() => { setPromotions((current) => current.filter((item) => item.id !== promo.id)); showToast("Promocao excluida"); }}>Excluir</button></td></tr>)}</tbody>
                </table>
              </Card>
            </div>
          )}

          {active === "Clientes" && (
            <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
              <Card className="overflow-hidden">
                <div className="flex flex-wrap gap-3 p-6">
                  <input className="admin-input max-w-xs" placeholder="Buscar cliente" value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} />
                  <select className="admin-input max-w-44" value={customerFilter} onChange={(event) => setCustomerFilter(event.target.value)}><option>Todos</option><option>Ativo</option><option>Inativo</option><option>VIP</option></select>
                </div>
                <table className="admin-table">
                  <thead><tr>{["Nome", "E-mail", "Telefone", "Pedidos", "Gasto", "Status", "Acoes"].map((head) => <th key={head}>{head}</th>)}</tr></thead>
                  <tbody>{filteredCustomers.map((customer) => <tr className="cursor-pointer" key={customer.email} onClick={() => setSelectedCustomer(customer)}><td>{customer.name}</td><td>{customer.email}</td><td>{customer.phone}</td><td>{customer.orders}</td><td>{customer.spent}</td><td><Status value={customer.status} /></td><td><button className="admin-action">Abrir</button></td></tr>)}</tbody>
                </table>
              </Card>
              <Card className="p-6">
                <h2 className="admin-title">Cliente</h2>
                {selectedCustomer ? (
                  <div className="mt-5 space-y-4 text-sm text-neutral-600">
                    <p><strong className="text-black">{selectedCustomer.name}</strong><br />{selectedCustomer.email}</p>
                    <p>Historico: {selectedCustomer.orders} pedidos</p>
                    <p>Endereco: {selectedCustomer.address}</p>
                    <p>Observacoes internas: {selectedCustomer.notes}</p>
                    <button className="rounded-xl bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white" onClick={() => markVip(selectedCustomer)}>Marcar como VIP</button>
                  </div>
                ) : <p className="mt-5 text-sm text-neutral-500">Clique em um cliente para ver detalhes.</p>}
              </Card>
            </div>
          )}

          {active === "Pedidos" && (
            <Card className="overflow-hidden">
              <div className="p-6"><h2 className="admin-title">Pedidos recentes</h2></div>
              <table className="admin-table">
                <thead><tr>{["Pedido", "Cliente", "Produto", "Valor", "Status", "Data"].map((head) => <th key={head}>{head}</th>)}</tr></thead>
                <tbody>{searchedOrders.map((order) => <tr key={order.id}><td>{order.id}</td><td>{order.customer}</td><td>{order.product}</td><td>{order.value}</td><td><select className="admin-input min-w-36" value={order.status} onChange={(event) => updateOrderStatus(order.id, event.target.value)}><option>Pendente</option><option>Pago</option><option>Enviado</option><option>Entregue</option><option>Cancelado</option></select></td><td>{order.date}</td></tr>)}</tbody>
              </table>
            </Card>
          )}

          {active === "Configuracoes" && (
            <Card className="max-w-2xl p-6">
              <h2 className="admin-title">Configuracoes</h2>
              <div className="mt-5 grid gap-4">
                <input className="admin-input" placeholder="Nome da loja" value={settings.storeName} onChange={(event) => setSettings((current) => ({ ...current, storeName: event.target.value }))} />
                <input className="admin-input" placeholder="E-mail de suporte" value={settings.supportEmail} onChange={(event) => setSettings((current) => ({ ...current, supportEmail: event.target.value }))} />
                <button className="rounded-xl bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white" onClick={() => showToast("Configuracoes salvas")}>Salvar</button>
                <div className="grid gap-3 rounded-2xl border border-black/10 p-4 sm:grid-cols-2">
                  <button className="rounded-xl bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white" onClick={exportStoreData}>Exportar dados</button>
                  <label className="cursor-pointer rounded-xl border border-black/10 px-5 py-3 text-center text-xs font-bold uppercase tracking-[0.14em]">
                    Importar dados
                    <input accept="application/json" className="hidden" type="file" onChange={importStoreData} />
                  </label>
                  <p className="text-xs leading-5 text-neutral-500 sm:col-span-2">
                    Use isso como backup manual. O site agora tambem usa uma base compartilhada pela API para sincronizar produtos entre navegadores.
                  </p>
                </div>
                <button className="rounded-xl border border-black/10 px-5 py-3 text-xs font-bold uppercase tracking-[0.14em]" onClick={() => { window.localStorage.removeItem("caos-admin-products"); window.localStorage.removeItem("caos-admin-promotions"); window.localStorage.removeItem("caos-admin-customers"); window.localStorage.removeItem("caos-admin-orders"); window.location.reload(); }}>Resetar dados mockados</button>
              </div>
            </Card>
          )}
        </div>
      </section>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-full bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white shadow-2xl">
          {toast}
        </div>
      )}

      {isProductModalOpen && <ProductModal product={productModal} onClose={() => setProductModalOpen(false)} onSave={saveProduct} />}
    </main>
  );
}

export default AdminDashboard;
