import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Lock,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Wrench,
} from "lucide-react";
import { api } from "../lib/api";
import type { Dish, Order, OrderPreview, ToolCallTrace } from "../types";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: string;
  tool_calls?: ToolCallTrace[];
  warnings?: string[];
  preview?: OrderPreview | null;
  active_order?: Order | null;
  suggestions?: Dish[];
}

const STARTER_CHIPS = [
  "Order something spicy under ₹300 in 30 min, no peanuts",
  "Get me a light Jain lunch",
  "A vegetarian dinner without dairy under ₹350",
  "Order from Spice House 7, whatever they recommend",
  "Order 10 paneer biryanis for the office",
  "Something nice",
];

/** Render simple bold/code/newline markdown safely without dangerouslySetInnerHTML. */
function MessageText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const isBullet = line.trim().startsWith("- ");
        const raw = isBullet ? line.trim().slice(2) : line;
        const parts = raw.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
        const rendered = parts.map((p, idx) => {
          if (p.startsWith("**") && p.endsWith("**")) {
            return <strong key={idx} className="font-semibold text-[#1B2420]">{p.slice(2, -2)}</strong>;
          }
          if (p.startsWith("`") && p.endsWith("`")) {
            return (
              <code
                key={idx}
                className="rounded bg-[#F2ECE1] px-1.5 py-0.5 text-xs font-mono text-[#1B2420]"
              >
                {p.slice(1, -1)}
              </code>
            );
          }
          return <span key={idx}>{p}</span>;
        });
        return isBullet ? (
          <div key={i} className="flex items-start gap-2 pl-1">
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#2D6A4F] shrink-0" />
            <span>{rendered}</span>
          </div>
        ) : (
          <p key={i}>{rendered}</p>
        );
      })}
    </div>
  );
}

function ToolTraceAccordion({ calls }: { calls: ToolCallTrace[] }) {
  const [open, setOpen] = useState(false);
  if (!calls.length) return null;
  return (
    <div className="mt-3 rounded-xl border border-[#E5DED2] bg-[#FAF7F2] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-[#4A554F] hover:bg-[#F2ECE1]/60 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5 text-[#2D6A4F]" />
          {calls.length} MCP tool call{calls.length === 1 ? "" : "s"}
        </span>
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>
      {open && (
        <div className="border-t border-[#E5DED2] divide-y divide-[#EDE6DA]">
          {calls.map((c, idx) => (
            <div key={idx} className="px-3 py-2 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-[#214F3A]">{c.tool}()</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    c.ok ? "bg-[#E9F3EE] text-[#214F3A]" : "bg-[#FEECEB] text-[#B42318]"
                  }`}
                >
                  {c.ok ? `ok · ${c.duration_ms}ms` : "blocked"}
                </span>
              </div>
              <p className="text-[#5C6660]">{c.summary}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GenieChatPage() {
  const { user } = useAuth();
  const { cart, setCart, updateItem, removeItem, clearCart, addItem } = useCart();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [agentMode, setAgentMode] = useState<string>("local_planner");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [latestPreview, setLatestPreview] = useState<OrderPreview | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [hvAck, setHvAck] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const autoSentRef = useRef(false);

  useEffect(() => {
    void api.health().then((h) => setAgentMode(h.agent_mode)).catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;
    if (!user) {
      notify("Please log in to chat and order with Genie.", "info");
      navigate("/login");
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);
    try {
      const resp = await api.genieChat(text, conversationId);
      setConversationId(resp.conversation_id);
      setAgentMode(resp.mode);
      setCart(resp.cart);
      if (resp.preview) {
        setLatestPreview(resp.preview);
        setHvAck(false);
      } else if (resp.active_order) {
        setLatestPreview(null);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: resp.reply,
          mode: resp.mode,
          tool_calls: resp.tool_calls,
          warnings: resp.warnings,
          preview: resp.preview,
          active_order: resp.active_order,
          suggestions: resp.suggestions,
        },
      ]);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not reach Genie.", "error");
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    const q = searchParams.get("q");
    if (q && user && !autoSentRef.current) {
      autoSentRef.current = true;
      setSearchParams({}, { replace: true });
      void sendMessage(q);
    }
  }, [searchParams, user]);

  const handleConfirmPlace = async () => {
    if (!latestPreview) return;
    if (latestPreview.requires_high_value_confirmation && !hvAck) {
      notify("Please check the high-value confirmation box for orders above ₹2,000.", "info");
      return;
    }
    setConfirmBusy(true);
    try {
      const order = await api.placeOrder(latestPreview.confirmation_id, hvAck);
      setLatestPreview(null);
      setCart(null);
      await api.getCart().then(setCart).catch(() => {});
      notify(`Order ${order.order_id} placed!`, "success");
      navigate(`/orders/${order.order_id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Order placement failed.", "error");
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1B2420]">
            Genie Ordering Assistant
          </h1>
          <p className="text-xs sm:text-sm text-[#5C6660] mt-0.5">
            {user ? (
              <>
                Profile active: <strong>{user.profile.city}</strong> ·{" "}
                <strong>{user.profile.diet}</strong>
                {user.profile.allergens.length > 0 && (
                  <> · avoiding <strong>{user.profile.allergens.join(", ")}</strong></>
                )}
              </>
            ) : (
              "Sign in to save preferences and place real orders."
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5DED2] bg-white px-3 py-1 text-[11px] font-medium text-[#4A554F]"
            title="Shows transparently whether an external LLM API key is active"
          >
            <span className={`h-2 w-2 rounded-full ${agentMode.startsWith("llm:") ? "bg-[#2D6A4F]" : "bg-[#C26743]"}`} />
            {agentMode === "local_planner" ? "Local MCP Planner" : agentMode}
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setConversationId(null);
                setMessages([]);
                setLatestPreview(null);
              }}
              className="rounded-full border border-[#E5DED2] bg-white px-3 py-1 text-xs font-medium text-[#5C6660] hover:text-[#1B2420]"
            >
              New chat
            </button>
          )}
        </div>
      </div>

      {/* Main split workspace */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Chat panel */}
        <section className="lg:col-span-8 card-warm flex flex-col min-h-[600px] max-h-[calc(100vh-190px)] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-center py-10 px-4">
                <div className="h-12 w-12 rounded-2xl bg-[#E9F3EE] text-[#2D6A4F] flex items-center justify-center mb-4">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h2 className="font-display text-xl font-semibold text-[#1B2420]">
                  What feels right for this meal?
                </h2>
                <p className="text-sm text-[#5C6660] mt-2 max-w-md">
                  Describe your cravings, spice level, budget, or time limit. I search live menus,
                  check your allergies on the backend, and always wait for your confirmation.
                </p>
                {!user && (
                  <Link
                    to="/login"
                    className="mt-5 rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#214F3A]"
                  >
                    Log in to start ordering
                  </Link>
                )}
                <div className="mt-7 grid sm:grid-cols-2 gap-2.5 max-w-xl w-full text-left">
                  {STARTER_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void sendMessage(chip)}
                      className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-[#3C4641] hover:border-[#2D6A4F] hover:bg-white transition-colors"
                    >
                      “{chip}”
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 ${
                      m.role === "user"
                        ? "bg-[#2D6A4F] text-white"
                        : "bg-white border border-[#E5DED2] text-[#1B2420]"
                    }`}
                  >
                    {m.role === "user" ? (
                      <p className="text-sm leading-relaxed">{m.content}</p>
                    ) : (
                      <>
                        {m.warnings && m.warnings.length > 0 && (
                          <div className="mb-3 space-y-1.5">
                            {m.warnings.map((w, idx) => (
                              <div
                                key={idx}
                                className="flex items-start gap-2 rounded-xl bg-[#FCF6E8] border border-[#EED9A8] px-3 py-2 text-xs text-[#7B4F0D]"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{w}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <MessageText text={m.content} />

                        {m.active_order && (
                          <div className="mt-3 rounded-xl border border-[#BFD9C9] bg-[#E9F3EE] p-3 flex items-center justify-between gap-3">
                            <div className="text-xs text-[#1B4332]">
                              <p className="font-semibold flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-[#2D6A4F]" />
                                Order {m.active_order.order_id} · {m.active_order.status}
                              </p>
                              <p className="mt-0.5">
                                ₹{m.active_order.total} · ETA ~{m.active_order.eta_minutes} min
                              </p>
                            </div>
                            <Link
                              to={`/orders/${m.active_order.order_id}`}
                              className="rounded-lg bg-[#2D6A4F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#214F3A] shrink-0"
                            >
                              Track live
                            </Link>
                          </div>
                        )}

                        {m.suggestions && m.suggestions.length > 0 && (
                          <div className="mt-3 grid sm:grid-cols-2 gap-2">
                            {m.suggestions.slice(0, 4).map((d) => (
                              <div
                                key={d.id}
                                className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] p-2.5 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#1B2420] truncate">
                                    {d.name}
                                  </p>
                                  <p className="text-[11px] text-[#5C6660] truncate">
                                    ₹{d.price} · {d.spice_level}/5 · ~{d.estimated_eta_minutes}m
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await addItem(d.id, 1, true);
                                      const prev = await api.previewOrder();
                                      setLatestPreview(prev);
                                      notify(`Added ${d.name} & refreshed preview.`, "success");
                                    } catch (err) {
                                      notify(err instanceof Error ? err.message : "Could not add dish.", "error");
                                    }
                                  }}
                                  className="rounded-lg bg-white border border-[#CFC6B7] px-2.5 py-1 text-[11px] font-semibold text-[#2D6A4F] hover:bg-[#E9F3EE] shrink-0"
                                >
                                  + Add
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <ToolTraceAccordion calls={m.tool_calls ?? []} />
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-[#E5DED2] bg-white px-4 py-3 text-xs text-[#5C6660]">
                  Checking live menus & safety rules…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-[#E5DED2] bg-[#FAF7F2] p-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Try: "make it spicy", "make it two", or "confirm"...'
              disabled={sending}
              className="flex-1 rounded-xl border border-[#E5DED2] bg-white px-4 py-2.5 text-sm focus:outline-none focus:border-[#2D6A4F]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center justify-center rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-white hover:bg-[#214F3A] disabled:opacity-50 transition-colors"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* Live cart & confirmation panel */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="card-warm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1B2420] inline-flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#2D6A4F]" />
                Live Cart
              </h2>
              {cart && cart.item_count > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    void clearCart().then(() => {
                      setLatestPreview(null);
                      notify("Cart cleared.", "info");
                    });
                  }}
                  className="text-xs text-[#828B85] hover:text-[#B42318]"
                >
                  Clear
                </button>
              )}
            </div>

            {!cart || cart.item_count === 0 ? (
              <p className="text-xs text-[#5C6660] py-6 text-center">
                Your cart is empty. Ask Genie to recommend a safe dish or browse menus.
              </p>
            ) : (
              <>
                <div className="text-xs text-[#5C6660]">
                  <p className="font-semibold text-[#1B2420]">{cart.restaurant_name}</p>
                  {cart.eta_minutes && (
                    <p className="inline-flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5 text-[#2D6A4F]" />
                      Estimated arrival: ~{cart.eta_minutes} min ({cart.distance_km} km)
                    </p>
                  )}
                </div>

                <div className="divide-y divide-[#F0EAE0]">
                  {cart.items.map((item) => (
                    <div key={item.dish_id} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#1B2420] truncate">
                          {item.dish_name}
                        </p>
                        <p className="text-[11px] text-[#5C6660]">₹{item.unit_price} each</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setLatestPreview(null);
                            void updateItem(item.dish_id, item.quantity - 1);
                          }}
                          className="h-6 w-6 rounded-md border border-[#E5DED2] flex items-center justify-center hover:bg-[#F2ECE1]"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-semibold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setLatestPreview(null);
                            void updateItem(item.dish_id, item.quantity + 1);
                          }}
                          className="h-6 w-6 rounded-md border border-[#E5DED2] flex items-center justify-center hover:bg-[#F2ECE1]"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLatestPreview(null);
                            void removeItem(item.dish_id);
                          }}
                          className="ml-1 text-[#828B85] hover:text-[#B42318]"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="border-t border-[#E5DED2] pt-3 space-y-1.5 text-xs text-[#5C6660]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>₹{cart.subtotal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery fee</span>
                    <span>{cart.delivery_fee === 0 ? "Free" : `₹${cart.delivery_fee}`}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Taxes (5%)</span>
                    <span>₹{cart.taxes}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-[#1B2420] pt-1 border-t border-[#F0EAE0]">
                    <span>Total</span>
                    <span>₹{cart.total}</span>
                  </div>
                </div>

                {cart.warnings.map((w, i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-[#FCF6E8] border border-[#EED9A8] p-2.5 text-[11px] text-[#7B4F0D]"
                  >
                    {w}
                  </div>
                ))}

                {latestPreview ? (
                  <div className="rounded-xl border border-[#BFD9C9] bg-[#E9F3EE] p-3 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1B4332]">
                      <Lock className="w-3.5 h-3.5" />
                      Preview ready to confirm
                    </div>
                    <p className="text-[11px] font-mono text-[#214F3A] break-all">
                      {latestPreview.confirmation_id}
                    </p>
                    {latestPreview.requires_high_value_confirmation && (
                      <label className="flex items-start gap-2 text-[11px] text-[#7B4F0D] bg-[#FCF6E8] rounded-lg p-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hvAck}
                          onChange={(e) => setHvAck(e.target.checked)}
                          className="accent-[#C26743] mt-0.5"
                        />
                        <span>
                          I explicitly confirm placing this high-value order above ₹
                          {latestPreview.high_value_threshold_inr} (Total: ₹{latestPreview.cart.total}).
                        </span>
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={confirmBusy}
                      onClick={() => void handleConfirmPlace()}
                      className="w-full rounded-xl bg-[#2D6A4F] py-2.5 text-xs font-semibold text-white hover:bg-[#214F3A] disabled:opacity-60"
                    >
                      {confirmBusy ? "Placing order..." : `Confirm & Place Order (₹${latestPreview.cart.total})`}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const prev = await api.previewOrder();
                        setLatestPreview(prev);
                        setHvAck(false);
                        notify("Secure preview created. Review and confirm.", "success");
                      } catch (err) {
                        notify(err instanceof Error ? err.message : "Could not preview order.", "error");
                      }
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1B2420] py-2.5 text-xs font-semibold text-white hover:bg-[#25312C]"
                  >
                    Generate Order Preview
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
