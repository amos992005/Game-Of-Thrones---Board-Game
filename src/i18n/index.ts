import type { HouseId, HouseCard } from "../types/game";
import { heAreas, heCards } from "./names";
export type Lang = "en" | "he";
export const words = {
  stark: ["Stark", "סטארק"],
  lannister: ["Lannister", "לאניסטר"],
  baratheon: ["Baratheon", "באראתיאון"],
  greyjoy: ["Greyjoy", "גרייג'וי"],
  tyrell: ["Tyrell", "טיירל"],
  martell: ["Martell", "מארטל"],
  footman: ["Footman", "רגלי"],
  knight: ["Knight", "אביר"],
  ship: ["Ship", "ספינה"],
  "siege-engine": ["Siege engine", "מכונת מצור"],
  land: ["Land area", "אזור יבשתי"],
  sea: ["Sea area", "אזור ימי"],
  port: ["Port", "נמל"],
  ironThrone: ["Iron Throne", "כס הברזל"],
  fiefdoms: ["Fiefdoms", "הנחלות"],
  kingsCourt: ["King’s Court", "חצר המלך"],
  march: ["March", "צעדה"],
  defense: ["Defense", "הגנה"],
  support: ["Support", "תמיכה"],
  raid: ["Raid", "פשיטה"],
  powerOrder: ["Consolidate Power", "ביסוס כוח"],
  planning: ["Planning", "תכנון"],
  action: ["Action", "פעולה"],
  westeros: ["Westeros", "וסטרוז"],
  easy: ["Easy", "קלה"],
  medium: ["Medium", "בינונית"],
  hard: ["Hard", "קשה"],
  honor: ["Honor-Bound", "נאמן לכבודו"],
  balanced: ["Balanced Strategist", "אסטרטג מאוזן"],
  opportunist: ["Opportunistic Backstabber", "בוגד אופורטוניסט"],
  random: ["Random", "אקראי"],
} as const;
export const word = (l: Lang, k: keyof typeof words) =>
  words[k][l === "en" ? 0 : 1];
export const areaName = (
  l: Lang,
  r: { id: string; name: string; nameHe?: string },
) => (l === "en" ? r.name : (r.nameHe ?? heAreas[r.id]));
export const cardName = (l: Lang, c: HouseCard) =>
  l === "en" ? c.name : heCards[c.id].name;
export const ability = (l: Lang, c: HouseCard) =>
  l === "en" ? c.textAbility : heCards[c.id].ability;
export const lore: Record<HouseId, [string, string, string, string]> = {
  stark: [
    "Winter is Coming",
    "החורף מגיע",
    "Wardens of the North, seated at Winterfell.",
    "שומרי הצפון, שמושבם בווינטרפל.",
  ],
  lannister: [
    "Hear Me Roar!",
    "שמעו את שאגתי!",
    "The lions of the wealthy Westerlands.",
    "האריות השולטים בארצות המערב העשירות.",
  ],
  baratheon: [
    "Ours Is the Fury",
    "שלנו היא החמה",
    "The crowned stag raises its banners at Dragonstone.",
    "האייל המוכתר מניף את דגליו בדרגונסטון.",
  ],
  greyjoy: [
    "We Do Not Sow",
    "איננו זורעים",
    "The ironborn command the fleets of Pyke.",
    "ילידי הברזל מפקדים על ציי פייק.",
  ],
  tyrell: [
    "Growing Strong",
    "מתחזקים בצמיחתנו",
    "Highgarden rules the fertile lands of the Reach.",
    "רמות גנים חולשת על אדמות המישור הפוריות.",
  ],
  martell: [
    "Unbowed, Unbent, Unbroken",
    "לא נכנעים, לא כורעים, לא נשברים",
    "Princes of Dorne, seated at Sunspear.",
    "נסיכי דורן, שמושבם בסאנספיר.",
  ],
};
