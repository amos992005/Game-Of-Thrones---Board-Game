import { createContext, useContext } from "react";
import { housesData } from "../data/housesData";
import { mapData } from "../data/mapData";
import type { HouseId } from "../types/game";
import { word, type Lang } from "../i18n";
import { publicAsset } from "../utils/publicAsset";
export const Locale = createContext<Lang>("en");
export function useText() {
  const l = useContext(Locale);
  return {
    l,
    t: (en: string, he: string) => (l === "en" ? en : he),
    w: (k: Parameters<typeof word>[1]) => word(l, k),
  };
}
export const order: HouseId[] = [
  "stark",
  "lannister",
  "baratheon",
  "greyjoy",
  "tyrell",
  "martell",
];
export const house = (id: HouseId) => housesData.find((h) => h.id === id)!;
export const territory = (id: string) => mapData.find((r) => r.id === id)!;
export const palette: Record<HouseId, string> = {
  stark: "#b9c8ca",
  lannister: "#c57069",
  baratheon: "#d4b460",
  greyjoy: "#9996ab",
  tyrell: "#91ad7a",
  martell: "#d89466",
};
export function Sigil({ id, size = 26 }: { id: HouseId; size?: number }) {
  return (
    <i
      aria-hidden="true"
      style={{
        display: "inline-block",
        width: size,
        height: size,
        flexShrink: 0,
        background: palette[id],
        mask: `url(${publicAsset(`sigils/${id}.svg`)}) center / contain no-repeat`,
      }}
    />
  );
}
export { owner, victory } from "../engine/selectors";
export const units = ["footman", "knight", "ship", "siege-engine"] as const;
