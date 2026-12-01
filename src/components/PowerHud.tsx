import { Crown } from "lucide-react";
import type { GameState, HouseId } from "../types/game";
import { Sigil, useText } from "./shared";

export function powerResourceCounts(g: GameState, house: HouseId) {
  const available = g.houses[house].power;
  const onBoard = Object.values(g.areas).filter((area) => area.controlToken === house).length;
  return { available, onBoard, pool: Math.max(0, 20 - available - onBoard) };
}

export function PlayerPowerBadge({ g }: { g: GameState }) {
  const { t } = useText();
  const counts = powerResourceCounts(g, g.player);
  const hint = t(
    "Available Power is spent on Clash of Kings and Wildling bids, and when leaving a control token behind while marching.",
    "כוח זמין משמש להצעות בעימות המלכים ובמתקפות הפראים, ולהשארת אסימון שליטה בעת צעדה.",
  );
  return (
    <div className="playerPowerBadge" title={hint} aria-label={hint}>
      <span className="powerBadgeEmblem"><Sigil id={g.player} size={18} /><Crown /></span>
      <span className="powerAvailable"><b>{counts.available}</b><small>{t("AVAILABLE", "זמין")}</small></span>
      <span className="powerOtherCounts">
        <span>{t("On board", "על הלוח")} <b>{counts.onBoard}</b></span>
        <span>{t("In pool", "במאגר")} <b>{counts.pool}</b></span>
      </span>
    </div>
  );
}

export function HousePowerReadout({ g, house }: { g: GameState; house: HouseId }) {
  const { t } = useText();
  const counts = powerResourceCounts(g, house);
  const hint = t(
    "Available Power / Power on Board / Power in Pool. Available Power can be spent on bids and control tokens.",
    "כוח זמין / כוח על הלוח / כוח במאגר. ניתן להוציא כוח זמין על הצעות ואסימוני שליטה.",
  );
  return (
    <span className="housePowerReadout" title={hint} aria-label={hint}>
      <span className="housePowerAvailable"><Crown size={13} />{counts.available}</span>
      <span>{t("Board", "לוח")} {counts.onBoard}</span>
      <span>{t("Pool", "מאגר")} {counts.pool}</span>
    </span>
  );
}
