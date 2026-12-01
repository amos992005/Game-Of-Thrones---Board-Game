import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  cameraButton,
  consumeMapWheel,
  fitMapCamera,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  pinchMapCamera,
  zoomMapAt,
} from "../utils/mapCamera";

const prevented = () => {
  let preventions = 0;
  let propagations = 0;
  return {
    event: { preventDefault: () => preventions++, stopPropagation: () => propagations++ },
    counts: () => [preventions, propagations],
  };
};

test("wheel and Ctrl-trackpad pinch are consumed and zoom stays cursor-centered and clamped", () => {
  const anchor = { x: 244, y: 196 };
  const initial = fitMapCamera();
  for (const ctrlKey of [false, true]) {
    const { event, counts } = prevented();
    const camera = consumeMapWheel({ ...event, deltaY: -80, ctrlKey }, initial, anchor);
    assert.deepEqual(counts(), [1, 1]);
    const oldMapPoint = { x: (anchor.x - initial.tx) / (0.5 * initial.scale), y: (anchor.y - initial.ty) / (0.5 * initial.scale) };
    const newMapPoint = { x: (anchor.x - camera.tx) / (0.5 * camera.scale), y: (anchor.y - camera.ty) / (0.5 * camera.scale) };
    assert.ok(Math.abs(oldMapPoint.x - newMapPoint.x) < 1e-8);
    assert.ok(Math.abs(oldMapPoint.y - newMapPoint.y) < 1e-8);
  }
  assert.equal(zoomMapAt(initial, 100, anchor).scale, MAX_MAP_ZOOM);
  assert.equal(zoomMapAt(initial, 0, anchor).scale, MIN_MAP_ZOOM);
});

test("two-finger pinch prevents native behavior and tracks changing midpoint", () => {
  const { event, counts } = prevented();
  const camera = fitMapCamera();
  const result = pinchMapCamera(event, camera, 100, 160, { x: 300, y: 300 }, { x: 340, y: 320 });
  assert.deepEqual(counts(), [1, 1]);
  assert.equal(result.scale, 1.6);
  assert.equal(cameraButton(result, "in").scale, 1.92);
});

test("camera controls zoom in/out, restore 100%, and reset to fit", () => {
  const camera = fitMapCamera();
  assert.ok(cameraButton(camera, "in").scale > camera.scale);
  assert.ok(cameraButton(camera, "out").scale < camera.scale);
  assert.deepEqual(cameraButton(camera, "100"), camera);
  assert.deepEqual(cameraButton({ ...camera, tx: 99, ty: 28, scale: 2 }, "fit"), camera);
  assert.equal(cameraButton({ ...camera, scale: 2 }, "100").scale, 1);
});

test("the map is a single interactive canvas with rAF camera draws and prominent controls", () => {
  const board = readFileSync("src/components/Board.tsx", "utf8");
  const atlas = readFileSync("src/components/Atlas.tsx", "utf8");
  const css = readFileSync("src/style.css", "utf8");
  assert.match(board, /<canvas/);
  assert.doesNotMatch(board, /<svg|<foreignObject|mapContent|mapScene/);
  assert.match(board, /hitTestTerritory\(/);
  assert.match(board, /setPointerCapture\(event\.pointerId\)/);
  assert.match(board, /requestAnimationFrame\(/);
  assert.match(board, /onDoubleClick=\{handleDoubleClick\}/);
  assert.match(board, /canvasZoomPill/);
  assert.match(board, /agot:map-zoom-key/);
  assert.match(atlas, /toolbarMapZoom/);
  assert.match(css, /touch-action:\s*none/);
  assert.match(css, /\.canvasZoomPill[^}]*z-index:90/s);
  assert.match(css, /\.toolbarMapZoom/);
});

test("map/HUD rendering has no blur/filter effects, reduced-opacity pieces, or territory/roster dimming", () => {
  const style = readFileSync("src/style.css", "utf8");
  const diplomacy = readFileSync("src/components/diplomacy.css", "utf8");
  const board = readFileSync("src/components/Board.tsx", "utf8");
  const pieces = readFileSync("src/components/BoardPieces.tsx", "utf8");
  const sideHud = readFileSync("src/components/SideHud.tsx", "utf8");
  assert.doesNotMatch(`${style}\n${diplomacy}`, /(?:-webkit-)?backdrop-filter\s*:/i);
  assert.doesNotMatch(`${style}\n${diplomacy}`, /filter\s*:/i);
  assert.doesNotMatch(`${board}\n${pieces}`, /<filter\b|<fe(?:Turbulence|GaussianBlur|DropShadow)\b|<pattern\b|filter="url\(/i);
  assert.doesNotMatch(`${board}\n${pieces}\n${sideHud}`, /(?:\bopacity|fillOpacity|strokeOpacity)\s*[=:]/i);
  assert.doesNotMatch(board, /regionDimmed|fillOpacity=\{live/);
  assert.doesNotMatch(style, /\.(?:region|maplabel|eligibleRing|resourceMarks|unitPuck|sideHouse|sideRoster|sideHud)[^{]*\{[^}]*opacity\s*:\s*(?!1(?:\.0*)?(?:\s*!important)?\s*;)(?:0?\.\d+|0)(?:\s*!important)?\s*;/s);
  assert.match(style, /\.region path\.legal\s*\{[^}]*stroke-opacity:\s*1/s);
  assert.match(style, /\.eligibleRing\s*\{[^}]*fill:\s*none/s);
  assert.match(style, /\.sideHouse\.isActive\s*\{[^}]*border-color:/s);
  assert.match(style, /\.maplabel\.land\s*\{[^}]*fill:#fff8e7; stroke:#0f172a; stroke-width:3\.5px/s);
  assert.match(style, /\.maplabel\.sea\s*\{[^}]*fill:#bae6fd; stroke:#0f172a; stroke-width:3\.5px/s);
  assert.match(style, /\.gameViewport\s*\{[^}]*inset:0!important/);
});
