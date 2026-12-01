import { EventGallery } from "./Cards";
import { HousePowerReadout, PlayerPowerBadge } from "./PowerHud";
import { ActionBanner, inferActionCue, type ActionCue, type ActionSpeed } from "./ActionAnimationOverlay";
import { TurnControls } from "./TurnControls";
import { UnitPiece } from "./BoardPieces";
import { Guide, OrderPicker } from "./Planning";
import { planningDecision, occupied, placeOrder } from "../engine/planning";
import { RealmLedger } from "./RealmLedger";
import { DiplomacyModal } from "./DiplomacyModal";
import "./diplomacy.css";
import { useEffect, useRef, useState } from "react";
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
  Swords,
  ScanEye,
  Link2,
  Globe2,
  Mountain,
  Anchor,
} from "lucide-react";
import { createGame } from "../engine/setup";
import { resolvePactDecision } from "../engine/actionPhase";
import { mapData } from "../data/mapData";
import { armyLimits } from "../data/westerosData";
import { areaName, type Lang } from "../i18n";
import type { HouseId, GameState } from "../types/game";
import { Board } from "./Board";
import { Dialog, HouseBook, Saves, Setup } from "./Dialogs";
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
    [h, H] = useState<HouseId>("stark"),
    [actionCue, setActionCue] = useState<ActionCue | null>(null),
    [actionSpeed, setActionSpeed] = useState<ActionSpeed>("normal");
  const cueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (cueTimer.current) clearTimeout(cueTimer.current);
    if (actionTimer.current) clearTimeout(actionTimer.current);
  }, []);
  function updateGame(next: GameState, hint?: Omit<ActionCue, "id">) {
    const inferred = inferActionCue(g, next);
    const candidate = hint ? { id: `${hint.kind}-${Date.now()}`, ...hint } : inferred;
    const cue = next.combat && !g.combat && candidate?.kind === "march"
      ? { ...candidate, kind: "combat" as const }
      : candidate;
    if (!cue) {
      replace(next);
      return;
    }
    if (cueTimer.current) clearTimeout(cueTimer.current);
    if (actionTimer.current) clearTimeout(actionTimer.current);
    setActionCue(cue);
    const fast = actionSpeed === "fast";
    if (cue.kind === "combat") {
      actionTimer.current = setTimeout(() => replace(next), fast ? 220 : 520);
    } else replace(next);
    cueTimer.current = setTimeout(() => setActionCue((current) => current?.id === cue.id ? null : current), fast ? 520 : 1400);
  }
  const inspect = (id: HouseId) => {
    H(id);
    M("houses");
  };
  const load = (s: GameState) => {
    replace(s);
    S(mapData.find((r) => r.houseHome === s.player)!.id);
  };
  const decision = planningDecision(g);
  function choose(id: string) {
    S(id);
    P("");
    if (g.phase === "planning" && occupied(g).includes(id)) M("order");
  }
  const titles: Record<string, string> = {
    order: t("Assign secret order", "הצבת פקודה סודית"),
    setup: t("New campaign", "מערכה חדשה"),
    saves: t("Save & load", "שמירה וטעינה"),
    houses: t("House dossier", "תיק הבית"),
    cards: t("Card library", "ספריית קלפים"),
    diplomacy: t("Diplomacy & Ravens", "דיפלומטיה ועורבים"),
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
          <button onClick={() => M("diplomacy")} className={modal === "diplomacy" ? "navOn diplomacyNav" : "diplomacyNav"}>
            <Link2 />
            {t("Diplomacy", "דיפלומטיה")}
            {!!g.incomingRavens?.length && <span className="diplomacyCount">{g.incomingRavens.length}</span>}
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
                "A Game of Thrones: The Board Game · Six-house campaign",
                "משחקי הכס: משחק הלוח · מערכה לשישה בתים",
              )}
            </p>
          </div>
          <button className="gold" onClick={() => M("setup")}>
            <Plus />
            {t("New game", "משחק חדש")}
          </button>
        </div>
        <div className="campaignStrip">
          <div className="phaseTrail">
            {(["westeros", "planning", "action"] as const).map((p, i) => (
              <span
                className={
                  p === g.phase ||
                  (p === "action" &&
                    ["raids", "marches", "power"].includes(g.phase))
                    ? "now"
                    : ""
                }
                key={p}
              >
                <b>{i + 1}</b>
                {w(p)}
              </span>
            ))}
          </div>
          <div className="campaignHudRight">
            <span className="playerSeat">
              <Sigil id={g.player} size={20} />
              {t("Playing as House ", "משחקים בבית ")}
              {w(g.player)}
            </span>
            <PlayerPowerBadge g={g} />
            <button className="oathBadge" onClick={() => M("diplomacy")} aria-label={t("Open diplomacy", "פתיחת דיפלומטיה")}>
              <Link2 size={15} /> <b>{g.oathReputation ?? 70}</b>
              {!!g.incomingRavens?.length && <i>{g.incomingRavens.length}</i>}
            </button>
          </div>
        </div>
        <Guide g={g} decision={decision} choose={choose} />
        <TurnControls g={g} update={updateGame} onNewCampaign={() => M("setup")} />
        <div className="tableGrid">
          <div className="stack">
            <Board
              g={g}
              action={actionCue}
              actionSpeed={actionSpeed}
              onActionSpeedChange={setActionSpeed}
              selected={sel}
              decision={decision}
              onSelect={choose}
              onPreview={P}
            />

            <Inspector
              g={g}
              sel={preview || sel}
              select={S}
              inspect={inspect}
            />
          </div>
          <div className="stack">
            <RealmLedger g={g} inspect={inspect} />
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
                    <HousePowerReadout g={g} house={id} />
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
      {g.pendingPactDecision && (
        <div className="pactDecisionShade" role="presentation">
          <section className="pactDecisionCard" role="alertdialog" aria-modal="true" aria-label={t("Oath at the crossroads", "שבועה בצומת") }>
            <small>{t("THE MOMENT OF TRUTH", "רגע האמת")}</small>
            <h2>{t("Honor or betray?", "לכבד או לבגוד?")}</h2>
            <p>{t(`You promised House ${w(g.pendingPactDecision.counterpart)} not to ${g.pendingPactDecision.kind === "march" ? "march into" : "raid"} ${areaName(l, territory(g.pendingPactDecision.targetArea))}. This promise is not binding: choose whether to keep your word.`, `הבטחתם לבית ${w(g.pendingPactDecision.counterpart)} שלא ${g.pendingPactDecision.kind === "march" ? "לצעוד אל" : "לפשוט על"} ${g.pendingPactDecision.targetArea}. ההבטחה אינה מחייבת: בחרו אם לעמוד במילתכם.`)}</p>
            <div><button className="gold" onClick={() => updateGame(resolvePactDecision(g, true))}>{t("Honor the pact", "כבדו את ההסכם")}</button><button className="betrayButton" onClick={() => updateGame(resolvePactDecision(g, false))}>{t("Betray and proceed", "בגדו והמשיכו")}</button></div>
          </section>
        </div>
      )}
      {modal && (
        <Dialog toggle={toggle} title={titles[modal]} close={() => M("")}>
          {modal === "diplomacy" ? (
            <DiplomacyModal g={g} update={replace} />
          ) : modal === "order" ? (
            <OrderPicker
              g={g}
              area={sel}
              apply={(id) => {
                replace(placeOrder(g, sel, id));
                M("");
              }}
            />
          ) : modal === "setup" ? (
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
            <EventGallery toggle={toggle} />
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
    a = g.areas[sel];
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
                  ? t("Stronghold", "מבצר")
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
          {units.map((u) => {
            const n = a.units.filter((x) => x.type === u).length;
            return (
              n > 0 && (
                <span key={u}>
                  <svg
                    width="29"
                    height="29"
                    viewBox="-14 -3 28 27"
                    aria-hidden="true"
                  >
                    <UnitPiece type={u} house={o ?? g.player} />
                  </svg>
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
