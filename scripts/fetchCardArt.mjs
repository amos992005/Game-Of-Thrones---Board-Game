import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = resolve(root, "public/assets/cards/art-source");
const houseSource = readFileSync(resolve(root, "src/data/housesData.ts"), "utf8");
const westerosSource = readFileSync(resolve(root, "src/data/westerosData.ts"), "utf8");
const idsIn = (text, expression) => [...text.matchAll(expression)].map((match) => match[1]);

const houses = new Map();
for (const match of houseSource.matchAll(/id:\s*"([a-z-]+)"[\s\S]*?cards:\s*\[([\s\S]*?)\n\s{4}\],/g)) {
  const [, houseId, cards] = match;
  const houseCardIds = idsIn(cards, /\bid:\s*"([a-z-]+)"/g);
  for (const cardId of houseCardIds) houses.set(cardId, houseId);
}
const westerosIds = new Set([
  ...idsIn(westerosSource, /\bevent\(\s*"([a-z-]+)"/g),
  ...idsIn(westerosSource, /\bban\(\s*"([a-z-]+)"/g),
]);
const wildlingIds = idsIn(westerosSource, /\bwild\(\s*"([a-z-]+)"/g);

const houseArt = new Map([
  ["baratheon", "house-baratheon.jpg"],
  ["greyjoy", "house-greyjoy.jpg"],
  ["lannister", "house-lannister.jpg"],
  ["martell", "house-martell.jpg"],
  ["stark", "house-stark.jpg"],
  ["tyrell", "house-tyrell.jpg"],
]);
const planningEvents = new Set([
  "supply",
  "mustering",
  "winter-is-coming",
  "last-days-of-summer",
]);
const politicalEvents = new Set([
  "a-throne-of-blades",
  "clash-of-kings",
  "game-of-thrones",
  "dark-wings-dark-words",
]);
const eventArt = (id) =>
  planningEvents.has(id)
    ? "westeros-planning.jpg"
    : politicalEvents.has(id)
      ? "westeros-politics.jpg"
      : "westeros-war.jpg";

function verifyJpeg(path) {
  const bytes = readFileSync(path);
  if (bytes.length <= 8192) throw new Error(`${path} is not larger than 8 KB`);
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new Error(`${path} is not a JPEG image (invalid signature)`);
  }
  if (bytes.toString("ascii", 0, 32).includes("<html")) {
    throw new Error(`${path} appears to contain an HTML error page`);
  }
}

function install(sourceName, outputPath) {
  const sourcePath = resolve(sourceRoot, sourceName);
  verifyJpeg(sourcePath);
  const destination = resolve(root, outputPath);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(sourcePath, destination);
  verifyJpeg(destination);
  return statSync(destination).size;
}

if (houses.size !== 42) {
  throw new Error(`Expected 42 House cards in housesData.ts, found ${houses.size}`);
}
if (westerosIds.size === 0 || wildlingIds.length !== 9) {
  throw new Error(`Unexpected event/wildling coverage: ${westerosIds.size}/${wildlingIds.length}`);
}

let count = 0;
for (const [cardId, houseId] of houses) {
  const sourceName = houseArt.get(houseId);
  if (!sourceName) throw new Error(`No source artwork configured for ${houseId}`);
  install(sourceName, `public/assets/cards/houses/${cardId}.jpg`);
  count++;
}
for (const cardId of westerosIds) {
  install(eventArt(cardId), `public/assets/cards/westeros/${cardId}.jpg`);
  count++;
}
for (const cardId of wildlingIds) {
  install("wildlings.jpg", `public/assets/cards/wildlings/${cardId}.jpg`);
  count++;
}
console.log(`Installed and verified ${count} local JPEG card illustrations.`);
