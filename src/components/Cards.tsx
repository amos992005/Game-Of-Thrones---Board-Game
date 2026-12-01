import { useState, type CSSProperties } from "react";
import { Sword, Castle, Skull, ChevronRight, ChevronLeft } from "lucide-react";
import { westerosDecks, wildlings, bi } from "../data/westerosData";
import type { HouseCard, HouseId } from "../types/game";
import { cardName, ability } from "../i18n";
import { useText } from "./shared";
import { bannerColors } from "./BoardPieces";
import { EventArt, HousePortrait } from "./CardArt";
import { publicAsset } from "../utils/publicAsset";

const deckArt = {
  I: "stone-throne",
  II: "raven",
  III: "diamond-hilt",
  wildling: "mammoth",
} as const;
export type DeckId = keyof typeof deckArt;

/** A House card: banner scene, combat seal, heraldry and printed ability. */
export function HouseFace({ c, house }: { c: HouseCard; house: HouseId }) {
  const { l, w, t } = useText();
  return (
    <article
      className="physicalCard houseCard"
      style={{ "--banner": bannerColors[house] } as CSSProperties}
    >
      <div className="cardScene">
        <HousePortrait card={c} house={house} />
        <strong
          className="combatSeal"
          title={t("Combat strength", "עוצמת קרב")}
        >
          {c.combatStrength}
        </strong>
        <span className="cardSuit">{w(house)}</span>
      </div>
      <div className="cardPaper">
        <h3>{cardName(l, c)}</h3>
        <div className="cardFlourish">◆</div>
        <p>{ability(l, c)}</p>
        <div className="combatIcons">
          {(
            [
              [Sword, c.swords, t("Swords", "חרבות")],
              [Castle, c.fortifications, t("Fortifications", "ביצורים")],
              [Skull, 0, t("Skulls", "גולגולות")],
            ] as const
          ).map(([Icon, n, label]) =>
            n > 0 ? (
              <span key={label} aria-label={`${label}: ${n}`}>
                {Array.from({ length: n }, (_, i) => (
                  <Icon key={i} />
                ))}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </article>
  );
}

type EventCard =
  (typeof wildlings)[number] | (typeof westerosDecks)["I"][number];
export type EventChoice = { id: string; label: ReturnType<typeof bi> };

function EventFace({ c, deck }: { c: EventCard; deck: DeckId }) {
  const { l, t } = useText();
  return (
    <article className={"physicalCard eventCard pack" + deck}>
      <div className="cardScene">
        <EventArt id={c.id} deck={deck} />
        {deck !== "wildling" && (
          <img
            className="eventSigil"
            src={publicAsset(`heraldry/${deckArt[deck]}.svg`)}
            alt=""
          />
        )}
        {"count" in c && c.count > 1 && (
          <span className="copyTag">×{c.count}</span>
        )}
        {"wildlingIcons" in c && c.wildlingIcons === 1 && (
          <span
            className="mammothSeal"
            title={t(
              "One Wildling icon advances the threat by 2",
              "סמל פראים אחד מקדם את האיום ב־2",
            )}
          >
            <img src={publicAsset("heraldry/mammoth.svg")} alt="+2" />
          </span>
        )}
      </div>
      <div className="cardPaper">
        <label>
          {deck === "wildling"
            ? t("WILDLING CARD", "קלף פראים")
            : `${t("WESTEROS", "וסטרוז")} · ${deck}`}
        </label>
        <h3>{c.title[l]}</h3>
        <div className="cardFlourish">◆</div>
        <p>
          {"description" in c
            ? c.description[l]
            : t(
                "Night’s Watch reward or wildling victory penalties — see the breakdown below.",
                "פרס משמר הלילה או עונשי ניצחון הפראים — ראו את הפירוט למטה.",
              )}
        </p>
      </div>
    </article>
  );
}

/** Centre-stage reveal. In a live game the choices come from the engine, never the gallery. */
export function EventReveal({
  card,
  deck,
  choices = [],
  onChoose,
  close,
  reference = false,
}: {
  card: EventCard;
  deck: DeckId;
  choices?: EventChoice[];
  onChoose?: (id: string) => void;
  close: () => void;
  reference?: boolean;
}) {
  const { t, l } = useText();
  const wild = deck === "wildling";
  return (
    <div className="reveal">
      <EventFace c={card} deck={deck} />
      <h3>
        {reference
          ? t("What this card does", "מה הקלף הזה עושה")
          : t("Card revealed", "נחשף קלף")}
      </h3>
      {wild ? (
        <>
          <div className="effect">
            <b>
              {t("The wildling attack resolves now", "מתקפת הפראים מתרחשת כעת")}
            </b>
            <p>
              {t(
                "Every player secretly bids power. If the Night’s Watch wins, only the highest bidder is rewarded. Otherwise the lowest bidder suffers first, then the rest in turn order.",
                "כל שחקן מהמר בכוח באופן סודי. אם משמר הלילה מנצח, רק בעל ההצעה הגבוהה מתוגמל. אחרת בעל ההצעה הנמוכה נפגע ראשון, ואחריו האחרים לפי סדר התור.",
              )}
            </p>
          </div>
          {(
            [
              ["lowest", t("Lowest bidder", "ההצעה הנמוכה")],
              ["others", t("Everyone else", "כל השאר")],
              ["highest", t("Highest bidder", "ההצעה הגבוהה")],
            ] as const
          ).map(([k, label]) => (
            <div className="effect" key={k}>
              <b>{label}</b>
              <p>{(card as (typeof wildlings)[number])[k].text[l]}</p>
            </div>
          ))}
          <div className="effect iconRule">
            <img src={publicAsset("heraldry/mammoth.svg")} alt="" />
            <p>
              {t(
                "One Wildling icon advances the threat marker by 2. At 12 the wildlings attack.",
                "סמל פראים אחד מקדם את סמן האיום ב־2. ב־12 הפראים תוקפים.",
              )}
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="effect">
            <b>{t("Effect", "ההשפעה")}</b>
            <p>{"description" in card ? card.description[l] : ""}</p>
          </div>
          {"wildlingIcons" in card && card.wildlingIcons === 1 && (
            <div className="effect iconRule">
              <img src={publicAsset("heraldry/mammoth.svg")} alt="" />
              <p>
                {t(
                  "This card also advances the wildling threat by 2.",
                  "קלף זה גם מקדם את איום הפראים ב־2.",
                )}
              </p>
            </div>
          )}
        </>
      )}
      {reference && (
        <small>
          {t(
            "Reference only · No cards were drawn and no effects were applied.",
            "לעיון בלבד · לא נשלפו קלפים ולא הופעלו השפעות.",
          )}
        </small>
      )}
      <div className="actions">
        {choices.length ? (
          choices.map((c) => (
            <button
              className="gold"
              key={c.id}
              onClick={() => onChoose?.(c.id)}
            >
              {c.label[l]}
            </button>
          ))
        ) : (
          <button className="gold" onClick={close}>
            {reference
              ? t("Back to the deck", "חזרה לחפיסה")
              : t("Understood", "הבנתי")}
          </button>
        )}
      </div>
    </div>
  );
}

export function EventGallery({ toggle }: { toggle: () => void }) {
  const { l, t } = useText();
  const [deck, pickDeck] = useState<DeckId>("I");
  const [card, setCard] = useState<EventCard | null>(null);
  const cards = deck === "wildling" ? wildlings : westerosDecks[deck];
  const printed = cards.reduce((n, c) => n + ("count" in c ? c.count : 1), 0);
  if (card)
    return (
      <div>
        <button className="outline backLink" onClick={() => setCard(null)}>
          <ChevronLeft size={14} />
          {t("All cards", "כל הקלפים")}
        </button>
        <EventReveal
          card={card}
          deck={deck}
          reference
          close={() => setCard(null)}
        />
      </div>
    );
  return (
    <>
      <div className="deckTabs" role="tablist">
        {(["I", "II", "III", "wildling"] as const).map((k) => (
          <button
            aria-selected={k === deck}
            className={k === deck ? "active" : ""}
            key={k}
            onClick={() => pickDeck(k)}
            role="tab"
          >
            {k === "wildling"
              ? t("Wildlings", "פראים")
              : t("Deck ", "חפיסה ") + k}
          </button>
        ))}
      </div>
      <p className="muted deckNote">
        {deck === "wildling"
          ? t(
              "Nine wildling cards. Each carries three outcomes: lowest bidder, everyone else, highest bidder.",
              "תשעה קלפי פראים. בכל קלף שלוש תוצאות: ההצעה הנמוכה, כל השאר וההצעה הגבוהה.",
            )
          : t(
              "Westeros event deck. A mammoth badge means the card also raises the wildling threat by 2.",
              "חפיסת אירועי וסטרוז. תג ממותה פירושו שהקלף גם מעלה את איום הפראים ב־2.",
            )}
      </p>
      <div className="cardGallery">
        {cards.map((c) => (
          <button key={c.id} aria-label={c.title[l]} onClick={() => setCard(c)}>
            <EventFace c={c} deck={deck} />
            <span className="examine">
              {t("Examine card", "עיון בקלף")}
              <ChevronRight size={14} />
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
