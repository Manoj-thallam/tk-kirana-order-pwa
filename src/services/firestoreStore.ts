import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {DEFAULT_CATALOG} from '../data/defaultCatalog';
import {
  db,
  formatFirestoreError,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  DEFAULT_STORE_CONFIG,
  OrderStatus,
  PaymentStatus,
  Product,
  STORE_INFO,
  StoreConfig,
  StoreOrder,
  WeightOption,
} from '../types/store';
import {
  inferMultiplierFromLabel,
  parsePincodeList,
  resolvePackPricing,
} from '../utils/storage';

const PRODUCTS_COLLECTION = 'products';
const SETTINGS_COLLECTION = 'storeSettings';
const ORDERS_COLLECTION = 'orders';
const ADMIN_SETTINGS_DOC = 'admin';
const STORE_CONFIG_DOC = 'config';

const CACHE_KEYS = {
  PRODUCTS: 'tk_kirana_firestore_products_cache_v3',
  ADMIN_PIN: 'tk_kirana_firestore_pin_cache_v1',
  STORE_CONFIG: 'tk_kirana_firestore_store_config_v1',
  ORDERS: 'tk_kirana_firestore_orders_cache_v1',
} as const;

const MAX_IMAGE_CHARS = 240_000;

interface FirestoreProductDoc extends Product {
  sortOrder?: number;
}

export function getCachedProducts(): Product[] {
  try {
    const raw =
      localStorage.getItem(CACHE_KEYS.PRODUCTS) ||
      localStorage.getItem('tk_kirana_firestore_products_cache_v2');
    if (!raw) return DEFAULT_CATALOG;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as Product[])
      : DEFAULT_CATALOG;
  } catch {
    return DEFAULT_CATALOG;
  }
}

function cacheProducts(products: Product[]): void {
  try {
    localStorage.setItem(CACHE_KEYS.PRODUCTS, JSON.stringify(products));
  } catch {
    // Ignore cache quota issues
  }
}

export function getCachedAdminPin(): string {
  try {
    const pin = localStorage.getItem(CACHE_KEYS.ADMIN_PIN);
    return pin && /^\d{4}$/.test(pin) ? pin : STORE_INFO.defaultAdminPin;
  } catch {
    return STORE_INFO.defaultAdminPin;
  }
}

function cacheAdminPin(pin: string): void {
  try {
    if (/^\d{4}$/.test(pin)) {
      localStorage.setItem(CACHE_KEYS.ADMIN_PIN, pin);
    }
  } catch {
    // Ignore
  }
}

export function getCachedStoreConfig(): StoreConfig {
  try {
    const raw = localStorage.getItem(CACHE_KEYS.STORE_CONFIG);
    if (!raw) return {...DEFAULT_STORE_CONFIG};
    const parsed = JSON.parse(raw) as Partial<StoreConfig>;
    return normalizeStoreConfig(parsed);
  } catch {
    return {...DEFAULT_STORE_CONFIG};
  }
}

function cacheStoreConfig(config: StoreConfig): void {
  try {
    localStorage.setItem(CACHE_KEYS.STORE_CONFIG, JSON.stringify(config));
  } catch {
    // Ignore
  }
}

export function getCachedOrders(): StoreOrder[] {
  try {
    const raw = localStorage.getItem(CACHE_KEYS.ORDERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoreOrder[]) : [];
  } catch {
    return [];
  }
}

function cacheOrders(orders: StoreOrder[]): void {
  try {
    localStorage.setItem(CACHE_KEYS.ORDERS, JSON.stringify(orders.slice(0, 100)));
  } catch {
    // Ignore
  }
}

function normalizeStoreConfig(raw?: Partial<StoreConfig>): StoreConfig {
  const allowedPincodes = Array.isArray(raw?.allowedPincodes)
    ? raw.allowedPincodes
        .map((p) => String(p).replace(/\D/g, ''))
        .filter((p) => p.length === 6)
        .slice(0, 50)
    : [...DEFAULT_STORE_CONFIG.allowedPincodes];

  const deliveryFee =
    typeof raw?.deliveryFee === 'number' &&
    Number.isFinite(raw.deliveryFee) &&
    raw.deliveryFee >= 0
      ? Math.min(1000, Math.round(raw.deliveryFee))
      : DEFAULT_STORE_CONFIG.deliveryFee;

  const merchantUpiId =
    typeof raw?.merchantUpiId === 'string' && raw.merchantUpiId.trim()
      ? raw.merchantUpiId.trim().slice(0, 120)
      : DEFAULT_STORE_CONFIG.merchantUpiId;

  const merchantName =
    typeof raw?.merchantName === 'string' && raw.merchantName.trim()
      ? raw.merchantName.trim().slice(0, 120)
      : DEFAULT_STORE_CONFIG.merchantName;

  return {
    allowedPincodes:
      allowedPincodes.length > 0
        ? Array.from(new Set(allowedPincodes))
        : [...DEFAULT_STORE_CONFIG.allowedPincodes],
    deliveryFee,
    merchantUpiId,
    merchantName,
  };
}

function sanitizeDocId(rawId: string, fallbackPrefix = 'item'): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function normalizeWeightOption(
  raw: Partial<WeightOption>,
  fallbackBase: number
): WeightOption {
  const label = String(raw.label || '1 Pack')
    .trim()
    .slice(0, 40);
  const multiplier =
    typeof raw.multiplier === 'number' && raw.multiplier > 0
      ? raw.multiplier
      : inferMultiplierFromLabel(label);

  const rawSelling =
    typeof raw.sellingPrice === 'number' && raw.sellingPrice > 0
      ? Math.round(raw.sellingPrice)
      : typeof raw.customPrice === 'number' && raw.customPrice > 0
      ? Math.round(raw.customPrice)
      : Math.max(1, Math.round(fallbackBase * multiplier));

  const opt: WeightOption = {
    label,
    multiplier,
    sellingPrice: Math.max(1, Math.min(100000, rawSelling)),
    inStock: raw.inStock !== false,
  };

  if (typeof raw.mrp === 'number' && raw.mrp > 0) {
    opt.mrp = Math.max(1, Math.min(200000, Math.round(raw.mrp)));
  }

  return opt;
}

function buildProductPayload(product: Product, sortOrder: number) {
  const safeId = sanitizeDocId(product.id, 'item');
  const safeImage = (product.image || '').trim();
  if (safeImage.length > MAX_IMAGE_CHARS) {
    throw new Error(
      'Product image is too large for Firestore. Please choose a smaller photo or paste an image URL.'
    );
  }

  const normalizedOptions =
    Array.isArray(product.weightOptions) && product.weightOptions.length > 0
      ? product.weightOptions
          .slice(0, 12)
          .map((opt) => normalizeWeightOption(opt, product.basePrice))
      : undefined;

  const primaryOpt =
    normalizedOptions?.find(
      (o) => o.label.toLowerCase() === '1 kg' || o.multiplier === 1
    ) || normalizedOptions?.[0];

  const resolvedBasePrice = Math.max(
    1,
    Math.min(
      100000,
      Math.round(primaryOpt?.sellingPrice ?? product.basePrice)
    )
  );

  // If product has variants and all variants are out of stock, reflect product.inStock cleanly
  const anyVariantAvailable = normalizedOptions
    ? normalizedOptions.some((o) => o.inStock !== false)
    : true;
  const resolvedProductInStock = Boolean(product.inStock) && anyVariantAvailable;

  const payload: Record<string, unknown> = {
    id: safeId,
    teName: product.teName.trim().slice(0, 160),
    enName: product.enName.trim().slice(0, 160),
    keywords: (product.keywords || '').trim().slice(0, 300),
    category: product.category,
    pricingMode:
      normalizedOptions && normalizedOptions.length > 1
        ? 'weight'
        : product.pricingMode,
    basePrice: resolvedBasePrice,
    unitLabel: (primaryOpt?.label || product.unitLabel || '1 Pack')
      .trim()
      .slice(0, 60),
    image: safeImage,
    inStock: resolvedProductInStock,
    sortOrder,
    updatedAt: serverTimestamp(),
  };

  const resolvedTopMrp = primaryOpt?.mrp ?? product.mrp;
  if (typeof resolvedTopMrp === 'number' && resolvedTopMrp > 0) {
    payload.mrp = Math.max(1, Math.min(200000, Math.round(resolvedTopMrp)));
  }

  if (normalizedOptions && normalizedOptions.length > 0) {
    payload.weightOptions = normalizedOptions.map((opt) => {
      const cleanedOpt: Record<string, unknown> = {
        label: opt.label,
        multiplier: opt.multiplier,
        sellingPrice: opt.sellingPrice,
        inStock: opt.inStock !== false,
      };
      if (typeof opt.mrp === 'number' && opt.mrp > 0) {
        cleanedOpt.mrp = opt.mrp;
      }
      return cleanedOpt;
    });
  }

  return {safeId, payload};
}

function buildOrderPayload(order: StoreOrder, includeCreatedAt: boolean) {
  const safeId = sanitizeDocId(order.id, 'TK');
  const sanitizedItems = (order.items || []).slice(0, 100).map((item) => {
    const clean: Record<string, unknown> = {
      productId: String(item.productId || '').slice(0, 128),
      teName: String(item.teName || '').slice(0, 160),
      enName: String(item.enName || '').slice(0, 160),
      optionLabel: String(item.optionLabel || '').slice(0, 60),
      unitPrice: Math.max(0, Math.round(item.unitPrice || 0)),
      quantity: Math.max(1, Math.round(item.quantity || 1)),
      lineTotal: Math.max(0, Math.round(item.lineTotal || 0)),
    };
    if (typeof item.mrp === 'number' && item.mrp > 0) {
      clean.mrp = Math.round(item.mrp);
    }
    return clean;
  });

  const sanitizedCustom = (order.customItems || []).slice(0, 50).map((item) => ({
    id: String(item.id || '').slice(0, 64),
    name: String(item.name || '').slice(0, 160),
    quantityText: String(item.quantityText || '').slice(0, 80),
  }));

  const payload: Record<string, unknown> = {
    id: safeId,
    createdAtMs: Number(order.createdAtMs) || Date.now(),
    customerName: order.customerName.trim().slice(0, 120),
    customerPhone: order.customerPhone.trim().slice(0, 24),
    deliveryMode:
      order.deliveryMode === 'home_delivery' ? 'home_delivery' : 'store_pickup',
    pincode: (order.pincode || '').replace(/\D/g, '').slice(0, 10),
    address: (order.address || '').trim().slice(0, 500),
    items: sanitizedItems,
    customItems: sanitizedCustom,
    subtotal: Math.max(0, Math.min(500000, Math.round(order.subtotal || 0))),
    deliveryCharge: Math.max(
      0,
      Math.min(5000, Math.round(order.deliveryCharge || 0))
    ),
    totalSavings: Math.max(
      0,
      Math.min(500000, Math.round(order.totalSavings || 0))
    ),
    grandTotal: Math.max(
      0,
      Math.min(505000, Math.round(order.grandTotal || 0))
    ),
    paymentMode: order.paymentMode,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    updatedAt: serverTimestamp(),
  };

  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }

  return {safeId, payload};
}

let hasAttemptedInitialSeed = false;

async function seedDefaultCatalogToFirestore(): Promise<void> {
  const batch = writeBatch(db);
  DEFAULT_CATALOG.forEach((product, idx) => {
    const {safeId, payload} = buildProductPayload(product, idx);
    batch.set(doc(db, PRODUCTS_COLLECTION, safeId), payload);
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, PRODUCTS_COLLECTION);
  }
}

export function subscribeToProducts(
  onProducts: (products: Product[], isFromServer: boolean) => void,
  onError: (friendlyMessage: string) => void
): () => void {
  const colRef = collection(db, PRODUCTS_COLLECTION);

  return onSnapshot(
    colRef,
    (snapshot) => {
      if (snapshot.empty) {
        if (!snapshot.metadata.fromCache && !hasAttemptedInitialSeed) {
          hasAttemptedInitialSeed = true;
          seedDefaultCatalogToFirestore().catch(() => {
            onError(
              'Firestore database is connected, but writing initial products was blocked. Publish firestore.rules in your tk-kirana-store Firebase Console.'
            );
          });
        }
        onProducts(getCachedProducts(), !snapshot.metadata.fromCache);
        return;
      }

      const docs: FirestoreProductDoc[] = snapshot.docs.map((snap, idx) => {
        const data = snap.data() as Partial<FirestoreProductDoc>;
        const basePrice =
          typeof data.basePrice === 'number' && data.basePrice > 0
            ? data.basePrice
            : 1;
        const parsedWeights = Array.isArray(data.weightOptions)
          ? data.weightOptions.map((w) =>
              normalizeWeightOption(w as Partial<WeightOption>, basePrice)
            )
          : undefined;

        return {
          id: data.id || snap.id,
          teName: data.teName || '',
          enName: data.enName || '',
          keywords: data.keywords || '',
          category: data.category || 'rice_grains',
          pricingMode: data.pricingMode === 'unit' ? 'unit' : 'weight',
          basePrice,
          mrp:
            typeof data.mrp === 'number' && data.mrp > 0 ? data.mrp : undefined,
          unitLabel: data.unitLabel || '1 Kg',
          weightOptions: parsedWeights,
          image: data.image || '',
          inStock: data.inStock !== false,
          sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : idx,
        };
      });

      docs.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
      cacheProducts(docs);
      onProducts(docs, !snapshot.metadata.fromCache);
    },
    (error) => {
      const info = formatFirestoreError(
        error,
        OperationType.LIST,
        PRODUCTS_COLLECTION
      );
      console.warn('Firestore Products Listener:', info.error);
      onError(
        'Cloud Firestore could not be reached for project tk-kirana-store. Make sure Cloud Firestore is created and rules are published in Firebase Console.'
      );
    }
  );
}

export async function upsertProductToFirestore(
  product: Product,
  sortOrder: number
): Promise<void> {
  const {safeId, payload} = buildProductPayload(product, sortOrder);
  const path = `${PRODUCTS_COLLECTION}/${safeId}`;
  try {
    await setDoc(doc(db, PRODUCTS_COLLECTION, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProductPriceInFirestore(
  product: Product,
  newBasePrice: number,
  sortOrder: number
): Promise<void> {
  const cleanedBasePrice = Math.max(
    1,
    Math.min(100000, Math.round(newBasePrice))
  );
  const oldBase = Math.max(1, product.basePrice);
  const ratio = cleanedBasePrice / oldBase;

  const updatedOptions =
    product.weightOptions && product.weightOptions.length > 0
      ? product.weightOptions.map((opt) => {
          const currentPricing = resolvePackPricing(product, opt);
          const isPrimary =
            opt.label.toLowerCase() === product.unitLabel.toLowerCase() ||
            opt.multiplier === 1;
          const nextSelling = isPrimary
            ? cleanedBasePrice
            : Math.max(1, Math.round(currentPricing.sellingPrice * ratio));
          const nextOpt: WeightOption = {
            label: opt.label,
            multiplier: opt.multiplier,
            sellingPrice: nextSelling,
            inStock: opt.inStock !== false,
          };
          if (typeof opt.mrp === 'number' && opt.mrp > 0) {
            nextOpt.mrp = opt.mrp;
          }
          return nextOpt;
        })
      : undefined;

  const updatedProduct: Product = {
    ...product,
    basePrice: cleanedBasePrice,
    weightOptions: updatedOptions,
  };
  const {safeId, payload} = buildProductPayload(updatedProduct, sortOrder);
  const path = `${PRODUCTS_COLLECTION}/${safeId}`;
  try {
    await setDoc(doc(db, PRODUCTS_COLLECTION, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleProductStockInFirestore(
  product: Product,
  nextInStock: boolean,
  sortOrder: number
): Promise<void> {
  // When re-enabling a product whose variants were all marked out of stock, restore variants to in stock too
  const nextOptions =
    nextInStock &&
    product.weightOptions &&
    product.weightOptions.length > 0 &&
    product.weightOptions.every((opt) => opt.inStock === false)
      ? product.weightOptions.map((opt) => ({...opt, inStock: true}))
      : product.weightOptions;

  const updatedProduct: Product = {
    ...product,
    inStock: nextInStock,
    weightOptions: nextOptions,
  };
  const {safeId, payload} = buildProductPayload(updatedProduct, sortOrder);
  const path = `${PRODUCTS_COLLECTION}/${safeId}`;
  try {
    await setDoc(doc(db, PRODUCTS_COLLECTION, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductFromFirestore(
  productId: string
): Promise<void> {
  const safeId = sanitizeDocId(productId, 'item');
  const path = `${PRODUCTS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, PRODUCTS_COLLECTION, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function replaceCatalogInFirestore(
  nextProducts: Product[],
  existingProductIds: string[]
): Promise<void> {
  const batch = writeBatch(db);
  const nextIds = new Set<string>();

  nextProducts.forEach((product, idx) => {
    const {safeId, payload} = buildProductPayload(product, idx);
    nextIds.add(safeId);
    batch.set(doc(db, PRODUCTS_COLLECTION, safeId), payload);
  });

  existingProductIds.forEach((oldId) => {
    const safeOld = sanitizeDocId(oldId, 'item');
    if (!nextIds.has(safeOld)) {
      batch.delete(doc(db, PRODUCTS_COLLECTION, safeOld));
    }
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, PRODUCTS_COLLECTION);
  }
}

// ---------- ADMIN PIN SYNC ----------

let hasAttemptedPinInit = false;

export function subscribeToAdminPin(
  onPin: (pin: string) => void,
  onError?: (friendlyMessage: string) => void
): () => void {
  const ref = doc(db, SETTINGS_COLLECTION, ADMIN_SETTINGS_DOC);
  const path = `${SETTINGS_COLLECTION}/${ADMIN_SETTINGS_DOC}`;

  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as {adminPin?: unknown};
        if (typeof data.adminPin === 'string' && /^\d{4}$/.test(data.adminPin)) {
          cacheAdminPin(data.adminPin);
          onPin(data.adminPin);
          return;
        }
      }

      onPin(getCachedAdminPin());

      if (!snap.exists() && !snap.metadata.fromCache && !hasAttemptedPinInit) {
        hasAttemptedPinInit = true;
        setDoc(ref, {
          adminPin: STORE_INFO.defaultAdminPin,
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          const info = formatFirestoreError(error, OperationType.CREATE, path);
          console.warn('Firestore Admin PIN Init:', info.error);
        });
      }
    },
    (error) => {
      const info = formatFirestoreError(error, OperationType.GET, path);
      console.warn('Firestore Admin PIN Listener:', info.error);
      onError?.(
        'Cloud Firestore could not sync Admin PIN. Check Firestore database & rules in tk-kirana-store.'
      );
    }
  );
}

export async function updateAdminPinInFirestore(newPin: string): Promise<void> {
  if (!/^\d{4}$/.test(newPin)) {
    throw new Error('Admin PIN must be exactly 4 digits.');
  }
  const path = `${SETTINGS_COLLECTION}/${ADMIN_SETTINGS_DOC}`;
  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, ADMIN_SETTINGS_DOC), {
      adminPin: newPin,
      updatedAt: serverTimestamp(),
    });
    cacheAdminPin(newPin);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- STORE SETTINGS (PINCODES, DELIVERY FEE, BUSINESS UPI) ----------

let hasAttemptedConfigInit = false;

export function subscribeToStoreConfig(
  onConfig: (config: StoreConfig) => void,
  onError?: (friendlyMessage: string) => void
): () => void {
  const ref = doc(db, SETTINGS_COLLECTION, STORE_CONFIG_DOC);
  const path = `${SETTINGS_COLLECTION}/${STORE_CONFIG_DOC}`;

  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const normalized = normalizeStoreConfig(
          snap.data() as Partial<StoreConfig>
        );
        cacheStoreConfig(normalized);
        onConfig(normalized);
        return;
      }

      onConfig(getCachedStoreConfig());

      if (!snap.exists() && !snap.metadata.fromCache && !hasAttemptedConfigInit) {
        hasAttemptedConfigInit = true;
        setDoc(ref, {
          ...DEFAULT_STORE_CONFIG,
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          const info = formatFirestoreError(error, OperationType.CREATE, path);
          console.warn('Firestore Store Config Init:', info.error);
        });
      }
    },
    (error) => {
      const info = formatFirestoreError(error, OperationType.GET, path);
      console.warn('Firestore Store Config Listener:', info.error);
      onError?.(
        'Could not sync Store Delivery & UPI settings. Publish updated firestore.rules in Firebase Console.'
      );
    }
  );
}

export async function updateStoreConfigInFirestore(
  config: StoreConfig
): Promise<StoreConfig> {
  const cleanedPincodes = Array.isArray(config.allowedPincodes)
    ? parsePincodeList(config.allowedPincodes.join(','))
    : [...DEFAULT_STORE_CONFIG.allowedPincodes];

  const normalized = normalizeStoreConfig({
    ...config,
    allowedPincodes:
      cleanedPincodes.length > 0
        ? cleanedPincodes
        : [...DEFAULT_STORE_CONFIG.allowedPincodes],
  });

  const path = `${SETTINGS_COLLECTION}/${STORE_CONFIG_DOC}`;
  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, STORE_CONFIG_DOC), {
      allowedPincodes: normalized.allowedPincodes,
      deliveryFee: normalized.deliveryFee,
      merchantUpiId: normalized.merchantUpiId,
      merchantName: normalized.merchantName,
      updatedAt: serverTimestamp(),
    });
    cacheStoreConfig(normalized);
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- LIVE ORDERS COLLECTION ----------

function normalizeOrderDoc(
  id: string,
  d: Partial<StoreOrder>
): StoreOrder {
  return {
    id: d.id || id,
    createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
    customerName: d.customerName || 'Customer',
    customerPhone: d.customerPhone || '',
    deliveryMode:
      d.deliveryMode === 'home_delivery' ? 'home_delivery' : 'store_pickup',
    pincode: d.pincode || '',
    address: d.address || '',
    items: Array.isArray(d.items) ? d.items : [],
    customItems: Array.isArray(d.customItems) ? d.customItems : [],
    subtotal: typeof d.subtotal === 'number' ? d.subtotal : 0,
    deliveryCharge: typeof d.deliveryCharge === 'number' ? d.deliveryCharge : 0,
    totalSavings: typeof d.totalSavings === 'number' ? d.totalSavings : 0,
    grandTotal: typeof d.grandTotal === 'number' ? d.grandTotal : 0,
    paymentMode:
      d.paymentMode === 'upi_online' ||
      d.paymentMode === 'upi_on_delivery' ||
      d.paymentMode === 'cod'
        ? d.paymentMode
        : 'cod',
    paymentStatus: d.paymentStatus === 'Paid' ? 'Paid' : 'Pending Verification',
    orderStatus:
      d.orderStatus === 'Packed' ||
      d.orderStatus === 'Delivered' ||
      d.orderStatus === 'Cancelled'
        ? d.orderStatus
        : 'New',
  };
}

export function subscribeToOrders(
  onOrders: (orders: StoreOrder[], isFromServer: boolean) => void,
  onError?: (friendlyMessage: string) => void
): () => void {
  const q = query(
    collection(db, ORDERS_COLLECTION),
    orderBy('createdAtMs', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: StoreOrder[] = snapshot.docs.map((snap) =>
        normalizeOrderDoc(snap.id, snap.data() as Partial<StoreOrder>)
      );

      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      cacheOrders(list);
      onOrders(list, !snapshot.metadata.fromCache);
    },
    (error) => {
      const info = formatFirestoreError(
        error,
        OperationType.LIST,
        ORDERS_COLLECTION
      );
      console.warn('Firestore Orders Listener:', info.error);
      onError?.(
        'Could not load live orders from Firestore. Publish updated firestore.rules for the orders collection in Firebase Console.'
      );
    }
  );
}

/**
 * Subscribes live to a single customer order by Order ID (no login required).
 */
export function subscribeToOrderById(
  orderId: string,
  onOrder: (order: StoreOrder | null) => void,
  onError?: (friendlyMessage: string) => void
): () => void {
  const safeId = sanitizeDocId(orderId.trim().toUpperCase(), 'TK');
  const ref = doc(db, ORDERS_COLLECTION, safeId);
  const path = `${ORDERS_COLLECTION}/${safeId}`;

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onOrder(null);
        return;
      }
      onOrder(normalizeOrderDoc(snap.id, snap.data() as Partial<StoreOrder>));
    },
    (error) => {
      const info = formatFirestoreError(error, OperationType.GET, path);
      console.warn('Firestore Track Order Listener:', info.error);
      onError?.(
        'Could not fetch live order status from Firestore. Please check your internet connection.'
      );
    }
  );
}

/**
 * Finds recent orders matching a customer's 10-digit mobile number (normalizing +91/spaces).
 */
export async function findOrdersByPhoneInFirestore(
  rawPhone: string
): Promise<StoreOrder[]> {
  const digits = rawPhone.replace(/\D/g, '');
  const targetLast10 = digits.slice(-10);
  if (targetLast10.length < 10) return [];

  const q = query(
    collection(db, ORDERS_COLLECTION),
    orderBy('createdAtMs', 'desc')
  );
  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => normalizeOrderDoc(d.id, d.data() as Partial<StoreOrder>))
      .filter((o) => {
        const orderDigits = o.customerPhone.replace(/\D/g, '');
        return orderDigits.slice(-10) === targetLast10;
      })
      .slice(0, 10);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ORDERS_COLLECTION);
  }
}

export async function createOrderInFirestore(order: StoreOrder): Promise<void> {
  const {safeId, payload} = buildOrderPayload(order, true);
  const path = `${ORDERS_COLLECTION}/${safeId}`;
  try {
    await setDoc(doc(db, ORDERS_COLLECTION, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderInFirestore(
  order: StoreOrder,
  updates: {
    orderStatus?: OrderStatus;
    paymentStatus?: PaymentStatus;
  }
): Promise<void> {
  const merged: StoreOrder = {
    ...order,
    orderStatus: updates.orderStatus ?? order.orderStatus,
    paymentStatus: updates.paymentStatus ?? order.paymentStatus,
  };
  const {safeId, payload} = buildOrderPayload(merged, false);
  const path = `${ORDERS_COLLECTION}/${safeId}`;
  try {
    await setDoc(doc(db, ORDERS_COLLECTION, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
