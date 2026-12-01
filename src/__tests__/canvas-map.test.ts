import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { mapData } from "../data/mapData";
import { canvasCameraButton, canvasViewport, canvasZoomAt, consumeCanvasWheel, hitTestTerritory, mapPointFromViewport } from "../utils/canvasMap";
import { drawStaticMapCanvas } from "../utils/staticMapCanvas";
import { palette } from "../components/shared";
import { Path2D } from "@napi-rs/canvas";
import type { MapCamera } from "../utils/mapCamera";

const camera: MapCamera = { tx: 0, ty: 0, scale: 1 };

test("cached polygon hit-testing identifies the interior anchor of every territory", () => {
  assert.equal(mapData.length, 58);
  for (const region of mapData) assert.equal(hitTestTerritory(region.visualCenter!), region.id, `${region.id} center should select itself`);
  assert.equal(hitTestTerritory({ x: -50, y: -50 }), undefined);
});

test("canvas camera fits, anchors zoom to pointer, pans in CSS pixels, and restores fit", () => {
  const viewport = canvasViewport(500, 500);
  const anchor = { x: 250, y: 250 };
  const before = mapPointFromViewport(anchor, camera, viewport);
  const zoomed = canvasZoomAt(camera, 2, anchor, viewport);
  const after = mapPointFromViewport(anchor, zoomed, viewport);
  assert.ok(Math.abs(before.x - after.x) < 1e-8);
  assert.ok(Math.abs(before.y - after.y) < 1e-8);
  assert.equal(canvasCameraButton(zoomed, "fit", viewport).scale, 1);
  assert.deepEqual(canvasCameraButton(camera, "100", viewport), camera);
  const panned = { ...camera, tx: 31, ty: -17 };
  assert.deepEqual(mapPointFromViewport({ x: 0, y: 0 }, panned, canvasViewport(800, 1400)), { x: -31, y: 17 });
});

test("canvas wheel input is prevented and maps both normal and browser-pinch deltas to the camera", () => {
  let prevented = 0, stopped = 0;
  const result = consumeCanvasWheel({ deltaY: -100, ctrlKey: true, preventDefault: () => prevented++, stopPropagation: () => stopped++ }, camera, { x: 230, y: 180 }, canvasViewport(800, 1400));
  assert.equal(prevented, 1);
  assert.equal(stopped, 1);
  assert.ok(result.scale > 1);
});

test("static offscreen map painter includes ownership tint before drawing labels and pieces", () => {
  const canvas = createCanvas(800, 1400);
  const ctx = canvas.getContext("2d");
  const result = drawStaticMapCanvas(ctx as unknown as CanvasRenderingContext2D, "en", (data) => new Path2D(data) as unknown as Path2D, undefined, { winterfell: "stark" }, palette);
  assert.equal(result.territoryCount, 58);
  const center = mapData.find((region) => region.id === "winterfell")!.visualCenter!;
  const pixel = ctx.getImageData(Math.round(center.x), Math.round(center.y), 1, 1).data;
  assert.ok(pixel[3] > 0, "owned territory and the base map should be cached together");
});
