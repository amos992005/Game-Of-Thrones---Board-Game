import navalBorders from "../data/navalBorders.json";
import {
  MemoPieceDefs as PieceDefs,
  MemoHouseShield as HouseShield,
  MemoPortPiece as PortPiece,
  MemoOrderPiece as OrderPiece,
  MemoUnitPiece as UnitPiece,
  MemoGarrisonSeal as GarrisonSeal,
} from "./BoardPieces";
import type { MapDecision } from "../engine/planning";
import { pendingOrders } from "../engine/gameLoop";
import { memo, useEffect, useRef, useState } from "react";
import {
  Minus,
  Plus,
  RotateCcw,
  Compass,
} from "lucide-react";
import { mapData } from "../data/mapData";
import geometry from "../data/geometry.json";
import { areaName } from "../i18n";
import type { GameState } from "../types/game";
import { useText, territory, owner } from "./shared";
import { publicAsset } from "../utils/publicAsset";
import { cameraButton, consumeMapWheel, fitMapCamera, pinchMapCamera, FIT_MAP_SCALE, MAP_VIEW_CENTER, type MapCamera, type CameraPoint } from "../utils/mapCamera";
import { ActionAnimationOverlay, ActionBanner, type ActionCue, type ActionSpeed } from "./ActionAnimationOverlay";
const geo = geometry as Record<
  string,
  {
    x: number;
    y: number;
    d: string;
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
// Terrain bands follow the printed regions rather than array order.
const terrainBands: [string, string][] = [
  [
    "#dcefe9",
    "winterfell karhold castle-black the-stony-shore white-harbor widows-watch",
  ],
  [
    "#9bc9af",
    "greywater-watch moat-cailin flints-finger seagard the-twins riverrun harrenhal",
  ],
  [
    "#a6bd79",
    "highgarden the-reach kingswood dornish-marches oldtown three-towers the-arbor blackwater kings-landing storms-end",
  ],
  ["#e7b46b", "sunspear starfall yronwood salt-shore princes-pass the-boneway"],
  [
    "#d7bd84",
    "lannisport the-eyrie the-mountains-of-the-moon the-fingers stoney-sept searoad-marches pyke crackclaw-point dragonstone",
  ],
];
const terrain = (id: string) =>
  terrainBands.find(([, ids]) => ids.split(" ").includes(id))?.[0] ?? "#c7c298";
const wrapSeaLabel = (name: string, limit = 11) => {
  const lines: string[] = [];
  for (const word of name.split(/\s+/)) {
    const last = lines.length - 1;
    if (last >= 0 && `${lines[last]} ${word}`.length <= limit)
      lines[last] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
};
const landRegions = mapData.filter((region) => region.type === "land");
const seaRegions = mapData.filter((region) => region.type === "sea");
const StaticMapBase = memo(function StaticMapBase() {
  const { t } = useText();
  return (
    <>
      <PieceDefs />
      <defs><clipPath id="landclip">{landRegions.map((region) => <path key={region.id} d={geo[region.id].d} />)}</clipPath></defs>
      <rect x="-2000" y="-2000" width="4700" height="5400" fill="#5796ad" />
      {navalBorders.map((d, i) => <g key={i} pointerEvents="none"><path d={d} fill="none" stroke="rgba(210,235,255,.65)" strokeWidth="2.2" strokeDasharray="9 8" /></g>)}
      {landRegions.map((region) => <path key={region.id} d={geo[region.id].d} fill={terrain(region.id)} stroke="#e8efd9" strokeWidth="7" />)}
      {seaRegions.map((region) => <g key={`sea-border-${region.id}`} pointerEvents="none"><path d={geo[region.id].d} fill="none" stroke="rgba(210,235,255,.65)" strokeWidth="2.2" strokeDasharray="9 8" /></g>)}
      <image href={publicAsset("relief.webp")} x="-10" y="-10" width="770" height="1400" preserveAspectRatio="none" clipPath="url(#landclip)" />
      {landRegions.map((region) => <g key={`coast-${region.id}`} pointerEvents="none"><path d={geo[region.id].d} fill="none" stroke="#333d33" strokeWidth="3.8" /><path d={geo[region.id].d} fill="none" stroke="#f6edd3" strokeWidth="1.4" /></g>)}
      <text x="622" y="502" className="waterPlace" textAnchor="middle">{t("The Bite", "הנגיסה")}</text>
    </>
  );
});


export function Board({
  g,
  selected,
  onSelect,
  onPreview,
  onEmpty,
  decision,
  action,
  actionSpeed,
  onActionSpeedChange,
}: {
  decision: MapDecision;
  action: ActionCue | null;
  actionSpeed: ActionSpeed;
  onActionSpeedChange: (speed: ActionSpeed) => void;
  onPreview: (id: string) => void;
  onEmpty?: () => void;
  g: GameState;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const { l, t } = useText();
  const [hover, H] = useState("");
  const details = true;
  const svg = useRef<SVGSVGElement>(null),
    mapViewport = useRef<HTMLDivElement>(null),
    zoomIndicator = useRef<HTMLSpanElement>(null),
    mapContent = useRef<SVGGElement>(null),
    camera = useRef<MapCamera>(fitMapCamera()),
    pendingCamera = useRef<MapCamera | null>(null),
    frame = useRef<number | null>(null),
    skip = useRef(false),
    pointers = useRef(new Map<number, CameraPoint>()),
    gesture = useRef<{ camera: MapCamera; point: CameraPoint; clientX: number; clientY: number; distance?: number; midpoint?: CameraPoint; region?: string; moved: boolean } | null>(null);
  const eventPoint = (event: { clientX: number; clientY: number }): CameraPoint => {
    const root = svg.current;
    if (!root) return MAP_VIEW_CENTER;
    const point = root.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const mapped = point.matrixTransform(root.getScreenCTM()?.inverse());
    return { x: mapped.x, y: mapped.y };
  };
  const paintCamera = (next: MapCamera) => {
    camera.current = next;
    pendingCamera.current = next;
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const pending = pendingCamera.current;
      pendingCamera.current = null;
      if (pending && mapContent.current) {
        const matrix = svg.current?.getScreenCTM();
        if (matrix) mapContent.current.style.transform = `translate3d(${pending.tx * matrix.a}px, ${pending.ty * matrix.d}px, 0) scale(${FIT_MAP_SCALE * pending.scale})`;
        if (zoomIndicator.current) zoomIndicator.current.textContent = `${Math.round(pending.scale * 100)}%`;
      }
    });
  };
  const wheelAnchor = (e: WheelEvent) => {
    const root = svg.current;
    if (!root) return MAP_VIEW_CENTER;
    const point = root.createSVGPoint();
    point.x = e.clientX;
    point.y = e.clientY;
    const mapped = point.matrixTransform(root.getScreenCTM()?.inverse());
    return { x: mapped.x, y: mapped.y };
  };
  useEffect(() => {
    const viewport = mapViewport.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      const next = consumeMapWheel(event, camera.current, wheelAnchor(event));
      paintCamera(next);
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, []);
  useEffect(() => {
    paintCamera(camera.current);
    const resize = () => paintCamera(camera.current);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);
  function center(x: number, y: number) {
    const scale = FIT_MAP_SCALE * camera.current.scale;
    paintCamera({ ...camera.current, tx: MAP_VIEW_CENTER.x - x * scale, ty: MAP_VIEW_CENTER.y - y * scale });
  }
  useEffect(() => {
    const p = geo[selected];
    const el = svg.current, transform = mapContent.current?.getScreenCTM();
    if (!el || !transform || !p) return;
    const point = new DOMPoint(p.x, p.y).matrixTransform(transform), box = el.getBoundingClientRect();
    if (point.x < box.left + 16 || point.x > box.right - 16 || point.y < box.top + 24 || point.y > box.bottom - 16) center(p.x, p.y);
  }, [selected]);
  const target = territory(hover || selected);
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
  useEffect(() => {
    onPreview(hover);
  }, [hover, onPreview]);

  return (
    <section className="panel mapPanel">
      <div className="panelHead">
        <h2>
          <Compass />
          {t("Westeros campaign map", "מפת וסטרוז")}
        </h2>

      </div>
      <ActionBanner cue={action} speed={actionSpeed} onSpeedChange={onActionSpeedChange} announcement={g.decisionAnnouncement} />
      <div ref={mapViewport} className="mapField" dir="ltr">
        <svg
          ref={svg}
          direction="ltr"
          {...{ dir: "ltr" }}
          aria-label={t(
            "Interactive map of Westeros",
            "מפה אינטראקטיבית של וסטרוז",
          )}
          onClick={(event) => { if (skip.current) { skip.current = false; return; } if (!(event.target as Element).closest?.(".region")) onEmpty?.(); }}
          viewBox="0 0 850 690"
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={(e) => {
            e.preventDefault();
            skip.current = false;
            const point = eventPoint(e);
            const region = (e.target as Element).closest?.(".region")?.getAttribute("data-area-id") ?? undefined;
            pointers.current.set(e.pointerId, point);
            e.currentTarget.setPointerCapture(e.pointerId);
            if (pointers.current.size >= 2) {
              const [a, b] = [...pointers.current.values()];
              gesture.current = { camera: camera.current, point, clientX: e.clientX, clientY: e.clientY, distance: Math.hypot(b.x-a.x,b.y-a.y), midpoint: {x:(a.x+b.x)/2,y:(a.y+b.y)/2}, moved: false };
            } else gesture.current = { camera: camera.current, point, clientX: e.clientX, clientY: e.clientY, region, moved: false };
          }}
          onPointerMove={(e) => {
            if (!pointers.current.has(e.pointerId)) return;
            const point = eventPoint(e);
            pointers.current.set(e.pointerId, point);
            const active = gesture.current;
            if (!active) return;
            if (pointers.current.size >= 2) {
              const [a,b] = [...pointers.current.values()];
              const midpoint = {x:(a.x+b.x)/2,y:(a.y+b.y)/2};
              if (!active.distance || !active.midpoint) {
                gesture.current = {camera:camera.current,point,clientX:e.clientX,clientY:e.clientY,distance:Math.hypot(b.x-a.x,b.y-a.y),midpoint,moved:true};
                return;
              }
              active.moved = true; skip.current = true;
              const fakeEvent = {preventDefault:()=>e.preventDefault(),stopPropagation:()=>e.stopPropagation()};
              paintCamera(pinchMapCamera(fakeEvent, active.camera, active.distance, Math.hypot(b.x-a.x,b.y-a.y), active.midpoint, midpoint));
              return;
            }
            const dx = point.x-active.point.x, dy = point.y-active.point.y;
            if (!active.moved && Math.hypot(e.clientX-active.clientX,e.clientY-active.clientY) < 5) return;
            active.moved = true; skip.current = true;
            paintCamera({...active.camera,tx:active.camera.tx+dx,ty:active.camera.ty+dy});
          }}
          onPointerUp={(e) => {
            const ended = gesture.current;
            if (pointers.current.size === 1 && ended && !ended.moved && ended.region) {
              onSelect(ended.region);
              skip.current = true;
            }
            pointers.current.delete(e.pointerId);
            if (pointers.current.size === 1) {
              const [id, point] = [...pointers.current.entries()][0];
              gesture.current = {camera:camera.current,point,clientX:e.clientX,clientY:e.clientY,moved:true};
            } else gesture.current = null;
          }}
          onPointerCancel={(e) => { pointers.current.delete(e.pointerId); gesture.current = null; }}
          onPointerLeave={() => { if (pointers.current.size === 0) H(""); }}
        >
          <g ref={mapContent} className="mapScene">
            <StaticMapBase />
            {mapData.map((r) => {
              const p = geo[r.id],
                labelX = p.labelX ?? p.x,
                labelY = p.labelY ?? p.y,
                unitX = p.unitX ?? p.x,
                unitY = p.unitY ?? p.y,
                orderX =
                  p.orderX ?? (r.type === "land" ? p.x + 26 : unitX + 26),
                orderY = p.orderY ?? (r.type === "land" ? p.y + 7 : unitY + 7),
                current = r.id === target.id,
                adj = target.adjacentTo.includes(r.id),
                o = owner(g, r),
                a = g.areas[r.id],
                big = !!r.houseHome;
              const resources = [
                ...Array(r.supplyBarrels ?? 0).fill("barrel"),
                ...Array(r.powerCrowns ?? 0).fill("crown"),
              ];
              const castle =
                r.castleType === "stronghold"
                  ? "fort"
                  : r.castleType === "castle"
                    ? "castle"
                    : null;
              const live = decision.areas.includes(r.id),
                name = areaName(l, r),
                width = name.length * (big ? 8 : 6.4) + 15;
              const activate = () => {
                if (!skip.current) onSelect(r.id);
              };
              return (
                <g
                  key={r.id}
                  className="region"
                  data-area-id={r.id}
                  role="button"
                  tabIndex={0}
                  aria-label={areaName(l, r)}
                  aria-pressed={selected === r.id}
                  onMouseEnter={() => {
                    if (pointers.current.size === 0) H(r.id);
                  }}
                  onMouseLeave={() => { if (pointers.current.size === 0) H(""); }}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) {
                      H(r.id);
                      center(p.x, p.y);
                    }
                  }}
                  onBlur={() => H("")}
                  onClick={activate}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(r.id);
                    }
                  }}
                >
                  {r.type === "port" && <circle cx={p.x} cy={p.y} r="23" fill="transparent" />}
                  <path
                    d={r.type === "port" ? "" : p.d}
                    fill="transparent"
                    className={live ? "legal" : ""}
                    stroke={
                      live && r.type === "land"
                        ? "#d9a63f"
                        : r.type === "sea"
                          ? "none"
                          : current
                            ? "#955e1b"
                            : adj
                              ? r.type === "port"
                                ? "#87647c"
                                : "#95824b"
                              : "none"
                    }
                    strokeWidth={
                      live && r.type === "land" ? 1.8 : current ? 3 : 1
                    }
                  />
                  <g transform={`translate(${p.x} ${p.y})`}>
                    <title>{areaName(l, r)}</title>
                    {(live || current) && r.type !== "land" && (
                      <circle
                        className="eligibleRing"
                        r={r.type === "port" ? 25 : 22}
                      />
                    )}
                    {r.type === "port" ? (
                      <PortPiece />
                    ) : (
                      <>
                        {castle && (
                          <use
                            href={"#" + castle + "-piece"}
                            x={-22}
                            y="-52"
                            width={castle === "fort" ? 44 : 36}
                            height={castle === "fort" ? 40 : 33}
                          />
                        )}
                        {o && (
                          <g
                            transform={`translate(${p.shieldX !== undefined ? p.shieldX - p.x : r.type === "sea" ? unitX - p.x - 37 : castle ? -37 : 0} ${p.shieldY !== undefined ? p.shieldY - p.y : r.type === "sea" ? unitY - p.y - 25 : -25})`}
                          >
                            <HouseShield house={o} />
                          </g>
                        )}
                      </>
                    )}
                    <g
                      transform={`translate(${labelX - p.x} ${labelY - p.y + (r.type === "port" ? 0 : 0)})`}
                    >
                      <text
                        textAnchor="middle"
                        className={
                          r.type +
                          " maplabel" +
                          (r.id === selected ? " sel" : "")
                        }
                        fontSize={
                          big
                            ? 15
                            : r.type === "port"
                              ? 9
                              : r.type === "sea"
                                ? 11.5
                                : 11.7
                        }
                      >
                        {r.type === "sea"
                          ? wrapSeaLabel(name).map((line, index, lines) => (
                              <tspan
                                key={index}
                                x="0"
                                dy={
                                  index === 0
                                    ? `${-0.55 * (lines.length - 1)}em`
                                    : "1.1em"
                                }
                              >
                                {line}
                              </tspan>
                            ))
                          : name}
                      </text>
                    </g>
                    {details && <g className="resourceMarks" transform={`translate(${unitX - p.x - resources.length * 8.5} ${unitY - p.y + (r.type === "land" ? 10 : 0)})`}>{resources.map((k, i) => <use key={i} href={"#" + k + "-piece"} x={i * 17} width="17" height="20" />)}</g>}
                    <g transform={`translate(${r.type === "land" ? -(a.units.length - 1) * 21 : unitX - p.x - (a.units.length - 1) * 21} ${r.type === "land" ? (resources.length ? 42 : 18) : unitY - p.y})`}>
                      {a.units.map((u, i) => <g key={i} transform={`translate(${i * 42} 0)`}><UnitPiece type={u.type} house={u.house} /></g>)}
                    </g>
                    {details && (a.garrison || a.neutralForce) > 0 && <g transform="translate(24 -26)"><GarrisonSeal n={a.garrison || a.neutralForce} /></g>}
                    {g.orders[r.id] && (
                      <g
                        transform={`translate(${orderX - p.x} ${orderY - p.y}) scale(1)`}
                      >
                        <OrderPiece id={g.orders[r.id]} back={g.phase === "planning" ? g.orderOwners?.[r.id] : undefined} />
                      </g>
                    )}
                  </g>
                </g>
              );
            })}
            <ActionAnimationOverlay cue={previewArrow} speed={actionSpeed} />
          </g>
        </svg>
        <div className="compassRose">
          <span>N</span>
          <svg viewBox="0 0 60 60" width="47" aria-hidden="true">
            <circle cx="30" cy="30" r="17" fill="none" stroke="#596d5f" />
            <circle cx="30" cy="30" r="13" fill="none" stroke="#697968" />
            {[0, 90, 180, 270].map((a) => (
              <g key={a} transform={`rotate(${a} 30 30)`}>
                <path d="M30 2L35 30H30Z" fill="#586858" />
                <path
                  d="M30 2L25 30H30Z"
                  fill="#d6cb9f"
                  stroke="#586858"
                  strokeWidth=".7"
                />
              </g>
            ))}
          </svg>
        </div>
        <div className="zoom" aria-label={t("Map camera controls", "כלי מצלמה למפה")}>
          <button title={t("Zoom in map", "הגדל מפה")} aria-label={t("Zoom in map", "הגדל מפה")} onClick={() => paintCamera(cameraButton(camera.current,"in"))}><Plus /></button>
          <button title={t("Zoom out map", "הקטן מפה")} aria-label={t("Zoom out map", "הקטן מפה")} onClick={() => paintCamera(cameraButton(camera.current,"out"))}><Minus /></button>
          <button className="zoomHundred" title={t("Set map to 100%", "הצג מפה ב־100%")} aria-label={t("Set map to 100%", "הצג מפה ב־100%")} onClick={() => paintCamera(cameraButton(camera.current,"100"))}>100%</button>
          <span ref={zoomIndicator} className="zoomValue" aria-label={t("Current map zoom", "הגדלת מפה נוכחית")}>100%</span>
          <button title={t("Reset and fit map to screen", "איפוס מפה למסך")} aria-label={t("Reset and fit map to screen", "איפוס מפה למסך")} onClick={() => paintCamera(cameraButton(camera.current,"fit"))}><RotateCcw /></button>
        </div>
      </div>
      <div className="mapFooter">
        {(["fort", "castle", "barrel", "crown"] as const).map((k, i) => (
          <span key={k}>
            <svg viewBox="0 0 28 28">
              <use href={"#" + k + "-piece"} width="28" height="28" />
            </svg>
            {
              [
                t("Stronghold", "מבצר"),
                t("Castle", "טירה"),
                t("Supply", "אספקה"),
                t("Power", "כוח"),
              ][i]
            }
          </span>
        ))}
        <small>{t("Drag to explore", "גררו כדי לסייר")}</small>
      </div>
    </section>
  );
}
