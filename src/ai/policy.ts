import type { GameState, HouseId } from "../types/game";
/** Policies select engine-provided legal actions; they never mutate the match. */
export type BotPolicy<Action> = (
  snapshot: Readonly<GameState>,
  house: HouseId,
  legal: readonly Action[],
) => Action;
