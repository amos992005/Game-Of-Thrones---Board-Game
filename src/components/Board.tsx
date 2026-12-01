import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Compass } from "lucide-react";
import type { MapDecision } from "../engine/planning";
import { pendingOrders } from "../engine/gameLoop";
import { mapData } from "../data/mapData";
import geometry from "../data/geometry.json";
import { areaName } from "../i18n";
import type { GameState, HouseId, Unit } from "../types/game";
import { useText, territory, owner, palette } from "./shared";
import { drawStaticMapCanvas } from "../utils/staticMapCanvas";
import { publicAsset } from "../utils/publicAsset";
import { layoutTerritoryMarkers } from "../utils/territoryGeometry";
import type { MapCamera, CameraPoint } from "../utils/mapCamera";
import { canvasCameraButton, canvasViewport, canvasZoomAt, consumeCanvasWheel, hitTestTerritory, mapPointFromViewport, traceTerritory, type CanvasViewport } from "../utils/canvasMap";
import { ActionBanner, type ActionCue, type ActionSpeed } from "./ActionAnimationOverlay";

const geo = geometry as Record<string, { x: number; y: number; d: string }>;
const EMPTY_CAMERA: MapCamera = { tx: 0, ty: 0, scale: 1 };
const houseLetter: Record<HouseId, string> = { stark: "S", lannister: "L", baratheon: "B", greyjoy: "G", tyrell: "T", martell: "M" };
const unitLetter: Record<Unit, string> = { footman: "F", knight: "K", ship: "S", "siege-engine": "E" };
const orderLetter = (order: string) => order.toLowerCase().includes("raid") ? "R" : order.toLowerCase().includes("march") ? "M" : order.toLowerCase().includes("defense") ? "D" : order.toLowerCase().includes("support") ? "S" : "P";
const actionColor: Record<ActionCue["kind"], string> = { march: "#e8bd67", combat: "#e8bd67", raid: "#c7514d", support: "#9fc7e8", power: "#d9bd7a", muster: "#b8c99f" };

function drawUnit(ctx: CanvasRenderingContext2D, x: number, y: number, type: Unit, house: HouseId, scale: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = "#242722"; ctx.strokeStyle = palette[house]; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#e3d9c2"; ctx.strokeStyle = "#f5ebd4"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, 15.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = palette[house]; ctx.font = "900 15px Rubik, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(unitLetter[type], 0, 1);
  ctx.restore();
}

function drawHouseShield(ctx: CanvasRenderingContext2D, x: number, y: number, house: HouseId, scale: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.beginPath(); ctx.moveTo(-10, -13); ctx.lineTo(10, -13); ctx.lineTo(10, 0); ctx.quadraticCurveTo(8, 8, 0, 13); ctx.quadraticCurveTo(-8, 8, -10, 0); ctx.closePath();
  ctx.fillStyle = palette[house]; ctx.strokeStyle = "#382e26"; ctx.lineWidth = 2.4; ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#171914"; ctx.font = "900 11px Rubik, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(houseLetter[house], 0, -1);
  ctx.restore();
}

function drawOrder(ctx: CanvasRenderingContext2D, x: number, y: number, order: string, scale: number, back?: HouseId) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = "#292821"; ctx.strokeStyle = "#a88241"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(20, 20, 18.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = back ? palette[back] : "#f3e2b8"; ctx.font = "900 16px Rubik, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(orderLetter(order), 20, 20);
  ctx.restore();
}

function drawGarrison(ctx: CanvasRenderingContext2D, x: number, y: number, count: number, scale: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.beginPath(); ctx.moveTo(-10, -11); ctx.lineTo(10, -11); ctx.lineTo(10, 1); ctx.quadraticCurveTo(8, 8, 0, 12); ctx.quadraticCurveTo(-8, 8, -10, 1); ctx.closePath();
  ctx.fillStyle = "#6d423a"; ctx.strokeStyle = "#f7dc9f"; ctx.lineWidth = 1.8; ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff4d6"; ctx.font = "700 11px Rubik, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(count), 0, 1);
  ctx.restore();
}

function drawDynamicMapLayer(ctx: CanvasRenderingContext2D, props: {
  g: GameState; selected: string; hover: string; decision: MapDecision; cue: ActionCue | null;
}) {
  const target = props.hover || props.selected;
  const selectedArea = mapData.find((region) => region.id === target);
  if (selectedArea) {
    ctx.save(); ctx.beginPath(); traceTerritory(ctx, target);
    if (selectedArea.type === "land") {
      ctx.fillStyle = "#f0c86b"; ctx.globalAlpha = 0.12; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = "#f0c86b"; ctx.lineWidth = 4; ctx.stroke();
    } else {
      const point = selectedArea.visualCenter ?? geo[target];
      const radius = Math.min(24, Math.max(7, (selectedArea.visualClearance ?? 12) * 0.7));
      ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2); ctx.strokeStyle = "#f0c86b"; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.restore();
  }
  for (const id of props.decision.areas) {
    const region = mapData.find((item) => item.id === id);
    if (!region || region.type === "land") continue;
    const p = region.visualCenter ?? geo[id];
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(23, (region.visualClearance ?? 12) * 0.62), 0, Math.PI * 2);
    ctx.strokeStyle = "#e6c574"; ctx.lineWidth = 2.6; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
  }

  for (const region of mapData) {
    const area = props.g.areas[region.id];
    const center = region.visualCenter ?? geo[region.id];
    const markers = layoutTerritoryMarkers(region.visualClearance ?? 12, area.units.length);
    const house = owner(props.g, region);
    if (house) drawHouseShield(ctx, center.x + markers.shieldOffset.x * markers.scale, center.y + markers.shieldOffset.y * markers.scale, house, markers.scale);
    area.units.forEach((unit, index) => {
      const offset = markers.unitOffsets[index];
      drawUnit(ctx, center.x + offset.x * markers.scale, center.y + offset.y * markers.scale, unit.type, unit.house, markers.scale);
    });
    if ((area.garrison || area.neutralForce) > 0) drawGarrison(ctx, center.x + markers.garrisonOffset.x * markers.scale, center.y + markers.garrisonOffset.y * markers.scale, area.garrison || area.neutralForce, markers.scale);
    const order = props.g.orders[region.id];
    if (order) drawOrder(ctx, center.x - 20 * markers.scale, center.y - 20 * markers.scale, order, markers.scale, props.g.phase === "planning" ? props.g.orderOwners?.[region.id] : undefined);
  }

  if (props.cue) {
    const start = mapData.find((region) => region.id === props.cue!.from)?.visualCenter ?? geo[props.cue.from];
    const end = mapData.find((region) => region.id === (props.cue!.to ?? props.cue!.from))?.visualCenter ?? geo[props.cue.to ?? props.cue.from];
    const color = actionColor[props.cue.kind];
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 5; ctx.lineCap = "round";
    if (props.cue.to && props.cue.to !== props.cue.from) {
      const dx = end.x - start.x, dy = end.y - start.y;
      const bend = Math.min(88, Math.hypot(dx, dy) * 0.18) * (dx * dy >= 0 ? 1 : -1);
      ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.quadraticCurveTo((start.x + end.x) / 2, (start.y + end.y) / 2 - bend, end.x, end.y); ctx.stroke();
      const angle = Math.atan2(dy, dx); ctx.beginPath(); ctx.moveTo(end.x, end.y); ctx.lineTo(end.x - 14 * Math.cos(angle - Math.PI / 6), end.y - 14 * Math.sin(angle - Math.PI / 6)); ctx.lineTo(end.x - 14 * Math.cos(angle + Math.PI / 6), end.y - 14 * Math.sin(angle + Math.PI / 6)); ctx.closePath(); ctx.fill();
    }
    const clearance = mapData.find((region) => region.id === (props.cue!.to ?? props.cue!.from))?.visualClearance ?? 10;
    ctx.beginPath(); ctx.arc(end.x, end.y, Math.min(27, clearance * 0.58), 0, Math.PI * 2); ctx.lineWidth = 3.2; ctx.stroke(); ctx.restore();
  }
}

const CanvasCompass = memo(function CanvasCompass() {
  const { l } = useText();
  return <div className="compassRose" aria-label={l === "he" ? "מצפן" : "Compass"}><span>N</span><b aria-hidden="true">✦</b></div>;
});

export function Board({
  g, selected, onSelect, onPreview, onEmpty, decision, action, actionSpeed, onActionSpeedChange,
}: {
  decision: MapDecision; action: ActionCue | null; actionSpeed: ActionSpeed; onActionSpeedChange: (speed: ActionSpeed) => void;
  onPreview: (id: string) => void; onEmpty?: () => void; g: GameState; selected: string; onSelect: (id: string) => void;
}) {
  const { l, t } = useText();
  const [hover, setHover] = useState("");
  const [zoomPercent, setZoomPercent] = useState(100);
  const canvas = useRef<HTMLCanvasElement>(null);
  const staticLayer = useRef<HTMLCanvasElement | null>(null);
  const camera = useRef<MapCamera>({ ...EMPTY_CAMERA });
  const pointers = useRef(new Map<number, CameraPoint>());
  const gesture = useRef<{ camera: MapCamera; start: CameraPoint; startDistance?: number; midpoint?: CameraPoint; region?: string; moved: boolean } | null>(null);
  const frame = useRef<number | null>(null);
  const lastScale = useRef(1);
  const owners = Object.fromEntries(mapData.map((region) => [region.id, owner(g, region)]).filter((entry): entry is [string, HouseId] => !!entry[1]));
  const ownerKey = mapData.map((region) => owners[region.id] ?? "").join("|");
  const latest = useRef({ g, selected, hover, decision, cue: action, owners });
  latest.current = { g, selected, hover, decision, cue: action, owners };
  const redraw = useRef<() => void>(() => {});
  const scheduleDraw = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => { frame.current = null; redraw.current(); });
  }, []);
  const viewportLayout = (): CanvasViewport => {
    const element = canvas.current;
    return canvasViewport(element?.clientWidth ?? 0, element?.clientHeight ?? 0);
  };
  const anchorFromClient = (clientX: number, clientY: number): CameraPoint => {
    const rect = canvas.current?.getBoundingClientRect();
    return rect ? { x: clientX - rect.left, y: clientY - rect.top } : { x: 0, y: 0 };
  };
  const paintCamera = (next: MapCamera) => { camera.current = next; scheduleDraw(); };
  const applyButton = (actionName: "in" | "out" | "100" | "fit") => paintCamera(canvasCameraButton(camera.current, actionName, viewportLayout()));

  redraw.current = () => {
    const element = canvas.current;
    if (!element) return;
    const width = element.clientWidth, height = element.clientHeight;
    if (!width || !height) return;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
    if (element.width !== pixelWidth || element.height !== pixelHeight) { element.width = pixelWidth; element.height = pixelHeight; }
    const context = element.getContext("2d");
    if (!context) return;
    context.setTransform(1, 0, 0, 1, 0, 0); context.clearRect(0, 0, pixelWidth, pixelHeight);
    const layout = canvasViewport(width, height);
    const scale = dpr * layout.fitScale * camera.current.scale;
    context.setTransform(scale, 0, 0, scale, dpr * (layout.offsetX + camera.current.tx), dpr * (layout.offsetY + camera.current.ty));
    const staticCanvas = staticLayer.current;
    if (staticCanvas) context.drawImage(staticCanvas, 0, 0, staticCanvas.width, staticCanvas.height, 0, 0, 800, 1400);
    drawDynamicMapLayer(context, latest.current);
    if (Math.round(camera.current.scale * 100) !== lastScale.current) {
      lastScale.current = Math.round(camera.current.scale * 100);
      setZoomPercent(lastScale.current);
      window.dispatchEvent(new CustomEvent("agot:map-zoom-state", { detail: { percent: lastScale.current } }));
    }
  };

  useEffect(() => {
    let cancelled = false;
    const layer = document.createElement("canvas"); layer.width = 1600; layer.height = 2800;
    const context = layer.getContext("2d");
    const relief = new Image();
    const paintStaticLayer = () => {
      if (cancelled || !context) return;
      context.setTransform(2, 0, 0, 2, 0, 0);
      drawStaticMapCanvas(context, l, undefined, relief.complete && relief.naturalWidth ? relief : undefined, latest.current.owners, palette);
      staticLayer.current = layer;
      scheduleDraw();
    };
    relief.onload = paintStaticLayer;
    relief.src = publicAsset("relief.webp");
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    paintStaticLayer();
    void fontsReady.then(paintStaticLayer);
    return () => { cancelled = true; };
  }, [l, ownerKey, scheduleDraw]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(scheduleDraw);
    observer.observe(element);
    scheduleDraw();
    return () => observer.disconnect();
  }, [scheduleDraw]);
  useEffect(() => { scheduleDraw(); }, [g, selected, hover, decision, action, scheduleDraw]);
  useEffect(() => { onPreview(hover); }, [hover, onPreview]);
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);

  useEffect(() => {
    const onZoomWheel = (event: Event) => {
      const detail = (event as CustomEvent<{ deltaY: number; clientX: number; clientY: number }>).detail;
      const anchor = anchorFromClient(detail.clientX, detail.clientY);
      const next = consumeCanvasWheel({ deltaY: detail.deltaY, ctrlKey: true, preventDefault() {}, stopPropagation() {} }, camera.current, anchor, viewportLayout());
      paintCamera(next);
    };
    const onZoomKey = (event: Event) => {
      const { action: actionName } = (event as CustomEvent<{ action: "in" | "out" | "100" | "fit" }>).detail;
      applyButton(actionName);
    };
    const onCompensate = (event: Event) => {
      const { factor } = (event as CustomEvent<{ factor: number }>).detail;
      const layout = viewportLayout();
      paintCamera(canvasZoomAt(camera.current, camera.current.scale * factor, { x: layout.width / 2, y: layout.height / 2 }, layout));
    };
    window.addEventListener("agot:map-zoom-wheel", onZoomWheel, { capture: true });
    window.addEventListener("agot:map-zoom-key", onZoomKey, { capture: true });
    window.addEventListener("agot:map-zoom-compensate", onCompensate, { capture: true });
    return () => {
      window.removeEventListener("agot:map-zoom-wheel", onZoomWheel, true);
      window.removeEventListener("agot:map-zoom-key", onZoomKey, true);
      window.removeEventListener("agot:map-zoom-compensate", onCompensate, true);
    };
  }, []);

  const previewArrow: ActionCue | null = action ?? (() => {
    if (g.phase === "combat" && g.combat?.step === "support") {
      const from = g.combat.supportAreas[g.combat.supportIndex];
      const house = from ? g.orderOwners?.[from] : undefined;
      return from && house ? { id: `support-preview-${from}`, kind: "support", house, from, to: g.combat.area } : null;
    }
    if ((decision.kind === "march" || decision.kind === "raid") && decision.areas.includes(hover)) {
      const kind = decision.kind === "raid" ? "raid" : "march";
      const from = pendingOrders(g, kind)[0]?.[0];
      const house = from ? g.orderOwners?.[from] : undefined;
      return from && house ? { id: `preview-${kind}-${from}-${hover}`, kind, house, from, to: hover } : null;
    }
    return null;
  })();
  latest.current.cue = previewArrow;
  latest.current.hover = hover;

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => anchorFromClient(event.clientX, event.clientY);
  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const point = pointFromEvent(event);
    pointers.current.set(event.pointerId, point);
    event.currentTarget.setPointerCapture(event.pointerId);
    const region = hitTestTerritory(mapPointFromViewport(point, camera.current, viewportLayout()));
    if (pointers.current.size > 1) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { camera: { ...camera.current }, start: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, startDistance: Math.hypot(b.x - a.x, b.y - a.y), midpoint: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, moved: false };
    } else gesture.current = { camera: { ...camera.current }, start: point, region, moved: false };
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = pointFromEvent(event);
    if (!pointers.current.has(event.pointerId)) {
      const hit = hitTestTerritory(mapPointFromViewport(point, camera.current, viewportLayout())) ?? "";
      if (hit !== hover) setHover(hit);
      return;
    }
    pointers.current.set(event.pointerId, point);
    const active = gesture.current;
    if (!active) return;
    if (pointers.current.size > 1) {
      const [a, b] = [...pointers.current.values()];
      const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distance = Math.hypot(b.x - a.x, b.y - a.y);
      if (active.startDistance && active.midpoint) {
        active.moved = true;
        const zoomed = canvasZoomAt(active.camera, active.camera.scale * (distance / active.startDistance), active.midpoint, viewportLayout());
        paintCamera({ ...zoomed, tx: zoomed.tx + midpoint.x - active.midpoint.x, ty: zoomed.ty + midpoint.y - active.midpoint.y });
      }
      return;
    }
    const dx = point.x - active.start.x, dy = point.y - active.start.y;
    if (!active.moved && Math.hypot(dx, dy) < 4) return;
    active.moved = true;
    paintCamera({ ...active.camera, tx: active.camera.tx + dx, ty: active.camera.ty + dy });
  };
  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const active = gesture.current;
    const point = pointFromEvent(event);
    const region = hitTestTerritory(mapPointFromViewport(point, camera.current, viewportLayout()));
    if (pointers.current.size === 1 && active && !active.moved) {
      if (region) onSelect(region); else onEmpty?.();
    }
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 1) {
      const remaining = [...pointers.current.entries()][0][1];
      gesture.current = { camera: { ...camera.current }, start: remaining, moved: true };
    } else gesture.current = null;
  };
  const handleDoubleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const point = anchorFromClient(event.clientX, event.clientY);
    if (hitTestTerritory(mapPointFromViewport(point, camera.current, viewportLayout()))) return;
    event.preventDefault();
    const layout = viewportLayout();
    paintCamera(canvasZoomAt(camera.current, camera.current.scale * 1.35, point, layout));
  };
  const handleWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    if (event.ctrlKey || event.metaKey) return;
    const point = anchorFromClient(event.clientX, event.clientY);
    paintCamera(consumeCanvasWheel(event, camera.current, point, viewportLayout()));
  };
  const handleKey = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      const adjacent = territory(selected).adjacentTo;
      const index = adjacent.indexOf(hover);
      onSelect(adjacent[(index + 1) % adjacent.length] ?? selected);
    } else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(hover || selected); }
  };

  return (
    <section className="panel mapPanel">
      <div className="panelHead"><h2><Compass />{t("Westeros campaign map", "מפת וסטרוז")}</h2></div>
      <ActionBanner cue={action} speed={actionSpeed} onSpeedChange={onActionSpeedChange} announcement={g.decisionAnnouncement} />
      <div className="mapField canvasMapField" dir="ltr">
        <canvas
          ref={canvas}
          className="westerosCanvas"
          aria-label={t("Interactive canvas map of Westeros. Drag to pan, use the wheel to zoom, or select a territory.", "מפת וסטרוז אינטראקטיבית. גררו להזזה, השתמשו בגלגלת להגדלה או בחרו אזור.")}
          role="application"
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={(event) => { pointers.current.delete(event.pointerId); gesture.current = null; }}
          onPointerLeave={() => { if (pointers.current.size === 0 && hover) setHover(""); }}
          onDoubleClick={handleDoubleClick}
          onWheel={handleWheel}
          onKeyDown={handleKey}
        />
        <div className="canvasZoomPill" aria-label={t("Map camera controls", "כלי מצלמה למפה")}>
          <button type="button" title={t("Zoom in map", "הגדל מפה")} aria-label={t("Zoom in map", "הגדל מפה")} onClick={() => applyButton("in")}>＋</button>
          <span className="zoomValue">{zoomPercent}%</span>
          <button type="button" title={t("Zoom out map", "הקטן מפה")} aria-label={t("Zoom out map", "הקטן מפה")} onClick={() => applyButton("out")}>−</button>
          <button type="button" title={t("Set map to 100%", "הצג מפה ב־100%")} aria-label={t("Set map to 100%", "הצג מפה ב־100%")} onClick={() => applyButton("100")}>100%</button>
          <button type="button" title={t("Fit map to screen", "התאם מפה למסך")} aria-label={t("Fit map to screen", "התאם מפה למסך")} onClick={() => applyButton("fit")}>⟲</button>
        </div>
        <CanvasCompass />
      </div>
      <div className="mapFooter">
        {[t("Stronghold", "מבצר"), t("Castle", "טירה"), t("Supply", "אספקה"), t("Power", "כוח")].map((label, index) => <span key={label}><b aria-hidden="true">{["♜", "♙", "▤", "♛"][index]}</b>{label}</span>)}
        <small>{t("Drag to explore", "גררו כדי לסייר")}</small>
      </div>
    </section>
  );
}
