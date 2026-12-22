import {
  ShoppingBag,
  Minus,
  Plus,
  Trash2,
  Clock,
  AlertTriangle,
  ShieldCheck,
  Sparkles,
  Truck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { CartView } from '../types';

const FREE_DELIVERY_THRESHOLD = 499;

interface Props {
  cart: CartView | null;
  loading: boolean;
  onUpdateQty: (dishId: string, qty: number) => void;
  onClear: () => void;
  onPreviewOrder: () => void;
  previewLoading: boolean;
}

export function CartPanel({
  cart,
  loading,
  onUpdateQty,
  onClear,
  onPreviewOrder,
  previewLoading,
}: Props) {
  const { user } = useAuth();
  const hasItems = Boolean(cart && cart.items.length > 0);
  const budget = user?.profile.defaultBudget ?? null;

  const freeDeliveryPct = hasItems
    ? Math.min(100, Math.round((cart!.subtotal / FREE_DELIVERY_THRESHOLD) * 100))
    : 0;
  const remainingForFreeDelivery = hasItems
    ? Math.max(0, FREE_DELIVERY_THRESHOLD - cart!.subtotal)
    : FREE_DELIVERY_THRESHOLD;

  const budgetPct =
    hasItems && budget ? Math.min(100, Math.round((cart!.total_amount / budget) * 100)) : 0;
  const overBudget = Boolean(hasItems && budget && cart!.total_amount > budget);

  return (
    <aside className="flex h-full w-full flex-col border-l border-stone-200/80 bg-white lg:w-80 xl:w-96">
      <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <ShoppingBag className="h-4 w-4" />
            {hasItems && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-500 px-1 text-[9px] font-bold text-white">
                {cart!.item_count}
              </span>
            )}
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-stone-900">Your Cart</h2>
            <p className="text-[11px] text-stone-500">
              {hasItems
                ? `${cart!.item_count} item${cart!.item_count === 1 ? '' : 's'} · v${cart!.version}`
                : 'Empty'}
            </p>
          </div>
        </div>
        {hasItems && (
          <button
            onClick={onClear}
            disabled={loading}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-500 transition hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {!hasItems ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
              <Sparkles className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-stone-700">Your cart is empty</p>
            <p className="mt-1 max-w-[215px] text-xs text-stone-500">
              Ask Genie for a meal or browse menus to add diet- and allergen-checked dishes.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {cart!.restaurant && (
              <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3">
                <p className="text-xs font-bold text-stone-900">{cart!.restaurant.name}</p>
                <p className="mt-0.5 text-[11px] text-stone-500">
                  {cart!.restaurant.cuisine} · {cart!.restaurant.city}
                </p>
                {cart!.eta_minutes !== null && (
                  <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      ETA {cart!.eta_minutes}m ({cart!.prep_minutes}m prep + {cart!.travel_minutes}m · {cart!.distance_km} km)
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Interactive free-delivery progress bar */}
            <div className="rounded-2xl border border-stone-100 bg-brand-50/50 p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-stone-700">
                  <Truck className="h-3.5 w-3.5 text-brand-500" />
                  {remainingForFreeDelivery === 0
                    ? 'FREE delivery unlocked! 🎉'
                    : `Add ₹${remainingForFreeDelivery} for FREE delivery`}
                </span>
                <span className="tabular-nums text-brand-600">{freeDeliveryPct}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500 transition-all duration-300"
                  style={{ width: `${freeDeliveryPct}%` }}
                />
              </div>
            </div>

            {/* Budget progress meter */}
            {budget && (
              <div className="rounded-2xl border border-stone-100 bg-stone-50/70 p-3">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5 text-stone-700">
                    <Wallet className={`h-3.5 w-3.5 ${overBudget ? 'text-rose-600' : 'text-emerald-600'}`} />
                    Budget ₹{cart!.total_amount} / ₹{budget}
                  </span>
                  <span className={`tabular-nums ${overBudget ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {overBudget ? 'Over' : `${budgetPct}%`}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      overBudget ? 'bg-rose-500' : budgetPct >= 85 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {cart!.items.map((item) => (
                <div
                  key={item.dish_id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-stone-100 bg-white p-3 shadow-soft transition hover:border-stone-200"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          item.veg_type === 'veg'
                            ? 'bg-emerald-600'
                            : item.veg_type === 'egg'
                              ? 'bg-amber-500'
                              : 'bg-rose-600'
                        }`}
                      />
                      <p className="truncate text-xs font-semibold text-stone-900">
                        {item.name}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-500">
                      ₹{item.unit_price} each · <span className="font-mono text-[10px]">{item.dish_id}</span>
                      {item.jain_friendly ? ' · Jain' : ''}
                    </p>
                    <p className="mt-1 text-xs font-bold tabular-nums text-stone-900">
                      ₹{item.line_total}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-0.5">
                    <button
                      onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                      disabled={loading}
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-stone-600 transition hover:bg-white hover:text-brand-600"
                      aria-label={`Decrease quantity of ${item.name}`}
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center text-xs font-bold tabular-nums text-stone-900">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                      disabled={loading}
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-stone-600 transition hover:bg-white hover:text-brand-600"
                      aria-label={`Increase quantity of ${item.name}`}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {cart!.budget_warning && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>{cart!.budget_warning}</span>
              </div>
            )}

            {cart!.requires_high_value_confirm && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] text-rose-900">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>Orders above ₹2,000 require an extra explicit confirmation step.</span>
              </div>
            )}
          </div>
        )}
      </div>

      {hasItems && (
        <div className="border-t border-stone-200/80 bg-stone-50/70 px-5 py-4">
          <div className="mb-3 space-y-1 text-xs">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal</span>
              <span className="tabular-nums">₹{cart!.subtotal}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Delivery fee</span>
              <span className="tabular-nums">
                {cart!.delivery_fee === 0 ? (
                  <span className="font-semibold text-emerald-700">FREE</span>
                ) : (
                  `₹${cart!.delivery_fee}`
                )}
              </span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Platform fee</span>
              <span className="tabular-nums">₹{cart!.platform_fee}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>GST (5%)</span>
              <span className="tabular-nums">₹{cart!.tax_amount}</span>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-2 text-sm font-extrabold text-stone-900">
              <span>Total</span>
              <span className="tabular-nums">₹{cart!.total_amount}</span>
            </div>
          </div>

          <button
            onClick={onPreviewOrder}
            disabled={previewLoading || loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 active:scale-[0.99] disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            {previewLoading ? 'Validating Cart…' : 'Preview & Confirm Order'}
          </button>
          <p className="mt-2 text-center text-[10px] text-stone-400">
            Re-checks diet, allergens & restaurant availability
          </p>
        </div>
      )}
    </aside>
  );
}
