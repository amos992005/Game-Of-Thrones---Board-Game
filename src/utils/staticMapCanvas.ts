import navalBorders from "../data/navalBorders.json";
import geometry from "../data/geometry.json";
import { mapData } from "../data/mapData";
import { areaName } from "../i18n";
import type { Lang } from "../i18n";
import type { TerritoryPoint } from "./territoryGeometry";

type Geo = TerritoryPoint & { d: string; labelX?: number; labelY?: number; unitX?: number; unitY?: number };
type MapContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type MapPath = (data: string) => Path2D;
const geo = geometry as Record<string, Geo>;
export const internalNavalBorders = (navalBorders as string[]).flatMap((path) => {
  const values = path.match(/[-+]?(?:\d*\.\d+|\d+\.?\d*)/g)?.map(Number) ?? [];
  const points = Array.from({ length: Math.floor(values.length / 2) }, (_, index) => ({ x: values[index * 2], y: values[index * 2 + 1] }));
  const segments: string[] = [];
  let fragment: string[] = [];
  const flush = () => { if (fragment.length > 1) segments.push(`M${fragment.join(" L")}`); fragment = []; };
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    const previous = points[index - 1];
    if (point.x <= 735) {
      if (previous && previous.x > 735) fragment.push(`735,${(previous.y + (point.y - previous.y) * ((previous.x - 735) / (previous.x - point.x))).toFixed(1)}`);
      fragment.push(`${point.x},${point.y}`);
    } else {
      if (previous && previous.x <= 735) fragment.push(`735,${(previous.y + (point.y - previous.y) * ((735 - previous.x) / (point.x - previous.x))).toFixed(1)}`);
      flush();
    }
  }
  flush();
  return segments;
});
const terrainBands: [string, string][] = [
  ["#dcefe9", "winterfell karhold castle-black the-stony-shore white-harbor widows-watch"],
  ["#9bc9af", "greywater-watch moat-cailin flints-finger seagard the-twins riverrun harrenhal"],
  ["#a6bd79", "highgarden the-reach kingswood dornish-marches oldtown three-towers the-arbor blackwater kings-landing storms-end"],
  ["#e7b46b", "sunspear starfall yronwood salt-shore princes-pass the-boneway"],
  ["#d7bd84", "lannisport the-eyrie the-mountains-of-the-moon the-fingers stoney-sept searoad-marches pyke crackclaw-point dragonstone"],
];
const terrain = (id: string) => terrainBands.find(([, ids]) => ids.split(" ").includes(id))?.[0] ?? "#c7c298";
const seaLines = (name: string, limit = 11) => {
  const lines: string[] = [];
  for (const word of name.split(/\s+/)) {
    const last = lines.length - 1;
    if (last >= 0 && `${lines[last]} ${word}`.length <= limit) lines[last] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
};

function drawCastle(ctx: MapContext, x: number, y: number, stronghold: boolean) {
  ctx.save();
  ctx.translate(x, y);
  const s = stronghold ? 1 : 0.82;
  ctx.scale(s, s);
  ctx.fillStyle = "#e5dcc3";
  ctx.strokeStyle = "#3d362b";
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.rect(-13, -11, 26, 24);
  ctx.rect(-19, -19, 8, 14);
  ctx.rect(-4, -22, 8, 17);
  ctx.rect(11, -19, 8, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#574a3f";
  ctx.fillRect(-3, 3, 6, 10);
  ctx.restore();
}

function drawPort(ctx: MapContext, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#143a68";
  ctx.strokeStyle = "#efc873";
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "#fffaf0"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.moveTo(-5, -3); ctx.lineTo(5, -3);
  ctx.arc(0, 2, 7, Math.PI, 0, false); ctx.moveTo(-7, 2); ctx.lineTo(-7, 6); ctx.moveTo(7, 2); ctx.lineTo(7, 6);
  ctx.stroke();
  ctx.restore();
}

function drawResource(ctx: MapContext, kind: "barrel" | "crown", x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = "round";
  if (kind === "barrel") {
    ctx.fillStyle = "#b87d3d"; ctx.strokeStyle = "#50341e"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(8.5, 3, 6.3, 2.4, 0, 0, Math.PI * 2); ctx.moveTo(2.2, 3); ctx.quadraticCurveTo(-1, 11, 2.5, 18); ctx.quadraticCurveTo(8.5, 21, 14.5, 18); ctx.quadraticCurveTo(18, 11, 14.8, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#d9c5a0"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(1, 8); ctx.quadraticCurveTo(8.5, 10, 16, 8); ctx.moveTo(1.5, 14); ctx.quadraticCurveTo(8.5, 16, 15.5, 14); ctx.stroke();
  } else {
    ctx.fillStyle = "#efc25c"; ctx.strokeStyle = "#533b21"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(1, 4); ctx.lineTo(6, 8); ctx.lineTo(10, 1); ctx.lineTo(14, 8); ctx.lineTo(19, 4); ctx.lineTo(16, 17); ctx.lineTo(4, 17); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillRect(4, 18, 12, 3); ctx.strokeRect(4, 18, 12, 3);
  }
  ctx.restore();
}

/** Paints the static board once into a cached canvas bitmap; camera frames only transform that bitmap. */
export function drawStaticMapCanvas(context: MapContext, language: Lang, makePath: MapPath = (data) => new Path2D(data), reliefImage?: CanvasImageSource, owners: Record<string, string> = {}, ownerColors: Record<string, string> = {}) {
  context.clearRect(0, 0, 800, 1400);
  context.fillStyle = "#5796ad";
  context.fillRect(0, 0, 800, 1400);
  context.lineJoin = "round";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.setLineDash([9, 8]);
  context.strokeStyle = "#d2ebff";
  context.lineWidth = 2.2;
  for (const d of internalNavalBorders) context.stroke(makePath(d));
  context.setLineDash([]);

  const lands = mapData.filter((region) => region.type === "land");
  for (const region of lands) {
    const path = makePath(geo[region.id].d);
    context.fillStyle = terrain(region.id);
    context.fill(path);
    context.strokeStyle = "#e8efd9";
    context.lineWidth = 7;
    context.stroke(path);
    if (reliefImage) {
      context.save();
      context.clip(path);
      context.drawImage(reliefImage, -10, -10, 770, 1400);
      context.restore();
    }
    const houseColor = ownerColors[owners[region.id]];
    if (houseColor) {
      context.save();
      context.fillStyle = houseColor;
      context.globalAlpha = 0.14;
      context.fill(path);
      context.globalAlpha = 0.52;
      context.strokeStyle = houseColor;
      context.lineWidth = 2;
      context.stroke(path);
      context.restore();
    }
  }
  const seas = mapData.filter((region) => region.type === "sea");
  context.setLineDash([9, 8]);
  context.strokeStyle = "#d2ebff";
  context.lineWidth = 2.2;
  for (const region of seas) context.stroke(makePath(geo[region.id].d));
  context.setLineDash([]);

  for (const region of lands) {
    const path = makePath(geo[region.id].d);
    context.strokeStyle = "#333d33"; context.lineWidth = 3.8; context.stroke(path);
    context.strokeStyle = "#f6edd3"; context.lineWidth = 1.4; context.stroke(path);
  }

  for (const region of mapData) {
    const p = geo[region.id];
    const name = areaName(language, region);
    const center = region.visualCenter ?? { x: p.x, y: p.y };
    const x = p.labelX ?? center.x;
    const y = center.y - 38;
    const size = region.type === "sea" ? 11.5 : region.type === "port" ? 9 : 21;
    const family = region.type === "sea" ? "Rubik, Arial, sans-serif" : "Frank Ruhl Libre, Rubik, serif";
    context.font = `900 ${size}px ${family}`;
    context.fillStyle = region.type === "sea" ? "#bae6fd" : "#fff8e7";
    context.strokeStyle = "#0f172a";
    context.lineWidth = 3.5;
    context.lineJoin = "round";
    const lines = region.type === "sea" ? seaLines(name) : [name];
    const firstY = y - ((lines.length - 1) * size * 0.55);
    lines.forEach((line, index) => {
      const lineY = firstY + index * size * 1.1;
      context.strokeText(line, x, lineY);
      context.fillText(line, x, lineY);
    });
  }

  for (const region of mapData) {
    const p = geo[region.id];
    const center = region.visualCenter ?? { x: p.x, y: p.y };
    if (region.type === "port") drawPort(context, center.x, center.y);
    if (region.type === "land" && region.castleType !== "none") drawCastle(context, center.x, center.y - 74, region.castleType === "stronghold");
    if (region.type === "land") {
      const resources = [
        ...Array(region.supplyBarrels ?? 0).fill("barrel" as const),
        ...Array(region.powerCrowns ?? 0).fill("crown" as const),
      ];
      const startX = center.x - resources.length * 8.5;
      resources.forEach((kind, index) => drawResource(context, kind, startX + index * 17, center.y + 70));
    }
  }
  return { territoryCount: mapData.length, landCount: lands.length, seaCount: seas.length, labelCount: mapData.length };
}
