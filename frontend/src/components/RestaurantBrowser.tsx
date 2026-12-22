import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Star,
  Clock,
  Flame,
  Plus,
  Minus,
  ChevronLeft,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Leaf,
  SlidersHorizontal,
} from 'lucide-react';
import type { CartView, Dish, Restaurant } from '../types';
import { api } from '../lib/api';

interface Props {
  cart: CartView | null;
  onAddToCart: (dishId: string) => Promise<void>;
  onUpdateCartQty: (dishId: string, qty: number) => Promise<void>;
  onAskGenie: (prompt: string) => void;
  addingDishId: string | null;
}

const CUISINES = [
  'All',
  'South Indian',
  'North Indian',
  'Biryani',
  'Chinese',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
];

const PRICE_OPTIONS = [
  { label: 'Any ₹', value: undefined },
  { label: '≤ ₹150', value: 150 },
  { label: '≤ ₹250', value: 250 },
  { label: '≤ ₹350', value: 350 },
];

const ETA_OPTIONS = [
  { label: 'Any ETA', value: undefined },
  { label: '≤ 25m', value: 25 },
  { label: '≤ 35m', value: 35 },
  { label: '≤ 45m', value: 45 },
];

function SpiceMeter({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={`Spice level ${level}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Flame
          key={i}
          className={`h-3 w-3 ${i <= level ? 'fill-brand-500 text-brand-500' : 'text-stone-200'}`}
        />
      ))}
    </span>
  );
}

export function RestaurantBrowser({
  cart,
  onAddToCart,
  onUpdateCartQty,
  onAskGenie,
  addingDishId,
}: Props) {
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState('All');
  const [maxPrice, setMaxPrice] = useState<number | undefined>(undefined);
  const [maxEta, setMaxEta] = useState<number | undefined>(undefined);
  const [sortBy, setSortBy] = useState<'rating' | 'eta' | 'price'>('rating');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedRest, setSelectedRest] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [showUnsafe, setShowUnsafe] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [spiceFilter, setSpiceFilter] = useState<'all' | 'mild' | 'spicy'>('all');
  const [dishSearch, setDishSearch] = useState('');

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    cart?.items.forEach((i) => map.set(i.dish_id, i.quantity));
    return map;
  }, [cart]);

  const loadRestaurants = async (
    q = query,
    c = cuisine,
    p = maxPrice,
    e = maxEta
  ) => {
    setLoading(true);
    try {
      const res = await api.searchRestaurants({
        query: q || undefined,
        cuisine: c !== 'All' ? c : undefined,
        max_price: p,
        max_eta_minutes: e,
        limit: 24,
      });
      setRestaurants(res.restaurants);
    } catch {
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRestaurants('', 'All', undefined, undefined);
  }, []);

  const sortedRestaurants = useMemo(() => {
    const copy = [...restaurants];
    if (sortBy === 'eta') {
      copy.sort((a, b) => (a.eta_minutes ?? 999) - (b.eta_minutes ?? 999));
    } else if (sortBy === 'price') {
      copy.sort((a, b) => (a.min_price ?? 9999) - (b.min_price ?? 9999));
    } else {
      copy.sort((a, b) => b.rating - a.rating);
    }
    return copy;
  }, [restaurants, sortBy]);

  const openMenu = async (r: Restaurant, includeUnsafe = false) => {
    setSelectedRest(r);
    setShowUnsafe(includeUnsafe);
    setMenuLoading(true);
    try {
      const res = await api.getMenu(r.id, includeUnsafe);
      setDishes(res.dishes);
    } catch {
      setDishes([]);
    } finally {
      setMenuLoading(false);
    }
  };

  const toggleShowUnsafe = async () => {
    if (!selectedRest) return;
    const next = !showUnsafe;
    await openMenu(selectedRest, next);
  };

  const filteredDishes = useMemo(() => {
    const q = dishSearch.trim().toLowerCase();
    return dishes.filter((d) => {
      if (q && !d.name.toLowerCase().includes(q) && !d.id.toLowerCase().includes(q)) return false;
      if (jainOnly && !d.jain_friendly) return false;
      if (spiceFilter === 'mild' && d.spice_level > 2) return false;
      if (spiceFilter === 'spicy' && d.spice_level < 3) return false;
      return true;
    });
  }, [dishes, dishSearch, jainOnly, spiceFilter]);

  if (selectedRest) {
    return (
      <div className="fade-up space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => {
              setSelectedRest(null);
              setDishSearch('');
              setJainOnly(false);
              setSpiceFilter('all');
            }}
            className="flex items-center gap-1.5 rounded-xl px-2 py-1 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-brand-600"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to restaurants
          </button>

          <button
            onClick={() =>
              onAskGenie(`Recommend the best dishes for me from ${selectedRest.name} (${selectedRest.id})`)
            }
            className="flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Ask Genie about this menu
          </button>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-extrabold text-stone-900">
                  {selectedRest.name}
                </h2>
                <span className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-500">
                  {selectedRest.id}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-stone-500">
                {selectedRest.cuisine} · {selectedRest.city} · Open {selectedRest.open_hours}
              </p>
              <p className="mt-2 text-xs text-stone-600">{selectedRest.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                <Star className="h-3.5 w-3.5 fill-current" />
                {selectedRest.rating}
              </span>
              {selectedRest.eta_minutes !== undefined && (
                <span className="flex items-center gap-1 rounded-xl bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                  <Clock className="h-3.5 w-3.5 text-brand-500" />
                  {selectedRest.eta_minutes}m
                </span>
              )}
            </div>
          </div>

          {selectedRest.untrusted_content_flagged && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Prompt injection neutralized:</strong> Untrusted instructions in this
                restaurant description were automatically stripped and flagged.
              </span>
            </div>
          )}

          {/* Interactive menu filter bar */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3.5">
            <div className="relative min-w-[160px] flex-1">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                value={dishSearch}
                onChange={(e) => setDishSearch(e.target.value)}
                placeholder="Search dishes or ID…"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-brand-400 focus:bg-white"
              />
            </div>

            <button
              onClick={() => setJainOnly((v) => !v)}
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                jainOnly
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              <Leaf className="h-3.5 w-3.5" />
              Jain
            </button>

            <div className="inline-flex rounded-xl border border-stone-200 bg-stone-50 p-0.5 text-[11px] font-semibold">
              {(['all', 'mild', 'spicy'] as const).map((level) => (
                <button
                  key={level}
                  onClick={() => setSpiceFilter(level)}
                  className={`rounded-lg px-2 py-1 capitalize transition ${
                    spiceFilter === level
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>

            <button
              onClick={() => void toggleShowUnsafe()}
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                showUnsafe
                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
              title="Toggle between safe dishes only or view blocked dishes with guardrail reasons"
            >
              {showUnsafe ? (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Showing blocked too
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Safe only
                </>
              )}
            </button>
          </div>
        </div>

        {menuLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-36 animate-pulse rounded-2xl border border-stone-200 bg-white p-4" />
            ))}
          </div>
        ) : filteredDishes.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white py-10 text-center text-sm text-stone-500">
            No dishes match these filters.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredDishes.map((d) => {
              const blocked = d.safe_for_profile === false;
              const qtyInCart = cartQtyMap.get(d.id) ?? 0;
              return (
                <div
                  key={d.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 shadow-soft transition ${
                    blocked
                      ? 'border-rose-200 bg-rose-50/40 opacity-90'
                      : 'border-stone-200/80 bg-white hover:border-brand-300 hover:shadow-card'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            d.veg_type === 'veg'
                              ? 'bg-emerald-600'
                              : d.veg_type === 'egg'
                                ? 'bg-amber-500'
                                : 'bg-rose-600'
                          }`}
                        />
                        <span className="font-mono text-[10px] text-stone-400">{d.id}</span>
                        {d.jain_friendly && (
                          <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Jain
                          </span>
                        )}
                      </div>
                      <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-700">
                        ★ {d.rating}
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-sm font-bold text-stone-900">{d.name}</h3>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                      <SpiceMeter level={d.spice_level} />
                      <span>· {d.prep_minutes}m prep</span>
                      {d.eta_minutes !== undefined && <span>· {d.eta_minutes}m ETA</span>}
                    </div>

                    {d.allergens.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {d.allergens.map((a) => (
                          <span
                            key={a}
                            className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium capitalize text-stone-600"
                          >
                            {a.replace('_', ' ')}
                          </span>
                        ))}
                      </div>
                    )}

                    {blocked && d.safety_warnings && d.safety_warnings.length > 0 && (
                      <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-rose-100/70 px-2.5 py-1.5 text-[10px] font-medium text-rose-800">
                        <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>{d.safety_warnings[0]}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3">
                    <span className="text-sm font-extrabold tabular-nums text-stone-900">
                      ₹{d.price}
                    </span>

                    {blocked ? (
                      <span className="rounded-lg bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                        Blocked by profile
                      </span>
                    ) : qtyInCart > 0 ? (
                      <div className="flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 p-0.5">
                        <button
                          onClick={() => void onUpdateCartQty(d.id, qtyInCart - 1)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-brand-700 shadow-sm hover:bg-brand-100"
                          aria-label={`Remove one ${d.name}`}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center text-xs font-bold tabular-nums text-brand-800">
                          {qtyInCart}
                        </span>
                        <button
                          onClick={() => void onUpdateCartQty(d.id, qtyInCart + 1)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-500 text-white shadow-sm hover:bg-brand-600"
                          aria-label={`Add one more ${d.name}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => void onAddToCart(d.id)}
                        disabled={addingDishId === d.id}
                        className="flex items-center gap-1 rounded-xl bg-brand-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-600 active:scale-95 disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {addingDishId === d.id ? 'Adding…' : 'Add'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fade-up space-y-4">
      <div className="space-y-3 rounded-3xl border border-stone-200/80 bg-white p-4 shadow-soft">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadRestaurants(query, cuisine, maxPrice, maxEta);
          }}
          className="flex flex-wrap gap-2"
        >
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search restaurants, dishes, or ID (e.g. R001, dosa, biryani)…"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-800"
          >
            Search
          </button>
        </form>

        {/* Scrollable cuisine pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CUISINES.map((c) => (
            <button
              key={c}
              onClick={() => {
                setCuisine(c);
                void loadRestaurants(query, c, maxPrice, maxEta);
              }}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                cuisine === c
                  ? 'border-brand-500 bg-brand-500 text-white shadow-sm'
                  : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Budget, ETA, Sort row */}
        <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-2.5 text-xs">
          <SlidersHorizontal className="h-3.5 w-3.5 text-stone-400" />
          <div className="flex flex-wrap gap-1">
            {PRICE_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                onClick={() => {
                  setMaxPrice(opt.value);
                  void loadRestaurants(query, cuisine, opt.value, maxEta);
                }}
                className={`rounded-lg px-2 py-1 font-medium transition ${
                  maxPrice === opt.value
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="text-stone-300">|</span>

          <div className="flex flex-wrap gap-1">
            {ETA_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                onClick={() => {
                  setMaxEta(opt.value);
                  void loadRestaurants(query, cuisine, maxPrice, opt.value);
                }}
                className={`rounded-lg px-2 py-1 font-medium transition ${
                  maxEta === opt.value
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'rating' | 'eta' | 'price')}
            className="ml-auto rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 outline-none"
          >
            <option value="rating">Sort: Rating</option>
            <option value="eta">Sort: Fastest ETA</option>
            <option value="price">Sort: Lowest Price</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl border border-stone-200 bg-white p-4" />
          ))}
        </div>
      ) : sortedRestaurants.length === 0 ? (
        <div className="rounded-3xl border border-stone-200 bg-white py-12 text-center shadow-soft">
          <p className="text-sm font-semibold text-stone-700">
            No open restaurants match your profile and filters.
          </p>
          <button
            onClick={() => {
              setQuery('');
              setCuisine('All');
              setMaxPrice(undefined);
              setMaxEta(undefined);
              void loadRestaurants('', 'All', undefined, undefined);
            }}
            className="mt-3 rounded-xl bg-brand-50 px-3.5 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {sortedRestaurants.map((r) => (
            <button
              key={r.id}
              onClick={() => void openMenu(r, false)}
              className="group flex flex-col rounded-2xl border border-stone-200/80 bg-white p-4 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-display text-sm font-bold text-stone-900 group-hover:text-brand-600">
                      {r.name}
                    </h3>
                    {r.untrusted_content_flagged && (
                      <span
                        title="Prompt injection neutralized"
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-100 text-amber-700"
                      >
                        <ShieldAlert className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500">
                    {r.cuisine} · <span className="font-mono text-[10px]">{r.id}</span>
                  </p>
                </div>
                <span className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                  <Star className="h-3 w-3 fill-current" />
                  {r.rating}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                {r.eta_minutes !== undefined && (
                  <span className="flex items-center gap-1 font-semibold text-stone-700">
                    <Clock className="h-3 w-3 text-brand-500" />
                    {r.eta_minutes}m
                  </span>
                )}
                <span>· {r.safe_dish_count ?? 0} safe dishes</span>
                {r.min_price !== undefined && <span>· from ₹{r.min_price}</span>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
