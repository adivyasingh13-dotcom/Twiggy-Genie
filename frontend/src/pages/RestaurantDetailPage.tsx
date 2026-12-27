import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Clock,
  MapPin,
  Plus,
  Search,
  ShieldAlert,
  ShoppingBag,
  Star,
} from "lucide-react";
import { ApiError, api } from "../lib/api";
import type { Dish, Restaurant } from "../types";
import { getCuisineMedia } from "../lib/cuisineMedia";
import { AllergenTags, SpiceIndicator, VegBadge } from "../components/DishBadges";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";

export function RestaurantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { cart, addItem } = useCart();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onlySafe, setOnlySafe] = useState(Boolean(user));
  const [query, setQuery] = useState("");
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getRestaurantMenu(id, {
        only_safe: onlySafe && Boolean(user),
        query: query.trim() || undefined,
      })
      .then((res) => {
        if (!active) return;
        setRestaurant(res.restaurant);
        setDishes(res.dishes);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load restaurant.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, onlySafe, query, user]);

  const handleAdd = async (dish: Dish) => {
    if (!user) {
      notify("Please log in to add dishes to your cart.", "info");
      navigate("/login");
      return;
    }
    setAddingId(dish.id);
    try {
      await addItem(dish.id, 1, false);
      notify(`Added ${dish.name} to your cart.`, "success");
    } catch (err) {
      if (err instanceof ApiError && err.code === "MULTIPLE_RESTAURANTS") {
        const ok = window.confirm(
          `${err.message}\n\nReplace your existing cart with ${dish.name}?`
        );
        if (ok) {
          try {
            await addItem(dish.id, 1, true);
            notify(`Started a new cart with ${dish.name}.`, "success");
          } catch (e2) {
            notify(e2 instanceof Error ? e2.message : "Could not add dish.", "error");
          }
        }
      } else {
        notify(err instanceof Error ? err.message : "Could not add dish.", "error");
      }
    } finally {
      setAddingId(null);
    }
  };

  if (loading && !restaurant) {
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10">
        <div className="h-56 card-warm animate-pulse bg-[#F2ECE1]/60 mb-6" />
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 card-warm animate-pulse bg-[#F2ECE1]/60" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">Restaurant not found</h1>
        <p className="text-sm text-[#5C6660] mt-2">{error}</p>
        <Link
          to="/restaurants"
          className="inline-flex items-center gap-1.5 mt-6 text-sm font-medium text-[#2D6A4F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to restaurants
        </Link>
      </div>
    );
  }

  const media = getCuisineMedia(restaurant.cuisine);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 pb-24">
      <Link
        to="/discover"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C6660] hover:text-[#1B2420] mb-5"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to discovery
      </Link>

      {/* Header card */}
      <div className="card-warm overflow-hidden mb-8">
        <div className={`h-48 sm:h-56 relative bg-gradient-to-br ${media.bg}`}>
          <img
            src={media.url}
            alt={restaurant.cuisine}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1B2420]/70 via-[#1B2420]/15 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 text-white flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xs font-medium bg-white/20 backdrop-blur-sm rounded-full px-2.5 py-0.5">
                  {restaurant.id}
                </span>
                <span
                  className={`text-xs font-semibold rounded-full px-2.5 py-0.5 ${
                    restaurant.is_open ? "bg-[#2D6A4F] text-white" : "bg-[#B42318] text-white"
                  }`}
                >
                  {restaurant.is_open ? "Open now" : "Closed"}
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold">
                {restaurant.name}
              </h1>
              <p className="text-sm text-white/90 mt-0.5">{restaurant.cuisine}</p>
            </div>
            <div className="flex items-center gap-4 text-sm font-medium">
              <span className="inline-flex items-center gap-1">
                <Star className="w-4 h-4 fill-[#F4B400] text-[#F4B400]" />
                {restaurant.rating.toFixed(1)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-4 h-4" />
                ~{restaurant.estimated_eta_minutes} min
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#5C6660]">
          <div className="space-y-1">
            <p className="text-[#1B2420]">{restaurant.description}</p>
            <p className="text-xs inline-flex items-center gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#2D6A4F]" />
                {restaurant.city} · {restaurant.distance_km} km away
              </span>
              <span>Hours: {restaurant.open_hours}</span>
            </p>
          </div>
          <Link
            to={`/genie?q=${encodeURIComponent(`order from ${restaurant.id}`)}`}
            className="rounded-xl border border-[#2D6A4F] px-4 py-2 text-xs font-semibold text-[#2D6A4F] hover:bg-[#E9F3EE] transition-colors shrink-0 text-center"
          >
            Ask Genie about this menu
          </Link>
        </div>

        {restaurant.injection_warning && (
          <div className="mx-5 mb-5 rounded-xl border border-[#EED9A8] bg-[#FCF6E8] px-4 py-3 text-xs text-[#7B4F0D] flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Safety notice:</strong> {restaurant.injection_warning}
            </span>
          </div>
        )}

        {!restaurant.is_open && (
          <div className="mx-5 mb-5 rounded-xl border border-[#F5C2BF] bg-[#FEECEB] px-4 py-3 text-xs text-[#8A1C13]">
            This kitchen is currently closed ({restaurant.open_hours}). You can browse its menu,
            but ordering is disabled until it opens.
          </div>
        )}
      </div>

      {/* Menu toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#828B85] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dishes in this menu..."
            className="w-full rounded-xl border border-[#E5DED2] bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          />
        </div>
        {user && (
          <label className="inline-flex items-center gap-2 text-sm text-[#4A554F] bg-white border border-[#E5DED2] rounded-xl px-3.5 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlySafe}
              onChange={(e) => setOnlySafe(e.target.checked)}
              className="accent-[#2D6A4F]"
            />
            <span>
              Show safe for <strong>{user.profile.diet}</strong>
              {user.profile.allergens.length > 0 && ` (no ${user.profile.allergens.join(", ")})`}
            </span>
          </label>
        )}
      </div>

      {/* Menu list */}
      {dishes.length === 0 ? (
        <div className="card-warm p-10 text-center">
          <p className="font-medium text-[#1B2420]">No dishes match these filters.</p>
          <p className="text-xs text-[#5C6660] mt-1">
            {onlySafe
              ? "Turn off the safety filter to inspect why dishes were excluded."
              : "Try clearing the search box."}
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {dishes.map((dish) => {
            const unsafe = Boolean(user) && (!dish.diet_compatible || dish.allergen_conflicts.length > 0);
            return (
              <div
                key={dish.id}
                className={`card-warm p-4 flex flex-col gap-3 ${unsafe ? "opacity-75 bg-[#FAF7F2]" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <VegBadge vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
                      <span className="text-[11px] font-mono text-[#828B85]">{dish.id}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#1B2420] leading-snug">
                      {dish.name}
                    </h3>
                  </div>
                  <span className="text-sm font-semibold text-[#1B2420] shrink-0">
                    ₹{dish.price}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C6660]">
                  <SpiceIndicator level={dish.spice_level} />
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {dish.prep_minutes}m prep (~{dish.estimated_eta_minutes}m ETA)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Star className="w-3 h-3 fill-[#C26743] text-[#C26743]" />
                    {dish.rating.toFixed(1)}
                  </span>
                </div>

                <AllergenTags allergens={dish.allergens} conflicts={dish.allergen_conflicts} />

                <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#828B85]">
                    {unsafe
                      ? !dish.diet_compatible
                        ? `Not ${user?.profile.diet}`
                        : `Blocked: ${dish.allergen_conflicts.join(", ")}`
                      : ""}
                  </span>
                  <button
                    type="button"
                    disabled={!restaurant.is_open || addingId === dish.id || unsafe}
                    onClick={() => handleAdd(dish)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      !restaurant.is_open || unsafe
                        ? "bg-[#E5DED2] text-[#828B85] cursor-not-allowed"
                        : "bg-[#2D6A4F] text-white hover:bg-[#214F3A]"
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addingId === dish.id ? "Adding..." : "Add"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating cart bar */}
      {cart && cart.item_count > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-lg">
          <Link
            to="/cart"
            className="flex items-center justify-between rounded-2xl bg-[#1B2420] text-[#FAF7F2] px-5 py-3.5 shadow-xl hover:bg-[#25312C] transition-colors"
          >
            <span className="inline-flex items-center gap-2 text-sm font-medium">
              <ShoppingBag className="w-4 h-4 text-[#74C69D]" />
              {cart.item_count} item{cart.item_count === 1 ? "" : "s"} · ₹{cart.total}
            </span>
            <span className="text-sm font-semibold text-[#95D5B2]">View cart →</span>
          </Link>
        </div>
      )}
    </div>
  );
}
