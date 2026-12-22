import { useState } from 'react';
import { Save, ShieldCheck, Menu, CheckCircle2, Ban, Utensils } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../lib/api';
import type { DietPreference } from '../types';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];

const DIET_META: Record<DietPreference, { label: string; desc: string }> = {
  veg: { label: 'Vegetarian', desc: 'Veg dishes only (no egg or meat)' },
  jain: { label: 'Jain', desc: 'Strictly Jain-friendly veg dishes only' },
  eggetarian: { label: 'Eggetarian', desc: 'Veg + egg dishes (no meat/seafood)' },
  nonveg: { label: 'Non-Veg', desc: 'All permitted dishes (allergens still blocked)' },
};

export function ProfilePage({ onOpenMobileSidebar }: { onOpenMobileSidebar: () => void }) {
  const { user, setProfile } = useAuth();
  const { showToast } = useToast();
  const profile = user!.profile;

  const [name, setName] = useState(profile.name);
  const [city, setCity] = useState(profile.city);
  const [address, setAddress] = useState(profile.address);
  const [diet, setDiet] = useState<DietPreference>(profile.diet);
  const [allergens, setAllergens] = useState<string[]>(profile.allergens);
  const [budget, setBudget] = useState(profile.defaultBudget ? String(profile.defaultBudget) : '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (a: string) => {
    setSaved(false);
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await api.updateProfile({
        name,
        city,
        address,
        diet,
        allergens,
        defaultBudget: budget ? Number(budget) : null,
      });
      setProfile(res.profile);
      setSaved(true);
      showToast('Safety & taste profile updated!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update profile';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-1 flex-col overflow-y-auto bg-[#FAF8F5]">
      <header className="flex items-center gap-3 border-b border-stone-200/80 bg-white px-4 py-3.5 sm:px-6">
        <button
          onClick={onOpenMobileSidebar}
          className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-display text-lg font-bold text-stone-900">Taste & Safety Profile</h1>
          <p className="text-xs text-stone-500">Enforced server-side across Genie AI and MCP tools</p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl p-4 sm:p-6">
        <form
          onSubmit={handleSave}
          className="fade-up space-y-5 rounded-3xl border border-stone-200/80 bg-white p-6 shadow-soft"
        >
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Your dietary and allergen settings are checked independently by the backend before
              searching, adding to cart, previewing, and placing any order.
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">Name</label>
              <input
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">City</label>
              <select
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setSaved(false);
                }}
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand-400 focus:bg-white"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                Delivery Address
              </label>
              <input
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setSaved(false);
                }}
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                Default Budget (₹)
              </label>
              <input
                type="number"
                min={50}
                value={budget}
                onChange={(e) => {
                  setBudget(e.target.value);
                  setSaved(false);
                }}
                placeholder="500"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand-400 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold text-stone-700">
              Dietary Preference
            </label>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {(['veg', 'jain', 'eggetarian', 'nonveg'] as DietPreference[]).map((option) => {
                const active = diet === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setDiet(option);
                      setSaved(false);
                    }}
                    className={`rounded-2xl border p-3 text-left transition ${
                      active
                        ? 'border-brand-500 bg-brand-50/70 ring-1 ring-brand-200'
                        : 'border-stone-200 bg-white hover:bg-stone-50'
                    }`}
                  >
                    <p
                      className={`text-xs font-bold ${active ? 'text-brand-700' : 'text-stone-800'}`}
                    >
                      {DIET_META[option].label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-500">{DIET_META[option].desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold text-stone-700">
                Allergens Strictly Blocked
              </label>
              <span className="text-[11px] font-medium text-stone-400">
                {allergens.length} selected
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                      active
                        ? 'border-rose-400 bg-rose-50 text-rose-700'
                        : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {active && <Ban className="h-3 w-3" />}
                    {a.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live active-guardrail summary */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-stone-800">
              <Utensils className="h-3.5 w-3.5 text-brand-500" />
              Live Guardrail Preview
            </p>
            <p className="mt-1 text-stone-600">
              Showing open restaurants in <strong>{city}</strong> · Diet:{' '}
              <strong>{DIET_META[diet].label}</strong> · Blocking:{' '}
              <strong>
                {allergens.length > 0 ? allergens.map((a) => a.replace('_', ' ')).join(', ') : 'none'}
              </strong>
              {budget ? ` · Warning above ₹${budget}` : ''}.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          {saved && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Profile saved. All future searches and cart checks use these rules.
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 active:scale-[0.99] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving…' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
