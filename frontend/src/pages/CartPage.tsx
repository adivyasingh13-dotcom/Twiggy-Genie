import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Clock, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { AllergenTags, VegBadge } from "../components/DishBadges";

export function CartPage() {
  const { cart, loading, updateItem, removeItem, clearCart } = useCart();
  const { notify } = useToast();
  const navigate = useNavigate();

  if (loading && !cart) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="card-warm h-64 animate-pulse bg-[#F2ECE1]/60" />
      </div>
    );
  }

  if (!cart || cart.item_count === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="h-14 w-14 rounded-2xl bg-[#F2ECE1] text-[#5C6660] flex items-center justify-center mx-auto mb-4">
          <ShoppingBag className="w-7 h-7" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-[#1B2420]">Your cart is empty</h1>
        <p className="text-sm text-[#5C6660] mt-2">
          Browse restaurants or ask Genie to put together a safe meal within your budget.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/genie"
            className="rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#214F3A]"
          >
            Ask Genie
          </Link>
          <Link
            to="/discover"
            className="rounded-xl border border-[#E5DED2] bg-white px-5 py-2.5 text-sm font-semibold text-[#1B2420] hover:border-[#2D6A4F]"
          >
            Browse kitchens
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
      <div className="flex items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1B2420]">Your Cart</h1>
          <p className="text-sm text-[#5C6660] mt-1">
            From{" "}
            <Link to={`/restaurants/${cart.restaurant_id}`} className="font-semibold text-[#2D6A4F] hover:underline">
              {cart.restaurant_name}
            </Link>{" "}
            · ETA ~{cart.eta_minutes} min ({cart.distance_km} km)
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await clearCart();
            notify("Cart cleared.", "info");
          }}
          className="text-xs font-medium text-[#828B85] hover:text-[#B42318]"
        >
          Clear cart
        </button>
      </div>

      <div className="grid md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-7 card-warm divide-y divide-[#F0EAE0]">
          {cart.items.map((item) => (
            <div key={item.dish_id} className="p-4 flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <VegBadge vegType={item.veg_type} jainFriendly={item.jain_friendly} />
                  <span className="text-[11px] font-mono text-[#828B85]">{item.dish_id}</span>
                </div>
                <p className="text-sm font-semibold text-[#1B2420]">{item.dish_name}</p>
                <p className="text-xs text-[#5C6660]">
                  ₹{item.unit_price} each · {item.prep_minutes}m prep
                </p>
                <AllergenTags allergens={item.allergens} />
              </div>

              <div className="flex flex-col items-end gap-2 shrink-0">
                <span className="text-sm font-semibold text-[#1B2420]">₹{item.line_total}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void updateItem(item.dish_id, item.quantity - 1)}
                    className="h-7 w-7 rounded-lg border border-[#E5DED2] flex items-center justify-center hover:bg-[#F2ECE1]"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center text-xs font-semibold">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => void updateItem(item.dish_id, item.quantity + 1)}
                    className="h-7 w-7 rounded-lg border border-[#E5DED2] flex items-center justify-center hover:bg-[#F2ECE1]"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeItem(item.dish_id)}
                    className="ml-1 text-[#828B85] hover:text-[#B42318]"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="md:col-span-5 card-warm p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#1B2420]">Bill summary</h2>
          <div className="space-y-2 text-sm text-[#5C6660]">
            <div className="flex justify-between">
              <span>Item subtotal</span>
              <span className="text-[#1B2420]">₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery fee</span>
              <span className="text-[#1B2420]">
                {cart.delivery_fee === 0 ? "Free (₹499+)" : `₹${cart.delivery_fee}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Taxes (5% GST estimate)</span>
              <span className="text-[#1B2420]">₹{cart.taxes}</span>
            </div>
            <div className="flex justify-between font-semibold text-base text-[#1B2420] pt-2 border-t border-[#E5DED2]">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </div>
          </div>

          <p className="text-xs text-[#5C6660] inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#2D6A4F]" />
            Delivering to: {cart.delivery_address_text}
          </p>

          {cart.warnings.map((w, i) => (
            <div
              key={i}
              className="rounded-xl bg-[#FCF6E8] border border-[#EED9A8] p-3 text-xs text-[#7B4F0D]"
            >
              {w}
            </div>
          ))}

          <button
            type="button"
            onClick={() => navigate("/confirm")}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2D6A4F] py-3 text-sm font-semibold text-white hover:bg-[#214F3A]"
          >
            Continue to confirmation
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
