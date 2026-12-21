import {
  CheckCircle2,
  Loader2,
  AlertCircle,
  Search,
  UtensilsCrossed,
  ShoppingBag,
  ShieldCheck,
  Receipt,
  MapPin,
  XCircle,
} from 'lucide-react';
import type { ToolTrace } from '../types';

const TOOL_ICON: Record<string, typeof Search> = {
  search_restaurants: Search,
  get_menu: UtensilsCrossed,
  add_to_cart: ShoppingBag,
  view_cart: ShoppingBag,
  preview_order: ShieldCheck,
  place_order: Receipt,
  track_order: MapPin,
  cancel_order: XCircle,
};

export function ToolTraceCard({ traces }: { traces: ToolTrace[] }) {
  if (!traces || traces.length === 0) return null;

  return (
    <div className="mb-2.5 flex flex-col gap-1.5">
      {traces.map((t) => {
        const Icon = TOOL_ICON[t.tool] ?? Search;
        return (
          <div
            key={t.id}
            className="flex items-center gap-2 rounded-xl border border-stone-200/80 bg-stone-50/90 px-3 py-1.5 text-xs text-stone-600"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white text-brand-500 shadow-sm">
              <Icon className="h-3 w-3" />
            </span>
            <div className="min-w-0 flex-1">
              <span className="font-medium text-stone-700">{t.label}</span>
              {t.summary && (
                <span className="ml-1.5 text-stone-500">— {t.summary}</span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {typeof t.durationMs === 'number' && (
                <span className="text-[10px] tabular-nums text-stone-400">
                  {t.durationMs}ms
                </span>
              )}
              {t.status === 'running' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-500" />
              )}
              {t.status === 'completed' && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              )}
              {t.status === 'error' && (
                <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
