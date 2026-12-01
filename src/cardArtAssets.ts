import { publicAsset } from "./utils/publicAsset";
/** Public URLs for locally bundled card illustrations, valid on root and project-page deployments. */
export const houseCardArtPath = (cardId: string) => publicAsset(`assets/cards/houses/${cardId}.jpg`);
export const westerosCardArtPath = (cardId: string) => publicAsset(`assets/cards/westeros/${cardId}.jpg`);
export const wildlingCardArtPath = (cardId: string) => publicAsset(`assets/cards/wildlings/${cardId}.jpg`);
