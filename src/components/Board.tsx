import navalBorders from "../data/navalBorders.json";
import {
  PieceDefs,
  HouseShield,
  PortPiece,
  OrderPiece,
  UnitPiece,
  GarrisonSeal,
} from "./BoardPieces";
import type { MapDecision } from "../engine/planning";
import { useEffect, useRef, useState } from "react";
import {
  Minus,
  Plus,
  Maximize,
  Compass,
  Castle,
  Layers,
  ChevronDown,
} from "lucide-react";
import { mapData } from "../data/mapData";
import geometry from "../data/geometry.json";
import { areaName } from "../i18n";
import type { GameState } from "../types/game";
import { useText, territory, owner, palette, units } from "./shared";
const geo = geometry as Record<string, { x: number; y: number; d: string }>;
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
export function Board({
  g,
  selected,
  onSelect,
  onPreview,
  decision,
}: {
  decision: MapDecision;
  onPreview: (id: string) => void;
  g: GameState;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const { l, t } = useText();
  const [hover, H] = useState(""),
    [z, Z] = useState(() =>
      typeof window !== "undefined" && window.innerWidth < 640 ? 1.7 : 1,
    ),
    [view, V] = useState({ x: 371, y: 355 }),
    [details, D] = useState(true);
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<{
      x: number;
      y: number;
      cx: number;
      cy: number;
      moved: boolean;
    } | null>(null),
    skip = useRef(false);
  const target = territory(hover || selected);
  useEffect(() => {
    onPreview(hover);
  }, [hover, onPreview]);
  const ww = 850 / z,
    hh = 690 / z;
  function center(x: number, y: number) {
    V({
      x: Math.max(100, Math.min(640, x)),
      y: Math.max(100, Math.min(1250, y)),
    });
  }
  useEffect(() => {
    const p = geo[selected];
    const el = svg.current,
      transform = el?.getScreenCTM();
    if (!el || !transform) return;
    const point = new DOMPoint(p.x, p.y).matrixTransform(transform),
      box = el.getBoundingClientRect();
    if (
      point.x < box.left + 16 ||
      point.x > box.right - 16 ||
      point.y < box.top + 24 ||
      point.y > box.bottom - 16
    )
      center(p.x, p.y);
  }, [selected]);

  return (
    <section className="panel mapPanel">
      <div className="panelHead">
        <h2>
          <Compass />
          {t("Westeros campaign map", "מפת וסטרוז")}
        </h2>
        <button
          className="subtle"
          onClick={() => D(!details)}
          aria-pressed={details}
        >
          <Layers size={15} />
          {t("Details", "פרטים")} <ChevronDown size={12} />
        </button>
      </div>
      <div className="mapField" dir="ltr">
        <svg
          ref={svg}
          direction="ltr"
          {...{ dir: "ltr" }}
          aria-label={t(
            "Interactive map of Westeros",
            "מפה אינטראקטיבית של וסטרוז",
          )}
          viewBox={`${view.x - ww / 2} ${view.y - hh / 2} ${ww} ${hh}`}
          preserveAspectRatio={z <= 0.5 ? "xMidYMid meet" : "xMidYMid slice"}
          onPointerDown={(e) => {
            skip.current = false;
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              cx: view.x,
              cy: view.y,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const a = drag.current;
            if (!a || !svg.current) return;
            const dx = e.clientX - a.x,
              dy = e.clientY - a.y;
            if (!a.moved && Math.hypot(dx, dy) < 4) return;
            a.moved = true;
            skip.current = true;
            svg.current.setPointerCapture(e.pointerId);
            const k = 1 / (svg.current.getScreenCTM()?.a ?? 1);
            center(a.cx - dx * k, a.cy - dy * k);
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => {
            H("");
            if (!drag.current?.moved) drag.current = null;
          }}
        >
          <PieceDefs />
          <defs>
            <pattern
              id="water"
              width="40"
              height="20"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M1 7q4 -2 8 0t8 0 M24 14q3 -1 7 0"
                stroke="#ddd5af"
                fill="none"
                opacity=".32"
                strokeWidth=".9"
              />
            </pattern>
            <pattern
              id="gridMap"
              width="74"
              height="74"
              patternUnits="userSpaceOnUse"
            >
              <path d="M74 0H0V74" fill="none" stroke="#efe4ba" opacity=".24" />
            </pattern>
            <filter id="grain">
              <feTurbulence
                type="fractalNoise"
                baseFrequency=".65"
                numOctaves="3"
                stitchTiles="stitch"
              />
            </filter>
            <clipPath id="landclip">
              {mapData
                .filter((r) => r.type === "land")
                .map((r) => (
                  <path key={r.id} d={geo[r.id].d} />
                ))}
            </clipPath>
          </defs>
          <rect x="-2000" y="-2000" width="4700" height="5400" fill="#5796ad" />
          <rect
            x="-2000"
            y="-2000"
            width="4700"
            height="5400"
            fill="url(#water)"
          />
          <rect
            x="-2000"
            y="-2000"
            width="4700"
            height="5400"
            fill="url(#gridMap)"
          />
          {navalBorders.map((d, i) => (
            <path key={i} d={d} fill="none" stroke="#c22525" strokeWidth="3" />
          ))}
          {mapData
            .filter((r) => r.type === "land")
            .map((r) => (
              <path
                key={r.id}
                d={geo[r.id].d}
                fill={terrain(r.id)}
                stroke="#e8efd9"
                strokeWidth="7"
              />
            ))}
          <image
            href="/relief.webp"
            x="-10"
            y="-10"
            width="770"
            height="1400"
            preserveAspectRatio="none"
            clipPath="url(#landclip)"
            style={{ filter: "grayscale(1) contrast(1.08)" }}
            opacity=".2"
          />
          {mapData
            .filter((r) => r.type === "land")
            .map((r) => (
              <g key={r.id}>
                <path
                  d={geo[r.id].d}
                  fill="none"
                  stroke="#333d33"
                  strokeWidth="3.8"
                />
                <path
                  d={geo[r.id].d}
                  fill="none"
                  stroke="#f6edd3"
                  strokeWidth="1.4"
                />
              </g>
            ))}
          <text x="622" y="502" className="waterPlace" textAnchor="middle">
            {t("The Bite", "הנגיסה")}
          </text>
          {mapData.map((r) => {
            const p = geo[r.id],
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
                role="button"
                tabIndex={0}
                aria-label={areaName(l, r)}
                aria-pressed={selected === r.id}
                onMouseEnter={() => {
                  if (!drag.current) H(r.id);
                }}
                onMouseLeave={() => H("")}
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
                <path
                  d={r.type === "port" ? "" : p.d}
                  fill={
                    r.type === "sea"
                      ? "transparent"
                      : current
                        ? "#e4b859"
                        : adj
                          ? r.type === "port"
                            ? "#bf96ab"
                            : "#f3e1ae"
                          : "transparent"
                  }
                  className={live ? "legal" : ""}
                  fillOpacity={live ? 0.14 : current ? 0.05 : 0.035}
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
                  {r.type === "port" && <circle r="23" fill="transparent" />}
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
                      {details && castle && (
                        <use
                          href={"#" + castle + "-piece"}
                          x={-22}
                          y="-52"
                          width={castle === "fort" ? 44 : 36}
                          height={castle === "fort" ? 40 : 33}
                        />
                      )}
                      {details && o && (
                        <g transform={`translate(${castle ? -37 : 0} -25)`}>
                          <HouseShield house={o} />
                        </g>
                      )}
                      {details && (a.garrison || a.neutralForce) > 0 && (
                        <g transform="translate(24 -26)">
                          <GarrisonSeal n={a.garrison || a.neutralForce} />
                        </g>
                      )}
                    </>
                  )}
                  <g transform={`translate(0 ${r.type === "port" ? 34 : 0})`}>
                    {r.type === "land" && (
                      <path
                        d={`M${-width / 2} -12Q0 -14 ${width / 2} -12l-2 7 2 7Q0 4 ${-width / 2} 2l2-7Z`}
                        fill="#f5ead1"
                        stroke="#91784f"
                        strokeWidth=".9"
                      />
                    )}
                    <text
                      textAnchor="middle"
                      className={
                        r.type + " maplabel" + (r.id === selected ? " sel" : "")
                      }
                      fontSize={
                        big
                          ? 15
                          : r.type === "port"
                            ? 9
                            : r.type === "sea"
                              ? 17
                              : 11.7
                      }
                    >
                      {name}
                    </text>
                  </g>
                  {details && (
                    <>
                      <g transform={`translate(${-resources.length * 8.5} 10)`}>
                        {resources.map((k, i) => (
                          <use
                            key={i}
                            href={"#" + k + "-piece"}
                            x={i * 17}
                            width="17"
                            height="20"
                          />
                        ))}
                      </g>
                      <g
                        transform={`translate(${12 - a.units.length * 11} ${resources.length ? 40 : r.type === "port" ? 33 : 14})`}
                      >
                        {a.units.map((u, i) => (
                          <g key={i} transform={`translate(${i * 22} 0)`}>
                            <UnitPiece type={u.type} house={u.house} />
                          </g>
                        ))}
                      </g>
                    </>
                  )}
                  {g.orders[r.id] && (
                    <g transform="translate(26 7) scale(.7)">
                      <OrderPiece id={g.orders[r.id]} back={g.player} />
                    </g>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
        <div className="mapPlate">
          ✥ &nbsp; {t("ROYAL CARTOGRAPHY · PLATE I", "אטלס מלכותי · לוח א׳")}
        </div>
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
        <div className="zoom">
          <button
            title={t("Zoom in", "התקרבות")}
            onClick={() => Z(Math.min(3, z * 1.35))}
          >
            <Plus />
          </button>
          <button
            title={t("Zoom out", "התרחקות")}
            onClick={() => Z(Math.max(0.48, z / 1.35))}
          >
            <Minus />
          </button>
          <button
            title={t("Fit map", "הצגת כל המפה")}
            onClick={() => {
              Z(0.48);
              V({ x: 370, y: 690 });
            }}
          >
            <Maximize />
          </button>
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
