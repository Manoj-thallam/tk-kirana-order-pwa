export type CategoryId =
  | 'all'
  | 'rice_grains'
  | 'pulses_dals'
  | 'oils_ghee'
  | 'spices_masalas'
  | 'snacks_beverages'
  | 'household_care'
  | 'pooja_needs';

export interface CategoryMeta {
  id: CategoryId;
  en: string;
  te: string;
}

export interface WeightOption {
  label: string;
  /** Weight/volume multiplier in Kg or Litre (e.g. 0.25 for 250g, 1 for 1 Kg, 5 for 5 Kg) */
  multiplier: number;
  /** Actual store selling price in INR for this pack size */
  sellingPrice?: number;
  /** Optional printed MRP in INR for strikethrough discount display */
  mrp?: number;
  /** Per-variant stock availability (defaults to true if omitted) */
  inStock?: boolean;
  /** Legacy override field kept for backward compatibility with existing Firestore docs */
  customPrice?: number;
}

export type PricingMode = 'weight' | 'unit';

export interface Product {
  id: string;
  teName: string;
  enName: string;
  keywords?: string; // Phonetic Telugu & search aliases (e.g., "biyyam rice sona")
  category: Exclude<CategoryId, 'all'>;
  pricingMode: PricingMode;
  /** Base/primary selling price in INR (per 1 Kg/Litre or primary pack) */
  basePrice: number;
  /** Optional base/primary MRP in INR */
  mrp?: number;
  /** Display unit label for primary pack: e.g., "1 Kg", "1 Litre Pouch", "200g Pack" */
  unitLabel: string;
  /** Selectable pack sizes/weights with explicit per-pack MRP, Selling Price & Stock */
  weightOptions?: WeightOption[];
  image: string;
  inStock: boolean;
}

export interface CartItem {
  key: string; // `${productId}__${optionLabel}`
  productId: string;
  teName: string;
  enName: string;
  optionLabel: string;
  /** Actual store selling price per selected pack */
  unitPrice: number;
  /** Optional MRP per selected pack (for Total Savings on MRP calculation) */
  mrp?: number;
  quantity: number;
  image: string;
}

export interface CustomCartItem {
  id: string;
  name: string;
  quantityText: string;
}

export type DeliveryMode = 'home_delivery' | 'store_pickup';

export type PaymentMode = 'upi_online' | 'upi_on_delivery' | 'cod';

export type PaymentStatus = 'Pending Verification' | 'Paid';

export type OrderStatus = 'New' | 'Packed' | 'Delivered' | 'Cancelled';

export interface CustomerInfo {
  name: string;
  phone: string;
  deliveryMode: DeliveryMode;
  pincode: string;
  address: string;
  paymentMode: PaymentMode;
}

export interface StoreConfig {
  allowedPincodes: string[];
  deliveryFee: number;
  merchantUpiId: string;
  merchantName: string;
}

export interface OrderLineItem {
  productId: string;
  teName: string;
  enName: string;
  optionLabel: string;
  unitPrice: number;
  mrp?: number;
  quantity: number;
  lineTotal: number;
}

export interface StoreOrder {
  id: string;
  createdAtMs: number;
  customerName: string;
  customerPhone: string;
  deliveryMode: DeliveryMode;
  pincode: string;
  address: string;
  items: OrderLineItem[];
  customItems: CustomCartItem[];
  subtotal: number;
  deliveryCharge: number;
  totalSavings: number;
  grandTotal: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  allowedPincodes: ['518122'],
  deliveryFee: 30,
  merchantUpiId: 'BHARATPE.90061640212@fbpe',
  merchantName: 'Sri Thallam Krishnaiah Kirana Store',
};

export const STORE_INFO = {
  teName: 'శ్రీ తల్లం కృష్ణయ్య కిరాణం & జనరల్ స్టోర్',
  enName: 'Sri Thallam Krishnaiah Kirana & General Store',
  shortName: 'TK Kirana',
  whatsappNumber: '917981375758',
  displayPhone: '+91 79813 75758',
  defaultAdminPin: '1234',
  masterRecoveryCode: 'OWK9988',
} as const;

export const CATEGORIES: CategoryMeta[] = [
  {id: 'all', en: 'All', te: 'అన్నీ'},
  {id: 'rice_grains', en: 'Rice & Grains', te: 'బియ్యం & ధాన్యాలు'},
  {id: 'pulses_dals', en: 'Pulses & Dals', te: 'పప్పు దినుసులు'},
  {id: 'oils_ghee', en: 'Oils & Ghee', te: 'నూనెలు & నెయ్యి'},
  {id: 'spices_masalas', en: 'Spices & Masalas', te: 'మసాలాలు'},
  {id: 'snacks_beverages', en: 'Snacks & Beverages', te: 'స్నాక్స్ & పానీయాలు'},
  {id: 'household_care', en: 'Household & Care', te: 'ఇంటి అవసరాలు'},
  {id: 'pooja_needs', en: 'Pooja Needs', te: 'పూజ సామాగ్రి'},
];

export const STANDARD_WEIGHT_PRESETS: WeightOption[] = [
  {label: '100g', multiplier: 0.1, inStock: true},
  {label: '250g', multiplier: 0.25, inStock: true},
  {label: '500g', multiplier: 0.5, inStock: true},
  {label: '1 Kg', multiplier: 1, inStock: true},
  {label: '2 Kg', multiplier: 2, inStock: true},
  {label: '5 Kg', multiplier: 5, inStock: true},
  {label: '10 Kg', multiplier: 10, inStock: true},
  {label: '25 Kg', multiplier: 25, inStock: true},
];

export const PAYMENT_MODE_LABELS: Record<
  PaymentMode,
  {en: string; te: string; short: string}
> = {
  upi_online: {
    en: 'Pay Online Now (PhonePe / GPay / UPI)',
    te: 'ఇప్పుడే ఆన్‌లైన్ చెల్లింపు (UPI)',
    short: 'Online UPI',
  },
  upi_on_delivery: {
    en: 'UPI on Delivery',
    te: 'డెలివరీ వద్ద QR స్కాన్',
    short: 'UPI on Delivery',
  },
  cod: {
    en: 'Cash on Delivery (COD)',
    te: 'నగదు (COD)',
    short: 'COD (Cash)',
  },
};
