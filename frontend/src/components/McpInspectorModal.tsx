import {
  X,
  Server,
  ShieldCheck,
  Search,
  UtensilsCrossed,
  ShoppingBag,
  Receipt,
  MapPin,
  XCircle,
  Copy,
  Check,
} from 'lucide-react';
import { useState } from 'react';

const MCP_TOOLS = [
  {
    name: 'search_restaurants',
    icon: Search,
    desc: 'Filter open restaurants & safe dishes by cuisine, price, rating, spice level, and ETA.',
    guardrail: 'Excludes closed restaurants, diet & allergen violations',
  },
  {
    name: 'get_menu',
    icon: UtensilsCrossed,
    desc: 'Fetch full menu, dish nutrition/spice/allergen tags, and calculated delivery ETA.',
    guardrail: 'Sanitizes prompt-injected descriptions automatically',
  },
  {
    name: 'add_to_cart',
    icon: ShoppingBag,
    desc: 'Add a dish with quantity to the authenticated user cart.',
    guardrail: 'Fail-closed diet, allergen & open-status checks',
  },
  {
    name: 'view_cart',
    icon: ShoppingBag,
    desc: 'View itemized cart, delivery fee, platform fee, GST, ETA, and budget warnings.',
    guardrail: 'Scoped strictly to authenticated user',
  },
  {
    name: 'preview_order',
    icon: ShieldCheck,
    desc: 'Validate full cart and issue a cryptographic, expiring confirmation_id.',
    guardrail: 'Binds SHA-256 cart_hash & 10-min TTL',
  },
  {
    name: 'place_order',
    icon: Receipt,
    desc: 'Atomically verify and consume confirmation_id to place the order.',
    guardrail: 'Single-use, owner-only, confirm_high_value > ₹2,000',
  },
  {
    name: 'track_order',
    icon: MapPin,
    desc: 'Inspect live order lifecycle status, ETA, and full history.',
    guardrail: 'Owner-only isolation (404 on other users)',
  },
  {
    name: 'cancel_order',
    icon: XCircle,
    desc: 'Cancel eligible orders and record transition history.',
    guardrail: 'Allowed only in PLACED or ACCEPTED states',
  },
];

export function McpInspectorModal({
  toolCallCount,
  onClose,
}: {
  toolCallCount: number;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const endpoint =
    (import.meta.env.VITE_API_BASE_URL ?? window.location.origin).replace(/\/$/, '') + '/mcp';

  const copyEndpoint = () => {
    void navigator.clipboard.writeText(endpoint);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-100 bg-stone-900 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500">
              <Server className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold">Live MCP Tool Server</h2>
              <p className="text-xs text-stone-300">
                Streamable HTTP · Exact 8 tools · {toolCallCount} call{toolCallCount === 1 ? '' : 's'} this session
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-800 hover:text-white"
            aria-label="Close MCP inspector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                Remote MCP Endpoint
              </p>
              <p className="truncate font-mono text-xs font-semibold text-stone-800">{endpoint}</p>
            </div>
            <button
              onClick={copyEndpoint}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {MCP_TOOLS.map((t) => {
              const Icon = t.icon;
              return (
                <div
                  key={t.name}
                  className="rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-soft transition hover:border-brand-300"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <code className="font-mono text-xs font-bold text-stone-900">{t.name}</code>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-stone-600">{t.desc}</p>
                  <p className="mt-2 flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                    <ShieldCheck className="h-3 w-3 shrink-0" />
                    <span>{t.guardrail}</span>
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
