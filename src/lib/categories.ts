export interface Subcategory {
  name: string;
  prefix: string;
  icon: string;
  description: string;
}

export interface IndustryGroup {
  id: string;
  label: string;
  icon: string;
  subcategories: Subcategory[];
}

export const INDUSTRY_CATEGORIES: IndustryGroup[] = [
  {
    id: "FASHION_LUXURY",
    label: "Fashion & Luxury",
    icon: "💎",
    subcategories: [
      { name: "Wristwatches", prefix: "WTH", icon: "⌚", description: "Automatic, quartz, chronographs, leather & chain straps" },
      { name: "Perfumes & Fragrances", prefix: "PFM", icon: "✨", description: "Oud, EDP, designer fragrances, body sprays" },
      { name: "Cufflinks", prefix: "CLK", icon: "👔", description: "Luxury gold, silver, enamel & themed cufflinks" },
      { name: "Eyewear & Sunglasses", prefix: "EYE", icon: "🕶️", description: "Designer shades, polarized, acetate & wire frames" },
      { name: "Belts & Leather Goods", prefix: "BLT", icon: "🧳", description: "Reversible leather belts, automatic buckles, suspenders" },
      { name: "Wallets & Cardholders", prefix: "WLT", icon: "💳", description: "Leather bifold wallets, card cases, money clips" },
      { name: "Footwear & Shoes", prefix: "SHS", icon: "👞", description: "Loafers, oxfords, monk straps, leather slides" },
      { name: "Ties & Pocket Squares", prefix: "TIE", icon: "👔", description: "Silk ties, bow ties, lapel pins, pocket squares" },
      { name: "Jewelry & Bracelets", prefix: "JWL", icon: "💍", description: "Beaded bracelets, Cuban links, rings, chains" },
      { name: "Apparel & Suits", prefix: "APR", icon: "🧥", description: "Tuxedos, blazer jackets, Kaftans, trousers" },
      { name: "Men Accessories (General)", prefix: "ACC", icon: "🎩", description: "Grooming sets, pens, key fobs, luxury gift packs" },
    ],
  },
  {
    id: "GROCERY",
    label: "Supermarket & Grocery",
    icon: "🛒",
    subcategories: [
      { name: "Dairy & Milk", prefix: "MLK", icon: "🥛", description: "Fresh milk, powdered milk, yogurt, cheese, butter" },
      { name: "Beverages & Drinks", prefix: "BVG", icon: "🧃", description: "Fruit juices, energy drinks, soda, bottled water" },
      { name: "Grains & Cereals", prefix: "GRN", icon: "🌾", description: "Rice, beans, oat flakes, semovita, flour, pasta" },
      { name: "Snacks & Confectionery", prefix: "SNK", icon: "🍪", description: "Biscuits, chocolates, cookies, nuts, sweets" },
      { name: "Canned & Packaged Foods", prefix: "CND", icon: "🥫", description: "Canned fish, tomato paste, sweet corn, baked beans" },
      { name: "Spices & Cooking Oils", prefix: "SPC", icon: "🧂", description: "Vegetable oil, olive oil, seasoning cubes, pepper" },
      { name: "Frozen Foods & Meats", prefix: "FRZ", icon: "🥩", description: "Chicken, turkey, fish, sausages, frozen vegetables" },
      { name: "Household & Cleaning", prefix: "HSD", icon: "🧼", description: "Detergents, disinfectants, dishwashing, tissues" },
    ],
  },
  {
    id: "ELECTRONICS",
    label: "Electronics & Gadgets",
    icon: "📱",
    subcategories: [
      { name: "Smartphones & Tablets", prefix: "PHN", icon: "📱", description: "iPhones, Samsung, tablets, iPads" },
      { name: "Laptops & Computers", prefix: "CMP", icon: "💻", description: "MacBooks, Windows laptops, desktop setups" },
      { name: "Audio & Headphones", prefix: "AUD", icon: "🎧", description: "AirPods, wireless speakers, earbuds, soundbars" },
      { name: "Smartwatches & Wearables", prefix: "SWT", icon: "⌚", description: "Apple Watch, fitness trackers, smart rings" },
      { name: "Cables, Chargers & Power", prefix: "CBL", icon: "🔌", description: "Power banks, fast chargers, USB-C cables" },
      { name: "Gaming & Consoles", prefix: "GAM", icon: "🎮", description: "PlayStation, Xbox, controllers, games" },
    ],
  },
  {
    id: "BEAUTY",
    label: "Beauty & Cosmetics",
    icon: "💄",
    subcategories: [
      { name: "Skincare & Body Lotions", prefix: "SKN", icon: "🧴", description: "Moisturizers, sunscreens, serums, face wash" },
      { name: "Haircare & Hair Extensions", prefix: "HAR", icon: "💇", description: "Shampoo, conditioners, oils, wigs, weaves" },
      { name: "Makeup & Face Cosmetics", prefix: "MKP", icon: "💄", description: "Foundation, lipsticks, concealers, palettes" },
      { name: "Fragrances & Body Mists", prefix: "FRG", icon: "🌸", description: "Body sprays, roll-on deos, scented oils" },
      { name: "Personal Hygiene & Bath", prefix: "HYG", icon: "🧼", description: "Body wash, soaps, oral care, feminine care" },
    ],
  },
  {
    id: "PHARMACY",
    label: "Pharmacy & Healthcare",
    icon: "💊",
    subcategories: [
      { name: "Prescription & OTC Medicines", prefix: "MED", icon: "💊", description: "Pain relief, antibiotics, cough syrups, cold care" },
      { name: "Supplements & Vitamins", prefix: "VIT", icon: "🍊", description: "Vitamin C, multivitamins, zinc, cod liver oil" },
      { name: "First Aid & Dressings", prefix: "AID", icon: "🩹", description: "Bandages, antiseptics, cotton wool, surgical tape" },
      { name: "Baby & Maternal Care", prefix: "BBY", icon: "👶", description: "Baby formula, diapers, baby oil, gripe water" },
      { name: "Health Devices & Monitors", prefix: "DEV", icon: "🩺", description: "BP monitors, glucometers, thermometers" },
    ],
  },
  {
    id: "GENERAL",
    label: "General Retail & Trading",
    icon: "📦",
    subcategories: [
      { name: "General Merchandise", prefix: "GEN", icon: "📦", description: "Mixed stock, trading goods" },
      { name: "Stationery & Office Supplies", prefix: "STN", icon: "📚", description: "Notebooks, printing paper, pens, files" },
      { name: "Home & Kitchenware", prefix: "HOM", icon: "🍳", description: "Cookware, utensils, blenders, dinner sets" },
    ],
  },
];

// Flat list of all default categories for quick lookups
export const LUXURY_CATEGORIES = INDUSTRY_CATEGORIES[0].subcategories;

export const ALL_DEFAULT_SUBCATEGORIES: Subcategory[] = INDUSTRY_CATEGORIES.flatMap(
  (ind) => ind.subcategories
);

/**
 * Returns custom categories stored in localStorage for a workspace
 */
export function getWorkspaceCustomCategories(workspaceId?: string): Subcategory[] {
  if (typeof window === "undefined" || !workspaceId) return [];
  try {
    const raw = localStorage.getItem(`ria-custom-categories-${workspaceId}`);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/**
 * Saves a custom category for a workspace
 */
export function saveWorkspaceCustomCategory(
  workspaceId: string,
  categoryName: string,
  prefix?: string
): Subcategory {
  const cleanName = categoryName.trim();
  const cleanPrefix = (prefix || getCategoryPrefix(cleanName)).toUpperCase();
  const newCat: Subcategory = {
    name: cleanName,
    prefix: cleanPrefix,
    icon: "🏷️",
    description: "Custom business category",
  };

  if (typeof window !== "undefined" && workspaceId) {
    try {
      const existing = getWorkspaceCustomCategories(workspaceId);
      const filtered = existing.filter((c) => c.name.toLowerCase() !== cleanName.toLowerCase());
      const updated = [newCat, ...filtered];
      localStorage.setItem(`ria-custom-categories-${workspaceId}`, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }

  return newCat;
}

/**
 * Returns smart 3-letter prefix for any category or product title
 */
export function getCategoryPrefix(categoryName: string, productName?: string): string {
  const clean = categoryName.trim().toLowerCase();
  
  // Check all known subcategories first
  const match = ALL_DEFAULT_SUBCATEGORIES.find((c) => c.name.toLowerCase() === clean);
  if (match) return match.prefix;

  const combined = `${categoryName} ${productName || ""}`.toLowerCase();
  
  // Fashion & Luxury heuristics
  if (combined.includes("watch") || combined.includes("wrist") || combined.includes("rolex") || combined.includes("hublot")) return "WTH";
  if (combined.includes("perfume") || combined.includes("fragrance") || combined.includes("oud") || combined.includes("cologne")) return "PFM";
  if (combined.includes("cufflink")) return "CLK";
  if (combined.includes("eye") || combined.includes("sun") || combined.includes("shade") || combined.includes("glass")) return "EYE";
  if (combined.includes("belt")) return "BLT";
  if (combined.includes("wallet") || combined.includes("card")) return "WLT";
  if (combined.includes("shoe") || combined.includes("footwear") || combined.includes("loafer") || combined.includes("slide")) return "SHS";
  if (combined.includes("tie") || combined.includes("bowtie") || combined.includes("lapel")) return "TIE";
  if (combined.includes("jewelry") || combined.includes("ring") || combined.includes("chain") || combined.includes("bracelet")) return "JWL";
  if (combined.includes("suit") || combined.includes("tuxedo") || combined.includes("kaftan") || combined.includes("blazer")) return "APR";

  // Grocery heuristics
  if (combined.includes("milk") || combined.includes("dairy") || combined.includes("yogurt") || combined.includes("cheese")) return "MLK";
  if (combined.includes("drink") || combined.includes("beverage") || combined.includes("juice") || combined.includes("soda") || combined.includes("water")) return "BVG";
  if (combined.includes("rice") || combined.includes("grain") || combined.includes("cereal") || combined.includes("flour") || combined.includes("pasta")) return "GRN";
  if (combined.includes("snack") || combined.includes("biscuit") || combined.includes("cookie") || combined.includes("choco")) return "SNK";
  if (combined.includes("oil") || combined.includes("spice") || combined.includes("seasoning") || combined.includes("pepper")) return "SPC";
  if (combined.includes("frozen") || combined.includes("meat") || combined.includes("chicken") || combined.includes("fish")) return "FRZ";
  if (combined.includes("soap") || combined.includes("detergent") || combined.includes("clean") || combined.includes("tissue")) return "HSD";

  // Electronics heuristics
  if (combined.includes("phone") || combined.includes("iphone") || combined.includes("samsung") || combined.includes("tablet")) return "PHN";
  if (combined.includes("laptop") || combined.includes("computer") || combined.includes("macbook")) return "CMP";
  if (combined.includes("headphone") || combined.includes("earbud") || combined.includes("audio") || combined.includes("speaker")) return "AUD";
  if (combined.includes("cable") || combined.includes("charger") || combined.includes("power bank")) return "CBL";

  // Beauty heuristics
  if (combined.includes("skin") || combined.includes("lotion") || combined.includes("serum") || combined.includes("cream")) return "SKN";
  if (combined.includes("hair") || combined.includes("wig") || combined.includes("weave") || combined.includes("shampoo")) return "HAR";
  if (combined.includes("makeup") || combined.includes("lipstick") || combined.includes("powder")) return "MKP";

  // Pharmacy heuristics
  if (combined.includes("medicine") || combined.includes("drug") || combined.includes("tablet") || combined.includes("syrup")) return "MED";
  if (combined.includes("vitamin") || combined.includes("supplement")) return "VIT";
  if (combined.includes("baby") || combined.includes("diaper")) return "BBY";

  // Default: generate 3 uppercase consonant/alphanumeric letters from name
  const stripped = clean.replace(/[^a-z0-9]/g, "");
  if (stripped.length >= 3) {
    return stripped.slice(0, 3).toUpperCase();
  }
  return "ACC";
}

/**
 * Generates an intelligent sequential SKU (e.g., WTH-001, PFM-003, MLK-002)
 */
export function generateSmartSku(
  categoryName: string,
  existingSkus: string[] = [],
  productName?: string
): string {
  const prefix = getCategoryPrefix(categoryName, productName);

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
