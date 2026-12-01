import type { GameState } from "../types/game";
// Each house has ten regular tokens and five starred tokens. Two regular
// copies of Raid, Defense, Support and Consolidate Power are identical.
export const orderSet = {
  marchMinus: { kind: "march", modifier: "−1", copies: 1, star: false },
  march: { kind: "march", modifier: "+0", copies: 1, star: false },
  marchStar: { kind: "march", modifier: "+1", copies: 1, star: true },
  defense: { kind: "defense", modifier: "+1", copies: 2, star: false },
  defenseStar: { kind: "defense", modifier: "+2", copies: 1, star: true },
  raid: { kind: "raid", modifier: "", copies: 2, star: false },
  raidStar: { kind: "raid", modifier: "", copies: 1, star: true },
  support: { kind: "support", modifier: "", copies: 2, star: false },
  supportStar: { kind: "support", modifier: "+1", copies: 1, star: true },
  consolidate: { kind: "powerOrder", modifier: "", copies: 2, star: false },
  consolidateStar: { kind: "powerOrder", modifier: "", copies: 1, star: true },
} as const;
export type OrderId = keyof typeof orderSet;
export const orderIds = Object.keys(orderSet) as OrderId[];
export const starLimits = [3, 3, 2, 1, 0, 0] as const;
type Plan = Pick<
  GameState,
  "phase" | "orders" | "player" | "areas" | "tracks" | "restrictions"
>;
export function occupied(g: Plan) {
  return Object.keys(g.areas).filter((id) =>
    g.areas[id].units.some((u) => u.house === g.player),
  );
}
export function missingOrders(g: Plan) {
  return occupied(g).filter((id) => !g.orders[id]);
}
export function legalOrders(g: Plan, area: string) {
  if (g.phase !== "planning" || !occupied(g).includes(area)) return [];
  const used = Object.entries(g.orders)
    .filter(
      ([id]) =>
        id !== area && g.areas[id]?.units.some((u) => u.house === g.player),
    )
    .map(([, o]) => o);
  const cap = starLimits[g.tracks.kingsCourt.indexOf(g.player)];
  return orderIds.filter(
    (id) =>
      used.filter((o) => o === id).length < orderSet[id].copies &&
      !g.restrictions?.includes(id) &&
      (!orderSet[id].star || used.filter((o) => orderSet[o].star).length < cap),
  );
}
export function placeOrder(g: GameState, area: string, id: OrderId): GameState {
  if (!legalOrders(g, area).includes(id))
    throw new Error("Illegal planning order");
  return { ...g, orders: { ...g.orders, [area]: id } };
}
export function validPlan(g: Plan) {
  return Object.entries(g.orders).every(([area, id]) =>
    legalOrders(g, area).includes(id),
  );
}
/** Later resolvers provide their exact legal targets. Never infer a legal move from adjacency alone. */
export type MapDecision = {
  kind: "plan" | "raid" | "march" | "muster";
  areas: readonly string[];
};
export function planningDecision(g: Plan): MapDecision {
  return { kind: "plan", areas: missingOrders(g) };
}
