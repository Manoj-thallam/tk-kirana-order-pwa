import {
  CartItem,
  CustomCartItem,
  CustomerInfo,
  PAYMENT_MODE_LABELS,
  PaymentMode,
  Product,
  STORE_INFO,
  StoreOrder,
  WeightOption,
} from '../types/store';

const KEYS = {
  CART: 'tk_kirana_cart_v1',
  CUSTOM_ITEMS: 'tk_kirana_custom_items_v1',
  CUSTOMER: 'tk_kirana_customer_v2',
  RECENT_ORDERS: 'tk_kirana_recent_orders_v1',
} as const;

export interface SavedOrderRef {
  orderId: string;
  phone: string;
  createdAtMs: number;
  grandTotal: number;
}

export interface ResolvedPackPricing {
  sellingPrice: number;
  mrp?: number;
  savings: number;
  effectiveUnitRateText: string | null;
}

/**
 * Infers a numeric weight/volume multiplier in Kg or Litre from a pack label
 * (e.g., "250g" -> 0.25, "5 Kg" -> 5, "25 Kg Bag" -> 25, "500ml" -> 0.5, "2 Litre" -> 2).
 */
export function inferMultiplierFromLabel(label: string): number {
  const lower = label.trim().toLowerCase();
  const kgMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo)/);
  if (kgMatch) return parseFloat(kgMatch[1]);
  const gMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams)\b/);
  if (gMatch) return parseFloat(gMatch[1]) / 1000;
  const lMatch = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:l|lt|ltr|litre|litres|liter|liters)\b/
  );
  if (lMatch) return parseFloat(lMatch[1]);
  const mlMatch = lower.match(/(\d+(?:\.\d+)?)\s*ml\b/);
  if (mlMatch) return parseFloat(mlMatch[1]) / 1000;
  return 1;
}

/**
 * Detects the display unit ("kg" or "L") for showing effective bulk unit rate (e.g. "₹57/kg").
 */
function detectBulkUnitName(label: string): 'kg' | 'L' | null {
  const lower = label.toLowerCase();
  if (/(?:kg|kgs|kilo)/.test(lower)) return 'kg';
  if (/(?:litre|litres|liter|liters|\bltr\b|\blt\b|\d+\s*l\b)/.test(lower)) {
    return 'L';
  }
  return null;
}

export function getOptionPrice(product: Product, option?: WeightOption): number {
  return resolvePackPricing(product, option).sellingPrice;
}

/**
 * Computes Selling Price, optional MRP (only when strictly higher than sellingPrice),
 * total savings in ₹, and effective per-kg/per-L rate for larger bulk packs (> 1 kg/L).
 */
export function resolvePackPricing(
  product: Product,
  option?: WeightOption
): ResolvedPackPricing {
  if (!option) {
    const sellingPrice = Math.max(1, Math.round(product.basePrice));
    const rawMrp =
      typeof product.mrp === 'number' && product.mrp > sellingPrice
        ? Math.round(product.mrp)
        : undefined;
    return {
      sellingPrice,
      mrp: rawMrp,
      savings: rawMrp ? rawMrp - sellingPrice : 0,
      effectiveUnitRateText: null,
    };
  }

  const multiplier =
    typeof option.multiplier === 'number' && option.multiplier > 0
      ? option.multiplier
      : inferMultiplierFromLabel(option.label);

  let sellingPrice: number;
  if (typeof option.sellingPrice === 'number' && option.sellingPrice > 0) {
    sellingPrice = Math.round(option.sellingPrice);
  } else if (typeof option.customPrice === 'number' && option.customPrice > 0) {
    sellingPrice = Math.round(option.customPrice);
  } else if (
    product.pricingMode === 'unit' &&
    (!product.weightOptions || product.weightOptions.length <= 1)
  ) {
    sellingPrice = Math.max(1, Math.round(product.basePrice));
  } else {
    sellingPrice = Math.max(1, Math.round(product.basePrice * multiplier));
  }

  let candidateMrp: number | undefined;
  if (typeof option.mrp === 'number' && option.mrp > 0) {
    candidateMrp = Math.round(option.mrp);
  } else if (
    typeof product.mrp === 'number' &&
    product.mrp > 0 &&
    (!product.weightOptions || product.weightOptions.length <= 1)
  ) {
    candidateMrp = Math.round(product.mrp);
  }

  const mrp =
    candidateMrp && candidateMrp > sellingPrice ? candidateMrp : undefined;
  const savings = mrp ? mrp - sellingPrice : 0;

  let effectiveUnitRateText: string | null = null;
  const unitName = detectBulkUnitName(option.label);
  if (unitName && multiplier > 1) {
    const perUnit = Math.round((sellingPrice / multiplier) * 10) / 10;
    const formatted = Number.isInteger(perUnit)
      ? String(perUnit)
      : perUnit.toFixed(1);
    effectiveUnitRateText = `₹${formatted}/${unitName}`;
  }

  return {
    sellingPrice,
    mrp,
    savings,
    effectiveUnitRateText,
  };
}

export function isVariantInStock(
  product: Product,
  option?: WeightOption
): boolean {
  if (!product.inStock) return false;
  if (!option) return product.inStock;
  return option.inStock !== false;
}

export function hasAnyAvailableVariant(product: Product): boolean {
  if (!product.inStock) return false;
  if (!product.weightOptions || product.weightOptions.length === 0) {
    return product.inStock;
  }
  return product.weightOptions.some((opt) => opt.inStock !== false);
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function generateOrderId(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TK-${yy}${mm}${dd}-${rand}`;
}

export function parsePincodeList(raw: string): string[] {
  const matches = raw.match(/\d{6}/g) || [];
  return Array.from(new Set(matches)).slice(0, 50);
}

export function isPincodeAllowed(
  pincode: string,
  allowedPincodes: string[]
): boolean {
  const cleaned = pincode.replace(/\D/g, '');
  if (cleaned.length !== 6) return false;
  if (allowedPincodes.length === 0) return true;
  return allowedPincodes.includes(cleaned);
}

export function buildUpiIntentUrl(params: {
  upiId: string;
  merchantName: string;
  amount: number;
  orderId?: string;
}): string {
  const upiId = params.upiId.trim();
  const pn = params.merchantName.trim() || 'Sri Thallam Krishnaiah Kirana';
  const am = Math.max(0, Math.round(params.amount));
  const queryParts = [
    `pa=${encodeURIComponent(upiId)}`,
    `pn=${encodeURIComponent(pn)}`,
    `am=${am}`,
    `cu=INR`,
    `mc=5411`,
  ];
  if (params.orderId) {
    queryParts.push(`tr=${encodeURIComponent(params.orderId)}`);
    queryParts.push(`tn=${encodeURIComponent(`Order ${params.orderId}`)}`);
  }
  return `upi://pay?${queryParts.join('&')}`;
}

export function formatOrderTimestamp(ms: number): string {
  const dt = new Date(ms);
  const dateStr = dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${dateStr}, ${timeStr}`;
}

/**
 * Plays a gentle two-note chime via Web Audio API when a new order arrives live in Admin Panel.
 */
export function playNewOrderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66]; // A5 -> D6 soft retail bell
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
  } catch {
    // Ignore autoplay restrictions cleanly
  }
}

export function loadStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEYS.CART);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredCart(items: CartItem[]): void {
  try {
    localStorage.setItem(KEYS.CART, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors for cart cache
  }
}

export function loadStoredCustomItems(): CustomCartItem[] {
  try {
    const raw = localStorage.getItem(KEYS.CUSTOM_ITEMS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredCustomItems(items: CustomCartItem[]): void {
  try {
    localStorage.setItem(KEYS.CUSTOM_ITEMS, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

const DEFAULT_CUSTOMER: CustomerInfo = {
  name: '',
  phone: '',
  deliveryMode: 'store_pickup',
  pincode: '',
  address: '',
  paymentMode: 'cod',
};

export function loadStoredCustomer(): CustomerInfo {
  try {
    const raw =
      localStorage.getItem(KEYS.CUSTOMER) ||
      localStorage.getItem('tk_kirana_customer_v1');
    if (!raw) return {...DEFAULT_CUSTOMER};
    const parsed = JSON.parse(raw);
    const validPaymentModes: PaymentMode[] = [
      'upi_online',
      'upi_on_delivery',
      'cod',
    ];
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      deliveryMode:
        parsed.deliveryMode === 'home_delivery'
          ? 'home_delivery'
          : 'store_pickup',
      pincode: typeof parsed.pincode === 'string' ? parsed.pincode : '',
      address: typeof parsed.address === 'string' ? parsed.address : '',
      paymentMode: validPaymentModes.includes(parsed.paymentMode)
        ? parsed.paymentMode
        : 'cod',
    };
  } catch {
    return {...DEFAULT_CUSTOMER};
  }
}

export function saveStoredCustomer(customer: CustomerInfo): void {
  try {
    localStorage.setItem(KEYS.CUSTOMER, JSON.stringify(customer));
  } catch {
    // Ignore
  }
}

export function loadSavedOrders(): SavedOrderRef[] {
  try {
    const raw = localStorage.getItem(KEYS.RECENT_ORDERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedOrderRef =>
        Boolean(item) &&
        typeof item.orderId === 'string' &&
        item.orderId.trim().length > 0
    );
  } catch {
    return [];
  }
}

export function saveCustomerOrderRef(order: StoreOrder): SavedOrderRef[] {
  const existing = loadSavedOrders().filter((o) => o.orderId !== order.id);
  const next: SavedOrderRef[] = [
    {
      orderId: order.id,
      phone: order.customerPhone,
      createdAtMs: order.createdAtMs,
      grandTotal: order.grandTotal,
    },
    ...existing,
  ].slice(0, 10);

  try {
    localStorage.setItem(KEYS.RECENT_ORDERS, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

/**
 * Compresses and center-crops an uploaded/captured photo into a clean square JPEG data URL
 * suitable for storing cleanly in Firestore documents.
 */
export function compressImageToDataUrl(
  file: File,
  targetSize = 360,
  quality = 0.72
): Promise<{dataUrl: string; sizeKb: number}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.fillStyle = '#F7F5F0';
        ctx.fillRect(0, 0, targetSize, targetSize);

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(
          img,
          sx,
          sy,
          minSide,
          minSide,
          0,
          0,
          targetSize,
          targetSize
        );

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const sizeKb = Math.round((dataUrl.length * 3) / 4 / 1024);
        resolve({dataUrl, sizeKb});
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function buildWhatsAppOrderText(order: StoreOrder): string {
  const paymentLabel = PAYMENT_MODE_LABELS[order.paymentMode];
  const deliveryLabel =
    order.deliveryMode === 'home_delivery'
      ? `Home Delivery (హోమ్ డెలివరీ - ₹${order.deliveryCharge})`
      : 'Store Pickup (స్టోర్ పికప్ - ₹0 Free)';

  const lines: string[] = [
    `*${STORE_INFO.teName}*`,
    `_(${STORE_INFO.enName})_`,
    `--------------------------------`,
    `*కొత్త ఆర్డర్ / NEW GROCERY ORDER*`,
    `*Order ID:* ${order.id}`,
    `Date: ${formatOrderTimestamp(order.createdAtMs)}`,
    ``,
    `*కస్టమర్ వివరాలు / Customer Details:*`,
    `• పేరు (Name): ${order.customerName}`,
    `• ఫోన్ (Phone): ${order.customerPhone}`,
    `• డెలివరీ (Delivery Mode): ${deliveryLabel}`,
  ];

  if (order.deliveryMode === 'home_delivery') {
    if (order.pincode) {
      lines.push(`• పిన్ కోడ్ (Pincode): ${order.pincode}`);
    }
    if (order.address) {
      lines.push(`• చిరునామా (Address): ${order.address}`);
    }
  }

  lines.push(`• చెల్లింపు విధానం (Payment): ${paymentLabel.en}`);
  lines.push(``);

  if (order.items.length > 0) {
    lines.push(`*సరుకుల జాబితా / Order Items:*`);
    order.items.forEach((item, index) => {
      lines.push(
        `${index + 1}. ${item.teName} (${item.enName}) — ${item.optionLabel} × ${item.quantity} = ₹${item.lineTotal.toLocaleString('en-IN')}`
      );
    });
    lines.push(``);
  }

  if (order.customItems.length > 0) {
    lines.push(`*ఇతర సరుకులు / Custom Items:*`);
    order.customItems.forEach((item, index) => {
      lines.push(
        `${index + 1}. ${item.name}${item.quantityText ? ` — ${item.quantityText}` : ''}`
      );
    });
    lines.push(`_(Custom item prices will be confirmed by the store)_`);
    lines.push(``);
  }

  lines.push(`--------------------------------`);
  lines.push(
    `Items Total (సరుకుల మొత్తం): ₹${order.subtotal.toLocaleString('en-IN')}`
  );
  lines.push(
    `Delivery Charge (డెలివరీ ఛార్జీ): ${
      order.deliveryCharge > 0
        ? `₹${order.deliveryCharge.toLocaleString('en-IN')}`
        : '₹0 (Free)'
    }`
  );
  lines.push(
    `*గ్రాండ్ టోటల్ / Grand Total: ₹${order.grandTotal.toLocaleString('en-IN')}*`
  );

  if (order.totalSavings > 0) {
    lines.push(
      `*మొత్తం ఆదా / Total Savings on MRP: ₹${order.totalSavings.toLocaleString('en-IN')}*`
    );
  }

  if (order.paymentMode === 'upi_online') {
    lines.push(``);
    lines.push(
      `_(Online UPI చెల్లింపు చేసిన తర్వాత స్క్రీన్‌షాట్ ఇక్కడ షేర్ చేయండి / Please attach your UPI payment screenshot here.)_`
    );
  }

  lines.push(``);
  lines.push(`ధన్యవాదాలు! (Thank you for ordering!)`);

  return lines.join('\n');
}

export function buildWhatsAppOrderUrl(message: string): string {
  return `https://wa.me/${STORE_INFO.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppStatusUpdateMessage(
  order: StoreOrder,
  appUrl?: string
): string {
  let statusEn = 'Order Received';
  let statusTe = 'మీ ఆర్డర్ మాకు అందింది';

  if (order.orderStatus === 'Packed') {
    if (order.deliveryMode === 'store_pickup') {
      statusEn = 'Packed & Ready for Pickup';
      statusTe = 'మీ సరుకులు ప్యాక్ చేసి సిద్ధంగా ఉన్నాయి — షాపులో తీసుకోవచ్చు';
    } else {
      statusEn = 'Packed & Out for Delivery';
      statusTe = 'మీ సరుకులు ప్యాక్ అయ్యాయి — త్వరలో మీ ఇంటికి డెలివరీ అవుతాయి';
    }
  } else if (order.orderStatus === 'Delivered') {
    statusEn = 'Delivered';
    statusTe = 'మీ ఆర్డర్ డెలివరీ పూర్తయింది';
  } else if (order.orderStatus === 'Cancelled') {
    statusEn = 'Cancelled';
    statusTe = 'మీ ఆర్డర్ రద్దు చేయబడింది';
  }

  const lines: string[] = [
    `*${STORE_INFO.teName}*`,
    `_(${STORE_INFO.enName})_`,
    `--------------------------------`,
    `*ఆర్డర్ స్టేటస్ అప్‌డేట్ / ORDER STATUS UPDATE*`,
    `నమస్కారం ${order.customerName} గారు,`,
    ``,
    `• *Order ID:* ${order.id}`,
    `• *Status:* *${statusEn}*`,
    `  (${statusTe})`,
    `• *Delivery Mode:* ${
      order.deliveryMode === 'home_delivery'
        ? 'Home Delivery (హోమ్ డెలివరీ)'
        : 'Store Pickup (స్టోర్ పికప్)'
    }`,
    `• *Payment Status:* ${order.paymentStatus}`,
    ``,
  ];

  if (order.items.length > 0) {
    lines.push(`*సరుకుల వివరాలు / Order Items:*`);
    order.items.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. ${item.teName} (${item.enName}) — ${item.optionLabel} × ${item.quantity} = ₹${item.lineTotal.toLocaleString('en-IN')}`
      );
    });
  }

  if (order.customItems.length > 0) {
    order.customItems.forEach((item, idx) => {
      lines.push(
        `• Custom ${idx + 1}: ${item.name}${item.quantityText ? ` — ${item.quantityText}` : ''}`
      );
    });
  }

  lines.push(``);
  lines.push(
    `*మొత్తం బిల్లు / Grand Total: ₹${order.grandTotal.toLocaleString('en-IN')}*`
  );
  lines.push(`--------------------------------`);
  lines.push(
    `యాప్‌లో "Track My Order" ద్వారా మీ ఆర్డర్ లైవ్ స్టేటస్ ఎప్పుడైనా చెక్ చేయవచ్చు.`
  );
  lines.push(
    `Check your live order status anytime in our app${appUrl ? `: ${appUrl}` : '.'}`
  );
  lines.push(``);
  lines.push(`ధన్యవాదాలు! (Thank you for shopping with us!)`);

  return lines.join('\n');
}

export function buildWhatsAppStatusUpdateUrl(
  order: StoreOrder,
  appUrl?: string
): string {
  const digits = order.customerPhone.replace(/\D/g, '');
  const waPhone =
    digits.length === 10
      ? `91${digits}`
      : digits.startsWith('0') && digits.length === 11
      ? `91${digits.slice(1)}`
      : digits;
  const text = buildWhatsAppStatusUpdateMessage(order, appUrl);
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppOtpUrl(otpCode: string): string {
  const msg = [
    `*${STORE_INFO.enName}*`,
    `Admin PIN Reset Verification Code (OTP): *${otpCode}*`,
    ``,
    `Enter this 4-digit code in the Store Admin recovery screen to set a new PIN.`,
  ].join('\n');
  return `https://wa.me/${STORE_INFO.whatsappNumber}?text=${encodeURIComponent(msg)}`;
}
