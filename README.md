# Westeros · Campaign Atlas

Milestone 1: the standard six-player Second Edition opening, without expansions, vassals or optional modules. `npm ci`, `npm test`, `npm run build`, `npm run dev`. The React atlas inspects setup data; it is not a playable match yet.

## Data provenance and conventions

* Authority: [FFG Second Edition rules](https://images-cdn.fantasyflightgames.com/filer_public/30/4f/304f72e3-4fe4-4f91-bfbe-75133161b092/va65_agot2_rulebook_web.pdf), especially setup, borders and ports; [official FAQ/errata v2.0](https://images-cdn.fantasyflightgames.com/filer_public/cf/06/cf06eb26-48e3-46b9-b57c-f053beb2518d/agotbg_faq_v2_forweb.pdf), notably the additional Lannister port ship.
* Board and component transcription reference: [Swords and Ravens, pinned revision](https://github.com/Longwelwind/swords-and-ravens/tree/242b9cf8d6d3a6572ad5e7079ae18dfe46083e43/agot-bg-game-server). `data/westeros.json` (Regions and Borders) checked against `public/images/westeros.jpg`; `data/baseGameData.json` (base houses, non-vassal units, supply and tracks); ability descriptions checked against base card faces under `public/images/house-cards`. Map linework and adapted reference data: Swords and Ravens contributors, GPL-3.0 (see `src/data/SOURCES-LICENSE.txt`). Names, game and printed text belong to their respective owners. No board or card scans bundled.
* `adjacentTo` is bidirectional **game adjacency**, not a list of touching polygons or a legal-move generator. Bridges count; an unbridged river does not. Port–land links identify control/mustering, not ship movement onto land. Static `garrisonStrength` is opening strength; runtime separates home garrisons from neutral forces. Printed home sigils are permanent, not spendable control tokens. Track ranks are one-based. Colors are screen approximations of the physical pieces, not publisher-specified RGB values.
* `src/engine/setup.ts` builds independent versioned JSON snapshots. Static rules, presentation and bot policy interfaces are separate. Future transitions must take all choices and randomness explicitly; no UI objects or clients belong in a snapshot. No simulated combat or placeholder rulings are used.

## Persistence

`src/services/supabase.ts` exposes validated load and save adapters. LocalStorage uses one browser slot. For cloud saves apply `supabase/schema.sql` to the intended project, supply an authenticated Supabase JS client and the signed-in user's ID. One row per account; RLS restricts reads and writes. No service-role key belongs in the browser. No live database was provisioned or modified. Authentication and save controls are not yet part of the atlas.
