import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Home,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  CartItem,
  CustomCartItem,
  CustomerInfo,
  DeliveryMode,
  OrderLineItem,
  PaymentMode,
  StoreConfig,
  StoreOrder,
} from '../types/store';
import {
  buildWhatsAppOrderText,
  buildWhatsAppOrderUrl,
  formatINR,
  generateOrderId,
  isPincodeAllowed,
} from '../utils/storage';
import {ProductImage} from './ProductImage';
import {UpiQrCode} from './UpiQrCode';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  customItems: CustomCartItem[];
  customer: CustomerInfo;
  storeConfig: StoreConfig;
  onUpdateCustomer: (next: CustomerInfo) => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveCustomItem: (id: string) => void;
  onClearCart: () => void;
  onPlaceOrder: (order: StoreOrder) => Promise<void>;
}

const PINCODE_BLOCKED_MSG =
  "క్షమించండి, ఈ పిన్ కోడ్‌కు హోమ్ డెలివరీ లేదు. మీరు 'Store Pickup' ఎంచుకోవచ్చు.";

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cartItems,
  customItems,
  customer,
  storeConfig,
  onUpdateCustomer,
  onUpdateQty,
  onRemoveCustomItem,
  onClearCart,
  onPlaceOrder,
}) => {
  const [formError, setFormError] = useState<string | null>(null);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<{
    order: StoreOrder;
    url: string;
    text: string;
    savedToCloud: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const {subtotal, totalSavings} = useMemo(
    () =>
      cartItems.reduce(
        (acc, item) => {
          acc.subtotal += item.unitPrice * item.quantity;
          if (item.mrp && item.mrp > item.unitPrice) {
            acc.totalSavings += (item.mrp - item.unitPrice) * item.quantity;
          }
          return acc;
        },
        {subtotal: 0, totalSavings: 0}
      ),
    [cartItems]
  );

  const totalUnits = useMemo(
    () =>
      cartItems.reduce((sum, item) => sum + item.quantity, 0) +
      customItems.length,
    [cartItems, customItems]
  );

  const hasValidName = customer.name.trim().length > 0;
  const hasValidPhone = customer.phone.replace(/\D/g, '').length >= 10;
  const cleanedPincode = customer.pincode.replace(/\D/g, '').slice(0, 6);
  const pincodeIsSixDigits = cleanedPincode.length === 6;
  const pincodeValid =
    customer.deliveryMode !== 'home_delivery' ||
    isPincodeAllowed(cleanedPincode, storeConfig.allowedPincodes);
  const showPincodeBlocked =
    customer.deliveryMode === 'home_delivery' &&
    pincodeIsSixDigits &&
    !pincodeValid;
  const hasValidAddress = customer.address.trim().length > 0;

  const isCheckoutReadyForPayment =
    customer.deliveryMode === 'store_pickup'
      ? hasValidName && hasValidPhone
      : hasValidName &&
        hasValidPhone &&
        pincodeIsSixDigits &&
        pincodeValid &&
        hasValidAddress;

  const allowedPinsDisplay =
    storeConfig.allowedPincodes.length > 0
      ? storeConfig.allowedPincodes.join(', ')
      : '518122';

  const deliveryCharge =
    customer.deliveryMode === 'home_delivery' ? storeConfig.deliveryFee : 0;
  const grandTotal = subtotal + deliveryCharge;

  if (!isOpen) return null;

  const setDeliveryMode = (mode: DeliveryMode) => {
    onUpdateCustomer({...customer, deliveryMode: mode});
    setFormError(null);
  };

  const setPaymentMode = (mode: PaymentMode) => {
    onUpdateCustomer({...customer, paymentMode: mode});
    setFormError(null);
  };

  const handlePlaceOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (cartItems.length === 0 && customItems.length === 0) {
      setFormError('Your cart is empty. Please add items first.');
      return;
    }

    if (!customer.name.trim()) {
      setFormError(
        'Please enter Customer Name (దయచేసి మీ పేరు నమోదు చేయండి).'
      );
      return;
    }

    const cleanPhone = customer.phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setFormError(
        'Please enter a valid 10-digit Phone Number (సరైన 10 అంకెల ఫోన్ నంబర్ ఇవ్వండి).'
      );
      return;
    }

    if (customer.deliveryMode === 'home_delivery') {
      if (cleanedPincode.length !== 6) {
        setFormError(
          'Please enter a valid 6-digit Pincode for Home Delivery (6 అంకెల పిన్ కోడ్ నమోదు చేయండి).'
        );
        return;
      }
      if (!isPincodeAllowed(cleanedPincode, storeConfig.allowedPincodes)) {
        setFormError(PINCODE_BLOCKED_MSG);
        return;
      }
      if (!customer.address.trim()) {
        setFormError(
          'Please enter Delivery Address / Landmark (ఇంటి చిరునామా నమోదు చేయండి).'
        );
        return;
      }
    }

    const orderId = generateOrderId();
    const orderItems: OrderLineItem[] = cartItems.map((item) => ({
      productId: item.productId,
      teName: item.teName,
      enName: item.enName,
      optionLabel: item.optionLabel,
      unitPrice: item.unitPrice,
      mrp: item.mrp,
      quantity: item.quantity,
      lineTotal: item.unitPrice * item.quantity,
    }));

    const newOrder: StoreOrder = {
      id: orderId,
      createdAtMs: Date.now(),
      customerName: customer.name.trim(),
      customerPhone: customer.phone.trim(),
      deliveryMode: customer.deliveryMode,
      pincode: customer.deliveryMode === 'home_delivery' ? cleanedPincode : '',
      address:
        customer.deliveryMode === 'home_delivery'
          ? customer.address.trim()
          : '',
      items: orderItems,
      customItems: customItems.map((c) => ({...c})),
      subtotal,
      deliveryCharge,
      totalSavings,
      grandTotal,
      paymentMode: customer.paymentMode,
      paymentStatus: 'Pending Verification',
      orderStatus: 'New',
    };

    setIsPlacingOrder(true);
    let savedToCloud = false;
    try {
      await onPlaceOrder(newOrder);
      savedToCloud = true;
    } catch (err) {
      console.warn('Could not save order to Firestore:', err);
      savedToCloud = false;
    } finally {
      setIsPlacingOrder(false);
    }

    const messageText = buildWhatsAppOrderText(newOrder);
    const waUrl = buildWhatsAppOrderUrl(messageText);

    setSubmittedOrder({
      order: newOrder,
      url: waUrl,
      text: messageText,
      savedToCloud,
    });

    // Programmatic anchor navigation avoids popup blocking & iframe restrictions
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyReceipt = async () => {
    if (!submittedOrder) return;
    try {
      await navigator.clipboard.writeText(submittedOrder.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleClose = () => {
    setSubmittedOrder(null);
    setFormError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart and Order Checkout"
    >
      <div
        className="relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-4 border-b border-stone-200 px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Your Order Cart · మీ కార్ట్
              </h2>
              <p className="text-xs text-stone-500 tabular-nums">
                {totalUnits} {totalUnits === 1 ? 'item' : 'items'} · Total{' '}
                {formatINR(grandTotal)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
            aria-label="Close Cart"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {submittedOrder ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                      <span>Order Placed! · ఆర్డర్ నమోదు అయింది</span>
                    </p>
                    <p className="text-xs font-bold text-[#15803D] mt-1 tabular-nums">
                      Order ID: {submittedOrder.order.id}
                    </p>
                  </div>
                  <span className="text-base font-extrabold text-stone-900 tabular-nums">
                    {formatINR(submittedOrder.order.grandTotal)}
                  </span>
                </div>

                <p className="text-xs text-emerald-900/90 leading-relaxed">
                  {submittedOrder.savedToCloud
                    ? 'Your order has been saved live to the store dashboard. Tap below to send your order details on WhatsApp.'
                    : 'Tap the green button below to send your complete order directly to Sri Thallam Krishnaiah Kirana & General Store on WhatsApp.'}
                </p>

                <div className="pt-1 flex flex-wrap gap-2">
                  <a
                    href={submittedOrder.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-[#15803D] text-white text-sm font-bold hover:bg-[#166534] inline-flex items-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Open WhatsApp Now</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyReceipt}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white border border-emerald-700/25 text-emerald-900 text-xs font-semibold hover:bg-emerald-100/60 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-700" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy Receipt</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Dynamic UPI QR & Intent Pay Box on confirmation if Online UPI selected */}
              {submittedOrder.order.paymentMode === 'upi_online' && (
                <UpiQrCode
                  upiId={storeConfig.merchantUpiId}
                  merchantName={storeConfig.merchantName}
                  amount={submittedOrder.order.grandTotal}
                  orderId={submittedOrder.order.id}
                />
              )}

              <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4">
                <p className="text-xs font-semibold text-stone-500 mb-2">
                  WhatsApp Order Message Preview
                </p>
                <pre className="whitespace-pre-wrap font-sans text-xs text-stone-800 leading-relaxed">
                  {submittedOrder.text}
                </pre>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittedOrder(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-stone-300 text-stone-700 text-sm font-semibold hover:bg-stone-50 cursor-pointer"
                >
                  Back to Cart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearCart();
                    setSubmittedOrder(null);
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 cursor-pointer"
                >
                  Done &amp; Clear Cart
                </button>
              </div>
            </div>
          ) : cartItems.length === 0 && customItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-16 h-16 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mb-4">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <p className="text-base font-bold text-stone-800">
                Your cart is empty
              </p>
              <p className="text-sm text-stone-500 mt-1">
                మీ కార్ట్ ఖాళీగా ఉంది. కావలసిన సరుకులను ఎంచుకోండి.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] cursor-pointer"
              >
                Browse Groceries
              </button>
            </div>
          ) : (
            <>
              {/* Itemized Catalog Products */}
              {cartItems.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-stone-500">
                      Selected Items ({cartItems.length})
                    </h3>
                    <button
                      type="button"
                      onClick={onClearCart}
                      className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>

                  <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white overflow-hidden">
                    {cartItems.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center gap-3 p-3"
                      >
                        <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-stone-100">
                          <ProductImage src={item.image} alt={item.enName} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-stone-900 truncate">
                            {item.teName}
                          </p>
                          <p className="text-xs text-stone-500 truncate">
                            {item.enName} · {item.optionLabel}
                          </p>
                          <p className="text-xs font-semibold text-emerald-800 mt-0.5 tabular-nums flex items-baseline gap-1.5 flex-wrap">
                            <span>
                              {formatINR(item.unitPrice)} × {item.quantity} ={' '}
                              <span className="font-extrabold">
                                {formatINR(item.unitPrice * item.quantity)}
                              </span>
                            </span>
                            {item.mrp && item.mrp > item.unitPrice && (
                              <span className="text-[11px] font-medium text-stone-400 line-through">
                                {formatINR(item.mrp * item.quantity)}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="inline-flex items-center rounded-xl border border-stone-200 bg-stone-50 shrink-0">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, -1)}
                            className="min-w-[36px] min-h-[38px] flex items-center justify-center text-stone-700 hover:bg-stone-200/70 rounded-l-xl cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[24px] text-center text-xs font-bold text-stone-900 tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, 1)}
                            className="min-w-[36px] min-h-[38px] flex items-center justify-center text-stone-700 hover:bg-stone-200/70 rounded-r-xl cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom Items List */}
              {customItems.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-stone-500">
                    Custom Items / ఇతర సరుకులు ({customItems.length})
                  </h3>
                  <div className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-stone-50/70">
                    {customItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-stone-900 truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-stone-500">
                            Qty: {item.quantityText} · Price confirmed at store
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveCustomItem(item.id)}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label={`Remove ${item.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Checkout Details Form */}
              <form
                id="whatsapp-checkout-form"
                onSubmit={handlePlaceOrderSubmit}
                className="space-y-5 pt-1"
              >
                {/* 1. Customer Name & Phone */}
                <div className="space-y-3.5">
                  <h3 className="text-sm font-bold text-stone-900 border-b border-stone-100 pb-2">
                    Customer Details · కస్టమర్ వివరాలు
                  </h3>

                  <div>
                    <label
                      htmlFor="cust-name"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Customer Name (కస్టమర్ పేరు){' '}
                      <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="cust-name"
                      type="text"
                      required
                      value={customer.name}
                      onChange={(e) => {
                        onUpdateCustomer({...customer, name: e.target.value});
                        setFormError(null);
                      }}
                      placeholder="మీ పూర్తి పేరు / Your Full Name"
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-emerald-700/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cust-phone"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Phone Number (ఫోన్ నంబర్){' '}
                      <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="cust-phone"
                      type="tel"
                      inputMode="numeric"
                      required
                      value={customer.phone}
                      onChange={(e) => {
                        onUpdateCustomer({...customer, phone: e.target.value});
                        setFormError(null);
                      }}
                      placeholder="10-digit mobile number"
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-emerald-700/15 tabular-nums"
                    />
                  </div>
                </div>

                {/* 2. Delivery Mode & Pincode Validation */}
                <div className="space-y-3">
                  <span className="block text-xs font-bold text-stone-700">
                    Delivery Type · డెలివరీ విధానం
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('store_pickup')}
                      className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 cursor-pointer ${
                        customer.deliveryMode === 'store_pickup'
                          ? 'bg-emerald-50/80 border-[#15803D] text-emerald-950 shadow-xs'
                          : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <Store
                        className={`w-4 h-4 shrink-0 ${
                          customer.deliveryMode === 'store_pickup'
                            ? 'text-[#15803D]'
                            : 'text-stone-400'
                        }`}
                      />
                      <span className="leading-tight">
                        <span className="block text-xs font-bold">
                          Store Pickup
                        </span>
                        <span className="block text-[11px] font-medium text-stone-600">
                          స్టోర్ పికప్ - ₹0 Free
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryMode('home_delivery')}
                      className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 cursor-pointer ${
                        customer.deliveryMode === 'home_delivery'
                          ? 'bg-emerald-50/80 border-[#15803D] text-emerald-950 shadow-xs'
                          : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <Home
                        className={`w-4 h-4 shrink-0 ${
                          customer.deliveryMode === 'home_delivery'
                            ? 'text-[#15803D]'
                            : 'text-stone-400'
                        }`}
                      />
                      <span className="leading-tight">
                        <span className="block text-xs font-bold">
                          Home Delivery
                        </span>
                        <span className="block text-[11px] font-medium text-stone-600 tabular-nums">
                          హోమ్ డెలివరీ - {formatINR(storeConfig.deliveryFee)}{' '}
                          ఛార్జీ
                        </span>
                      </span>
                    </button>
                  </div>

                  {/* Home Delivery Pincode & Address Inputs */}
                  {customer.deliveryMode === 'home_delivery' && (
                    <div className="space-y-3 rounded-2xl bg-stone-50/80 border border-stone-200 p-3.5">
                      <div>
                        <label
                          htmlFor="cust-pincode"
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          6-Digit Delivery Pincode (పిన్ కోడ్){' '}
                          <span className="text-red-600">*</span>
                        </label>
                        <input
                          id="cust-pincode"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={customer.pincode}
                          onChange={(e) => {
                            const digits = e.target.value
                              .replace(/\D/g, '')
                              .slice(0, 6);
                            onUpdateCustomer({...customer, pincode: digits});
                            setFormError(null);
                          }}
                          placeholder={`e.g. ${storeConfig.allowedPincodes[0] || '518122'}`}
                          className={`w-full min-h-[44px] px-3.5 rounded-xl bg-white border text-sm font-bold tracking-wider tabular-nums focus:outline-none focus:ring-2 ${
                            showPincodeBlocked
                              ? 'border-red-400 text-red-900 focus:border-red-500 focus:ring-red-500/15'
                              : pincodeIsSixDigits && pincodeValid
                              ? 'border-[#15803D] text-emerald-950 focus:border-[#15803D] focus:ring-emerald-700/15'
                              : 'border-stone-200 text-stone-900 focus:border-[#15803D] focus:ring-emerald-700/15'
                          }`}
                        />

                        {/* Live Pincode Availability Feedback */}
                        {showPincodeBlocked ? (
                          <div
                            role="alert"
                            className="mt-2 rounded-xl bg-red-50 border border-red-200 p-3 space-y-2"
                          >
                            <p className="text-xs font-bold text-red-800 flex items-start gap-1.5 leading-relaxed">
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{PINCODE_BLOCKED_MSG}</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => setDeliveryMode('store_pickup')}
                              className="min-h-[36px] px-3 rounded-lg bg-white border border-red-300 text-red-800 text-xs font-bold hover:bg-red-100/60 cursor-pointer"
                            >
                              Switch to Store Pickup (₹0 Free)
                            </button>
                          </div>
                        ) : pincodeIsSixDigits && pincodeValid ? (
                          <p className="mt-1.5 text-[11px] font-semibold text-[#15803D] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Home Delivery available for {cleanedPincode} (
                              {formatINR(storeConfig.deliveryFee)} delivery
                              charge)
                            </span>
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-stone-500">
                            Delivery serviceable pincode(s):{' '}
                            <span className="font-semibold text-stone-700 tabular-nums">
                              {storeConfig.allowedPincodes.join(', ')}
                            </span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="cust-address"
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          Full Delivery Address / Landmark (పూర్తి చిరునామా){' '}
                          <span className="text-red-600">*</span>
                        </label>
                        <textarea
                          id="cust-address"
                          rows={2}
                          required
                          value={customer.address}
                          onChange={(e) => {
                            onUpdateCustomer({
                              ...customer,
                              address: e.target.value,
                            });
                            setFormError(null);
                          }}
                          placeholder="House No, Street, Area / Landmark (ఇంటి నంబర్, వీధి, ల్యాండ్‌మార్క్)"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-emerald-700/15 resize-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Bill Summary Breakdown */}
                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-700/15 px-4 py-3.5 space-y-2 tabular-nums">
                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <span>Items Total · సరుకుల మొత్తం</span>
                    <span className="font-bold text-stone-900">
                      {formatINR(subtotal)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-stone-700">
                    <span>
                      Delivery Charge · డెలివరీ ఛార్జీ (
                      {customer.deliveryMode === 'home_delivery'
                        ? 'Home Delivery'
                        : 'Store Pickup'}
                      )
                    </span>
                    <span
                      className={`font-bold ${
                        deliveryCharge === 0
                          ? 'text-[#15803D]'
                          : 'text-stone-900'
                      }`}
                    >
                      {deliveryCharge > 0
                        ? `+ ${formatINR(deliveryCharge)}`
                        : '₹0 Free'}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-emerald-700/15 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-emerald-950">
                        Grand Total · మొత్తం చెల్లించాల్సినది
                      </p>
                      {customItems.length > 0 && (
                        <p className="text-[11px] text-emerald-900/75">
                          + {customItems.length} custom item(s) billed at store
                        </p>
                      )}
                    </div>
                    <p className="text-xl font-extrabold text-[#15803D]">
                      {formatINR(grandTotal)}
                    </p>
                  </div>

                  {totalSavings > 0 && (
                    <div className="pt-2 border-t border-emerald-700/15 flex items-center justify-between text-xs font-bold text-[#15803D]">
                      <span>Total Savings on MRP · మొత్తం ఆదా</span>
                      <span>{formatINR(totalSavings)}</span>
                    </div>
                  )}
                </div>

                {/* 4. Payment Mode Options (revealed only when required customer & delivery fields are valid) */}
                {isCheckoutReadyForPayment ? (
                  <div className="space-y-2.5">
                    <span className="block text-xs font-bold text-stone-700">
                      Payment Option · చెల్లింపు విధానం
                    </span>

                    <div className="space-y-2" role="radiogroup" aria-label="Payment Method">
                      {/* Option A: Pay Online Now (UPI + Dynamic QR) */}
                      <button
                        type="button"
                        role="radio"
                        aria-checked={customer.paymentMode === 'upi_online'}
                        onClick={() => setPaymentMode('upi_online')}
                        className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                          customer.paymentMode === 'upi_online'
                            ? 'bg-emerald-50/80 border-[#15803D] text-emerald-950 shadow-xs'
                            : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <Smartphone
                          className={`w-4 h-4 shrink-0 ${
                            customer.paymentMode === 'upi_online'
                              ? 'text-[#15803D]'
                              : 'text-stone-400'
                          }`}
                        />
                        <span className="flex-1 leading-tight">
                          <span className="block text-xs font-bold">
                            Pay Online Now (PhonePe / GPay / UPI)
                          </span>
                          <span className="block text-[11px] text-stone-500 mt-0.5">
                            ఇప్పుడే UPI ద్వారా చెల్లించండి · Dynamic QR &amp; Direct App Link
                          </span>
                        </span>
                      </button>

                      {/* Show Dynamic QR & Direct UPI Intent immediately when selected */}
                      {customer.paymentMode === 'upi_online' && (
                        <UpiQrCode
                          upiId={storeConfig.merchantUpiId}
                          merchantName={storeConfig.merchantName}
                          amount={grandTotal}
                        />
                      )}

                      {/* Option B: UPI on Delivery */}
                      <button
                        type="button"
                        role="radio"
                        aria-checked={customer.paymentMode === 'upi_on_delivery'}
                        onClick={() => setPaymentMode('upi_on_delivery')}
                        className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                          customer.paymentMode === 'upi_on_delivery'
                            ? 'bg-emerald-50/80 border-[#15803D] text-emerald-950 shadow-xs'
                            : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <QrCode
                          className={`w-4 h-4 shrink-0 ${
                            customer.paymentMode === 'upi_on_delivery'
                              ? 'text-[#15803D]'
                              : 'text-stone-400'
                          }`}
                        />
                        <span className="flex-1 leading-tight">
                          <span className="block text-xs font-bold">
                            UPI on Delivery (డెలివరీ వద్ద QR స్కాన్)
                          </span>
                          <span className="block text-[11px] text-stone-500 mt-0.5">
                            Scan store QR code when receiving your groceries
                          </span>
                        </span>
                      </button>

                      {/* Option C: Cash on Delivery */}
                      <button
                        type="button"
                        role="radio"
                        aria-checked={customer.paymentMode === 'cod'}
                        onClick={() => setPaymentMode('cod')}
                        className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                          customer.paymentMode === 'cod'
                            ? 'bg-emerald-50/80 border-[#15803D] text-emerald-950 shadow-xs'
                            : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <Banknote
                          className={`w-4 h-4 shrink-0 ${
                            customer.paymentMode === 'cod'
                              ? 'text-[#15803D]'
                              : 'text-stone-400'
                          }`}
                        />
                        <span className="flex-1 leading-tight">
                          <span className="block text-xs font-bold">
                            Cash on Delivery (COD - నగదు)
                          </span>
                          <span className="block text-[11px] text-stone-500 mt-0.5">
                            Pay cash at delivery or at store counter
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    role="status"
                    className="rounded-2xl bg-amber-50/90 border border-amber-200 px-4 py-3.5 text-xs font-semibold text-amber-950 leading-relaxed flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      {customer.deliveryMode === 'home_delivery' ? (
                        <p>
                          దయచేసి పేమెంట్ చేయడానికి ముందుగా మీ పిన్ కోడ్ (
                          {allowedPinsDisplay}) మరియు పూర్తి చిరునామా నమోదు చేయండి.
                        </p>
                      ) : (
                        <p>
                          దయచేసి పేమెంట్ చేయడానికి ముందుగా మీ పేరు మరియు 10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి.
                        </p>
                      )}
                      <p className="text-[11px] font-medium text-amber-900/80 mt-1">
                        {customer.deliveryMode === 'home_delivery'
                          ? `Enter your Name, 10-digit Mobile Number, allowed Pincode (${allowedPinsDisplay}), and Full Delivery Address to unlock payment options.`
                          : 'Enter your Customer Name and 10-digit Mobile Number to unlock payment options.'}
                      </p>
                    </div>
                  </div>
                )}

                {formError && (
                  <p
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
                  >
                    {formError}
                  </p>
                )}
              </form>
            </>
          )}
        </div>

        {/* Sticky Bottom Place Order CTA inside Drawer */}
        {!submittedOrder && (cartItems.length > 0 || customItems.length > 0) && (
          <div className="border-t border-stone-200 bg-white px-5 py-4 pb-safe shrink-0">
            <button
              type="submit"
              form="whatsapp-checkout-form"
              disabled={isPlacingOrder || !isCheckoutReadyForPayment}
              className="w-full min-h-[52px] px-4 rounded-xl bg-[#15803D] text-white text-sm sm:text-[15px] font-bold hover:bg-[#166534] disabled:bg-stone-300 disabled:text-stone-500 active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-900/15 cursor-pointer disabled:cursor-not-allowed"
            >
              <MessageCircle className="w-5 h-5 shrink-0" />
              <span>
                {isPlacingOrder
                  ? 'Placing Order...'
                  : `Place Order · ${formatINR(grandTotal)} (వాట్సాప్‌లో పంపండి)`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
