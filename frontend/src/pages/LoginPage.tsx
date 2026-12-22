import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Zap,
  Lock,
  Search,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const DEMO_SCENARIOS = [
  {
    prompt: '“Spicy veg under ₹300 arriving in 30 mins, no peanuts”',
    tool: 'search_restaurants',
    result: 'Found 6 safe open restaurants in Bengaluru',
    badge: 'Peanut allergen blocked · ₹285 total',
    badgeColor: 'bg-emerald-400/25 text-emerald-50 border-emerald-200/30',
  },
  {
    prompt: '“Add Prawn Curry to my cart”',
    tool: 'add_to_cart',
    result: 'Blocked by server-side shellfish guardrail',
    badge: 'Refused unsafe dish · Offered 10 alternatives',
    badgeColor: 'bg-rose-400/30 text-rose-50 border-rose-200/40',
  },
  {
    prompt: '“Place order now” (without preview)',
    tool: 'place_order',
    result: 'Requires single-use confirmation_id from preview_order',
    badge: 'Prompt injection & skip-confirm blocked',
    badgeColor: 'bg-amber-400/30 text-amber-50 border-amber-200/40',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoIdx, setDemoIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDemoIdx((prev) => (prev + 1) % DEMO_SCENARIOS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);

  const activeDemo = DEMO_SCENARIOS[demoIdx];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#FAF8F5]">
      <div className="hidden flex-1 flex-col justify-between bg-gradient-to-br from-brand-600 via-brand-500 to-amber-500 p-10 text-white lg:flex xl:p-12">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">Twiggy Genie</h1>
            <p className="text-xs font-medium text-white/80">MCP-Powered Food Ordering</p>
          </div>
        </div>

        <div className="max-w-lg space-y-6">
          <h2 className="font-display text-4xl font-extrabold leading-tight">
            Order what you crave, safely in seconds.
          </h2>
          <p className="text-sm leading-relaxed text-white/90">
            Natural-language food ordering backed by real server-side guardrails for your diet,
            allergies, budget, and delivery ETA — powered by the exact same MCP server you can
            connect to Claude Desktop or Cursor.
          </p>

          {/* Interactive live preview card */}
          <div className="rounded-3xl border border-white/25 bg-white/10 p-5 shadow-2xl backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/90">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
                Live Genie Simulation
              </span>
              <div className="flex gap-1.5">
                {DEMO_SCENARIOS.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setDemoIdx(i)}
                    className={`h-2 rounded-full transition-all ${
                      i === demoIdx ? 'w-6 bg-white' : 'w-2 bg-white/40 hover:bg-white/70'
                    }`}
                    aria-label={`Show scenario ${i + 1}`}
                  />
                ))}
              </div>
            </div>

            <div key={demoIdx} className="fade-up space-y-2.5">
              <div className="rounded-2xl bg-white/95 px-4 py-2.5 text-sm font-semibold text-stone-900 shadow-sm">
                {activeDemo.prompt}
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-stone-950/25 px-3 py-2 text-xs">
                {demoIdx === 0 ? (
                  <Search className="h-3.5 w-3.5 shrink-0 text-amber-200" />
                ) : demoIdx === 1 ? (
                  <Ban className="h-3.5 w-3.5 shrink-0 text-rose-200" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-200" />
                )}
                <code className="font-mono font-bold text-amber-100">{activeDemo.tool}</code>
                <span className="text-white/80">— {activeDemo.result}</span>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${activeDemo.badgeColor}`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {activeDemo.badge}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-xs text-white/90">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Diet & Allergens</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Lock className="h-4 w-4 shrink-0" />
              <span>Confirm IDs</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Zap className="h-4 w-4 shrink-0" />
              <span>8 MCP Tools</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-white/70">Twiggy Genie v1 · 120 Restaurants · 3,000 Dishes</p>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-stone-200/80 bg-white p-8 shadow-card">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-extrabold text-stone-900">Twiggy Genie</span>
          </div>

          <h2 className="font-display text-2xl font-bold text-stone-900">Welcome back</h2>
          <p className="mt-1 text-sm text-stone-500">Sign in to chat with Genie and track orders.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-100"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? 'Signing in…' : 'Sign in'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-stone-500">
            New to Twiggy Genie?{' '}
            <Link to="/register" className="font-semibold text-brand-600 hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
