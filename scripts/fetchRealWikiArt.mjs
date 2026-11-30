import { createCanvas, loadImage } from "@napi-rs/canvas";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Run this in an environment permitted to contact AWOIAF and Wikimedia Commons.
// The current Arena sandbox network policy does not allow those hosts, so this
// script is intentionally not executed by the coding agent in that sandbox.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = resolve(ROOT, "scripts/card-art-source/unique");
const UA = "Mozilla/5.0 (compatible; WesterosCardArtFetcher/1.0; +https://github.com/amos992005/Game-Of-Thrones---Board-Game)";
const AWOIAF = "https://awoiaf.westeros.org/api.php";
const COMMONS = "https://commons.wikimedia.org/w/api.php";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const characters = [
  ["eddard-stark", "Eddard Stark"], ["robb-stark", "Robb Stark"],
  ["roose-bolton", "Roose Bolton"], ["greatjon-umber", "Jon Umber (Greatjon)"],
  ["ser-rodrick-cassel", "Rodrik Cassel"], ["the-blackfish", "Brynden Tully"],
  ["catelyn-stark", "Catelyn Stark"], ["tywin-lannister", "Tywin Lannister"],
  ["ser-gregor-clegane", "Gregor Clegane"], ["the-hound", "Sandor Clegane"],
  ["ser-jaime-lannister", "Jaime Lannister"], ["tyrion-lannister", "Tyrion Lannister"],
  ["ser-kevan-lannister", "Kevan Lannister"], ["cersei-lannister", "Cersei Lannister"],
  ["stannis-baratheon", "Stannis Baratheon"], ["renly-baratheon", "Renly Baratheon"],
  ["ser-davos-seaworth", "Davos Seaworth"], ["brienne-of-tarth", "Brienne of Tarth"],
  ["melisandre", "Melisandre"], ["salladhor-saan", "Salladhor Saan"], ["patchface", "Patchface"],
  ["balon-greyjoy", "Balon Greyjoy"], ["euron-crows-eye", "Euron Greyjoy"],
  ["victarion-greyjoy", "Victarion Greyjoy"], ["theon-greyjoy", "Theon Greyjoy"],
  ["asha-greyjoy", "Asha Greyjoy"], ["dagmar-cleftjaw", "Dagmer"], ["aeron-damphair", "Aeron Greyjoy"],
  ["mace-tyrell", "Mace Tyrell"], ["ser-loras-tyrell", "Loras Tyrell"],
  ["ser-garlan-tyrell", "Garlan Tyrell"], ["randyll-tarly", "Randyll Tarly"],
  ["alester-florent", "Alester Florent"], ["margaery-tyrell", "Margaery Tyrell"],
  ["queen-of-thorns", "Olenna Redwyne"], ["the-red-viper", "Oberyn Martell"],
  ["areo-hotah", "Areo Hotah"], ["obara-sand", "Obara Sand"], ["darkstar", "Gerold Dayne"],
  ["nymeria-sand", "Nymeria Sand"], ["arianne-martell", "Arianne Martell"],
  ["doran-martell", "Doran Martell"],
];

const events = [
  ["supply", "medieval supply wagons barrels castle painting"],
  ["mustering", "medieval army mustering castle painting"],
  ["a-throne-of-blades", "iron throne swords medieval painting"],
  ["winter-is-coming", "snowy medieval castle winter painting"],
  ["last-days-of-summer", "medieval summer harvest landscape painting"],
  ["clash-of-kings", "medieval kings battle clash painting"],
  ["game-of-thrones", "medieval crown royal court painting"],
  ["dark-wings-dark-words", "medieval black raven messenger painting"],
  ["wildlings-attack", "medieval barbarian army attack snowy painting"],
  ["put-to-the-sword", "medieval knights swords battle painting"],
  ["sea-of-storms", "medieval sailing ship storm sea painting"],
  ["rains-of-autumn", "medieval autumn rain landscape painting"],
  ["feast-for-crows", "medieval feast ravens painting"],
  ["web-of-lies", "medieval court intrigue candlelight painting"],
  ["storm-of-swords", "medieval sword battle storm painting"],
];
const wildlings = [
  ["silence-at-the-wall", "snowy medieval wall night watch painting"],
  ["preemptive-raid", "medieval raiders ambush snowy forest painting"],
  ["rattleshirts-raiders", "medieval barbarian raiders fur armor painting"],
  ["massing-on-the-milkwater", "medieval wildling host frozen river painting"],
  ["a-king-beyond-the-wall", "medieval barbarian king snow crown painting"],
  ["mammoth-riders", "mammoth riders snowy medieval battle painting"],
  ["crow-killers", "medieval crows ravens battlefield painting"],
  ["the-horde-descends", "mammoth cavalry descending snowy mountain painting"],
  ["skinchanger-scout", "wolf scout snowy medieval forest painting"],
];

async function json(url) {
  const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!response.ok) throw new Error(`API ${response.status} for ${url}`);
  return response.json();
}
function apiUrl(base, params) {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url;
}
async function awoiafCandidates(title) {
  const pageData = await json(apiUrl(AWOIAF, {
    action: "query", prop: "pageimages", piprop: "original|thumbnail", pithumbsize: "700",
    format: "json", redirects: "1", titles: title,
  }));
  const page = Object.values(pageData.query?.pages ?? {})[0];
  const image = page?.original?.source ?? page?.thumbnail?.source;
  if (image) return [{ url: image, source: `AWOIAF: ${page.title}`, license: "See article/image credits" }];

  const listed = await json(apiUrl(AWOIAF, {
    action: "query", titles: title, prop: "images", imlimit: "max", format: "json", redirects: "1",
  }));
  const files = Object.values(listed.query?.pages ?? {})[0]?.images ?? [];
  const candidates = files.filter(({ title: name }) => /\.(jpe?g|png|webp)$/i.test(name ?? ""));
  const urls = [];
  for (const file of candidates) {
    const detail = await json(apiUrl(AWOIAF, {
      action: "query", titles: file.title, prop: "imageinfo", iiprop: "url", iiurlwidth: "700", format: "json",
    }));
    const info = Object.values(detail.query?.pages ?? {})[0]?.imageinfo?.[0];
    const url = info?.thumburl ?? info?.url;
    if (url) urls.push({ url, source: `AWOIAF file ${file.title}`, license: "See article/image credits" });
  }
  return urls;
}
async function commonsCandidates(search) {
  const result = await json(apiUrl(COMMONS, {
    action: "query", generator: "search", gsrsearch: `filetype:bitmap ${search}`,
    gsrnamespace: "6", gsrfilter: "local", gsrlimit: "5", prop: "imageinfo",
    iiprop: "url|extmetadata", iiurlwidth: "700", format: "json",
  }));
  return Object.values(result.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((page) => {
      const info = page.imageinfo?.[0];
      return info?.thumburl || info?.url ? {
        url: info.thumburl ?? info.url,
        source: `Wikimedia Commons: ${page.title}`,
        license: info.extmetadata?.LicenseShortName?.value ?? "Unknown; review before redistribution",
        licenseUrl: info.extmetadata?.LicenseUrl?.value ?? "",
      } : null;
    }).filter(Boolean);
}

async function saveJpeg(candidate, destination) {
  const response = await fetch(candidate.url, { headers: { "User-Agent": UA, Accept: "image/avif,image/webp,image/png,image/jpeg,*/*" } });
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !type.toLowerCase().startsWith("image/")) throw new Error(`Not an image response (${response.status}, ${type})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 8192) throw new Error("Image download is smaller than 8 KB");
  const image = await loadImage(bytes);
  const portrait = image.height >= image.width;
  const width = portrait ? 1024 : 1536;
  const height = portrait ? 1536 : 1024;
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  const scale = Math.max(width / image.width, height / image.height);
  const sw = width / scale, sh = height / scale;
  context.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 0, 0, width, height);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, canvas.toBuffer("image/jpeg", 92));
}

const manifest = {};
const usedUrls = new Set();
function localFallback(kind, id) {
  const uniquePath = resolve(SOURCES, `${kind}/${id}.jpg`);
  if (existsSync(uniquePath)) return { source: "Existing per-card generated artwork (API unavailable or no candidate)", path: uniquePath.replace(`${ROOT}/`, "") };
  if (kind === "characters") {
    const houseByCharacter = {
      "stannis-baratheon": "house-baratheon.jpg", "renly-baratheon": "house-baratheon.jpg", "ser-davos-seaworth": "house-baratheon.jpg", "brienne-of-tarth": "house-baratheon.jpg", "salladhor-saan": "house-baratheon.jpg", melisandre: "house-baratheon.jpg", patchface: "house-baratheon.jpg",
      "tywin-lannister": "house-lannister.jpg", "ser-gregor-clegane": "house-lannister.jpg", "ser-jaime-lannister": "house-lannister.jpg", "the-hound": "house-lannister.jpg", "ser-kevan-lannister": "house-lannister.jpg", "tyrion-lannister": "house-lannister.jpg", "cersei-lannister": "house-lannister.jpg",
      "eddard-stark": "house-stark.jpg", "robb-stark": "house-stark.jpg", "roose-bolton": "house-stark.jpg", "greatjon-umber": "house-stark.jpg", "ser-rodrick-cassel": "house-stark.jpg", "the-blackfish": "house-stark.jpg", "catelyn-stark": "house-stark.jpg",
      "balon-greyjoy": "house-greyjoy.jpg", "euron-crows-eye": "house-greyjoy.jpg", "victarion-greyjoy": "house-greyjoy.jpg", "theon-greyjoy": "house-greyjoy.jpg", "asha-greyjoy": "house-greyjoy.jpg", "dagmar-cleftjaw": "house-greyjoy.jpg", "aeron-damphair": "house-greyjoy.jpg",
      "mace-tyrell": "house-tyrell.jpg", "ser-loras-tyrell": "house-tyrell.jpg", "ser-garlan-tyrell": "house-tyrell.jpg", "randyll-tarly": "house-tyrell.jpg", "alester-florent": "house-tyrell.jpg", "margaery-tyrell": "house-tyrell.jpg", "queen-of-thorns": "house-tyrell.jpg",
      "the-red-viper": "house-martell.jpg", "areo-hotah": "house-martell.jpg", "obara-sand": "house-martell.jpg", darkstar: "house-martell.jpg", "nymeria-sand": "house-martell.jpg", "arianne-martell": "house-martell.jpg", "doran-martell": "house-martell.jpg",
    };
    const path = resolve(ROOT, "scripts/card-art-source", houseByCharacter[id] ?? "");
    return { source: `Shared master fallback (${houseByCharacter[id] ?? "unknown character master"})`, path: existsSync(path) ? path.replace(`${ROOT}/`, "") : null };
  }
  let master = "wildlings.jpg";
  if (kind === "events") {
    master = ["supply", "mustering", "winter-is-coming", "last-days-of-summer"].includes(id)
      ? "westeros-planning.jpg"
      : ["a-throne-of-blades", "clash-of-kings", "game-of-thrones", "dark-wings-dark-words"].includes(id)
        ? "westeros-politics.jpg" : "westeros-war.jpg";
  }
  const path = resolve(ROOT, "scripts/card-art-source", master);
  return { source: `Shared master fallback (${master})`, path: existsSync(path) ? path.replace(`${ROOT}/`, "") : null };
}
async function fetchOne(kind, id, candidates) {
  const target = resolve(SOURCES, `${kind}/${id}.jpg`);
  if (!candidates.length) {
    manifest[`${kind}/${id}`] = localFallback(kind, id);
    console.warn(`No external image candidate for ${id}; recorded the artwork currently used as fallback.`);
    return;
  }
  for (const candidate of candidates) {
    if (usedUrls.has(candidate.url)) continue;
    try {
      await saveJpeg(candidate, target);
      usedUrls.add(candidate.url);
      manifest[`${kind}/${id}`] = { source: candidate.source, license: candidate.license, licenseUrl: candidate.licenseUrl ?? "", path: target.replace(`${ROOT}/`, "") };
      return;
    } catch (error) {
      console.warn(`Skipping ${candidate.url}: ${error instanceof Error ? error.message : error}`);
    }
  }
  manifest[`${kind}/${id}`] = { source: "AI/local fallback retained", path: existsSync(target) ? target.replace(`${ROOT}/`, "") : null };
}

const preservePortraits = new Set([
  "eddard-stark", "robb-stark", "roose-bolton", "greatjon-umber", "ser-rodrick-cassel",
  "the-blackfish", "catelyn-stark", "tywin-lannister", "ser-gregor-clegane", "ser-jaime-lannister",
]);
let apiAvailable = true;
for (const [id, title] of characters) {
  if (preservePortraits.has(id)) {
    const path = resolve(SOURCES, `characters/${id}.jpg`);
    manifest[`characters/${id}`] = { source: "Preserved original generated portrait", path: existsSync(path) ? path.replace(`${ROOT}/`, "") : null };
  } else if (apiAvailable) {
    try { await fetchOne("characters", id, await awoiafCandidates(title)); }
    catch (error) { apiAvailable = false; console.warn(`AWOIAF API unavailable: ${error instanceof Error ? error.message : error}`); }
  }
  await wait(150);
}
let commonsAvailable = true;
for (const [id, search] of [...events, ...wildlings]) {
  if (commonsAvailable) {
    try {
      const candidates = await commonsCandidates(search);
      await fetchOne(events.some(([eventId]) => eventId === id) ? "events" : "wildlings", id, candidates);
    } catch (error) {
      commonsAvailable = false;
      console.warn(`Wikimedia Commons API unavailable: ${error instanceof Error ? error.message : error}`);
    }
  }
  await wait(150);
}
for (const [id] of characters) if (!manifest[`characters/${id}`]) manifest[`characters/${id}`] = localFallback("characters", id);
for (const [id] of events) if (!manifest[`events/${id}`]) manifest[`events/${id}`] = localFallback("events", id);
for (const [id] of wildlings) if (!manifest[`wildlings/${id}`]) manifest[`wildlings/${id}`] = localFallback("wildlings", id);
writeFileSync(resolve(SOURCES, "source-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
const apiSources = Object.values(manifest).filter(({ source }) => source.startsWith("AWOIAF:") || source.startsWith("AWOIAF file") || source.startsWith("Wikimedia Commons:")).length;
console.log(`Source manifest records ${Object.keys(manifest).length} card image sources (${apiSources} API-sourced) at ${resolve(SOURCES, "source-manifest.json")}`);
