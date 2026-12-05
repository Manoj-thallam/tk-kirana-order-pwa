import React, {useEffect, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Home,
  MapPin,
  MessageCircle,
  PackageCheck,
  Search,
  Store,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  findOrdersByPhoneInFirestore,
  subscribeToOrderById,
} from '../services/firestoreStore';
import {
  PAYMENT_MODE_LABELS,
  STORE_INFO,
  StoreOrder,
} from '../types/store';
import {
  formatINR,
  formatOrderTimestamp,
  SavedOrderRef,
} from '../utils/storage';

interface OrderTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedOrders: SavedOrderRef[];
  initialOrderId?: string;
}

export const OrderTrackerModal: React.FC<OrderTrackerModalProps> = ({
  isOpen,
  onClose,
  savedOrders,
  initialOrderId,
}) => {
  const [lookupInput, setLookupInput] = useState('');
  const [activeOrderId, setActiveOrderId] = useState<string>('');
  const [liveOrder, setLiveOrder] = useState<StoreOrder | null>(null);
  const [phoneMatches, setPhoneMatches] = useState<StoreOrder[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Auto-select latest saved order when opening modal
  useEffect(() => {
    if (!isOpen) return;
    setLookupError(null);
    setPhoneMatches([]);
    const targetId = initialOrderId || savedOrders[0]?.orderId || '';
    if (targetId) {
      setActiveOrderId(targetId);
      setLookupInput(targetId);
    } else {
      setActiveOrderId('');
      setLiveOrder(null);
    }
  }, [isOpen, initialOrderId, savedOrders]);

  // Live Firestore onSnapshot listener for the active Order ID
  useEffect(() => {
    if (!isOpen || !activeOrderId) return;

    setIsLoading(true);
    setLookupError(null);

    const unsubscribe = subscribeToOrderById(
      activeOrderId,
      (order) => {
        setIsLoading(false);
        setLiveOrder(order);
        if (!order) {
          setLookupError(
            `Order "${activeOrderId}" was not found. Please check your Order ID or search with your 10-digit phone number.`
          );
        }
      },
      (errMsg) => {
        setIsLoading(false);
        setLookupError(errMsg);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [isOpen, activeOrderId]);

  if (!isOpen) return null;

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = lookupInput.trim();
    if (!raw) {
      setLookupError(
        'Enter your Order ID (e.g. TK-261205-4821) or 10-digit Phone Number.'
      );
      return;
    }

    setLookupError(null);
    setPhoneMatches([]);

    // Detect if user entered a 10+ digit phone number (no "TK-" prefix)
    const digitsOnly = raw.replace(/\D/g, '');
    const looksLikePhone = !/^tk-/i.test(raw) && digitsOnly.length >= 10;

    if (looksLikePhone) {
      setIsLoading(true);
      setActiveOrderId('');
      setLiveOrder(null);
      try {
        const found = await findOrdersByPhoneInFirestore(digitsOnly);
        setIsLoading(false);
        if (found.length === 0) {
          setLookupError(
            `No orders found for mobile number ${digitsOnly.slice(-10)}.`
          );
          return;
        }
        setPhoneMatches(found);
        setActiveOrderId(found[0].id);
      } catch {
        setIsLoading(false);
        setLookupError(
          'Could not search orders right now. Please try using your exact Order ID (TK-...).'
        );
      }
      return;
    }

    setActiveOrderId(raw.toUpperCase());
  };

  const getStepIndex = (status: StoreOrder['orderStatus']): number => {
    if (status === 'New') return 0;
    if (status === 'Packed') return 1;
    if (status === 'Delivered') return 2;
    return -1; // Cancelled
  };

  const stepIndex = liveOrder ? getStepIndex(liveOrder.orderStatus) : -1;

  const packedLabelEn =
    liveOrder?.deliveryMode === 'store_pickup'
      ? 'Packed · Ready for Pickup'
      : 'Packed · Out for Delivery';
  const packedLabelTe =
    liveOrder?.deliveryMode === 'store_pickup'
      ? 'ప్యాక్ అయింది · షాపులో తీసుకోవచ్చు'
      : 'ప్యాక్ అయింది · డెలివరీకి సిద్ధం';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="track-order-title"
    >
      <div
        className="w-full max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-stone-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-stone-200 shrink-0">
          <div>
            <h2
              id="track-order-title"
              className="text-base font-extrabold text-stone-900"
            >
              Track My Order · నా ఆర్డర్ స్టేటస్
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Live order updates directly from the store — no login needed
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
            aria-label="Close Order Tracker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Search by Order ID or 10-digit Phone Number */}
          <form onSubmit={handleLookupSubmit} className="space-y-2">
            <label
              htmlFor="order-lookup-input"
              className="block text-xs font-bold text-stone-700"
            >
              Order ID or Mobile Number (ఆర్డర్ ఐడీ లేదా ఫోన్ నంబర్)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="order-lookup-input"
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="e.g. TK-261205-4821 or 9876543210"
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-stone-50 border border-stone-200 text-sm font-semibold text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-[#15803D] tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#15803D] text-white text-xs sm:text-sm font-bold hover:bg-[#166534] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Track
              </button>
            </div>
          </form>

          {/* Saved Recent Orders on this Device */}
          {savedOrders.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-stone-500">
                Your Recent Orders on this Device · మీ ఇటీవలి ఆర్డర్లు
              </p>
              <div className="flex flex-wrap gap-1.5">
                {savedOrders.slice(0, 5).map((ref) => {
                  const selected = activeOrderId === ref.orderId;
                  return (
                    <button
                      key={ref.orderId}
                      type="button"
                      onClick={() => {
                        setActiveOrderId(ref.orderId);
                        setLookupInput(ref.orderId);
                        setPhoneMatches([]);
                      }}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold border transition-colors tabular-nums cursor-pointer ${
                        selected
                          ? 'bg-emerald-50 border-[#15803D] text-[#15803D]'
                          : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {ref.orderId} · {formatINR(ref.grandTotal)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Multiple Phone Search Matches */}
          {phoneMatches.length > 1 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-stone-500">
                Orders matching this mobile number ({phoneMatches.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {phoneMatches.map((m) => {
                  const selected = activeOrderId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActiveOrderId(m.id)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold border transition-colors tabular-nums cursor-pointer ${
                        selected
                          ? 'bg-emerald-50 border-[#15803D] text-[#15803D]'
                          : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {m.id} ({m.orderStatus})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Error / Not Found State */}
          {lookupError && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-semibold text-amber-950 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{lookupError}</span>
            </div>
          )}

          {/* Loading State */}
          {isLoading && (
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center text-xs font-semibold text-stone-500">
              Checking live order status...
            </div>
          )}

          {/* Live Order Details Card */}
          {!isLoading && liveOrder && (
            <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden">
              {/* Top Meta Strip */}
              <div className="px-4 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-stone-900 tabular-nums">
                    {liveOrder.id}
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    {formatOrderTimestamp(liveOrder.createdAtMs)}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="text-base font-extrabold text-[#15803D]">
                    {formatINR(liveOrder.grandTotal)}
                  </p>
                  <p className="text-[11px] font-bold text-stone-600">
                    Payment:{' '}
                    <span
                      className={
                        liveOrder.paymentStatus === 'Paid'
                          ? 'text-[#15803D]'
                          : 'text-amber-700'
                      }
                    >
                      {liveOrder.paymentStatus}
                    </span>
                  </p>
                </div>
              </div>

              <div className="p-4 space-y-5">
                {/* Live Status Stepper */}
                {liveOrder.orderStatus === 'Cancelled' ? (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-start gap-2.5">
                    <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-extrabold text-red-900">
                        Order Cancelled · ఆర్డర్ రద్దు చేయబడింది
                      </p>
                      <p className="text-xs text-red-800 mt-0.5">
                        Please contact the store on WhatsApp if you need any assistance.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold text-stone-500">
                      Live Status · ప్రస్తుత స్థితి
                    </p>
                    <ol className="space-y-2.5">
                      {[
                        {
                          key: 'New',
                          en: 'Order Received (New)',
                          te: 'కొత్త ఆర్డర్ అందింది',
                          icon: Clock,
                        },
                        {
                          key: 'Packed',
                          en: packedLabelEn,
                          te: packedLabelTe,
                          icon:
                            liveOrder.deliveryMode === 'store_pickup'
                              ? PackageCheck
                              : Truck,
                        },
                        {
                          key: 'Delivered',
                          en: 'Delivered / Completed',
                          te: 'డెలివరీ పూర్తయింది',
                          icon: CheckCircle2,
                        },
                      ].map((step, idx) => {
                        const Icon = step.icon;
                        const completed = stepIndex >= idx;
                        const current = stepIndex === idx;
                        return (
                          <li
                            key={step.key}
                            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 border transition-colors ${
                              current
                                ? 'bg-emerald-50/90 border-[#15803D] text-emerald-950'
                                : completed
                                ? 'bg-stone-50 border-stone-200 text-stone-800'
                                : 'bg-white border-stone-100 text-stone-400'
                            }`}
                          >
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                completed
                                  ? 'bg-[#15803D] text-white'
                                  : 'bg-stone-100 text-stone-400'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-extrabold leading-tight">
                                {step.en}
                              </p>
                              <p
                                className={`text-[11px] mt-0.5 ${
                                  completed
                                    ? 'text-stone-600'
                                    : 'text-stone-400'
                                }`}
                              >
                                {step.te}
                              </p>
                            </div>
                            {current && (
                              <span className="text-[11px] font-extrabold text-[#15803D] whitespace-nowrap">
                                Current
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}

                {/* Delivery & Customer Summary */}
                <div className="border-t border-stone-100 pt-3 text-xs space-y-1.5 text-stone-700">
                  <p className="font-bold text-stone-900">
                    {liveOrder.customerName} ·{' '}
                    <span className="tabular-nums font-semibold text-stone-600">
                      {liveOrder.customerPhone}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5 font-semibold">
                    {liveOrder.deliveryMode === 'home_delivery' ? (
                      <>
                        <Home className="w-3.5 h-3.5 text-[#15803D]" />
                        <span>
                          Home Delivery ({formatINR(liveOrder.deliveryCharge)}{' '}
                          fee)
                        </span>
                      </>
                    ) : (
                      <>
                        <Store className="w-3.5 h-3.5 text-[#15803D]" />
                        <span>Store Pickup (₹0 Free)</span>
                      </>
                    )}
                  </p>
                  {liveOrder.deliveryMode === 'home_delivery' &&
                    liveOrder.address && (
                      <p className="flex items-start gap-1.5 text-stone-600">
                        <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                        <span>
                          {liveOrder.pincode ? `PIN ${liveOrder.pincode} — ` : ''}
                          {liveOrder.address}
                        </span>
                      </p>
                    )}
                  <p className="text-stone-600">
                    Payment Mode:{' '}
                    <span className="font-semibold text-stone-900">
                      {PAYMENT_MODE_LABELS[liveOrder.paymentMode].en}
                    </span>
                  </p>
                </div>

                {/* Items List */}
                <div className="border-t border-stone-100 pt-3 space-y-1.5">
                  <p className="text-[11px] font-bold text-stone-500">
                    Order Items ({liveOrder.items.length}
                    {liveOrder.customItems.length > 0
                      ? ` + ${liveOrder.customItems.length} custom`
                      : ''}
                    )
                  </p>
                  <ul className="divide-y divide-stone-100 text-xs">
                    {liveOrder.items.map((item, idx) => (
                      <li
                        key={`${item.productId}-${item.optionLabel}-${idx}`}
                        className="py-1.5 flex items-center justify-between gap-3"
                      >
                        <span className="text-stone-800 min-w-0">
                          <span className="font-bold">{item.teName}</span>{' '}
                          <span className="text-stone-500">
                            ({item.enName}) · {item.optionLabel} ×{' '}
                            {item.quantity}
                          </span>
                        </span>
                        <span className="font-bold text-stone-900 tabular-nums shrink-0">
                          {formatINR(item.lineTotal)}
                        </span>
                      </li>
                    ))}
                    {liveOrder.customItems.map((c) => (
                      <li
                        key={c.id}
                        className="py-1.5 flex items-center justify-between gap-3 text-stone-700"
                      >
                        <span>
                          Custom: {c.name}
                          {c.quantityText ? ` — ${c.quantityText}` : ''}
                        </span>
                        <span className="text-[11px] text-stone-400 shrink-0">
                          At store
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Need help WhatsApp button */}
                <div className="border-t border-stone-100 pt-3">
                  <a
                    href={`https://wa.me/${STORE_INFO.whatsappNumber}?text=${encodeURIComponent(
                      `Hello ${STORE_INFO.enName}, I have a question regarding my Order ID: ${liveOrder.id}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[42px] px-4 rounded-xl border border-emerald-700/25 bg-emerald-50 text-[#15803D] text-xs font-bold hover:bg-emerald-100 inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Contact Store on WhatsApp · షాపుకు మెసేజ్ చేయండి</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {!isLoading && !liveOrder && !lookupError && (
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center space-y-1">
              <p className="text-sm font-bold text-stone-800">
                Enter your Order ID or Mobile Number above
              </p>
              <p className="text-xs text-stone-500">
                మీ ఆర్డర్ ఐడీ లేదా 10 అంకెల మొబైల్ నంబర్ నమోదు చేసి లైవ్ స్టేటస్ చూడండి.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
