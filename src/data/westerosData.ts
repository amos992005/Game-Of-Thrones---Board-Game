/** Base game only. One printed mammoth icon advances the threat by TWO. */
export const bi = (en: string, he: string) => ({ en, he });
const event = (
  id: string,
  title: ReturnType<typeof bi>,
  description: ReturnType<typeof bi>,
  count: number,
  wildlingIcons: 0 | 1,
) => ({ id, title, description, count, wildlingIcons });
const winter = event(
  "winter-is-coming",
  bi("Winter is Coming", "החורף מגיע"),
  bi(
    "Immediately shuffle this deck and its discard pile, including this card. Draw and resolve a replacement.",
    "מערבבים מיד את החפיסה ואת ערמת הקלפים המושלכים שלה, כולל קלף זה. שולפים קלף חדש ופותרים אותו.",
  ),
  1,
  0,
);
const summer = event(
  "last-days-of-summer",
  bi("Last Days of Summer", "ימיו האחרונים של הקיץ"),
  bi("No further effect.", "אין השפעה נוספת."),
  1,
  1,
);
const ban = (
  id: string,
  en: string,
  he: string,
  order: ReturnType<typeof bi>,
) =>
  event(
    id,
    bi(en, he),
    bi(
      `No ${order.en} orders may be placed this Planning Phase.`,
      `בשלב התכנון הזה אין להציב פקודות ${order.he}.`,
    ),
    1,
    1,
  );
export const westerosDecks = {
  I: [
    event(
      "supply",
      bi("Supply", "אספקה"),
      bi(
        "Adjust supply to controlled barrels, then reconcile armies in turn order.",
        "מעדכנים אספקה לפי החביות שבשליטה ומתאימים את הצבאות לפי סדר התור.",
      ),
      3,
      0,
    ),
    event(
      "mustering",
      bi("Mustering", "גיוס"),
      bi(
        "In turn order, muster in controlled castles and strongholds.",
        "לפי סדר התור, מגייסים יחידות בטירות ובמצודות שבשליטה.",
      ),
      3,
      0,
    ),
    event(
      "a-throne-of-blades",
      bi("A Throne of Blades", "כס של להבים"),
      bi(
        "The Iron Throne holder chooses Supply, Mustering, or no effect for all players.",
        "מחזיק כס הברזל בוחר עבור כולם: אספקה, גיוס או ללא השפעה.",
      ),
      2,
      1,
    ),
    winter,
    summer,
  ],
  II: [
    event(
      "clash-of-kings",
      bi("Clash of Kings", "עימות המלכים"),
      bi(
        "Bid power on the Iron Throne, Fiefdoms, then King’s Court.",
        "מציעים אסימוני כוח לפי הסדר: כס הברזל, הנחלות וחצר המלך.",
      ),
      3,
      0,
    ),
    event(
      "game-of-thrones",
      bi("Game of Thrones", "משחקי הכס"),
      bi(
        "Collect one power per controlled crown and per friendly occupied port whose connected sea contains no enemy ships.",
        "מקבלים אסימון כוח לכל כתר שבשליטה ולכל נמל ובו ספינה ידידותית שבים המחובר אליו אין ספינות אויב.",
      ),
      3,
      0,
    ),
    event(
      "dark-wings-dark-words",
      bi("Dark Wings, Dark Words", "כנפיים שחורות, בשורות שחורות"),
      bi(
        "The Raven holder chooses Clash of Kings, Game of Thrones, or no effect for all players.",
        "מחזיק העורב בוחר עבור כולם: עימות המלכים, משחקי הכס או ללא השפעה.",
      ),
      2,
      1,
    ),
    winter,
    summer,
  ],
  III: [
    event(
      "wildlings-attack",
      bi("Wildlings Attack", "הפראים תוקפים"),
      bi(
        "Resolve a wildling attack at the current threat strength.",
        "פותרים מתקפת פראים בעוצמת האיום הנוכחית.",
      ),
      3,
      0,
    ),
    event(
      "put-to-the-sword",
      bi("Put to the Sword", "לפי חרב"),
      bi(
        "The Blade holder chooses: no Defense, no March +1, or no restriction this Planning Phase.",
        "מחזיק להב הפלדה הוואליריאנית בוחר: איסור הגנה, איסור צעדה ‎+1 או ללא הגבלה בשלב התכנון הזה.",
      ),
      2,
      0,
    ),
    ban("sea-of-storms", "Sea of Storms", "ים הסערות", bi("Raid", "פשיטה")),
    ban(
      "rains-of-autumn",
      "Rains of Autumn",
      "גשמי הסתיו",
      bi("March +1", "צעדה ‎+1"),
    ),
    ban(
      "feast-for-crows",
      "Feast for Crows",
      "משתה לעורבים",
      bi("Consolidate Power", "ביסוס כוח"),
    ),
    ban("web-of-lies", "Web of Lies", "רשת שקרים", bi("Support", "תמיכה")),
    ban(
      "storm-of-swords",
      "Storm of Swords",
      "סופת חרבות",
      bi("Defense", "הגנה"),
    ),
  ],
};
const none = bi("Nothing happens.", "אין השפעה.");
function wild(
  id: string,
  title: ReturnType<typeof bi>,
  lowest: typeof none,
  others: typeof none,
  highest: typeof none,
) {
  const hook = (role: string, text: typeof none) => ({
    abilityId: `${id}:${role}`,
    text,
  });
  return {
    id,
    title,
    lowest: hook("lowest", lowest),
    others: hook("others", others),
    highest: hook("highest", highest),
  };
}
export const wildlings = [
  wild(
    "silence-at-the-wall",
    bi("Silence at the Wall", "דממה בחומה"),
    none,
    none,
    none,
  ),
  wild(
    "preemptive-raid",
    bi("Preemptive Raid", "פשיטת מנע"),
    bi(
      "Destroy two units anywhere or fall two places on your highest influence track.",
      "משמידים שתי יחידות בכל מקום או נסוגים שני מקומות במדד ההשפעה שבו דירוגכם הגבוה ביותר.",
    ),
    none,
    bi(
      "Another attack of strength 6 follows immediately. You neither bid nor receive its reward or penalty.",
      "מיד מתרחשת מתקפה נוספת בעוצמה 6. אינכם משתתפים בהצעה ואינכם מקבלים פרס או עונש.",
    ),
  ),
  wild(
    "rattleshirts-raiders",
    bi("Rattleshirt’s Raiders", "פושטי חולצת־עצמות"),
    bi("Lose two supply, minimum 0.", "מאבדים שתי דרגות אספקה, עד 0."),
    bi("Lose one supply, minimum 0.", "מאבדים דרגת אספקה אחת, עד 0."),
    bi("Gain one supply, maximum 6.", "עולים דרגת אספקה אחת, עד 6."),
  ),
  wild(
    "massing-on-the-milkwater",
    bi("Massing on the Milkwater", "התקהלות על נהר החלב"),
    bi(
      "If holding more than one House card, discard all tied for highest strength.",
      "אם בידכם יותר מקלף בית אחד, משליכים את כל הקלפים בעלי העוצמה הגבוהה ביותר ביד.",
    ),
    bi(
      "If holding more than one House card, choose and discard one.",
      "אם בידכם יותר מקלף בית אחד, בוחרים אחד ומשליכים אותו.",
    ),
    bi(
      "Return your entire discarded House deck to hand.",
      "מחזירים ליד את כל קלפי הבית שהושלכו.",
    ),
  ),
  wild(
    "a-king-beyond-the-wall",
    bi("A King Beyond the Wall", "מלך מעבר לחומה"),
    bi(
      "Move to last place on all three influence tracks.",
      "עוברים למקום האחרון בכל שלושת מדדי ההשפעה.",
    ),
    bi(
      "In turn order, choose Fiefdoms or King’s Court and move to last place on it.",
      "לפי סדר התור, בוחרים בנחלות או בחצר המלך ועוברים למקום האחרון במדד הנבחר.",
    ),
    bi(
      "Take first place on one influence track and its dominance token.",
      "עוברים למקום הראשון במדד השפעה אחד ולוקחים את אסימון השליטה שלו.",
    ),
  ),
  wild(
    "mammoth-riders",
    bi("Mammoth Riders", "רוכבי הממותות"),
    bi("Destroy three units anywhere.", "משמידים שלוש יחידות בכל מקום."),
    bi("Destroy two units anywhere.", "משמידים שתי יחידות בכל מקום."),
    bi(
      "You may retrieve one discarded House card of your choice.",
      "מותר להחזיר ליד קלף בית מושלך לבחירתכם.",
    ),
  ),
  wild(
    "crow-killers",
    bi("Crow Killers", "קוטלי העורבים"),
    bi(
      "Replace all your knights with available footmen; destroy any knight you cannot replace.",
      "מחליפים את כל האבירים בחיילים רגליים זמינים; כל אביר שאין לו תחליף מושמד.",
    ),
    bi(
      "Replace two knights with available footmen; destroy any of those knights you cannot replace.",
      "מחליפים שני אבירים בחיילים רגליים זמינים; כל אחד משני האבירים שאין לו תחליף מושמד.",
    ),
    bi(
      "You may replace up to two footmen anywhere with available knights.",
      "מותר להחליף עד שני חיילים רגליים בכל מקום באבירים זמינים.",
    ),
  ),
  wild(
    "the-horde-descends",
    bi("The Horde Descends", "ההמון מסתער"),
    bi(
      "Destroy two units at one of your castles or strongholds; if unable, destroy two anywhere.",
      "משמידים שתי יחידות באחת הטירות או המצודות שלכם. אם אין אפשרות, משמידים שתיים בכל מקום.",
    ),
    bi("Destroy one unit anywhere.", "משמידים יחידה אחת בכל מקום."),
    bi(
      "You may muster normally at one controlled castle or stronghold.",
      "מותר לגייס כרגיל בטירה או במצודה אחת שבשליטתכם.",
    ),
  ),
  wild(
    "skinchanger-scout",
    bi("Skinchanger Scout", "סייר מחליף־עורות"),
    bi("Discard all available power.", "משליכים את כל אסימוני הכוח הזמינים."),
    bi(
      "Discard two available power, or all if fewer.",
      "משליכים שני אסימוני כוח זמינים, או את כולם אם נותרו פחות משניים.",
    ),
    bi(
      "Recover all power you bid on this attack.",
      "מקבלים חזרה את כל אסימוני הכוח שהצעתם במתקפה זו.",
    ),
  ),
];
export const armyLimits = [
  [2, 2],
  [3, 2],
  [3, 2, 2],
  [3, 2, 2, 2],
  [3, 3, 2, 2],
  [4, 3, 2, 2],
  [4, 3, 2, 2, 2],
];
