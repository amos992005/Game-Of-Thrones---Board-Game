import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { Atlas } from "../components/Atlas";
import { RulebookModal } from "../components/RulebookModal";
import { TurnControls, fastForwardBotActions } from "../components/TurnControls";
import { Locale } from "../components/shared";
import { createGame } from "../engine/setup";

test("map-first top bar renders the main map tools without a permanently open territory drawer", () => {
  const markup = renderToStaticMarkup(createElement(Atlas));
  assert.match(markup, /class="slimTopBar"/);
  for (const tool of ["Tracks", "Diplomacy", "Log", "Rules", "Save"]) assert.ok(markup.includes(tool), `${tool} button missing`);
  assert.match(markup, /Interactive canvas map of Westeros/);
  assert.doesNotMatch(markup, /territoryDrawerShade/, "territory details must start closed");
  assert.match(readFileSync(join(process.cwd(), "src/components/Atlas.tsx"), "utf8"), /inspectorOpen &&/);
  assert.doesNotMatch(readFileSync(join(process.cwd(), "src/components/Board.tsx"), "utf8"), /regionDimmed/);
  assert.match(readFileSync(join(process.cwd(), "src/components/TurnControls.tsx"), "utf8"), /fastForwardBotActions/);
});

test("on-demand Rulebook modal renders bilingual topic tabs", () => {
  const markup = renderToStaticMarkup(createElement(Locale.Provider, { value: "en" }, createElement(RulebookModal)));
  for (const tab of ["Phases", "Orders &amp; Muster", "Influence Tracks", "Combat &amp; Ports", "Diplomacy"]) assert.ok(markup.includes(tab), `rule tab ${tab} missing`);
  const hebrew = renderToStaticMarkup(createElement(Locale.Provider, { value: "he" }, createElement(RulebookModal)));
  assert.ok(hebrew.includes("שלבים"));
});

test("bot action panel offers skip/fast-forward and fast-forward resolves bot-only orders", () => {
  const g = createGame("stark");
  const botTurn = { ...g, phase: "raids" as const, orders: { winterfell: "raid" as const }, orderOwners: { winterfell: "lannister" as const }, turn: { resolvedRaids: [], resolvedMarches: [], resolvedPower: [], combatUsed: [] } };
  const markup = renderToStaticMarkup(createElement(Locale.Provider, { value: "en" }, createElement(TurnControls, { g: botTurn, update: () => {} })));
  assert.match(markup, /Skip \/ Fast-forward Bots/);
  const result = fastForwardBotActions(botTurn);
  assert.notEqual(result, botTurn);
  assert.ok(["raids", "marches", "power", "westeros", "combat"].includes(result.phase));
});

test("PWA manifest, subpath-safe html, icons and Pages deployment workflow are configured", () => {
  const manifest = JSON.parse(readFileSync(join(process.cwd(), "public/manifest.webmanifest"), "utf8"));
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.every((icon: { src: string }) => !icon.src.startsWith("/")));
  const html = readFileSync(join(process.cwd(), "index.html"), "utf8");
  assert.match(html, /rel="manifest" href="\.\/manifest\.webmanifest"/);
  assert.match(html, /name="viewport"/);
  assert.match(html, /user-scalable=no/);
  const vite = readFileSync(join(process.cwd(), "vite.config.ts"), "utf8");
  assert.match(vite, /base:\s*["']\.\/["']/);
  const workflow = readFileSync(join(process.cwd(), ".github/workflows/deploy.yml"), "utf8");
  assert.match(workflow, /branches: \[main, 'arena\/\*\*'\]/);
  assert.match(workflow, /contents: write/);
  assert.match(workflow, /secrets\.GITHUB_TOKEN/);
  assert.match(workflow, /git push origin HEAD:main/);
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /cp dist\/index\.html dist\/404\.html/);
  assert.match(workflow, /touch dist\/\.nojekyll/);
  assert.match(workflow, /enablement:\s*true/);
  assert.match(workflow, /npm ci \|\| npm install/);
  assert.match(workflow, /actions\/deploy-pages/);
  const serviceWorker = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
  assert.match(serviceWorker, /westeros-shell-v2/);
  assert.match(serviceWorker, /skipWaiting\(\)/);
  assert.match(serviceWorker, /clients\.claim\(\)/);
  assert.match(serviceWorker, /networkFirst\(request\)/);
  assert.match(serviceWorker, /destination === "script"/);
  assert.match(readFileSync(join(process.cwd(), "src/main.tsx"), "utf8"), /registration\.update\(\)/);
});
