import { useEffect, useState } from 'react';
import { Search, Star, Clock, Flame, Plus, ChevronLeft, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api';
import type { Dish, Restaurant } from '../types';

interface Props {
  onAddToCart: (dishId: string) => Promise<void>;
  addingDishId: string | null;
}

export function RestaurantBrowser({ onAddToCart, addingDishId }: Props) {
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRest, setSelectedRest] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);

  const loadRestaurants = async (q = query, c = cuisine) => {
    setLoading(true);
    try {
      const res = await api.searchRestaurants({
        query: q || undefined,
        cuisine: c || undefined,
        limit: 18,
      });
      setRestaurants(res.restaurants);
    } catch {
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRestaurants('', '');
  }, []);

  const openMenu = async (r: Restaurant) => {
    setSelectedRest(r);
    setMenuLoading(true);
    try {
      const res = await api.getMenu(r.id, false);
      setDishes(res.dishes);
    } catch {
      setDishes([]);
    } finally {
      setMenuLoading(false);
    }
  };

  if (selectedRest) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setSelectedRest(null)}
          className="flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-brand-600"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to restaurants
        </button>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-stone-900">
                {selectedRest.name}
              </h2>
              <p className="mt-0.5 text-sm text-stone-500">
                {selectedRest.cuisine} · {selectedRest.city} · Open {selectedRest.open_hours}
              </p>
              <p className="mt-2 text-xs text-stone-600">{selectedRest.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                <Star className="h-3.5 w-3.5 fill-current" />
                {selectedRest.rating}
              </span>
              {selectedRest.eta_minutes !== undefined && (
                <span className="flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                  <Clock className="h-3.5 w-3.5" />
                  {selectedRest.eta_minutes}m
                </span>
              )}
            </div>
          </div>
          {selectedRest.untrusted_content_flagged && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Untrusted text in this restaurant description was neutralized automatically.</span>
            </div>
          )}
        </div>

        {menuLoading ? (
          <p className="py-8 text-center text-sm text-stone-500">Loading safe menu…</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {dishes.map((d) => (
              <div
                key={d.id}
                className="flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-4 shadow-soft"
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
                    </div>
                    <span className="text-xs font-semibold text-amber-600">★ {d.rating}</span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-stone-900">{d.name}</h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                    {d.jain_friendly && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
                        Jain
                      </span>
                    )}
                    <span className="flex items-center gap-0.5">
                      <Flame className="h-3 w-3 text-brand-500" />
                      Spice {d.spice_level}/5
                    </span>
                    <span>· {d.prep_minutes}m prep</span>
                  </div>
                  {d.allergens.length > 0 && (
                    <p className="mt-1 text-[10px] text-stone-400">
                      Contains: {d.allergens.join(', ')}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3">
                  <span className="text-sm font-bold tabular-nums text-stone-900">₹{d.price}</span>
                  <button
                    onClick={() => void onAddToCart(d.id)}
                    disabled={addingDishId === d.id}
                    className="flex items-center gap-1 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-600 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {addingDishId === d.id ? 'Adding…' : 'Add'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadRestaurants(query, cuisine);
        }}
        className="flex flex-wrap gap-2"
      >
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search restaurants or dishes…"
            className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
        </div>
        <select
          value={cuisine}
          onChange={(e) => {
            setCuisine(e.target.value);
            void loadRestaurants(query, e.target.value);
          }}
          className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400"
        >
          <option value="">All cuisines</option>
          {['South Indian', 'North Indian', 'Biryani', 'Chinese', 'Street Food', 'Healthy', 'Desserts', 'Seafood'].map(
            (c) => (
              <option key={c} value={c}>
                {c}
              </option>
            )
          )}
        </select>
        <button
          type="submit"
          className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-800"
        >
          Filter
        </button>
      </form>

      {loading ? (
        <p className="py-10 text-center text-sm text-stone-500">Finding safe restaurants…</p>
      ) : restaurants.length === 0 ? (
        <p className="py-10 text-center text-sm text-stone-500">
          No open restaurants match your profile and filters.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {restaurants.map((r) => (
            <button
              key={r.id}
              onClick={() => void openMenu(r)}
              className="flex flex-col rounded-2xl border border-stone-200/80 bg-white p-4 text-left shadow-soft transition hover:border-brand-300 hover:shadow-card"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-stone-900">{r.name}</h3>
                  <p className="text-xs text-stone-500">{r.cuisine}</p>
                </div>
                <span className="flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                  <Star className="h-3 w-3 fill-current" />
                  {r.rating}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                {r.eta_minutes !== undefined && (
                  <span className="flex items-center gap-1 font-medium text-stone-700">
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
