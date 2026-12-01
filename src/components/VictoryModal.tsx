import { useText, Sigil } from "./shared";
import { standings } from "../engine/victory";
import { mapData } from "../data/mapData";
import { areaName } from "../i18n";
import { territory } from "./shared";
import type { GameState } from "../types/game";

export function VictoryModal({
  g,
  onDismiss,
  onNewCampaign,
}: {
  g: GameState;
  onDismiss: () => void;
  onNewCampaign?: () => void;
}) {
  const { l, t, w } = useText();
  const rows = standings(g);
  const winner = g.winner ?? rows[0]?.house;
  const name = (id: string) => areaName(l, territory(id));
  return (
    <div className="combatBackdrop victoryBackdrop" role="presentation">
      <section
        className="victoryModal"
        role="dialog"
        aria-modal="true"
        aria-label={t("Campaign victory", "ניצחון במערכה")}
      >
        <div className="victoryCrown" aria-hidden="true">
          ♛
        </div>
        <small>{t("THE WAR OF THE FIVE KINGS", "מלחמת חמשת המלכים")}</small>
        <h2>{t("Victory", "ניצחון")}</h2>
        {winner && (
          <div className="victoryHouse">
            <Sigil id={winner} size={46} />
            <strong>{w(winner)}</strong>
          </div>
        )}
        <p>
          {g.victoryReason === "seven-castles"
            ? t(
                "Seven castles and strongholds secured immediate victory.",
                "שבע טירות ומבצרים הבטיחו ניצחון מיידי.",
              )
            : t(
                "Round 10 is complete. Final standings follow the official tie-break order.",
                "סיבוב 10 הסתיים. הדירוג נקבע לפי סדר שוברי השוויון הרשמי.",
              )}
        </p>
        <div className="victoryStandings">
          <div className="victoryRow victoryLabels">
            <span>{t("Place · House", "מקום · בית")}</span>
            <span>{t("Castles", "טירות")}</span>
            <span>{t("Strongholds", "מבצרים")}</span>
            <span>{t("Supply", "אספקה")}</span>
            <span>{t("Power", "כוח")}</span>
          </div>
          {rows.map((row, i) => (
            <div
              className={`victoryRow${row.house === winner ? " champion" : ""}`}
              key={row.house}
            >
              <span>
                <b>{i + 1}.</b>
                <Sigil id={row.house} size={22} />
                {w(row.house)}
              </span>
              <span>{row.castles}</span>
              <span>{row.strongholds}</span>
              <span>{row.supply}</span>
              <span>{row.power}</span>
            </div>
          ))}
        </div>
        <div className="victoryTerritories">
          <strong>
            {t("Final castle & stronghold holdings", "הטירות והמבצרים בסיום")}
          </strong>
          <div>
            {mapData
              .filter((r) => r.type === "land" && r.castleType !== "none")
              .map((area) => ({
                id: area.id,
                owner:
                  g.areas[area.id].units[0]?.house ??
                  g.areas[area.id].controlToken ??
                  area.houseHome,
              }))
              .filter((row) => row.owner)
              .map(({ id, owner }) => (
                <span key={id}>
                  <i>{name(id)}</i> · {w(owner!)}
                </span>
              ))}
          </div>
        </div>
        <footer>
          <button onClick={onDismiss}>
            {t("Inspect final board", "בדיקת הלוח הסופי")}
          </button>
          {onNewCampaign && (
            <button className="gold" onClick={onNewCampaign}>
              {t("Start new campaign", "התחילו מערכה חדשה")}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
