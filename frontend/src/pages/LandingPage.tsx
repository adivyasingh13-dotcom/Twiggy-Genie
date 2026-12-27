import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Clock,
  Lock,
  MessageSquareText,
  ShieldCheck,
  Utensils,
} from "lucide-react";
import { api } from "../lib/api";
import type { Restaurant } from "../types";
import { RestaurantCard } from "../components/RestaurantCard";
import { useAuth } from "../context/AuthContext";

const SAMPLE_PROMPTS = [
  "Order something spicy and veg under ₹300 in 30 min, no peanuts",
  "Get me a light Jain lunch",
  "Chinese food, I am allergic to soy",
  "Chicken biryani for two",
];

export function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState("");
  const [featured, setFeatured] = useState<Restaurant[]>([]);
  const [stats, setStats] = useState<{ restaurants: number; dishes: number; cities: number } | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);

  useEffect(() => {
    void api
      .meta()
      .then((m) => {
        if (
          !m ||
          !Array.isArray(m.cities) ||
          typeof m.restaurant_count !== "number" ||
          typeof m.dish_count !== "number"
        ) {
          throw new Error("Catalog metadata response is incomplete.");
        }
        setStats({
          restaurants: m.restaurant_count,
          dishes: m.dish_count,
          cities: m.cities.length,
        });
        setStatsError(null);
      })
      .catch((err: unknown) => {
        setStats(null);
        setStatsError(
          err instanceof Error ? err.message : "Could not load catalog statistics."
        );
      });
    void api
      .searchRestaurants({ city: user?.profile.city ?? "Bengaluru", open_only: true, limit: 3, sort_by: "rating" })
      .then((res) => setFeatured(res.restaurants))
      .catch(() => {});
  }, [user?.profile.city]);

  const startChat = (text: string) => {
    const q = text.trim();
    if (q) {
      navigate(`/genie?q=${encodeURIComponent(q)}`);
    } else {
      navigate("/genie");
    }
  };

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-20">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D4E3DA] bg-[#E9F3EE] px-3.5 py-1 text-xs font-medium text-[#214F3A]">
              <Utensils className="w-3.5 h-3.5" />
              Natural-language ordering · Authenticated MCP
            </span>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-[#1B2420]">
              Tell us what you crave.
              <br />
              We handle the menu,
              <br />
              <span className="text-[#2D6A4F]">allergies, and checkout.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#5C6660] max-w-xl leading-relaxed">
              Twiggy Genie lets you order dinner from this web app or any MCP-compatible AI
              assistant. Every dietary rule, allergen check, delivery estimate, and order
              confirmation is verified by our backend.
            </p>

            {/* Quick composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                startChat(prompt);
              }}
              className="card-warm p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-xl"
            >
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Try: spicy veg under ₹300, no peanuts, within 30 min..."
                className="flex-1 bg-transparent px-3 py-2.5 text-sm text-[#1B2420] placeholder:text-[#828B85] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#214F3A] transition-colors shrink-0"
              >
                Ask Genie
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="flex flex-wrap gap-2 max-w-xl">
              {SAMPLE_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => startChat(p)}
                  className="rounded-full border border-[#E5DED2] bg-white px-3 py-1.5 text-xs text-[#4A554F] hover:border-[#2D6A4F] hover:text-[#214F3A] transition-colors text-left"
                >
                  “{p}”
                </button>
              ))}
            </div>

            {stats && (
              <div className="pt-4 flex flex-wrap gap-8 text-sm">
                <div>
                  <p className="font-display text-2xl font-semibold text-[#1B2420]">
                    {stats.restaurants}
                  </p>
                  <p className="text-xs text-[#5C6660]">Restaurants seeded</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-semibold text-[#1B2420]">
                    {stats.dishes.toLocaleString()}
                  </p>
                  <p className="text-xs text-[#5C6660]">Tagged dishes</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-semibold text-[#1B2420]">
                    {stats.cities}
                  </p>
                  <p className="text-xs text-[#5C6660]">Indian cities</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-semibold text-[#1B2420]">8</p>
                  <p className="text-xs text-[#5C6660]">Remote MCP tools</p>
                </div>
              </div>
            )}
            {statsError && (
              <p role="alert" className="pt-4 text-sm text-[#8A1C13]">
                Catalog statistics unavailable: {statsError}
              </p>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="card-warm overflow-hidden">
              <div className="h-64 sm:h-72 relative bg-gradient-to-br from-[#EDE4D3] to-[#D9CCB5]">
                <img
                  src="https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1000&q=85"
                  alt="Warm Indian meal spread"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 space-y-3 bg-white">
                <div className="flex items-center justify-between text-xs text-[#5C6660]">
                  <span className="font-medium text-[#214F3A] bg-[#E9F3EE] rounded-full px-2.5 py-0.5">
                    Safe preview ready
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#2D6A4F]" />
                    ~24 min ETA
                  </span>
                </div>
                <p className="text-sm text-[#1B2420] leading-relaxed">
                  “Found spicy vegetarian dishes without peanuts under ₹300. Nothing is placed
                  until you explicitly confirm your preview.”
                </p>
                <div className="pt-2 flex items-center gap-3">
                  <Link
                    to="/genie"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2D6A4F] hover:text-[#214F3A]"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    Open Genie Chat
                  </Link>
                  <span className="text-[#E5DED2]">|</span>
                  <Link
                    to="/discover"
                    className="text-sm font-medium text-[#5C6660] hover:text-[#1B2420]"
                  >
                    Browse menus
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="border-y border-[#E5DED2] bg-[#F5F0E6]/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 grid md:grid-cols-3 gap-8">
          <div className="space-y-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E9F3EE] text-[#2D6A4F]">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <h3 className="text-base font-semibold text-[#1B2420]">Backend-enforced safety</h3>
            <p className="text-sm text-[#5C6660] leading-relaxed">
              Declared allergens, vegetarian rules, and conservative Jain metadata are checked
              on every cart action — never left up to an LLM prompt.
            </p>
          </div>
          <div className="space-y-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FBF0EB] text-[#C26743]">
              <Lock className="w-5 h-5" />
            </span>
            <h3 className="text-base font-semibold text-[#1B2420]">Single-use confirmations</h3>
            <p className="text-sm text-[#5C6660] leading-relaxed">
              Every order requires a short-lived, cart-hashed confirmation ID from
              <code className="mx-1 rounded bg-white px-1 py-0.5 text-xs border border-[#E5DED2]">preview_order</code>.
              Orders above ₹2,000 ask twice.
            </p>
          </div>
          <div className="space-y-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-[#E5DED2] text-[#1B2420]">
              <MessageSquareText className="w-5 h-5" />
            </span>
            <h3 className="text-base font-semibold text-[#1B2420]">Open MCP endpoint</h3>
            <p className="text-sm text-[#5C6660] leading-relaxed">
              Connect Claude Desktop, Cursor, or MCP Inspector directly to
              <code className="mx-1 rounded bg-white px-1 py-0.5 text-xs border border-[#E5DED2]">/mcp</code>
              with a per-user Bearer token and run all 8 ordering tools.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Restaurants */}
      {featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1B2420]">
                Top-rated kitchens in {user?.profile.city ?? "Bengaluru"}
              </h2>
              <p className="text-sm text-[#5C6660] mt-1">
                Live distance-based ETA calculated from restaurant coordinates.
              </p>
            </div>
            <Link
              to="/restaurants"
              className="text-sm font-medium text-[#2D6A4F] hover:text-[#214F3A] inline-flex items-center gap-1 shrink-0"
            >
              View all
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featured.map((r) => (
              <RestaurantCard key={r.id} restaurant={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
