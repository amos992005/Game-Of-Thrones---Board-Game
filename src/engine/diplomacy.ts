import { housesData } from "../data/housesData";
import { mapData } from "../data/mapData";
import type { DiplomaticPact, DiplomaticProposal, DiplomacyLogEntry, GameState, HouseId, PactType } from "../types/game";

export const diplomacyPersonalities: Record<HouseId, { title: { en: string; he: string }; honorBias: number }> = {
  stark: { title: { en: "The North Remembers", he: "הצפון זוכר" }, honorBias: 0.9 },
  lannister: { title: { en: "A Lannister always pays his debts", he: "לאניסטר תמיד משלם את חובותיו" }, honorBias: 0.55 },
  baratheon: { title: { en: "The crown is mine by right", he: "הכתר הוא שלי לפי חוק" }, honorBias: 0.75 },
  greyjoy: { title: { en: "We Do Not Sow", he: "אנו לא זורעים" }, honorBias: 0.35 },
  tyrell: { title: { en: "Growing Strong", he: "גדלים בחוזקה" }, honorBias: 0.65 },
  martell: { title: { en: "Unbowed, Unbent, Unbroken", he: "לא כורעים, לא נשברים" }, honorBias: 0.7 },
};
const allHouses = housesData.map(({ id }) => id);
const houseName = (id: HouseId) => housesData.find((house) => house.id === id)?.name ?? id;
const heHouse: Record<HouseId, string> = { stark: "סטארק", lannister: "לאניסטר", greyjoy: "גרייג'וי", baratheon: "באראתיאון", tyrell: "טיירל", martell: "מארטל" };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
let sequence = 0;
const idFor = (prefix: string, round: number) => `${prefix}-${round}-${++sequence}`;

function initialTrust(a: HouseId, b: HouseId) {
  const homeA = mapData.find((region) => region.type === "land" && region.houseHome === a);
  const homeB = mapData.find((region) => region.type === "land" && region.houseHome === b);
  const border = !!homeA?.adjacentTo.includes(homeB?.id ?? "") || !!homeB?.adjacentTo.includes(homeA?.id ?? "");
  const lore: Partial<Record<string, number>> = {
    "baratheon:stark": 12, "greyjoy:stark": -12, "lannister:stark": -15,
    "baratheon:lannister": -8, "baratheon:greyjoy": -8, "lannister:martell": -8,
    "martell:tyrell": 5, "stark:tyrell": 2,
  };
  const pair = [a, b].sort().join(":");
  return clamp((border ? 24 : 8) + (lore[pair] ?? 0), -100, 100);
}

export function ensureDiplomacy(g: GameState): GameState {
  const relations = { ...(g.relations ?? {}) };
  for (const a of allHouses) {
    const row = { ...(relations[a] ?? {}) };
    for (const b of allHouses) {
      if (a === b) continue;
      row[b] ??= { trust: initialTrust(a, b), grudge: 0 };
      row[b] = { trust: clamp(row[b]!.trust, -100, 100), grudge: clamp(row[b]!.grudge, 0, 100) };
    }
    relations[a] = row;
  }
  return {
    ...g,
    relations,
    oathReputation: clamp(g.oathReputation ?? 70, 0, 100),
    activePacts: [...(g.activePacts ?? [])],
    incomingRavens: [...(g.incomingRavens ?? [])],
    diplomacyLog: [...(g.diplomacyLog ?? [])],
  };
}
export function relation(g: GameState, from: HouseId, to: HouseId) {
  return ensureDiplomacy(g).relations![from]![to]!;
}
export function oathTitle(value = 70) {
  return value >= 76
    ? { en: "Oathkeeper", he: "שומר שבועה" }
    : value <= 34
      ? { en: "Oathbreaker", he: "שובר שבועה" }
      : { en: "Pragmatic Lord", he: "דיפלומט מחושב" };
}
function updateRelation(g: GameState, from: HouseId, to: HouseId, delta: { trust?: number; grudge?: number }) {
  const next = ensureDiplomacy(g);
  const old = next.relations![from]![to]!;
  return {
    ...next,
    relations: {
      ...next.relations,
      [from]: {
        ...next.relations![from],
        [to]: { trust: clamp(old.trust + (delta.trust ?? 0), -100, 100), grudge: clamp(old.grudge + (delta.grudge ?? 0), 0, 100) },
      },
    },
  };
}
function pushLog(g: GameState, entry: Omit<DiplomacyLogEntry, "id" | "round"> & { round?: number }): GameState {
  const next = ensureDiplomacy(g);
  const row: DiplomacyLogEntry = { ...entry, id: idFor("oath", entry.round ?? next.round), round: entry.round ?? next.round };
  return { ...next, diplomacyLog: [...next.diplomacyLog!, row] };
}
function createPact(proposal: DiplomaticProposal): DiplomaticPact {
  return { ...proposal };
}
function pactTypeWords(type: PactType) {
  return type === "non_aggression" ? { en: "Non-Aggression Pact", he: "הסכם אי-תקיפה" }
    : type === "support_pledge" ? { en: "Support Pledge", he: "הבטחת תמיכה בקרב" }
      : { en: "Joint Target Pact", he: "תיאום מתקפה נגד אויב משותף" };
}
function castleCount(g: GameState, house: HouseId) {
  return mapData.filter((region) => region.type === "land" && region.castleType !== "none" &&
    (g.areas[region.id]?.units.some((unit) => unit.house === house) || g.areas[region.id]?.controlToken === house || region.houseHome === house)).length;
}
function sharedBorder(g: GameState, a: HouseId, b: HouseId) {
  return mapData.filter((region) => region.type === "land" && (region.houseHome === a || g.areas[region.id]?.units.some((unit) => unit.house === a)) && region.adjacentTo.some((id) => {
    const other = mapData.find((r) => r.id === id);
    return other?.type === "land" && (other.houseHome === b || g.areas[id]?.units.some((unit) => unit.house === b));
  }));
}

export interface ProposalTerms {
  type: PactType;
  targetTerritory?: string;
  targetHouse?: HouseId;
  combatArea?: string;
}
export interface BotProposalDecision {
  accepted: boolean;
  response: { en: string; he: string };
}
export function evaluateBotProposal(g: GameState, proposal: DiplomaticProposal): BotProposalDecision {
  g = ensureDiplomacy(g);
  const bot = proposal.recipient;
  const rel = relation(g, bot, proposal.proposer);
  const honor = diplomacyPersonalities[bot].honorBias;
  const trust = rel.trust / 100;
  const grudge = rel.grudge / 100;
  const oath = ((g.oathReputation ?? 70) - 50) / 100;
  const leader = allHouses.map((house) => ({ house, castles: castleCount(g, house) })).sort((a, b) => b.castles - a.castles)[0];
  const pactBenefit = proposal.type === "joint_target" && proposal.targetHouse === leader?.house && (leader.castles >= 4 || leader.house !== bot) ? 0.42
    : proposal.type === "non_aggression" && sharedBorder(g, bot, proposal.proposer).length ? 0.2
      : proposal.type === "support_pledge" && proposal.combatArea ? 0.14 : 0.02;
  const relativeForce = sharedBorder(g, bot, proposal.proposer).reduce((sum, region) => sum + region.adjacentTo.flatMap((id) => g.areas[id]?.units ?? []).filter((unit) => unit.house === bot).length, 0);
  const threatPenalty = proposal.type === "non_aggression" && relativeForce > 5 ? 0.11 : 0;
  const transactionalBonus = bot === "lannister" && pactBenefit > 0.15 ? 0.12 : 0;
  const coalitionBonus = bot === "tyrell" && proposal.type === "joint_target" ? 0.12 : 0;
  const reaverPenalty = bot === "greyjoy" && proposal.type === "non_aggression" && relativeForce < 3 ? 0.14 : 0;
  const score = honor * 0.32 + trust * 0.34 + oath * 0.15 + pactBenefit - grudge * 0.24 - threatPenalty + transactionalBonus + coalitionBonus - reaverPenalty;
  const accepted = score >= 0.38;
  const pact = pactTypeWords(proposal.type);
  const replies: Record<HouseId, { yes: { en: string; he: string }; no: { en: string; he: string } }> = {
    stark: { yes: { en: "The North remembers a fair word. I accept, and will hold to it unless you betray us first.", he: "הצפון זוכר מילה הוגנת. אני מקבל, ואעמוד בה כל עוד לא תבגדו בנו תחילה." }, no: { en: "The North has long memories. Your offer has not earned my trust.", he: "לצפון זיכרון ארוך. הצעתכם עדיין לא הרוויחה את אמוני." } },
    lannister: { yes: { en: "A profitable arrangement. House Lannister will honor the terms while they serve us both.", he: "הסדר משתלם. בית לאניסטר יכבד את התנאים כל עוד הם משרתים את שנינו." }, no: { en: "The figures do not favor this arrangement. I decline.", he: "המספרים אינם תומכים בהסדר הזה. אני מסרב." } },
    baratheon: { yes: { en: "By right and duty, House Baratheon accepts these terms.", he: "מתוך זכות וחובה, בית באראתיאון מקבל את התנאים." }, no: { en: "I will not bind my crown to terms that weaken my claim.", he: "לא אכבול את כתרי לתנאים המחלישים את תביעתי." } },
    greyjoy: { yes: { en: "For now, our ships sail the same course. Do not mistake this for weakness.", he: "לעת עתה ספינותינו מפליגות באותו כיוון. אל תטעו לחשוב שזו חולשה." }, no: { en: "We do not sow, and we will not waste time on a weak bargain.", he: "אנו לא זורעים, ולא נבזבז זמן על עסקה חלשה." } },
    tyrell: { yes: { en: "A wise alliance can make every House stronger. Highgarden agrees.", he: "ברית נבונה יכולה לחזק כל בית. רמות גנים מסכימה." }, no: { en: "The gardens will wait; this coalition is not yet ripe.", he: "הגנים ימתינו; הקואליציה הזו עדיין לא הבשילה." } },
    martell: { yes: { en: "Dorne accepts. We do not bow, but we remember those who stand beside us.", he: "דורן מקבלת. איננו כורעים, אך זוכרים את העומדים לצדנו." }, no: { en: "Dorne has suffered enough false promises. I refuse.", he: "דורן סבלה די מהבטחות שווא. אני מסרב." } },
  };
  const text = replies[bot][accepted ? "yes" : "no"];
  return { accepted, response: { en: `${text.en} (${pact.en})`, he: `${text.he} (${pact.he})` } };
}

export function submitPactProposal(g: GameState, recipient: HouseId, terms: ProposalTerms, proposer = g.player): { state: GameState; response?: BotProposalDecision } {
  if (recipient === proposer) throw new Error("A House cannot propose a pact to itself");
  g = ensureDiplomacy(g);
  const proposal: DiplomaticProposal = { id: idFor("raven", g.round), proposer, recipient, type: terms.type, round: g.round, expiresRound: g.round, targetTerritory: terms.targetTerritory, targetHouse: terms.targetHouse, combatArea: terms.combatArea, beneficiary: terms.type === "support_pledge" ? proposer : undefined };
  const words = pactTypeWords(terms.type);
  if (recipient === g.player) {
    g = { ...g, incomingRavens: [...g.incomingRavens!, proposal] };
    g = pushLog(g, { kind: "proposal", actor: proposer, counterpart: recipient, pactType: terms.type, pactId: proposal.id, message: { en: `${houseName(proposer)} sent a Raven proposing a ${words.en}.`, he: `בית ${heHouse[proposer]} שלח עורב עם הצעה ל${words.he}.` } });
    return { state: g };
  }
  const decision = evaluateBotProposal(g, proposal);
  if (decision.accepted) {
    g = { ...g, activePacts: [...g.activePacts!, createPact(proposal)] };
    g = updateRelation(g, recipient, proposer, { trust: 6, grudge: -2 });
    g = updateRelation(g, proposer, recipient, { trust: 5 });
  } else {
    g = updateRelation(g, recipient, proposer, { trust: -2 });
  }
  g = pushLog(g, { kind: decision.accepted ? "accepted" : "declined", actor: recipient, counterpart: proposer, pactType: terms.type, pactId: proposal.id, message: decision.response });
  return { state: g, response: decision };
}

export function respondToRaven(g: GameState, proposalId: string, accept: boolean): GameState {
  g = ensureDiplomacy(g);
  const proposal = g.incomingRavens!.find((raven) => raven.id === proposalId);
  if (!proposal || proposal.recipient !== g.player) throw new Error("No incoming Raven requires your answer");
  const incomingRavens = g.incomingRavens!.filter((raven) => raven.id !== proposalId);
  const words = pactTypeWords(proposal.type);
  if (accept) {
    g = { ...g, incomingRavens, activePacts: [...g.activePacts!, createPact(proposal)] };
    g = updateRelation(g, g.player, proposal.proposer, { trust: 6, grudge: -2 });
    g = updateRelation(g, proposal.proposer, g.player, { trust: 5 });
  } else {
    g = { ...g, incomingRavens };
    g = updateRelation(g, proposal.proposer, g.player, { trust: -3 });
  }
  return pushLog(g, { kind: accept ? "accepted" : "declined", actor: g.player, counterpart: proposal.proposer, pactType: proposal.type, pactId: proposal.id, message: accept
    ? { en: `House ${houseName(g.player)} signed the ${words.en} with ${houseName(proposal.proposer)}.`, he: `בית ${heHouse[g.player]} חתם על ${words.he} עם בית ${heHouse[proposal.proposer]}.` }
    : { en: `House ${houseName(g.player)} rejected the Raven from ${houseName(proposal.proposer)}.`, he: `בית ${heHouse[g.player]} דחה את העורב מבית ${heHouse[proposal.proposer]}.` } });
}

export function prepareDiplomacyRound(g: GameState): GameState {
  g = ensureDiplomacy(g);
  const activePacts = g.activePacts!.filter((pact) => pact.expiresRound >= g.round);
  let next: GameState = { ...g, activePacts, incomingRavens: g.incomingRavens!.filter((raven) => raven.expiresRound >= g.round) };
  if (g.round < 2 || g.diplomacyProposalsRound === g.round) return next;
  const player = g.player;
  const leader = allHouses.filter((house) => house !== player).map((house) => ({ house, castles: castleCount(g, house) })).sort((a, b) => b.castles - a.castles)[0];
  const candidates = allHouses.filter((house) => house !== player && !!g.bots[house]).sort((a, b) => relation(g, b, player).trust - relation(g, a, player).trust);
  const count = Math.min(2, candidates.length, g.round % 3 === 0 ? 2 : 1);
  const proposals: DiplomaticProposal[] = [];
  for (const [index, bot] of candidates.slice(0, count).entries()) {
    const border = sharedBorder(g, bot, player)[0];
    const terms: ProposalTerms = leader && leader.castles >= 4 && leader.house !== bot && leader.house !== player
      ? { type: "joint_target", targetHouse: leader.house }
      : border ? { type: "non_aggression", targetTerritory: border.id }
        : { type: "support_pledge", combatArea: Object.keys(g.areas).find((id) => g.areas[id].units.some((unit) => unit.house === player)) };
    proposals.push({ id: idFor("raven", g.round), proposer: bot, recipient: player, ...terms, round: g.round, expiresRound: g.round, beneficiary: terms.type === "support_pledge" ? bot : undefined });
    const message = { en: `${houseName(bot)} requests a ${pactTypeWords(terms.type).en}.`, he: `בית ${heHouse[bot]} מבקש ${pactTypeWords(terms.type).he}.` };
    next = pushLog(next, { kind: "proposal", actor: bot, counterpart: player, pactType: terms.type, pactId: proposals[index].id, message });
  }
  return { ...next, incomingRavens: [...next.incomingRavens!, ...proposals], diplomacyProposalsRound: g.round };
}

export function shouldHonorPact(g: GameState, pact: DiplomaticPact, house: HouseId, circumstances: { immediateVictory?: boolean; criticalStronghold?: boolean } = {}) {
  const rel = relation(g, house, pact.proposer === house ? pact.recipient : pact.proposer);
  const bias = diplomacyPersonalities[house].honorBias;
  const reputation = (g.oathReputation ?? 70) / 100;
  const score = bias * 0.58 + rel.trust / 100 * 0.28 + reputation * 0.2 - rel.grudge / 100 * 0.16;
  if (circumstances.immediateVictory) return false;
  if (circumstances.criticalStronghold && house === "lannister" && score < 0.84) return false;
  return score >= (house === "greyjoy" ? 0.54 : 0.43);
}

export function nonAggressionPactFor(g: GameState, actor: HouseId, territory: string) {
  return (g.activePacts ?? []).find((pact) => {
    if (pact.type !== "non_aggression" || (pact.proposer !== actor && pact.recipient !== actor) || pact.expiresRound < g.round) return false;
    const other = pact.proposer === actor ? pact.recipient : pact.proposer;
    const protectedOwner = g.areas[territory]?.units[0]?.house ?? g.areas[territory]?.controlToken ?? mapData.find((region) => region.id === territory)?.houseHome;
    return pact.targetTerritory === territory || protectedOwner === other;
  });
}
export function supportPactFor(g: GameState, promisingHouse: HouseId, battleArea: string, beneficiary?: HouseId) {
  return (g.activePacts ?? []).find((pact) => pact.type === "support_pledge" && pact.recipient === promisingHouse && pact.expiresRound >= g.round && (!pact.combatArea || pact.combatArea === battleArea) && (!beneficiary || pact.beneficiary === beneficiary));
}

export function recordPactHonored(g: GameState, pact: DiplomaticPact, house: HouseId, key: string) {
  g = ensureDiplomacy(g);
  if (g.diplomacyLog!.some((entry) => entry.kind === "honored" && entry.pactId === pact.id && entry.key === key)) return g;
  const counterpart = pact.proposer === house ? pact.recipient : pact.proposer;
  g = updateRelation(g, counterpart, house, { trust: 4, grudge: -2 });
  return pushLog(g, { kind: "honored", actor: house, counterpart, pactType: pact.type, pactId: pact.id, key, message: { en: `🤝 ${houseName(house)} honored its ${pactTypeWords(pact.type).en} and kept its word.`, he: `🤝 כיבוד שבועה: בית ${heHouse[house]} עמד במילתו וקיים את ${pactTypeWords(pact.type).he}.` } });
}

export function recordBetrayal(g: GameState, betrayer: HouseId, betrayed: HouseId, pact: DiplomaticPact, action: string): GameState {
  g = ensureDiplomacy(g);
  const relations = { ...g.relations };
  const victimRow = { ...relations[betrayed] };
  const victimRelation = victimRow[betrayer] ?? { trust: 0, grudge: 0 };
  victimRow[betrayer] = { trust: clamp(victimRelation.trust - 38, -100, 100), grudge: clamp(victimRelation.grudge + 48, 0, 100) };
  relations[betrayed] = victimRow;
  let reputation = g.oathReputation ?? 70;
  if (betrayer === g.player) {
    reputation = clamp(reputation - 16, 0, 100);
    for (const house of allHouses) if (house !== g.player) {
      const row = { ...relations[house] };
      const prior = row[g.player] ?? { trust: 0, grudge: 0 };
      row[g.player] = { trust: clamp(prior.trust - 9, -100, 100), grudge: clamp(prior.grudge + 13, 0, 100) };
      relations[house] = row;
    }
  }
  const message = {
    en: `🗡️ Betrayal! ${houseName(betrayer)} broke the ${pactTypeWords(pact.type).en} with ${houseName(betrayed)} by ${action}. Oaths are not binding—but betrayal has a price.`,
    he: `🗡️ בגידה! בית ${heHouse[betrayer]} הפר את ${pactTypeWords(pact.type).he} עם בית ${heHouse[betrayed]} בפעולת ${action}. שבועות אינן מחייבות—אך לבגידה יש מחיר.`,
  };
  let next: GameState = { ...g, relations, oathReputation: reputation, decisionAnnouncement: message };
  next = pushLog(next, { kind: "betrayal", actor: betrayer, counterpart: betrayed, pactType: pact.type, pactId: pact.id, message });
  return next;
}
export function recordActionPactViolation(g: GameState, actor: HouseId, territory: string, action: "march" | "raid"): GameState {
  const pact = nonAggressionPactFor(g, actor, territory);
  if (!pact) return g;
  const counterpart = pact.proposer === actor ? pact.recipient : pact.proposer;
  return recordBetrayal(g, actor, counterpart, pact, action === "march" ? "marching into a protected territory" : "raiding a protected territory");
}
export function pactDescription(type: PactType) { return pactTypeWords(type); }
export function territoryDisplayName(id: string, lang: "en" | "he") {
  const region = mapData.find((item) => item.id === id);
  return region ? (lang === "en" ? region.name : region.nameHe ?? region.name) : id;
}
