import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, Clock, Lock, ShieldCheck } from "lucide-react";
import { api } from "../lib/api";
import type { OrderPreview } from "../types";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";

export function ConfirmOrderPage() {
  const { refreshCart } = useCart();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hvConfirmed, setHvConfirmed] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const generatePreview = async () => {
    setLoading(true);
    setError(null);
    try {
      const p = await api.previewOrder();
      setPreview(p);
      setSecondsLeft(p.expires_in_seconds);
      setHvConfirmed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create order preview.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void generatePreview();
  }, []);

  useEffect(() => {
    if (!secondsLeft) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [secondsLeft]);

  const handlePlace = async () => {
    if (!preview) return;
    if (preview.requires_high_value_confirmation && !hvConfirmed) {
      notify("Please confirm this high-value order above ₹2,000 first.", "info");
      return;
    }
    setPlacing(true);
    try {
      const order = await api.placeOrder(preview.confirmation_id, hvConfirmed);
      await refreshCart();
      notify(`Order ${order.order_id} confirmed!`, "success");
      navigate(`/orders/${order.order_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Order placement failed.");
      notify("Could not place order. Review the message below.", "error");
    } finally {
      setPlacing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="card-warm h-72 animate-pulse bg-[#F2ECE1]/60" />
      </div>
    );
  }

  if (error && !preview) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#1B2420]">
          Preview unavailable
        </h1>
        <p className="text-sm text-[#8A1C13]">{error}</p>
        <Link
          to="/cart"
          className="inline-block rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Return to cart
        </Link>
      </div>
    );
  }

  if (!preview) return null;
  const mm = Math.floor(secondsLeft / 60);
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold text-[#1B2420]">Confirm your order</h1>
        <p className="text-sm text-[#5C6660] mt-1">
          A single-use confirmation ID protects your cart against accidental or stale orders.
        </p>
      </div>

      <div className="card-warm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#E9F3EE] border border-[#C8DFD1] px-4 py-3 text-xs text-[#1B4332]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Lock className="w-4 h-4 text-[#2D6A4F]" />
            Confirmation ID: <code className="font-mono">{preview.confirmation_id}</code>
          </span>
          <span className="inline-flex items-center gap-1 font-medium">
            <Clock className="w-3.5 h-3.5" />
            Expires in {mm}:{ss}
          </span>
        </div>

        <div className="space-y-1 text-sm">
          <p className="font-semibold text-[#1B2420]">{preview.cart.restaurant_name}</p>
          <p className="text-xs text-[#5C6660]">
            Delivering to: {preview.cart.delivery_address_text} · ETA ~{preview.cart.eta_minutes} min
          </p>
        </div>

        <div className="border-y border-[#F0EAE0] py-3 space-y-2 text-sm">
          {preview.cart.items.map((item) => (
            <div key={item.dish_id} className="flex justify-between gap-4">
              <span className="text-[#1B2420]">
                {item.quantity}x {item.dish_name}
              </span>
              <span className="font-medium text-[#1B2420]">₹{item.line_total}</span>
            </div>
          ))}
        </div>

        <div className="space-y-1.5 text-sm text-[#5C6660]">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>₹{preview.cart.subtotal}</span>
          </div>
          <div className="flex justify-between">
            <span>Delivery fee</span>
            <span>₹{preview.cart.delivery_fee}</span>
          </div>
          <div className="flex justify-between">
            <span>Taxes (5%)</span>
            <span>₹{preview.cart.taxes}</span>
          </div>
          <div className="flex justify-between font-semibold text-base text-[#1B2420] pt-2 border-t border-[#E5DED2]">
            <span>Final total</span>
            <span>₹{preview.cart.total}</span>
          </div>
        </div>

        <div className="rounded-xl bg-[#FAF7F2] border border-[#E5DED2] px-4 py-3 text-xs text-[#5C6660] flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5" />
          <span>
            Diet, Jain status, declared allergens, restaurant open status, and cart hash are
            independently re-validated when you click Place Order.
          </span>
        </div>

        {preview.requires_high_value_confirmation && (
          <label className="flex items-start gap-2.5 rounded-xl border border-[#EED9A8] bg-[#FCF6E8] p-4 text-xs text-[#7B4F0D] cursor-pointer">
            <input
              type="checkbox"
              checked={hvConfirmed}
              onChange={(e) => setHvConfirmed(e.target.checked)}
              className="accent-[#C26743] mt-0.5"
            />
            <span className="space-y-1">
              <strong className="flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                High-value order check (above ₹{preview.high_value_threshold_inr})
              </strong>
              <span className="block">
                I explicitly confirm placing this order totalling <strong>₹{preview.cart.total}</strong>.
              </span>
            </span>
          </label>
        )}

        {error && (
          <div className="rounded-xl border border-[#F5C2BF] bg-[#FEECEB] p-3 text-xs text-[#8A1C13]">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => void handlePlace()}
            disabled={placing || secondsLeft === 0}
            className="flex-1 rounded-xl bg-[#2D6A4F] py-3 text-sm font-semibold text-white hover:bg-[#214F3A] disabled:opacity-50"
          >
            {placing ? "Placing order..." : `Place Order (₹${preview.cart.total})`}
          </button>
          <button
            type="button"
            onClick={() => void generatePreview()}
            className="rounded-xl border border-[#E5DED2] bg-white px-5 py-3 text-sm font-medium text-[#1B2420] hover:bg-[#F2ECE1]"
          >
            Refresh preview
          </button>
        </div>
      </div>
    </div>
  );
}
