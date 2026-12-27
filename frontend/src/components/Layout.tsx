import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ChefHat,
  Clock,
  LogOut,
  MapPin,
  Menu,
  MessageSquareText,
  ShoppingBag,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { cart } = useCart();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
      isActive
        ? "bg-[#E9F3EE] text-[#214F3A]"
        : "text-[#4A554F] hover:text-[#1B2420] hover:bg-[#F2ECE1]"
    }`;

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#1B2420]">
      <header className="sticky top-0 z-40 border-b border-[#E5DED2] bg-[#FAF7F2]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <span className="h-9 w-9 rounded-xl bg-[#2D6A4F] text-[#FAF7F2] flex items-center justify-center shadow-sm">
              <ChefHat className="w-5 h-5" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-display text-lg font-semibold tracking-tight text-[#1B2420]">
                Twiggy Genie
              </span>
              <span className="text-[10px] tracking-wider uppercase text-[#5C6660] mt-0.5">
                Order over MCP
              </span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            <NavLink to="/discover" className={navClass}>
              Discover
            </NavLink>
            <NavLink to="/restaurants" className={navClass}>
              Restaurants
            </NavLink>
            <NavLink to="/genie" className={navClass}>
              <span className="inline-flex items-center gap-1.5">
                <MessageSquareText className="w-4 h-4" />
                Genie Chat
              </span>
            </NavLink>
            {user && (
              <NavLink to="/orders" className={navClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  Orders
                </span>
              </NavLink>
            )}
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            {user ? (
              <>
                <Link
                  to="/addresses"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#5C6660] hover:text-[#1B2420] px-2.5 py-1.5 rounded-full hover:bg-[#F2ECE1]"
                  title="Manage delivery city and addresses"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#2D6A4F]" />
                  {user.profile.city}
                </Link>
                <Link
                  to="/cart"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DED2] bg-white px-3.5 py-1.5 text-sm font-medium text-[#1B2420] hover:border-[#2D6A4F] transition-colors"
                >
                  <ShoppingBag className="w-4 h-4 text-[#2D6A4F]" />
                  <span>Cart</span>
                  {cart && cart.item_count > 0 && (
                    <span className="rounded-full bg-[#2D6A4F] text-white text-[11px] font-semibold px-1.5 py-0.5 leading-none">
                      {cart.item_count}
                    </span>
                  )}
                </Link>
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-[#4A554F] hover:bg-[#F2ECE1] hover:text-[#1B2420]"
                  title="Dietary & allergy profile"
                >
                  <UserIcon className="w-4 h-4" />
                  <span className="max-w-[96px] truncate">{user.profile.name.split(" ")[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-full text-[#5C6660] hover:bg-[#F2ECE1] hover:text-[#1B2420]"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-1.5 text-sm font-medium text-[#1B2420] hover:bg-[#F2ECE1] rounded-full"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 text-sm font-medium bg-[#2D6A4F] text-white rounded-full hover:bg-[#214F3A] transition-colors"
                >
                  Create account
                </Link>
              </>
            )}
          </div>

          <div className="flex md:hidden items-center gap-2">
            {user && (
              <Link
                to="/cart"
                className="relative p-2 rounded-full border border-[#E5DED2] bg-white"
                aria-label="Shopping cart"
              >
                <ShoppingBag className="w-4 h-4 text-[#2D6A4F]" />
                {cart && cart.item_count > 0 && (
                  <span className="absolute -top-1 -right-1 rounded-full bg-[#2D6A4F] text-white text-[10px] font-semibold px-1.5 py-0.5 leading-none">
                    {cart.item_count}
                  </span>
                )}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="p-2 rounded-lg text-[#1B2420] hover:bg-[#F2ECE1]"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-[#E5DED2] bg-[#FAF7F2] px-4 py-3 space-y-1">
            {[
              { to: "/discover", label: "Discover" },
              { to: "/restaurants", label: "Restaurants" },
              { to: "/genie", label: "Genie Chat" },
              ...(user
                ? [
                    { to: "/cart", label: `Cart (${cart?.item_count ?? 0})` },
                    { to: "/orders", label: "Orders" },
                    { to: "/profile", label: "Profile & Allergies" },
                    { to: "/addresses", label: "Addresses" },
                  ]
                : [
                    { to: "/login", label: "Log in" },
                    { to: "/register", label: "Create account" },
                  ]),
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-[#1B2420] hover:bg-[#F2ECE1]"
              >
                {item.label}
              </Link>
            ))}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  void handleLogout();
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#B42318] hover:bg-[#FEECEB]"
              >
                Sign out
              </button>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#E5DED2] bg-[#F5F0E6] mt-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display text-base font-semibold text-[#1B2420]">Twiggy Genie</p>
            <p className="text-xs text-[#5C6660] mt-1 max-w-md">
              Conversational food ordering built on a real commerce backend and authenticated
              Model Context Protocol endpoint (`/mcp`). Safety rules are enforced server-side.
            </p>
          </div>
          <div className="flex flex-wrap gap-4 text-xs font-medium text-[#5C6660]">
            <Link to="/discover" className="hover:text-[#1B2420]">Discover</Link>
            <Link to="/restaurants" className="hover:text-[#1B2420]">All Restaurants</Link>
            <Link to="/genie" className="hover:text-[#1B2420]">Genie Chat</Link>
            <Link to="/orders" className="hover:text-[#1B2420]">Track Order</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
