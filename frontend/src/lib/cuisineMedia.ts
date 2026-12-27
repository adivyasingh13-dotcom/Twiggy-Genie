/** Curated food photography mapped by cuisine category (graceful color fallback if offline). */
export const CUISINE_IMAGES: Record<string, { url: string; bg: string }> = {
  "South Indian": {
    url: "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=900&q=80",
    bg: "from-[#EDE4D3] to-[#D9CCB5]",
  },
  "North Indian": {
    url: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80",
    bg: "from-[#EFE1D4] to-[#E1C4AE]",
  },
  Biryani: {
    url: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80",
    bg: "from-[#F0E3CE] to-[#DEC39C]",
  },
  Chinese: {
    url: "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=900&q=80",
    bg: "from-[#E6E4DC] to-[#CFD2C7]",
  },
  "Street Food": {
    url: "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=80",
    bg: "from-[#F2E3D5] to-[#E2C2A8]",
  },
  Healthy: {
    url: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80",
    bg: "from-[#E3EEE7] to-[#C8DDD0]",
  },
  Desserts: {
    url: "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=900&q=80",
    bg: "from-[#F4E6E1] to-[#E5CBC2]",
  },
  Seafood: {
    url: "https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=900&q=80",
    bg: "from-[#E2EBF0] to-[#C3D4DF]",
  },
};

export function getCuisineMedia(cuisine: string) {
  return (
    CUISINE_IMAGES[cuisine] ?? {
      url: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80",
      bg: "from-[#EDE6DA] to-[#D9CFC0]",
    }
  );
}
