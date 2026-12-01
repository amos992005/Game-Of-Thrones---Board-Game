import { useState } from "react";
import { Crown, Flame, Hourglass, ScrollText } from "lucide-react";
import { order, Sigil, useText, victory } from "./shared";
import { armyLimits } from "../data/westerosData";
import { starLimits } from "../engine/planning";
import type { GameState, HouseId } from "../types/game";
import { publicAsset } from "../utils/publicAsset";
export function RealmLedger({
  g,
  inspect,
}: {
  g: GameState;
  inspect: (h: HouseId) => void;
}) {
  const { w, t } = useText(),
    [tab, T] = useState(0);
  return (
    <section className="ledger">
      <div className="ledgerTop">
        <label>{t("ROYAL REGISTER", "מרשם מלכותי")}</label>
        <h2>{t("Realm tracks", "מדדי הממלכה")}</h2>
        <img alt="" src={publicAsset("heraldry/spiked-dragon-head.svg")} />
      </div>
      <div className="ledgerTabs">
        {[
          t("Influence", "השפעה"),
          t("Supply", "אספקה"),
          t("Victory", "ניצחון"),
        ].map((v, i) => (
          <button key={i} aria-pressed={i === tab} onClick={() => T(i)}>
            {v}
          </button>
        ))}
      </div>
      <div className="ledgerInner">
        {tab === 0
          ? (["ironThrone", "fiefdoms", "kingsCourt"] as const).map((k, i) => (
              <div className="rankTrack" key={k}>
                <div className="rankTitle">
                  <img
                    src={
                      publicAsset(`heraldry/${["stone-throne", "diamond-hilt", "raven"][i]}.svg`)
                    }
                    alt=""
                  />
                  <h3>{w(k)}</h3>
                  <small>
                    {
                      [
                        t("Turn order", "סדר תורות"),
                        t("Valyrian Steel Blade", "להב פלדה ואליריאנית"),
                        t("Messenger Raven", "העורב השליח"),
                      ][i]
                    }
                  </small>
                </div>
                <div className="rankMedals">
                  {g.tracks[k].map((h, j) => (
                    <button
                      key={h}
                      title={`${j + 1} · ${w(h)}`}
                      onClick={() => inspect(h)}
                    >
                      <span>
                        <Sigil id={h} size={20} />
                      </span>
                      <b>{j + 1}</b>
                      {i === 2 && <em>{"★".repeat(starLimits[j]) || "—"}</em>}
                    </button>
                  ))}
                </div>
              </div>
            ))
          : Array.from({ length: 7 }, (_, i) => {
              const n = tab === 1 ? i : i + 1;
              return (
                <div key={n} className="ledgerLevel">
                  <b>{n}</b>
                  {tab === 1 ? (
                    <div className="pennants">
                      {armyLimits[i].map((x, j) => (
                        <i key={j}>{x}</i>
                      ))}
                    </div>
                  ) : (
                    <span>{t("Castles & strongholds", "טירות ומבצרים")}</span>
                  )}
                  <div className="houseMarks">
                    {order
                      .filter(
                        (h) =>
                          (tab === 1 ? g.houses[h].supply : victory(g, h)) ===
                          n,
                      )
                      .map((h) => (
                        <button key={h} title={w(h)} onClick={() => inspect(h)}>
                          <Sigil id={h} size={17} />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
        <div className="counterTrack">
          <label>
            <Hourglass />
            {t("Game round", "סיבוב המשחק")}
          </label>
          <div>
            {Array.from({ length: 10 }, (_, i) => (
              <b key={i} className={g.round === i + 1 ? "here" : ""}>
                {i + 1}
              </b>
            ))}
          </div>
        </div>
        <div className="counterTrack">
          <label>
            <Flame />
            {t("Wildling threat", "איום הפראים")}
          </label>
          <div>
            {[0, 2, 4, 6, 8, 10, 12].map((n) => (
              <b key={n} className={g.wildlingThreat === n ? "here red" : ""}>
                {n}
              </b>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
