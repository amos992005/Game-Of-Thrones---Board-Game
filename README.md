# Westeros · The War Table

A bilingual, offline-first tabletop foundation for the six-player Second Edition base game. No expansions or Tides of Battle. Run `npm ci`, `npm test`, `npm run build`, then `npm run dev`.

## Using the table

- Select **New game** to choose one house and configure five opponents. Random personalities resolve when the match is created. The bot configurations, shuffled deck order and board state all live in the version-2 JSON snapshot, not in React components.
- Drag or zoom the SVG map, or use Fit map for a full overview. Hover to preview an area; click or press Enter to pin it. The inspector's neighbor links navigate the graph. Inspect any house for its power, unit reserves and hand/discard piles. The library displays card definitions, **not** the hidden draw order.
- Switch **עברית | EN** without resetting the match. Hebrew reverses the surrounding interface, not the geographical coordinates. The language preference is separate from the match.
- The opening is round 1, Planning. This milestone does not yet execute orders, combat, wildling bids, or AI turns. Difficulty and personality are saved settings, not claims about implemented AI behavior.

## Rules and data

- [FFG Second Edition rulebook](https://images-cdn.fantasyflightgames.com/filer_public/30/4f/304f72e3-4fe4-4f91-bfbe-75133161b092/va65_agot2_rulebook_web.pdf) and [official FAQ v2.0](https://images-cdn.fantasyflightgames.com/filer_public/cf/06/cf06eb26-48e3-46b9-b57c-f053beb2518d/agotbg_faq_v2_forweb.pdf). **Explicit setup choice:** the original Lannister screen has one Golden Sound ship. The FAQ adds a Lannisport port ship; this project deliberately uses the requested original deployment instead. Neither Greyjoy ship nor Baratheon ship is removed.
- [Swords and Ravens, pinned revision](https://github.com/Longwelwind/swords-and-ravens/tree/242b9cf8d6d3a6572ad5e7079ae18dfe46083e43/agot-bg-game-server): `data/westeros.json` (regions and borders), `data/baseGameData.json` (base houses, units, tracks and multiplicities), and `src/common/ingame-game-state/game-data-structure/{westeros-card,wildling-card}` (threat and bidder effects). Map linework, adapted reference data and sigil SVGs: Swords and Ravens contributors, GPL-3.0 (see `src/data/SOURCES-LICENSE.txt`). Map relief and Winterfell landscape are original illustrative assets, not scans of the board. Names, game and printed card text belong to their respective owners.
- `src/data/mapData.ts`: 38 lands, 12 seas, 8 ports. Graph edges are **game adjacency**, not legal moves. Port–land links denote control/mustering. Unbridged rivers are not traversable borders. Runtime distinguishes neutral force tokens from home garrisons. Rank indices for displayed tracks start at 1.
- `src/data/westerosData.ts`: 10 cards per Westeros deck, 9 wildling cards. One printed wildling icon advances threat two strength points. Wildling penalties are separate from the highest bidder's reward; resolve the lowest bidder first and then everyone else in turn order. Hook IDs identify effects, not executable rules.
- `src/i18n/`: stable ID-based translations for the 58 areas, 42 house cards, houses, units and rules vocabulary. Hebrew is a project translation. Geography and rules use IDs independent of language.

## Save isolation

LocalStorage and validated JSON import/export need no account, environment variables or database. The new local slot is `agot:table:v2`; old Milestone 1 slots are neither read nor deleted. Unsupported save versions and incomplete files are rejected.

**Cloud is optional and not automatically provisioned.** No database connector is needed to run or test the app. The client exclusively addresses `public.agot_game_saves`, one snapshot per authenticated account. There is no fallback to a generic table. No foreign keys, triggers on auth tables, user creation, or database discovery.

1. If enabling cloud, have the project owner review `supabase/schema.sql` first. Run manually only if the reserved name is available. Installation is transactional; it applies RLS and grants **only to a newly created table**. On an existing relation it makes no changes. If that name belongs to anything else, **do not configure the cloud client**. There is no migration of previous tables or production data.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` locally and restart Vite. Never use a service-role/secret key. Sign in with an existing account in Save / Load. The account ID comes from the Supabase session; owner-only access is enforced by PostgreSQL RLS, not just a client filter.
3. `npm test` exercises the installer in isolated **in-memory PostgreSQL** with mock auth roles, checking repeat installation, namespace collisions, anonymous access and cross-owner isolation. No live Supabase operations are part of the test suite.
