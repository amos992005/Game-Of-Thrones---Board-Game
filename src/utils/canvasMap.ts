import geometry from "../data/geometry.json";
import { mapData } from "../data/mapData";
import { parseTerritoryPolygon, type TerritoryPoint } from "./territoryGeometry";
import { clampMapZoom, type CameraPoint, type MapCamera } from "./mapCamera";

const polygons = mapData.map((territory) => {
  const vertices = parseTerritoryPolygon((geometry as Record<string, { d: string }>)[territory.id].d);
  return {
    id: territory.id,
    type: territory.type,
    vertices,
    minX: Math.min(...vertices.map((point) => point.x)),
    maxX: Math.max(...vertices.map((point) => point.x)),
    minY: Math.min(...vertices.map((point) => point.y)),
    maxY: Math.max(...vertices.map((point) => point.y)),
  };
}).sort((a, b) => (a.type === "port" ? -1 : a.type === "sea" ? 1 : 0) - (b.type === "port" ? -1 : b.type === "sea" ? 1 : 0));

export type CanvasViewport = { width: number; height: number; fitScale: number; offsetX: number; offsetY: number };
export function canvasViewport(width: number, height: number): CanvasViewport {
  const fitScale = Math.min(width / 800, height / 1400);
  return { width, height, fitScale, offsetX: (width - 800 * fitScale) / 2, offsetY: (height - 1400 * fitScale) / 2 };
}

export function mapPointFromViewport(point: CameraPoint, camera: MapCamera, viewport: CanvasViewport): TerritoryPoint {
  const scale = viewport.fitScale * camera.scale;
  return { x: (point.x - viewport.offsetX - camera.tx) / scale, y: (point.y - viewport.offsetY - camera.ty) / scale };
}

export function canvasZoomAt(camera: MapCamera, nextScale: number, anchor: CameraPoint, viewport: CanvasViewport): MapCamera {
  const scale = clampMapZoom(nextScale);
  const ratio = scale / camera.scale;
  return {
    tx: anchor.x - viewport.offsetX - (anchor.x - viewport.offsetX - camera.tx) * ratio,
    ty: anchor.y - viewport.offsetY - (anchor.y - viewport.offsetY - camera.ty) * ratio,
    scale,
  };
}

export function consumeCanvasWheel(event: { deltaY: number; ctrlKey: boolean; preventDefault: () => void; stopPropagation: () => void }, camera: MapCamera, anchor: CameraPoint, viewport: CanvasViewport): MapCamera {
  event.preventDefault();
  event.stopPropagation();
  const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.004 : 0.0012));
  return canvasZoomAt(camera, camera.scale * factor, anchor, viewport);
}

export function canvasCameraButton(camera: MapCamera, action: "in" | "out" | "100" | "fit", viewport: CanvasViewport): MapCamera {
  if (action === "fit") return { tx: 0, ty: 0, scale: 1 };
  if (action === "100") return canvasZoomAt(camera, 1, { x: viewport.width / 2, y: viewport.height / 2 }, viewport);
  return canvasZoomAt(camera, camera.scale * (action === "in" ? 1.2 : 1 / 1.2), { x: viewport.width / 2, y: viewport.height / 2 }, viewport);
}

function contains(point: TerritoryPoint, vertices: TerritoryPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[i], b = vertices[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Bounding-box rejection before an exact polygon test; ports precede land, seas follow land. */
export function hitTestTerritory(point: TerritoryPoint): string | undefined {
  return polygons.find((polygon) => point.x >= polygon.minX && point.x <= polygon.maxX && point.y >= polygon.minY && point.y <= polygon.maxY && contains(point, polygon.vertices))?.id;
}

export function traceTerritory(context: CanvasRenderingContext2D, id: string) {
  const polygon = polygons.find((entry) => entry.id === id);
  if (!polygon) return false;
  polygon.vertices.forEach((point, index) => index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y));
  context.closePath();
  return true;
}

