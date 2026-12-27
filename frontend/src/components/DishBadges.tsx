import { Flame, ShieldAlert, ShieldCheck } from "lucide-react";

export function VegBadge({ vegType, jainFriendly }: { vegType: "veg" | "egg" | "nonveg"; jainFriendly?: boolean }) {
  const color =
    vegType === "veg"
      ? "border-[#2D6A4F] text-[#2D6A4F]"
      : vegType === "egg"
      ? "border-[#B7791F] text-[#B7791F]"
      : "border-[#B42318] text-[#B42318]";
  const dot =
    vegType === "veg"
      ? "bg-[#2D6A4F]"
      : vegType === "egg"
      ? "bg-[#B7791F]"
      : "bg-[#B42318]";
  const label = vegType === "veg" ? "Vegetarian" : vegType === "egg" ? "Contains egg" : "Non-veg";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex h-4 w-4 items-center justify-center rounded-[4px] border ${color}`}
        title={label}
        aria-label={label}
      >
        <span className={`h-2 w-2 rounded-full ${dot}`} />
      </span>
      {jainFriendly && (
        <span className="rounded-full bg-[#E9F3EE] px-2 py-0.5 text-[11px] font-medium text-[#214F3A]">
          Jain
        </span>
      )}
    </span>
  );
}

export function SpiceIndicator({ level }: { level: number }) {
  if (level <= 0) {
    return <span className="text-xs text-[#828B85]">No heat</span>;
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-xs text-[#5C6660]" title={`Spice level ${level} out of 5`}>
      <Flame className={`w-3.5 h-3.5 ${level >= 4 ? "text-[#B42318]" : level >= 2 ? "text-[#C26743]" : "text-[#B7791F]"}`} />
      <span>{level}/5</span>
    </span>
  );
}

export function AllergenTags({
  allergens,
  conflicts = [],
}: {
  allergens: string[];
  conflicts?: string[];
}) {
  if (!allergens.length) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-[#5C6660]" title="No allergens listed in dataset; verify with restaurant if severely allergic.">
        <ShieldCheck className="w-3.5 h-3.5 text-[#2D6A4F]" />
        No listed allergens
      </span>
    );
  }
  const conflictSet = new Set(conflicts);
  return (
    <div className="flex flex-wrap gap-1">
      {allergens.map((alg) => {
        const isConflict = conflictSet.has(alg);
        return (
          <span
            key={alg}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              isConflict
                ? "bg-[#FEECEB] text-[#B42318] border border-[#F5C2BF]"
                : "bg-[#F2ECE1] text-[#5C6660]"
            }`}
          >
            {isConflict && <ShieldAlert className="w-3 h-3" />}
            {alg.replace("_", " ")}
          </span>
        );
      })}
    </div>
  );
}
