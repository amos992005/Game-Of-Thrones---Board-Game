import type { HouseCard } from "../types/game";
import type { DeckId } from "./Cards";

const palettes: Record<string, [string, string]> = {
  baratheon: ["#e4bf49", "#4b281f"],
  lannister: ["#cf5143", "#4e251d"],
  stark: ["#c5d4dc", "#273844"],
  martell: ["#e68b45", "#642b25"],
  greyjoy: ["#9eb6a7", "#263a3b"],
  tyrell: ["#7aa86d", "#2e4933"],
};
const hash = (s: string) =>
  [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Lightweight bespoke vector vignette; the card id seeds distinct heraldic details. */
export function HousePortrait({
  card,
  house,
}: {
  card: HouseCard;
  house: string;
}) {
  const seed = hash(card.id);
  const [metal, shadow] = palettes[house] ?? palettes.stark;
  const weapon = /eddard|ned/i.test(card.id)
    ? "greatsword"
    : /robb|greywind/i.test(card.id)
      ? "direwolf"
      : /tyrion/i.test(card.id)
        ? "goblet"
        : /victarion/i.test(card.id)
          ? "axe"
          : /loras/i.test(card.id)
            ? "rose-lance"
            : /oberyn/i.test(card.id)
              ? "sun-spear"
              : /stannis|renly|robert/i.test(card.id)
                ? "crown"
                : ["sword", "spear", "axe", "raven", "shield"][seed % 5];
  const hair = ["#211b19", "#774530", "#b08d54", "#d0bd91", "#3b3938"][
    seed % 5
  ];
  const armor = ["#6e7773", "#8c7657", "#3e5860", "#6c4641", "#998d73"][
    seed % 5
  ];
  return (
    <svg
      className="portraitArt"
      viewBox="0 0 180 150"
      role="img"
      aria-label={card.name}
    >
      <defs>
        <linearGradient id={`sky-${card.id}`} x2="0" y2="1">
          <stop stopColor={metal} stopOpacity=".8" />
          <stop offset="1" stopColor={shadow} />
        </linearGradient>
      </defs>
      <rect width="180" height="150" fill={`url(#sky-${card.id})`} />
      <path
        d="M0 127 32 90l19 15 25-43 18 26 23-37 27 40 36-18v77H0Z"
        fill="#171916"
        opacity=".42"
      />
      <circle cx="90" cy="55" r="29" fill={hair} />
      {seed % 3 === 0 ? (
        <path
          d="M60 52q-3-34 30-35 34 1 31 38l-8-14q-23-8-47 2Z"
          fill={armor}
          stroke={metal}
          strokeWidth="3"
        />
      ) : (
        <path d="M62 48q7-29 29-28 25 1 29 29l-9-10q-20 8-40 0Z" fill={hair} />
      )}
      <path
        d="M78 54h5m15 0h5"
        stroke="#211b18"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d={seed % 2 ? "M80 68q10 7 20 0" : "M81 69h18"}
        fill="none"
        stroke="#513c32"
        strokeWidth="2"
      />
      <path
        d="M51 145q2-45 39-48 38 2 40 48Z"
        fill={armor}
        stroke={metal}
        strokeWidth="3"
      />
      <path d="M76 98 90 121l15-23-7-7H82Z" fill={metal} opacity=".88" />
      <path
        d="M31 138 51 83"
        stroke={metal}
        strokeWidth="5"
        strokeLinecap="round"
      />
      {weapon === "greatsword" || weapon === "sword" ? (
        <path
          d="m42 99 35-66 5 3-31 69m-10-2-8 15m5-18 9 4"
          fill={metal}
          stroke="#eee1bf"
          strokeWidth="2"
        />
      ) : null}
      {weapon === "direwolf" ? (
        <path
          d="m28 80 13-28 9 12 17-4-11 15 7 13-19-7-12 10Z"
          fill="#d5ddd6"
          stroke={shadow}
          strokeWidth="3"
        />
      ) : null}
      {weapon === "goblet" ? (
        <path
          d="M30 38h23l-3 17q-2 9-9 9t-9-9Zm11 27v16m-10 2h20"
          fill="#d5ad59"
          stroke="#523b1f"
          strokeWidth="3"
        />
      ) : null}
      {weapon === "axe" ? (
        <path
          d="m36 100 9-56 5 1-8 55m1-48q20-4 17 16-10 8-19 2Z"
          fill={metal}
          stroke="#e8d7b2"
          strokeWidth="2"
        />
      ) : null}
      {weapon === "rose-lance" ? (
        <>
          <path d="m25 133 42-90" stroke="#dfd2b1" strokeWidth="4" />
          <path
            d="M61 40q-12-10-15 3 10 9 16-1 4 10 13 4-1-13-14-8"
            fill="#b64f49"
          />
        </>
      ) : null}
      {weapon === "sun-spear" || weapon === "spear" ? (
        <>
          <path d="m32 141 27-112" stroke="#e4d2a4" strokeWidth="4" />
          <path d="m58 20 8 13-13-3-10 9 2-14-9-10 14 2 8-9Z" fill="#efb75a" />
        </>
      ) : null}
      {weapon === "crown" ? (
        <path
          d="m67 27-7-15 15 8 15-13 13 13 15-8-7 17Z"
          fill="#e3c368"
          stroke="#5d4420"
          strokeWidth="3"
        />
      ) : null}
      {weapon === "raven" ? (
        <path d="M26 54q18-20 33-3l-10 3 7 9-18-5-12 9 4-10Z" fill="#161b1b" />
      ) : null}
      {weapon === "shield" ? (
        <path
          d="M27 51h29v24q-12 14-29 0Z"
          fill={metal}
          stroke="#412f23"
          strokeWidth="3"
        />
      ) : null}
      <path
        d="M8 8h164v134H8Z"
        fill="none"
        stroke="#f0d898"
        strokeOpacity=".62"
        strokeWidth="2"
      />
    </svg>
  );
}

export function EventArt({ id, deck }: { id: string; deck: DeckId }) {
  const seed = hash(id);
  const colors: Record<DeckId, string> = {
    I: "#b7a16b",
    II: "#92aaa0",
    III: "#c37a4d",
    wildling: "#a7b4af",
  };
  const c = colors[deck];
  const motif = /supply|mustering/i.test(id)
    ? "camp"
    : /clash|throne/i.test(id)
      ? "throne"
      : /wildling|wall|mammoth/i.test(id)
        ? "wall"
        : /raven|dark-wings/i.test(id)
          ? "raven"
          : "storm";
  return (
    <svg className="eventArt" viewBox="0 0 180 132" aria-hidden="true">
      <rect width="180" height="132" fill="#171a17" />
      <path
        d="M0 107 30 81l20 14 30-34 24 28 24-40 52 54v29H0Z"
        fill={c}
        opacity=".42"
      />
      {motif === "wall" ? (
        <>
          <path
            d="M0 39 25 28l23 11 22-13 24 13 24-12 24 12 38-15v30H0Z"
            fill="#d6d7cb"
          />
          <path d="M0 57h180v75H0Z" fill="#58605b" />
          <path
            d="M16 55v36m29-36v29m32-29v23m35-23v28m30-28v35m25-35v29"
            stroke="#232a27"
            strokeWidth="6"
          />
          <ellipse cx="134" cy="95" rx="34" ry="21" fill="#65745d" />
          <path
            d="m105 86 5-21 10 17 15-12-3 17 15 7-20 3-11 16-4-18-17-4Z"
            fill="#b6ba9a"
          />
        </>
      ) : null}
      {motif === "throne" ? (
        <>
          <path
            d="m51 110 9-61 14 28 15-57 18 57 17-27 7 60Z"
            fill="#75817b"
            stroke="#d7c292"
            strokeWidth="4"
          />
          <path d="M68 98h54v12H68Z" fill="#c9ad70" />
        </>
      ) : null}
      {motif === "camp" ? (
        <>
          <path
            d="m26 101 36-55 38 55Zm56 0 35-46 34 46Z"
            fill="#80664a"
            stroke="#d3b278"
            strokeWidth="3"
          />
          <path d="M89 125q-18-16 0-34 18 17 0 34" fill="#e08d43" />
        </>
      ) : null}
      {motif === "raven" ? (
        <>
          <path
            d="M28 68q24-35 51-12l-19 8 16 12-33-4-20 20 6-19Z"
            fill="#1a2223"
            stroke="#d5c59b"
            strokeWidth="2"
          />
          <path
            d="M125 16v65m-12-54 12 12 12-12"
            stroke="#d7c89e"
            strokeWidth="3"
          />
        </>
      ) : null}
      {motif === "storm" ? (
        <>
          <path d="M0 48q29-21 58 0t60 0 62 0v18H0Z" fill="#687a78" />
          <path d="m105 31-25 43h20l-14 33 39-51h-22l15-25Z" fill="#e1c46f" />
          <path
            d="M15 111q22-15 44 0t44 0"
            fill="none"
            stroke="#bdd2cb"
            strokeWidth="3"
          />
        </>
      ) : null}
      <circle
        cx="151"
        cy="24"
        r="9"
        fill={c}
        opacity={0.55 + (seed % 30) / 100}
      />
      <path
        d="M7 7h166v118H7Z"
        fill="none"
        stroke="#ddc78f"
        strokeOpacity=".7"
        strokeWidth="2"
      />
    </svg>
  );
}
