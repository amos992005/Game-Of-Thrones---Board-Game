import { Flag, ArrowRight, Check, Compass } from "lucide-react";
import {
  legalOrders,
  missingOrders,
  orderSet,
  occupied,
  type MapDecision,
  type OrderId,
} from "../engine/planning";
import { areaName } from "../i18n";
import type { GameState } from "../types/game";
import { territory, useText } from "./shared";
import { OrderPiece } from "./BoardPieces";
export function Guide({
  g,
  decision,
  choose,
}: {
  g: GameState;
  decision: MapDecision;
  choose: (id: string) => void;
}) {
  const { l, t } = useText(),
    left = decision.areas,
    names = left.map((id) => areaName(l, territory(id))).join(", ");
  const text = {
    plan: t("Place your secret orders", "הציבו את הפקודות הסודיות שלכם"),
    march: t("Choose a march destination", "בחרו יעד לצעדה"),
    raid: t("Choose a raid target", "בחרו יעד לפשיטה"),
    muster: t("Choose where to muster", "בחרו היכן לגייס"),
  };
  return (
    <section className="guide" aria-live="polite">
      <div className="guideSeal">
        <Flag />
      </div>
      <div>
        <label>
          {t("COMMAND BRIEFING", "תדריך המפקד")} <i />{" "}
          {t(`ROUND ${g.round} OF 10`, `סיבוב ${g.round} מתוך 10`)}
        </label>
        <h2>
          {left.length
            ? text[decision.kind]
            : t("Your orders are prepared", "הפקודות שלכם מוכנות")}
        </h2>
        <p>
          {left.length
            ? decision.kind === "plan"
              ? t(
                  `${left.length} areas need orders: ${names}. Select a glowing area on the map.`,
                  `${left.length} אזורים ממתינים לפקודה: ${names}. בחרו אזור זוהר במפה.`,
                )
              : t(
                  "Select one of the glowing legal targets.",
                  "בחרו באחד היעדים החוקיים המסומנים במפה.",
                )
            : t(
                "Select an occupied area to review or change its order.",
                "בחרו אזור מאויש כדי לבדוק או לשנות את הפקודה שלו.",
              )}
        </p>
      </div>
      {left.length > 0 && (
        <button className="guideAction" onClick={() => choose(left[0])}>
          {t("Choose area", "בחירת אזור")}
          <ArrowRight size={15} />
        </button>
      )}
    </section>
  );
}
export function OrderPicker({
  g,
  area,
  apply,
}: {
  g: GameState;
  area: string;
  apply: (id: OrderId) => void;
}) {
  const { l, t, w } = useText(),
    legal = legalOrders(g, area);
  return (
    <>
      <div className="pickerTitle">
        <Compass />
        <strong>{areaName(l, territory(area))}</strong>
      </div>
      <p>
        {t(
          "Choose one token. Other houses see only its back until orders are revealed.",
          "בחרו אסימון אחד. הבתים האחרים יראו רק את גבו עד לחשיפת הפקודות.",
        )}
      </p>
      <div className="orderGrid">
        {(Object.keys(orderSet) as OrderId[]).map((id) => (
          <button
            disabled={!legal.includes(id)}
            key={id}
            onClick={() => apply(id)}
          >
            <OrderPiece id={id} />
            <span>
              {w(orderSet[id].kind)}{" "}
              <bdi dir="ltr">
                {[orderSet[id].modifier, orderSet[id].star ? "★" : ""]
                  .filter(Boolean)
                  .join(" ")}
              </bdi>
            </span>
            {g.orders[area] === id && <Check size={14} />}
          </button>
        ))}
      </div>
      <p>
        {t(
          "Dim tokens are unavailable: token supplies and King’s Court star limits apply.",
          "אסימונים מעומעמים אינם זמינים: מלאי הפקודות ומכסת הכוכבים בחצר המלך מוגבלים.",
        )}
      </p>
    </>
  );
}
