import { housesData } from "../data/housesData";
import { westerosDecks, wildlings } from "../data/westerosData";
import type { Bot, HouseId } from "../types/game";
export const defaultBot = (): Bot => ({
  difficulty: "medium",
  personality: "balanced",
});
export const packs = {
  ...Object.fromEntries(
    Object.entries(westerosDecks).map(([k, cs]) => [
      k,
      cs.flatMap((c) => Array<string>(c.count).fill(c.id)),
    ]),
  ),
  wildling: wildlings.map((c) => c.id),
} as Record<"I" | "II" | "III" | "wildling", string[]>;
export function session(
  player: HouseId,
  settings: Partial<Record<HouseId, Bot>>,
  seed: number,
) {
  let x = seed >>> 0;
  const random = () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
  const bots: Partial<Record<HouseId, Bot>> = {};
  for (const h of housesData)
    if (h.id !== player) {
      const b = { ...(settings[h.id] ?? defaultBot()) };
      if (b.personality === "random")
        b.personality = (["honor", "balanced", "opportunist"] as const)[
          Math.floor(random() * 3)
        ];
      bots[h.id] = b;
    }
  const decks = Object.fromEntries(
    Object.entries(packs).map(([k, ids]) => {
      const pile = [...ids];
      for (let i = pile.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pile[i], pile[j]] = [pile[j], pile[i]];
      }
      return [k, pile];
    }),
  ) as typeof packs;
  return { player, bots, decks };
}
