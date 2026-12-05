import React, {useMemo, useState} from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Home,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Store,
} from 'lucide-react';
import {
  OrderStatus,
  PAYMENT_MODE_LABELS,
  PaymentStatus,
  StoreOrder,
} from '../types/store';
import {
  buildWhatsAppStatusUpdateUrl,
  formatINR,
  formatOrderTimestamp,
} from '../utils/storage';

interface AdminOrdersTabProps {
  orders: StoreOrder[];
  ordersError: string | null;
  onUpdateOrder: (
    order: StoreOrder,
    updates: {orderStatus?: OrderStatus; paymentStatus?: PaymentStatus}
  ) => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const ORDER_STATUSES: OrderStatus[] = [
  'New',
  'Packed',
  'Delivered',
  'Cancelled',
];

const PAYMENT_STATUSES: PaymentStatus[] = ['Pending Verification', 'Paid'];

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  orders,
  ordersError,
  onUpdateOrder,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);

  const counts = useMemo(() => {
    const res = {
      All: orders.length,
      New: 0,
      Packed: 0,
      Delivered: 0,
      Cancelled: 0,
    };
    orders.forEach((o) => {
      res[o.orderStatus] += 1;
    });
    return res;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.orderStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack =
        `${o.id} ${o.customerName} ${o.customerPhone} ${o.pincode} ${o.address}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, statusFilter, searchTerm]);

  const handleStatusChange = async (
    order: StoreOrder,
    nextStatus: OrderStatus
  ) => {
    if (order.orderStatus === nextStatus) return;
    setUpdatingKey(`${order.id}-order`);
    try {
      await onUpdateOrder(order, {orderStatus: nextStatus});
      onNotify(
        'success',
        `Order ${order.id} marked as "${nextStatus}" live in Firestore.`
      );
    } catch {
      onNotify(
        'error',
        'Could not update order status. Publish updated firestore.rules in Firebase Console.'
      );
    } finally {
      setUpdatingKey(null);
    }
  };

  const handlePaymentStatusChange = async (
    order: StoreOrder,
    nextPaymentStatus: PaymentStatus
  ) => {
    if (order.paymentStatus === nextPaymentStatus) return;
    setUpdatingKey(`${order.id}-payment`);
    try {
      await onUpdateOrder(order, {paymentStatus: nextPaymentStatus});
      onNotify(
        'success',
        `Order ${order.id} payment updated to "${nextPaymentStatus}".`
      );
    } catch {
      onNotify(
        'error',
        'Could not update payment status. Publish updated firestore.rules in Firebase Console.'
      );
    } finally {
      setUpdatingKey(null);
    }
  };

  const getOrderStatusAccent = (status: OrderStatus, active: boolean) => {
    if (!active) {
      return 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100';
    }
    switch (status) {
      case 'New':
        return 'bg-amber-600 text-white border-amber-600';
      case 'Packed':
        return 'bg-blue-700 text-white border-blue-700';
      case 'Delivered':
        return 'bg-[#15803D] text-white border-[#15803D]';
      case 'Cancelled':
        return 'bg-red-600 text-white border-red-600';
    }
  };

  return (
    <div className="space-y-4">
      {ordersError && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-950">
          {ordersError}
        </div>
      )}

      {/* Filter Tabs + Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div
          className="flex items-center gap-1 p-1 rounded-xl bg-white border border-stone-200 overflow-x-auto no-scrollbar"
          role="tablist"
          aria-label="Filter orders by status"
        >
          {(['All', ...ORDER_STATUSES] as const).map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                  active
                    ? 'bg-[#15803D] text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                {tab} ({counts[tab]})
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search Order ID, customer, phone..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:border-[#15803D]"
          />
        </div>
      </div>

      {/* Live Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center">
          <div className="w-12 h-12 rounded-xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto mb-3">
            <ClipboardList className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-stone-900">
            {orders.length === 0
              ? 'No orders received yet'
              : 'No orders match this filter'}
          </p>
          <p className="text-xs text-stone-500 mt-1">
            New customer orders placed on the storefront appear here immediately in real time.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredOrders.map((order) => {
            const paymentInfo = PAYMENT_MODE_LABELS[order.paymentMode];
            const cleanDigits = order.customerPhone.replace(/\D/g, '');
            const waPhone =
              cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
            const isUpdatingOrder = updatingKey === `${order.id}-order`;
            const isUpdatingPayment = updatingKey === `${order.id}-payment`;

            return (
              <article
                key={order.id}
                className={`bg-white rounded-2xl border overflow-hidden transition-colors ${
                  order.orderStatus === 'New'
                    ? 'border-amber-400/80 shadow-xs'
                    : 'border-stone-200'
                }`}
              >
                {/* Order Header */}
                <div className="px-4 py-3 bg-stone-50/80 border-b border-stone-200/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-extrabold text-stone-900 tabular-nums">
                      {order.id}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                    <span className="text-stone-600 tabular-nums">
                      {formatOrderTimestamp(order.createdAtMs)}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                    <span
                      className={`font-bold ${
                        order.orderStatus === 'New'
                          ? 'text-amber-700'
                          : order.orderStatus === 'Packed'
                          ? 'text-blue-700'
                          : order.orderStatus === 'Delivered'
                          ? 'text-[#15803D]'
                          : 'text-red-700'
                      }`}
                    >
                      {order.orderStatus}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span
                      className={`font-bold ${
                        order.paymentStatus === 'Paid'
                          ? 'text-[#15803D]'
                          : 'text-amber-700'
                      }`}
                    >
                      {order.paymentStatus === 'Paid'
                        ? 'Paid'
                        : 'Pending Verification'}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                    <span className="text-base font-extrabold text-stone-900">
                      {formatINR(order.grandTotal)}
                    </span>
                  </div>
                </div>

                {/* Order Body */}
                <div className="p-4 space-y-4">
                  {/* Customer & Delivery Details */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-extrabold text-sm text-stone-900">
                        {order.customerName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <a
                          href={`tel:${cleanDigits}`}
                          className="inline-flex items-center gap-1 font-semibold text-stone-700 hover:text-[#15803D] tabular-nums"
                        >
                          <Phone className="w-3.5 h-3.5 text-stone-400" />
                          <span>{order.customerPhone}</span>
                        </a>
                        {waPhone.length >= 10 && (
                          <a
                            href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                              `Hello ${order.customerName}, update on your order ${order.id} from Sri Thallam Krishnaiah Kirana & General Store:`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#15803D] hover:underline"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp Customer</span>
                          </a>
                        )}
                      </div>
                      <p className="text-stone-600 pt-0.5">
                        Payment:{' '}
                        <span className="font-bold text-stone-900">
                          {paymentInfo.short}
                        </span>{' '}
                        <span className="text-stone-500">
                          ({paymentInfo.en})
                        </span>
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="font-bold text-stone-800 inline-flex items-center gap-1.5">
                        {order.deliveryMode === 'home_delivery' ? (
                          <>
                            <Home className="w-3.5 h-3.5 text-[#15803D]" />
                            <span>
                              Home Delivery (Fee:{' '}
                              {formatINR(order.deliveryCharge)})
                            </span>
                          </>
                        ) : (
                          <>
                            <Store className="w-3.5 h-3.5 text-[#15803D]" />
                            <span>Store Pickup (₹0 Free)</span>
                          </>
                        )}
                      </p>
                      {order.deliveryMode === 'home_delivery' && (
                        <p className="text-stone-600 flex items-start gap-1.5 leading-relaxed">
                          <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                          <span>
                            {order.pincode && (
                              <strong className="text-stone-800 tabular-nums">
                                PIN {order.pincode} —{' '}
                              </strong>
                            )}
                            {order.address}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Itemized Products */}
                  <div className="border-t border-stone-100 pt-3 space-y-2">
                    <p className="text-[11px] font-bold text-stone-500">
                      Items ({order.items.length}
                      {order.customItems.length > 0
                        ? ` + ${order.customItems.length} custom`
                        : ''}
                      )
                    </p>
                    <ul className="divide-y divide-stone-100 text-xs">
                      {order.items.map((item, idx) => (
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
                      {order.customItems.map((c) => (
                        <li
                          key={c.id}
                          className="py-1.5 flex items-center justify-between gap-3 text-stone-700"
                        >
                          <span>
                            <span className="font-semibold">Custom:</span>{' '}
                            {c.name}
                            {c.quantityText ? ` — ${c.quantityText}` : ''}
                          </span>
                          <span className="text-[11px] text-stone-400 shrink-0">
                            At store
                          </span>
                        </li>
                      ))}
                    </ul>

                    {/* Totals Strip */}
                    <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="text-stone-500">
                        Items {formatINR(order.subtotal)} + Delivery{' '}
                        {formatINR(order.deliveryCharge)}
                        {order.totalSavings > 0
                          ? ` · MRP Savings ${formatINR(order.totalSavings)}`
                          : ''}
                      </span>
                      <span className="font-extrabold text-stone-900">
                        Grand Total: {formatINR(order.grandTotal)}
                      </span>
                    </div>
                  </div>

                  {/* One-Click Status Actions + Green Send WhatsApp Update Button */}
                  <div className="border-t border-stone-100 pt-3 flex flex-col gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Order Status Controls */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-stone-500 mr-1">
                          Order:
                        </span>
                        {ORDER_STATUSES.map((st) => {
                          const active = order.orderStatus === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={isUpdatingOrder}
                              onClick={() => handleStatusChange(order, st)}
                              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${getOrderStatusAccent(
                                st,
                                active
                              )}`}
                            >
                              {st}
                            </button>
                          );
                        })}

                        {waPhone.length >= 10 && (
                          <a
                            href={buildWhatsAppStatusUpdateUrl(
                              order,
                              typeof window !== 'undefined'
                                ? window.location.origin
                                : undefined
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-3 rounded-lg bg-[#15803D] text-white hover:bg-[#166534] active:scale-[0.98] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all shadow-xs"
                          >
                            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Send WhatsApp Update</span>
                          </a>
                        )}
                      </div>

                      {/* Payment Status Controls */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-stone-500 mr-1">
                          Payment:
                        </span>
                        {PAYMENT_STATUSES.map((ps) => {
                          const active = order.paymentStatus === ps;
                          return (
                            <button
                              key={ps}
                              type="button"
                              disabled={isUpdatingPayment}
                              onClick={() =>
                                handlePaymentStatusChange(order, ps)
                              }
                              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                                active
                                  ? ps === 'Paid'
                                    ? 'bg-[#15803D] text-white border-[#15803D]'
                                    : 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                              }`}
                            >
                              {ps === 'Paid' && active && (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>{ps}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
