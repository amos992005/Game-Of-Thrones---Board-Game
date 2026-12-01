import geometry from "../data/geometry.json";
import { orderSet, type OrderId } from "../engine/planning";
import { mapData } from "../data/mapData";
import type { HouseId, Unit } from "../types/game";
import { parseTerritoryPolygon, territoryClearance, type TerritoryPoint } from "../utils/territoryGeometry";

export const BOARD_SPRITE_SIZE = 96;
const HOUSES: HouseId[] = ["stark", "lannister", "baratheon", "greyjoy", "tyrell", "martell"];
const UNITS: Unit[] = ["footman", "knight", "ship", "siege-engine"];
const ORDERS = Object.keys(orderSet) as OrderId[];
const HOUSE_COLOR: Record<HouseId, string> = {
  stark: "#b9c8ca", lannister: "#c57069", baratheon: "#d4b460", greyjoy: "#9996ab", tyrell: "#91ad7a", martell: "#d89466",
};
const MARKER_DATA = geometry as Record<string, { d: string }>;
const territoryPolygons = new Map(mapData.map((territory) => [territory.id, parseTerritoryPolygon(MARKER_DATA[territory.id].d)]));

export type SpriteRect = { x: number; y: number; width: number; height: number };
export type BoardSpriteAtlas = { canvas: HTMLCanvasElement; frames: Record<string, SpriteRect>; size: number };
type AtlasCanvasFactory = (width: number, height: number) => HTMLCanvasElement;
type PathFactory = (data: string) => Path2D;

function frameKey(prefix: string, ...parts: string[]) { return [prefix, ...parts].join(":"); }
function vector(ctx: CanvasRenderingContext2D, makePath: PathFactory, d: string, fill = "#f1dfb3", stroke = "#392d20", width = 2) {
  const shape = makePath(d);
  ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.fill(shape); ctx.stroke(shape);
}
function stroked(ctx: CanvasRenderingContext2D, makePath: PathFactory, d: string, color = "#f1dfb3", width = 3) {
  ctx.beginPath();
  const path = makePath(d);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(path);
}
function starPath(cx: number, cy: number, outer: number, inner: number) {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    points.push(`${i === 0 ? "M" : "L"}${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return `${points.join(" ")}Z`;
}

function drawMedallion(ctx: CanvasRenderingContext2D, rim: string) {
  ctx.save();
  ctx.shadowColor = "#0009"; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3;
  const outer = ctx.createRadialGradient(29, 20, 5, 48, 48, 47);
  outer.addColorStop(0, "#fff0b8"); outer.addColorStop(.26, rim); outer.addColorStop(.64, "#5e451f"); outer.addColorStop(1, "#171610");
  ctx.fillStyle = outer; ctx.beginPath(); ctx.arc(48, 48, 45, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = "#f4db98"; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(48, 48, 41, 0, Math.PI * 2); ctx.stroke();
  const plate = ctx.createRadialGradient(39, 34, 2, 48, 49, 34);
  plate.addColorStop(0, "#48463d"); plate.addColorStop(.7, "#262722"); plate.addColorStop(1, "#11130f");
  ctx.fillStyle = plate; ctx.beginPath(); ctx.arc(48, 48, 35, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#f8e5b6"; ctx.globalAlpha = .72; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(48, 48, 32.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawFootman(ctx: CanvasRenderingContext2D, makePath: PathFactory, accent: string) {
  stroked(ctx, makePath, "M65 18 L64 65 M60 26 L69 26 M61 60 L68 60", accent, 3.2);
  vector(ctx, makePath, "M60 17 L64 7 L68 17 Z", "#f7e5b5", "#322719", 1.5);
  vector(ctx, makePath, "M24 47 C22 38 28 32 37 32 L43 25 L54 25 L61 33 L66 36 L63 42 L56 42 L54 36 L49 35 L46 43 L47 61 L40 61 L37 46 L34 61 L27 61 L31 43 Z", "#dfcc9d", "#241f17", 2);
  vector(ctx, makePath, "M37 25 L45 15 L54 25 L51 30 L40 30 Z", accent, "#241f17", 2);
  vector(ctx, makePath, "M20 43 Q11 41 12 50 L14 61 Q21 65 28 60 L29 49 Q27 43 20 43 Z", "#c59c55", "#211c14", 2);
  stroked(ctx, makePath, "M14 52 L26 52 M20 44 L20 62", "#f6e0a6", 1.5);
  stroked(ctx, makePath, "M31 39 L24 45 M53 37 L59 42", "#d9c28e", 3);
}
function drawKnight(ctx: CanvasRenderingContext2D, makePath: PathFactory, accent: string) {
  vector(ctx, makePath, "M17 52 Q19 42 30 40 L39 35 L50 38 L58 32 L65 35 L71 44 L67 51 L57 52 L52 62 L47 62 L47 51 L37 51 L34 64 L29 64 L30 51 L23 56 L20 65 L15 64 L17 53 Z", "#d6bd8b", "#241e16", 2);
  vector(ctx, makePath, "M58 33 L64 26 L70 29 L73 37 L67 40 L63 37 Z", accent, "#241e16", 1.8);
  stroked(ctx, makePath, "M22 52 L14 47 M21 55 L16 61 M36 48 L48 47", "#f2dea9", 2);
  vector(ctx, makePath, "M37 27 L45 17 L54 25 L51 31 L41 31 Z", accent, "#241e16", 2);
  vector(ctx, makePath, "M38 30 L54 29 L58 41 L50 46 L39 41 Z", "#b99a5c", "#241e16", 2);
  stroked(ctx, makePath, "M48 25 L72 14 M69 11 L74 14 L70 18", "#f6e5bb", 2.4);
}
function drawShip(ctx: CanvasRenderingContext2D, makePath: PathFactory, accent: string) {
  stroked(ctx, makePath, "M47 15 L47 61 M44 24 L68 24", accent, 3);
  vector(ctx, makePath, "M43 21 L22 46 L43 46 Z", "#ead8ac", "#282116", 1.8);
  vector(ctx, makePath, "M51 28 L70 45 L51 45 Z", "#d1ad68", "#282116", 1.8);
  vector(ctx, makePath, "M18 57 Q47 63 77 54 L69 69 Q47 77 26 69 Z", "#b68e4e", "#211b13", 2);
  stroked(ctx, makePath, "M17 77 Q29 73 40 77 Q53 81 66 76 Q73 74 79 76", "#9dc6d2", 2);
  [27, 37, 57, 67].forEach((x) => stroked(ctx, makePath, `M${x} 59 L${x + 2} 65`, accent, 1.8));
}
function drawSiegeEngine(ctx: CanvasRenderingContext2D, makePath: PathFactory, accent: string) {
  [26, 65].forEach((x) => { ctx.fillStyle = "#b78d4d"; ctx.strokeStyle = "#241d14"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, 68, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, 68, 2.2, 0, Math.PI * 2); ctx.fillStyle = "#ead8ac"; ctx.fill(); });
  stroked(ctx, makePath, "M17 61 L74 61 M23 57 L47 42 L68 59 M30 60 L46 44 L59 60", accent, 3);
  stroked(ctx, makePath, "M44 44 L50 15 M47 16 L70 22 M69 22 Q78 25 79 33", "#f1dfb3", 3.5);
  ctx.fillStyle = "#d9bc80"; ctx.beginPath(); ctx.arc(78, 35, 4.5, 0, Math.PI * 2); ctx.fill();
  stroked(ctx, makePath, "M22 51 L31 51 M62 50 L71 50", "#74552e", 2);
}

function drawCrest(ctx: CanvasRenderingContext2D, makePath: PathFactory, house: HouseId, color: string) {
  const pale = "#f3e2b5";
  if (house === "stark") {
    vector(ctx, makePath, "M22 25 L34 34 L39 25 L48 34 L57 25 L70 29 L65 42 L57 49 L52 65 L46 57 L40 66 L35 52 L27 45 Z", pale, color, 2);
    stroked(ctx, makePath, "M57 44 L66 43 M34 43 L29 41", color, 2);
  } else if (house === "lannister") {
    ctx.strokeStyle = pale; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(48, 48, 23, 0, Math.PI * 2); ctx.stroke();
    vector(ctx, makePath, "M39 30 L55 35 L61 45 L57 51 L64 57 L54 60 L50 72 L43 59 L35 53 L39 46 L34 40 Z", pale, color, 2);
    [0, 45, 90, 135, 180, 225, 270, 315].forEach((deg) => { const a = deg * Math.PI / 180; stroked(ctx, makePath, `M${48 + 27 * Math.cos(a)} ${48 + 27 * Math.sin(a)} L${48 + 34 * Math.cos(a)} ${48 + 34 * Math.sin(a)}`, pale, 2); });
  } else if (house === "baratheon") {
    vector(ctx, makePath, "M28 63 Q24 48 34 39 Q39 35 47 38 L47 63 Z M47 63 L47 38 Q56 34 63 40 Q72 49 66 63 Z", pale, color, 2);
    stroked(ctx, makePath, "M36 40 Q28 27 22 28 M35 40 Q36 26 33 22 M60 40 Q68 27 74 28 M61 40 Q60 26 63 22 M35 48 L27 44 M59 48 L68 44", pale, 3);
  } else if (house === "greyjoy") {
    vector(ctx, makePath, "M40 29 Q48 37 48 45 Q48 37 57 29 L57 45 Q69 36 72 40 Q67 51 56 53 L56 69 L51 61 L48 73 L44 61 L39 69 L39 53 Q27 51 23 40 Q29 36 40 45 Z", pale, color, 2);
    stroked(ctx, makePath, "M31 53 L22 63 M36 56 L32 70 M61 56 L66 70 M66 53 L75 63", pale, 2.3);
  } else if (house === "tyrell") {
    for (let i = 0; i < 5; i++) { const angle = i * Math.PI * 2 / 5 - Math.PI / 2; const x = 48 + Math.cos(angle) * 14, y = 47 + Math.sin(angle) * 14; ctx.fillStyle = pale; ctx.beginPath(); ctx.ellipse(x, y, 8, 13, angle, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 1.7; ctx.stroke(); }
    ctx.fillStyle = "#d5af58"; ctx.beginPath(); ctx.arc(48, 47, 7, 0, Math.PI * 2); ctx.fill();
    stroked(ctx, makePath, "M48 60 L48 78 M48 69 L38 65 M48 73 L58 66", pale, 2.6);
  } else {
    ctx.strokeStyle = pale; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(48, 48, 24, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 12; i++) { const angle = i * Math.PI / 6; stroked(ctx, makePath, `M${48 + 25 * Math.cos(angle)} ${48 + 25 * Math.sin(angle)} L${48 + 34 * Math.cos(angle)} ${48 + 34 * Math.sin(angle)}`, pale, 2.4); }
    stroked(ctx, makePath, "M48 23 L48 73 M40 45 L48 37 L56 45", "#d8aa59", 3.4);
  }
}

function drawStarBadge(ctx: CanvasRenderingContext2D, makePath: PathFactory, x = 72, y = 25) {
  vector(ctx, makePath, starPath(x, y, 10, 4.5), "#ffe36d", "#694b12", 1.4);
}
function drawOrderSymbol(ctx: CanvasRenderingContext2D, makePath: PathFactory, id: OrderId) {
  const kind = orderSet[id].kind;
  if (kind === "march") {
    stroked(ctx, makePath, "M29 24 L64 57 M64 24 L29 57", "#d9c08b", 4);
    vector(ctx, makePath, "M23 18 L37 21 L31 34 L20 29 Z", "#efd69b", "#392817", 1.5);
    vector(ctx, makePath, "M57 18 L72 21 L69 33 L57 30 Z", "#efd69b", "#392817", 1.5);
    stroked(ctx, makePath, "M47 22 L47 59 M42 25 L52 25 M47 20 L47 14", "#fff0c1", 2.4);
    vector(ctx, makePath, "M43 14 L47 8 L51 14 Z", "#fff0c1", "#463316", 1.2);
  } else if (kind === "defense") {
    vector(ctx, makePath, "M48 13 L71 21 L68 45 Q64 60 48 72 Q32 60 28 45 L25 21 Z", "#d8c18c", "#5c471f", 2.2);
    stroked(ctx, makePath, "M48 19 L48 63 M35 31 L61 31 M38 46 L58 46", "#f8edcf", 2);
  } else if (kind === "powerOrder") {
    vector(ctx, makePath, "M24 30 L34 39 L41 23 L49 39 L61 23 L68 31 L64 49 L30 49 Z M31 54 L63 54 L63 61 L31 61 Z", "#f2d274", "#59451d", 2);
    [34, 48, 62].forEach((x) => { ctx.fillStyle = "#fff1a6"; ctx.beginPath(); ctx.arc(x, 23, 3.5, 0, Math.PI * 2); ctx.fill(); });
  } else if (kind === "support") {
    stroked(ctx, makePath, "M29 22 L29 67 M67 22 L67 67", "#e7d39d", 3);
    vector(ctx, makePath, "M30 24 Q46 30 57 24 L56 43 Q45 48 30 42 Z", "#ba9656", "#3b2b17", 1.5);
    vector(ctx, makePath, "M66 30 Q52 35 40 30 L40 48 Q52 53 66 47 Z", "#d9c28f", "#3b2b17", 1.5);
    stroked(ctx, makePath, "M34 59 L47 50 L59 59 M37 62 L48 55 L56 62", "#fff0bd", 2.3);
  } else {
    vector(ctx, makePath, "M45 59 L53 59 L57 76 L41 76 Z", "#b68b4e", "#3b2815", 2);
    stroked(ctx, makePath, "M40 60 L58 60", "#f2d59a", 3);
    vector(ctx, makePath, "M48 13 C62 25 66 35 59 44 C68 40 72 50 66 59 C61 68 35 67 29 56 C22 44 34 38 34 29 C41 33 42 38 43 42 C48 34 42 25 48 13 Z", "#ef9648", "#562b13", 2);
    vector(ctx, makePath, "M49 34 C57 42 57 49 52 54 C47 59 40 54 42 48 C43 43 48 41 49 34 Z", "#ffe28a", "#a5461e", 1.5);
  }
}

function drawOrderFrame(ctx: CanvasRenderingContext2D, makePath: PathFactory, id: OrderId) {
  drawMedallion(ctx, "#d0ad5c");
  drawOrderSymbol(ctx, makePath, id);
  const def = orderSet[id];
  if ((def.kind === "march" || def.kind === "defense" || def.kind === "support") && def.modifier) {
    const modifier = def.modifier;
    ctx.fillStyle = "#14140f"; ctx.strokeStyle = "#e3c777"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.roundRect(30, 68, 36, 17, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffe7a0"; ctx.font = "bold 12px Rubik, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(modifier.replace("−", "-"), def.star ? 46 : 48, 76.5);
  }
  if (def.star) drawStarBadge(ctx, makePath, def.kind === "march" || def.kind === "defense" || def.kind === "support" ? 68 : 72, def.kind === "march" || def.kind === "defense" || def.kind === "support" ? 68 : 25);
}

export function createBoardSpriteAtlas(
  canvasFactory: AtlasCanvasFactory = (width, height) => { const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height; return canvas; },
  makePath: PathFactory = (data) => new Path2D(data),
): BoardSpriteAtlas {
  const keys = [
    ...UNITS.flatMap((unit) => HOUSES.map((house) => frameKey("unit", unit, house))),
    ...HOUSES.map((house) => frameKey("crest", house)),
    ...ORDERS.map((id) => frameKey("order", id)),
    ...HOUSES.map((house) => frameKey("hidden", house)),
    ...Array.from({ length: 8 }, (_, index) => frameKey("count", String(index + 2))),
  ];
  const columns = 8;
  const rows = Math.ceil(keys.length / columns);
  const canvas = canvasFactory(columns * BOARD_SPRITE_SIZE, rows * BOARD_SPRITE_SIZE);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable for board sprite atlas");
  const frames: Record<string, SpriteRect> = {};
  ctx.imageSmoothingEnabled = true;
  keys.forEach((key, index) => {
    const x = (index % columns) * BOARD_SPRITE_SIZE, y = Math.floor(index / columns) * BOARD_SPRITE_SIZE;
    frames[key] = { x, y, width: BOARD_SPRITE_SIZE, height: BOARD_SPRITE_SIZE };
    ctx.save(); ctx.translate(x, y);
    if (key.startsWith("unit:")) {
      const [, unit, house] = key.split(":") as [string, Unit, HouseId];
      const color = HOUSE_COLOR[house]; drawMedallion(ctx, color);
      if (unit === "footman") drawFootman(ctx, makePath, color);
      else if (unit === "knight") drawKnight(ctx, makePath, color);
      else if (unit === "ship") drawShip(ctx, makePath, color);
      else drawSiegeEngine(ctx, makePath, color);
    } else if (key.startsWith("crest:")) {
      const house = key.split(":")[1] as HouseId;
      drawCrest(ctx, makePath, house, HOUSE_COLOR[house]);
    } else if (key.startsWith("order:")) {
      drawOrderFrame(ctx, makePath, key.split(":")[1] as OrderId);
    } else if (key.startsWith("hidden:")) {
      const house = key.split(":")[1] as HouseId;
      drawMedallion(ctx, HOUSE_COLOR[house]);
      drawCrest(ctx, makePath, house, HOUSE_COLOR[house]);
    } else {
      const count = key.split(":")[1];
      ctx.fillStyle = "#10110d"; ctx.strokeStyle = "#f4d16e"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(48, 48, 29, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffe7a0"; ctx.font = "900 24px Rubik, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(`×${count}`, 48, 49);
    }
    ctx.restore();
  });
  return { canvas, frames, size: BOARD_SPRITE_SIZE };
}

let sharedAtlas: BoardSpriteAtlas | null = null;
export function getBoardSpriteAtlas(): BoardSpriteAtlas {
  if (!sharedAtlas) sharedAtlas = createBoardSpriteAtlas();
  return sharedAtlas;
}

export function drawUnitSprite(ctx: CanvasRenderingContext2D, atlas: BoardSpriteAtlas, unit: Unit, house: HouseId, x: number, y: number, diameter: number, count = 1) {
  const frame = atlas.frames[frameKey("unit", unit, house)];
  ctx.drawImage(atlas.canvas, frame.x, frame.y, frame.width, frame.height, x - diameter / 2, y - diameter / 2, diameter, diameter);
  if (count > 1) {
    const badge = atlas.frames[frameKey("count", String(Math.min(9, count)))];
    const badgeSize = diameter * 0.42;
    ctx.drawImage(atlas.canvas, badge.x, badge.y, badge.width, badge.height, x + diameter * 0.13, y - diameter * 0.49, badgeSize, badgeSize);
  }
}

export function drawOrderSprite(ctx: CanvasRenderingContext2D, atlas: BoardSpriteAtlas, id: OrderId, x: number, y: number, diameter: number, hiddenHouse?: HouseId) {
  const frame = atlas.frames[hiddenHouse ? frameKey("hidden", hiddenHouse) : frameKey("order", id)];
  ctx.drawImage(atlas.canvas, frame.x, frame.y, frame.width, frame.height, x - diameter / 2, y - diameter / 2, diameter, diameter);
}

export type TerritorySpriteLayout = {
  scale: number;
  unitOffsets: TerritoryPoint[];
  unitRadii: number[];
  orderOffset?: TerritoryPoint;
  garrisonOffset?: TerritoryPoint;
  orderRadius: number;
};

/** A compact left-to-right row; unit pucks are at least four units apart and orders have a visible six-unit gap. */
export function layoutTerritorySprites(id: string, unitCounts: number[], hasOrder: boolean, hasGarrison = false, verticalOffset = 0): TerritorySpriteLayout {
  const region = mapData.find((item) => item.id === id);
  const polygon = territoryPolygons.get(id);
  if (!region || !polygon) return { scale: 0, unitOffsets: [], unitRadii: [], orderRadius: 20 };
  const center = region.visualCenter ?? { x: 0, y: 0 };
  const radii = unitCounts.map((count) => count > 1 ? 22 : 19);
  const count = radii.length;
  const calculate = (scale: number) => {
    const gap = 4 * scale + 2;
    const clusterWidth = radii.reduce((width, radius) => width + radius * 2 * scale, 0) + Math.max(0, count - 1) * gap;
    const orderGap = count && hasOrder ? 6 * scale + 2 : 0;
    const totalWidth = clusterWidth + orderGap + (hasOrder ? 40 * scale : 0);
    const left = -totalWidth / 2;
    let cursor = left;
    const units = radii.map((radius, index) => {
      const point = { x: cursor + radius * scale, y: verticalOffset - 4 * scale };
      cursor += radius * 2 * scale + (index < count - 1 ? gap : 0);
      return point;
    });
    const order = hasOrder ? { x: count ? left + clusterWidth + orderGap + 20 * scale : 0, y: verticalOffset + 4 * scale } : undefined;
    const garrison = hasGarrison ? { x: 0, y: verticalOffset + (count || hasOrder ? 40 : 0) * scale } : undefined;
    const circles = [
      ...units.map((point, index) => ({ point, radius: radii[index] * scale })),
      ...(order ? [{ point: order, radius: 20 * scale }] : []),
      ...(garrison ? [{ point: garrison, radius: 12 * scale }] : []),
    ];
    return { units, order, garrison, safe: circles.every(({ point, radius }) => territoryClearance({ x: center.x + point.x, y: center.y + point.y }, polygon) >= radius + 1) };
  };
  let low = 0, high = 1;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (calculate(middle).safe) low = middle; else high = middle;
  }
  const scale = low;
  const fitted = calculate(scale);
  return { scale, unitOffsets: fitted.units, unitRadii: radii.map((radius) => radius * scale), orderOffset: fitted.order, garrisonOffset: fitted.garrison, orderRadius: 20 * scale };
}

export function resetBoardSpriteAtlasForTests() { sharedAtlas = null; }
