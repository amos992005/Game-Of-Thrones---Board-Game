import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { Atlas } from "../components/Atlas";
import { BiddingModal } from "../components/BiddingModal";
import { SideHud } from "../components/SideHud";
import { TurnControls } from "../components/TurnControls";
import { Locale } from "../components/shared";
import { createGame } from "../engine/setup";
import { resolveClash } from "../engine/westerosPhase";
import { mapData } from "../data/mapData";
import type { GameState } from "../types/game";

const root = process.cwd();
function sourceFiles(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const item = join(path, entry.name);
    return entry.isDirectory() ? sourceFiles(item) : /\.(ts|tsx)$/.test(entry.name) ? [item] : [];
  });
}

test("native prompt and confirm calls are absent throughout the source tree", () => {
  const forbidden = /\b(?:window\s*\.\s*)?(?:prompt|confirm)\s*\(/;
  for (const path of sourceFiles(join(root, "src"))) assert.doesNotMatch(readFileSync(path, "utf8"), forbidden, `${path} contains a native browser dialog`);
});

test("bidding dialog presents Clash of Kings and Wildling bid controls with reveal data", () => {
  const g = createGame("stark");
  const base = { g, needsClash: true, needsWildling: false, botClashBids: {}, botWildlingBids: {}, wildlingTitle: "Massing on the Milkwater", wildlingStake: "Win the reward", onResolve: () => {}, onClose: () => {} };
  const clash = renderToStaticMarkup(createElement(Locale.Provider, { value: "en" }, createElement(BiddingModal, base)));
  assert.match(clash, /Iron Throne/);
  assert.match(clash, /Available Power/);
  assert.match(clash, /type="range"/);
  assert.match(clash, /Confirm bid/);
  const wildling = renderToStaticMarkup(createElement(Locale.Provider, { value: "he" }, createElement(BiddingModal, { ...base, needsClash: false, needsWildling: true })));
  assert.match(wildling, /מתקפת הפראים/);
  assert.match(wildling, /Massing on the Milkwater/);
  const component = readFileSync(join(root, "src/components/BiddingModal.tsx"), "utf8");
  assert.match(component, /Bids locked/);
  assert.match(component, /tiePicker/);
  assert.match(readFileSync(join(root, "src/engine/westerosPhase.ts"), "utf8"), /tieOrders/);
});

test("the floating HUD renders House roster, influence tracks, live feed and stepper; House selection routes to dossier", () => {
  const g = createGame("stark");
  const markup = renderToStaticMarkup(createElement(Atlas));
  for (const label of ["Great Houses", "Realm &amp; recent actions", "Iron Throne", "Wildling threat", "Live action feed", "Westeros", "Planning", "Raids", "Marches"]) assert.ok(markup.includes(label), `HUD missing ${label}`);
  const atlas = readFileSync(join(root, "src/components/Atlas.tsx"), "utf8");
  const sidebar = readFileSync(join(root, "src/components/SideHud.tsx"), "utf8");
  assert.match(atlas, /const inspect = \(id: HouseId\) => \{[\s\S]*?M\("houses"\)/);
  assert.match(sidebar, /onClick=\{\(\) => inspect\(house\)\}/);
  const side = renderToStaticMarkup(createElement(Locale.Provider, { value: "he" }, createElement(SideHud, { g, feed: [{ id: "1", en: "March resolved", he: "צעדה הושלמה" }], inspect: () => {} })));
  assert.match(side, /צעדה הושלמה/);
  assert.match(side, /תור נוכחי/);
});

test("the modal-selected tie order is honored when resolving simultaneous Influence bids", () => {
  const g = createGame("stark");
  const tieOrder = ["lannister", "stark", "baratheon", "greyjoy", "tyrell", "martell"] as const;
  const resolved = resolveClash(g, { fiefdoms: Object.fromEntries(tieOrder.map((house) => [house, 1])) }, { fiefdoms: [...tieOrder] });
  assert.deepEqual(resolved.tracks.fiefdoms, [...tieOrder]);
});

test("marching the last unit exposes the inline Power-token choice", () => {
  const initial = createGame("stark");
  const source = mapData.find((region) => region.type === "land" && !region.houseHome && region.adjacentTo.length > 0)!;
  const g: GameState = {
    ...initial,
    phase: "marches",
    orders: { [source.id]: "march" },
    orderOwners: { [source.id]: "stark" },
    turn: { resolvedRaids: [], resolvedMarches: [], resolvedPower: [], combatUsed: [] },
    areas: { ...initial.areas, [source.id]: { ...initial.areas[source.id], units: [{ house: "stark", type: "footman", routed: false }], controlToken: null } },
  };
  const markup = renderToStaticMarkup(createElement(Locale.Provider, { value: "en" }, createElement(TurnControls, { g, update: () => {} })));
  assert.match(markup, /Leave a Power token to retain control/);
  assert.match(markup, /type="checkbox"/);
});

test("art manifest records individual provenance for all House cards and every generated image", () => {
  const manifest = JSON.parse(readFileSync(join(root, "scripts/card-art-source/unique/source-manifest.json"), "utf8")) as Record<string, { provenance?: string; path?: string; sha256?: string }>;
  const count = Object.values(manifest).filter((entry) => entry.provenance === "individual-generated").length;
  assert.equal(count, 66);
  assert.equal(Object.keys(manifest).length, 66);
  assert.equal(Object.values(manifest).filter((entry) => entry.source.toLowerCase().includes("shared master") || entry.provenance !== "individual-generated").length, 0);
  assert.equal(Object.entries(manifest).filter(([key, value]) => key.startsWith("characters/") && value.provenance === "individual-generated").length, 42);
  for (const entry of Object.values(manifest).filter((value) => value.provenance === "individual-generated")) {
    assert.ok(entry.path && readFileSync(join(root, entry.path)).length > 8192);
    assert.match(entry.sha256 ?? "", /^[a-f0-9]{64}$/);
    assert.equal(createHash("sha256").update(readFileSync(join(root, entry.path!))).digest("hex"), entry.sha256);
  }
});
