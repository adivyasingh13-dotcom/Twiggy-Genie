import { Link } from "react-router-dom";
import { Clock, ShieldAlert, Star } from "lucide-react";
import type { Restaurant } from "../types";
import { getCuisineMedia } from "../lib/cuisineMedia";

export function RestaurantCard({ restaurant }: { restaurant: Restaurant }) {
  const media = getCuisineMedia(restaurant.cuisine);
  const priceBand = "₹".repeat(Math.max(1, Math.min(4, restaurant.price_band)));

  return (
    <Link
      to={`/restaurants/${restaurant.id}`}
      className="card-warm card-warm-hover overflow-hidden flex flex-col group"
    >
      <div className={`relative h-44 w-full bg-gradient-to-br ${media.bg} overflow-hidden`}>
        <img
          src={media.url}
          alt={`${restaurant.cuisine} dishes`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-sm ${
              restaurant.is_open
                ? "bg-white/92 text-[#214F3A]"
                : "bg-[#1B2420]/85 text-[#FAF7F2]"
            }`}
          >
            {restaurant.is_open ? "Open" : "Closed"}
          </span>
          {restaurant.injection_warning && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-[#FCF6E8]/95 px-2 py-0.5 text-[10px] font-semibold text-[#9A6414]"
              title={restaurant.injection_warning}
            >
              <ShieldAlert className="w-3 h-3" />
              Text filtered
            </span>
          )}
        </div>
        <div className="absolute bottom-3 right-3 rounded-full bg-white/92 backdrop-blur-sm px-2.5 py-1 text-xs font-semibold text-[#1B2420] inline-flex items-center gap-1 shadow-sm">
          <Star className="w-3.5 h-3.5 fill-[#C26743] text-[#C26743]" />
          {restaurant.rating.toFixed(1)}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-[#1B2420] leading-snug group-hover:text-[#2D6A4F] transition-colors">
            {restaurant.name}
          </h3>
          <span className="text-xs font-medium text-[#828B85] shrink-0">{priceBand}</span>
        </div>

        <p className="text-xs text-[#5C6660] mt-1">
          {restaurant.cuisine} · {restaurant.city}
        </p>

        <p className="text-xs text-[#828B85] mt-2 line-clamp-2 leading-relaxed">
          {restaurant.description}
        </p>

        <div className="mt-auto pt-3.5 border-t border-[#F0EAE0] flex items-center justify-between text-xs text-[#5C6660]">
          <span className="inline-flex items-center gap-1 font-medium text-[#1B2420]">
            <Clock className="w-3.5 h-3.5 text-[#2D6A4F]" />
            ~{restaurant.estimated_eta_minutes} min
          </span>
          <span>
            {restaurant.avg_dish_price ? `Avg ₹${restaurant.avg_dish_price}` : restaurant.open_hours}
          </span>
        </div>
      </div>
    </Link>
  );
}
