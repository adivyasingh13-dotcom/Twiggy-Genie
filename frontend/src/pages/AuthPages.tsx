import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(email, password);
      notify("Signed in successfully.", "success");
      navigate("/genie");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="card-warm p-7 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1B2420]">Welcome back</h1>
          <p className="text-sm text-[#5C6660] mt-1">
            Sign in to sync your dietary profile, cart, and Genie conversations.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#F5C2BF] bg-[#FEECEB] px-4 py-3 text-xs text-[#8A1C13]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#4A554F]">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2D6A4F]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#4A554F]">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2D6A4F]"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#2D6A4F] py-2.5 text-sm font-semibold text-white hover:bg-[#214F3A] disabled:opacity-60 transition-colors"
          >
            {submitting ? "Signing in..." : "Log in"}
          </button>
        </form>

        <div className="rounded-xl border border-[#E5DED2] bg-[#F5F0E6] p-3.5 text-xs text-[#4A554F] space-y-2">
          <p className="font-medium text-[#1B2420]">Local demo account</p>
          <p>
            <code className="bg-white px-1.5 py-0.5 rounded">demo@twiggygenie.com</code> /{" "}
            <code className="bg-white px-1.5 py-0.5 rounded">demo1234</code>
          </p>
          <button
            type="button"
            onClick={() => {
              setEmail("demo@twiggygenie.com");
              setPassword("demo1234");
            }}
            className="text-[#2D6A4F] font-semibold hover:underline"
          >
            Fill demo credentials
          </button>
        </div>

        <p className="text-center text-xs text-[#5C6660]">
          New here?{" "}
          <Link to="/register" className="text-[#2D6A4F] font-semibold hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState(500);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await register({
        name,
        email,
        password,
        city,
        diet,
        allergens,
        default_budget: budget,
      });
      notify("Account created! Your safety preferences are active.", "success");
      navigate("/genie");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="card-warm p-7 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1B2420]">Create your profile</h1>
          <p className="text-sm text-[#5C6660] mt-1">
            We use your diet and allergen settings to block unsafe dishes automatically.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#F5C2BF] bg-[#FEECEB] px-4 py-3 text-xs text-[#8A1C13]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#4A554F]">Full name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#4A554F]">City</span>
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

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#4A554F]">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
            />
          </label>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#4A554F]">Password (6+ chars)</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#4A554F]">Default budget (₹)</span>
              <input
                type="number"
                min={100}
                max={10000}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full rounded-xl border border-[#E5DED2] bg-[#FAF7F2] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2D6A4F]"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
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
                  onClick={() => setDiet(d.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    diet === d.id
                      ? "bg-[#E9F3EE] border-[#2D6A4F] text-[#214F3A]"
                      : "bg-[#FAF7F2] border-[#E5DED2] text-[#4A554F] hover:border-[#CFC6B7]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#4A554F]">Declared allergens (optional)</span>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((a) => {
                const active = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-[#FEECEB] border-[#F5C2BF] text-[#B42318]"
                        : "bg-white border-[#E5DED2] text-[#5C6660] hover:border-[#CFC6B7]"
                    }`}
                  >
                    {a.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#2D6A4F] py-2.5 text-sm font-semibold text-white hover:bg-[#214F3A] disabled:opacity-60 transition-colors"
          >
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="text-center text-xs text-[#5C6660]">
          Already have an account?{" "}
          <Link to="/login" className="text-[#2D6A4F] font-semibold hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
