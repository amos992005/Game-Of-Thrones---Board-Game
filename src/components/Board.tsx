import { useEffect, useRef, useState } from "react";
import {
  Minus,
  Plus,
  Maximize,
  Compass,
  Anchor,
  Castle,
  Mountain,
  Layers,
  ChevronDown,
  Crown,
  Barrel,
  Shield,
  Flag,
  Ship,
  Swords,
  ChessKnight,
} from "lucide-react";
import { mapData } from "../data/mapData";
import geometry from "../data/geometry.json";
import { areaName } from "../i18n";
import type { GameState } from "../types/game";
import { useText, territory, owner, palette, units } from "./shared";
const geo = geometry as Record<string, { x: number; y: number; d: string }>;
const colors = [
  "#bdad82",
  "#c9b88c",
  "#cebd93",
  "#b4ac85",
  "#c2b58b",
  "#b4ad84",
];
export function Board({
  g,
  selected,
  onSelect,
  onPreview,
}: {
  onPreview: (id: string) => void;
  g: GameState;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const { l, t } = useText();
  const [hover, H] = useState(""),
    [z, Z] = useState(1),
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
  const icons = [Swords, ChessKnight, Ship, Flag];
  return (
    <section className="panel mapPanel">
      <div className="panelHead">
        <h2>
          <Compass />
          {t("Map of Westeros", "מפת וסטרוז")}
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
          <rect x="-2000" y="-2000" width="4700" height="5400" fill="#849d98" />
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
          {mapData
            .filter((r) => r.type === "land")
            .map((r) => (
              <path
                key={r.id}
                d={geo[r.id].d}
                fill="none"
                stroke="#d1d0ac"
                strokeWidth="8"
              />
            ))}
          {mapData.map((r, i) => (
            <path
              key={r.id}
              d={geo[r.id].d}
              fill={
                r.type === "land"
                  ? colors[i % 6]
                  : r.type === "port"
                    ? "#778e86"
                    : "transparent"
              }
              stroke={r.type === "sea" ? "#7b9189" : "#79775c"}
              strokeWidth={r.type === "land" ? 1.5 : 0.75}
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
            opacity=".72"
          />
          <g pointerEvents="none">
            {mapData
              .filter((r) => r.type === "land")
              .map((r) => (
                <path
                  key={r.id}
                  d={geo[r.id].d}
                  fill="none"
                  stroke="#655b3f"
                  strokeWidth="1.4"
                />
              ))}
          </g>
          <rect
            pointerEvents="none"
            x="-400"
            y="-500"
            width="1600"
            height="2400"
            filter="url(#grain)"
            opacity=".14"
            style={{ mixBlendMode: "multiply" }}
          />
          {mapData.map((r) => {
            const p = geo[r.id],
              current = r.id === target.id,
              adj = target.adjacentTo.includes(r.id),
              o = owner(g, r),
              a = g.areas[r.id],
              big = !!r.houseHome;
            const badges = [
              ...(r.castleType && r.castleType !== "none"
                ? [[Castle, r.castleType === "stronghold" ? 2 : 1] as const]
                : []),
              ...(r.supplyBarrels ? [[Barrel, r.supplyBarrels] as const] : []),
              ...(r.powerCrowns ? [[Crown, r.powerCrowns] as const] : []),
              ...(a.garrison || a.neutralForce
                ? [[Shield, a.garrison || a.neutralForce] as const]
                : []),
              ...units.flatMap((u, i) => {
                const n = a.units.filter((v) => v.type === u).length;
                return n ? [[icons[i], n] as const] : [];
              }),
            ];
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
                  d={p.d}
                  fill={
                    current
                      ? "#e4b859"
                      : adj
                        ? r.type === "sea"
                          ? "#97cfde"
                          : r.type === "port"
                            ? "#bf96ab"
                            : "#f3e1ae"
                        : "transparent"
                  }
                  fillOpacity={current ? 0.25 : 0.17}
                  stroke={
                    current
                      ? "#955e1b"
                      : adj
                        ? r.type === "sea"
                          ? "#4b8187"
                          : r.type === "port"
                            ? "#87647c"
                            : "#95824b"
                        : "none"
                  }
                  strokeWidth={current ? 3 : 1}
                />
                <g transform={`translate(${p.x} ${p.y})`}>
                  <title>{areaName(l, r)}</title>
                  {o && (
                    <g transform="translate(0 -21)">
                      <path
                        d="M-12 -12H12V2Q10 10 0 15Q-10 10 -12 2Z"
                        fill="#343c34"
                        stroke={palette[o]}
                        strokeWidth="1.3"
                      />
                      <image
                        style={{ filter: "brightness(0) invert(.88)" }}
                        href={`/sigils/${o}.svg`}
                        x="-10"
                        y="-10"
                        width="20"
                        height="20"
                      />
                    </g>
                  )}
                  {r.type === "port" && (
                    <Anchor x="-6" y="-14" width="12" height="12" />
                  )}
                  <text
                    textAnchor="middle"
                    className={r.type + " maplabel"}
                    fontSize={
                      big
                        ? 18
                        : r.type === "port"
                          ? 8
                          : r.type === "sea"
                            ? 16
                            : 12.5
                    }
                  >
                    {areaName(l, r)}
                  </text>
                  {details && (
                    <g transform={`translate(${-badges.length * 8},5)`}>
                      {badges.map(([Icon, n], i) => (
                        <g key={i} transform={`translate(${i * 16} 0)`}>
                          <rect
                            x="-1"
                            y="0"
                            width="16"
                            height="10"
                            rx="2"
                            fill="#efe8cf"
                            opacity=".85"
                          />
                          <Icon
                            x="0"
                            y="1"
                            width="9"
                            height="8"
                            color="#514a37"
                          />
                          <text x="9" y="8" fontSize="8" fill="#413d30">
                            {n}
                          </text>
                        </g>
                      ))}
                    </g>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
        <div className="mapPlate">✧ &nbsp; {t("WESTEROS", "וסטרוז")}</div>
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
        <span>
          <Mountain />
          {t("Land", "יבשה")}
        </span>
        <span>
          <Compass />
          {t("Sea", "ים")}
        </span>
        <span>
          <Anchor />
          {t("Port", "נמל")}
        </span>
        <small>{t("Drag to explore", "גררו כדי לסייר")}</small>
      </div>
    </section>
  );
}
