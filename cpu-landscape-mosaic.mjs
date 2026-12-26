import {MOSAIC_TERRAIN_VERSION,MOSAIC_RECIPE_VERSION} from './terrain-mosaic.mjs';
import {paperTerrainCells,drawPaperTerrain,createPaperLayer} from './cpu-landscape-paper.mjs';
// Same verified heightAt/supportAt and original mesh color vertices as GPU.
// No independent second terrain generator, no synthetic background evidence.
export const isMosaicWorld=world=>world?.sceneStats?.recipeVersion===MOSAIC_RECIPE_VERSION;
export const isMosaicTerrain=terrain=>terrain?.userData?.mosaicVersion===MOSAIC_TERRAIN_VERSION;
export function mosaicTerrainCells(terrain,map){return isMosaicTerrain(terrain)?paperTerrainCells(terrain,map):[];}
export const drawMosaicTerrain=drawPaperTerrain;
export const createMosaicTerrainLayer=createPaperLayer;
