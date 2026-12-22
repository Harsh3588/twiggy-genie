import { useState } from 'react';
import { ShieldCheck, AlertTriangle, Clock, MapPin, X, Check } from 'lucide-react';
import type { OrderPreview } from '../types';

interface Props {
  preview: OrderPreview;
  submitting: boolean;
  error?: string | null;
  onConfirm: (confirmHighValue: boolean) => void;
  onClose: () => void;
}

export function ConfirmationModal({ preview, submitting, error, onConfirm, onClose }: Props) {
  const [highValueChecked, setHighValueChecked] = useState(false);
  const needsExtra = preview.requires_high_value_confirm;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-100 bg-brand-50/60 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-stone-900">
                Confirm Your Order
              </h2>
              <p className="text-xs text-stone-500">{preview.restaurant.name} · {preview.restaurant.city}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-stone-400 transition hover:bg-white hover:text-stone-700"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
          <div className="space-y-2">
            {preview.items.map((item) => (
              <div
                key={item.dish_id}
                className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-sm"
              >
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        item.veg_type === 'veg'
                          ? 'bg-emerald-600'
                          : item.veg_type === 'egg'
                            ? 'bg-amber-500'
                            : 'bg-rose-600'
                      }`}
                    />
                    <span className="truncate font-medium text-stone-900">{item.name}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">
                    Qty {item.quantity} × ₹{item.unit_price}
                    {item.jain_friendly ? ' · Jain-friendly' : ''}
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums text-stone-900">
                  ₹{item.line_total}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 rounded-xl border border-stone-100 bg-white p-3.5 text-sm">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal</span>
              <span className="tabular-nums">₹{preview.subtotal}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Delivery fee</span>
              <span className="tabular-nums">
                {preview.delivery_fee === 0 ? 'FREE' : `₹${preview.delivery_fee}`}
              </span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Platform fee</span>
              <span className="tabular-nums">₹{preview.platform_fee}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>GST (5%)</span>
              <span className="tabular-nums">₹{preview.tax_amount}</span>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-bold text-stone-900">
              <span>Final Total</span>
              <span className="tabular-nums">₹{preview.total_amount}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-stone-600">
              <Clock className="h-4 w-4 shrink-0 text-brand-500" />
              <div>
                <p className="font-semibold text-stone-800">{preview.eta_minutes} mins ETA</p>
                <p>{preview.prep_minutes}m prep + {preview.travel_minutes}m travel</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-stone-600">
              <MapPin className="h-4 w-4 shrink-0 text-brand-500" />
              <div className="min-w-0">
                <p className="truncate font-semibold text-stone-800">{preview.delivery_city}</p>
                <p className="truncate">{preview.delivery_address}</p>
              </div>
            </div>
          </div>

          {preview.budget_warning && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>{preview.budget_warning}</p>
            </div>
          )}

          {needsExtra && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={highValueChecked}
                onChange={(e) => setHighValueChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[#C2410C] focus:ring-[#C2410C]"
              />
              <span>
                <strong>High-value order confirmation required:</strong> This total of{' '}
                <strong>₹{preview.total_amount}</strong> exceeds ₹2,000. I explicitly confirm
                placing this order.
              </span>
            </label>
          )}

          <p className="rounded-lg bg-stone-50 px-3 py-1.5 font-mono text-[11px] text-stone-500">
            Confirmation ID: {preview.confirmation_id} · expires{' '}
            {new Date(preview.expires_at).toLocaleTimeString()}
          </p>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-stone-100 bg-stone-50/70 px-5 py-3.5">
          <button
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(needsExtra ? highValueChecked : false)}
            disabled={submitting || (needsExtra && !highValueChecked)}
            className="flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {submitting ? 'Placing Order…' : `Place Order · ₹${preview.total_amount}`}
          </button>
        </div>
      </div>
    </div>
  );
}
