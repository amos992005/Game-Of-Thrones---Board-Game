import { mapData } from "../data/mapData";
import type { GameState, HouseId, Territory } from "../types/game";
export const owner = (g: GameState, r: Territory): HouseId | undefined =>
  r.type === "port"
    ? owner(
        g,
        mapData.find((a) => a.id === r.parentLand)!,
      )
    : (g.areas[r.id].units[0]?.house ??
      g.areas[r.id].controlToken ??
      (r.type === "land" ? r.houseHome : undefined));
export const victory = (g: GameState, h: HouseId) =>
  mapData.filter(
    (r) => r.type === "land" && r.castleType !== "none" && owner(g, r) === h,
  ).length;
