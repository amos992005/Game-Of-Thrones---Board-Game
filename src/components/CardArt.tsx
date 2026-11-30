import type { HouseCard } from "../types/game";
import { houseCardArtPath, westerosCardArtPath, wildlingCardArtPath } from "../cardArtAssets";
import type { DeckId } from "./Cards";

/** Locally bundled raster character art shared by gallery and combat views. */
export function HousePortrait({
  card,
}: {
  card: HouseCard;
  house: string;
}) {
  return (
    <img
      className="portraitArt"
      src={houseCardArtPath(card.id)}
      alt={card.name}
      loading="lazy"
      decoding="async"
    />
  );
}

/** Locally bundled raster event art shared by reveals and reference cards. */
export function EventArt({ id, deck }: { id: string; deck: DeckId }) {
  return (
    <img
      className="eventArt"
      src={deck === "wildling" ? wildlingCardArtPath(id) : westerosCardArtPath(id)}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
    />
  );
}
