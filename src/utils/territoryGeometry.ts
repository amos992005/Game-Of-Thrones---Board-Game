export type TerritoryPoint = { x: number; y: number };
export type TerritoryPolygon = { vertices: TerritoryPoint[]; center: TerritoryPoint; clearance: number };
export type TerritoryMarkers = {
  scale: number;
  orderRadius: number;
  actionRadius: number;
  actionStroke: number;
  unitOffsets: TerritoryPoint[];
  shieldOffset: TerritoryPoint;
  garrisonOffset: TerritoryPoint;
};

type Cell = { x: number; y: number; h: number; distance: number; max: number };
const EPSILON = 1e-9;

export function parseTerritoryPolygon(path: string): TerritoryPoint[] {
  const values = path.match(/[-+]?(?:\d*\.\d+|\d+\.?\d*)/g)?.map(Number) ?? [];
  const points: TerritoryPoint[] = [];
  for (let i = 0; i + 1 < values.length; i += 2) points.push({ x: values[i], y: values[i + 1] });
  if (points.length > 1 && Math.hypot(points[0].x - points.at(-1)!.x, points[0].y - points.at(-1)!.y) < EPSILON) points.pop();
  return points;
}

function pointSegmentDistance(p: TerritoryPoint, a: TerritoryPoint, b: TerritoryPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function signedDistance(p: TerritoryPoint, polygon: TerritoryPoint[]): number {
  let inside = false;
  let minimum = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    minimum = Math.min(minimum, pointSegmentDistance(p, a, b));
  }
  return inside ? minimum : -minimum;
}

export function territoryClearance(point: TerritoryPoint, polygon: TerritoryPoint[]): number {
  return signedDistance(point, polygon);
}

function polygonCentroid(polygon: TerritoryPoint[]): TerritoryPoint {
  let areaTwice = 0;
  let x = 0;
  let y = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const cross = polygon[j].x * polygon[i].y - polygon[i].x * polygon[j].y;
    areaTwice += cross;
    x += (polygon[j].x + polygon[i].x) * cross;
    y += (polygon[j].y + polygon[i].y) * cross;
  }
  if (Math.abs(areaTwice) < EPSILON) return polygon.reduce((c, p) => ({ x: c.x + p.x / polygon.length, y: c.y + p.y / polygon.length }), { x: 0, y: 0 });
  return { x: x / (3 * areaTwice), y: y / (3 * areaTwice) };
}

function makeCell(x: number, y: number, h: number, polygon: TerritoryPoint[]): Cell {
  const distance = signedDistance({ x, y }, polygon);
  return { x, y, h, distance, max: distance + h * Math.SQRT2 };
}

function heapPush(heap: Cell[], cell: Cell) {
  heap.push(cell);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent].max >= cell.max) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = cell;
}

function heapPop(heap: Cell[]): Cell | undefined {
  const top = heap[0];
  const tail = heap.pop();
  if (!top || !tail || heap.length === 0) return top;
  let i = 0;
  while (true) {
    const left = i * 2 + 1;
    const right = left + 1;
    if (left >= heap.length) break;
    const child = right < heap.length && heap[right].max > heap[left].max ? right : left;
    if (heap[child].max <= tail.max) break;
    heap[i] = heap[child];
    i = child;
  }
  heap[i] = tail;
  return top;
}

/** Polylabel-style pole of inaccessibility and its exact nearest-edge clearance. */
export function territoryInterior(path: string, precision = 0.35): TerritoryPolygon {
  const vertices = parseTerritoryPolygon(path);
  if (vertices.length < 3) throw new Error("Territory outline has fewer than three vertices");
  const xs = vertices.map(({ x }) => x);
  const ys = vertices.map(({ y }) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const width = maxX - minX, height = maxY - minY;
  const centroid = polygonCentroid(vertices);
  let best = makeCell(centroid.x, centroid.y, 0, vertices);
  const boxCell = makeCell((minX + maxX) / 2, (minY + maxY) / 2, 0, vertices);
  if (boxCell.distance > best.distance) best = boxCell;
  const cellSize = Math.min(width, height);
  if (cellSize > EPSILON) {
    const heap: Cell[] = [];
    const half = cellSize / 2;
    for (let x = minX; x < maxX; x += cellSize) {
      for (let y = minY; y < maxY; y += cellSize) heapPush(heap, makeCell(x + half, y + half, half, vertices));
    }
    let examined = 0;
    while (heap.length && examined++ < 250_000) {
      const cell = heapPop(heap)!;
      if (cell.distance > best.distance) best = cell;
      if (cell.max - best.distance <= precision) continue;
      const h = cell.h / 2;
      heapPush(heap, makeCell(cell.x - h, cell.y - h, h, vertices));
      heapPush(heap, makeCell(cell.x + h, cell.y - h, h, vertices));
      heapPush(heap, makeCell(cell.x - h, cell.y + h, h, vertices));
      heapPush(heap, makeCell(cell.x + h, cell.y + h, h, vertices));
    }
  }
  if (best.distance <= 0) throw new Error("Could not find an interior point for territory outline");
  return { vertices, center: { x: best.x, y: best.y }, clearance: signedDistance(best, vertices) };
}

/** Compact all territory pieces around the interior anchor without crossing its boundary. */
export function layoutTerritoryMarkers(clearance: number, unitCount: number): TerritoryMarkers {
  const count = Math.max(0, Math.floor(unitCount));
  const spread = count > 0 ? Math.min(22, Math.max(4, clearance * 0.28)) : 0;
  const maxUnitExtent = count > 0 ? spread + 19 : 0;
  const shieldOffset = { x: -spread * 0.65, y: -spread * 0.65 };
  const shieldExtent = Math.hypot(shieldOffset.x, shieldOffset.y) + 13;
  const garrisonOffset = { x: spread * 0.65, y: -spread * 0.65 };
  const garrisonExtent = Math.hypot(garrisonOffset.x, garrisonOffset.y) + 12;
  const maxExtent = Math.max(48.3, maxUnitExtent, shieldExtent, garrisonExtent);
  const scale = Math.max(0.001, Math.min(1, (clearance - 2) / maxExtent));
  const unitOffsets = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, count);
    return { x: Math.cos(angle) * spread, y: Math.sin(angle) * spread };
  });
  const actionRadius = Math.min(27, Math.max(0.25, clearance * 0.58));
  const actionStroke = Math.min(3.5, Math.max(0.2, actionRadius * 0.12));
  return {
    scale,
    orderRadius: 20 * scale,
    actionRadius,
    actionStroke,
    unitOffsets,
    shieldOffset,
    garrisonOffset,
  };
}
