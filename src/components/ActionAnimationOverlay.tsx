import { Castle, Coins, FastForward, Swords } from "lucide-react";
import { mapData } from "../data/mapData";
import { areaName } from "../i18n";
import type { GameState, HouseId, Unit } from "../types/game";
import { Sigil, useText } from "./shared";

export type ActionCue = {
  id: string;
  kind: "march" | "raid" | "power" | "muster" | "combat" | "support";
  house: HouseId;
  from: string;
  to?: string;
  amount?: number;
  unit?: Unit;
};
export type ActionSpeed = "normal" | "fast";
type Point = { x: number; y: number };
const points: Record<string, Point> = Object.fromEntries(mapData.map((region) => [region.id, region.visualCenter ?? { x: 0, y: 0 }]));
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

export function ActionAnimationOverlay({ cue }: { cue: ActionCue | null; speed?: ActionSpeed }) {
  if (!cue) return null;
  const start = points[cue.from], end = points[cue.to ?? cue.from] ?? start;
  if (!start || !end) return null;
  const marker = `arrow-${cue.id.replace(/[^a-z0-9-]/gi, "")}`;
  const colors = { march: "#e8bd67", combat: "#e8bd67", raid: "#c7514d", support: "#9fc7e8", power: "#d9bd7a", muster: "#b8c99f" };
  const color = colors[cue.kind];
  const markerArea = mapData.find((region) => region.id === (cue.to ?? cue.from));
  const clearance = markerArea?.visualClearance ?? 10;
  const markerRadius = Math.min(27, Math.max(.25, clearance * .58));
  const markerStroke = Math.min(3.5, Math.max(.2, markerRadius * .12));
  const dx = end.x - start.x, dy = end.y - start.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const bend = Math.min(88, length * .18) * (dx * dy >= 0 ? 1 : -1);
  const cx = (start.x + end.x) / 2 - (dy / length) * bend;
  const cy = (start.y + end.y) / 2 + (dx / length) * bend;
  return (
    <g className={`mapActionFx mapAction-${cue.kind}`} pointerEvents="none" aria-hidden="true">
      <defs><marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill={color} /></marker></defs>
      {cue.to && cue.to !== cue.from && <path className="actionVector" d={`M${start.x},${start.y} Q${cx},${cy} ${end.x},${end.y}`} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" markerEnd={`url(#${marker})`} />}
      <circle cx={end.x} cy={end.y} r={markerRadius} fill="none" stroke={color} strokeWidth={markerStroke} />
    </g>
  );
}
