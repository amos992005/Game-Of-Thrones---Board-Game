import { Castle, Coins, FastForward, Swords } from "lucide-react";
import geometry from "../data/geometry.json";
import { mapData } from "../data/mapData";
import { areaName } from "../i18n";
import type { GameState, HouseId, Unit } from "../types/game";
import { Sigil, useText } from "./shared";

export type ActionCue = {
  id: string;
  kind: "march" | "raid" | "power" | "muster" | "combat";
  house: HouseId;
  from: string;
  to?: string;
  amount?: number;
  unit?: Unit;
};
export type ActionSpeed = "normal" | "fast";
type Point = { x: number; y: number };
const points = geometry as Record<string, Point>;
const area = (id: string, lang: "en" | "he") => {
  const region = mapData.find((item) => item.id === id);
  return region ? areaName(lang, region) : id;
};

function newUnitLocation(previous: GameState, next: GameState, house: HouseId) {
  for (const [id, region] of Object.entries(next.areas)) {
    const unit = region.units.find((candidate) => {
      if (candidate.house !== house) return false;
      const oldTypeCount = previous.areas[id].units.filter((old) => old.house === house && old.type === candidate.type).length;
      const newTypeCount = region.units.filter((current) => current.house === house && current.type === candidate.type).length;
      return newTypeCount > oldTypeCount;
    });
    if (unit) return { to: id, unit: unit.type };
  }
  return undefined;
}

export function inferActionCue(previous: GameState, next: GameState): ActionCue | null {
  const keys = [
    ["raids", "resolvedRaids", "raid"],
    ["marches", "resolvedMarches", "march"],
    ["power", "resolvedPower", "power"],
  ] as const;
  for (const [phase, resolvedKey, kind] of keys) {
    if (previous.phase !== phase || !next.turn) continue;
    const before = previous.turn?.[resolvedKey] ?? [];
    const after = next.turn[resolvedKey] ?? [];
    const from = after.find((id) => !before.includes(id));
    if (!from) continue;
    const house = previous.orderOwners?.[from] ?? next.orderOwners?.[from];
    if (!house) continue;
    if (kind === "march") {
      const battle = next.combat?.from === from ? next.combat : undefined;
      const moved = newUnitLocation(previous, next, house);
      const to = battle?.area ?? moved?.to;
      return { id: `${kind}-${from}-${Date.now()}`, kind: battle ? "combat" : "march", house, from, to, unit: moved?.unit };
    }
    if (kind === "raid") return { id: `${kind}-${from}-${Date.now()}`, kind, house, from };
    const increase = next.houses[house].power - previous.houses[house].power;
    if (increase > 0) return { id: `power-${from}-${Date.now()}`, kind: "power", house, from, amount: increase };
    const spawned = newUnitLocation(previous, next, house);
    if (spawned) return { id: `muster-${from}-${Date.now()}`, kind: "muster", house, from, to: spawned.to, unit: spawned.unit };
  }
  return null;
}

export function ActionBanner({
  cue,
  speed,
  onSpeedChange,
  announcement,
}: {
  cue: ActionCue | null;
  speed: ActionSpeed;
  onSpeedChange: (speed: ActionSpeed) => void;
  announcement?: { en: string; he: string };
}) {
  const { t, l, w } = useText();
  if (announcement) return <div className="actionBanner" role="status" aria-live="polite"><span className="actionBannerCopy"><strong>{t(announcement.en, announcement.he)}</strong><small>{t("Bot decision", "החלטת בוט")}</small></span></div>;
  if (!cue) return null;
  const from = area(cue.from, l), to = cue.to ? area(cue.to, l) : "";
  const title = cue.kind === "march"
    ? t(`House ${w(cue.house)} marches from ${from} to ${to || from}`, `בית ${w(cue.house)} צועד מ${from} אל ${to || from}`)
    : cue.kind === "combat"
      ? t(`Clash at ${to || from}`, `קרב ב${to || from}`)
      : cue.kind === "raid"
        ? t(`House ${w(cue.house)} raids ${to || "an adjacent order"}`, `בית ${w(cue.house)} פושט על ${to || "פקודה סמוכה"}`)
        : cue.kind === "power"
          ? t(`House ${w(cue.house)} collects +${cue.amount ?? 0} Power at ${from}`, `בית ${w(cue.house)} אוסף +${cue.amount ?? 0} כוח ב${from}`)
          : t(`House ${w(cue.house)} musters ${w(cue.unit ?? "footman")} at ${to || from}`, `בית ${w(cue.house)} מגייס ${w(cue.unit ?? "footman")} ב${to || from}`);
  const Icon = cue.kind === "march" ? FastForward : cue.kind === "combat" || cue.kind === "raid" ? Swords : cue.kind === "muster" ? Castle : Coins;
  return (
    <div className={`actionBanner ${speed === "fast" ? "speedFast" : ""}`} key={cue.id} role="status" aria-live="polite">
      <span className="actionHouse"><Sigil id={cue.house} size={23} /></span>
      <Icon className="actionOrderIcon" size={20} />
      <span className="actionBannerCopy"><strong>{title}</strong><small>{t("Action resolving", "הפעולה מתבצעת")}</small></span>
      <div className="actionSpeed" aria-label={t("Animation speed", "מהירות האנימציה")}>
        <button type="button" aria-pressed={speed === "normal"} onClick={() => onSpeedChange("normal")}>{t("Normal", "רגיל")}</button>
        <button type="button" aria-pressed={speed === "fast"} onClick={() => onSpeedChange("fast")}>{t("Fast", "מהיר")}</button>
      </div>
    </div>
  );
}

export function ActionAnimationOverlay({ cue, speed }: { cue: ActionCue | null; speed: ActionSpeed }) {
  if (!cue) return null;
  const start = points[cue.from], end = points[cue.to ?? cue.from] ?? start;
  if (!start || !end) return null;
  const pathId = `action-path-${cue.id.replace(/[^a-z0-9-]/gi, "")}`;
  const line = `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
  const duration = speed === "fast" ? "0.42s" : "0.95s";
  const midX = (start.x + end.x) / 2, midY = (start.y + end.y) / 2;
  return (
    <g className={`mapActionFx mapAction-${cue.kind} ${speed === "fast" ? "mapActionFast" : ""}`} pointerEvents="none">
      <defs>
        <path id={pathId} d={line} />
        <marker id={`${pathId}-arrow`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill="currentColor" />
        </marker>
      </defs>
      {cue.kind === "march" || cue.kind === "combat" ? (
        <>
          <path d={line} className="marchGlow" markerEnd={`url(#${pathId}-arrow)`} />
          <text className="movingUnit" fontSize="22">
            <textPath href={`#${pathId}`} startOffset="0%">♟<animate attributeName="startOffset" from="0%" to="100%" dur={duration} fill="freeze" /></textPath>
          </text>
          <circle cx={end.x} cy={end.y} r="25" className="destinationPulse" />
          {cue.kind === "combat" && <text x={end.x} y={end.y} className="clashGlyph" textAnchor="middle">⚔</text>}
        </>
      ) : cue.kind === "raid" ? (
        <>
          <path d={line} className="raidSlash" />
          <g transform={`translate(${end.x + 30} ${end.y + 2})`} className="shatterOrderToken">
            <circle r="15" />
            <path d="M-7 -5L7 5M7 -5L-7 5" />
          </g>
          <text x={end.x} y={end.y} className="raidBurst" textAnchor="middle">💥</text>
        </>
      ) : cue.kind === "power" ? (
        <>
          <circle cx={start.x} cy={start.y} r="26" className="powerPulse" />
          <text x={start.x} y={start.y - 25} className="floatingPower" textAnchor="middle">+{cue.amount ?? 0} 👑</text>
        </>
      ) : (
        <>
          <circle cx={end.x} cy={end.y} r="27" className="destinationPulse musterPulse" />
          <text x={end.x} y={end.y - 28} className="musterGlyph" textAnchor="middle">🛡️ +{cue.unit === "ship" ? "🚢" : cue.unit === "knight" ? "♞" : cue.unit === "siege-engine" ? "⚔" : "✚"}</text>
        </>
      )}
      <text x={midX} y={midY - 20} className="actionFxLabel" textAnchor="middle">{cue.kind === "raid" ? "RAID" : cue.kind === "combat" ? "CLASH" : cue.kind.toUpperCase()}</text>
    </g>
  );
}
