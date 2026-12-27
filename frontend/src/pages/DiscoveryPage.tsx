import { useEffect, useState } from "react";
import { Filter, Search, SlidersHorizontal } from "lucide-react";
import { api } from "../lib/api";
import type { CatalogMeta, Restaurant } from "../types";
import { RestaurantCard } from "../components/RestaurantCard";
import { useAuth } from "../context/AuthContext";

export function DiscoveryPage({ mode = "discover" }: { mode?: "discover" | "listing" }) {
  const { user } = useAuth();
  const [meta, setMeta] = useState<CatalogMeta | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [city, setCity] = useState(mode === "listing" ? "all" : user?.profile.city ?? "Bengaluru");
  const [cuisine, setCuisine] = useState("all");
  const [diet, setDiet] = useState(user?.profile.diet ?? "");
  const [query, setQuery] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxEta, setMaxEta] = useState("");
  const [openOnly, setOpenOnly] = useState(mode === "discover");
  const [sortBy, setSortBy] = useState("rating");

  useEffect(() => {
    void api.meta().then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (mode === "discover" && user?.profile.city) {
      setCity(user.profile.city);
    }
  }, [mode, user?.profile.city]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .searchRestaurants({
        city,
        cuisine,
        query: query.trim() || undefined,
        diet: diet || undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        max_eta: maxEta ? Number(maxEta) : undefined,
        open_only: openOnly,
        sort_by: sortBy,
        limit: 120,
      })
      .then((res) => {
        if (!active) return;
        setRestaurants(res.restaurants);
        setTotalCount(res.count);
        setNote(res.note ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load restaurants.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city, cuisine, query, diet, maxPrice, maxEta, openOnly, sortBy]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1B2420]">
            {mode === "listing" ? "All Restaurants" : "Discover nearby kitchens"}
          </h1>
          <p className="text-sm text-[#5C6660] mt-1.5">
            {mode === "listing"
              ? "Browse all 120 seeded kitchens across 6 Indian cities with live ETA and safety metadata."
              : "Filtered by your dietary preference, allergens, price limit, and delivery window."}
          </p>
        </div>
        {!loading && (
          <span className="text-xs font-medium text-[#5C6660] bg-white border border-[#E5DED2] rounded-full px-3 py-1.5 self-start sm:self-auto">
            {totalCount} restaurant{totalCount === 1 ? "" : "s"} found
          </span>
        )}
      </div>

      {/* Filters bar */}
      <div className="card-warm p-4 mb-8 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-[#828B85] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search restaurant, dish, or ID (e.g. R001)..."
              className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
            />
          </div>

          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            aria-label="Filter by city"
            className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          >
            <option value="all">All cities</option>
            {(meta?.cities ?? ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"]).map(
              (c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              )
            )}
          </select>

          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            aria-label="Filter by cuisine"
            className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          >
            <option value="all">All cuisines</option>
            {(meta?.cuisines ?? []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={diet}
            onChange={(e) => setDiet(e.target.value)}
            aria-label="Filter by diet"
            className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          >
            <option value="">Any diet</option>
            <option value="veg">Vegetarian</option>
            <option value="jain">Jain-friendly</option>
            <option value="eggetarian">Eggetarian</option>
            <option value="nonveg">Non-vegetarian</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort restaurants"
            className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          >
            <option value="rating">Top rated</option>
            <option value="eta">Fastest ETA</option>
            <option value="price">Lowest avg price</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-[#F0EAE0] text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#5C6660]">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Refinements:
          </span>
          <label className="inline-flex items-center gap-1.5 text-[#4A554F]">
            <span>Max dish ₹</span>
            <input
              type="number"
              min={50}
              max={2000}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="350"
              className="w-20 rounded-lg border border-[#E5DED2] bg-[#FAF7F2] px-2 py-1 text-xs focus:outline-none focus:border-[#2D6A4F]"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-[#4A554F]">
            <span>Max ETA (min)</span>
            <input
              type="number"
              min={10}
              max={120}
              value={maxEta}
              onChange={(e) => setMaxEta(e.target.value)}
              placeholder="35"
              className="w-16 rounded-lg border border-[#E5DED2] bg-[#FAF7F2] px-2 py-1 text-xs focus:outline-none focus:border-[#2D6A4F]"
            />
          </label>
          <label className="inline-flex items-center gap-2 text-[#4A554F] cursor-pointer">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
              className="accent-[#2D6A4F] rounded"
            />
            Open now only
          </label>
          {(query || cuisine !== "all" || maxPrice || maxEta || (diet && diet !== user?.profile.diet)) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCuisine("all");
                setMaxPrice("");
                setMaxEta("");
                setDiet(user?.profile.diet ?? "");
                setOpenOnly(false);
              }}
              className="ml-auto text-[#C26743] font-medium hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5C2BF] bg-[#FEECEB] p-4 text-sm text-[#8A1C13] mb-6">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="card-warm h-72 animate-pulse bg-[#F2ECE1]/60" />
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="card-warm p-12 text-center">
          <Filter className="w-8 h-8 text-[#828B85] mx-auto mb-3" />
          <h2 className="font-display text-xl font-semibold text-[#1B2420]">
            No matching restaurants
          </h2>
          <p className="text-sm text-[#5C6660] mt-2 max-w-md mx-auto">
            {note ?? "Try broadening your price range, delivery window, cuisine, or switching to All cities."}
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {restaurants.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} />
          ))}
        </div>
      )}
    </div>
  );
}
