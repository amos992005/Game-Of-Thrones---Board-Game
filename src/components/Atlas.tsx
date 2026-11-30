import { useEffect, useState } from "react";
import { create } from "zustand";
import {
  Crown,
  Map as MapIcon,
  Shield,
  BookOpen,
  Save,
  Plus,
  Compass,
  Flag,
  ChevronRight,
  Castle,
  Barrel,
  Layers,
  Swords,
  Hourglass,
  Flame,
  CalendarDays,
  ScanEye,
  Link2,
  Footprints,
  ChessKnight,
  Ship,
  Landmark,
  Globe2,
  Mountain,
  Anchor,
  Feather,
} from "lucide-react";
import { createGame } from "../engine/setup";
import { mapData } from "../data/mapData";
import { armyLimits } from "../data/westerosData";
import { areaName, type Lang } from "../i18n";
import type { HouseId, GameState } from "../types/game";
import { Board } from "./Board";
import { Dialog, HouseBook, Library, Saves, Setup } from "./Dialogs";
import {
  Locale,
  useText,
  owner,
  order,
  territory,
  palette,
  Sigil,
  units,
  victory,
} from "./shared";
const useMatch = create<{
  game: GameState;
  replace: (game: GameState) => void;
}>((set) => ({ game: createGame(), replace: (game) => set({ game }) }));
export function Atlas() {
  const [l, L] = useState<Lang>(() => {
    try {
      return localStorage.getItem("agot:lang") === "he" ? "he" : "en";
    } catch {
      return "en";
    }
  });
  useEffect(() => {
    document.documentElement.dir = l === "he" ? "rtl" : "ltr";
    document.documentElement.lang = l;
    try {
      localStorage.setItem("agot:lang", l);
    } catch {}
  }, [l]);
  return (
    <Locale.Provider value={l}>
      <Table toggle={() => L(l === "en" ? "he" : "en")} />
    </Locale.Provider>
  );
}
function Table({ toggle }: { toggle: () => void }) {
  const { l, t, w } = useText();
  const g = useMatch((s) => s.game),
    replace = useMatch((s) => s.replace);
  const [sel, S] = useState("winterfell"),
    [preview, P] = useState(""),
    [modal, M] = useState(""),
    [h, H] = useState<HouseId>("stark");
  const inspect = (id: HouseId) => {
    H(id);
    M("houses");
  };
  const load = (s: GameState) => {
    replace(s);
    S(mapData.find((r) => r.houseHome === s.player)!.id);
  };
  const titles: Record<string, string> = {
    setup: t("New campaign", "מערכה חדשה"),
    saves: t("Save & load", "שמירה וטעינה"),
    houses: t("House dossier", "תיק הבית"),
    cards: t("Card library", "ספריית קלפים"),
  };
  return (
    <>
      <header className="mast">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            M("");
            window.scrollTo(0, 0);
          }}
        >
          <span className="brandIcon">
            <Crown />
          </span>
          <div>
            <strong>{t("Westeros", "וסטרוז")}</strong>
            <small>{t("THE STRATEGY TABLE", "שולחן האסטרטגיה")}</small>
          </div>
        </a>
        <nav>
          <button className={!modal ? "navOn" : ""} onClick={() => M("")}>
            <MapIcon />
            {t("War Table", "שולחן המלחמה")}
          </button>
          <button onClick={() => inspect(g.player)}>
            <Shield />
            {t("Houses", "בתים")}
          </button>
          <button onClick={() => M("cards")}>
            <BookOpen />
            {t("Card Library", "ספריית קלפים")}
          </button>
        </nav>
        <div className="topActions">
          <button
            onClick={toggle}
            className="language"
            dir="ltr"
            aria-label={t("Switch to Hebrew", "מעבר לאנגלית")}
          >
            <Globe2 />
            <span className={l === "he" ? "bright" : ""}>עברית</span>
            <i /> <span className={l === "en" ? "bright" : ""}>EN</span>
          </button>
          <button className="outline" onClick={() => M("saves")}>
            <Save />
            {t("Save / Load", "שמירה / טעינה")}
          </button>
        </div>
      </header>
      <main>
        <div className="topline">
          <span className="rule" />
          {t("CAMPAIGN COMMAND", "מפקדת המערכה")}
          <span className="diamond">◆</span>
          {t("SECOND EDITION", "מהדורה שנייה")}
        </div>
        <div className="pagehead">
          <div>
            <h1>{t("The War Table", "שולחן המלחמה")}</h1>
            <p>
              {t(
                "Survey the realm, inspect your forces, and command your house.",
                "סיירו בממלכה, סקרו את הכוחות ופַקדו על הבית שלכם.",
              )}
            </p>
          </div>
          <button className="gold" onClick={() => M("setup")}>
            <Plus />
            {t("New game", "משחק חדש")}
          </button>
        </div>
        <section className="status">
          <div>
            <div className="iconTile">
              <CalendarDays />
            </div>
            <div>
              <label>{t("GAME ROUND", "סיבוב המשחק")}</label>
              <strong>
                {String(g.round).padStart(2, "0")} <em>/ 10</em>
              </strong>
            </div>
            <div className="ticks" aria-label={t("Round track", "מדד סיבובים")}>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className={i < g.round ? "lit" : ""} />
              ))}
            </div>
          </div>
          <div>
            <div className="iconTile">
              <Hourglass />
            </div>
            <div>
              <label>{t("CURRENT PHASE", "השלב הנוכחי")}</label>
              <strong>{w(g.phase)}</strong>
            </div>
          </div>
          <div>
            <div className="iconTile ember">
              <Flame />
            </div>
            <div>
              <label>{t("WILDLING THREAT", "איום הפראים")}</label>
              <strong>
                {g.wildlingThreat} <em>/ 12</em>
              </strong>
            </div>
            <div className="ticks heat">
              {Array.from({ length: 6 }, (_, i) => (
                <i key={i} className={i < g.wildlingThreat / 2 ? "lit" : ""} />
              ))}
            </div>
          </div>
          <div>
            <div className="iconTile">
              <Sigil id={g.player} />
            </div>
            <div>
              <label>{t("YOUR HOUSE", "הבית שלכם")}</label>
              <strong>
                {t("House ", "בית ")}
                {w(g.player)}
              </strong>
            </div>
          </div>
        </section>
        <div className="tableGrid">
          <div className="stack">
            <Board g={g} selected={sel} onSelect={S} onPreview={P} />
            <Tracks g={g} inspect={inspect} />
          </div>
          <div className="stack">
            <Inspector
              g={g}
              sel={preview || sel}
              select={S}
              inspect={inspect}
            />
            <section className="panel">
              <div className="panelHead">
                <h2>
                  <Flag />
                  {t("Great Houses", "הבתים הגדולים")}
                </h2>
                <small>06</small>
              </div>
              <div className="roster">
                {order.map((id) => (
                  <button onClick={() => inspect(id)} key={id}>
                    <span
                      className="littleShield"
                      style={{ color: palette[id] }}
                    >
                      <Sigil id={id} size={22} />
                    </span>
                    <span>
                      {t("House ", "בית ")}
                      {w(id)}
                    </span>
                    {id === g.player ? (
                      <label className="tag">{t("YOU", "אתם")}</label>
                    ) : (
                      <small>{t("BOT", "בוט")}</small>
                    )}
                    <ChevronRight size={14} />
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
        <footer>
          <Crown size={14} />
          {t("WESTEROS", "וסטרוז")}
          <i />{" "}
          {t("A GAME OF THRONES · SECOND EDITION", "משחקי הכס · מהדורה שנייה")}
        </footer>
      </main>
      {modal && (
        <Dialog toggle={toggle} title={titles[modal]} close={() => M("")}>
          {modal === "setup" ? (
            <Setup
              apply={(s) => {
                load(s);
                M("");
              }}
            />
          ) : modal === "saves" ? (
            <Saves g={g} apply={load} />
          ) : modal === "houses" ? (
            <HouseBook g={g} initial={h} />
          ) : (
            <Library />
          )}
        </Dialog>
      )}
    </>
  );
}
function Inspector({
  g,
  sel,
  select,
  inspect,
}: {
  g: GameState;
  sel: string;
  select: (id: string) => void;
  inspect: (h: HouseId) => void;
}) {
  const { l, t, w } = useText(),
    r = territory(sel),
    o = owner(g, r),
    a = g.areas[sel],
    icons = [Footprints, ChessKnight, Ship, Landmark];
  return (
    <section className="panel inspector">
      <div className="panelHead">
        <h2>
          <ScanEye />
          {t("Territory Inspector", "סקירת אזור")}
        </h2>
        <span className="online" />
      </div>
      <div className={"vista " + (sel === "winterfell" ? "winter" : "other")}>
        <div className="vistaContent">
          <label>
            {r.type === "land" ? (
              <Mountain />
            ) : r.type === "port" ? (
              <Anchor />
            ) : (
              <Compass />
            )}
            {w(r.type)}
          </label>
          <h3>{areaName(l, r)}</h3>
        </div>
        {o && (
          <button
            className="banner"
            onClick={() => inspect(o)}
            aria-label={w(o)}
          >
            <Sigil id={o} size={36} />
          </button>
        )}
      </div>
      <div className="inspection">
        <div className="control">
          <label>{t("CONTROLLED BY", "בשליטת")}</label>
          {o ? (
            <button onClick={() => inspect(o)}>
              <i style={{ background: palette[o] }} />
              {t("House ", "בית ")}
              {w(o)}
            </button>
          ) : (
            <span>{t("Uncontrolled", "ללא שליטה")}</span>
          )}
        </div>
        <div className="resources">
          {(
            [
              [
                Castle,
                r.castleType === "stronghold"
                  ? t("Stronghold", "מצודה")
                  : r.castleType === "castle"
                    ? t("Castle", "טירה")
                    : t("Castle", "טירה"),
                r.castleType === "stronghold"
                  ? 2
                  : r.castleType === "castle"
                    ? 1
                    : 0,
              ],
              [Barrel, t("Supply", "אספקה"), r.supplyBarrels ?? 0],
              [Crown, t("Power", "כוח"), r.powerCrowns ?? 0],
              [Shield, t("Garrison", "חיל מצב"), a.garrison || a.neutralForce],
            ] as const
          ).map(([Icon, title, n]) => (
            <div key={title}>
              <Icon />
              <b>{n}</b>
              <small>{title}</small>
            </div>
          ))}
        </div>
        <h4>
          <Swords />
          {t("STATIONED UNITS", "יחידות מוצבות")}
        </h4>
        <div className="pills">
          {units.map((u, i) => {
            const n = a.units.filter((x) => x.type === u).length,
              Icon = icons[i];
            return (
              n > 0 && (
                <span key={u}>
                  <Icon />
                  {w(u)} <b>×{n}</b>
                </span>
              )
            );
          })}
          {!a.units.length && (
            <small>{t("No units stationed", "אין יחידות מוצבות")}</small>
          )}
        </div>
        <h4>
          <Link2 />
          {t("ADJACENT AREAS", "אזורים סמוכים")} <em>{r.adjacentTo.length}</em>
        </h4>
        <div className="neighbors">
          {r.adjacentTo.map((id) => (
            <button
              key={id}
              className={territory(id).type}
              onClick={() => select(id)}
            >
              {areaName(l, territory(id))}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
function Tracks({
  g,
  inspect,
}: {
  g: GameState;
  inspect: (id: HouseId) => void;
}) {
  const { w, t } = useText(),
    [tab, T] = useState(0);
  return (
    <section className="panel">
      <div className="panelHead">
        <h2>
          <Layers />
          {t("Realm Tracks", "מדדי הממלכה")}
        </h2>
        <div className="tablist">
          {[
            t("Influence", "השפעה"),
            t("Supply", "אספקה"),
            t("Victory", "ניצחון"),
          ].map((v, i) => (
            <button
              key={i}
              className={tab === i ? "active" : ""}
              onClick={() => T(i)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="trackbody">
        {tab === 0
          ? (["ironThrone", "fiefdoms", "kingsCourt"] as const).map((k, i) => {
              const Icon = [Crown, Swords, Feather][i];
              return (
                <div className="trackRow" key={k}>
                  <div>
                    <Icon />
                    <span>
                      {w(k)}
                      <small>
                        {
                          [
                            t("Turn order", "סדר התור"),
                            t("Valyrian Steel Blade", "להב פלדה ואליריאנית"),
                            t("Messenger Raven", "העורב השליח"),
                          ][i]
                        }
                      </small>
                    </span>
                  </div>
                  {g.tracks[k].map((h, j) => (
                    <button
                      title={`${j + 1}. ${w(h)}`}
                      key={h}
                      onClick={() => inspect(h)}
                    >
                      <small>{j + 1}</small>
                      <Sigil id={h} size={21} />
                      {i === 2 && <small>{[3, 3, 2, 1, 0, 0][j]}★</small>}
                    </button>
                  ))}
                </div>
              );
            })
          : Array.from({ length: 7 }, (_, i) => {
              const v = tab === 1 ? i : i + 1;
              return (
                <div className="level" key={i}>
                  <b>{v}</b>
                  <span>
                    {tab === 1
                      ? `${t("Army sizes", "גודל הצבאות")}: ${armyLimits[i].join(" · ")}`
                      : t("Castles / strongholds", "טירות / מצודות")}
                  </span>
                  <div>
                    {order
                      .filter(
                        (h) =>
                          (tab === 1 ? g.houses[h].supply : victory(g, h)) ===
                          v,
                      )
                      .map((h) => (
                        <button key={h} onClick={() => inspect(h)} title={w(h)}>
                          <Sigil id={h} size={19} />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
      </div>
    </section>
  );
}
