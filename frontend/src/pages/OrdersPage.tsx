import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Clock, PackageCheck, Truck, Utensils, XCircle } from "lucide-react";
import { api } from "../lib/api";
import type { Order } from "../types";
import { useToast } from "../context/ToastContext";

const STEPS = [
  { id: "PLACED", label: "Placed", icon: PackageCheck },
  { id: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
  { id: "PREPARING", label: "Preparing", icon: Utensils },
  { id: "OUT_FOR_DELIVERY", label: "On the way", icon: Truck },
  { id: "DELIVERED", label: "Delivered", icon: CheckCircle2 },
];

function StatusBadge({ status }: { status: Order["status"] }) {
  const styles: Record<string, string> = {
    PLACED: "bg-[#E9F3EE] text-[#214F3A]",
    ACCEPTED: "bg-[#E9F3EE] text-[#214F3A]",
    PREPARING: "bg-[#FCF6E8] text-[#9A6414]",
    OUT_FOR_DELIVERY: "bg-[#FBF0EB] text-[#A24B29]",
    DELIVERED: "bg-[#E9F3EE] text-[#1B4332]",
    CANCELLED: "bg-[#FEECEB] text-[#B42318]",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles[status] ?? "bg-[#F2ECE1]"}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

export function OrderHistoryPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .listOrders()
      .then(setOrders)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold text-[#1B2420]">Order History</h1>
        <p className="text-sm text-[#5C6660] mt-1">
          Click any order to watch live status updates or cancel before preparation begins.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-24 card-warm animate-pulse bg-[#F2ECE1]/60" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="card-warm p-12 text-center space-y-3">
          <p className="font-display text-xl font-semibold text-[#1B2420]">No orders yet</p>
          <p className="text-sm text-[#5C6660]">Your confirmed orders will appear here.</p>
          <Link
            to="/genie"
            className="inline-block rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Place your first order
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <Link
              key={order.order_id}
              to={`/orders/${order.order_id}`}
              className="card-warm card-warm-hover p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 block"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#5C6660]">
                    {order.order_id}
                  </span>
                  <StatusBadge status={order.status} />
                </div>
                <p className="text-base font-semibold text-[#1B2420]">{order.restaurant_name}</p>
                <p className="text-xs text-[#5C6660]">
                  {order.items.map((i) => `${i.quantity}x ${i.dish_name}`).join(", ")}
                </p>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <p className="text-base font-semibold text-[#1B2420]">₹{order.total}</p>
                <p className="text-xs text-[#5C6660] inline-flex items-center gap-1 mt-0.5">
                  <Clock className="w-3.5 h-3.5" />
                  ~{order.eta_minutes} min ETA
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function OrderTrackingPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { notify } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = async () => {
    if (!orderId) return;
    try {
      const data = await api.trackOrder(orderId);
      setOrder(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Order not found.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [orderId]);

  const handleCancel = async () => {
    if (!order) return;
    const ok = window.confirm(`Cancel order ${order.order_id}?`);
    if (!ok) return;
    setCancelling(true);
    try {
      const updated = await api.cancelOrder(order.order_id, "Cancelled from tracking page");
      setOrder(updated);
      notify(`Order ${order.order_id} cancelled.`, "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not cancel order.", "error");
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="card-warm h-64 animate-pulse bg-[#F2ECE1]/60" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">Order unavailable</h1>
        <p className="text-sm text-[#5C6660] mt-2">{error}</p>
        <Link to="/orders" className="inline-block mt-6 text-sm font-medium text-[#2D6A4F] hover:underline">
          Back to order history
        </Link>
      </div>
    );
  }

  const currentIdx = STEPS.findIndex((s) => s.id === order.status);
  const cancelled = order.status === "CANCELLED";

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-6">
      <Link
        to="/orders"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C6660] hover:text-[#1B2420]"
      >
        <ArrowLeft className="w-4 h-4" />
        All orders
      </Link>

      <div className="card-warm p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <span className="font-mono text-xs font-semibold text-[#5C6660]">
                {order.order_id}
              </span>
              <StatusBadge status={order.status} />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1B2420]">
              {order.restaurant_name}
            </h1>
            <p className="text-sm text-[#5C6660] mt-1">{order.status_description}</p>
          </div>
          {!cancelled && order.status !== "DELIVERED" && (
            <div className="rounded-xl bg-[#E9F3EE] px-4 py-2.5 text-right">
              <p className="text-[11px] text-[#214F3A] font-medium">Estimated arrival</p>
              <p className="font-display text-2xl font-semibold text-[#1B4332]">
                ~{order.eta_minutes} min
              </p>
            </div>
          )}
        </div>

        {/* Lifecycle stepper */}
        {cancelled ? (
          <div className="rounded-xl border border-[#F5C2BF] bg-[#FEECEB] p-4 flex items-center gap-3 text-sm text-[#8A1C13]">
            <XCircle className="w-5 h-5 shrink-0" />
            <span>
              Order cancelled{order.cancellation_reason ? `: ${order.cancellation_reason}` : "."}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-2 pt-2">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const done = idx <= currentIdx;
              return (
                <div key={step.id} className="flex flex-col items-center text-center gap-2">
                  <div
                    className={`h-10 w-10 rounded-full flex items-center justify-center border transition-colors ${
                      done
                        ? "bg-[#2D6A4F] border-[#2D6A4F] text-white"
                        : "bg-[#FAF7F2] border-[#E5DED2] text-[#828B85]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className={`text-[11px] font-medium leading-tight ${done ? "text-[#1B2420]" : "text-[#828B85]"}`}>
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="border-t border-[#F0EAE0] pt-4 space-y-2 text-sm">
          <h2 className="font-semibold text-[#1B2420] text-xs uppercase tracking-wider">Items</h2>
          {order.items.map((item) => (
            <div key={item.dish_id} className="flex justify-between">
              <span className="text-[#4A554F]">
                {item.quantity}x {item.dish_name}
              </span>
              <span className="font-medium text-[#1B2420]">₹{item.line_total}</span>
            </div>
          ))}
          <div className="flex justify-between pt-2 border-t border-[#F0EAE0] font-semibold text-[#1B2420]">
            <span>Total paid</span>
            <span>₹{order.total}</span>
          </div>
          <p className="text-xs text-[#5C6660] pt-1">
            Delivery address: {order.delivery_address_text}
          </p>
        </div>

        {/* Status history timeline */}
        <div className="border-t border-[#F0EAE0] pt-4 space-y-2.5">
          <h2 className="font-semibold text-[#1B2420] text-xs uppercase tracking-wider">
            Status Timeline (auto-refreshes every 8s)
          </h2>
          <div className="space-y-2">
            {order.status_history.map((ev, i) => (
              <div key={i} className="flex items-start justify-between gap-4 text-xs">
                <div>
                  <span className="font-semibold text-[#1B2420]">{ev.status}</span>
                  <span className="text-[#5C6660]"> — {ev.note}</span>
                </div>
                <span className="text-[#828B85] shrink-0">
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        {order.can_cancel && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => void handleCancel()}
              disabled={cancelling}
              className="rounded-xl border border-[#F5C2BF] bg-[#FEECEB] px-4 py-2 text-xs font-semibold text-[#B42318] hover:bg-[#FDDAD7] disabled:opacity-50"
            >
              {cancelling ? "Cancelling..." : "Cancel order"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
