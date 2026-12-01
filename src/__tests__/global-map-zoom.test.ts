import test from "node:test";
import assert from "node:assert/strict";
import { isBrowserZoomWheel, mapGestureDelta, mapZoomShortcut, preventBrowserZoom, viewportCompensationFactor } from "../utils/globalMapZoom";
import { readFileSync } from "node:fs";
import { join } from "node:path";

 test("global browser-zoom wheel detection covers Control and Command only", () => {
  assert.equal(isBrowserZoomWheel({ ctrlKey: true, metaKey: false }), true);
  assert.equal(isBrowserZoomWheel({ ctrlKey: false, metaKey: true }), true);
  assert.equal(isBrowserZoomWheel({ ctrlKey: false, metaKey: false }), false);
});

test("browser zoom shortcuts route to map zoom actions", () => {
  assert.equal(mapZoomShortcut({ key: "+", ctrlKey: true, metaKey: false, altKey: false }), "in");
  assert.equal(mapZoomShortcut({ key: "=", ctrlKey: false, metaKey: true, altKey: false }), "in");
  assert.equal(mapZoomShortcut({ key: "-", ctrlKey: true, metaKey: false, altKey: false }), "out");
  assert.equal(mapZoomShortcut({ key: "0", ctrlKey: true, metaKey: false, altKey: false }), "fit");
  assert.equal(mapZoomShortcut({ key: "0", ctrlKey: false, metaKey: false, altKey: false }), null);
  assert.equal(mapZoomShortcut({ key: "p", ctrlKey: true, metaKey: false, altKey: false }), null);
  assert.equal(mapZoomShortcut({ key: "+", ctrlKey: true, metaKey: false, altKey: true }), null);
});

test("Safari gesture magnification is converted to cursor-centered map zoom wheel deltas", () => {
  assert.ok((mapGestureDelta(1, 1.5) ?? 0) < 0, "magnifying gesture zooms in");
  assert.ok((mapGestureDelta(1.5, 1) ?? 0) > 0, "shrinking gesture zooms out");
  assert.equal(mapGestureDelta(1, 1), null);
});

test("visual viewport and DPR changes are converted into a reciprocal map camera factor", () => {
  assert.equal(viewportCompensationFactor(1, 2, 1, 1), 0.5);
  assert.equal(viewportCompensationFactor(1, 1, 2, 1), 2);
  assert.equal(viewportCompensationFactor(1, 0, 1, 1), 1);
});

test("zoom interception cancels and stops propagation", () => {
  let prevented = false, stopped = false;
  preventBrowserZoom({ preventDefault: () => { prevented = true; }, stopPropagation: () => { stopped = true; } });
  assert.equal(prevented, true);
  assert.equal(stopped, true);
});

test("Atlas installs capture-phase zoom suppression and Board routes those actions to its camera", () => {
  const atlas = readFileSync(join(process.cwd(), "src/components/Atlas.tsx"), "utf8");
  const board = readFileSync(join(process.cwd(), "src/components/Board.tsx"), "utf8");
  assert.match(atlas, /addEventListener\("wheel", wheel, \{ capture: true, passive: false \}\)/);
  assert.match(atlas, /addEventListener\("keydown", keydown, \{ capture: true, passive: false \}\)/);
  assert.match(atlas, /visualViewport\?\.addEventListener\("resize", compensateViewport\)/);
  assert.match(atlas, /agot:map-zoom-compensate/);
  assert.match(atlas, /gesturestart/);
  assert.match(atlas, /gesturechange/);
  assert.match(board, /agot:map-zoom-wheel/);
  assert.match(board, /agot:map-zoom-key/);
});
