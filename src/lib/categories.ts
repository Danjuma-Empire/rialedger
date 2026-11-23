export interface LuxuryCategory {
  name: string;
  prefix: string;
  icon: string;
  description: string;
}

export const LUXURY_CATEGORIES: LuxuryCategory[] = [
  { name: "Wristwatches", prefix: "WTH", icon: "⌚", description: "Automatic, quartz, chronographs, leather & chain straps" },
  { name: "Perfumes & Fragrances", prefix: "PFM", icon: "✨", description: "Oud, EDP, designer fragrances, body sprays" },
  { name: "Cufflinks", prefix: "CLK", icon: "👔", description: "Luxury gold, silver, enamel & themed cufflinks" },
  { name: "Eyewear & Sunglasses", prefix: "EYE", icon: "🕶️", description: "Designer shades, polarized, acetate & wire frames" },
  { name: "Belts & Leather Goods", prefix: "BLT", icon: "🧳", description: "Reversible leather belts, automatic buckles, suspenders" },
  { name: "Wallets & Cardholders", prefix: "WLT", icon: "💳", description: "Leather bifold wallets, card cases, money clips" },
  { name: "Footwear & Shoes", prefix: "SHS", icon: "👞", description: "Loafers, oxfords, monk straps, leather slides" },
  { name: "Ties & Pocket Squares", prefix: "TIE", icon: "👔", description: "Silk ties, bow ties, lapel pins, pocket squares" },
  { name: "Jewelry & Bracelets", prefix: "JWL", icon: "💍", description: "Beaded bracelets, Cuban links, rings, chains" },
  { name: "Men Accessories (General)", prefix: "ACC", icon: "🎩", description: "Grooming sets, pens, key fobs, luxury gift packs" },
];

/**
 * Returns the 3-letter product prefix based on category or product keywords.
 */
export function getCategoryPrefix(categoryName: string, productName?: string): string {
  const match = LUXURY_CATEGORIES.find(
    (c) => c.name.toLowerCase() === categoryName.trim().toLowerCase()
  );
  if (match) return match.prefix;

  const combined = `${categoryName} ${productName || ""}`.toLowerCase();
  if (combined.includes("watch") || combined.includes("wrist") || combined.includes("chronograph") || combined.includes("rolex") || combined.includes("hublot")) return "WTH";
  if (combined.includes("perfume") || combined.includes("fragrance") || combined.includes("oud") || combined.includes("cologne") || combined.includes("spray")) return "PFM";
  if (combined.includes("cufflink")) return "CLK";
  if (combined.includes("eye") || combined.includes("sun") || combined.includes("shade") || combined.includes("glass")) return "EYE";
  if (combined.includes("belt")) return "BLT";
  if (combined.includes("wallet") || combined.includes("card")) return "WLT";
  if (combined.includes("shoe") || combined.includes("footwear") || combined.includes("loafer") || combined.includes("slide") || combined.includes("boot")) return "SHS";
  if (combined.includes("tie") || combined.includes("bowtie") || combined.includes("lapel") || combined.includes("pocket square")) return "TIE";
  if (combined.includes("jewelry") || combined.includes("ring") || combined.includes("chain") || combined.includes("bracelet")) return "JWL";

  return "ACC";
}

/**
 * Generates a clean, intelligent sequential SKU (e.g., WTH-001, PFM-003, CLK-012)
 */
export function generateSmartSku(
  categoryName: string,
  existingSkus: string[] = [],
  productName?: string
): string {
  const prefix = getCategoryPrefix(categoryName, productName);

  // Find all existing numbers with this prefix
  const numbers: number[] = [];
  for (const s of existingSkus) {
    if (s && s.toUpperCase().startsWith(`${prefix}-`)) {
      const numPart = s.split("-")[1];
      const parsed = parseInt(numPart, 10);
      if (!isNaN(parsed)) numbers.push(parsed);
    }
  }

  const nextNumber = numbers.length > 0 ? Math.max(...numbers) + 1 : 1;
  return `${prefix}-${nextNumber.toString().padStart(3, "0")}`;
}
