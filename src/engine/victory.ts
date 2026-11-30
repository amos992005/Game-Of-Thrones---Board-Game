import { mapData } from "../data/mapData";
import { housesData } from "../data/housesData";
import type { GameState, HouseId } from "../types/game";

export interface Standing {
  house: HouseId;
  castles: number;
  strongholds: number;
  supply: number;
  power: number;
  ironThrone: number;
}
export function standings(g: GameState): Standing[] {
  return housesData
    .map(({ id }) => ({
      house: id,
      castles: 0,
      strongholds: 0,
      supply: g.houses[id].supply,
      power: g.houses[id].power,
      ironThrone: g.tracks.ironThrone.indexOf(id),
    }))
    .map((standing) => {
      const owned = mapData.filter((area) => {
        if (area.type !== "land" || area.castleType === "none") return false;
        const state = g.areas[area.id];
        const control =
          state.units[0]?.house ?? state.controlToken ?? area.houseHome;
        return control === standing.house;
      });
      return {
        ...standing,
        castles: owned.length,
        strongholds: owned.filter(
          (area) => area.type === "land" && area.castleType === "stronghold",
        ).length,
      };
    })
    .sort(
      (a, b) =>
        b.castles - a.castles ||
        b.strongholds - a.strongholds ||
        b.supply - a.supply ||
        b.power - a.power ||
        a.ironThrone - b.ironThrone,
    );
}
export function winnerAtRoundEnd(g: GameState): HouseId {
  return standings(g)[0].house;
}
export function checkVictory(g: GameState, justCaptured?: HouseId): GameState {
  const instantWinner = standings(g).find((row) => row.castles >= 7)?.house;
  if (
    instantWinner &&
    (justCaptured === undefined || justCaptured === instantWinner) &&
    g.phase !== "gameOver"
  )
    return {
      ...g,
      phase: "gameOver",
      winner: instantWinner,
      victoryReason: "seven-castles",
    };
  return g;
}
export function finishRoundTen(g: GameState): GameState {
  const result = standings(g)[0];
  return {
    ...g,
    phase: "gameOver",
    winner: result.house,
    victoryReason: "round-ten",
  };
}
