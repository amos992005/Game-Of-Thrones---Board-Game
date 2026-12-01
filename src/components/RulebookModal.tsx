import { useState } from "react";
import { BookOpen } from "lucide-react";
import { useText } from "./shared";

type Topic = "phases" | "orders" | "tracks" | "combat" | "diplomacy";
const guide: Record<Topic, { en: string; he: string; bodyEn: string[]; bodyHe: string[] }> = {
  phases: { en: "Phases", he: "שלבים", bodyEn: ["Westeros: resolve revealed event and Wildling effects.", "Planning: secretly assign one legal order to each occupied area, then reveal together.", "Raven: the holder may exchange an order, inspect the Wildling deck, or pass.", "Resolve Raids, then Marches and combat, then Consolidate Power. Refresh cards and begin the next round."], bodyHe: ["וסטרוז: פתרו את אירוע הקלף ואת השפעות הפראים.", "תכנון: הציבו בסתר פקודה חוקית בכל אזור מאויש, ואז חשפו יחד.", "עורב: המחזיק רשאי להחליף פקודה, להציץ בחפיסת הפראים או לדלג.", "פתרו פשיטות, אחריהן צעידות וקרבות, ואז ביסוס כוח. רעננו קלפים והתחילו סיבוב חדש."] },
  orders: { en: "Orders & Muster", he: "פקודות וגיוס", bodyEn: ["Orders are resolved in Iron Throne order. A Raid removes an adjacent enemy order; March moves eligible units to a legal connected area.", "Support can contribute units to an adjacent battle. Defense strengthens the area. Consolidate Power gathers Power tokens.", "A starred Consolidate Power order in a Castle or Stronghold can muster units. Ships muster only into eligible connected seas or that area's port; sea limits and supply still apply."], bodyHe: ["הפקודות נפתרות לפי סדר כס הברזל. פשיטה מסירה פקודת אויב סמוכה; צעדה מעבירה יחידות לאזור מחובר וחוקי.", "תמיכה יכולה להצטרף לקרב סמוך. הגנה מחזקת את האזור. ביסוס כוח אוסף אסימוני כוח.", "פקודת ביסוס כוח עם כוכב בטירה או במבצר מאפשרת גיוס. ספינות מגויסות לים מחובר מתאים או לנמל האזור; מגבלות ים ואספקה עדיין חלות."] },
  tracks: { en: "Influence Tracks", he: "מסלולי השפעה", bodyEn: ["Iron Throne sets turn order and breaks ties. Fiefdoms controls the Valyrian Steel Blade. King's Court determines starred order capacity and the Messenger Raven.", "Track positions are public. Resolve ties using the printed track order and the Iron Throne priority."], bodyHe: ["כס הברזל קובע את סדר התור ושובר שוויון. אדמות הכתר קובעות את מחזיק להב הפלדה הוולריאנית. חצר המלך קובעת את מכסת הפקודות עם כוכב ואת מחזיק עורב השליח.", "מיקומי המסלולים גלויים. שברו שוויון לפי סדר המסלול וסדר העדיפות של כס הברזל."] },
  combat: { en: "Combat & Ports", he: "קרב ונמלים", bodyEn: ["Combat strength combines units, House cards, order modifiers, support, and abilities. Combatants reveal a House card; resolve abilities, Blade, casualties, and retreats in sequence.", "Ships can support or transport only where sea connections permit. Ports link their parent land and connected sea; port units do not independently support battles."], bodyHe: ["עוצמת הקרב משלבת יחידות, קלפי בית, תוספי פקודות, תמיכה ויכולות. הצדדים חושפים קלף בית; פתרו יכולות, להב, אבדות ונסיגות לפי הסדר.", "ספינות תומכות או מובילות רק כאשר חיבורי הים מאפשרים זאת. נמלים מחברים את היבשה לים הסמוך; יחידות בנמל אינן תומכות בקרב בפני עצמן."] },
  diplomacy: { en: "Diplomacy", he: "דיפלומטיה", bodyEn: ["Ravens can propose non-aggression, combat support, or a joint target. Accepted pacts last through their stated round and are tracked in the treaty ledger.", "Promises are non-binding. At the moment of truth a House may honor or betray; betrayal damages trust, creates grudges, lowers your oath reputation, and is announced in both languages."], bodyHe: ["עורבים יכולים להציע אי-תקיפה, תמיכה בקרב או יעד משותף. הסכמים שהתקבלו תקפים עד סוף הסיבוב הנקוב ומתועדים ביומן.", "הבטחות אינן מחייבות. ברגע האמת אפשר לכבד או לבגוד; בגידה פוגעת באמון, יוצרת טינה, מורידה את מוניטין השבועה ומוכרזת בשתי השפות."] },
};
const topics: Topic[] = ["phases", "orders", "tracks", "combat", "diplomacy"];
export function RulebookModal() {
  const { l, t } = useText();
  const [active, setActive] = useState<Topic>("phases");
  const selected = guide[active];
  return <section className="rulebook" aria-label={t("Quick rules", "כללי המשחק בקצרה")}>
    <div className="rulebookTabs" role="tablist" aria-label={t("Rule topics", "נושאי החוקים")}>
      {topics.map((topic) => <button role="tab" aria-selected={active === topic} className={active === topic ? "active" : ""} key={topic} onClick={() => setActive(topic)}>{t(guide[topic].en, guide[topic].he)}</button>)}
    </div>
    <article role="tabpanel" className="rulebookContent"><h3><BookOpen size={18}/>{t(selected.en, selected.he)}</h3><ul>{(l === "en" ? selected.bodyEn : selected.bodyHe).map((line) => <li key={line}>{line}</li>)}</ul></article>
  </section>;
}
