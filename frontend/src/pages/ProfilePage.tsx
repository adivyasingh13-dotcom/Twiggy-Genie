import { useEffect, useState, type FormEvent } from "react";
import { MapPin, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import type { Address } from "../types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai", "Bhopal"];
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const { notify } = useToast();

  const [name, setName] = useState(user?.profile.name ?? "");
  const [city, setCity] = useState(user?.profile.city ?? "Bengaluru");
  const [diet, setDiet] = useState(user?.profile.diet ?? "veg");
  const [allergens, setAllergens] = useState<string[]>(user?.profile.allergens ?? []);
  const [budget, setBudget] = useState<string>(
    user?.profile.default_budget ? String(user.profile.default_budget) : "500"
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.profile.name);
    setCity(user.profile.city);
    setDiet(user.profile.diet);
    setAllergens(user.profile.allergens);
    setBudget(user.profile.default_budget ? String(user.profile.default_budget) : "");
  }, [user]);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateProfile({
        name,
        city,
        diet,
        allergens,
        default_budget: budget ? Number(budget) : 0,
      });
      setUser(updated);
      notify("Profile and safety rules updated.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not save profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold text-[#1B2420]">Profile & Safety</h1>
        <p className="text-sm text-[#5C6660] mt-1">
          Changes here immediately apply to REST orders, Genie Chat, and MCP tool calls.
        </p>
      </div>

      <form onSubmit={handleSave} className="card-warm p-6 space-y-5">
        <div className="rounded-xl bg-[#E9F3EE] border border-[#C8DFD1] px-4 py-3 text-xs text-[#214F3A] flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Signed in as <strong>{user?.email}</strong>. Our backend blocks any cart addition that
            violates your diet or declared allergens.
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#4A554F]">Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#4A554F]">Default city</span>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[#4A554F]">Dietary preference</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: "veg", label: "Vegetarian" },
              { id: "jain", label: "Jain" },
              { id: "eggetarian", label: "Eggetarian" },
              { id: "nonveg", label: "Non-veg" },
            ].map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDiet(d.id as typeof diet)}
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  diet === d.id
                    ? "bg-[#E9F3EE] border-[#2D6A4F] text-[#214F3A]"
                    : "bg-[#FAF7F2] border-[#E5DED2] text-[#4A554F]"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
          {diet === "jain" && (
            <p className="text-[11px] text-[#5C6660] pt-1">
              Jain mode is strictly enforced using explicit dataset metadata (`jain_friendly: true`).
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[#4A554F]">Declared allergens</span>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((a) => {
              const active = allergens.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAllergen(a)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#FEECEB] border-[#F5C2BF] text-[#B42318]"
                      : "bg-white border-[#E5DED2] text-[#5C6660]"
                  }`}
                >
                  {a.replace("_", " ")}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1.5 max-w-xs">
          <span className="text-xs font-medium text-[#4A554F]">Default budget warning (₹)</span>
          <input
            type="number"
            min={0}
            max={20000}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#2D6A4F] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#214F3A] disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save preferences"}
        </button>
      </form>
    </div>
  );
}

export function AddressesPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("Home");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState(user?.profile.city ?? "Bengaluru");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setAddresses(await api.listAddresses());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createAddress({ label, line1, city, is_default: addresses.length === 0 });
      setLine1("");
      notify("Delivery address saved.", "success");
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not save address.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDefault = async (id: number) => {
    await api.updateAddress(id, { is_default: true });
    notify("Default delivery address updated.", "success");
    await load();
  };

  const handleDelete = async (id: number) => {
    await api.deleteAddress(id);
    notify("Address removed.", "info");
    await load();
  };

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#1B2420]">Delivery Addresses</h1>
        <p className="text-sm text-[#5C6660] mt-1">
          Your default address coordinates power deterministic delivery ETA calculations.
        </p>
      </div>

      <form onSubmit={handleAdd} className="card-warm p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#1B2420]">Add a new address</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (Home, Office)"
            required
            className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          />
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="text"
            value={line1}
            onChange={(e) => setLine1(e.target.value)}
            placeholder="Street address & landmark"
            required
            minLength={3}
            className="rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#214F3A]"
        >
          <Plus className="w-4 h-4" />
          {saving ? "Adding..." : "Save address"}
        </button>
      </form>

      {loading ? (
        <div className="h-24 card-warm animate-pulse bg-[#F2ECE1]/60" />
      ) : addresses.length === 0 ? (
        <div className="card-warm p-10 text-center text-sm text-[#5C6660]">
          No saved addresses yet. We'll use your city center until you add one.
        </div>
      ) : (
        <div className="space-y-3">
          {addresses.map((addr) => (
            <div key={addr.id} className="card-warm p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#2D6A4F] shrink-0 mt-0.5" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#1B2420]">{addr.label}</span>
                    {addr.is_default && (
                      <span className="rounded-full bg-[#E9F3EE] px-2 py-0.5 text-[10px] font-semibold text-[#214F3A]">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#5C6660] mt-0.5">
                    {addr.line1}, {addr.city}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!addr.is_default && (
                  <button
                    type="button"
                    onClick={() => handleDefault(addr.id)}
                    className="text-xs font-medium text-[#2D6A4F] hover:underline"
                  >
                    Set default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(addr.id)}
                  className="p-2 rounded-lg text-[#828B85] hover:text-[#B42318] hover:bg-[#FEECEB]"
                  aria-label="Delete address"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
