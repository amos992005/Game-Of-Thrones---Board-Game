import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../engine/setup";
import {
  diplomacyPersonalities,
  ensureDiplomacy,
  evaluateBotProposal,
  oathTitle,
  recordBetrayal,
  recordPactHonored,
  respondToRaven,
  shouldHonorPact,
  submitPactProposal,
} from "../engine/diplomacy";
import { decodeSave, exportJSON, importJSON } from "../services/supabase";
import type { DiplomaticPact, DiplomaticProposal, GameState, PactType } from "../types/game";

const game = () => createGame("stark");
const incoming = (g: GameState, type: PactType, proposer: "lannister" | "greyjoy" = "lannister"): DiplomaticProposal => ({
  id: `proposal-${type}-${proposer}`, type, proposer, recipient: g.player, round: g.round, expiresRound: g.round,
  targetHouse: type === "joint_target" ? "greyjoy" : undefined,
  targetTerritory: type === "non_aggression" ? "winterfell" : undefined,
  combatArea: type === "support_pledge" ? "winterfell" : undefined,
  beneficiary: proposer,
});
const pact = (type: PactType = "non_aggression"): DiplomaticPact => ({
  id: "pact-test", type, proposer: "stark", recipient: "lannister", round: 2, expiresRound: 2,
  targetTerritory: "winterfell", targetHouse: "greyjoy", combatArea: "winterfell", beneficiary: "stark",
});

test("each of the three diplomatic proposal types reaches the human and can be accepted or declined", () => {
  for (const type of ["non_aggression", "support_pledge", "joint_target"] as const) {
    let g = game();
    g = { ...g, incomingRavens: [incoming(g, type)] };
    g = respondToRaven(g, g.incomingRavens![0].id, true);
    assert.equal(g.activePacts?.[0]?.type, type);
    assert.equal(g.incomingRavens?.length, 0);
    assert.equal(g.diplomacyLog?.at(-1)?.kind, "accepted");
    assert.ok(g.diplomacyLog?.at(-1)?.message.en);
    assert.ok(g.diplomacyLog?.at(-1)?.message.he);

    g = { ...game(), incomingRavens: [incoming(game(), type, "greyjoy")] };
    g = respondToRaven(g, g.incomingRavens![0].id, false);
    assert.equal(g.activePacts?.length, 0);
    assert.equal(g.diplomacyLog?.at(-1)?.kind, "declined");
  }
});

test("bot evaluates proposals using personality and answers in both languages", () => {
  const g = game();
  const proposal = { ...incoming(g, "joint_target"), proposer: "stark" as const, recipient: "baratheon" as const, targetHouse: "greyjoy" as const };
  const decision = evaluateBotProposal(g, proposal);
  assert.equal(typeof decision.accepted, "boolean");
  assert.ok(decision.response.en.length > 10);
  assert.ok(decision.response.he.length > 10);
  assert.equal(Object.keys(diplomacyPersonalities).length, 6);
  assert.equal(oathTitle(95).en, "Oathkeeper");
  assert.equal(oathTitle(10).en, "Oathbreaker");
});

test("honoring a pact improves trust once and logs bilingual honor notices", () => {
  let g = game();
  const agreement = pact();
  const before = g.relations!.lannister!.stark!.trust;
  assert.equal(shouldHonorPact(g, agreement, "stark"), true);
  g = recordPactHonored(g, agreement, "stark", "march:winterfell");
  assert.equal(g.relations!.lannister!.stark!.trust, before + 4);
  assert.equal(g.diplomacyLog?.at(-1)?.kind, "honored");
  assert.match(g.decisionAnnouncement?.en ?? g.diplomacyLog!.at(-1)!.message.en, /honored/i);
  const once = g.relations!.lannister!.stark!.trust;
  g = recordPactHonored(g, agreement, "stark", "march:winterfell");
  assert.equal(g.relations!.lannister!.stark!.trust, once);
});

test("betrayal applies trust, grudge, oath reputation, and bilingual public notices", () => {
  const original = game();
  const beforeTrust = original.relations!.lannister!.stark!.trust;
  const beforeGrudge = original.relations!.lannister!.stark!.grudge;
  const g = recordBetrayal(original, "stark", "lannister", pact(), "raiding a protected territory");
  assert.equal(g.relations!.lannister!.stark!.trust, beforeTrust - 38 - 9);
  assert.equal(g.relations!.lannister!.stark!.grudge, beforeGrudge + 48 + 13);
  assert.equal(g.oathReputation, 54);
  assert.equal(g.diplomacyLog?.at(-1)?.kind, "betrayal");
  assert.match(g.decisionAnnouncement?.en ?? "", /betrayal/i);
  assert.match(g.decisionAnnouncement?.he ?? "", /בגידה/);
});

test("new and legacy saves load with diplomacy defaults; diplomacy survives export/import", () => {
  const current = game();
  const roundTrip = importJSON(exportJSON(current));
  assert.deepEqual(roundTrip, current);
  const legacy = structuredClone(current) as GameState;
  delete legacy.relations;
  delete legacy.oathReputation;
  delete legacy.activePacts;
  delete legacy.incomingRavens;
  delete legacy.diplomacyLog;
  delete legacy.diplomacyProposalsRound;
  const loaded = decodeSave(legacy);
  assert.equal(loaded.oathReputation, 70);
  assert.ok(loaded.relations?.stark?.lannister);
  assert.deepEqual(loaded.activePacts, []);
  assert.deepEqual(loaded.incomingRavens, []);
  assert.deepEqual(ensureDiplomacy(loaded), loaded);
});

test("player offers are recorded and bot responses are bilingual", () => {
  const g = game();
  const result = submitPactProposal(g, "baratheon", { type: "support_pledge", combatArea: "winterfell" });
  assert.ok(result.response);
  assert.ok(result.response.response.en);
  assert.ok(result.response.response.he);
  assert.equal(result.state.diplomacyLog?.at(-1)?.pactType, "support_pledge");
});

test("a human raid protected by a non-aggression pact pauses for an explicit honor-or-betray choice", async () => {
  const { resolveRaid, resolvePactDecision } = await import("../engine/actionPhase");
  let g = game();
  const agreement: DiplomaticPact = { ...pact(), id: "winterfell-truce", proposer: "stark", recipient: "lannister", targetTerritory: "white-harbor" };
  g = {
    ...g,
    phase: "raids",
    activePacts: [agreement],
    orders: { winterfell: "raid", "white-harbor": "support" },
    orderOwners: { winterfell: "stark", "white-harbor": "lannister" },
    areas: { ...g.areas, "white-harbor": { ...g.areas["white-harbor"], units: [{ house: "lannister", type: "footman", routed: false }] } },
    turn: { resolvedRaids: [], resolvedMarches: [], resolvedPower: [], combatUsed: [] },
  };
  const paused = resolveRaid(g, "winterfell", "white-harbor");
  assert.equal(paused.pendingPactDecision?.pactId, agreement.id);
  const honored = resolvePactDecision(paused, true);
  assert.equal(honored.pendingPactDecision, undefined);
  assert.equal(honored.diplomacyLog?.at(-1)?.kind, "honored");

  const second = resolveRaid({ ...g, relations: honored.relations, diplomacyLog: [], activePacts: [agreement] }, "winterfell", "white-harbor");
  const betrayed = resolvePactDecision(second, false);
  assert.equal(betrayed.pendingPactDecision, undefined);
  assert.equal(betrayed.oathReputation, 54);
  assert.equal(betrayed.diplomacyLog?.at(-1)?.kind, "betrayal");
  assert.match(betrayed.decisionAnnouncement?.en ?? "", /Betrayal/);
});
