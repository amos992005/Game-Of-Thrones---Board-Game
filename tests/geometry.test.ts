import { test } from "node:test";
import assert from "node:assert/strict";
import geometry from "../src/data/geometry.json";
import { mapData } from "../src/data/mapData";

type Point = [number, number];
const paths = geometry as Record<
  string,
  {
    d: string;
    x: number;
    y: number;
    unitX?: number;
    unitY?: number;
    labelX?: number;
    labelY?: number;
    orderX?: number;
    orderY?: number;
    shieldX?: number;
    shieldY?: number;
  }
>;

/** Flatten SVG path curves enough for point-in-polygon checks at map scale. */
function flatten(d: string): Point[] {
  const tokens =
    d.match(/[A-Za-z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g) ?? [];
  const out: Point[] = [];
  let i = 0,
    cmd = "",
    x = 0,
    y = 0,
    sx = 0,
    sy = 0;
  const pair = (): Point => [Number(tokens[i++]), Number(tokens[i++])];
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toUpperCase()) {
      case "M": {
        const [a, b] = pair();
        x = rel ? x + a : a;
        y = rel ? y + b : b;
        sx = x;
        sy = y;
        out.push([x, y]);
        cmd = rel ? "l" : "L";
        break;
      }
      case "L": {
        const [a, b] = pair();
        x = rel ? x + a : a;
        y = rel ? y + b : b;
        out.push([x, y]);
        break;
      }
      case "H": {
        const a = Number(tokens[i++]);
        x = rel ? x + a : a;
        out.push([x, y]);
        break;
      }
      case "V": {
        const a = Number(tokens[i++]);
        y = rel ? y + a : a;
        out.push([x, y]);
        break;
      }
      case "C": {
        let [x1, y1] = pair(),
          [x2, y2] = pair(),
          [x3, y3] = pair();
        if (rel) {
          x1 += x;
          y1 += y;
          x2 += x;
          y2 += y;
          x3 += x;
          y3 += y;
        }
        const [x0, y0] = [x, y];
        for (let s = 1; s <= 12; s++) {
          const t = s / 12,
            u = 1 - t;
          out.push([
            u ** 3 * x0 +
              3 * u ** 2 * t * x1 +
              3 * u * t ** 2 * x2 +
              t ** 3 * x3,
            u ** 3 * y0 +
              3 * u ** 2 * t * y1 +
              3 * u * t ** 2 * y2 +
              t ** 3 * y3,
          ]);
        }
        x = x3;
        y = y3;
        break;
      }
      case "Q": {
        let [x1, y1] = pair(),
          [x2, y2] = pair();
        if (rel) {
          x1 += x;
          y1 += y;
          x2 += x;
          y2 += y;
        }
        const [x0, y0] = [x, y];
        for (let s = 1; s <= 12; s++) {
          const t = s / 12,
            u = 1 - t;
          out.push([
            u * u * x0 + 2 * u * t * x1 + t * t * x2,
            u * u * y0 + 2 * u * t * y1 + t * t * y2,
          ]);
        }
        x = x2;
        y = y2;
        break;
      }
      case "Z":
        x = sx;
        y = sy;
        out.push([x, y]);
        cmd = "";
        break;
      default:
        throw new Error(`Unsupported SVG path command ${cmd}`);
    }
  }
  return out;
}
function inside([x, y]: Point, polygon: Point[]) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i],
      [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      hit = !hit;
  }
  return hit;
}
const land = mapData
  .filter((area) => area.type === "land")
  .map((area) => ({ id: area.id, path: flatten(paths[area.id].d) }));
const seaPolygons = Object.fromEntries(
  mapData
    .filter((area) => area.type === "sea")
    .map((area) => [area.id, flatten(paths[area.id].d)]),
);
const onLand = (point: Point) =>
  land
    .filter((region) => inside(point, region.path))
    .map((region) => region.id);

test("all sea anchors/labels and port medallion/ship anchors are in open water", () => {
  const seas = mapData.filter((area) => area.type === "sea");
  const ports = mapData.filter((area) => area.type === "port");
  assert.equal(seas.length, 12);
  assert.equal(ports.length, 8);
  const assertClearBox = (
    point: Point,
    halfWidth: number,
    halfHeight: number,
    context: string,
  ) => {
    for (let x = -halfWidth; x <= halfWidth; x += 5)
      for (let y = -halfHeight; y <= halfHeight; y += 5) {
        assert.deepEqual(
          onLand([point[0] + x, point[1] + y]),
          [],
          `${context} label footprint touches land`,
        );
      }
  };
  const assertClear = (point: Point, radius: number, context: string) => {
    for (let step = 0; step < 24; step++) {
      const angle = (step / 24) * Math.PI * 2;
      const sample: Point = [
        point[0] + Math.cos(angle) * radius,
        point[1] + Math.sin(angle) * radius,
      ];
      assert.deepEqual(onLand(sample), [], `${context} footprint touches land`);
    }
  };
  for (const area of seas) {
    const p = paths[area.id];
    const water = seaPolygons[area.id];
    for (const [role, point] of [
      ["sea control/order/ship anchor", [p.x, p.y] as Point],
      ["sea label anchor", [p.labelX ?? p.x, p.labelY ?? p.y] as Point],
      ["sea ship anchor", [p.unitX ?? p.x, p.unitY ?? p.y] as Point],
      [
        "sea order token",
        [
          p.orderX ?? (p.unitX ?? p.x) + 26,
          p.orderY ?? (p.unitY ?? p.y) + 7,
        ] as Point,
      ],
      [
        "sea control shield",
        [
          p.shieldX ?? (p.unitX ?? p.x) - 37,
          p.shieldY ?? (p.unitY ?? p.y) - 25,
        ] as Point,
      ],
    ] as const) {
      assert.deepEqual(onLand(point), [], `${area.id} ${role} overlaps land`);
      assert.ok(
        inside(point, water),
        `${area.id} ${role} is not in its sea zone`,
      );
    }
    assertClear([p.unitX ?? p.x, p.unitY ?? p.y], 10, `${area.id} ship`);
    assertClear(
      [p.orderX ?? (p.unitX ?? p.x) + 26, p.orderY ?? (p.unitY ?? p.y) + 7],
      14,
      `${area.id} order token`,
    );
    assertClear(
      [p.shieldX ?? (p.unitX ?? p.x) - 37, p.shieldY ?? (p.unitY ?? p.y) - 25],
      9,
      `${area.id} control shield`,
    );
    assertClearBox(
      [p.labelX ?? p.x, p.labelY ?? p.y],
      30,
      24,
      `${area.id} sea`,
    );
  }
  for (const area of ports) {
    const p = paths[area.id];
    const water =
      seaPolygons[
        (area as Extract<(typeof mapData)[number], { type: "port" }>)
          .connectedSea
      ];
    for (const [role, point] of [
      ["port medallion", [p.x, p.y] as Point],
      ["port label", [p.labelX ?? p.x, p.labelY ?? p.y] as Point],
      ["port ship anchor", [p.unitX ?? p.x, p.unitY ?? p.y] as Point],
      [
        "port order token",
        [
          p.orderX ?? (p.unitX ?? p.x) + 26,
          p.orderY ?? (p.unitY ?? p.y) + 7,
        ] as Point,
      ],
    ] as const) {
      assert.deepEqual(onLand(point), [], `${area.id} ${role} overlaps land`);
      if (role !== "port label")
        assert.ok(
          inside(point, water),
          `${area.id} ${role} is not in connected sea water`,
        );
    }
    assertClear([p.x, p.y], 17, `${area.id} medallion`);
    assertClear([p.unitX ?? p.x, p.unitY ?? p.y], 10, `${area.id} ship`);
    assertClear(
      [p.orderX ?? (p.unitX ?? p.x) + 26, p.orderY ?? (p.unitY ?? p.y) + 7],
      14,
      `${area.id} order token`,
    );
    assertClearBox(
      [p.labelX ?? p.x, p.labelY ?? p.y],
      28,
      8,
      `${area.id} port`,
    );
  }
});
