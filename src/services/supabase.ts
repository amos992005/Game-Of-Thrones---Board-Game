import { orderIds, validPlan } from "../engine/planning";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { GameState } from "../types/game";
import { z } from "zod";
import { mapData } from "../data/mapData";
import { housesData } from "../data/housesData";
import { packs } from "../engine/session";
import { ensureDiplomacy } from "../engine/diplomacy";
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
    version: z.literal(2),
    orders: z.record(z.string(), z.enum(orderIds)).default({}),
    player: house,
    bots: z.partialRecord(
      house,
      z.object({
        difficulty: z.enum(["easy", "medium", "hard"]),
        personality: z.enum(["honor", "balanced", "opportunist"]),
      }),
    ),
    decks: z.record(
      z.enum(["I", "II", "III", "wildling"]),
      z.array(z.string()),
    ),
    round: natural.min(1).max(10),
    phase: z.enum([
      "planning",
      "raven",
      "raids",
      "marches",
      "power",
      "westeros",
      "combat",
      "gameOver",
    ]),
    combat: z
      .object({
        area: z.enum(mapData.map((r) => r.id)),
        from: z.enum(mapData.map((r) => r.id)),
        attacker: house,
        defender: house.nullable(),
        attackers: z.array(
          z.object({
            house,
            type: z.enum(["ship", "footman", "knight", "siege-engine"]),
            routed: z.boolean(),
          }),
        ),
        attackerOriginal: z.array(
          z.object({
            house,
            type: z.enum(["ship", "footman", "knight", "siege-engine"]),
            routed: z.boolean(),
          }),
        ),
        supportAreas: z.array(z.string()),
        supportIndex: natural,
        supports: z.record(
          z.string(),
          z.enum(["attacker", "defender", "none"]),
        ),
        cards: z.partialRecord(house, z.string()),
        pendingCard: house.nullable(),
        step: z.enum([
          "support",
          "cards",
          "abilities",
          "blade",
          "casualties",
          "retreat",
          "retreatCasualties",
          "aftermath",
        ]),
        abilityIndex: natural,
        bladeUsed: z.partialRecord(house, z.boolean()),
        winner: house.nullable(),
        neutralWon: z.boolean().optional(),
        casualties: z.partialRecord(house, natural),
        retreatTo: z.enum(mapData.map((r) => r.id)).optional(),
        retreatChooser: house.optional(),
        retreatingHouse: house.optional(),
        retreatLosses: natural.optional(),
        choices: z.record(z.string(), z.string()),
        fromPowerToken: z.boolean().optional(),
      })
      .optional(),
    winner: house.optional(),
    victoryReason: z.enum(["seven-castles", "round-ten"]).optional(),
    valyrianBladeExhausted: z.boolean().optional(),
    turn: z
      .object({
        resolvedRaids: z.array(z.string()),
        resolvedMarches: z.array(z.string()),
        resolvedPower: z.array(z.string()),
        combatUsed: z.array(z.string()),
      })
      .optional(),
    raven: z.object({ holder: house, used: z.boolean() }).optional(),
    orderOwners: z.record(z.string(), house).optional(),
    discards: z
      .object({
        I: z.array(z.string()),
        II: z.array(z.string()),
        III: z.array(z.string()),
        wildling: z.array(z.string()),
      })
      .optional(),
    revealed: z
      .array(z.object({ deck: z.enum(["I", "II", "III"]), card: z.string() }))
      .optional(),
    restrictions: z.array(z.enum(orderIds)).optional(),
    wildlingCard: z.string().optional(),
    wildlingThreat: natural.max(12).multipleOf(2),
    relations: z.partialRecord(house, z.partialRecord(house, z.object({ trust: z.number(), grudge: z.number() }))).optional(),
    oathReputation: z.number().optional(),
    activePacts: z.array(z.object({
      id: z.string(), type: z.enum(["non_aggression", "support_pledge", "joint_target"]), proposer: house, recipient: house,
      round: natural, expiresRound: natural, targetTerritory: z.string().optional(), targetHouse: house.optional(),
      combatArea: z.string().optional(), beneficiary: house.optional(),
    })).optional(),
    incomingRavens: z.array(z.object({
      id: z.string(), type: z.enum(["non_aggression", "support_pledge", "joint_target"]), proposer: house, recipient: house,
      round: natural, expiresRound: natural, targetTerritory: z.string().optional(), targetHouse: house.optional(),
      combatArea: z.string().optional(), beneficiary: house.optional(),
    })).optional(),
    diplomacyLog: z.array(z.object({
      id: z.string(), round: natural, kind: z.enum(["proposal", "accepted", "declined", "honored", "betrayal"]),
      actor: house, counterpart: house, pactType: z.enum(["non_aggression", "support_pledge", "joint_target"]).optional(),
      pactId: z.string().optional(), key: z.string().optional(), message: z.object({ en: z.string(), he: z.string() }),
    })).optional(),
    diplomacyProposalsRound: z.number().optional(),
    pendingPactDecision: z.object({
      pactId: z.string(), actor: house, counterpart: house, kind: z.enum(["raid", "march"]),
      orderArea: z.string(), targetArea: z.string(), from: z.string().optional(), to: z.string().optional(),
      selection: z.partialRecord(z.enum(["ship", "footman", "knight", "siege-engine"]), natural).optional(),
      leavePowerToken: z.boolean().optional(), approved: z.boolean().optional(),
    }).optional(),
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
      (s.phase !== "planning" || validPlan(s)) &&
      Object.entries(packs).every(
        ([k, v]) =>
          JSON.stringify([...v].sort()) ===
          JSON.stringify(
            [
              ...(s.decks[k as keyof typeof packs] ?? []),
              ...(s.discards?.[k as keyof typeof packs] ?? []),
            ].sort(),
          ),
      ) &&
      Object.keys(s.bots).length === 5 &&
      !s.bots[s.player] &&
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
export const decodeSave = (raw: unknown): GameState => ensureDiplomacy(snapshot.parse(raw) as GameState);
export const saveLocal = (s: GameState) =>
  localStorage.setItem("agot:table:v2", JSON.stringify(decodeSave(s)));
export function loadLocal() {
  const raw = localStorage.getItem("agot:table:v2");
  return raw === null ? null : decodeSave(JSON.parse(raw));
}
/** Inject an authenticated browser client. RLS restricts rows to their owner. */
export async function saveCloud(
  db: SupabaseClient,
  owner: string,
  state: GameState,
) {
  const { error } = await db
    .schema("public")
    .from("agot_game_saves")
    .upsert({ owner, state: decodeSave(state) });
  if (error) throw error;
}
export async function loadCloud(db: SupabaseClient, owner: string) {
  const { data, error } = await db
    .schema("public")
    .from("agot_game_saves")
    .select("state")
    .eq("owner", owner)
    .maybeSingle();
  if (error) throw error;
  return data ? decodeSave(data.state) : null;
}

export const exportJSON = (s: GameState) =>
  JSON.stringify(decodeSave(s), null, 2);
export const importJSON = (s: string) => decodeSave(JSON.parse(s));
const url = import.meta.env?.VITE_SUPABASE_URL,
  key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY;
// A misconfigured optional integration must not prevent offline play.
export const cloud = (() => {
  if (!url || !key) return null;
  try {
    return createClient(url, key, {
      auth: { storageKey: "agot:session", detectSessionInUrl: false },
    });
  } catch {
    return null;
  }
})();
