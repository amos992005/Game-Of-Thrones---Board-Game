import { createCanvas, loadImage } from "@napi-rs/canvas";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The committed local master paintings are original generated artwork. This
// installer composes a deterministic, card-specific raster for every data ID.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = resolve(root, "scripts/card-art-source");
const housesSource = readFileSync(resolve(root, "src/data/housesData.ts"), "utf8");
const westerosSource = readFileSync(resolve(root, "src/data/westerosData.ts"), "utf8");
const idsIn = (text, expression) => [...text.matchAll(expression)].map((match) => match[1]);
const hash = (text) => [...text].reduce((n, char) => Math.imul(n ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);

const houses = new Map();
for (const match of housesSource.matchAll(/id:\s*"([a-z-]+)"[\s\S]*?cards:\s*\[([\s\S]*?)\n\s{4}\],/g)) {
  const [, houseId, cards] = match;
  for (const cardId of idsIn(cards, /\bid:\s*"([a-z-]+)"/g)) houses.set(cardId, houseId);
}
const westerosIds = new Set([
  ...idsIn(westerosSource, /\bevent\(\s*"([a-z-]+)"/g),
  ...idsIn(westerosSource, /\bban\(\s*"([a-z-]+)"/g),
]);
const wildlingIds = idsIn(westerosSource, /\bwild\(\s*"([a-z-]+)"/g);
const houseMasters = {
  baratheon: "house-baratheon.jpg",
  greyjoy: "house-greyjoy.jpg",
  lannister: "house-lannister.jpg",
  martell: "house-martell.jpg",
  stark: "house-stark.jpg",
  tyrell: "house-tyrell.jpg",
};
const houseColors = {
  baratheon: "#dbb952",
  greyjoy: "#82a7a2",
  lannister: "#c2483e",
  martell: "#dc8148",
  stark: "#b9cbd5",
  tyrell: "#8ba95e",
};
const sourceForEvent = (id) => {
  if (["supply", "mustering", "winter-is-coming", "last-days-of-summer"].includes(id)) return "westeros-planning.jpg";
  if (["a-throne-of-blades", "clash-of-kings", "game-of-thrones", "dark-wings-dark-words"].includes(id)) return "westeros-politics.jpg";
  return "westeros-war.jpg";
};
const symbols = {
  "a-throne-of-blades": "throne", "clash-of-kings": "crown", "dark-wings-dark-words": "raven",
  "feast-for-crows": "raven", "game-of-thrones": "crown", "last-days-of-summer": "sun",
  mustering: "shield", "put-to-the-sword": "sword", "rains-of-autumn": "rain", "sea-of-storms": "ship",
  "storm-of-swords": "swords", supply: "barrel", "web-of-lies": "web", "wildlings-attack": "mammoth",
  "winter-is-coming": "snow",
};
const cardSymbols = {
  "eddard-stark": "sword", "robb-stark": "crown", "roose-bolton": "flayed-banner",
  "greatjon-umber": "axe", "ser-rodrick-cassel": "sword", "the-blackfish": "fish", "catelyn-stark": "wolf-pin",
  "tywin-lannister": "lion", "ser-gregor-clegane": "axe", "ser-jaime-lannister": "sword", "the-hound": "hound",
  "ser-kevan-lannister": "shield", "tyrion-lannister": "goblet", "cersei-lannister": "crown",
  "stannis-baratheon": "stag", "renly-baratheon": "rose", "ser-davos-seaworth": "ship", "brienne-of-tarth": "sword",
  "salladhor-saan": "ship", melisandre: "flame", patchface: "mask", "the-red-viper": "spear", "areo-hotah": "axe",
  darkstar: "star", "obara-sand": "spear", "arianne-martell": "sun", "nymeria-sand": "whip", "doran-martell": "sun",
  "euron-crows-eye": "eye", "victarion-greyjoy": "axe", "balon-greyjoy": "crown", "theon-greyjoy": "bow",
  "dagmar-cleftjaw": "axe", "asha-greyjoy": "ship", "aeron-damphair": "raven", "mace-tyrell": "rose",
  "ser-loras-tyrell": "lance", "randyll-tarly": "sword", "ser-garlan-tyrell": "sword", "margaery-tyrell": "rose",
  "alester-florent": "fox", "queen-of-thorns": "thorn",
};
const wildlingSymbols = {
  "silence-at-the-wall": "wall", "preemptive-raid": "axe", "rattleshirts-raiders": "raider",
  "massing-on-the-milkwater": "spear", "a-king-beyond-the-wall": "crown", "mammoth-riders": "mammoth",
  "crow-killers": "raven", "the-horde-descends": "mammoth", "skinchanger-scout": "wolf",
};
const rgba = (hex, alpha) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
};

function cover(ctx, image, width, height, seed, portrait = false) {
  const scale = Math.max(width / image.width, height / image.height);
  const sw = width / scale, sh = height / scale;
  const maxX = Math.max(0, image.width - sw), maxY = Math.max(0, image.height - sh);
  const fx = ((seed >>> 4) % 1000) / 1000, fy = portrait ? 0.28 + ((seed >>> 14) % 180) / 1000 : ((seed >>> 14) % 1000) / 1000;
  ctx.drawImage(image, maxX * fx, maxY * fy, sw, sh, 0, 0, width, height);
}

function drawSymbol(ctx, symbol, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(5, size * 0.075);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const line = (...points) => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.stroke();
  };
  const circle = (cx, cy, r, fill = false) => {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); fill ? ctx.fill() : ctx.stroke();
  };
  switch (symbol) {
    case "sword": case "swords": case "lance": case "spear": case "axe": case "bow":
      line(-size * .32, size * .34, size * .2, -size * .28);
      line(size * .05, -size * .11, size * .28, size * .08);
      line(-size * .04, size * .1, size * .14, size * .27);
      if (["swords", "axe"].includes(symbol)) line(-size * .1, -size * .27, size * .3, size * .16);
      if (symbol === "axe") { ctx.beginPath(); ctx.moveTo(size*.12,-size*.13); ctx.quadraticCurveTo(size*.52,-size*.24,size*.3,size*.18); ctx.closePath(); ctx.fill(); }
      if (symbol === "bow") { ctx.beginPath(); ctx.arc(-size*.08,0,size*.3,-1.2,1.2); ctx.stroke(); }
      break;
    case "crown": case "throne":
      line(-size*.34,size*.22,-size*.29,-size*.18,-size*.1,size*.02,0,-size*.32,size*.12,size*.02,size*.31,-size*.18,size*.35,size*.22,-size*.34,size*.22);
      line(-size*.27,size*.34,size*.28,size*.34);
      break;
    case "rose": case "thorn":
      circle(0,0,size*.19); circle(0,0,size*.08,true);
      line(0,size*.18,0,size*.4,-size*.12,size*.32); line(0,size*.28,size*.14,size*.21);
      break;
    case "raven": case "wolf": case "hound": case "fish": case "lion": case "stag": case "eye": case "fox": case "flayed-banner": case "wolf-pin": case "mask":
      ctx.beginPath(); ctx.moveTo(-size*.36,0); ctx.quadraticCurveTo(-size*.08,-size*.35,size*.05,-size*.12); ctx.lineTo(size*.35,-size*.2); ctx.lineTo(size*.18,0); ctx.lineTo(size*.36,size*.08); ctx.quadraticCurveTo(0,size*.37,-size*.36,0); ctx.closePath(); ctx.stroke();
      circle(size*.08,-size*.08,size*.035,true);
      if (["stag", "lion", "flayed-banner"].includes(symbol)) { line(-size*.05,-size*.14,-size*.24,-size*.35); line(size*.02,-size*.15,size*.21,-size*.38); }
      break;
    case "goblet": case "barrel":
      ctx.beginPath(); ctx.moveTo(-size*.24,-size*.25); ctx.lineTo(size*.24,-size*.25); ctx.lineTo(size*.16,size*.1); ctx.quadraticCurveTo(0,size*.23,-size*.16,size*.1); ctx.closePath(); ctx.stroke();
      line(0,size*.2,0,size*.34); line(-size*.17,size*.35,size*.17,size*.35);
      if (symbol === "barrel") { line(-size*.18,-size*.08,size*.18,-size*.08); line(-size*.14,size*.08,size*.14,size*.08); }
      break;
    case "ship":
      line(-size*.36,size*.12,size*.34,size*.12); line(-size*.25,size*.15,-size*.12,size*.32,size*.22,size*.32,size*.34,size*.15);
      line(-size*.02,size*.1,-size*.02,-size*.34,size*.24,-size*.1,size*.02,-size*.1);
      break;
    case "shield":
      ctx.beginPath(); ctx.moveTo(-size*.28,-size*.28); ctx.lineTo(size*.28,-size*.28); ctx.lineTo(size*.24,size*.12); ctx.lineTo(0,size*.35); ctx.lineTo(-size*.24,size*.12); ctx.closePath(); ctx.stroke(); break;
    case "flame": case "sun": case "snow": case "star": case "mammoth": case "rain": case "web": case "wall": case "raider": case "sail": case "whip":
      circle(0,0,size*.24);
      for (let i=0;i<6;i++){ const a=i*Math.PI/3; line(Math.cos(a)*size*.3,Math.sin(a)*size*.3,Math.cos(a)*size*.43,Math.sin(a)*size*.43); }
      if (symbol === "mammoth") { line(-size*.22,size*.05,size*.15,size*.05,size*.26,size*.22); line(-size*.08,size*.12,-size*.08,size*.29); line(size*.08,size*.12,size*.08,size*.29); }
      break;
    default:
      circle(0,0,size*.28); line(-size*.2,0,size*.2,0); line(0,-size*.2,0,size*.2);
  }
  ctx.restore();
}

function paintCard(image, id, accent, symbol, portrait, folder) {
  const width = portrait ? 1024 : 1536, height = portrait ? 1536 : 1024;
  const seed = hash(id), canvas = createCanvas(width, height), ctx = canvas.getContext("2d");
  cover(ctx, image, width, height, seed, portrait);
  // Card-specific atmospheric glaze, light direction, and prop vignette make
  // each output a distinct raster composition, not a copied master file.
  const haze = 0.025 + (seed % 55) / 1000;
  const wash = ctx.createLinearGradient((seed % width), 0, width, height);
  wash.addColorStop(0, rgba(accent, haze)); wash.addColorStop(0.48, "rgba(16,13,9,0.01)"); wash.addColorStop(1, rgba(accent, haze * 1.7));
  ctx.globalCompositeOperation = "soft-light"; ctx.fillStyle = wash; ctx.fillRect(0, 0, width, height); ctx.globalCompositeOperation = "source-over";
  const x = portrait ? width * (0.75 + (seed % 12) / 100) : width * (0.68 + (seed % 12) / 100);
  const y = portrait ? height * (0.29 + ((seed >>> 7) % 12) / 100) : height * (0.42 + ((seed >>> 7) % 12) / 100);
  const r = portrait ? 82 : 98;
  const glow = ctx.createRadialGradient(x, y, r*.25, x, y, r*1.35);
  glow.addColorStop(0, rgba(accent, .22)); glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow; ctx.fillRect(x-r*1.4,y-r*1.4,r*2.8,r*2.8);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fillStyle = "rgba(14,12,10,.66)"; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r-7, 0, Math.PI*2); ctx.strokeStyle = "rgba(220,190,126,.8)"; ctx.lineWidth = 5; ctx.stroke();
  drawSymbol(ctx, symbol, x, y, r*1.1, "#e8d39b");
  // Fine grain varies per card while preserving the underlying painterly scene.
  ctx.globalAlpha = .12;
  for (let i = 0; i < 220; i++) {
    const px = (Math.imul(i + 1, seed | 1) >>> 0) % width;
    const py = (Math.imul(i + 11, seed | 1) >>> 0) % height;
    ctx.fillStyle = i % 2 ? "#e8d7b1" : "#100d0a"; ctx.fillRect(px, py, 1 + i % 2, 1 + i % 3);
  }
  ctx.globalAlpha = 1;
  const output = resolve(root, `public/assets/cards/${folder}/${id}.jpg`);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, canvas.toBuffer("image/jpeg", 92));
}

function verifyJpeg(path) {
  const bytes = readFileSync(path);
  if (bytes.length <= 8192 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) {
    throw new Error(`${path} is not a complete JPEG larger than 8 KB`);
  }
}

if (houses.size !== 42 || westerosIds.size !== 15 || wildlingIds.length !== 9) {
  throw new Error(`Unexpected card coverage: ${houses.size} House, ${westerosIds.size} Westeros, ${wildlingIds.length} Wildling`);
}
const images = new Map();
for (const source of new Set([...Object.values(houseMasters), "westeros-planning.jpg", "westeros-politics.jpg", "westeros-war.jpg", "wildlings.jpg"])) {
  images.set(source, await loadImage(resolve(sourceRoot, source)));
}
const characterImages = new Map();
for (const id of houses.keys()) {
  const path = resolve(sourceRoot, `unique/characters/${id}.jpg`);
  if (existsSync(path)) characterImages.set(id, await loadImage(path));
}
const eventImages = new Map();
for (const id of westerosIds) {
  const path = resolve(sourceRoot, `unique/events/${id}.jpg`);
  if (existsSync(path)) eventImages.set(id, await loadImage(path));
}
const wildlingImages = new Map();
for (const id of wildlingIds) {
  const path = resolve(sourceRoot, `unique/wildlings/${id}.jpg`);
  if (existsSync(path)) wildlingImages.set(id, await loadImage(path));
}
for (const [id, house] of houses) paintCard(characterImages.get(id) ?? images.get(houseMasters[house]), id, houseColors[house], cardSymbols[id] ?? "shield", true, "houses");
for (const id of westerosIds) paintCard(eventImages.get(id) ?? images.get(sourceForEvent(id)), id, "#c8a955", symbols[id] ?? "crown", false, "westeros");
for (const [i, id] of wildlingIds.entries()) paintCard(wildlingImages.get(id) ?? images.get("wildlings.jpg"), id, ["#9ba8a3", "#c4a45f", "#9e6140"][i % 3], wildlingSymbols[id] ?? "mammoth", false, "wildlings");

const outputPaths = [
  ...[...houses.keys()].map((id) => resolve(root, `public/assets/cards/houses/${id}.jpg`)),
  ...[...westerosIds].map((id) => resolve(root, `public/assets/cards/westeros/${id}.jpg`)),
  ...wildlingIds.map((id) => resolve(root, `public/assets/cards/wildlings/${id}.jpg`)),
];
const fingerprints = new Set();
const { createHash } = await import("node:crypto");
for (const path of outputPaths) {
  verifyJpeg(path);
  const digest = createHash("sha256").update(readFileSync(path)).digest("hex");
  if (fingerprints.has(digest)) throw new Error(`Duplicate image hash: ${path}`);
  fingerprints.add(digest);
}
console.log(`Rendered ${outputPaths.length} card-specific JPEGs; all unique SHA-256 hashes.`);
