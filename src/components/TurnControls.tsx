import { useEffect, useState, type ReactNode } from "react";
import type { GameState, HouseId, Unit } from "../types/game";
import { occupied, legalOrders } from "../engine/planning";
import {
  revealOrders,
  skipRaven,
  ravenSwap,
  ravenWildling,
  pendingOrders,
  advanceActionStep,
} from "../engine/gameLoop";
import {
  marchDestinations,
  musterDestinations,
  passMarch,
  raidTargets,
  resolvePower,
  resolveRaid,
  march,
  resolveBotMarch,
} from "../engine/actionPhase";
import { resolveWesteros } from "../engine/westerosPhase";
import { chooseClashBids, choosePowerDecision, chooseRaidTarget, chooseWesterosChoice, chooseWildlingBid, eventDecisionMaker } from "../engine/ai";
import { westerosDecks, wildlings } from "../data/westerosData";
import { areaName } from "../i18n";
import { territory, useText } from "./shared";
import type { OrderId } from "../engine/planning";
import { EventArt } from "./CardArt";
import { CombatModal } from "./CombatModal";
import { autoResolveCombat, combatNeedsHumanInput } from "../engine/combat";
import { VictoryModal } from "./VictoryModal";
import type { ActionCue } from "./ActionAnimationOverlay";

export function fastForwardBotActions(initial: GameState): GameState {
  let g = initial;
  for (let i = 0; i < 160; i++) {
    if (g.phase === "combat") {
      if (combatNeedsHumanInput(g)) break;
      const resolved = autoResolveCombat(g);
      if (resolved === g) break;
      g = resolved;
      continue;
    }
    if (g.phase === "raids") {
      const entry = pendingOrders(g, "raid")[0];
      if (!entry) { g = advanceActionStep(g); continue; }
      const [from] = entry, actor = g.orderOwners?.[from];
      if (!actor || actor === g.player) break;
      const targets = raidTargets(g, from), target = chooseRaidTarget(g, actor, targets);
      const touchesPlayer = !!target && g.orderOwners?.[target] === g.player;
      g = resolveRaid(g, from, target);
      if (touchesPlayer) {
        g = { ...g, decisionAnnouncement: { en: `${actor} raided your ${target} order. Review the board before continuing.`, he: `בית ${actor} פשט על הפקודה שלכם באזור ${target}. בדקו את הלוח לפני ההמשך.` } };
        break;
      }
      continue;
    }
    if (g.phase === "marches") {
      const entry = pendingOrders(g, "march")[0];
      if (!entry) { g = advanceActionStep(g); continue; }
      const [from] = entry, actor = g.orderOwners?.[from];
      if (!actor || actor === g.player) break;
      g = resolveBotMarch(g, from);
      if (g.phase === "combat" && combatNeedsHumanInput(g)) break;
      continue;
    }
    if (g.phase === "power") {
      const entry = pendingOrders(g, "powerOrder")[0];
      if (!entry) { g = advanceActionStep(g); continue; }
      const [from] = entry, actor = g.orderOwners?.[from];
      if (!actor || actor === g.player) break;
      const decision = choosePowerDecision(g, actor, from);
      try { g = resolvePower(g, from, decision.choice, decision.choice === "muster" ? decision.unit : undefined, decision.choice === "muster" ? decision.count : 1, decision.choice === "muster" ? decision.destination : undefined); }
      catch { g = resolvePower(g, from); }
      continue;
    }
    break;
  }
  return g;
}

export function TurnControls({
  g,
  update,
  onNewCampaign,
}: {
  g: GameState;
  update: (g: GameState, cue?: Omit<ActionCue, "id">) => void;
  onNewCampaign?: () => void;
}) {
  const { t, l, w } = useText();
  const [ravenArea, setRavenArea] = useState("");
  const [peek, setPeek] = useState<string | null>(null);
  const [peekBottom, setPeekBottom] = useState(false);
  const [eventChoices, setEventChoices] = useState<Record<string, string>>({});
  const [marchCounts, setMarchCounts] = useState<Partial<Record<Unit, number>>>(
    {},
  );
  const [showVictory, setShowVictory] = useState(true);
  useEffect(() => setEventChoices({}), [g.round]);
  useEffect(() => {
    if (g.phase === "gameOver") setShowVictory(true);
  }, [g.phase]);
  if (g.phase === "combat") return <CombatModal g={g} update={update} />;
  if (g.phase === "gameOver")
    return showVictory ? (
      <VictoryModal
        g={g}
        onDismiss={() => setShowVictory(false)}
        onNewCampaign={() => {
          setShowVictory(false);
          onNewCampaign?.();
        }}
      />
    ) : null;
  const title = (id: string) =>
    [...westerosDecks.I, ...westerosDecks.II, ...westerosDecks.III].find(
      (c) => c.id === id,
    )?.title[l] ??
    wildlings.find((c) => c.id === id)?.title[l] ??
    id;
  const area = (id: string) => areaName(l, territory(id));
  const box = (titleText: string, text: string, children: ReactNode) => (
    <section
      className={`turnControls${g.phase === "westeros" ? " revealModal" : ""}`}
      role={g.phase === "westeros" ? "dialog" : undefined}
      aria-modal={g.phase === "westeros" ? true : undefined}
      aria-label={
        g.phase === "westeros"
          ? t("Westeros cards revealed", "קלפי וסטרוז נחשפו")
          : undefined
      }
    >
      <div>
        <label>{titleText}</label>
        <p>{text}</p>
      </div>
      <div className="turnActions">{children}</div>
    </section>
  );

  if (g.phase === "planning") {
    const missing = occupied(g).filter((id) => !g.orders[id]);
    return box(
      t("PLANNING PHASE", "שלב התכנון"),
      missing.length
        ? t(
            `${missing.length} orders still need to be placed before revealing.`,
            `נותרו ${missing.length} פקודות להצבה לפני החשיפה.`,
          )
        : t(
            "All orders are ready. Lock them to assign bot orders and reveal the board.",
            "כל הפקודות מוכנות. נעלו אותן כדי להציב פקודות לבוטים ולחשוף את הלוח.",
          ),
      <button
        className="gold"
        disabled={missing.length > 0}
        onClick={() => update(revealOrders(g))}
      >
        {t("Lock Orders / Reveal", "נעלו פקודות / חשפו")}
      </button>,
    );
  }
  if (g.phase === "raven") {
    const raven = g.raven;
    if (!raven || raven.holder !== g.player)
      return box(
        t("MESSENGER RAVEN", "עורב השליח"),
        t(
          "The Raven holder chooses an order exchange, Wildling-card peek, or skip.",
          "מחזיק העורב בוחר להחליף פקודה, להציץ בקלף פראים או לדלג.",
        ),
        <button onClick={() => update(skipRaven(g))}>
          {t("Continue to Raids", "המשך לפשיטות")}
        </button>,
      );
    const areas = Object.keys(g.orderOwners ?? {}).filter(
      (id) => g.orderOwners?.[id] === raven.holder,
    );
    const legal = ravenArea
      ? legalOrders(
          { ...g, player: raven.holder, phase: "planning" },
          ravenArea,
        ).filter((id) => id !== g.orders[ravenArea])
      : [];
    return box(
      t("MESSENGER RAVEN", "עורב השליח"),
      t(
        "Use one Raven benefit, then the revealed orders resolve.",
        "בחרו הטבת עורב אחת, ואז הפקודות שנחשפו ייפתרו.",
      ),
      <>
        <label className="inlinePick">
          {t("Swap an order", "החלפת פקודה")}
          <select
            value={ravenArea}
            onChange={(e) => setRavenArea(e.target.value)}
          >
            <option value="">{t("Choose area", "בחירת אזור")}</option>
            {areas.map((id) => (
              <option key={id} value={id}>
                {area(id)} · {g.orders[id]}
              </option>
            ))}
          </select>
        </label>
        {ravenArea && (
          <select
            aria-label={t("Replacement order", "פקודה חלופית")}
            onChange={(e) => {
              if (e.target.value)
                update(ravenSwap(g, ravenArea, e.target.value as OrderId));
            }}
          >
            <option value="">
              {t("Choose unused order", "בחירת פקודה פנויה")}
            </option>
            {legal.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        )}
        <button
          disabled={peek !== null}
          onClick={() => {
            setPeek(g.decks.wildling[0] ?? null);
            setPeekBottom(false);
          }}
        >
          {t(
            "Peek: leave Wildling card on top",
            "הצצה: השאירו קלף פראים למעלה",
          )}
        </button>
        <button
          disabled={peek !== null}
          onClick={() => {
            setPeek(g.decks.wildling[0] ?? null);
            setPeekBottom(true);
          }}
        >
          {t("Peek: move it to bottom", "הצצה: העבירו אותו לתחתית")}
        </button>
        {peek && (
          <>
            <small>
              {t("Peeked card: ", "הקלף שנחשף: ")}
              {title(peek)}
            </small>
            <button onClick={() => update(ravenWildling(g, peekBottom).state)}>
              {t("Confirm Raven choice", "אשרו בחירת עורב")}
            </button>
          </>
        )}
        <button disabled={peek !== null} onClick={() => update(skipRaven(g))}>
          {t("Skip", "דלג")}
        </button>
      </>,
    );
  }
  if (g.phase === "raids") {
    const entry = pendingOrders(g, "raid")[0];
    if (!entry)
      return box(
        t("RAIDS COMPLETE", "הפשיטות הושלמו"),
        t("All Raid orders have resolved.", "כל פקודות הפשיטה נפתרו."),
        <button onClick={() => update(advanceActionStep(g))}>
          {t("Begin Marches", "התחילו צעידות")}
        </button>,
      );
    const [from] = entry,
      actor = g.orderOwners?.[from];
    if (actor !== g.player) {
      const targets = raidTargets(g, from);
      const target = actor ? chooseRaidTarget(g, actor, targets) : targets[0];
      return box(
        t("RAIDS", "פשיטות"),
        t(
          `${area(from)} resolves next for ${actor ? w(actor) : "?"}.`,
          `${area(from)} נפתר/ת כעת עבור הבית הבא.`,
        ),
        <>
          <button onClick={() => update(resolveRaid(g, from, target), { kind: "raid", house: actor ?? g.player, from, to: target })}>
            {target ? t("Resolve bot raid", "פתרו פשיטת בוט") : t("Pass bot raid", "דלגו על פשיטת הבוט")}
          </button>
          <button className="fastForwardButton" onClick={() => update(fastForwardBotActions(g))}>{t("⏭ Skip / Fast-forward Bots", "⏭ דלג על תור הבוטים / הרץ מהר")}</button>
        </>,
      );
    }
    const targets = raidTargets(g, from);
    return box(
      t("RAIDS", "פשיטות"),
      t(
        `Choose one adjacent enemy order to raid from ${area(from)}, or pass.`,
        `בחרו פקודת אויב סמוכה לפשיטה מתוך ${area(from)}, או דלגו.`,
      ),
      <>
        {targets.map((id) => (
          <button key={id} onClick={() => update(resolveRaid(g, from, id), { kind: "raid", house: actor ?? g.player, from, to: id })}>
            {area(id)}
          </button>
        ))}
        <button onClick={() => update(resolveRaid(g, from))}>
          {t("Pass", "דלג")}
        </button>
      </>,
    );
  }
  if (g.phase === "marches") {
    const entry = pendingOrders(g, "march")[0];
    if (!entry)
      return box(
        t("MARCHES COMPLETE", "הצעידות הושלמו"),
        t("All March orders have resolved.", "כל פקודות הצעדה נפתרו."),
        <button onClick={() => update(advanceActionStep(g))}>
          {t("Begin Consolidate Power", "התחילו ביסוס כוח")}
        </button>,
      );
    const [from] = entry,
      actor = g.orderOwners?.[from],
      destinations = marchDestinations(g, from);
    if (
      actor !== g.player ||
      !g.areas[from].units.some((u) => u.house === g.player)
    )
      return box(
        t("MARCHES", "צעידות"),
        t(
          `${area(from)} has a bot March order.`,
          `${area(from)} עם פקודת צעדה של בוט.`,
        ),
        <>
          <button onClick={() => update(resolveBotMarch(g, from))}>{t("Resolve bot march", "פתרו צעדת בוט")}</button>
          <button className="fastForwardButton" onClick={() => update(fastForwardBotActions(g))}>{t("⏭ Skip / Fast-forward Bots", "⏭ דלג על תור הבוטים / הרץ מהר")}</button>
        </>,
      );
    const unitKinds: Unit[] = ["footman", "knight", "ship", "siege-engine"];
    const counts = Object.fromEntries(
      unitKinds.map((kind) => [
        kind,
        g.areas[from].units.filter(
          (u) => u.house === g.player && u.type === kind,
        ).length,
      ]),
    ) as Record<Unit, number>;
    const selection = Object.fromEntries(
      unitKinds.map((kind) => [
        kind,
        Math.min(marchCounts[kind] ?? counts[kind], counts[kind]),
      ]),
    ) as Partial<Record<Unit, number>>;
    const selectedCount = Object.values(selection).reduce(
      (n, value) => n + (value ?? 0),
      0,
    );
    return box(
      t("MARCHES", "צעידות"),
      t(
        `Choose units from ${area(from)} and a legal adjacent destination.`,
        `בחרו יחידות מ־${area(from)} ויעד חוקי סמוך.`,
      ),
      <>
        {unitKinds
          .filter((kind) => counts[kind] > 0)
          .map((kind) => (
            <label className="inlinePick" key={kind}>
              {w(kind)}
              <select
                value={selection[kind]}
                onChange={(e) =>
                  setMarchCounts((current) => ({
                    ...current,
                    [kind]: Number(e.target.value),
                  }))
                }
              >
                {Array.from({ length: counts[kind] + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          ))}
        {destinations.map((id) => (
          <button
            disabled={!selectedCount}
            key={id}
            onClick={() => {
              try {
                update(march(g, from, id, selection), { kind: "march", house: g.player, from, to: id });
                setMarchCounts({});
              } catch (error) {
                if (
                  error instanceof Error &&
                  error.message.includes("Choose whether")
                ) {
                  const leave = window.confirm(
                    t(
                      "Leave a Power token to keep control of the vacated land?",
                      "להשאיר אסימון כוח כדי לשמור על השליטה באזור שפונה?",
                    ),
                  );
                  try {
                    update(march(g, from, id, selection, leave), { kind: "march", house: g.player, from, to: id });
                  } catch (retryError) {
                    alert(
                      retryError instanceof Error
                        ? retryError.message
                        : String(retryError),
                    );
                  }
                } else
                  alert(error instanceof Error ? error.message : String(error));
              }
            }}
          >
            {area(id)}
          </button>
        ))}
        <button onClick={() => update(passMarch(g, from))}>
          {t("Pass", "דלג")}
        </button>
      </>,
    );
  }
  if (g.phase === "power") {
    const entry = pendingOrders(g, "powerOrder")[0];
    if (!entry)
      return box(
        t("POWER ORDERS COMPLETE", "פקודות הכוח הושלמו"),
        t(
          "All Consolidate Power orders have resolved.",
          "כל פקודות ביסוס הכוח נפתרו.",
        ),
        <button onClick={() => update(advanceActionStep(g))}>
          {t("Begin Westeros phase", "התחילו שלב וסטרוז")}
        </button>,
      );
    const [from] = entry,
      actor = g.orderOwners?.[from],
      r = territory(from);
    const starred = g.orders[from].endsWith("Star"),
      canMuster =
        starred &&
        r.type === "land" &&
        r.castleType !== "none" &&
        actor === g.player;
    const units: Unit[] = ["footman", "knight", "siege-engine"];
    const shipDestinationChoices = canMuster
      ? [1, 2].flatMap((count) => musterDestinations(g, g.player, from, count).map((destination) => ({ destination, count })))
      : [];
    if (actor !== g.player)
      return box(
        t("CONSOLIDATE POWER", "ביסוס כוח"),
        t(
          `${area(from)} resolves for a bot.`,
          `${area(from)} נפתר/ת עבור בוט.`,
        ),
        <>
          <button onClick={() => {
            if (!actor) return;
            const decision = choosePowerDecision(g, actor, from);
            try {
              update(resolvePower(g, from, decision.choice, decision.choice === "muster" ? decision.unit : undefined, decision.choice === "muster" ? decision.count : 1, decision.choice === "muster" ? decision.destination : undefined));
            } catch { update(resolvePower(g, from)); }
          }}>{t("Resolve bot order", "פתרו פקודת בוט")}</button>
          <button className="fastForwardButton" onClick={() => update(fastForwardBotActions(g))}>{t("⏭ Skip / Fast-forward Bots", "⏭ דלג על תור הבוטים / הרץ מהר")}</button>
        </>,
      );
    return box(
      t("CONSOLIDATE POWER", "ביסוס כוח"),
      t(
        `Resolve ${area(from)}: collect Power, or muster with the starred castle order.`,
        `פתרו את ${area(from)}: אספו כוח או גייסו עם פקודת טירה מכוכבת.`,
      ),
      <>
        <button onClick={() => update(resolvePower(g, from))}>
          {t("Collect Power", "אספו כוח")}
        </button>
        {canMuster &&
          units.map((unit) => (
            <button
              key={unit}
              onClick={() => {
                try {
                  update(resolvePower(g, from, "muster", unit));
                } catch (error) {
                  alert(error instanceof Error ? error.message : String(error));
                }
              }}
            >
              {t("Muster ", "גייסו ")}
              {w(unit)}
            </button>
          ))}
        {shipDestinationChoices.map(({ destination, count }) => (
          <button
            key={`ship-${count}-${destination}`}
            onClick={() => update(resolvePower(g, from, "muster", "ship", count, destination))}
          >
            {count === 1 ? t("Muster ship to: ", "גייסו ספינה אל: ") : t(`Muster ${count} ships to: `, `גייסו ${count} ספינות אל: `)}
            {areaName(l, territory(destination))}
          </button>
        ))}
      </>,
    );
  }
  if (g.phase === "westeros") {
    const revealed = g.revealed ?? [];
    const prompts = revealed.filter(({ card }) => eventDecisionMaker(g, card) === g.player);
    const botDecisionCards = revealed.filter(({ card }) => {
      const holder = eventDecisionMaker(g, card);
      return !!holder && holder !== g.player;
    });
    const needsClash = revealed.some(({ card }) => {
      if (card === "clash-of-kings" || eventChoices[card] === "clash-of-kings") return true;
      const holder = card === "dark-wings-dark-words" ? eventDecisionMaker(g, card) : undefined;
      return !!holder && holder !== g.player && chooseWesterosChoice(g, holder, card) === "clash-of-kings";
    });
    const needsAttack =
      revealed.some(({ card }) => card === "wildlings-attack") ||
      g.wildlingThreat >= 12;
    const list =
      revealed.map(({ deck, card }) => `${deck}: ${title(card)}`).join(" · ") ||
      t("No card was drawn.", "לא נשלף קלף.");
    return box(
      t("WESTEROS PHASE", "שלב וסטרוז"),
      t(`Round ${g.round} · ${list}`, `סיבוב ${g.round} · ${list}`),
      <>
        <div className="eventRevealStrip">
          {revealed.map(({ deck, card }) => (
            <article className={`eventRevealCard pack${deck}`} key={card}>
              <div className="eventRevealScene">
                <EventArt id={card} deck={deck} />
              </div>
              <small>
                {t("WESTEROS · DECK ", "וסטרוז · חפיסה ")}
                {deck}
              </small>
              <strong>{title(card)}</strong>
            </article>
          ))}
        </div>
        {botDecisionCards.map(({ card }) => {
          const holder = eventDecisionMaker(g, card)!;
          const selected = chooseWesterosChoice(g, holder, card);
          const description: Record<string, [string, string]> = {
            supply: ["Supply", "אספקה"], mustering: ["Mustering", "גיוס"], none: ["no additional effect", "ללא השפעה נוספת"],
            "clash-of-kings": ["Clash of Kings", "עימות המלכים"], "game-of-thrones": ["Game of Thrones", "משחקי הכס"],
            "no-defense": ["no Defense orders this round", "אסור להניח פקודות הגנה בסיבוב זה"],
            "no-march-plus-one": ["no +1 March orders this round", "אסור להניח פקודות צעדה ‎+1 בסיבוב זה"],
          };
          const titleByCard: Record<string, [string, string]> = {
            "a-throne-of-blades": ["Iron Throne", "כס הברזל"],
            "dark-wings-dark-words": ["Messenger Raven", "עורב השליח"],
            "put-to-the-sword": ["Valyrian Steel Blade", "להב הפלדה הוולריאנית"],
          };
          return <p className="botDecisionNotice" key={card} role="status">{t(`House ${w(holder)} (holder of the ${titleByCard[card][0]}) chooses ${title(card)}: ${description[selected]?.[0] ?? selected}.`, `בית ${w(holder)} (מחזיק ${titleByCard[card][1]}) בוחר בקלף '${title(card)}': ${description[selected]?.[1] ?? selected}.`)}</p>;
        })}
        {needsAttack && <p className="botDecisionNotice" role="status">{t("Each bot bids strategically; any Wildling penalty or reward is applied automatically by the affected House's AI.", "כל בוט מציע כוח לפי הערכתו; עונש או פרס של הפראים נבחר ומוחל אוטומטית על ידי הבינה של הבית המושפע.")}</p>}
        {prompts.map(({ card }) => (
          <label className="inlinePick" key={card}>
            {title(card)}
            <select
              data-event={card}
              value={eventChoices[card] ?? ""}
              onChange={(e) =>
                setEventChoices((current) => ({
                  ...current,
                  [card]: e.target.value,
                }))
              }
            >
              <option value="">{t("Choose effect", "בחרו השפעה")}</option>
              {(card === "a-throne-of-blades"
                ? ["supply", "mustering", "none"]
                : card === "dark-wings-dark-words"
                  ? ["clash-of-kings", "game-of-thrones", "none"]
                  : ["no-defense", "no-march-plus-one", "none"]
              ).map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          className="gold"
          disabled={prompts.some(({ card }) => !eventChoices[card])}
          onClick={() => {
            const bids: Partial<Record<HouseId, number>> = {};
            const clashBids: Partial<
              Record<
                "ironThrone" | "fiefdoms" | "kingsCourt",
                Partial<Record<HouseId, number>>
              >
            > = {};
            if (needsClash) {
              const botBids = Object.fromEntries((Object.keys(g.bots) as HouseId[]).map((house) => [house, chooseClashBids(g, house)]));
              for (const track of [
                "ironThrone",
                "fiefdoms",
                "kingsCourt",
              ] as const) {
                const raw = window.prompt(
                  t(
                    `Secret bid for ${track} (0 to pass):`,
                    `הצעה סודית למסלול ${track} (0 לדילוג):`,
                  ),
                  "0",
                );
                const one: Partial<Record<HouseId, number>> = {
                  [g.player]: Math.max(
                    0,
                    Math.min(g.houses[g.player].power, Number(raw) || 0),
                  ),
                };
                for (const house of Object.keys(g.bots) as HouseId[])
                  one[house] = Math.min(g.houses[house].power, botBids[house]?.[track] ?? 0);
                clashBids[track] = one;
              }
            }
            if (needsAttack) {
              const raw = window.prompt(
                t(
                  "Secret Power bid for the Wildlings (0 to pass):",
                  "הצעת כוח סודית לפראים (0 לדילוג):",
                ),
                "0",
              );
              bids[g.player] = Math.max(
                0,
                Math.min(g.houses[g.player].power, Number(raw) || 0),
              );
              for (const house of Object.keys(g.bots) as HouseId[])
                bids[house] = chooseWildlingBid(g, house);
            }
            update(
              resolveWesteros(g, { choices: eventChoices, bids, clashBids }),
            );
          }}
        >
          {t("Resolve events & begin Planning", "פתרו אירועים והתחילו תכנון")}
        </button>
      </>,
    );
  }
  return null;
}
