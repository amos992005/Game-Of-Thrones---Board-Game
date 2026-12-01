import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { housesData } from "../src/data/housesData";
import { westerosDecks, wildlings } from "../src/data/westerosData";
import {
  houseCardArtPath,
  westerosCardArtPath,
  wildlingCardArtPath,
} from "../src/cardArtAssets";

const root = process.cwd();
const allWesteros = [...new Set(Object.values(westerosDecks).flat().map((card) => card.id))];
const cardUrls = [
  ...housesData.flatMap((house) => house.cards.map((card) => houseCardArtPath(card.id))),
  ...allWesteros.map(westerosCardArtPath),
  ...wildlings.map((card) => wildlingCardArtPath(card.id)),
];

function jpegDimensions(bytes: Buffer) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (length < 7) return null;
      return {
        height: bytes.readUInt16BE(offset + 3),
        width: bytes.readUInt16BE(offset + 5),
      };
    }
    offset += length;
  }
  return null;
}

function assertRasterAsset(publicUrl: string) {
  const path = join(root, "public", publicUrl.replace(/^\//, ""));
  assert.ok(statSync(path).isFile(), `Missing card art: ${publicUrl}`);
  const bytes = readFileSync(path);
  assert.ok(bytes.length > 8 * 1024, `Card art must exceed 8 KB: ${publicUrl}`);
  assert.equal(bytes.subarray(0, 3).toString("hex"), "ffd8ff", `Invalid JPEG signature: ${publicUrl}`);
  const dimensions = jpegDimensions(bytes);
  assert.ok(dimensions && dimensions.width > 0 && dimensions.height > 0, `Invalid JPEG dimensions/header: ${publicUrl}`);
  if (publicUrl.includes("/houses/")) {
    assert.ok(dimensions.height > dimensions.width, `House illustration should be portrait-oriented: ${publicUrl}`);
  } else {
    assert.ok(dimensions.width > dimensions.height, `Event illustration should be landscape-oriented: ${publicUrl}`);
  }
  assert.equal(bytes.subarray(-2).toString("hex"), "ffd9", `Truncated JPEG: ${publicUrl}`);
  assert.ok(!bytes.toString("ascii", 0, 128).toLowerCase().includes("<html"), `HTML response saved as art: ${publicUrl}`);
  return createHash("sha256").update(bytes).digest("hex");
}

test("all 42 House cards resolve to valid local raster art", () => {
  const cards = housesData.flatMap((house) => house.cards);
  assert.equal(cards.length, 42);
  for (const card of cards) assertRasterAsset(houseCardArtPath(card.id));
});

test("every Westeros event type resolves to valid local raster art", () => {
  assert.ok(allWesteros.length > 0);
  for (const id of allWesteros) assertRasterAsset(westerosCardArtPath(id));
});

test("all nine Wildling cards resolve to valid local raster art", () => {
  assert.equal(wildlings.length, 9);
  for (const card of wildlings) assertRasterAsset(wildlingCardArtPath(card.id));
});

test("all 66 card images have unique SHA-256 hashes", () => {
  const hashes = cardUrls.map(assertRasterAsset);
  assert.equal(cardUrls.length, 66);
  assert.equal(new Set(hashes).size, 66, "Card art contains duplicate file content");
});

test("center-crop RGB histograms distinguish all 66 card images", async () => {
  const bins = 8;
  const histograms: number[][] = [];
  for (const url of cardUrls) {
    const image = await loadImage(join(root, "public", url.replace(/^\//, "")));
    const canvas = createCanvas(32, 32);
    const context = canvas.getContext("2d");
    const sw = image.width * 0.55;
    const sh = image.height * 0.55;
    context.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 0, 0, 32, 32);
    const pixels = context.getImageData(0, 0, 32, 32).data;
    const histogram = Array(bins * 3).fill(0);
    for (let i = 0; i < pixels.length; i += 4)
      for (let channel = 0; channel < 3; channel++)
        histogram[channel * bins + Math.min(bins - 1, Math.floor(pixels[i + channel] * bins / 256))]++;
    histograms.push(histogram.map((value) => value / (32 * 32)));
  }
  let closest = { distance: Infinity, pair: "" };
  for (let i = 0; i < histograms.length; i++) {
    for (let j = i + 1; j < histograms.length; j++) {
      const distance = histograms[i].reduce((sum, value, k) => sum + Math.abs(value - histograms[j][k]), 0) / 2;
      if (distance < closest.distance) closest = { distance, pair: `${cardUrls[i]} ↔ ${cardUrls[j]}` };
    }
  }
  assert.ok(closest.distance > 0.001, `Near-identical center color histograms: ${closest.pair} (distance ${closest.distance})`);
});
