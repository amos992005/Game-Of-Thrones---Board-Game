import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas, Path2D } from "@napi-rs/canvas";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mapData } from "../data/mapData";
import { internalNavalBorders } from "../utils/staticMapCanvas";
import { createBoardSpriteAtlas, drawOrderSprite, drawUnitSprite, layoutTerritorySprites } from "../components/boardSprites";
import type { HouseId, Unit } from "../types/game";

const houses: HouseId[] = ["stark", "lannister", "baratheon", "greyjoy", "tyrell", "martell"];
const unitTypes: Unit[] = ["footman", "knight", "ship", "siege-engine"];

test("two unit-type pucks and an order medallion never overlap, including the previously crowded territories", () => {
  const named = ["winterfell", "white-harbor", "pyke", "lannisport", "stoney-sept", "dragonstone"];
  const ids = [...new Set([...named, ...mapData.filter((region) => region.type === "land").map((region) => region.id)])];
  for (const id of ids) {
    const layout = layoutTerritorySprites(id, [1, 1], true, false);
    assert.ok(layout.scale > 0, `${id} should have a usable interior sprite scale`);
    assert.equal(layout.unitOffsets.length, 2, `${id} should retain both unit-type pucks`);
    assert.ok(layout.orderOffset, `${id} should retain its order token`);
    for (let i = 0; i < layout.unitOffsets.length; i++) {
      for (let j = i + 1; j < layout.unitOffsets.length; j++) {
        const a = layout.unitOffsets[i], b = layout.unitOffsets[j];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        assert.ok(distance >= layout.unitRadii[i] + layout.unitRadii[j] + 2, `${id}: unit puck collision`);
      }
      const puck = layout.unitOffsets[i], order = layout.orderOffset!;
      const distance = Math.hypot(puck.x - order.x, puck.y - order.y);
      assert.ok(distance >= layout.unitRadii[i] + layout.orderRadius + 2, `${id}: order token overlaps unit puck`);
    }
  }
});

test("far-right naval outer-edge strokes are clipped without dropping internal dashed boundaries", () => {
  assert.equal(internalNavalBorders.length, 13, "all 13 internal border paths should remain represented");
  const coords = internalNavalBorders.flatMap((path) => path.match(/[-+]?(?:\d*\.\d+|\d+\.?\d*)/g)?.map(Number) ?? []);
  assert.ok(Math.max(...coords.filter((_, index) => index % 2 === 0)) <= 735, "no dashed border reaches the map's far-right outline");
  assert.ok(internalNavalBorders.some((path) => path.includes("605.8,362.2") && path.includes("711.7,368.1")), "keep the eastern internal segment up to the clipped edge");
  assert.ok(internalNavalBorders.some((path) => path.includes("653.5,1046.2") && path.includes("728.8,1034.8")), "keep the lower eastern internal sea boundary");
});

test("atlas pre-renders distinct unit/house and official-order icon frames without letter fallbacks", () => {
  const atlas = createBoardSpriteAtlas((width, height) => createCanvas(width, height) as unknown as HTMLCanvasElement, (data) => new Path2D(data) as unknown as Path2D);

  for (const unit of unitTypes) for (const house of houses) assert.ok(atlas.frames[`unit:${unit}:${house}`], `missing ${house} ${unit} sprite`);
  for (const id of ["marchMinus", "march", "marchStar", "defense", "defenseStar", "raid", "raidStar", "support", "supportStar", "consolidate", "consolidateStar"]) assert.ok(atlas.frames[`order:${id}`], `missing order sprite ${id}`);
  for (const house of houses) assert.ok(atlas.frames[`hidden:${house}`], `missing hidden-order crest for ${house}`);
  const spriteSource = readFileSync(fileURLToPath(new URL("../components/boardSprites.ts", import.meta.url)), "utf8");
  assert.match(spriteSource, /drawFootman[\s\S]*drawKnight[\s\S]*drawShip[\s\S]*drawSiegeEngine/, "distinct silhouette draw routines are present");
  assert.match(spriteSource, /fillText\(modifier\.replace/, "order modifier badges are pre-rendered");
  assert.match(spriteSource, /fillText\(`×\$\{count\}`/, "grouped count badges are pre-rendered");
  assert.doesNotMatch(spriteSource, /fillText\(["'`]\$?\{?\s*[FKSEPMRD]["'`]/, "marker drawing contains no single-letter fallbacks");

  const frame = atlas.frames["unit:footman:stark"];
  const spritePixels = (atlas.canvas as unknown as ReturnType<typeof createCanvas>).getContext("2d").getImageData(frame.x, frame.y, frame.width, frame.height).data;
  assert.ok(spritePixels.some((channel, index) => index % 4 === 3 && channel > 0), "unit silhouette frame should contain opaque pixels");
  const target = createCanvas(220, 100).getContext("2d");
  drawUnitSprite(target as unknown as CanvasRenderingContext2D, atlas, "knight", "stark", 48, 48, 40, 2);
  drawOrderSprite(target as unknown as CanvasRenderingContext2D, atlas, "marchStar", 130, 48, 42);
  drawOrderSprite(target as unknown as CanvasRenderingContext2D, atlas, "raid", 186, 48, 42, "greyjoy");
});
