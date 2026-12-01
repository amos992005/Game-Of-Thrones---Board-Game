import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas, Path2D } from "@napi-rs/canvas";
import geometry from "../data/geometry.json";
import { mapData } from "../data/mapData";
import { layoutTerritoryMarkers, parseTerritoryPolygon, territoryClearance } from "../utils/territoryGeometry";
import { drawStaticMapCanvas } from "../utils/staticMapCanvas";
import type { Lang } from "../i18n";

const shapes = geometry as Record<string, { d: string }>;

test("all 58 territory visual centers and marker extents stay safely inside their polygons", () => {
  assert.equal(mapData.length, 58);
  for (const region of mapData) {
    const center = region.visualCenter!;
    const polygon = parseTerritoryPolygon(shapes[region.id].d);
    const clearance = region.visualClearance!;
    assert.ok(center && clearance > 0, `${region.id} must have an interior anchor`);
    assert.ok(territoryClearance(center, polygon) > 0, `${region.id} visual center must be inside`);
    for (let count = 0; count <= 12; count++) {
      const markers = layoutTerritoryMarkers(clearance, count);
      for (const offset of markers.unitOffsets) {
        assert.ok(Math.hypot(offset.x * markers.scale, offset.y * markers.scale) + 19 * markers.scale < clearance - 1, `${region.id} unit marker outside safe interior`);
      }
      for (const [offset, radius] of [[markers.shieldOffset, 13], [markers.garrisonOffset, 12]] as const) {
        assert.ok(Math.hypot(offset.x * markers.scale, offset.y * markers.scale) + radius * markers.scale < clearance - 1, `${region.id} banner/garrison marker outside safe interior`);
      }
      assert.ok(Math.hypot(-20, -20) * markers.scale + 20 * markers.scale < clearance - 1, `${region.id} order token outside safe interior`);
      assert.ok(markers.actionRadius + markers.actionStroke / 2 < clearance - 1, `${region.id} action ring outside safe interior`);
    }
  }
});

test("cached static-board painter renders the complete map to a canvas bitmap", () => {
  const canvas = createCanvas(800, 1400);
  const context = canvas.getContext("2d");
  const counts = drawStaticMapCanvas(context as unknown as CanvasRenderingContext2D, "en" as Lang, (data) => new Path2D(data) as unknown as Path2D);
  assert.deepEqual(counts, { territoryCount: 58, landCount: 38, seaCount: 12, labelCount: 58 });
  const pixels = context.getImageData(0, 0, 800, 1400).data;
  assert.ok(pixels.some((channel, index) => index % 4 === 3 && channel > 0), "canvas should contain visible pixels");
});
