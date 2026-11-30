import type { SupabaseClient } from "@supabase/supabase-js";
import type { GameState } from "../types/game";
import { z } from "zod";
import { mapData } from "../data/mapData";
import { housesData } from "../data/housesData";
const house = z.enum([
  "stark",
  "lannister",
  "greyjoy",
  "baratheon",
  "tyrell",
  "martell",
]);
const track = z
  .array(house)
  .length(6)
  .refine((ids) => new Set(ids).size === 6);
const natural = z.number().int().nonnegative();
const snapshot = z
  .object({
    version: z.literal(1),
    round: natural.min(1).max(10),
    phase: z.literal("planning"),
    wildlingThreat: natural.max(12).multipleOf(2),
    tracks: z.object({ ironThrone: track, fiefdoms: track, kingsCourt: track }),
    areas: z.record(
      z.enum(mapData.map((r) => r.id)),
      z.object({
        units: z.array(
          z.object({
            house,
            type: z.enum(["ship", "footman", "knight", "siege-engine"]),
            routed: z.boolean(),
          }),
        ),
        controlToken: house.nullable(),
        garrison: natural,
        neutralForce: natural,
      }),
    ),
    houses: z.record(
      house,
      z.object({
        power: natural.max(20),
        supply: natural.max(6),
        hand: z.array(z.string()),
        discard: z.array(z.string()),
      }),
    ),
  })
  .refine(
    (s) =>
      housesData.every((h) => {
        const { hand, discard } = s.houses[h.id];
        const ids = new Set([...hand, ...discard]);
        return (
          hand.length + discard.length === 7 &&
          h.cards.every((c) => ids.has(c.id))
        );
      }),
    "Invalid house deck",
  );
export const decodeSave = (raw: unknown): GameState => snapshot.parse(raw);
export const saveLocal = (s: GameState) =>
  localStorage.setItem("agot:setup:v1", JSON.stringify(s));
export function loadLocal() {
  const raw = localStorage.getItem("agot:setup:v1");
  return raw === null ? null : decodeSave(JSON.parse(raw));
}
/** Inject an authenticated browser client. RLS restricts rows to their owner. */
export async function saveCloud(
  db: SupabaseClient,
  owner: string,
  state: GameState,
) {
  const { error } = await db.from("game_saves").upsert({ owner, state });
  if (error) throw error;
}
export async function loadCloud(db: SupabaseClient, owner: string) {
  const { data, error } = await db
    .from("game_saves")
    .select("state")
    .eq("owner", owner)
    .maybeSingle();
  if (error) throw error;
  return data ? decodeSave(data.state) : null;
}
