import { useEffect, useState } from "react";
import { housesData } from "../data/housesData";
import { mapData } from "../data/mapData";
import { orderSet } from "../engine/planning";
import {
  answerCombatChoice,
  autoResolveCombat,
  chooseCasualtiesForCombat,
  chooseHouseCard,
  chooseRetreat,
  chooseRetreatCasualtiesForCombat,
  chooseSupport,
  combatNeedsHumanInput,
  combatTotals,
  retreatLossesNeeded,
  retreatOptions,
  useValyrianBlade,
} from "../engine/combat";
import type {
  CombatSide,
  GameState,
  HouseId,
  Track,
  Unit,
} from "../types/game";
import { areaName } from "../i18n";
import { territory, useText, Sigil } from "./shared";
import { HousePortrait } from "./CardArt";
import { submitPactProposal } from "../engine/diplomacy";

const abilityCopy: Record<string, [string, string]> = {
  "stannis-baratheon": [
    "If an opponent is higher on the Iron Throne, gain +1 strength.",
    "אם היריב מדורג מעליכם בכס הברזל, קבלו ‎+1 עוצמה.",
  ],
  "renly-baratheon": [
    "On a win, upgrade one participating Footman to a Knight.",
    "בניצחון, שדרגו רגלי משתתף אחד לאביר.",
  ],
  "ser-davos-seaworth": [
    "If Stannis is in your discard pile, gain +1 strength and one Sword.",
    "אם סטאניס בערימת המשומשים, קבלו ‎+1 עוצמה וחרב אחת.",
  ],
  "salladhor-saan": [
    "If supported, non-Baratheon Ships have 0 strength.",
    "אם קיבלתם תמיכה, לספינות שאינן באראתיאון עוצמה 0.",
  ],
  patchface: [
    "After combat, look at the opponent's hand and discard one card.",
    "לאחר הקרב, הביטו ביד היריב והשליכו קלף אחד.",
  ],
  "tywin-lannister": ["On a win, gain 2 Power.", "בניצחון, קבלו 2 כוח."],
  "ser-kevan-lannister": [
    "When attacking, your participating Footmen count as 2 strength each.",
    "בהתקפה, כל רגלי משתתף שלכם נחשב לעוצמה 2.",
  ],
  "tyrion-lannister": [
    "Cancel the opponent's revealed card; they must reveal a different card if able.",
    "בטלו את הקלף שנחשף ליריב; עליו לחשוף קלף אחר אם ניתן.",
  ],
  "cersei-lannister": [
    "On a win, remove one losing opponent Order token anywhere on the board.",
    "בניצחון, הסירו פקודת יריב מפסיד מכל אזור בלוח.",
  ],
  "robb-stark": [
    "On a win, choose the loser's legal retreat area.",
    "בניצחון, בחרו את אזור הנסיגה החוקי של המפסיד.",
  ],
  "roose-bolton": [
    "On a loss, return your entire discarded House-card pile to your hand.",
    "בהפסד, החזירו את כל קלפי הבית המשומשים לידכם.",
  ],
  "the-blackfish": [
    "You suffer no casualties from House-card abilities or Sword icons this combat.",
    "אינכם סופגים אבדות מיכולות קלפים או מסמלי חרב בקרב זה.",
  ],
  "catelyn-stark": [
    "Double the Defense Order modifier in the embattled area.",
    "הכפילו את תוספת פקודת ההגנה באזור הקרב.",
  ],
  "arianne-martell": [
    "When defending and losing, the attacker returns to its origin; you still retreat.",
    "בהגנה ובהפסד, התוקף חוזר לנקודת המוצא; אתם עדיין נסוגים.",
  ],
  "nymeria-sand": [
    "Gain +1 Fortification when defending or +1 Sword when attacking.",
    "קבלו ‎+1 מגן בהגנה או ‎+1 חרב בהתקפה.",
  ],
  "doran-martell": [
    "Move the opponent to the bottom of an Influence track.",
    "העבירו את היריב לתחתית אחד ממסלולי ההשפעה.",
  ],
  "victarion-greyjoy": [
    "When attacking, your participating Ships count as 2 strength each.",
    "בהתקפה, כל ספינה משתתפת שלכם נחשבת לעוצמה 2.",
  ],
  "balon-greyjoy": [
    "The opponent's printed House-card strength is reduced to 0.",
    "עוצמת קלף הבית המודפסת של היריב יורדת ל־0.",
  ],
  "theon-greyjoy": [
    "When defending a Castle or Stronghold, gain +1 strength and one Sword.",
    "בהגנה על טירה או מבצר, קבלו ‎+1 עוצמה וחרב.",
  ],
  "asha-greyjoy": [
    "If unsupported, gain +2 Swords and +1 Fortification.",
    "ללא תמיכה, קבלו ‎+2 חרבות ו־‎+1 מגן.",
  ],
  "aeron-damphair": [
    "You may spend 2 Power to discard Aeron and choose a different card.",
    "אפשר להוציא 2 כוח, להשליך את אירון ולבחור קלף אחר.",
  ],
  "mace-tyrell": [
    "Immediately destroy one enemy Footman participating in the combat.",
    "השמידו מיד רגלי אויב המשתתף בקרב.",
  ],
  "ser-loras-tyrell": [
    "On an attacking win, move your March Order into the conquered area for another march.",
    "בניצחון בהתקפה, העבירו את פקודת הצעדה לאזור שנכבש לצעדה נוספת.",
  ],
  "queen-of-thorns": [
    "Remove one enemy Order in an area adjacent to the battle, except the initiating March.",
    "הסירו פקודת אויב באזור סמוך לקרב, מלבד פקודת הצעדה שיזמה אותו.",
  ],
};
const unitName = (unit: Unit, t: (en: string, he: string) => string) =>
  ({
    footman: t("Footman", "רגלי"),
    knight: t("Knight", "אביר"),
    ship: t("Ship", "ספינה"),
    "siege-engine": t("Siege Engine", "מכונת מצור"),
  })[unit];

export function CombatModal({
  g,
  update,
}: {
  g: GameState;
  update: (g: GameState) => void;
}) {
  const { l, t, w } = useText();
  const battle = g.combat;
  const [casualtyPicks, setCasualtyPicks] = useState<number[]>([]);
  const [retreatPick, setRetreatPick] = useState("");
  const [negotiateHouse, setNegotiateHouse] = useState<HouseId | "">("");
  const label = (id: string) => areaName(l, territory(id));
  const houseName = (id: HouseId) => w(id);
  const abilityText = (card: {
    abilityId: string | null;
    textAbility: string;
  }) =>
    l === "he" && card.abilityId && abilityCopy[card.abilityId]
      ? abilityCopy[card.abilityId][1]
      : card.textAbility;
  const act = (next: GameState) =>
    update(next.phase === "combat" ? autoResolveCombat(next) : next);
  useEffect(() => {
    if (g.phase === "combat" && !combatNeedsHumanInput(g)) {
      const next = autoResolveCombat(g);
      if (next !== g) update(next);
    }
  }, [g, update]);
  useEffect(() => {
    setCasualtyPicks([]);
    setRetreatPick("");
  }, [battle?.step, battle?.area, battle?.pendingCard]);
  if (!battle) return null;
  const totals = combatTotals(g)!;
  const pendingHouse: HouseId | null =
    battle.step === "support"
      ? ([
          ...new Set(
            battle.supportAreas
              .map((id) => g.orderOwners?.[id] ?? g.areas[id].units[0]?.house)
              .filter((h): h is HouseId => !!h),
          ),
        ].sort(
          (a, b) =>
            g.tracks.ironThrone.indexOf(a) - g.tracks.ironThrone.indexOf(b),
        )[battle.supportIndex] ?? null)
      : battle.step === "cards"
        ? battle.pendingCard
        : battle.step === "abilities"
          ? (battle.choices.abilityHouse as HouseId)
          : battle.step === "blade"
            ? ([
                battle.attacker,
                ...(battle.defender ? [battle.defender] : []),
              ].filter(
                (h) =>
                  !g.valyrianBladeExhausted &&
                  g.tracks.fiefdoms.indexOf(h) === 0 &&
                  !battle.bladeUsed[h],
              )[battle.abilityIndex] ?? null)
            : battle.step === "casualties"
              ? battle.winner === battle.attacker
                ? battle.defender
                : battle.attacker
              : battle.step === "aftermath"
                ? (battle.choices.postHouse as HouseId)
                : battle.step === "retreatCasualties"
                  ? battle.defender
                  : (battle.retreatChooser ?? battle.defender);
  const humanTurn = pendingHouse === g.player;
  const combatUnits = (houseId: HouseId) =>
    houseId === battle.attacker
      ? battle.attackers.filter((u) => u.house === houseId)
      : g.areas[battle.area].units.filter((u) => u.house === houseId);
  const supportRows = battle.supportAreas
    .filter((id) => battle.supports[id])
    .map((id) => ({
      id,
      owner: g.orderOwners?.[id] ?? g.areas[id].units[0]?.house,
      side: battle.supports[id],
      units: g.areas[id].units.filter((u) => !u.routed).map((u) => u.type),
    }));
  const cardFor = (id: string) =>
    housesData
      .flatMap((h) => h.cards.map((card) => ({ ...card, house: h.id })))
      .find((card) => card.id === id);
  const ability = battle.choices.activeAbility?.split(":")[0];
  const abilityHouse = battle.choices.abilityHouse as HouseId | undefined;
  const opponent =
    abilityHouse === battle.attacker ? battle.defender : battle.attacker;
  const immediateTargets =
    ability === "queen-of-thorns"
      ? (territory(battle.area).adjacentTo ?? []).filter(
          (id) =>
            id !== battle.from &&
            g.orders[id] &&
            g.orderOwners?.[id] === opponent,
        )
      : ability === "mace-tyrell"
        ? [battle.from, battle.area].filter((id) =>
            g.areas[id]?.units.some(
              (u) => u.house === opponent && u.type === "footman" && !u.routed,
            ),
          )
        : [];
  const casualtyUnits = pendingHouse
    ? (battle.step === "retreatCasualties"
        ? g.areas[battle.area].units.filter(
            (u) =>
              u.house === pendingHouse &&
              !u.routed &&
              u.type !== "siege-engine",
          )
        : combatUnits(pendingHouse)
      ).filter((u) => !u.routed && u.type !== "siege-engine")
    : [];
  const casualtyLimit =
    battle.step === "retreatCasualties"
      ? (battle.retreatLosses ?? 0)
      : (battle.casualties[pendingHouse ?? "stark"] ?? 0);
  const retreatingHouse = battle.retreatingHouse ?? battle.defender;
  const retreatTargets = retreatingHouse
    ? retreatOptions(g, battle, retreatingHouse)
    : [];
  const postEffect = battle.choices.postEffect;
  const postVictim = battle.choices.postVictim as HouseId | undefined;
  const postTargets =
    postEffect === "cersei" || postEffect === "renly"
      ? (JSON.parse(battle.choices.postTargets ?? "[]") as string[])
      : [];
  const postCards =
    postEffect === "patchface" && postVictim
      ? g.houses[postVictim].hand
          .map((id) => cardFor(id))
          .filter((card): card is NonNullable<typeof card> => !!card)
      : [];
  const orderModifier = orderSet[g.orders[battle.from]]?.modifier ?? "0";
  const defenseModifier =
    g.orders[battle.area] && orderSet[g.orders[battle.area]]?.kind === "defense"
      ? orderSet[g.orders[battle.area]].modifier
      : "0";
  const chooseSide = (side: CombatSide) => {
    if (pendingHouse) act(chooseSupport(g, pendingHouse, side));
  };
  const hand = pendingHouse
    ? g.houses[pendingHouse].hand
        .map((id) => cardFor(id))
        .filter((card): card is NonNullable<typeof card> => !!card)
    : [];
  const displayUnits = (
    rows: { house: HouseId; type: Unit; routed: boolean }[],
  ) =>
    rows.length ? (
      rows.map((u, i) => (
        <span
          className={`combatUnit${u.routed ? " routed" : ""}`}
          key={`${u.house}-${u.type}-${i}`}
          title={unitName(u.type, t)}
        >
          {unitName(u.type, t)}
        </span>
      ))
    ) : (
      <i>{t("None", "אין")}</i>
    );
  return (
    <div className="combatBackdrop" role="presentation">
      <section
        className="combatArena"
        role="dialog"
        aria-modal="true"
        aria-label={t("Battle arena", "זירת קרב")}
      >
        <header className="combatHeader">
          <div>
            <small>{t("BATTLE IN", "קרב באזור")}</small>
            <h2>{label(battle.area)}</h2>
          </div>
          <div className="combatQuickNegotiate">
            <select aria-label={t("House to negotiate with", "בית למשא ומתן")} value={negotiateHouse} onChange={(event) => setNegotiateHouse(event.target.value as HouseId | "")}>
              <option value="">{t("Quick negotiate…", "משא ומתן מהיר…")}</option>
              {housesData.filter((house) => house.id !== g.player && !!g.bots[house.id]).map((house) => <option key={house.id} value={house.id}>{house.name}</option>)}
            </select>
            <button disabled={!negotiateHouse} onClick={() => {
              if (!negotiateHouse) return;
              const result = submitPactProposal(g, negotiateHouse, { type: "support_pledge", combatArea: battle.area }, g.player);
              update({ ...result.state, decisionAnnouncement: result.response?.response });
              setNegotiateHouse("");
            }}>{t("Ask for support", "בקשת תמיכה")}</button>
          </div>
          <strong className="combatStep">
            {t("STEP", "שלב")}{" "}
            {
              {
                support: 1,
                cards: 3,
                abilities: 4,
                blade: 5,
                casualties: 6,
                retreat: 6,
                retreatCasualties: 6,
                aftermath: 6,
              }[battle.step]
            }{" "}
            / 6
          </strong>
        </header>
        <div className="combatSides">
          <article className="combatSide attackerSide">
            <div className="combatHouse">
              <Sigil id={battle.attacker} size={38} />
              <strong>{houseName(battle.attacker)}</strong>
              <span>{t("ATTACKER", "תוקף")}</span>
            </div>
            <div className="combatTroops">{displayUnits(battle.attackers)}</div>
            <p>
              {t("March order", "פקודת צעדה")}: {orderModifier}
            </p>
            <strong className="combatTotal">{totals.attacker}</strong>
            <small>
              {t("strength", "עוצמה")} · {totals.attackerSwords} ⚔ ·{" "}
              {totals.attackerFortifications} 🛡
            </small>
          </article>
          <div className="combatVersus">VS</div>
          <article className="combatSide defenderSide">
            <div className="combatHouse">
              {battle.defender ? (
                <Sigil id={battle.defender} size={38} />
              ) : (
                <span className="garrisonIcon">♜</span>
              )}
              <strong>
                {battle.defender
                  ? houseName(battle.defender)
                  : t("Neutral Force", "כוח ניטרלי")}
              </strong>
              <span>{t("DEFENDER", "מגן")}</span>
            </div>
            <div className="combatTroops">
              {battle.defender ? (
                displayUnits(
                  g.areas[battle.area].units.filter(
                    (u) => u.house === battle.defender,
                  ),
                )
              ) : (
                <span>
                  {g.areas[battle.area].neutralForce ||
                    g.areas[battle.area].garrison}{" "}
                  {t("Garrison strength", "עוצמת חיל מצב")}
                </span>
              )}
            </div>
            <p>
              {t("Defense order", "פקודת הגנה")}: {defenseModifier} ·{" "}
              {t("Garrison", "חיל מצב")}:{" "}
              {g.areas[battle.area].garrison +
                g.areas[battle.area].neutralForce}
            </p>
            <strong className="combatTotal">{totals.defender}</strong>
            <small>
              {t("strength", "עוצמה")} · {totals.defenderSwords} ⚔ ·{" "}
              {totals.defenderFortifications} 🛡
            </small>
          </article>
        </div>
        <div className="combatSupport">
          <strong>{t("Support & tie-breaker", "תמיכה ושובר שוויון")}</strong>
          <span>
            {supportRows.length
              ? supportRows
                  .map(
                    (row) =>
                      `${row.owner ? houseName(row.owner) : "?"} · ${row.side === "attacker" ? t("attacker", "תוקף") : row.side === "defender" ? t("defender", "מגן") : t("none", "ללא תמיכה")} · ${row.units.length} ${t("units", "יחידות")}`,
                  )
                  .join(" | ")
              : t("No support committed", "אין תמיכה מחויבת")}
          </span>
          <small>
            {t("Fiefdoms priority", "דירוג אדמות הכתר")}:{" "}
            {houseName(g.tracks.fiefdoms[0])}
          </small>
        </div>
        {!humanTurn && (
          <p className="combatWaiting">
            {t("Resolving bot decisions…", "הבוטים מקבלים החלטות…")}
          </p>
        )}
        {humanTurn && battle.step === "support" && (
          <div className="combatPrompt">
            <h3>{t("Declare support", "הצהירו על תמיכה")}</h3>
            <p>
              {t(
                "Choose a side for your adjacent Support orders. Ships at sea may support land or sea; land units cannot support sea combat, and ports never support.",
                "בחרו צד לפקודות התמיכה הסמוכות. ספינות בים יכולות לתמוך ביבשה או בים; יחידות יבשה אינן תומכות בקרב ימי, ונמלים אינם תומכים.",
              )}
            </p>
            <div className="combatActions">
              <button
                disabled={pendingHouse === battle.defender}
                onClick={() => chooseSide("attacker")}
              >
                {t("Support attacker", "תמיכה בתוקף")}
              </button>
              <button
                disabled={pendingHouse === battle.attacker}
                onClick={() => chooseSide("defender")}
              >
                {t("Support defender", "תמיכה במגן")}
              </button>
              <button onClick={() => chooseSide("none")}>
                {t("Refuse", "סירוב")}
              </button>
            </div>
          </div>
        )}
        {humanTurn && battle.step === "cards" && pendingHouse && (
          <div className="combatPrompt">
            <h3>{t("Choose a House card", "בחרו קלף בית")}</h3>
            <div className="combatCardHand">
              {hand.map((card) => (
                <button
                  className="combatCard"
                  key={card.id}
                  onClick={() => act(chooseHouseCard(g, pendingHouse, card.id))}
                >
                  <HousePortrait card={card} house={card.house} />
                  <strong>{card.name}</strong>
                  <span>
                    {card.combatStrength} {t("strength", "עוצמה")} ·{" "}
                    {card.swords} ⚔ · {card.fortifications} 🛡
                  </span>
                  <p>
                    {abilityText(card) ||
                      t("No special ability", "ללא יכולת מיוחדת")}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
        {humanTurn && battle.step === "abilities" && abilityHouse && (
          <div className="combatPrompt">
            <h3>{t("House card ability", "יכולת קלף בית")}</h3>
            <p>
              {(() => {
                const card = cardFor(battle.cards[abilityHouse] ?? "");
                return card ? abilityText(card) : "";
              })()}
            </p>
            <div className="combatActions">
              {ability === "doran-martell" ? (
                (["ironThrone", "fiefdoms", "kingsCourt"] as Track[]).map(
                  (track) => (
                    <button
                      key={track}
                      onClick={() =>
                        act(answerCombatChoice(g, abilityHouse, track))
                      }
                    >
                      {t(
                        "Move opponent to bottom of",
                        "העבירו את היריב לתחתית מסלול",
                      )}{" "}
                      {track}
                    </button>
                  ),
                )
              ) : ability === "queen-of-thorns" ? (
                <>
                  {immediateTargets.map((id) => (
                    <button
                      key={id}
                      onClick={() =>
                        act(answerCombatChoice(g, abilityHouse, id))
                      }
                    >
                      {t("Remove order at", "הסירו פקודה באזור")} {label(id)}
                    </button>
                  ))}
                </>
              ) : ability === "mace-tyrell" ? (
                <>
                  {immediateTargets.map((id) => (
                    <button
                      key={id}
                      onClick={() =>
                        act(
                          answerCombatChoice(
                            g,
                            abilityHouse,
                            `${id}/${opponent}`,
                          ),
                        )
                      }
                    >
                      {t("Destroy Footman at", "השמידו רגלי באזור")} {label(id)}
                    </button>
                  ))}
                </>
              ) : ability === "aeron-damphair" ? (
                <>
                  <button
                    disabled={
                      g.houses[abilityHouse].power < 2 ||
                      g.houses[abilityHouse].hand.length < 2
                    }
                    onClick={() =>
                      act(answerCombatChoice(g, abilityHouse, "replace"))
                    }
                  >
                    {t(
                      "Spend 2 Power and replace Aeron",
                      "הוציאו 2 כוח והחליפו את אירון",
                    )}
                  </button>
                  <button
                    onClick={() =>
                      act(answerCombatChoice(g, abilityHouse, "decline"))
                    }
                  >
                    {t("Keep Aeron", "השאירו את אירון")}
                  </button>
                </>
              ) : null}
            </div>
          </div>
        )}
        {humanTurn && battle.step === "blade" && pendingHouse && (
          <div className="combatPrompt">
            <h3>{t("Valyrian Steel Blade", "להב הפלדה הווליריאנית")}</h3>
            <p>
              {t(
                "Exhaust your Blade to gain +1 combat strength for this battle?",
                "השתמשו בלהב כדי לקבל ‎+1 לעוצמת הקרב?",
              )}
            </p>
            <div className="combatActions">
              <button
                className="gold"
                onClick={() => act(useValyrianBlade(g, pendingHouse, true))}
              >
                {t("Use Blade (+1)", "השתמשו בלהב (+1)")}
              </button>
              <button
                onClick={() => act(useValyrianBlade(g, pendingHouse, false))}
              >
                {t("Do not use", "אל תשתמשו")}
              </button>
            </div>
          </div>
        )}
        {humanTurn &&
          (battle.step === "casualties" ||
            battle.step === "retreatCasualties") &&
          pendingHouse && (
            <div className="combatPrompt">
              <h3>
                {battle.step === "retreatCasualties"
                  ? t("Supply losses before retreat", "אבדות אספקה לפני נסיגה")
                  : t("Choose combat casualties", "בחרו אבדות קרב")}
              </h3>
              <p>
                {battle.step === "retreatCasualties"
                  ? t(
                      `Your retreat would exceed Supply. Destroy ${casualtyLimit} surviving unit(s) before retreating.`,
                      `הנסיגה תחרוג ממגבלת האספקה. השמידו ${casualtyLimit} יחידות ששרדו לפני הנסיגה.`,
                    )
                  : t(
                      `Select ${casualtyLimit} unit(s) to destroy. Siege Engines on the losing side are destroyed automatically.`,
                      `בחרו ${casualtyLimit} יחידות להשמדה. מכונות מצור בצד המפסיד מושמדות אוטומטית.`,
                    )}
              </p>
              <div className="casualtyList">
                {casualtyUnits.map((u, i) => (
                  <label key={`${u.type}-${i}`}>
                    <input
                      type="checkbox"
                      checked={casualtyPicks.includes(i)}
                      disabled={
                        !casualtyPicks.includes(i) &&
                        casualtyPicks.length >= casualtyLimit
                      }
                      onChange={(e) =>
                        setCasualtyPicks((p) =>
                          e.target.checked
                            ? [...p, i]
                            : p.filter((x) => x !== i),
                        )
                      }
                    />
                    {unitName(u.type, t)}
                  </label>
                ))}
              </div>
              <button
                className="gold"
                disabled={casualtyPicks.length !== casualtyLimit}
                onClick={() =>
                  act(
                    battle.step === "retreatCasualties"
                      ? chooseRetreatCasualtiesForCombat(
                          g,
                          pendingHouse,
                          casualtyPicks.map(
                            (i) => `${casualtyUnits[i].type}:${pendingHouse}`,
                          ),
                        )
                      : chooseCasualtiesForCombat(
                          g,
                          pendingHouse,
                          casualtyPicks.map(
                            (i) => `${casualtyUnits[i].type}:${pendingHouse}`,
                          ),
                        ),
                  )
                }
              >
                {t("Confirm casualties", "אשרו אבדות")}
              </button>
            </div>
          )}
        {humanTurn && battle.step === "retreat" && pendingHouse && (
          <div className="combatPrompt">
            <h3>
              {battle.retreatingHouse !== pendingHouse
                ? t("Choose the opponent's retreat", "בחרו את נסיגת היריב")
                : t("Retreat your surviving units", "נסגו עם היחידות ששרדו")}
            </h3>
            <p>
              {retreatingHouse === battle.attacker
                ? t(
                    "Robb lets you choose the attacker's retreat: the origin, or an eligible neutral/attacker-held area adjacent to the battle or connected by the attacker's ships. Keep Supply legal.",
                    "רוב מאפשר לבחור את נסיגת התוקף: לאזור המוצא, או לאזור ניטרלי/של התוקף הסמוך לקרב או מחובר בספינות התוקף. יש לעמוד במגבלת האספקה.",
                  )
                : t(
                    "Choose one eligible area. Land units may retreat by ship transport; defenders may not return to the attacker's origin. Retreating units become routed until end-of-round cleanup.",
                    "בחרו אזור אפשרי אחד. יחידות יבשה יכולות לסגת בהובלה ימית; מגינים אינם יכולים לחזור למקום שממנו הגיע התוקף. יחידות נסוגות הופכות למנותבות עד לניקוי סוף הסיבוב.",
                  )}
            </p>
            {retreatPick &&
              retreatingHouse &&
              retreatLossesNeeded(g, battle, retreatingHouse, retreatPick) >
                0 && (
                <p>
                  {t(
                    `Supply requires destroying ${retreatLossesNeeded(g, battle, retreatingHouse, retreatPick)} unit(s) before retreating.`,
                    `האספקה מחייבת להשמיד ${retreatLossesNeeded(g, battle, retreatingHouse, retreatPick)} יחידות לפני הנסיגה.`,
                  )}
                </p>
              )}
            <select
              value={retreatPick}
              onChange={(e) => setRetreatPick(e.target.value)}
            >
              <option value="">
                {t("Select retreat area", "בחרו אזור נסיגה")}
              </option>
              {retreatTargets.map((id) => (
                <option key={id} value={id}>
                  {label(id)}
                </option>
              ))}
            </select>
            <button
              className="gold"
              disabled={!retreatPick}
              onClick={() => act(chooseRetreat(g, pendingHouse, retreatPick))}
            >
              {t("Confirm retreat", "אשרו נסיגה")}
            </button>
          </div>
        )}
        {humanTurn && battle.step === "aftermath" && pendingHouse && (
          <div className="combatPrompt">
            <h3>
              {postEffect === "cersei"
                ? t(
                    "Cersei: remove a losing Order",
                    "סרסיי: הסירו פקודה של המפסיד",
                  )
                : postEffect === "renly"
                  ? t(
                      "Renly: upgrade a participating Footman",
                      "רנלי: שדרגו רגלי משתתף",
                    )
                  : t(
                      "Patchface: discard from the opponent's hand",
                      "פאטפייס: השליכו קלף מיד היריב",
                    )}
            </h3>
            <p>
              {postEffect === "cersei"
                ? t(
                    "Choose one of the loser's remaining Order tokens anywhere on the board.",
                    "בחרו אחת מפקודות המפסיד שנותרו על הלוח.",
                  )
                : postEffect === "renly"
                  ? t(
                      "You may upgrade one of your participating or supporting Footmen.",
                      "אפשר לשדרג אחד מאנשי הרגלים המשתתפים או התומכים.",
                    )
                  : t(
                      "Choose one card from the opponent's refreshed active hand.",
                      "בחרו קלף אחד מיד הפעילה של היריב.",
                    )}
            </p>
            <div className="combatActions">
              {postEffect === "cersei" || postEffect === "renly"
                ? postTargets.map((id) => (
                    <button
                      key={id}
                      onClick={() =>
                        act(answerCombatChoice(g, pendingHouse, id))
                      }
                    >
                      {postEffect === "renly"
                        ? t("Upgrade a Footman at", "שדרגו רגלי באזור")
                        : `${label(id)} · ${g.orders[id]}`}{" "}
                      {postEffect === "renly" ? label(id) : ""}
                    </button>
                  ))
                : postCards.map((card) => (
                    <button
                      className="combatAfterCard"
                      key={card.id}
                      onClick={() =>
                        act(answerCombatChoice(g, pendingHouse, card.id))
                      }
                    >
                      <HousePortrait card={card} house={card.house} />
                      {card.name}
                    </button>
                  ))}
              <button
                onClick={() =>
                  act(answerCombatChoice(g, pendingHouse, "decline"))
                }
              >
                {t("Skip", "דלגו")}
              </button>
            </div>
          </div>
        )}
        <footer className="combatFooter">
          <span>
            {t("Attacking from", "תקיפה מתוך")} {label(battle.from)}
          </span>
          <span>
            {t(
              "Combat is resolved in Iron Throne order",
              "הקרבות נפתרים לפי מסלול כס הברזל",
            )}
          </span>
        </footer>
      </section>
    </div>
  );
}
