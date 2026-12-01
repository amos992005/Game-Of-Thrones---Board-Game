import type { OrderId } from "../engine/planning";
export type HouseId =
  "baratheon" | "lannister" | "stark" | "martell" | "greyjoy" | "tyrell";
export type Track = "ironThrone" | "fiefdoms" | "kingsCourt";
export type Unit = "footman" | "knight" | "ship" | "siege-engine";
export type CombatSide = "attacker" | "defender" | "none";
export type CombatStep =
  | "support"
  | "cards"
  | "abilities"
  | "blade"
  | "casualties"
  | "retreat"
  | "retreatCasualties"
  | "aftermath";
export interface CombatState {
  area: string;
  from: string;
  attacker: HouseId;
  defender: HouseId | null;
  attackers: { house: HouseId; type: Unit; routed: boolean }[];
  attackerOriginal: { house: HouseId; type: Unit; routed: boolean }[];
  supportAreas: string[];
  supportIndex: number;
  supports: Record<string, CombatSide>;
  cards: Partial<Record<HouseId, string>>;
  pendingCard: HouseId | null;
  step: CombatStep;
  abilityIndex: number;
  bladeUsed: Partial<Record<HouseId, boolean>>;
  winner: HouseId | null;
  neutralWon?: boolean;
  casualties: Partial<Record<HouseId, number>>;
  retreatTo?: string;
  retreatChooser?: HouseId;
  retreatingHouse?: HouseId;
  retreatLosses?: number;
  choices: Record<string, string>;
  fromPowerToken?: boolean;
}
type Icons = 0 | 1 | 2;
export type Territory = { id: string; name: string; adjacentTo: string[]; visualCenter?: { x: number; y: number }; visualClearance?: number } & (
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
export type PactType = "non_aggression" | "support_pledge" | "joint_target";
export interface DiplomaticPact {
  id: string;
  type: PactType;
  proposer: HouseId;
  recipient: HouseId;
  round: number;
  expiresRound: number;
  targetTerritory?: string;
  targetHouse?: HouseId;
  combatArea?: string;
  beneficiary?: HouseId;
}
export interface DiplomaticProposal extends Omit<DiplomaticPact, "expiresRound"> {
  expiresRound: number;
}
export interface DiplomacyLogEntry {
  id: string;
  round: number;
  kind: "proposal" | "accepted" | "declined" | "honored" | "betrayal";
  actor: HouseId;
  counterpart: HouseId;
  pactType?: PactType;
  pactId?: string;
  key?: string;
  message: { en: string; he: string };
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
    | "combat"
    | "gameOver";
  combat?: CombatState;
  winner?: HouseId;
  victoryReason?: "seven-castles" | "round-ten";
  valyrianBladeExhausted?: boolean;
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
  decisionAnnouncement?: { en: string; he: string };
  relations?: Partial<Record<HouseId, Partial<Record<HouseId, { trust: number; grudge: number }>>>>;
  oathReputation?: number;
  activePacts?: DiplomaticPact[];
  incomingRavens?: DiplomaticProposal[];
  diplomacyLog?: DiplomacyLogEntry[];
  diplomacyProposalsRound?: number;
  pendingPactDecision?: {
    pactId: string;
    actor: HouseId;
    counterpart: HouseId;
    kind: "raid" | "march";
    orderArea: string;
    targetArea: string;
    from?: string;
    to?: string;
    selection?: Partial<Record<Unit, number>>;
    leavePowerToken?: boolean;
    approved?: boolean;
  };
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
