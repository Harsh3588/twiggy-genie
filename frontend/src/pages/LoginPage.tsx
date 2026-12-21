import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, ArrowRight, ShieldCheck, Zap, Lock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
      <div className="hidden flex-1 flex-col justify-between bg-gradient-to-br from-brand-600 via-brand-500 to-amber-500 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">Twiggy Genie</h1>
            <p className="text-xs font-medium text-white/80">MCP-Powered Food Ordering</p>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h2 className="font-display text-4xl font-extrabold leading-tight">
            Order what you crave, safely in seconds.
          </h2>
          <p className="text-sm leading-relaxed text-white/90">
            Natural-language food ordering backed by real server-side guardrails for your diet,
            allergies, budget, and delivery ETA — powered by the exact same MCP server you can
            connect to Claude Desktop or Cursor.
          </p>
          <div className="space-y-3 pt-2 text-sm">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-white/90" />
              <span>Strict diet & allergen enforcement on every cart action</span>
            </div>
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-white/90" />
              <span>Cryptographic order confirmation IDs before placement</span>
            </div>
            <div className="flex items-center gap-3">
              <Zap className="h-5 w-5 text-white/90" />
              <span>Live MCP tool trace & deterministic ETA calculation</span>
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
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
