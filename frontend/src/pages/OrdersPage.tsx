import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Package,
  RefreshCw,
  Clock,
  MapPin,
  XCircle,
  CheckCircle2,
  Menu,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { api } from '../lib/api';
import type { Order, OrderStatus } from '../types';

const FLOW: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

const STATUS_BADGE: Record<OrderStatus, string> = {
  PLACED: 'bg-sky-50 text-sky-700 border-sky-200',
  ACCEPTED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PREPARING: 'bg-amber-50 text-amber-700 border-amber-200',
  OUT_FOR_DELIVERY: 'bg-orange-50 text-orange-700 border-orange-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
};

type FilterKey = 'all' | 'active' | 'delivered' | 'cancelled';

export function OrdersPage({ onOpenMobileSidebar }: { onOpenMobileSidebar: () => void }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const highlightId = searchParams.get('highlight');
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [expandedId, setExpandedId] = useState<string | null>(highlightId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  const loadOrders = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.listOrders();
      setOrders(res.orders);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
    const timer = setInterval(() => void loadOrders(true), 6000);
    return () => clearInterval(timer);
  }, []);

  const stats = useMemo(() => {
    const active = orders.filter(
      (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'
    ).length;
    const spent = orders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + o.total_amount, 0);
    return { total: orders.length, active, spent };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'active') return o.status !== 'DELIVERED' && o.status !== 'CANCELLED';
      if (filter === 'delivered') return o.status === 'DELIVERED';
      if (filter === 'cancelled') return o.status === 'CANCELLED';
      return true;
    });
  }, [orders, filter]);

  const handleCancel = async (orderId: string) => {
    if (!window.confirm(`Cancel order ${orderId}?`)) return;
    setCancellingId(orderId);
    try {
      await api.cancelOrder(orderId, 'Cancelled from order tracking screen');
      showToast(`Order ${orderId} cancelled`, 'info');
      await loadOrders(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to cancel order';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleReorder = async (order: Order) => {
    setReorderingId(order.order_id);
    try {
      for (let i = 0; i < order.items.length; i++) {
        const item = order.items[i];
        await api.addToCart(item.dish_id, item.quantity, i === 0);
      }
      showToast(`Re-added ${order.items.length} item(s) to cart`, 'success');
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not re-add items';
      showToast(msg, 'error');
    } finally {
      setReorderingId(null);
    }
  };

  return (
    <div className="flex h-full flex-1 flex-col overflow-y-auto bg-[#FAF8F5]">
      <header className="flex items-center justify-between border-b border-stone-200/80 bg-white px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobileSidebar}
            className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-lg font-bold text-stone-900">Orders & Tracking</h1>
            <p className="text-xs text-stone-500">Live updates every 6 seconds</p>
          </div>
        </div>
        <button
          onClick={() => void loadOrders()}
          className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </header>

      <div className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-6">
        {/* Live stats strip */}
        {orders.length > 0 && (
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-soft">
              <p className="text-[11px] font-medium text-stone-500">Total Orders</p>
              <p className="mt-0.5 font-display text-xl font-extrabold tabular-nums text-stone-900">
                {stats.total}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-soft">
              <p className="text-[11px] font-medium text-stone-500">Active Now</p>
              <p className="mt-0.5 font-display text-xl font-extrabold tabular-nums text-brand-600">
                {stats.active}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-soft">
              <p className="text-[11px] font-medium text-stone-500">Total Spent</p>
              <p className="mt-0.5 font-display text-xl font-extrabold tabular-nums text-emerald-700">
                ₹{stats.spent}
              </p>
            </div>
          </div>
        )}

        {/* Filter tabs */}
        {orders.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'active', 'delivered', 'cancelled'] as FilterKey[]).map((key) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                  filter === key
                    ? 'border-stone-900 bg-stone-900 text-white'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                }`}
              >
                {key}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-stone-500">Loading your orders…</p>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-3xl border border-stone-200/80 bg-white py-16 text-center shadow-soft">
            <Package className="mx-auto mb-3 h-10 w-10 text-stone-300" />
            <p className="text-sm font-semibold text-stone-700">
              {orders.length === 0 ? 'No orders yet' : `No ${filter} orders`}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Ask Genie to build your meal and confirm when you are ready.
            </p>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const currentIdx = FLOW.indexOf(order.status);
            const isHighlighted = order.order_id === highlightId;
            const expanded = expandedId === order.order_id;
            return (
              <div
                key={order.order_id}
                className={`fade-up rounded-3xl border bg-white p-5 shadow-soft ${
                  isHighlighted ? 'border-brand-400 ring-2 ring-brand-100' : 'border-stone-200/80'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-stone-900">
                        {order.restaurant_name}
                      </h2>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          STATUS_BADGE[order.status]
                        }`}
                      >
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-stone-400">
                      {order.order_id} · {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold tabular-nums text-stone-900">
                      ₹{order.total_amount}
                    </p>
                    <p className="flex items-center justify-end gap-1 text-[11px] text-stone-500">
                      <Clock className="h-3 w-3 text-brand-500" />
                      ETA {order.eta_minutes}m ({order.distance_km} km)
                    </p>
                  </div>
                </div>

                {order.status !== 'CANCELLED' && (
                  <div className="mt-5 grid grid-cols-5 gap-1.5">
                    {FLOW.map((step, i) => {
                      const done = currentIdx >= i;
                      const current = currentIdx === i && order.status !== 'DELIVERED';
                      return (
                        <div key={step} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-all duration-500 ${
                              done
                                ? current
                                  ? 'animate-pulse bg-brand-500'
                                  : 'bg-brand-500'
                                : 'bg-stone-200'
                            }`}
                          />
                          <p
                            className={`text-[9px] font-semibold leading-tight sm:text-[10px] ${
                              done ? 'text-stone-800' : 'text-stone-400'
                            }`}
                          >
                            {step.replace(/_/g, ' ')}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-4 rounded-2xl bg-stone-50 p-3.5 text-xs">
                  {order.items.map((item) => (
                    <div key={item.dish_id} className="flex justify-between py-0.5 text-stone-700">
                      <span>
                        {item.quantity} × {item.name}
                      </span>
                      <span className="font-medium tabular-nums">₹{item.line_total}</span>
                    </div>
                  ))}
                  <div className="mt-2 flex items-center gap-1.5 border-t border-stone-200 pt-2 text-[11px] text-stone-500">
                    <MapPin className="h-3.5 w-3.5 text-brand-500" />
                    <span>
                      {order.delivery_address}, {order.delivery_city}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    onClick={() => setExpandedId(expanded ? null : order.order_id)}
                    className="flex items-center gap-1 text-[11px] font-semibold text-stone-600 hover:text-brand-600"
                  >
                    {order.status === 'DELIVERED' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : null}
                    <span>
                      {expanded ? 'Hide timeline' : `View timeline (${order.status_history.length})`}
                    </span>
                    {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => void handleReorder(order)}
                      disabled={reorderingId === order.order_id}
                      className="flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {reorderingId === order.order_id ? 'Adding…' : 'Order again'}
                    </button>

                    {order.can_cancel && (
                      <button
                        onClick={() => void handleCancel(order.order_id)}
                        disabled={cancellingId === order.order_id}
                        className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {cancellingId === order.order_id ? 'Cancelling…' : 'Cancel Order'}
                      </button>
                    )}
                  </div>
                </div>

                {expanded && (
                  <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
                    {order.status_history.map((h, i) => (
                      <div key={i} className="flex items-start justify-between gap-2 text-xs">
                        <div className="flex items-start gap-2">
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                          <div>
                            <p className="font-semibold text-stone-800">
                              {h.status.replace(/_/g, ' ')}
                            </p>
                            <p className="text-[11px] text-stone-500">{h.note}</p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-stone-400">
                          {new Date(h.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
