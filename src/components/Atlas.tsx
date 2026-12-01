import { EventGallery } from "./Cards";
import { ActionBanner, inferActionCue, type ActionCue, type ActionSpeed } from "./ActionAnimationOverlay";
import { TurnControls } from "./TurnControls";
import { SideHud, type FeedEntry } from "./SideHud";
import { UnitPiece } from "./BoardPieces";
import { OrderPicker } from "./Planning";
import { planningDecision, occupied, placeOrder } from "../engine/planning";
import { marchDestinations, musterDestinations, raidTargets } from "../engine/actionPhase";
import { pendingOrders } from "../engine/gameLoop";
import { RealmLedger } from "./RealmLedger";
import { DiplomacyModal } from "./DiplomacyModal";
import { RulebookModal } from "./RulebookModal";
import { playTabletopCue } from "../utils/sound";
import { publicAsset } from "../utils/publicAsset";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import {
  Crown,
  Shield,
  BookOpen,
  Save,
  Plus,
  Compass,
  Flag,
  Castle,
  Barrel,
  Swords,
  ScanEye,
  Link2,
  Mountain,
  Anchor,
  ScrollText,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { createGame } from "../engine/setup";
import { resolvePactDecision } from "../engine/actionPhase";
import { mapData } from "../data/mapData";
import { westerosDecks, wildlings } from "../data/westerosData";
import { areaName, type Lang } from "../i18n";
import type { HouseId, GameState } from "../types/game";
import { Board } from "./Board";
import { isBrowserZoomWheel, mapGestureDelta, mapZoomShortcut, preventBrowserZoom, viewportCompensationFactor } from "../utils/globalMapZoom";
import { Dialog, HouseBook, Saves, Setup } from "./Dialogs";
import {
  Locale,
  useText,
  owner,
  territory,
  palette,
  Sigil,
  units,
} from "./shared";
const useMatch = create<{
  game: GameState;
  replace: (game: GameState) => void;
}>((set) => ({ game: createGame(), replace: (game) => set({ game }) }));
export function Atlas() {
  useEffect(() => {
    const wheel = (event: WheelEvent) => {
      if (!isBrowserZoomWheel(event)) return;
      preventBrowserZoom(event);
      window.dispatchEvent(new CustomEvent("agot:map-zoom-wheel", { detail: { deltaY: event.deltaY, clientX: event.clientX, clientY: event.clientY } }));
    };
    const keydown = (event: KeyboardEvent) => {
      const action = mapZoomShortcut(event);
      if (!action) return;
      preventBrowserZoom(event);
      window.dispatchEvent(new CustomEvent("agot:map-zoom-key", { detail: { action } }));
    };
    let previousGestureScale = 1;
    const gestureStart = (event: Event) => {
      preventBrowserZoom(event);
      previousGestureScale = (event as Event & { scale?: number }).scale ?? 1;
    };
    const gestureChange = (event: Event) => {
      preventBrowserZoom(event);
      const gesture = event as Event & { scale?: number; clientX?: number; clientY?: number };
      const scale = gesture.scale ?? previousGestureScale;
      const deltaY = mapGestureDelta(previousGestureScale, scale);
      if (deltaY !== null) {
        window.dispatchEvent(new CustomEvent("agot:map-zoom-wheel", { detail: { deltaY, clientX: gesture.clientX ?? window.innerWidth / 2, clientY: gesture.clientY ?? window.innerHeight / 2 } }));
      }
      previousGestureScale = scale;
    };
    const gestureEnd = (event: Event) => {
      preventBrowserZoom(event);
      previousGestureScale = 1;
    };
    window.addEventListener("wheel", wheel, { capture: true, passive: false });
    window.addEventListener("keydown", keydown, { capture: true, passive: false });
    window.addEventListener("gesturestart", gestureStart, { capture: true, passive: false });
    window.addEventListener("gesturechange", gestureChange, { capture: true, passive: false });
    window.addEventListener("gestureend", gestureEnd, { capture: true, passive: false });

    const visualViewport = window.visualViewport;
    let previousViewportScale = visualViewport?.scale ?? 1;
    let previousDpr = window.devicePixelRatio || 1;
    const compensateViewport = () => {
      const viewportScale = visualViewport?.scale ?? 1;
      const dpr = window.devicePixelRatio || 1;
      const factor = viewportCompensationFactor(previousViewportScale, viewportScale, previousDpr, dpr);
      if (Number.isFinite(factor) && factor > 0 && Math.abs(factor - 1) > 0.015) {
        window.dispatchEvent(new CustomEvent("agot:map-zoom-compensate", { detail: { factor } }));
      }
      previousViewportScale = viewportScale;
      previousDpr = dpr;
    };
    visualViewport?.addEventListener("resize", compensateViewport);
    window.addEventListener("resize", compensateViewport);
    return () => {
      visualViewport?.removeEventListener("resize", compensateViewport);
      window.removeEventListener("resize", compensateViewport);
      window.removeEventListener("wheel", wheel, true);
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("gesturestart", gestureStart, true);
      window.removeEventListener("gesturechange", gestureChange, true);
      window.removeEventListener("gestureend", gestureEnd, true);
    };
  }, []);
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
    [actionSpeed, setActionSpeed] = useState<ActionSpeed>("fast"),
    [inspectorOpen, setInspectorOpen] = useState(false),
    [soundOn, setSoundOn] = useState(() => { try { return localStorage.getItem("agot:sound") !== "off"; } catch { return true; } });
  const [actionFeed, setActionFeed] = useState<FeedEntry[]>([]);
  const [mapZoomPercent, setMapZoomPercent] = useState(100);
  useEffect(() => {
    const updateZoom = (event: Event) => setMapZoomPercent((event as CustomEvent<{ percent: number }>).detail.percent);
    window.addEventListener("agot:map-zoom-state", updateZoom);
    return () => window.removeEventListener("agot:map-zoom-state", updateZoom);
  }, []);
  const sendMapZoom = (action: "in" | "out" | "100" | "fit") => window.dispatchEvent(new CustomEvent("agot:map-zoom-key", { detail: { action } }));
  const cueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (cueTimer.current) clearTimeout(cueTimer.current);
    if (actionTimer.current) clearTimeout(actionTimer.current);
  }, []);
  useEffect(() => {
    if (!inspectorOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setInspectorOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [inspectorOpen]);
  function updateGame(next: GameState, hint?: Omit<ActionCue, "id">) {
    if (g.phase === "planning" && Object.keys(next.orders).length > Object.keys(g.orders).length) playTabletopCue("order", soundOn);
    if (g.phase === "raven" && next.phase !== "raven") playTabletopCue("raven", soundOn);
    if (next.decisionAnnouncement?.en?.includes("Betrayal") && next.decisionAnnouncement !== g.decisionAnnouncement) playTabletopCue("horn", soundOn);
    const inferred = inferActionCue(g, next);
    const candidate = hint ? { id: `${hint.kind}-${Date.now()}`, ...hint } : inferred;
    const feedEntry = (en: string, he: string) => setActionFeed((items) => [{ id: `${Date.now()}-${Math.random()}`, en, he }, ...items].slice(0, 6));
    if (g.phase === "westeros" && next.phase !== "westeros") {
      const cardName = (id: string, lang: Lang) => [...westerosDecks.I, ...westerosDecks.II, ...westerosDecks.III].find((card) => card.id === id)?.title[lang] ?? wildlings.find((card) => card.id === id)?.title[lang] ?? (lang === "en" ? "an event" : "אירוע");
      const namesEn = (g.revealed ?? []).map(({ card }) => cardName(card, "en")).join(", ");
      const namesHe = (g.revealed ?? []).map(({ card }) => cardName(card, "he")).join(", ");
      feedEntry(`Westeros events resolved${namesEn ? `: ${namesEn}` : ""}.`, `אירועי וסטרוז נפתרו${namesHe ? `: ${namesHe}` : ""}.`);
    } else if (g.phase === "combat" && next.phase !== "combat" && g.combat) {
      const winner = g.combat.winner ? w(g.combat.winner) : "";
      feedEntry(`Combat at ${areaName(l, territory(g.combat.area))} concluded${winner ? `; ${winner} prevails` : ""}.`, `הקרב ב${areaName(l, territory(g.combat.area))} הסתיים${winner ? `; בית ${winner} ניצח` : ""}.`);
    } else if (candidate) {
      const fromName = areaName(l, territory(candidate.from));
      const toName = candidate.to ? areaName(l, territory(candidate.to)) : "";
      const houseName = w(candidate.house);
      const en = candidate.kind === "march" || candidate.kind === "combat" ? `${houseName} ${candidate.kind === "combat" ? "engages in combat at" : "marches to"} ${toName || fromName}.`
        : candidate.kind === "raid" ? `${houseName} raids ${toName || "an adjacent order"}.`
        : candidate.kind === "muster" ? `${houseName} musters ${{footman:"a Footman",knight:"a Knight",ship:"a Ship","siege-engine":"a Siege Engine"}[candidate.unit ?? "footman"]} at ${toName || fromName}.`
        : `${houseName} consolidates ${candidate.amount ?? 0} Power at ${fromName}.`;
      const he = candidate.kind === "march" || candidate.kind === "combat" ? `בית ${houseName} ${candidate.kind === "combat" ? "נכנס לקרב ב" : "צועד אל"} ${toName || fromName}.`
        : candidate.kind === "raid" ? `בית ${houseName} פושט על ${toName || "פקודה סמוכה"}.`
        : candidate.kind === "muster" ? `בית ${houseName} מגייס ${{footman:"חייל רגלי",knight:"אביר",ship:"ספינה","siege-engine":"מכונת מצור"}[candidate.unit ?? "footman"]} ב${toName || fromName}.`
        : `בית ${houseName} מבסס ${candidate.amount ?? 0} כוח ב${fromName}.`;
      feedEntry(en, he);
    } else if (g.phase === "planning" && Object.keys(next.orders).length > Object.keys(g.orders).length) {
      feedEntry("A secret order was placed.", "הוצבה פקודה סודית.");
    }
    const resolvedPhase = g.phase === "raids" ? ["resolvedRaids", "raid"] as const
      : g.phase === "marches" ? ["resolvedMarches", "march"] as const
      : g.phase === "power" ? ["resolvedPower", "powerOrder"] as const : null;
    if (resolvedPhase && next.turn) {
      const [key, kind] = resolvedPhase;
      const before = g.turn?.[key] ?? [];
      for (const area of (next.turn[key] ?? []).filter((id) => !before.includes(id) && id !== candidate?.from)) {
        const actor = g.orderOwners?.[area] ?? next.orderOwners?.[area] ?? g.player;
        const name = areaName(l, territory(area));
        const house = w(actor);
        const action = kind === "raid" ? ["resolved a Raid from", "פתר פשיטה מ־"] as const
          : kind === "march" ? ["resolved a March from", "פתר צעדה מ־"] as const
          : ["resolved Consolidate Power at", "פתר ביסוס כוח ב־"] as const;
        feedEntry(`${house} ${action[0]} ${name}.`, `בית ${house} ${action[1]}${name}.`);
      }
    }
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
    if (cue.kind === "combat" || cue.kind === "raid") playTabletopCue("clash", soundOn);
    else if (cue.kind === "power") playTabletopCue("coin", soundOn);
    else if (cue.kind === "muster") playTabletopCue("horn", soundOn);
    else playTabletopCue("order", soundOn);
    const fast = actionSpeed === "fast";
    if (cue.kind === "combat") {
      actionTimer.current = setTimeout(() => replace(next), fast ? 350 : 520);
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
  const decision = (() => {
    if (g.phase === "combat" && g.combat?.step === "support") return { kind: "march" as const, areas: g.combat.supportAreas.filter((id) => g.orderOwners?.[id] === g.player) };
    if (g.phase === "power") { const from = pendingOrders(g, "powerOrder")[0]?.[0]; if (from && g.orderOwners?.[from] === g.player && g.orders[from]?.endsWith("Star")) { const ships = [1, 2].flatMap((count) => musterDestinations(g, g.player, from, count)); if (ships.length) return { kind: "muster" as const, areas: ships }; } }
    if (g.phase === "raids") { const from = pendingOrders(g, "raid")[0]?.[0]; if (from && g.orderOwners?.[from] === g.player) return { kind: "raid" as const, areas: raidTargets(g, from) }; }
    if (g.phase === "marches") { const from = pendingOrders(g, "march")[0]?.[0]; if (from && g.orderOwners?.[from] === g.player) return { kind: "march" as const, areas: marchDestinations(g, from) }; }
    return planningDecision(g);
  })();
  function choose(id: string) {
    S(id);
    P("");
    if (g.phase === "planning" && occupied(g).includes(id)) M("order");
    else setInspectorOpen(true);
  }
  const titles: Record<string, string> = {
    order: t("Assign secret order", "הצבת פקודה סודית"),
    setup: t("New campaign", "מערכה חדשה"),
    saves: t("Save & load", "שמירה וטעינה"),
    houses: t("House dossier", "תיק הבית"),
    cards: t("Card library", "ספריית קלפים"),
    diplomacy: t("Diplomacy & Ravens", "דיפלומטיה ועורבים"),
    tracks: t("Influence Tracks", "מסלולי השפעה"),
    log: t("Campaign Log", "יומן המערכה"),
    rules: t("Quick Rules", "כללים בקצרה"),
  };
  return (
    <>
      <header className="slimTopBar">
        <div className="turnSnapshot"><strong>{t("Round", "סיבוב")} {g.round}</strong><span>{t(({planning:"Planning",raven:"Messenger Raven",raids:"Raids",marches:"Marches",power:"Consolidate Power",westeros:"Westeros",combat:"Combat",gameOver:"Game over"})[g.phase],({planning:"תכנון",raven:"עורב השליח",raids:"פשיטות",marches:"צעידות",power:"ביסוס כוח",westeros:"וסטרוז",combat:"קרב",gameOver:"המשחק הסתיים"})[g.phase])}</span></div>
        <button className="seatCompact" onClick={() => inspect(g.player)} aria-label={t(`House ${w(g.player)} · ${g.houses[g.player].power} available Power`, `בית ${w(g.player)} · ${g.houses[g.player].power} אסימוני כוח זמינים`)}><Sigil id={g.player} size={23}/><b>{g.houses[g.player].power}</b></button>
        <div className="toolbarMapZoom" aria-label={t("Map zoom controls", "כלי הגדלת המפה")}>
          <strong>🔍 {t("Map", "מפה")}:</strong>
          <button type="button" onClick={() => sendMapZoom("in")} aria-label={t("Zoom in map", "הגדל מפה")}>＋ <span>{t("Zoom in", "הגדל")}</span></button>
          <output aria-live="polite">{mapZoomPercent}%</output>
          <button type="button" onClick={() => sendMapZoom("out")} aria-label={t("Zoom out map", "הקטן מפה")}>− <span>{t("Zoom out", "הקטן")}</span></button>
          <button type="button" onClick={() => sendMapZoom("fit")} aria-label={t("Fit map to screen", "התאם למסך")}>⟲ <span>{t("Fit", "התאם למסך")}</span></button>
        </div>
        <div className="phaseStepper" aria-label={t("Current game phase", "שלב המשחק הנוכחי")}>
          {(["westeros", "planning", "raids", "marches", "power"] as const).map((phase, index) => <span key={phase} className={g.phase === phase || (phase === "marches" && g.phase === "combat") || (phase === "planning" && g.phase === "raven") ? "active" : ""}><b>{index + 1}</b>{t(({westeros:"Westeros",planning:"Planning",raids:"Raids",marches:"Marches",power:"Power"})[phase],({westeros:"וסטרוז",planning:"תכנון",raids:"פשיטות",marches:"צעידות",power:"ביסוס כוח"})[phase])}</span>)}
        </div>
        <nav className="mapTools" aria-label={t("Game tools", "כלי משחק")}>
          <button onClick={() => M("tracks")}><Flag size={16}/>{t("Tracks", "מסלולים")}</button>
          <button className="relativeTool" onClick={() => M("diplomacy")}><Link2 size={16}/>{t("Diplomacy", "דיפלומטיה")}{!!g.incomingRavens?.length && <i>{g.incomingRavens.length}</i>}</button>
          <button onClick={() => M("log")}><ScrollText size={16}/>{t("Log", "יומן")}</button>
          <button onClick={() => M("rules")}><BookOpen size={16}/>{t("Rules", "חוקים")}</button>
          <button onClick={() => M("saves")}><Save size={16}/>{t("Save", "שמירה")}</button>
          <button onClick={() => M("setup")} title={t("New campaign", "מערכה חדשה")} aria-label={t("New campaign", "מערכה חדשה")}><Plus size={17}/></button>
          <button className="soundToggle" onClick={() => { const next = !soundOn; setSoundOn(next); try { localStorage.setItem("agot:sound", next ? "on" : "off"); } catch {} if (next) playTabletopCue("coin", true); }} aria-label={soundOn ? t("Mute sound", "השתקת צליל") : t("Unmute sound", "הפעלת צליל")} title={soundOn ? t("Sound on", "צליל פעיל") : t("Sound off", "צליל כבוי")}>{soundOn ? <Volume2 size={17}/> : <VolumeX size={17}/>}</button>
          <button className="langCompact" onClick={toggle} aria-label={t("Switch language", "החלפת שפה")}>{l === "en" ? "עב" : "EN"}</button>
        </nav>
      </header>
      <main className="gameViewport">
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
              onEmpty={() => setInspectorOpen(false)}
            />
            <TurnControls g={g} update={updateGame} onNewCampaign={() => M("setup")} />
            {inspectorOpen && <div className="territoryDrawerShade" onClick={() => setInspectorOpen(false)}><div onClick={(event) => event.stopPropagation()}><Inspector g={g} sel={sel} select={(id) => { S(id); P(""); }} inspect={inspect} onClose={() => setInspectorOpen(false)} /></div></div>}
          </div>
        </div>
        <SideHud g={g} feed={actionFeed} inspect={inspect} />
      </main>
      {g.pendingPactDecision && (
        <div className="pactDecisionShade" role="presentation">
          <section className="pactDecisionCard" role="alertdialog" aria-modal="true" aria-label={t("Oath at the crossroads", "שבועה בצומת") }>
            <small>{t("THE MOMENT OF TRUTH", "רגע האמת")}</small>
            <h2>{t("Honor or betray?", "לכבד או לבגוד?")}</h2>
            <p>{t(`You promised House ${w(g.pendingPactDecision.counterpart)} not to ${g.pendingPactDecision.kind === "march" ? "march into" : "raid"} ${areaName(l, territory(g.pendingPactDecision.targetArea))}. This promise is not binding: choose whether to keep your word.`, `הבטחתם לבית ${w(g.pendingPactDecision.counterpart)} שלא ${g.pendingPactDecision.kind === "march" ? "לצעוד אל" : "לפשוט על"} ${areaName(l, territory(g.pendingPactDecision.targetArea))}. ההבטחה אינה מחייבת: בחרו אם לעמוד במילתכם.`)}</p>
            <div><button className="gold" onClick={() => updateGame(resolvePactDecision(g, true))}>{t("Honor the pact", "כבדו את ההסכם")}</button><button className="betrayButton" onClick={() => updateGame(resolvePactDecision(g, false))}>{t("Betray and proceed", "בגדו והמשיכו")}</button></div>
          </section>
        </div>
      )}
      {modal && (
        <Dialog toggle={toggle} title={titles[modal]} close={() => M("")}>
          {modal === "rules" ? (
            <RulebookModal />
          ) : modal === "tracks" ? (
            <RealmLedger g={g} inspect={inspect} />
          ) : modal === "log" ? (
            <section className="campaignLog">{g.diplomacyLog?.length ? [...g.diplomacyLog].reverse().map((entry) => <article key={entry.id}><small>{t("ROUND", "סיבוב")} {entry.round} · {t(entry.kind.toUpperCase(), entry.kind === "betrayal" ? "בגידה" : entry.kind === "honored" ? "כובד" : entry.kind === "proposal" ? "הצעה" : entry.kind === "accepted" ? "התקבל" : "נדחה")}</small><p>{entry.message[l]}</p></article>) : <p>{t("The campaign log is quiet for now.", "יומן המערכה שקט לעת עתה.")}</p>}</section>
          ) : modal === "diplomacy" ? (
            <DiplomacyModal g={g} update={replace} />
          ) : modal === "order" ? (
            <OrderPicker
              g={g}
              area={sel}
              apply={(id) => {
                playTabletopCue("order", soundOn);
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
  onClose,
}: {
  g: GameState;
  sel: string;
  select: (id: string) => void;
  inspect: (h: HouseId) => void;
  onClose: () => void;
}) {
  const { l, t, w } = useText(),
    r = territory(sel),
    o = owner(g, r),
    a = g.areas[sel];
  return (
    <section className="panel inspector" role="dialog" aria-modal="true" aria-label={`${t("Territory Inspector", "סקירת אזור")}: ${areaName(l, r)}`}>
      <div className="panelHead">
        <h2>
          <ScanEye />
          {t("Territory Inspector", "סקירת אזור")}
        </h2>
        <button className="drawerClose" aria-label={t("Close inspector", "סגירת הסוקר")} onClick={onClose}><X size={16}/></button>
      </div>
      <div className={"vista " + (sel === "winterfell" ? "winter" : "other")} style={sel === "winterfell" ? { backgroundImage: `linear-gradient(0deg, #171d18ed 0%, #20282239 67%), url("${publicAsset("winterfell.webp")}")` } : undefined}>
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
