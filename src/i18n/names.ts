export const heAreas: Record<string, string> = {
  blackwater: "בלאקווטר",
  "kings-landing": "מעלה מלך",
  "the-reach": "הריץ'",
  kingswood: "יער המלך",
  "blackwater-bay": "מפרץ הבלאקווטר",
  "crackclaw-point": "קראקקלו פוינט",
  harrenhal: "הארנהול",
  "stoney-sept": "סטוני ספט",
  riverrun: "נהרן",
  lannisport: "לאניספורט",
  pyke: "פייק",
  "ironmans-bay": "מפרץ אנשי הברזל",
  "the-golden-sound": "מצר הזהב",
  "port-of-pyke": "נמל פייק",
  "port-of-lannisport": "נמל לאניספורט",
  seagard: "סיגארד",
  "sunset-sea": "ים השקיעה",
  "flints-finger": "אצבע פלינט",
  "greywater-watch": "גרייווטר ווץ'",
  "searoad-marches": "ספר הדרך לים",
  "bay-of-ice": "מפרץ הקרח",
  "castle-black": "טירת השחור",
  karhold: "קארהולד",
  winterfell: "ווינטרפל",
  "port-of-winterfell": "נמל ווינטרפל",
  "the-stony-shore": "חוף הסלעים",
  "white-harbor": "נמל לבן",
  "widows-watch": "מצפה האלמנה",
  "the-shivering-sea": "הים הרועד",
  "moat-cailin": "חפיר קיילין",
  "port-of-white-harbor": "נמל לבן (נמל)",
  "the-narrow-sea": "הים הצר",
  "the-fingers": "האצבעות",
  "the-twins": "התאומים",
  "the-mountains-of-the-moon": "הרי הירח",
  "the-eyrie": "קן הנשרים",
  "shipbreaker-bay": "מפרץ שוברי הספינות",
  dragonstone: "דרגונסטון",
  "port-of-dragonstone": "נמל דרגונסטון",
  "port-of-sunspear": "נמל סאנספיר",
  sunspear: "סאנספיר",
  "sea-of-dorne": "ים דורן",
  "east-summer-sea": "ים הקיץ המזרחי",
  "salt-shore": "חוף המלח",
  "storms-end": "קץ סופה",
  "port-of-storms-end": "נמל קץ סופה",
  "the-boneway": "דרך העצמות",
  "princes-pass": "מעבר הנסיך",
  yronwood: "איירונווד",
  "three-towers": "שלושה מגדלים",
  starfall: "סטארפול",
  "the-arbor": "הארבור",
  "west-summer-sea": "ים הקיץ המערבי",
  "redwyne-straights": "מצרי רדוויין",
  "port-of-oldtown": "נמל אולדטאון",
  oldtown: "אולדטאון",
  highgarden: "רמות גנים",
  "dornish-marches": "ספר דורן",
};
// Geographic label only; part of the Narrow Sea on the base board.
export const theBite = { en: "The Bite", he: "הנגיסה" };
export const heCards: Record<string, { name: string; ability: string }> = {
  "stannis-baratheon": {
    name: "סטאניס באראתיאון",
    ability:
      "אם יריבכם מדורג לפניכם במדד כס הברזל, הקלף מקבל תוספת 1 לעוצמת הקרב.",
  },
  "renly-baratheon": {
    name: "רנלי באראתיאון",
    ability:
      "אם ניצחתם בקרב, מותר לשדרג לאביר רגלי אחד שלכם שהשתתף בקרב, לרבות רגלי תומך מבית באראתיאון.",
  },
  "ser-davos-seaworth": {
    name: "סר דאבוס סיוורת׳",
    ability:
      "אם קלף סטאניס באראתיאון בערמת הקלפים המושלכים שלכם, קלף זה מקבל תוספת 1 לעוצמת הקרב וסמל חרב.",
  },
  "brienne-of-tarth": {
    name: "בריאן מטארת׳",
    ability: "",
  },
  "salladhor-saan": {
    name: "סלאדהור סאן",
    ability:
      "אם קיבלתם תמיכה בקרב, עוצמת כל הספינות שאינן של באראתיאון יורדת לאפס.",
  },
  melisandre: {
    name: "מליסנדרה",
    ability: "",
  },
  patchface: {
    name: "טלאיפנים",
    ability: "לאחר הקרב מותר לעיין ביד היריב ולהשליך ממנה קלף אחד לבחירתכם.",
  },
  "tywin-lannister": {
    name: "טיווין לאניסטר",
    ability: "אם ניצחתם בקרב, קבלו שני אסימוני כוח.",
  },
  "ser-gregor-clegane": {
    name: "סר גרגור קלגיין",
    ability: "",
  },
  "ser-jaime-lannister": {
    name: "סר ג׳יימי לאניסטר",
    ability: "",
  },
  "the-hound": {
    name: "כלב הציד",
    ability: "",
  },
  "ser-kevan-lannister": {
    name: "סר קוואן לאניסטר",
    ability:
      "אם אתם תוקפים, כל רגלי שלכם המשתתף בקרב, כולל רגליים תומכים של לאניסטר, מוסיף 2 לעוצמה במקום 1.",
  },
  "tyrion-lannister": {
    name: "טיריון לאניסטר",
    ability:
      "מותר לבטל מיד את קלף הבית שבחר היריב ולהחזירו לידו. עליו לחשוף קלף בית אחר. אם אין לו קלפים אחרים ביד, הוא אינו משתמש בקלף בית בקרב זה.",
  },
  "cersei-lannister": {
    name: "סרסיי לאניסטר",
    ability:
      "אם ניצחתם בקרב, מותר להסיר פקודה אחת של היריב המפסיד מכל מקום בלוח.",
  },
  "eddard-stark": {
    name: "אדארד סטארק",
    ability: "",
  },
  "robb-stark": {
    name: "רוב סטארק",
    ability:
      "אם ניצחתם בקרב, מותר לבחור לאיזה אזור ייסוג היריב. יש לבחור אזור חוקי שבו יאבד מספר מזערי של יחידות.",
  },
  "roose-bolton": {
    name: "רוז בולטון",
    ability:
      "אם הפסדתם בקרב, החזירו ליד את כל ערמת קלפי הבית המושלכים שלכם, כולל קלף זה.",
  },
  "greatjon-umber": {
    name: "ג׳ון הגדול אמבר",
    ability: "",
  },
  "ser-rodrick-cassel": {
    name: "סר רודריק קאסל",
    ability: "",
  },
  "the-blackfish": {
    name: "הדג השחור",
    ability:
      "בקרב זה אינכם סופגים אבדות כתוצאה מיכולות קלפי בית, סמלי קרב או קלפי גאות הקרב.",
  },
  "catelyn-stark": {
    name: "קייטלין סטארק",
    ability: "אם יש לכם פקודת הגנה באזור שעליו נלחמים, ערכה מוכפל.",
  },
  "the-red-viper": {
    name: "הצפע האדום",
    ability: "",
  },
  "areo-hotah": {
    name: "אריאו הוטאה",
    ability: "",
  },
  darkstar: {
    name: "כוכב אפל",
    ability: "",
  },
  "obara-sand": {
    name: "אוברה חול",
    ability: "",
  },
  "arianne-martell": {
    name: "אריאן מארטל",
    ability:
      "אם אתם מגינים והפסדתם בקרב, היריב אינו רשאי להיכנס לאזור עליו נלחמתם. יחידותיו חוזרות לאזור שממנו צעדו. יחידותיכם עדיין חייבות לסגת.",
  },
  "nymeria-sand": {
    name: "נימריה חול",
    ability: "בהגנה הקלף מקבל סמל ביצור. בהתקפה הקלף מקבל סמל חרב.",
  },
  "doran-martell": {
    name: "דוראן מארטל",
    ability: "העבירו מיד את היריב למקום האחרון במדד השפעה אחד לבחירתכם.",
  },
  "euron-crows-eye": {
    name: "יורון עין העורב",
    ability: "",
  },
  "victarion-greyjoy": {
    name: "ויקטאריון גרייג׳וי",
    ability:
      "אם אתם תוקפים, כל ספינה שלכם המשתתפת בקרב, כולל ספינות תמיכה של גרייג׳וי, מוסיפה 2 לעוצמה במקום 1.",
  },
  "balon-greyjoy": {
    name: "באלון גרייג׳וי",
    ability: "עוצמת הקרב המודפסת על קלף הבית של היריב יורדת לאפס.",
  },
  "theon-greyjoy": {
    name: "תיאון גרייג׳וי",
    ability:
      "אם אתם מגינים על אזור ובו מצודה או טירה, קלף זה מקבל תוספת 1 לעוצמת הקרב וסמל חרב.",
  },
  "dagmar-cleftjaw": {
    name: "דגמאר שסוע־לסת",
    ability: "",
  },
  "asha-greyjoy": {
    name: "אשה גרייג׳וי",
    ability:
      "אם לא קיבלתם תמיכה בקרב, קלף זה מקבל שני סמלי חרב וסמל ביצור אחד.",
  },
  "aeron-damphair": {
    name: "אאירון רטוב־השיער",
    ability:
      "מותר להשליך מיד שני אסימוני כוח זמינים כדי להשליך את אאירון ולבחור קלף בית אחר מהיד, אם אפשר.",
  },
  "mace-tyrell": {
    name: "מייס טיירל",
    ability: "השמידו מיד יחידת רגלים אחת של היריב מהכוח התוקף או המגן.",
  },
  "ser-loras-tyrell": {
    name: "סר לוראס טיירל",
    ability:
      "אם תקפתם וניצחתם, העבירו את פקודת הצעדה לאזור שנכבש במקום להשליכה. מותר לפתור אותה שוב בהמשך הסיבוב.",
  },
  "randyll-tarly": {
    name: "רנדיל טארלי",
    ability: "",
  },
  "ser-garlan-tyrell": {
    name: "סר גארלן טיירל",
    ability: "",
  },
  "margaery-tyrell": {
    name: "מרג׳רי טיירל",
    ability: "",
  },
  "alester-florent": {
    name: "אלסטר פלורנט",
    ability: "",
  },
  "queen-of-thorns": {
    name: "מלכת הקוצים",
    ability:
      "הסירו מיד פקודה אחת של היריב מאזור הסמוך לאזור הקרב. אין להסיר את פקודת הצעדה שפתחה בקרב.",
  },
};
