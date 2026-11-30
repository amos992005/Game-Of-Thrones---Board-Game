import type { OrderId } from "../engine/planning";
export type HouseId =
  "baratheon" | "lannister" | "stark" | "martell" | "greyjoy" | "tyrell";
export type Track = "ironThrone" | "fiefdoms" | "kingsCourt";
export type Unit = "footman" | "knight" | "ship" | "siege-engine";
type Icons = 0 | 1 | 2;
export type Territory = { id: string; name: string; adjacentTo: string[] } & (
  | {
      type: "land";
      castleType: "none" | "castle" | "stronghold";
      supplyBarrels: Icons;
      powerCrowns: Icons;
      houseHome?: HouseId;
      garrisonStrength: number;
    }
  | { type: "sea" }
  | { type: "port"; parentLand: string; connectedSea: string }
);
export interface HouseCard {
  id: string;
  name: string;
  combatStrength: 0 | 1 | 2 | 3 | 4;
  swords: number;
  fortifications: number;
  textAbility: string;
  abilityId: string | null;
}
export interface House {
  id: HouseId;
  name: string;
  color: string;
  sigil: string;
  supply: number;
  power: number;
  tracks: Record<Track, number>;
  units: { area: string; type: Unit; count: number }[];
  cards: HouseCard[];
}
export interface Bot {
  difficulty: "easy" | "medium" | "hard";
  personality: "honor" | "balanced" | "opportunist" | "random";
}
export interface GameState {
  orders: Record<string, OrderId>;
  player: HouseId;
  bots: Partial<Record<HouseId, Bot>>;
  decks: Record<"I" | "II" | "III" | "wildling", string[]>;
  version: 2;
  round: number;
  phase:
    | "planning"
    | "raven"
    | "raids"
    | "marches"
    | "power"
    | "westeros"
    | "gameOver";
  turn?: {
    resolvedRaids: string[];
    resolvedMarches: string[];
    resolvedPower: string[];
    combatUsed: string[];
  };
  raven?: { holder: HouseId; used: boolean };
  orderOwners?: Record<string, HouseId>;
  discards?: Record<"I" | "II" | "III" | "wildling", string[]>;
  revealed?: { deck: "I" | "II" | "III"; card: string }[];
  restrictions?: OrderId[];
  wildlingCard?: string;
  wildlingThreat: number;
  tracks: Record<Track, HouseId[]>;
  areas: Record<
    string,
    {
      units: { house: HouseId; type: Unit; routed: boolean }[];
      controlToken: HouseId | null;
      garrison: number;
      neutralForce: number;
    }
  >;
  houses: Record<
    HouseId,
    { power: number; supply: number; hand: string[]; discard: string[] }
  >;
}
