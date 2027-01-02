import {SKY_NAMES,describeSky} from './m12-beta/m12/sky-intent.mjs';
import {workerRequest,boundedPlay} from './async-session.mjs';
import {planM6VisitMaturity} from './m6-visit-maturity.mjs';
import {verifiedVisitEvidence,visitCorrectionEvidence} from './m6-visit-journal-evidence.mjs';
import {historicalSidecarBinding} from './historical-world-v2.mjs';
import {openHistoricalWorldV2Panel} from './historical-v2-ui.mjs';
import {createWorldRevisionStore} from './world-revision-store.mjs';
import {makeRevisionKey,makeRevisionBundle,sourceOrderToken} from './world-revision.mjs';
import {worldObservationToken,worldRevisionTokens,deriveAppendEvidence} from './world-revision-evidence.mjs';
import {openHistoricalWorldPanel} from './historical-ui.mjs';
import {CURRENT_HISTORICAL_IMPLEMENTATION_TOKEN as HISTORICAL_IMPLEMENTATION_TOKEN} from './historical-implementation.mjs';
import {mountObserverProbe} from './observer-probe-ui.mjs';
import {mountCommonObserver} from './common-observer-ui.mjs';
import {mountExperimentGarden} from './experiment-garden-ui.mjs';
import {mountLivingBranchPanel} from './living-branch-ui.mjs';
import {makeShortProbeContext} from './observer-short-probe.mjs';
import {canAnchorBloom} from './direct-bloom.mjs';
import {drawDirectBloomOverlay} from './direct-bloom-ui.mjs';
import {makeSourceProvenance} from './source-provenance.mjs';
import {buildRootsPlan,buildRootsLayer} from './roots-and-knots.mjs';
import {recurrenceWitness,recurrencePairAnchors} from './recurrence-witness.mjs';
import {drawRecurrenceOverlay} from './recurrence-overlay.mjs';
import {mountRecurrenceWitness} from './recurrence-witness-ui.mjs';
import {compareObserverContradictions,CONTRADICTION_LENSES} from './contradiction.mjs';
import {drawContradiction,CONTRAST_COLORS} from './contradiction-visual.mjs';
import {pageSlice} from './list-pages.mjs';
import * as THREE from './vendor/three.module.min.js';
import {analyzeWavBlob} from './m10-audio-analysis.mjs';
import {preflightImport,assertMetadataBudget,projectMetadataBytes} from './import-preflight.mjs';
import {mountCaptureDiagnostics} from './capture-diagnostics.mjs';
import {createRootCorpusSession,rootCorpusBudget} from './m12-beta/m12/root-corpus-session.mjs';
import {mountRootCorpusPanel} from './m12-beta/m12/root-corpus-panel.mjs';
import {createEmbeddedRecorder} from './m12-beta/m12/embedded-recorder.mjs';
import {createRootSceneHost} from './m12-beta/m12/root-scene-host.mjs';
import {BASIC_VIEW_LABELS,createViewCycle,createStyleToggle} from './m12-beta/m12/simple-ui-policy.mjs';
import {createRootDetailController} from './m12-beta/m12/root-detail-controller.mjs';
import {renderMicroscope as renderM12Microscope} from './m12-beta/m12/microscope-ui.mjs';
import {readDWorldCapacityLight,mountDWorldCapacity,summarizeDImportIssue} from './m11-d-capacity.mjs';
let captureDiagnosticsPanel=null,lastDImportIssue=null;
import {compileLayeredWorld} from './layered-world.mjs';
import {loadProject,readProjectRevision,reconcileUncertainAppend,appendAsset,saveMeta,importProject,upgradeProjectAppearance,attachShortLedger} from './project-store.mjs';
import {mountFlowerActions,updateFlowerActions,mountCapturePrimary,updateCapturePrimary,mountObservatoryShelf,setReason} from './m9-interactions-ui.mjs';
import {IMPORT_OUTCOMES as IO,classifyImportOutcome,importOutcomeNotice,importPendingActions} from './import-outcome.mjs';
import {makeExcerpt,createScorePlayer} from './score-player.mjs';
import {mountListeningExport} from './world-listening-export-ui.mjs';
import {buildWorldListeningPlan} from './world-listening.mjs';
import {buildScoreRoutePlan} from './score-route.mjs';
import {appendMacroToScore} from './macro-score.mjs';
import {createMacroMapSession,renderMacroMap} from './macro-map-ui.mjs';
const longMacroSession=createMacroMapSession();
let longMacroOpen=false;
import {drawScoreRoute} from './score-route-visual.mjs';
import {buildTraversalPlan,traversalScoreAppend} from './traversal.mjs';
import {renderRecordedRoute} from './recorded-route-ui.mjs';
import {mountTraversalPanel} from './traversal-ui.mjs';
import {drawTraversalRoute} from './traversal-visual.mjs';
import {createFrameGovernor} from './frame-governor.mjs';
import {createLocalCapture} from './local-capture.mjs';
import {createLiveGarden} from './live-garden.mjs';
import {drawLiveGarden} from './live-garden-ui.mjs';
import {CAPTURE_MAX_SECONDS,CAPTURE_MAX_BYTES} from './capture-wav.mjs';
import {buildTerrain} from './terrain.mjs';
import {buildAtmosphere} from './atmosphere.mjs';
import {buildObjects} from './objects.mjs';
import {makeDemo} from './numeric-demo.mjs';
import {makeM8NumericDemo,M8_NUMERIC_DEMO_LABEL,M8_NUMERIC_DEMO_ANCHOR} from './m8-numeric-demo.mjs';
import {attachRecipes,stateAt,paintAt,FAMILY_LABEL as LEGACY_LABEL} from './scene-recipe.mjs';
import {createCpuRenderer} from './cpu-renderer.mjs';
import {createSceneDisposer,createRenderDirtyTracker,buildVisualLayer} from './render-stability.mjs';
import {buildPhenomena} from './phenomena.mjs';
import {mapPoint,worldPoint,viewMarker,nearestScenery,createMinimap,readScenery,saveScenery,removeScenery,contextMatches} from './scenic-navigation.mjs';
import {createViewHistory} from './view-history.mjs';
import {createNavigationMemory,modeOf,navigationSavePose} from './navigation-memory.mjs';
import {mountSceneryPack} from './scenery-pack-ui.mjs';
import {globeLanding,globeLandRay,landingCoordinates,moveOnSphere,outsideZoom,navigationKey,flatOverviewPose,flatOverviewCenter,moveFlatOverview,navigationInputBlocked,visibleReturnStack} from './exploration.mjs';
import {bindExplorationGestures} from './exploration-gestures.mjs';
import {buildWorldrium,sphereCameraPose,sphereFrame,sphereAnchor,MAP_EXTENT} from './worldrium.mjs';
import {createSphereCpuRenderer} from './worldrium-cpu.mjs';
import {createWorldBackup,readWorldBackup,MAX_BACKUP_BYTES,APPEARANCE_VERSION,PROJECTION_VERSION,LEGACY_APPEARANCE_VERSION,worldCompatibility} from './world-backup.mjs';
import {growthVisibility} from './growth-record.mjs';
import {recordGrowth,witnessView} from './growth-witness.mjs';
import {renderGrowthWitness} from './growth-witness-ui.mjs';
import * as historyOps from './growth-history.mjs';
import {createGrowthStore} from './growth-store.mjs';
import {createGrowthMarkers} from './growth-markers.mjs';
import {attachRecipes as attachRecipesRich,RECIPE_VERSION as RICH_VERSION,stateAt as richStateAt,paintAt as richPaintAt} from './scene-recipe-rich.mjs';
import {buildObjects as buildObjectsRich} from './objects-rich.mjs';
import {buildTerrain as buildTerrainRich} from './terrain-rich.mjs';
import {buildAtmosphere as buildAtmosphereRich} from './atmosphere-rich.mjs';
import {buildPhenomena as buildPhenomenaRich} from './phenomena-rich.mjs';
import {buildWorldrium as buildWorldriumRich} from './worldrium-rich.mjs';
import {attachRecipes as attachRecipesPaper,RECIPE_VERSION as PAPER_VERSION,FAMILY_LABEL as PAPER_LABEL,stateAt as paperStateAt,paintAt as paperPaintAt} from './scene-recipe-paper.mjs';
import {attachRecipes as attachRecipesMosaic,RECIPE_VERSION as MOSAIC_VERSION,FAMILY_LABEL as MOSAIC_LABEL,stateAt as mosaicStateAt,paintAt as mosaicPaintAt} from './scene-recipe-mosaic.mjs';
import {buildTerrain as buildTerrainMosaic} from './terrain-mosaic.mjs';
import {buildObjects as buildObjectsMosaic,buildObjectsSteps as buildObjectsMosaicSteps} from './objects-mosaic.mjs';
import {buildAtmosphere as buildAtmosphereMosaic} from './atmosphere-mosaic.mjs';
import {buildPhenomena as buildPhenomenaMosaic} from './phenomena-mosaic.mjs';
import {buildWorldrium as buildWorldriumMosaic} from './worldrium-mosaic.mjs';
import {buildTerrain as buildTerrainPaper} from './terrain-paper.mjs';
import {buildObjects as buildObjectsPaper} from './objects-paper.mjs';
import {buildAtmosphere as buildAtmospherePaper} from './atmosphere-paper.mjs';
import {buildPhenomena as buildPhenomenaPaper} from './phenomena-paper.mjs';
import {buildWorldrium as buildWorldriumPaper} from './worldrium-paper.mjs';
import {annotateStructure,structureComparisonRecords,structureTimeline} from './structure-scene.mjs';
import {structureVector,observeArchive} from './observer-structure.mjs';
import {COMPARISON_LENSES,compareNeighborhood,comparisonVector} from './comparison-lenses.mjs';
import {analyzeMultiscaleBlob,multiscaleDistance} from './multiscale-analysis.mjs';
import {mountMicroVisual,buildMicroModel} from './micro-visual.mjs';
import {verifyMicroResult,makeMicroExcerpt} from './micro-source.mjs';
import {createMicroWorldLayer,drawMicroWorld2D} from './micro-world-layer.mjs';
import {buildM6MicroMorphology,createM6MicroSurfaceLayer,collectM6MicroFaces,planM6MicroSurface,drawM6MicroSurface2D,microObservationCacheKey,MICRO_CACHE_LIMIT} from './m6-micro-morphology.mjs';
import {worldriumLayout as m6MicroWorldriumLayout} from './worldrium-mosaic.mjs';
import {buildShortSource,shortRows,storedIntervals,resolveStoredInterval,shortDistance,SHORT_LEDGER_VERSION,shortPointLimitOK,MAX_SHORT_PER_SCALE} from './short-ledger.mjs';
import {compileShortWorld} from './short-world.mjs';
import {createWholeShortSession,renderWholeShort} from './whole-short-ui.mjs';
const wholeShortSession=createWholeShortSession();
let wholeShortPlaying=false;
import {attachGrainRecipes,buildGrainObjects,GRAIN_LABELS,GRAIN_VISUAL_VERSION} from './grain-visual.mjs';
import {buildWorldrium as buildWorldriumGrain} from './worldrium-grain.mjs';
import {macroRecipe,createMacroLayer,drawMacro2D} from './macro-visual.mjs';
import {installMobileProjectMenu} from './mobile-ui.mjs';
import {installCompactWorldControls,makePointShelf} from './ui-polish.mjs';
import {installMenuCoordinator} from './menu-coordinator.mjs';
import {compileMacroObservations,macroDistance} from './macro-observer.mjs';
import {compileM6MacroLandscape,macroSceneIntentFor} from './m6-macro-landscape.mjs';
import {buildMacroAccentPlan,buildMacroAccentLayer} from './macro-accent.mjs';
import {clusterProjectedNodes,clusterFor,clusterChoices} from './projection-clusters.mjs';
import {emptyNotes,loadNotes,saveNotes,noteFor,titleFor,describeNotes,previewNotesImport,parseNotes,serializeNotes,visitEvidenceRows} from './recording-notes.mjs';
import {mountRecordingNote} from './notes-ui.mjs';
import {emptyVisits,loadVisits,saveVisits,supportForPair,describeVisitPair,inspectVisitAsset} from './real-visit-store.mjs';
import {mountEchoVisits,createEchoOverlay} from './echo-visit-ui.mjs';
import {mountRealVisit} from './real-visit-ui.mjs';
import {mountVisitPack} from './real-visit-pack-ui.mjs';
import {stereoDistance,STEREO_VERSION} from './stereo-observer.mjs';
import {makeStereoGlyph,paintStereoGlyph} from './stereo-visual.mjs';
import {buildStereoWorldPlan,buildStereoWorldLayer} from './stereo-world.mjs';
import {growthFrontVisible,growthTerrainVisible} from './growth-markers.mjs';
import {compilePlacementLens,PLACEMENT_VERSION,PLACEMENT_LENSES,rankPlacementNeighbors} from './placement-lenses.mjs';
import {compileCompositeLens,rankCompositeNeighbors,canonicalWeights,weightKey,DEFAULT_WEIGHTS,COMPONENTS} from './composite-lens.mjs';
import {buildGroundCoverPlan,buildGroundCoverLayer} from './ground-cover-mosaic.mjs';
import {buildSkyWeavePlan,buildSkyWeaveLayer} from './sky-weave.mjs';
import {buildLandformsPlan,buildLandformsLayer} from './landforms-weave.mjs';
import {prepareCooperativeLandformsCandidate} from './m11-landforms-cooperative.mjs';
import {attachSwirlForms,SWIRL_APPEARANCE,SWIRL_LABEL,visualFamily} from './swirl-forms.mjs';
import {compileSceneIntents,compileM6SceneIntents,visualRecipe} from './scene-intent.mjs';
import {M6_APPEARANCE} from './m6-visual-affinity.mjs';
import {compileM7SceneIntents,M7_APPEARANCE} from './m7-scene-intent.mjs';
import {M7_X3_APPEARANCE,M7_SHEETS_VERSION,buildM7SheetPlan} from './m7-terrain-sheets-plan.mjs';
import {compileM8SheetWitnesses} from './m8-sheet-witnesses.mjs';
import {buildM7SheetLayer,m7VisibleSheets} from './m7-terrain-sheets-visual.mjs';
import {WORLDVIEW_LABELS,worldviewState,worldviewEvidence,worldviewStructure,drawWorldview,worldviewConfirmedEvidenceHits,worldviewFrameMatches} from './m7r2-worldview-ui.mjs';
import {compileM7X5SceneIntents,M7_X5_APPEARANCE,M7_X5_VERSION} from './m7-x5-scene-intent.mjs';
import {compileM7R1SceneIntents,M7_R1_APPEARANCE} from './m7r1-scene-intent.mjs';
import {M7_R2A_APPEARANCE,compileM7R2ASceneIntents,M7_R2B_APPEARANCE,compileM7R2BSceneIntents,M7_R2C_APPEARANCE,compileM7R2CSceneIntents,M7_R3_APPEARANCE,compileM7R3SceneIntents,r2Appearance} from './m7r2-scene-intent.mjs';
import {SHEET_WORKER_PROTOCOL,sheetWorkerModel,sheetTerrainDigest} from './m7-sheet-worker-protocol.mjs';
import {compileM7X5RegionWitnesses} from './m7-x5-region-plan.mjs';
import {buildM7X5RenderPlan} from './m7-x5-render-plan.mjs';
import {m7RevealPhase,advanceM7Reveal} from './m7-silhouette.mjs';
import {usesM7X5LocalReveal} from './m7-x5-local-plan.mjs';
import {SILHOUETTE_LABELS,SILHOUETTE_RULES} from './m6-silhouette.mjs';
import {mountRecipeCard} from './recipe-card.mjs';
import {lodChoices} from './world-lod.mjs';
import {rankM8Neighborhood,M8_RELATION_LENSES} from './m8-relations.mjs';
import {compareM8PlaceFold} from './m8-place-fold.mjs';
import {renderM8Quick,quickRankView,drawM8Quick,M8_QUICK_LABELS} from './m8-quick-ui.mjs';
import {buildM8RelationshipPath,buildM8RelationshipMeasure,recoverM8RelationshipPath} from './m8-relationship-score.mjs';
import {makeEarTrial,mountM8Ear,createM8EarStore} from './m8-ear.mjs';
import {buildM8BridgeReceipt,createM8BridgeJournal} from './m8-bridge-journal.mjs';
import {prepareM8ChildSource,loadM8ChildIndex,getM8ChildSource,appendM8ChildSource,deriveStoredM8Parent,matchesM8ChildAnalysis} from './m8-child-store.mjs';
import {mountM8BridgePanel,buildM8ShortScalePanelModel,mountM8ShortScalePanel} from './m8-observation-ui.mjs';
import {createWorldSynth,buildWorldSynthesisPlan,renderWorldSynthesisWav} from './world-synthesis.mjs';
import {collectGuideEvidence} from './world-guide-evidence.mjs';
import {narrateGuide} from './world-guide-catalog.mjs';
import {mountWorldGuide} from './world-guide-ui.mjs';
import {runStagedPreparation,exhaustPreparation,abortPreparation,yieldPreparationFrame} from './m10-staged-preparation.mjs';
import {restoreWorldBasePrototypes} from './m10-world-base.mjs';
import {supportsWorldArt,WORLD_ART_PROTOCOL} from './m10-world-art.mjs';
import {supportsRevisionAppend} from './m11-revision-context.mjs';
import {createRevisionWorkerSession} from './m11-revision-worker-client.mjs';
import {mountLiveInline} from './m10-live-inline.mjs';
import {planAutoStroll,createAutoStrollController} from './m10-auto-stroll-plan.mjs';
import {createExteriorModal,exteriorEntryGate,exteriorStopChoice} from './m10-exterior-modal.mjs';
import {createImportProgressHUD} from './m10-progress-hud.mjs';
const $=id=>document.getElementById(id);
const worldSynth=createWorldSynth();
installMobileProjectMenu(document);installCompactWorldControls(document);
const flowerUI=mountFlowerActions($('selection'),{onSimilar:()=>openInfo('compare',true),onStop:()=>{stopScore();stopAudio();releaseClip();}});let capturePrimaryUI=null;
let guidePanel=null,guideTab='world',guideKeyNow=null;const guideOpened=new Set();
const guideWhy=document.createElement('button');guideWhy.type='button';guideWhy.id='guideWhyBtn';guideWhy.className='m9-action m9-flower-why';guideWhy.textContent='なぜこの形？';guideWhy.disabled=true;guideWhy.onclick=()=>openGuide('form');flowerUI.play.after(guideWhy);
const canvas=$('world'),audio=$('originalAudio');
let importHUDImpl=null,inlineCapture=null,inlineBusyOwned=false,captureOutputFence=null;
try{importHUDImpl=createImportProgressHUD({host:document.querySelector('.statuspane')});}catch(error){console.warn('M10 progress HUD unavailable',error);}
const hudCall=(method,...args)=>{try{importHUDImpl?.[method]?.(...args);}catch(error){console.warn('M10 HUD display failed',error);try{importHUDImpl?.finish?.();}catch{}importHUDImpl=null;}};
const importHUD={begin:(...a)=>hudCall('begin',...a),update:(...a)=>hudCall('update',...a),analysisProgress:(...a)=>hudCall('analysisProgress',...a),finish:()=>hudCall('finish')};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let style='garden',lens='coarse',view='walk',world=null,fragments=[],demo=true,calByLens={},assets=new Map(),busy=false,selected=null,playing=false,playEnd=null,renderer=null,cpu=null,cpuLayer=null;
let terrain=null,atmosphere=null,objects=null,mapGroup=null,selectedLinks=null,marker=null,scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(64,1,.05,160);
let worldrium=null,phenomena=null,sphereCPU=null,sphereMode='off',sphereControls={lon:.42,lat:.18,heading:1.5,pitch:.42,zoom:1};
let yaw=0,pitch=0,footCamera=false,pressed=new Set(),keys=new Set(),pointerMap=new Map(),clock=0;
const frameGovernor=createFrameGovernor(),renderDirty=createRenderDirtyTracker(),mapDirty=createRenderDirtyTracker();
let renderingHalted=false,projectionWarning=null;const projectionIssues=new Map();
let worldview=worldviewState(),lastWorldviewDraw=0,worldviewFrame=null,worldviewHitChoices=null;
let scoreAutoPose=null,autoStroll=null,autoStrollScope=null,autoStrollNotice='',autoStrollUIKey='';
let exteriorModal=null,exteriorPoseSerial=0,exteriorPoseRefs=null;
let landingArmed=false,explorationGestures=null,landingBefore=null,walkSpeed=1,quietView=false,lastMapRender=0;
const minimap=createMinimap($('miniMapCanvas'));
const viewHistory=createViewHistory(),geometryTokens=new Map();let historyEpoch=0,geometrySerial=0,viewMoveDepth=0,explicitPanelNav=0,explicitPanelBefore=null,viewHistoryRestoring=false;
let unifiedNavigation=new URLSearchParams(location.search).get('legacy-nav')!=='1';
viewHistory.reset(historyEpoch);document.documentElement.dataset.unifiedNavigation=String(unifiedNavigation);
function resetViewHistory(){historyEpoch++;viewHistory.reset(historyEpoch);geometryTokens.clear();updateViewHistoryUI();}
function sameCalibration(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function geometrySignature(scale,placement,lensId,prepared=null){
 const cals=prepared?.cals??calByLens,short=prepared?.shortCals??shortCalibrationByScale;
 const placementCal=placement?(prepared?.placementCal??placementCals.get(placement)):null;
 if(placement&&!placementCal)return null;
 return JSON.stringify([PROJECTION_VERSION,appearanceVersion,style,lensId,scale,scale===1000?cals:short[scale],placement,placementCal,
  placement?[...assets.keys()]:null,placement?[...hiddenSourceHashes].sort():null]);
}
function geometryToken(scale,placement,lensId,prepared=null,createToken=true){
 const key=geometrySignature(scale,placement,lensId,prepared);if(key===null)return null;
 if(!geometryTokens.has(key)&&createToken){geometryTokens.set(key,'geometry-'+(++geometrySerial));if(geometryTokens.size>96)geometryTokens.delete(geometryTokens.keys().next().value);}
 return geometryTokens.get(key)??null;
}
function historySnapshot(){
 const placement=placementLens?placementKey(placementLens):null;
 return {worldEpoch:historyEpoch,scale:worldScale,placement,lens,comparisonLens,rankLens:m8View.active?m8View.lens:null,calibrationToken:geometryToken(worldScale,placement,lens)??'unavailable',selectedId:selected?.id??null,view:viewState(),panel:$('info')?.open?panelKind:null};
}
function canRestoreSnapshot(t){return t.worldEpoch===historyEpoch&&t.lens===lens&&geometryToken(t.scale,t.placement,t.lens,null,false)===t.calibrationToken;}
function historySelection(t){
 if(!t.selectedId)return 'missing';const n=fragmentById(t.selectedId)??worldById.get(t.selectedId);
 if(!n)return 'missing';if(hiddenSourceHashes.has(n.sourceHash))return 'hidden';
 if(t.scale!==1000&&n.scaleMs!==t.scale||t.scale===1000&&n.shortOnly)return 'missing';
 return 'visible';
}
function historyBlocked(){return !world||busy||metaBusy||captureLive()||captureAdding||pendingImportBusy||['checking','blocked','archive'].includes(storageMode)||microAudio||wholeShortPlaying||!!(worldListenPlayer?.getState?.().playing||worldListenPlayer?.getState?.().pending)||!!(m8EarPlayer?.getState?.().playing||m8EarPlayer?.getState?.().pending);}
function historyOptions(){return {blocked:historyBlocked(),supports:canRestoreSnapshot,selection:historySelection};}
function beginViewMove(kind){
 if(!unifiedNavigation||viewHistoryRestoring||viewMoveDepth)return null;
 if(!world||historyBlocked())return null;
 const token=viewHistory.begin(kind,explicitPanelBefore??historySnapshot());if(token)viewMoveDepth++;return token;
}
function finishViewMove(token,success=true){
 if(token){viewMoveDepth=Math.max(0,viewMoveDepth-1);if(success)viewHistory.commit(token,historySnapshot());else viewHistory.cancel(token);}
 updateViewHistoryUI();
}
function restoreHistoryRank(t){
 if(!t.rankLens||!selected||worldScale!==1000||placementLens){if(m8View.active)m8Close({resume:false});return;}
 if(M8_RELATION_LENSES.includes(t.rankLens)){m8View.active=true;m8View.lens=t.rankLens;m8View.stack=[];m8View.journey=[selected.id];m8View.anchor=selected.id;}
}
function viewDestinationLabel(t){
 const p=t.view,loc=p.sphereMode==='inside'?'球内散歩':p.sphereMode==='outside'?'球の外':p.view==='walk'?'庭の散歩':p.view==='bird'?'庭の鳥瞰':'観測座標';
 return (t.placement?'一時の地図':'')+(t.scale===1000?'':t.scale+'ms・')+loc+(t.panel?'・'+({growth:'育った場所',compare:'音の定規',grain:'粒の庭',recipe:'音の景色',inspect:'観測室',placement:'別配置','add-sound':'音を追加',capture:'録音','import-recovery':'保存確認',layers:'録音の層',score:'譜面',backup:'世界のしおり',help:'使い方',appearance:'造形版',history:'成長の年輪','m8-details':'似た音の記録','m8-path':'道を譜面に','m8-ear':'耳で比べる','m8-bridge':'育つ橋','m8-grains':'時間の粒',macro:'時間の地層',stereo:'左右の音',micro:'音の顕微鏡',notes:'録音のメモ帳',scenery:'景色のしおり','world-listening':'世界を聴く',traversal:'音のつながり',roots:'関係の根',contradictions:'二つの定規',clusters:'重なる音','whole-short':'録音全体の短い音','experiment-garden':'実験庭','living-branch':'Living表示枝','observer-probe':'元の音の追加観測','common-observer':'共通帯域・直接観測',guide:'ワールドガイド'}[t.panel]??'開いていた紙'):'');
}
function updateViewHistoryUI(){
 const button=$('viewBackBtn'),status=$('viewNow');if(!button||!status||!world)return;
 document.documentElement.dataset.unifiedNavigation=String(unifiedNavigation);
 button.hidden=!unifiedNavigation;status.hidden=!unifiedNavigation;if(!unifiedNavigation)return;
 const snap=historySnapshot(),plan=viewHistory.previewBack(snap,historyOptions()),msg='いま：'+viewDestinationLabel(snap)+(selected?'・音を選択中':'')+(placementLens?'（元の地図は保全）':'');
 if(status.textContent!==msg)status.textContent=msg;
 button.disabled=!plan.ok;const title=plan.ok?'↩ '+viewDestinationLabel(plan.target):'↩ 戻る';
 if(button.textContent!==title)button.textContent=title;
 const blockedReason=storageMode==='blocked'?'録音の保存確認を先に行ってね。':plan.reason;button.title=plan.ok?(plan.reason||'前の視点へ戻る'):blockedReason;
 button.setAttribute('aria-label',button.title);$('viewBackReason').textContent=plan.ok?plan.reason:plan.reason==='まだ戻り道がありません。'?'':blockedReason;
}
async function restoreHistoryView(){
 if(!unifiedNavigation)return;const plan=viewHistory.prepareBack(historySnapshot(),historyOptions());if(!plan.ok){toast(plan.reason);return;}
 let prepared=null,adoptedGeometry=null,success=false,afterSnapshot=null;const t=plan.target,prior=historySnapshot();
 viewHistoryRestoring=true;metaBusy=true;updateViewHistoryUI();
 try{
  if(!canRestoreSnapshot(t))throw Error('以前の定規を確認できません。');
  if(t.panel!==prior.panel&&(microAudio||wholeShortPlaying||worldListenPlayer||panelKind==='m8-ear'&&info.open))throw Error('再生中の観測紙を閉じずに保ちます。停止してから戻ってね。');
  if(t.scale!==worldScale||t.placement!==prior.placement){
   let placement=t.placement,weights=null;
   if(placement?.startsWith('[')){weights=JSON.parse(placement)[1];if(weightKey(weights)!==placement)throw Error('以前の重みを確認できません。');placement='composite';}
   prepared=prepareWorld(fragments,calByLens,lens,style,hiddenSourceHashes,appearanceVersion,{scale:t.scale,placement,compositeWeights:weights, ...(t.placement?{placementCal:placementCals.get(t.placement)}:{})});
   if(!sameCalibration(prepared.cals,calByLens)||!sameCalibration(prepared.shortCals,shortCalibrationByScale)||geometryToken(t.scale,t.placement,t.lens,prepared,false)!==t.calibrationToken)throw Error('以前の定規には新しい校正が必要です。尺度から明示的に選んでね。');
   // Only geometry: no persistMeta, no transport or clock mutation.
   adoptedGeometry=prepared;commitWorld(prepared,false);prepared=null;if(renderingHalted)throw Error('景色の表示を復元できませんでした。');
  }
  if(t.placement!==prior.placement){if(t.placement&&!prior.placement)placementBeforeView=prior.view;else if(!t.placement)placementBeforeView=null;}
  comparisonLens=t.comparisonLens;selected=t.selectedId?worldById.get(t.selectedId)??null:null;
  applyNavigationPose(t.view);metaBusy=false; // Render the destination controls with the actual unlocked state. The back ticket still excludes other history operations.
  if(t.panel!==prior.panel){if(t.panel)openInfo(t.panel);else if(info.open)info.close();}else if(t.panel&&['grain','compare','placement','growth','inspect','recipe','m8-details','layers'].includes(t.panel)&&(t.scale!==prior.scale||t.placement!==prior.placement||t.selectedId!==prior.selectedId))openInfo(t.panel);
  restoreHistoryRank(t);renderSelected();refreshSelectionMarkers();rememberNavigation();
  // No nearest flower substitution. If presentation cannot display exact
  // selected identity, allow the safe camera-only fallback.
  afterSnapshot=historySnapshot();if(t.selectedId&&!selected)throw Error('以前の音はこの地図にありません。視点だけ移動しました。');
  success=afterSnapshot.calibrationToken===t.calibrationToken&&afterSnapshot.scale===t.scale&&afterSnapshot.placement===t.placement&&afterSnapshot.panel===t.panel&&afterSnapshot.selectedId===t.selectedId&&afterSnapshot.comparisonLens===t.comparisonLens&&afterSnapshot.rankLens===t.rankLens;
  toast(success?(plan.reason||'前の視点へ戻りました。'):'以前の表示条件を完全には復元できませんでした。');
 }catch(e){if(adoptedGeometry&&adoptionStartedWorlds.has(adoptedGeometry))adoptionFailure(e,adoptedGeometry);else releaseUnadopted(prepared);toast(e.message||'前の視点を復元できませんでした。');}
 finally{viewHistory.finishBack(plan.token,{success,...(success?{afterSnapshot}:{})});metaBusy=false;viewHistoryRestoring=false;updateProjectBadge();updateViewHistoryUI();}
}

const navigationMemory=createNavigationMemory((()=>{try{return sessionStorage}catch{return null}})(),(()=>{try{return localStorage}catch{return null}})());
$('miniMapPanel').open=navigationMemory.getMapOpen()??false;
const menuCoordinator=installMenuCoordinator(document,{
 onMapPreference:open=>navigationMemory.setMapOpen(open),
 onNoFit:()=>queueMicrotask(()=>toast('メニューの場所が足りません。画面を広げるか、端末を縦にしてください。'))
});

let audioStartTask=null,playingSelectionId=null,playingSelectionLabel=null;
let toastTimer,playToken=0,clipUrl=null,pendingPlay=false,importJob=null;
const FAMILY_LABEL={...LEGACY_LABEL,...PAPER_LABEL,...MOSAIC_LABEL,...SWIRL_LABEL};
const legacyFamilyName=n=>n?.levelOnly?'残余・Levelのみ':(n?.shortOnly?GRAIN_LABELS:FAMILY_LABEL)[visualFamily(n?.recipe)]||"未分類";
const familyName=n=>{
 if(!n||n.shortOnly||n.levelOnly)return legacyFamilyName(n);
 const r=visualRecipe(n);if(r?.m6&&n.zone==='sky')return '空の観測標';return r?.m6?.topology?.kind?SILHOUETTE_LABELS[r.m6.topology.kind]:r?.m6?(FAMILY_LABEL[visualFamily(r)]||'既定形'):legacyFamilyName(n);
};
let groundCoverPlan=null,groundCoverLayer=null,groundCoverKey=null;
let skyWeavePlan=null,skyWeaveLayer=null,skyWeaveKey=null;
let landformsPlan=null,landformsLayer=null,landformsKey=null,pendingLandformsAdoption=null;
let m7SheetPlan=null,m7SheetLayer=null,m7SheetPlanKey=null,m7SheetLayerKey=null,m7CachedPlan=null,m7PlanBuilt=false,r2EvidencePlan=null,m7SheetJob=null,m7SheetJobSerial=0,m7SheetIssue=null;
let rootsEnabled=false,rootsPlan=null,rootsLayer=null,rootsKey=null;
let lodEnabled=false,lodStats=null,lodGroup=null;
let placementBeforeView=null,placementLens=null,placementCals=new Map(),placementPriorCals=new Map(),renderWorld=null,growthBaseWorld=null,placementRecordsCache=null,placementInput=null;
let compositeWeights={...DEFAULT_WEIGHTS},compositeDraft={...DEFAULT_WEIGHTS};
const placementKey=(mode,weights=compositeWeights)=>mode==='composite'?weightKey(weights):mode;
function resetComposite(){compositeWeights={...DEFAULT_WEIGHTS};compositeDraft={...DEFAULT_WEIGHTS};}
function rememberPlacementCal(key,cal){placementCals.delete(key);placementCals.set(key,cal);const compositeKeys=[...placementCals.keys()].filter(k=>typeof k==='string'&&k.startsWith('[\"soundrium.composite-placement.v1\"'));while(compositeKeys.length>8){const old=compositeKeys.shift();placementCals.delete(old);placementPriorCals.delete(old);}}
let stereoCache=new Map(),stereoBatch=null,stereoSerial=0,stereoIssue=null,stereoOverlay=false,stereoVersion=0,stereoPlan=null,stereoLayer=null,stereoPlanKey=null;
let realVisits=emptyVisits(),realVisitsReady=false,realVisitsIssue=null,realVisitPanel=null;
let notesState=emptyNotes(),notesReady=false,notesIssue=null,notesPanelEditor=null,noteAssetHash=null,notesImport=null,notesExportUrl=null,notesWorking=false;
let clusterCacheWorld=null,clusterCache=null,clusterMode='exact';
let macroScale=0,macroSelection=null,macroCacheWorld=null,macroCacheId=null,macroAccentScale=0,macroAccentPlan=null,macroAccentLayer=null,macroAccentKey=null,macroInput=null,macroLedger=null,macroCompareId=null,macroCompareLens='texture-conditional-detail';
let worldScale=1000,shortCalibrationByScale={50:{},250:{}},shortData=[],grainLedger=[];
const grainsFor=(a)=>shortRows(a.analysis).map(x=>({...x,sourceHash:a.hash,sourceName:a.name,shortOnly:true,rmsDb:x.level?.rmsDb??null,notComparable:!x.texture?.valid}));
const GRAIN_PIPELINE={terrain:buildTerrainPaper,atmosphere:()=>{const g=new THREE.Group();g.userData.update=()=>{};return g},objects:(world,terrain,style)=>buildGrainObjects(world,terrain,style,THREE),phenomena:()=>{const g=new THREE.Group();g.userData.update=()=>{};return g},sphere:buildWorldriumGrain};
function attachPaper(world){
 // Only the labelled hypothetical numeric examples get a completed visual
 // feature record from their invented numbers. Recorded values never change.
 for(const n of world.nodes)if(n.numericOnly&&n.observers?.shape?.relativeRms?.length){
   const sh=n.observers.shape,mo=n.observers.motion,vals=sh.relativeRms,power=vals.map(v=>v*v),total=power.reduce((a,b)=>a+b,0),center=total?power.reduce((a,b,i)=>a+b*(i+.5)/vals.length,0)/total:null;
   const vt=mo?.trajectory,delta=vt?.length?vt.at(-1).centroid-vt[0].centroid:null;
   n.observers={...n.observers,shape:{...sh,temporalCentroid:center},motion:mo?{...mo,netCentroidChange:delta,validPairs:Math.max(0,(vt?.length||1)-1)}:null};
 }
 return attachRecipesPaper(world);
}
const WEAVE_VERSION='soundrium.world-recipe.m2.5-weave',LAND_VERSION='soundrium.world-recipe.m2.6-landscape';
const x5Family=v=>v===M7_X5_APPEARANCE||v===M7_R1_APPEARANCE||r2Appearance(v);
const m7Family=v=>v===M7_APPEARANCE||v===M7_X3_APPEARANCE||x5Family(v);
const m6Family=v=>v===M6_APPEARANCE||m7Family(v);
const mixedAppearances=new Set([MOSAIC_VERSION,WEAVE_VERSION,LAND_VERSION,SWIRL_APPEARANCE,M6_APPEARANCE,M7_APPEARANCE,M7_X3_APPEARANCE,M7_X5_APPEARANCE,M7_R1_APPEARANCE,M7_R2A_APPEARANCE,M7_R2B_APPEARANCE,M7_R2C_APPEARANCE,M7_R3_APPEARANCE]);
const skyAppearances=new Set([WEAVE_VERSION,LAND_VERSION,SWIRL_APPEARANCE,M6_APPEARANCE,M7_APPEARANCE,M7_X3_APPEARANCE,M7_X5_APPEARANCE,M7_R1_APPEARANCE,M7_R2A_APPEARANCE,M7_R2B_APPEARANCE,M7_R2C_APPEARANCE,M7_R3_APPEARANCE]);
const landAppearances=new Set([LAND_VERSION,SWIRL_APPEARANCE,M6_APPEARANCE,M7_APPEARANCE,M7_X3_APPEARANCE,M7_X5_APPEARANCE,M7_R1_APPEARANCE,M7_R2A_APPEARANCE,M7_R2B_APPEARANCE,M7_R2C_APPEARANCE,M7_R3_APPEARANCE]);
const mixedAppearance=v=>mixedAppearances.has(v);
const skyAppearance=v=>skyAppearances.has(v);
const appearanceRegistry=new Map([
 [LEGACY_APPEARANCE_VERSION,{label:'はじまりの庭',detail:'最初の11種。軽やかな花、雲、光の世界。',projectionVersion:PROJECTION_VERSION,attach:attachRecipes,terrain:buildTerrain,atmosphere:buildAtmosphere,objects:buildObjects,phenomena:buildPhenomena,sphere:buildWorldrium}],
 [RICH_VERSION,{label:'帯域の庭',detail:'8帯域が形や大きさを変え、時間と記憶が光る。',projectionVersion:PROJECTION_VERSION,attach:attachRecipesRich,terrain:buildTerrainRich,atmosphere:buildAtmosphereRich,objects:buildObjectsRich,phenomena:buildPhenomenaRich,sphere:buildWorldriumRich}],
 [PAPER_VERSION,{label:'紙の海',detail:'21種の造形。折り葉、鉱花、紙蓮、吊り灯籠、紙の地層、空。',projectionVersion:PROJECTION_VERSION,attach:attachPaper,terrain:buildTerrainPaper,atmosphere:buildAtmospherePaper,objects:buildObjectsPaper,phenomena:buildPhenomenaPaper,sphere:buildWorldriumPaper}],
 [MOSAIC_VERSION,{label:'混ざり合う世界',detail:'葉の丘、雪山、光の鉱脈、岸辺が同じ世界で育つ。8帯域と時間包絡、確定した音の関係から局所の重みが変化する。',projectionVersion:PROJECTION_VERSION,attach:attachRecipesMosaic,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [WEAVE_VERSION,{label:'空を織る世界',detail:'混成した葉・雪・光・岸に、実測の8帯域、時間包絡とH/P/R・帯域変化で育つ空の織り目を加えた世界。',projectionVersion:PROJECTION_VERSION,attach:attachRecipesMosaic,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [LAND_VERSION,{label:'空と大地の織り目',detail:'葉・雪・鉱脈・砂洲と空が同じ世界に混ざる。地表の層と葉の形、岸の響きも実測条件と時間によって変化。',projectionVersion:PROJECTION_VERSION,attach:attachRecipesMosaic,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [SWIRL_APPEARANCE,{label:'花冠の庭',detail:'同じ混成世界に、一巻き花と柔らかな層花を加える。8帯域と時間包絡、近傍混成から4層の形と色が変わる。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M6_APPEARANCE,{label:'音の個体と群落',detail:'詳細32帯域の顔料、1秒の包絡から放射・枝・層・殻のつながりを育てるM6試験造形。空には詳細帯域とH/P/Rによる膜・光・霧。近傍の顔料は別、観測・原音は不変。以前の花冠は「花冠の庭」から選べる。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:compileM6SceneIntents,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M7_APPEARANCE,{label:'音の形の文法（M7 X2）',detail:'同じ骨格の中にも、観測済み32帯域の相対共変動から腕や層の数・曲がり・幅・交互配置を育てる別の研究造形。形の時間表示は既録音の局所1秒の観測済み範囲を示す。元のM6の姿は別に選べます。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:compileM7SceneIntents,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M7_X3_APPEARANCE,{label:'折り重なる大地（M7 X3）',detail:'5秒の音色の移り変わりから、傾いた層板や立ち上がる塔が生まれます。折り層は表示だけで、以前の地面と着地位置は変更しません。条件を確認できない場所には描きません。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:(w,o)=>{const out=compileM7SceneIntents(w,o);out.m7SheetVersion=M7_SHEETS_VERSION;return out},terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M7_X5_APPEARANCE,{label:'音で育つ新しい景色（M7 X5）',detail:'音色の移り変わり、同じ帯域の相対共変動、時間包絡などを使って、柱列・洞門・膜・結晶・空の粒群、棚や縁のある地形を育てる研究造形。折り層の塔も残します。条件の揃った観測だけから形を作り、歩ける大地・観測・原音は変更しません。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:compileM7X5SceneIntents,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M7_R1_APPEARANCE,{label:'音で育つ新しい景色（M7 R1）',detail:'M7 X5を保全した修正版。成立前の新構造は元の個体の形を保ち、音を重ねた観測世界を豊かに残します。観測・原音・既存配置は不変。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:compileM7R1SceneIntents,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M7_R2A_APPEARANCE,{label:'重なる大地（M7 R2a）',detail:'5秒の隣接する音から、実際に重なる5枚の板と隙間を育てます。床に埋まらない範囲で表示高を求め、ぶつかる層は位置と理由を観測の記録に残します。歩く地面と原音は変わりません。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:compileM7R2ASceneIntents,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M7_R2B_APPEARANCE,{label:'重なる大地と棚（M7 R2b）',detail:'地層に加え、層の個体には観測された帯域の相対共変動から実際にずれた棚と支柱を育てます。支持を証明できない個体は元の形を保ちます。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:compileM7R2BSceneIntents,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M7_R2C_APPEARANCE,{label:'地面に沿う織り層（M7 R2c）',detail:'合成地面に沿う縁と棚、水平で閉じた水盤を区別します。確認された主造形と付属の特徴を分けて数えます。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:compileM7R2CSceneIntents,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}],
 [M7_R3_APPEARANCE,{label:'音の織り壁（M7 R3）',detail:'一秒内の方向の連続と反転の独立観測から、成立した棚の支柱を折り壁へ。支持・寸法を保てない形は元の棚を維持します。',projectionVersion:PROJECTION_VERSION,attach:(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o)),compileIntent:compileM7R3SceneIntents,terrain:buildTerrainMosaic,atmosphere:buildAtmosphereMosaic,objects:buildObjectsMosaic,phenomena:buildPhenomenaMosaic,sphere:buildWorldriumMosaic}]
]);
// Preserve the saved recipe pipeline; compile its detached presentation only after it completes.
for(const pipeline of appearanceRegistry.values()){const attach=pipeline.attach,compile=pipeline.compileIntent??compileSceneIntents;pipeline.attach=(world,options)=>compile(attach(world,options),options);}
const attachGrainIntents=world=>compileSceneIntents(attachGrainRecipes(world));
const storeOptions={appearanceRegistry,currentAppearanceVersion:M7_R3_APPEARANCE};
let appearanceVersion=M7_R3_APPEARANCE,appearanceMigrations=[],archiveMeta=null;
const microCache=new Map(),MAX_MICRO_CACHE=MICRO_CACHE_LIMIT;
let m6MicroCpuAtlas=null;
let microWorldState=null,microJob=null,microSerial=0,microView=null,microSelected=null,microError=null,microRankLens='texture-detail',microAudio=false;
let comparisonLens='texture',comparisonResult=null,comparisonRecords=null,comparisonInput=null;
const m8View={active:false,lens:'texture-detail',anchor:null,stack:[],journey:[],previous:null,current:null,startedAt:0,cache:new Map(),input:null,hiddenKey:'',moving:false,resumeTraversal:false,worldAtPause:null,latestPath:null};
let m8EarPanel=null,m8EarPlayer=null;
let m8BridgeTrace=null,m8BridgeFailure=null,m8PanelToken=0,m8ShortScale=250,m8ChildWorker=null,m8ChildRunning=false,m8ChildDrainTimer=null;const m8ChildQueue=[],m8ChildState=new Map();
let growthRecord=null,growthBefore=null,growthMarks=false,worldById=new Map(),backupBusy=false,recentImportSources=new Set(),nextGrowthScale=null;
let historyStore=null,historyRecord=null,historyIssue=null,historyBusy=false,historyPage=0,historyExportUrl=null,historyQueue=Promise.resolve();
const importSidecarMissing=new Map();
let importSidecarQueue=[],importSidecarRunning=false,activeImportSidecar=null,importSidecarTimer=null,importSidecarStatus=null,revisionCheckTimer=null;
let importSidecarWaiters=[];
function coreMutationPending(){return importSidecarRunning||importSidecarQueue.length>0;}
const runHistory=task=>{const next=historyQueue.then(task,task);historyQueue=next.catch(()=>{});return next;};
let phase=1,animateWorld=false,lastTimeUI=0,m7HoldElapsed=0;
const m7Active=()=>m7Family(appearanceVersion)&&worldScale===1000;
function resetM7Time(){phase=1;animateWorld=false;m7HoldElapsed=0;frameGovernor.invalidate();}
const MAX_PROJECT_FRAGMENTS=360, MAX_SCORE=720, MAX_PROJECT_BYTES=300*1024*1024;
let hiddenSourceHashes=new Set(),score=[],projectRevision=0,storageMode='checking',metaBusy=false,scoreState={playing:false,pending:false,index:-1,id:null,elapsed:0,duration:0,error:null},scoreFollow=true,scoreMuted=false,preScoreMotion=null;
const scoreAudio=$('scoreAudio');
let routeShown=false,routeCache=null,routeKey=null;
let traversalPath=[],traversalPlan=null,traversalShown=false,traversalPanel=null,traversalSavedKey=null;
const traversalOptions=()=>({activeScaleMs:worldScale,hiddenSourceHashes});
const traversalEnabled=()=>!!world&&!demo&&!placementLens&&comparisonLens==='texture'&&!['checking','archive','blocked'].includes(storageMode);
const traversalResolve=id=>{const n=fragmentById(id),a=srcOf(n),t=a&&resolveStoredInterval(a,id);return n&&t?{node:{...n,...t.node,numericOnly:n.numericOnly===true},available:a.file instanceof Blob&&t.node.id===id&&t.node.startFrame===n.startFrame&&t.node.endFrame===n.endFrame}:null;};
function setTraversalShown(on){traversalShown=!!on&&!!traversalPlan;$('traversalCanvas').hidden=!traversalShown;$('traversalOff').hidden=!traversalShown;}
function clearTraversal(){setTraversalShown(false);traversalPath=[];traversalPlan=null;traversalSavedKey=null;}
function setTraversalPath(next){
 if(!traversalEnabled()||busy||metaBusy)throw Error('この地図では関係の道を確認できません。');
 const p=buildTraversalPlan(world,{...traversalOptions(),path:next});
 if(p.status!=='ok')throw Error('確認済みの音色関係だけを選んでね。');
 traversalPath=next.slice();traversalPlan=p;return true;
}
function drawTraversal(){
 if(!traversalShown||!traversalPlan)return;
 if(!traversalEnabled()){clearTraversal();return;}
 drawTraversalRoute($('traversalCanvas'),traversalPlan,id=>{
  const p=renderer?getPos(worldById.get(id)):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(id);
  if(!p||!growthFrontVisible(p,camera,sphereMode,34)||sphereMode==='off'&&view!=='map'&&!growthTerrainVisible(p,camera,terrain))return null;
  return selectedScreenAnchor(id);
 },canvas.clientWidth,canvas.clientHeight,devicePixelRatio);
}
function renderTraversal(){
 if(!traversalEnabled()){body.append(create('p','実録音の元の音色地図で確認された辺だけを辿ります。数値例・別配置・別の比較定規では使いません。'));return;}
 renderRecordedRoute(body,{assets,world,hiddenSources:[...hiddenSourceHashes],selectedSource:selected?.sourceHash});
 if(!traversalPath.length&&selected&&worldById.has(selected.id)){try{setTraversalPath([selected.id]);}catch{}}
 if(!traversalPath.length){body.append(create('p','まず景色の音を一つ選び、そこから関係の道を選んでね。'));return;}
 const anchorWorld=world;
 traversalPanel=mountTraversalPanel(body,world,{...traversalOptions(),path:traversalPath,routeShown:traversalShown,
  score:score.slice(),maxScore:MAX_SCORE,resolve:traversalResolve,scoreWritable:storageMode==='ready'&&!locked(),scoreSaved:traversalSavedKey===JSON.stringify(traversalPath),
  describe:(id,n)=>({name:srcOf(n)?.name||n.sourceName||'元録音'}),
  onPathChange:next=>{if(anchorWorld!==world)throw Error('地図が変わりました。道を選び直してください。');return setTraversalPath(next);},
  onReset:()=>{clearTraversal();openInfo('traversal');},
  onShowRoute:on=>{if(anchorWorld!==world||!traversalEnabled())return;setTraversalShown(on);if(on)info.close();else openInfo('traversal');},
  onAppendScore:async()=>{
    if(anchorWorld!==world||!traversalEnabled()||storageMode!=='ready'||locked())return false;
    const key=JSON.stringify(traversalPath);if(key===traversalSavedKey)return false;
    const next=traversalScoreAppend(score,world,traversalPath,{...traversalOptions(),resolve:traversalResolve,maxScore:MAX_SCORE});
    const saved=await editScore(next);
    if(saved===true&&anchorWorld===world){traversalSavedKey=key;return true;}return false;
  }});
 body.append(panelButton('選んだ景色から別の道を始める',()=>{clearTraversal();openInfo('traversal')},!selected||!worldById.has(selected.id)||busy||metaBusy));
 body.append(panelButton('関係の道を消す',()=>{clearTraversal();info.close()}));
}
let contradictionView=null,contradictionA='texture-detail',contradictionB='shape-envelope';
let captureState={status:'idle'},captureResult=null,captureAdding=false,captureUrl=null,lastCaptureUI=0,captureNotice='',captureDiscardArmed=false,captureImportOutcome=null,captureLiveDiscardArmed=false;
// The next action occupies a just-used control slot. Keep it intentionally
// inactive until a separate press after the result/confirmation has appeared.
const CAPTURE_CHOICE_GUARD_MS=700;
let captureAddAfter=0,captureDiscardAfter=0,captureLiveDiscardAfter=0;
function holdCaptureChoice(){
 const deadline=performance.now()+CAPTURE_CHOICE_GUARD_MS;
 const refresh=()=>{const remaining=deadline-performance.now();if(remaining>0){setTimeout(refresh,Math.ceil(remaining));return;}updateCapturePanel();};
 setTimeout(refresh,CAPTURE_CHOICE_GUARD_MS);
 return deadline;
}
let pendingImport=null,pendingImportBusy=false,pendingImportURL=null;
const liveGarden=createLiveGarden({makeWorker:()=>new Worker(new URL('./live-garden-worker.mjs',import.meta.url),{type:'module'}),onChange:s=>drawLiveGarden($('captureGarden'),s),getClock:()=>localCapture.getPreviewClock()});
const localCapture=createLocalCapture({onAvailability:()=>updateCapturePanel(),onChunk:m=>liveGarden.accept(m),onState:st=>{const changed=st.status!==captureState.status;captureState=st;if(changed&&st.status==='ready')liveGarden.finish(true,{clockVerified:st.previewClockVerified===true});else if(changed&&st.status==='stopping')liveGarden.stopPrediction();else if(changed&&['error','cancelled'].includes(st.status))liveGarden.finish(false);const now=performance.now();if(changed||now-lastCaptureUI>=250){lastCaptureUI=now;updateCapturePanel();}},onResult:r=>{captureResult=r;captureAddAfter=holdCaptureChoice();captureImportOutcome=null;captureLiveDiscardArmed=false;captureNotice=r.metadata.reason==='interrupted'?(({'frame-gap':'録音時刻が途中で飛びました。','channel-change':'マイクのチャンネルが途中で変わりました。','input-lost':'録音入力が途切れました。','invalid-sample':'不正なサンプルが見つかりました。','window-blur':'他の画面に移動しました。','visibility-hidden':'画面が見えなくなりました。','pagehide':'ページを離れました。','track-muted':'マイク入力が一時停止しました。','track-ended':'マイク入力が終了しました。','context-interrupted':'録音処理が中断しました。','processor-error':'録音処理が中断しました。','worklet-error':'録音処理が中断しました。','receiver-error':'音の受信が中断しました。','invalid-chunk':'連続した音として確認できない区間がありました。','input-timeout':'入力が途切れました。','stop-timeout':'終了の確認が間に合いませんでした。','stop-error':'終了処理が中断しました。'}[r.metadata.interruption]||'入力が途中で変化しました。')+'受け取り済みの連続した録音を保持しています。保存または世界へ追加できます。'+(r.metadata.terminalVerified===false?'中断した元の音（由来の詳細は未記録）。':'')):'';captureDiscardArmed=false;captureState={status:'ready',metadata:r.metadata};updateCapturePanel();}});
const fragmentById=id=>fragments.find(n=>n.id===id)||shortData.find(n=>n.id===id);
function scoreTarget(id){const n=fragmentById(id),asset=srcOf(n);return n&&asset?resolveStoredInterval(asset,id):null;}
function routePlan(){
 const activeIndex=scoreState.playing||scoreState.pending?scoreState.index:-1;
 const k=[world,view,sphereMode,score,activeIndex,hiddenSourceHashes,assets,worldScale];
 if(routeKey&&k.every((v,i)=>v===routeKey[i]))return routeCache;
 const canonical=new Map([...fragments,...shortData].map(n=>[n.id,n]));
 routeCache=buildScoreRoutePlan(score,{activeScaleMs:worldScale,hiddenSourceHashes,activeIndex,
  resolve:id=>{const n=canonical.get(id),a=srcOf(n),target=a&&resolveStoredInterval(a,id),placed=worldById.get(id);
   if(!n)return null;const node={...n,...target?.node,sourceName:a?.name||n.sourceName,valid:placed?.valid??n.valid,notComparable:placed?.notComparable??n.notComparable};
   const available=!!target&&a.file instanceof Blob&&target.node.startFrame===n.startFrame&&target.node.endFrame===n.endFrame;
   return {node,available};},
  positionOf:n=>{const actual=worldById.get(n.id);if(!actual?.valid||actual.notComparable)return null;const p=getPos(actual);return p?[p.x,p.y,p.z]:null;}});
 routeKey=k;return routeCache;
}
function toggleRoute(on){routeShown=!!on&&!!score.length;$('scoreRouteCanvas').hidden=!routeShown;$('scoreRouteOff').hidden=!routeShown;if(!routeShown)routeKey=null;}
function drawRoute(){
 if(!routeShown)return;const p=routePlan();drawScoreRoute($('scoreRouteCanvas'),p,id=>{const n=worldById.get(id),pos=renderer?getPos(n):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(id);
   if(!pos||!renderer&&(!growthFrontVisible(pos,camera,sphereMode,34)||sphereMode==='off'&&view!=='map'&&!growthTerrainVisible(pos,camera,terrain)))return null;
   return selectedScreenAnchor(id);
 },canvas.clientWidth,canvas.clientHeight,devicePixelRatio);
}
function visitEvidence(n){
 if(!notesReady||demo||!n||worldScale!==1000)return null;
 const rows=visitEvidenceRows(fragments,notesState),i=rows.findIndex(f=>f.id===n.id);
 if(i<0)return null;return observeArchive(rows[i],rows.slice(0,i)).visitSupport;
}
function appendVisitEvidence(container,n){
 appendRealVisitEvidence(container,n);
 const v=visitEvidence(n);if(!v)return;const card=create('div',null,'info-card'),note=noteFor(notesState,n.sourceHash);
 card.append(create('b','録音機会の記憶（本人確認）'),create('div',note.visitConfirmed?'この録音：本人確認済み':'この録音：未確認'));
 card.append(create('div',v.valid?'各'+v.exposureK+'区間ずつ比較できた録音機会 '+v.comparableVisits+'件 / 近い観測が見つかった '+v.supportingVisits+'件':'比較の支持なし：'+(note.visitConfirmed?'同条件の先行録音機会が不足':'この録音機会の本人確認が未登録')));
 if(v.insufficientVisits?.length)card.append(create('div','4区間未満 '+v.insufficientVisits.length+'機会'));
 if(v.unresolvedGroupingRecords)card.append(create('div','グループ未確認の比較可能先行区間 '+v.unresolvedGroupingRecords));
 card.append(create('p','録音追加順の比較可能な先行区間を各機会で先頭4件ずつ。非表示の層も含む。比較結果は最新のメモ帳（rev '+notesState.revision+'）で再評価した工学的診断。独立再訪・地理・希少性を証明しません。','note'));
 if(!note.visitConfirmed&&srcOf(n))card.append(panelButton('この録音のメモを開く',()=>openRecordingNote(n.sourceHash)));
 container.append(card);
}

const scaleLabel=(s)=>s===1000?'1秒の庭':s+'msの粒の庭';
function selectedTime(n){return n?.shortOnly||n?.scaleMs!=null?n.start?.toFixed(3)+'–'+n.end?.toFixed(3)+'秒':fmtTime(n?.start)+'–'+fmtTime(n?.end);}
function syncFlowerActions(){
 guideWhy.disabled=!selected||inlineCaptureActive();guideWhy.title=selected?'選んだ形の理由を、ワールドガイドで読む':'音のかけらを選んでね。';guidePanel?.playing(playing||pendingPlay,playingSelectionId);
 const n=selected,canListen=!!srcOf(n)&&!!n&&!captureAudioBlocked(),canScore=!!srcOf(n)&&!busy&&!metaBusy&&!coreMutationPending()&&!captureAudioBlocked()&&['ready','ephemeral'].includes(storageMode)&&score.length<MAX_SCORE;
 const activeScore=(scoreState.playing||scoreState.pending)&&scoreState.id;
 const activeId=playingSelectionId??(activeScore?scoreState.id:null),activeLabel=playingSelectionLabel??(activeScore?'譜面・'+m8Describe(scoreState.id):null);
 updateFlowerActions(flowerUI,{selectedId:n?.id??null,playingId:activeId,playingLabel:activeLabel,playingPending:pendingPlay||scoreState.pending,canListen,canCompare:!!n&&!captureAudioBlocked()&&storageMode!=='archive',canScore,listenReason:captureAudioBlocked()?'録音中は試聴できません。':!srcOf(n)?'音声のない見本または元録音が未確認です。':null,compareReason:captureAudioBlocked()?'録音中は比較できません。':null,scoreReason:score.length>=MAX_SCORE?'譜面の上限に達しました。':storageMode==='blocked'?'保存状態を確認してから追加してね。':busy||metaBusy||coreMutationPending()?'現在の観測・保存の終了を待ってね。':!srcOf(n)?'元の録音がありません。':null});
}
function updateProjectBadge(){
 refreshGuide();
 if(routeShown&&!score.length)toggleRoute(false);if(traversalPath.length&&!traversalEnabled())clearTraversal();$('contradictionOff').hidden=!contradictionView;$('rootsOff').hidden=!rootsEnabled;
 $('layersCount').textContent='録音の層 '+(demo?0:assets.size);$('scoreCount').textContent=(scoreState.playing||scoreState.pending?(scoreMuted?'無音譜面 ':'譜面 ')+(scoreState.index+1)+' / ':'原音の譜面 ')+score.length;
 const recoveryBtn=$('recoveryBackupBtn');if(recoveryBtn){recoveryBtn.hidden=!(storageMode==='blocked'&&committedCoreSnapshot);recoveryBtn.disabled=busy||metaBusy||backupBusy;if(storageMode==='blocked'&&committedCoreSnapshot)$('sourceTag').textContent='照合済み '+committedCoreSnapshot.assets.length+'件 · 表示・最新版の確認が必要';}
 $('saveState').textContent=storageMode==='checking'?'保存領域を確認中…':storageMode==='ready'?demo?'端末保存が有効（最初の録音から）':'端末内に保存済み · '+(assets.size-hiddenSourceHashes.size)+'/'+assets.size+'層を表示':storageMode==='ephemeral'?'保存できない端末：一時モード':storageMode==='archive'?'未対応の造形・投影版を保全中。しおりの書出しのみ可。':committedCoreSnapshot?'照合済みの保存版あり · 書込停止・しおりで保全':'保存済み世界の読み込みに問題があります。書込停止';
 const pendingButton=$('importRecoveryBtn');if(pendingButton){pendingButton.hidden=!pendingImport;pendingButton.disabled=pendingImportBusy||busy||metaBusy;}
 if(pendingImport)$('saveState').textContent=importOutcomeNotice(pendingImport.outcome,{held:true});
 if(coreMutationPending())$('saveState').textContent+=importSidecarStatus?.status==='missing'?' · 派生記録の終了未確認（読み直しで確認）':' · 派生記録確認中（録音の追加・編集は待機）';
 $('importBtn').disabled=coreMutationPending()||busy||metaBusy||storageMode==='checking'||storageMode==='blocked'||storageMode==='archive';
 $('pendingCaptureBtn').hidden=!captureResult;$('pendingCaptureBtn').disabled=busy||metaBusy||captureAdding;
 for(const id of ['styleBtn','viewBtn','sphereBtn','landingBtn'])$(id).disabled=busy||metaBusy||['checking','blocked','archive'].includes(storageMode)||(id==='styleBtn'&&coreMutationPending());
 $('addScoreBtn').disabled=coreMutationPending()||!srcOf(selected)||busy||metaBusy||score.length>=MAX_SCORE;
 $('microBtn').disabled=!srcOf(selected)||!!selected?.shortOnly||busy||metaBusy||storageMode==='archive';
 $('lodOff').hidden=!lodEnabled;$('microOverlayOff').hidden=!microWorldState; $('macroOverlayOff').hidden=!macroScale&&!macroAccentScale;$('placementBack').hidden=!placementLens;$('placementBack').disabled=busy||metaBusy;$('lensBtn').disabled=coreMutationPending()||!!placementLens||busy||metaBusy;$('stereoOverlayOff').hidden=!stereoOverlay;
 $('backupBtn').disabled=busy||metaBusy||backupBusy||storageMode==='checking';
 $('worldListenBtn').disabled=busy||metaBusy||['checking','archive','blocked'].includes(storageMode);
 $('grainBtn').disabled=coreMutationPending()||busy||metaBusy||storageMode==='archive'||storageMode==='checking'||storageMode==='blocked';$('grainBtn').dataset.active=String(worldScale!==1000);$('grainBtn').textContent='音の細かさ：'+(worldScale===1000?'1秒':worldScale+'ms')+' · 粒 '+shortData.filter(n=>n.scaleMs===(worldScale===1000?50:worldScale)).length;
 $('compareBtn').disabled=busy||metaBusy||storageMode==='archive';$('compareBtn').dataset.active=String(comparisonLens!=='texture');$('compareBtn').textContent=placementLens?'別配置の定規':comparisonLens==='texture'?'音を比べる':'定規：'+(comparisonDefinition()?.label||'別');
 $('appearanceBtn').disabled=coreMutationPending()||worldScale!==1000||busy||metaBusy||storageMode==='archive'||storageMode==='blocked'||storageMode==='checking';$('appearanceBtn').textContent='造形版：'+(worldScale!==1000?'粒の庭':appearanceRegistry.get(appearanceVersion)?.label||'未対応');$('appearanceBtn').dataset.rich=String(m6Family(appearanceVersion)||appearanceVersion===APPEARANCE_VERSION);$('mosaicIntroBtn').hidden=m6Family(appearanceVersion)||appearanceVersion===SWIRL_APPEARANCE||worldScale!==1000||storageMode==='archive'||storageMode==='blocked';$('mosaicIntroBtn').disabled=coreMutationPending()||busy||metaBusy||storageMode==='checking';updateGrowthBadge();if(selected&&typeof refreshM8Quick==='function')refreshM8Quick();syncFlowerActions();updateViewHistoryUI();$('playBtn').disabled=!srcOf(selected)||captureAudioBlocked();$('worldSynthToggle').disabled=captureAudioBlocked();inlineCapture?.refreshGate();if(typeof autoStrollGuard==='function')autoStrollGuard();if(typeof syncAutoStrollUI==='function')syncAutoStrollUI();
}
// M7's local observation prefix and the source-score cue are different clocks.
function completeM7ScoreView(){
 phase=1;m7HoldElapsed=0;animateWorld=false;
 // onCue is synchronous, before the next RAF. Publish completed anchors now,
 // including the flat anchor map used by CPU sphere and view following.
 objects?.userData.update?.(phase,false);
 worldrium?.userData.update?.(phase);
 frameGovernor.invalidate();
}
function restoreMotion(){
 if(preScoreMotion===null)return;
 const previous=preScoreMotion;preScoreMotion=null;animateWorld=previous.animate;
 if(m7Active()){
  if(previous.m7&&previous.appearance===appearanceVersion&&previous.scale===worldScale){
   phase=previous.phase;m7HoldElapsed=previous.hold;
  }else resetM7Time();
  objects?.userData.update?.(phase,false);worldrium?.userData.update?.(phase);
  frameGovernor.invalidate();
 }
 syncTimeUI();
}
function stopScore(){if(scoreState.playing||scoreState.pending)scorePlayer.stop();}
const scorePlayer=createScorePlayer({audio:scoreAudio,resolve:scoreTarget,onState(st){
 const was=scoreState.playing||scoreState.pending;scoreState=st;
 if(st.playing||st.pending){
  animateWorld=false;
  if(m7Active()){if(phase!==1)completeM7ScoreView();}
  else {const n=worldById.get(st.id);if(n?.valid&&!n.notComparable)phase=st.duration>0?clamp(st.elapsed/st.duration,0,1):0;}
 }else if(was||preScoreMotion!==null)restoreMotion();
 $('scoreStopQuick').hidden=!(st.playing||st.pending);
 for(const t of document.querySelectorAll('.score-tile'))t.dataset.playing=String(Number(t.dataset.scoreIndex)===st.index&&(st.playing||st.pending));
 const el=$('scoreStatus');if(el)el.textContent=st.error||((st.playing||st.pending)?('再生中 '+(st.index+1)+' / '+score.length+' · '+st.elapsed.toFixed(2)+'秒'):('待機中 · '+score.length+'区間'));
 const start=$('scoreStart');if(start)start.disabled=!score.length||st.playing||st.pending;
 const stop=$('scoreStop');if(stop)stop.disabled=!(st.playing||st.pending);
 if(st.error){restoreMotion();toast(st.error);}
 $('scoreCount').textContent=(st.playing||st.pending?(scoreMuted?'無音譜面 ':'譜面 ')+(st.index+1)+' / ':'原音の譜面 ')+score.length;syncFlowerActions();
},onCue(id){
 const n=worldById.get(id);
 if(selected?.id!==n?.id)closeMicroWorld();selected=n||null;renderSelected();refreshSelectionMarkers();if(n){if($('toast').textContent==='再生中の音は非表示の層、または別尺度の庭にあります。')$('toast').hidden=true;if(scoreFollow&&n.valid&&!n.notComparable){const context=navigationContext();if(context&&(!scoreAutoPose||scoreAutoPose.context!==context||modeOf(scoreAutoPose.pose)!==modeOf(viewState())))scoreAutoPose={context,pose:viewState()};visitNode(n);}}
 else if(!n)toast('再生中の音は非表示の層、または別尺度の庭にあります。');
},onEnd(){restoreMotion();toast('世界の譜面を最後まで聴きました。');}});
function metaFor({cals=calByLens,shortCals=shortCalibrationByScale,scale=worldScale,grainRows=shortData,order=[...assets.keys()],hidden=hiddenSourceHashes,entries=score}={}){
 return {...(grainRows.length?{shortLedgerVersion:SHORT_LEDGER_VERSION}:{}),shortCalibrationByScale:shortCals,worldScale:scale,version:'soundrium-ledger-v1',revision:projectRevision+1,assetOrder:order,calibrationByDomain:cals,hiddenSourceHashes:[...hidden],score:entries.slice(),view:placementLens&&placementBeforeView?placementBeforeView.view:view,style,lens,sphereMode:placementLens&&placementBeforeView?placementBeforeView.sphereMode:sphereMode,appearanceVersion,appearanceMigrations:appearanceMigrations.slice(),projectionVersion:PROJECTION_VERSION};
}
// Durable core is kept independent of the partially adopted render scene.
let committedCoreSnapshot=null;
function rememberCommittedCore(meta,rows=[...assets.values()]){
 committedCoreSnapshot={meta:structuredClone(meta),assets:rows.slice()};
}
const adoptionStartedWorlds=new WeakSet();
function releaseUnadopted(prepared){if(prepared&&!adoptionStartedWorlds.has(prepared))prepared.groups.forEach(dispose);}
function blockStorageFailure(e){if(['conflict','corrupt','write-uncertain','nonempty','read-timeout','blocked'].includes(e?.code))storageMode='blocked';}
function adoptionFailure(e,prepared,revisionBefore=null){
 releaseUnadopted(prepared);
 if((prepared&&adoptionStartedWorlds.has(prepared))||(revisionBefore!==null&&projectRevision!==revisionBefore)){
  storageMode='blocked';setStatus('表示更新に失敗しました。元録音を保管し、再読み込みで保存済み世界を確認してください。');return true;
 }
 blockStorageFailure(e);return false;
}
async function persistMeta(m){if(coreMutationPending())throw Error('追加した音の派生記録を確認中です。しばらくお待ちください。');if(storageMode==='ready'){try{await saveMeta(m,storeOptions);}catch(e){blockStorageFailure(e);throw e;}projectRevision=m.revision;rememberCommittedCore(m)}else if(storageMode!=='ephemeral')throw Error('保存済み世界の確認が必要です。');}
function fragmentRecords(asset){return asset.analysis.fragments.map(f=>({...f,sourceHash:asset.hash,sourceName:asset.name,numericOnly:false}));}

const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
const regionRoot=new THREE.Group();scene.add(regionRoot);
const growthMarkerGroup=createGrowthMarkers(),microWorldLayer=createMicroWorldLayer(),m6MicroSurfaceLayer=createM6MicroSurfaceLayer(),macroLayer=createMacroLayer();regionRoot.add(growthMarkerGroup,microWorldLayer,m6MicroSurfaceLayer,macroLayer);
scene.add(new THREE.HemisphereLight(0xfff8df,0x718e85,2.0));
const sun=new THREE.DirectionalLight(0xfff4c8,2.05);sun.position.set(-20,27,17);scene.add(sun);
const rim=new THREE.DirectionalLight(0xd5e5fc,.36);rim.position.set(15,5,-12);scene.add(rim);
scene.fog=new THREE.FogExp2('#d3e0cc',.010);
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3400)}
function setStatus(t){$('statusText').textContent=t;}
const dispose=createSceneDisposer(scene);
function showProjectionWarning(text,key="renderer"){
 if(text)projectionIssues.set(key,text);else projectionIssues.delete(key);
 if(!projectionWarning&&!projectionIssues.size)return;
 if(!projectionWarning){
  projectionWarning=document.createElement('div');projectionWarning.setAttribute('role','status');
  projectionWarning.style.cssText='position:absolute;z-index:12;top:12%;left:50%;transform:translateX(-50%);max-width:min(80%,460px);padding:8px 12px;border-radius:10px;color:#2f4a41;background:#fff5d8ec;font-size:13px;pointer-events:none;text-align:center';
  $('stage').append(projectionWarning);
 }
 projectionWarning.textContent=[...projectionIssues.values()].join(" / ");projectionWarning.hidden=!projectionIssues.size;
}
function enableCpuProjection(){
 if(cpu&&sphereCPU)return true;
 let layer=null;
 try{
  layer=document.createElement('canvas');layer.id='cpuCanvas';layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  const nextCPU=createCpuRenderer(layer),nextSphere=createSphereCpuRenderer(layer);
  const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
  nextCPU.resize(w,h);nextSphere.resize(w,h);
  $('stage').insertBefore(layer,canvas);canvas.style.position='relative';canvas.style.opacity='0';
  cpuLayer=layer;cpu=nextCPU;sphereCPU=nextSphere;$('fallback').hidden=true;renderDirty.reset();frameGovernor.invalidate();return true;
 }catch(error){layer?.remove();console.warn('Projection unavailable',error);return false;}
}
function haltVisualRendering(error){
 renderingHalted=true;console.error('World presentation paused',error);if(storageMode==='ready'){storageMode='blocked';try{updateProjectBadge();}catch{}}
 $('fallback').textContent='描画を停止しました。観測・録音・譜面の保存処理には変更を加えていません。観測室で確認できる場合はご利用ください。必要なら、保存状態を確かめてからページを開き直してください。';
 $('fallback').hidden=false;showProjectionWarning('描画停止中 · 保存データは初期化しません');
}
function switchToCpuProjection(error){
 if(renderingHalted)return;
 console.warn('WebGL stopped; use existing world projection',error);
 const previous=renderer;renderer=null;
 try{previous?.dispose();}catch(disposeError){console.warn('WebGL cleanup failed',disposeError);}
 if(!enableCpuProjection()){haltVisualRendering(error);return;}
 showProjectionWarning('3D描画が停止したため軽量表示に切り替えました。観測・録音・譜面はそのままです。');
 // No rebuild, navigation reset, save, or storage initialization. CPU reads
 // the same current world/terrain/observation plans.
}
function makeRenderer(){
 try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;renderer.setClearColor('#bfd6c8');}
 catch(e){switchToCpuProjection(e);}
}
canvas.addEventListener('webglcontextlost',event=>{
 event.preventDefault();
 if(renderer)switchToCpuProjection(Error('WebGL context lost'));
});
function resize(){clearWorldviewFrame();frameGovernor.invalidate();const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();if(renderer)try{renderer.setSize(w,h,false)}catch(error){switchToCpuProjection(error);}try{if(cpu)cpu.resize(w,h);if(sphereCPU)sphereCPU.resize(w,h);}catch(error){haltVisualRendering(error);}if(sphereMode!=='off')sphereCameraPose(camera,sphereMode,sphereControls,terrain)}
function lookAt(p,target){camera.position.copy(p);const d=target.clone().sub(p).normalize();yaw=Math.atan2(-d.x,-d.z);pitch=Math.asin(clamp(d.y,-1,1));camera.rotation.set(pitch,yaw,0,'YXZ');}
function presetCamera(v){
 view=v;
 camera.up.set(0,1,0);camera.far=160;camera.updateProjectionMatrix();
 if(v==='walk'){footCamera=false;lookAt(new THREE.Vector3(13,8.5,41),new THREE.Vector3(0,3,0));}
 else if(v==='bird'){footCamera=false;lookAt(new THREE.Vector3(24,49,61),new THREE.Vector3(0,2,0));}
 else {footCamera=false;lookAt(new THREE.Vector3(44,27,49),new THREE.Vector3(0,0,0));}
 camera.updateMatrixWorld(true);
}
function preset(v){presetCamera(v);updateView();}
function updateView(){
 renderDirty.reset();frameGovernor.invalidate();clearWorldviewFrame();
 const sphere=sphereMode!=='off',showMap=view==='map'&&!sphere;
 if(terrain)terrain.visible=!sphere&&!showMap;if(atmosphere)atmosphere.visible=!sphere&&!showMap;if(objects)objects.visible=!sphere&&!showMap;if(phenomena)phenomena.visible=!sphere&&!showMap;if(mapGroup)mapGroup.visible=showMap;
 if(worldrium){worldrium.visible=sphere;if(sphere)worldrium.userData.mode(sphereMode);}
 scene.fog.density=sphere?0:.010;scene.background=sphere?new THREE.Color(sphereMode==='outside'?(style==='abstract'?'#252843':'#183342'):(style==='abstract'?'#9c9ec3':'#91bcb2')):null;
 $('sphereBtn').querySelector('span').textContent=sphereMode==='outside'?'球内へ':sphereMode==='inside'?'球から出る':'世界球';
 $('sphereBtn').setAttribute('aria-label',sphereMode==='off'?'世界球を外から見る':sphereMode==='outside'?'世界球の内側へ':'球内から球外に戻る');
 document.documentElement.dataset.sphere=sphereMode;
 $('viewBtn').querySelector('span').textContent='散歩';
 syncExploreUI();
 $('zoneIndicator').innerHTML=sphereMode==='outside'?'<span>世界球・外から</span><small>球を回して、降り立つ場所を探す</small>':sphereMode==='inside'?'<span>世界球・散歩</span><small>球の内側を歩く</small>':view==='map'?'<span>音の地図・観測座標</span><small>音の関係を点で眺める</small>':view==='bird'?'<span>庭・上から</span><small>世界全体を見渡す</small>':'<span>庭・散歩</span><small>空・大地・境界</small>';
 if(placementLens)$('zoneIndicator').innerHTML='<span>一時の別配置</span><small>'+placementLabel(placementLens)+' · 元の音色地図は保持</small>';if(marker)marker.visible=false;if(selected)refreshSelectionMarkers();refreshMacroAccent();refreshStereoWorld();refreshGroundCover();refreshSkyWeave();refreshLandforms();refreshM7Sheets();refreshRoots();syncClusterBadge();updateViewHistoryUI();
}
function setSphereMode(next,reset=true){
 clearLandingReturn();cancelLanding();sphereMode=next;pointerMap.clear();pressed.clear();keys.clear();
 if(next==='off'){camera.fov=64;preset(view);return;}
 if(reset){camera.fov=next==='outside'?49:70;sphereControls.zoom=1;if(next==='inside'){
   sphereControls.heading=1.50;sphereControls.pitch=.42;
   const ground=world.nodes.filter(n=>n.valid&&!n.notComparable&&n.zone!=='sky');
   // Stable max using one exact score per candidate; old stable sort selected the first tie.
   let first=selected&&!selected.notComparable?selected:null,best=-Infinity;if(!first){for(const n of ground){const v=ground.reduce((a,m)=>a+(m!==n&&Math.hypot(n.x-m.x,n.z-m.z)<11?1:0),0)+(visualRecipe(n)?.family==='swirl'?2:0);if(v>best){best=v;first=n;}}first??=world.nodes.find(n=>n.valid&&!n.notComparable);}
   if(first){focusSphere(first);updateView();return;}
 }}sphereCameraPose(camera,next,sphereControls,terrain);updateView();
}
function focusSphere(n){
 const frame=sphereFrame(n.x,n.z);
 if(sphereMode==='outside'){sphereControls.lon=frame.lon;sphereControls.lat=clamp(frame.lat,-1.39,1.39);sphereCameraPose(camera,sphereMode,sphereControls,terrain);}
 else {
  sphereControls.lon=wrapLon(frame.lon-.16);sphereControls.lat=clamp(frame.lat-.14,-1.42,1.42);
  sphereCameraPose(camera,sphereMode,sphereControls,terrain);
  const p=getPos(n);if(!p)return;const f=sphereFrame(sphereControls.lon*MAP_EXTENT/Math.PI,sphereControls.lat*2*MAP_EXTENT/Math.PI),d=p.clone().sub(camera.position).normalize();
  sphereControls.pitch=clamp(Math.asin(d.dot(f.inward)),-1.35,1.35);sphereControls.heading=Math.atan2(d.dot(f.east),d.dot(f.north));
  sphereCameraPose(camera,sphereMode,sphereControls,terrain);
 }
}
const wrapLon=x=>((x+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
function buildMap(w){
 const g=new THREE.Group();g.name='measured feature projection view';
 const grid=new THREE.GridHelper(76,12,'#8ba4a3','#aebfbc');grid.position.y=0;g.add(grid);
 const valid=w.nodes.filter(n=>!n.notComparable&&n.valid);
 const ge=new THREE.SphereGeometry(.58,10,7),mat=new THREE.MeshBasicMaterial({color:0xffffff});
 const m=new THREE.InstancedMesh(ge,mat,valid.length),tmp=new THREE.Object3D();
 valid.forEach((n,i)=>{tmp.position.set(n.x,n.y,n.z);tmp.updateMatrix();m.setMatrixAt(i,tmp.matrix);m.setColorAt(i,new THREE.Color(n.zone==='sky'?'#f3d199':n.zone==='ground'?'#8eb4a1':'#b6b1d4'))});
 m.userData={nodeIds:valid.map(n=>n.id),selectable:true};m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;g.add(m);
 const lookup=new Map(valid.map(n=>[n.id,n])),pos=[];
 // A capped rendering subset, not a capped observation graph.
 const lines=w.edges.slice().sort((a,b)=>a.d-b.d).slice(0,180);
 for(const e of lines){const a=lookup.get(e.a),b=lookup.get(e.b);if(a&&b)pos.push(a.x,a.y,a.z,b.x,b.y,b.z)}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.add(new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:'#6c9a9a',transparent:true,opacity:.42})));
 const lineGeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,-12,0),new THREE.Vector3(0,12,0)]);
 g.add(new THREE.Line(lineGeo,new THREE.LineBasicMaterial({color:0xa88ab2,transparent:true,opacity:.6})));
 return g;
}
const placementLabel=id=>({'shape-envelope':'包絡で並べる','morphology-hpr':'H/P/Rで並べる','motion-tv':'帯域の変化量で並べる','level-rms':'音量で並べる','recurrence-rate':'再帰率で並べる','recurrence-rqa3':'再帰構造で並べる','prediction-errors':'予測からの外れで並べる','composite':'重みで並べる'}[id]||'音色で並べる');
function placementRows(rows){if(placementInput!==rows){placementInput=rows;placementRecordsCache=structureComparisonRecords(rows)}return placementRecordsCache;}
// Complete macro observations are compiled on original source rows and
// transferred only as detached M6 presentation Intent. No observer, source,
// graph or calibration is edited. Unknown extent never fills partial windows.
function attachMacroWorld(w,rows,sourceAssets=[...assets.values()],acousticWorld=w){
 if(!w?.nodes?.some(n=>visualRecipe(n)?.m6))return w;
 const metadata=new Map(sourceAssets.map(a=>[a.hash,{hash:a.hash,sourceRate:a.analysis.sampleRate,frameCount:a.analysis.frameCount}]));
 const ledger=compileMacroObservations(rows,{structureTimeline:structureTimeline(rows),sourceMetadataByHash:metadata});
 const plan=compileM6MacroLandscape(w,ledger,{allFragments:rows,acousticWorld});
 w.m6MacroPlan=plan;
 if(w.m7SheetVersion===M7_SHEETS_VERSION)w.m7SheetWitnesses=compileM8SheetWitnesses(w,ledger,{allFragments:rows});
 if(w.m7X5Version===M7_X5_VERSION)w.m7X5RegionWitnesses=compileM7X5RegionWitnesses(w,ledger,{allFragments:rows});
 for(const n of w.nodes){const m=visualRecipe(n)?.m6;if(m)m.macro=macroSceneIntentFor(plan,n.id);}
 return w;
}
function* prepareWorldSteps(nextFragments,nextCal,nextLens=lens,nextStyle=style,hidden=hiddenSourceHashes,nextAppearance=appearanceVersion,opts={}){
 const scale=opts.scale??worldScale,rows=opts.rows??shortData,priorShort=opts.shortCals??shortCalibrationByScale;
 let base,cals,shortCals,activeShort,ledger;
 if(opts.numericBase){
  ({base,cals,shortCals,activeShort,ledger}=opts.numericBase);
  yield {stage:opts.numericBase.artReady?"art-worker":"base-worker",label:opts.numericBase.artReady?"音の定規・形と地層の準備が完了しました":"音の定規と粒の準備が完了しました"};
 }else{
  ({world:base,calibrationByDomain:cals}=compileLayeredWorld(nextFragments,{lens:nextLens,calibrationByDomain:nextCal,hiddenSourceHashes:[...hidden],seed:177}));
  yield {stage:"base",label:"音の定規を整えています"};
  shortCals=priorShort;activeShort=null;ledger=[];
  for(const ms of [50,250]){
   const r=compileShortWorld(rows,{scaleMs:ms,lens:nextLens,calibrationByScale:shortCals,hiddenSourceHashes:[...hidden],compileLayeredWorld,multiscaleDistance,seed:177});
   shortCals=r.calibrationByScale;if(scale===ms)activeShort=r;ledger=r.ledger;
   yield {stage:"short-"+ms,label:ms+"msの粒を整えています"};
  }
 }
 const pipeline=scale===1000?appearanceRegistry.get(nextAppearance):GRAIN_PIPELINE;if(!pipeline)throw Error('未対応の造形版です。');
 const chosenPlacement=scale===1000?(Object.hasOwn(opts,'placement')?opts.placement:placementLens):null;
 const chosenWeights=chosenPlacement==='composite'?canonicalWeights(opts.compositeWeights??compositeWeights):null;
 const chosenKey=chosenPlacement?placementKey(chosenPlacement,chosenWeights??compositeWeights):null;
 let next,art,placementCal=null,growthBase=null;
 if(chosenPlacement){
   growthBase=pipeline.attach(base,{allFragments:nextFragments});annotateStructure(growthBase,nextFragments);attachMacroWorld(growthBase,nextFragments,opts.sourceAssets);
   yield {stage:"origin-art",label:"元の世界の形を準備しています"};
   const placementCalInput=Object.hasOwn(opts,'placementCal')?opts.placementCal:placementCals.get(chosenKey)||{};
   const r=chosenPlacement==='composite'?compileCompositeLens(nextFragments,{weights:chosenWeights,calibrationByDomain:placementCalInput,hiddenSourceHashes:[...hidden],textureNodes:base.nodes}):compilePlacementLens(placementRows(nextFragments),{lens:chosenPlacement,calibrationByDomain:placementCalInput,hiddenSourceHashes:[...hidden],comparisonVector,structureVector,textureNodes:base.nodes});
   next=r.world;placementCal=r.calibrationByDomain;
   yield {stage:"placement",label:"別の定規の位置を整えています"};
   // A measured position under the alternate lens does not establish a
   // Texture-based landform. Coordinates remain available in the point map.
   art={...next,nodes:next.nodes.filter(n=>n.textureValid!==false)};
   pipeline.attach(art,{allFragments:nextFragments});annotateStructure(art,nextFragments);attachMacroWorld(art,nextFragments,opts.sourceAssets,growthBase);
   const artById=new Map(art.nodes.map(n=>[n.id,n]));next.nodes=next.nodes.map(n=>artById.get(n.id)||{...n,visualUnsupported:true});
   // The visual art subset alone authorizes scene projections. Non-art rows retain a null Intent.
   for(const n of next.nodes)if(n.visualUnsupported)compileSceneIntents({nodes:[n]});
   next.sceneStats=art.sceneStats;next.structureStats=art.structureStats;next.m6MacroPlan=art.m6MacroPlan;
 }else if(opts.numericBase?.artReady){
  if(scale!==1000||opts.numericBase.artProtocol!==WORLD_ART_PROTOCOL||opts.numericBase.artAppearance!==nextAppearance)throw Error('候補景色の造形版が一致しません。');
  next=art=growthBase=base;
 }else{next=scale===1000?pipeline.attach(base,{allFragments:nextFragments}):attachGrainIntents(activeShort.world);if(scale===1000){annotateStructure(next,nextFragments);attachMacroWorld(next,nextFragments,opts.sourceAssets);}art=next;growthBase=next;}
 yield {stage:"art",label:"形と地層を準備しています"};
 const groups=[];let complete=false;
 try{
  if(renderer||cpu){
   groups.push(pipeline.terrain(art,nextStyle));yield {stage:"terrain",label:"新しい大地を組み立てています"};
   groups.push(pipeline.atmosphere(art,nextStyle));yield {stage:"atmosphere",label:"新しい空を組み立てています"};
   const preparedObjects=pipeline.objects===buildObjectsMosaic?(yield* buildObjectsMosaicSteps(art,groups[0],nextStyle)):pipeline.objects(art,groups[0],nextStyle);
   groups.push(preparedObjects);yield {stage:"objects",label:"花や木を組み立てています"};
   groups.push(buildMap(next));yield {stage:"map",label:"観測地図を組み立てています"};
   groups.push(pipeline.phenomena(art,groups[0],nextStyle));yield {stage:"phenomena",label:"光や現象を組み立てています"};
   if(renderer){groups.push(pipeline.sphere(art,groups[0],nextStyle));yield {stage:"sphere",label:"世界球を組み立てています"};}
  }
  complete=true;
  return {next,art,growthBase,cals,shortCals,scale,ledger,groups,chosenPlacement,placementCal,chosenWeights,chosenKey};
 }finally{if(!complete)groups.forEach(dispose);}
}
function prepareWorld(...args){return exhaustPreparation(prepareWorldSteps(...args));}
// Worker boundary for numerical geometry inputs only. The exact existing
// render construction remains staged on main; old synchronous paths stay intact.
async function prepareNumericalBase({fragments,calibration,rows,shortCals,lens,scale,hiddenSourceHashes,appearance,placement,sourceMetadata},job){
 if(typeof Worker==='undefined')return null;
 const requestBase={fragments,calibration,rows,shortCals,lens,scale,hiddenSourceHashes,seed:177};
 const artWanted=supportsWorldArt({appearance,scale,placement});
 const validWorld=w=>w&&Array.isArray(w.nodes)&&Array.isArray(w.edges)&&Array.isArray(w.allEdges)&&w.stats&&typeof w.stats==='object';
 // One combined numeric+art job on the supported ordinary 1s view; on
 // failure try exact numerical-only, then the old staged main path.
 for(const artJob of artWanted?[true,false]:[false]){
  abortPreparation(job.abort.signal);
  if(importJob!==job)throw Error('観測の世代が変わりました。');
  let worker;
  try{
   worker=new Worker(artJob?'./m10-world-art-worker.mjs':'./m10-world-base-worker.mjs',{type:'module'});
   const payload=artJob?{...requestBase,appearance,placement,sourceMetadata}:requestBase;
   const request=workerRequest(worker,payload,{
    signal:job.abort.signal,decode:m=>m?.error?{kind:'error',error:m.error}:m?.result?{kind:'result',value:m.result}:null
   });
   const result=await request.promise;
   abortPreparation(job.abort.signal);
   if(importJob!==job)throw Error('観測の世代が変わりました。');
   if(!validWorld(result?.base)||!Array.isArray(result.ledger)||(scale===1000?result.activeShort!==null:result.activeShort?.scaleMs!==scale||!validWorld(result.activeShort?.world)))throw Error('数値の準備結果を確認できません。');
   if(artJob){
    const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
    const recipe=result.base.sceneStats,structure=result.base.structureStats;
    const expectedRecipe=['soundrium.world-recipe.m1.2','soundrium.world-recipe.m1.5','soundrium.world-recipe.m1.6-paper-sea'].includes(appearance)?appearance:'soundrium.world-recipe.m2.2-mosaic-v1';
    const validArt=record(recipe)&&recipe.recipeVersion===expectedRecipe&&record(recipe.families)&&record(structure)&&structure.version==='soundrium.structure.v1'&&structure.visualVersion==='soundrium.structure-visual.v1'&&Number.isSafeInteger(structure.total)&&Number.isSafeInteger(structure.visibleNodes)&&structure.visibleNodes>=0&&structure.total>=structure.visibleNodes&&record(structure.all)&&record(structure.visible)&&record(structure.windows);
    if(result.artReady!==true||result.artProtocol!==WORLD_ART_PROTOCOL||result.artAppearance!==appearance||!validArt)throw Error('候補景色の造形版・準備結果を確認できません。');
   }else if(result.artReady||result.base.sceneStats||result.base.structureStats)throw Error('定規の応答に別の候補景色が含まれています。');
   return restoreWorldBasePrototypes(result,{priorShortCals:shortCals});
  }catch(error){
   if(job.abort.signal.aborted||importJob!==job)throw error;
   // Never adopt malformed candidates, never retry an aborted/stale job.
   console.warn(artJob?'M10 art worker unavailable; using numerical-only fallback':'M10 world base worker unavailable; using staged main path',error);
  }
 }
 return null;
}


function commitWorld(prepared,resetCamera=false){
 pendingLandformsAdoption=prepared.landformsCandidate??null;
 try{
 adoptionStartedWorlds.add(prepared);
 clearWorldviewFrame();
 closeMicroWorld();cancelMicro(false);closeDirectBloom();closeRecurrencePair();
 if(m8View.active&&m8View.input!==fragments){m8Close({resume:false});m8View.latestPath=null;}
 clearTraversal();closeContradiction();world=prepared.next;renderWorld=prepared.art||world;lodGroup=null;lodStats=null;growthBaseWorld=prepared.growthBase||world;placementLens=prepared.chosenPlacement||null;if(placementLens==='composite'&&prepared.chosenWeights)compositeWeights={...prepared.chosenWeights};if(placementLens&&prepared.placementCal)rememberPlacementCal(prepared.chosenKey,prepared.placementCal);worldById=new Map(world.nodes.map(n=>[n.id,n]));calByLens=prepared.cals;shortCalibrationByScale=prepared.shortCals;worldScale=prepared.scale;grainLedger=prepared.ledger;
 if(prepared.groups.length){
  // Both generations coexist only within this synchronous adoption task.
  // Register new owners before release, so any shared GPU resources remain live.
  const oldGroups=[terrain,atmosphere,objects,mapGroup,phenomena,worldrium,selectedLinks,marker];
  regionRoot.add(...prepared.groups);selectedLinks=null;marker=null;[terrain,atmosphere,objects,mapGroup,phenomena,worldrium]=prepared.groups;worldrium=worldrium||null;
  oldGroups.forEach(dispose);scene.fog.color.set(style==='garden'?'#d3e0cc':'#c2cce3');
  if(sphereMode!=='off'){sphereCameraPose(camera,sphereMode,sphereControls,terrain);updateView();}else if(resetCamera)preset('walk');else updateView();
 }
 $('groundCount').textContent=world.stats.zones.ground;$('horizonCount').textContent=world.stats.zones.horizon;document.documentElement.dataset.theme=style;
 $('skyCount').textContent=world.stats.zones.sky;$('edgeLabel').textContent=placementLens?'独立順位':'音色関係';$('edgeCount').textContent=placementLens?'別定規':world.stats.nearPairs;
 $('lensBtn').querySelector('span').textContent=lens==='coarse'?'粗い響き':'細かな響き';
 $('styleBtn').querySelector('span').textContent=mixedAppearance(appearanceVersion)&&worldScale===1000?(style==='garden'?'朝の顔料':'宵の顔料'):(style==='garden'?'庭の配色':'光の配色');
 if(selected){selected=world.nodes.find(n=>n.id===selected.id)||null;renderSelected();refreshSelectionMarkers();}refreshMacroState();refreshMacroAccent();refreshStereoWorld();refreshGroundCover();refreshSkyWeave();refreshLandforms();refreshM7Sheets();refreshRoots();updateProjectBadge();
 }finally{pendingLandformsAdoption=null;}
}
function rebuild(resetCamera=false){commitWorld(prepareWorld(fragments,calByLens),resetCamera)}
function getPos(n){if(!n||n.notComparable||!worldById.has(n.id)||n.visualUnsupported&&(sphereMode!=='off'||view!=='map'))return null;if((sphereMode!=='off'||view!=='map')&&usesM7X5LocalReveal(n,visualRecipe(n))&&!m7RevealPhase(phase).revealComplete)return null;if(sphereMode!=='off')return worldrium?.userData.positions.get(n.id)||sphereAnchor(n,terrain,objects?.userData.positions.get(n.id));if(view==='map')return new THREE.Vector3(n.x,n.y,n.z);return objects?.userData.positions.get(n.id)||null}
function stereoRecords(){
 const out=new Map();for(const [hash,c] of stereoCache){if(assets.get(hash)?.analysis!==c.analysis)continue;for(const r of c.result.observations)out.set(r.id,r);}return out;
}
function stereoObs(id){const n=fragmentById(id),a=srcOf(n),cached=a&&stereoCache.get(a.hash);return cached&&a&&cached.analysis===a.analysis?cached.result.observations.find(x=>x.id===id)||null:null;}
function stopStereo(){
 if(!stereoBatch)return;const b=stereoBatch;stereoBatch=null;b.cancelled=true;b.worker?.terminate();b.reject?.(Error('観測中断'));busy=false;updateProjectBadge();if(info.open&&panelKind==='stereo')openInfo('stereo');
}
async function runStereo(onlyHash=null){
 if(busy||metaBusy||demo||storageMode==='archive'||storageMode==='blocked'||typeof Worker==='undefined')return;
 const targets=[...assets.values()].filter(a=>(!onlyHash||a.hash===onlyHash)&&a.analysis.channels===2&&stereoCache.get(a.hash)?.analysis!==a.analysis);
 if(!targets.length){toast('未観測の2チャンネル録音はありません。');return;}
 stopScore();stopAudio();closeMicroWorld();busy=true;stereoIssue=null;const b={id:'stereo-'+(++stereoSerial),cancelled:false,worker:null,reject:null,done:0,total:targets.length};stereoBatch=b;updateProjectBadge();if(info.open)openInfo('stereo');
 try{
  for(const a of targets){if(stereoBatch!==b)break;
   const worker=new Worker('./stereo-worker.mjs',{type:'module'}),jobId=b.id+'-'+b.done;
   const task=workerRequest(worker,{type:'start',jobId,file:a.file,analysis:a.analysis},{accept:m=>m?.jobId===jobId,decode:m=>m.type==='progress'?{kind:'progress',detail:m.detail}:m.type==='result'?{kind:'result',value:m.result}:{kind:'error',error:m.error},onProgress:m=>{const label=$('stereoProgress');if(label)label.textContent='録音 '+(b.done+1)+'/'+b.total+' · '+m.detail.done+'/'+m.detail.total+'区間';}});
   b.worker=worker;b.reject=task.cancel;const result=await task.promise;b.worker=null;b.reject=null;
   if(stereoBatch!==b||assets.get(a.hash)?.analysis!==a.analysis)break;
   if(result.version!==STEREO_VERSION||result.source?.hash!==a.hash||result.manifest?.complete!==true)throw Error('Stereo観測の元録音が一致しません。');
   stereoCache.set(a.hash,{analysis:a.analysis,result});stereoVersion++;refreshStereoWorld();b.done++;
  }
  if(stereoBatch===b)toast('左右チャンネルの観測を終えました。元録音と座標は同じです。');
 }catch(e){if(stereoBatch===b){stereoIssue=e.message||'左右の観測ができませんでした。';toast(stereoIssue);}}
 finally{if(stereoBatch===b){stereoBatch=null;busy=false;updateProjectBadge();if(info.open&&panelKind==='stereo')openInfo('stereo')}}
}
function refreshStereoWorld(){
 const active=stereoOverlay&&world&&terrain&&(sphereMode!=='off'||view!=='map');
 const key=active?[world,terrain,style,sphereMode,stereoVersion]:null;
 if(key&&stereoPlanKey&&key.every((x,i)=>x===stereoPlanKey[i]))return;
 if(stereoLayer){stereoLayer.userData.dispose();stereoLayer.removeFromParent();stereoLayer=null;}stereoPlan=null;stereoPlanKey=key;
 if(!active)return;
 stereoPlan=buildStereoWorldPlan(world,terrain,stereoRecords(),style,sphereMode);if(renderer){stereoLayer=buildStereoWorldLayer(stereoPlan);regionRoot.add(stereoLayer);}
}
function closeStereoOverlay(){stereoOverlay=false;refreshStereoWorld();updateProjectBadge();}
function renderStereo(){
 body.append(create('p','元の2チャンネルのエネルギー比と相互積を別の定規で観測します。左右の葉の幅と結び目は録音チャンネルの関係。音源の方角・距離を推定するものではありません。'));
 body.append(create('p','計測は端末内の原音から実行します。観測を行った録音だけ数値が現れ、再読み込み後は必要なとき再計算できます。原音と音色の地図は変更しません。','note'));
 if(stereoBatch){const p=create('p','観測中…','note');p.id='stereoProgress';body.append(p,panelButton('中断する',stopStereo));return;}
 if(stereoIssue)body.append(create('p',stereoIssue,'note'));
 if(typeof Worker==='undefined'){body.append(create('p','この端末のバックグラウンド観測機能が使えません。','note'));return;}
 const a=srcOf(selected),obs=selected?stereoObs(selected.id):null,fmt=v=>Number.isFinite(v)?v.toFixed(3):'未定義';
 if(a&&a.analysis.channels!==2)body.append(create('p','選択中の録音は'+a.analysis.channels+'ch。2chの関係は未定義です。無音とは違います。','note'));
 if(a&&a.analysis.channels===2&&stereoCache.get(a.hash)?.analysis!==a.analysis)body.append(panelButton('この録音の左右チャンネルを観測',()=>runStereo(a.hash),busy||metaBusy));
 const pending=[...assets.values()].filter(x=>x.analysis.channels===2&&stereoCache.get(x.hash)?.analysis!==x.analysis);
 body.append(panelButton('未観測の2ch録音をまとめて観測（'+pending.length+'）',()=>runStereo(),!pending.length||busy||metaBusy||demo));
 const records=stereoRecords();body.append(create('p','計測済み区間 '+records.size+' · 比較可能 '+[...records.values()].filter(o=>stereoDistance(o,o)===0).length+'。長さ・形式・チャンネル対応が異なるものは比較しません。','note'));
 if(obs){const c=create('div',null,'info-card');c.append(create('b',(a?.name||'録音')+' · '+selectedTime(selected)),create('div',obs.valid?'2ch関係':'未定義：'+obs.reason));
  if(obs.valid){const cv=document.createElement('canvas');cv.width=320;cv.height=180;cv.style.cssText='width:100%;max-width:320px;display:block;margin:auto;background:#f8f6e9;border-radius:14px';const glyph=makeStereoGlyph(obs,{selectedId:obs.id,anchor:{id:obs.id,x:160,y:80,visible:true},viewport:{width:320,height:180},size:60});paintStereoGlyph(cv.getContext('2d'),glyph);c.append(cv,create('div','ch0 RMS '+fmt(obs.rms0)+' / ch1 RMS '+fmt(obs.rms1)),create('div','Balance '+fmt(obs.balance)+' / 相互積比 '+fmt(obs.crossShare)),create('div','相関 '+fmt(obs.correlation)+' ・ Mid '+fmt(obs.midShare)+' / Side '+fmt(obs.sideShare)));
   const rows=[...records.values()].filter(x=>x.id!==obs.id&&x.scaleMs===obs.scaleMs).map(x=>({x,d:stereoDistance(obs,x)})).filter(x=>x.d!==null).sort((a,b)=>a.d-b.d||a.x.id.localeCompare(b.x.id));c.append(create('p','独立Stereo比較 '+rows.length+'件。音色地図の関係線ではありません。','note'));
   for(const {x,d} of rows.slice(0,8)){const target=fragmentById(x.id),asset=assets.get(x.sourceHash);c.append(panelButton((asset?.name||'録音')+' '+selectedTime(target)+' · 距離 '+fmt(d),()=>{info.close();selectNode(x.id,true)},!worldById.has(x.id)||hiddenSourceHashes.has(x.sourceHash)))}
  }else if(obs.reason==='observed silence')c.append(create('p','両チャンネルは実測ゼロ。Stereo距離はありません。'));
  body.append(c);
 }
 if(records.size){body.append(panelButton(stereoOverlay?'● 世界の左右の葉を閉じる':'世界に左右の葉を重ねる',()=>{stereoOverlay=!stereoOverlay;refreshStereoWorld();updateProjectBadge();openInfo('stereo')}));}
 for(const x of assets.values()){const c=create('div',null,'info-card');c.append(create('b',x.name),create('div',x.analysis.channels!==2?x.analysis.channels+'ch・Stereo対象外':stereoCache.get(x.hash)?.analysis===x.analysis?'観測済み':'未観測'));body.append(c);}
}
function projectionClusters(){
 if(clusterCacheWorld!==world){clusterCacheWorld=world;clusterCache=world?clusterProjectedNodes(world.nodes):null;}return clusterCache;
}
function selectedScreenAnchor(id){
 const n=worldById.get(id);if(!n||n.notComparable||!n.valid||!canvas.clientWidth||!canvas.clientHeight)return null;
 const p=renderer?getPos(n):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(id);if(!p?.isVector3)return null;
 camera.updateMatrixWorld(true);
 if(renderer){if(!growthFrontVisible(p,camera,sphereMode,34))return null;if(sphereMode==='off'&&view!=='map'&&!growthTerrainVisible(p,camera,terrain))return null;}
 const q=p.clone().project(camera),d=-p.clone().applyMatrix4(camera.matrixWorldInverse).z;
 if(![q.x,q.y,q.z,d].every(Number.isFinite)||q.z< -1||q.z>1||d<=camera.near||q.x< -1||q.x>1||q.y< -1||q.y>1)return null;
 return {id,x:(q.x+1)*.5*canvas.clientWidth,y:(1-q.y)*.5*canvas.clientHeight,visible:true};
}
function screenClusters(){return world?clusterProjectedNodes(world.nodes,{mode:'screen-cell',cellPx:28,positionOf:n=>selectedScreenAnchor(n.id)}):null;}
function syncClusterBadge(){
 const g=selected&&clusterFor(projectionClusters(),selected.id);const b=$('clusterBtn');b.hidden=!(g?.count>1);if(!b.hidden)b.textContent='重なり '+g.count+'件';
}
function renderClusters(){
 body.append(create('p','複数の音が同じ投影位置に重なることがあります。重なりは同じ音や音響距離ゼロの意味ではありません。座標も距離も変えず、一件ずつ選べます。'));
 const actions=create('div',null,'score-controls');actions.append(panelButton((clusterMode==='exact'?'● ':'')+'同じ観測投影',()=>{clusterMode='exact';openInfo('clusters')}),panelButton((clusterMode==='screen-cell'?'● ':'')+'今の画面で重なる',()=>{clusterMode='screen-cell';openInfo('clusters')}));body.append(actions);
 const r=clusterMode==='exact'?projectionClusters():screenClusters();if(!r?.overlapping.length){body.append(create('p','今の条件で重なる観測はありません。元の位置は変更していません。','note'));return;}
 body.append(create('p',r.overlapGroupCount+'箇所、'+r.overlappingObservationCount+'観測。'+(clusterMode==='screen-cell'?'画面28px四方の範囲でまとめています。隣の範囲にある近い点は含まれないことがあります。':'投影された3次元座標の完全一致のみ。異なる定規の点が重なる場合もあります。'),'note'));
 const picked=selected?clusterFor(r,selected.id):null,groups=r.overlapping.slice().sort((a,b)=>a.id===picked?.id?-1:b.id===picked?.id?1:b.count-a.count||a.id.localeCompare(b.id));
 for(const [i,g] of groups.entries()){const details=create('details');details.open=g.id===picked?.id||i===0;const title=create('summary',(g.id===picked?.id?'選択中の位置 · ':'')+g.count+'個の音');details.append(title);
  const order=[...assets.keys()],members=g.members.slice().sort((a,b)=>order.indexOf(a.sourceHash)-order.indexOf(b.sourceHash)||a.startFrame-b.startFrame||String(a.id).localeCompare(String(b.id)));for(const choice of clusterChoices({...g,members},{selectedId:selected?.id})){const b=panelButton((choice.selected?'● ':'')+choice.label,()=>{info.close();selectNode(choice.id,true)});b.setAttribute('aria-label',choice.label);details.append(b);}body.append(details);if(g.count>20)makePointShelf(details);}
}
const SHORT_COMPARISONS=[{id:'shape-envelope',label:'短窓の包絡',units:'相対RMS差',range:'0…1'},{id:'motion-tv',label:'短窓の帯域変化',units:'平均TV差',range:'0…1'}];
function comparisonDefinition(){return (worldScale===1000?COMPARISON_LENSES:SHORT_COMPARISONS).find(x=>x.id===comparisonLens)||null}
function rankCurrentPlacement(id){return placementLens==='composite'?rankCompositeNeighbors(fragments,id,{weights:compositeWeights,hiddenSourceHashes:[...hiddenSourceHashes],limit:8}):rankPlacementNeighbors(placementRows(fragments),id,{lens:placementLens,comparisonVector,structureVector,hiddenSourceHashes:[...hiddenSourceHashes],limit:8})}
function updateComparison(){
 comparisonResult=null;
 if(!selected||!world)return;
 if(placementLens){comparisonResult=rankCurrentPlacement(selected.id);return;}
 if(comparisonLens==='texture')return;
 if(worldScale!==1000){const anchor=shortData.find(r=>r.id===selected.id),all=[];let excluded=0;for(const row of shortData){if(row.id===selected.id||row.scaleMs!==worldScale)continue;const d=shortDistance(anchor,row,comparisonLens);if(d===null){excluded++;continue}all.push({id:row.id,distance:d,visible:!hiddenSourceHashes.has(row.sourceHash)})}all.sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));let last=null,rank=0;all.forEach((r,i)=>{if(i===0||r.distance!==last)rank=i+1;last=r.distance;r.rank=rank;});const visible=all.filter(r=>r.visible);comparisonResult={anchorAvailable:!!anchor&&shortDistance(anchor,anchor,comparisonLens)!==null,comparableCount:all.length,visibleComparableCount:visible.length,excludedCount:excluded,visible:visible.slice(0,8)};return;}
 if(comparisonInput!==fragments){comparisonInput=fragments;comparisonRecords=structureComparisonRecords(fragments);}
 comparisonResult=compareNeighborhood(comparisonRecords,selected.id,comparisonLens,{hiddenSourceHashes:[...hiddenSourceHashes],limit:8,structureVector});
}
// M8 uses a transient rank view over the same full source ledger. It is not a placement lens.
function m8Enabled(){return !!world&&worldScale===1000&&!placementLens&&!!selected?.valid&&!selected.notComparable&&!selected.shortOnly&&worldById.has(selected.id)&&!['checking','blocked','archive'].includes(storageMode);}
function m8RankAt(id){
 const hiddenKey=JSON.stringify([...hiddenSourceHashes].sort());
 if(m8View.input!==fragments||m8View.hiddenKey!==hiddenKey){m8View.cache.clear();m8View.input=fragments;m8View.hiddenKey=hiddenKey;m8View.latestPath=null;}
 if(m8View.cache.has(id))return m8View.cache.get(id);
 const result=rankM8Neighborhood(placementRows(fragments),id,{hiddenSourceHashes:[...hiddenSourceHashes],limit:3});
 m8View.cache.set(id,result);if(m8View.cache.size>16)m8View.cache.delete(m8View.cache.keys().next().value);
 return result;
}
function m8Describe(id){const n=worldById.get(id)||fragmentById(id);return n?(n.numericOnly?(n.numericDemoLabel||'見本'):notesReady&&srcOf(n)?titleFor(notesState,srcOf(n)):srcOf(n)?.name||'音')+' '+selectedTime(n):'非表示の音';}
function m8Close({resume=true}={}){
 const was=m8View.active;m8View.active=false;m8View.previous=null;m8View.current=null;m8View.stack=[];m8View.journey=[];m8View.anchor=null;$('m8RankCanvas').hidden=true;
 if(was&&resume&&m8View.resumeTraversal&&m8View.worldAtPause===world&&traversalEnabled()&&traversalPath.length){try{setTraversalPath(traversalPath);setTraversalShown(true)}catch{setTraversalShown(false)}}
 m8View.resumeTraversal=false;m8View.worldAtPause=null;
}
function m8Choose(l){
 if(!m8Enabled()||busy||metaBusy||!M8_RELATION_LENSES.includes(l))return;
 if(!m8View.active){m8View.resumeTraversal=traversalShown;m8View.worldAtPause=world;if(traversalShown)setTraversalShown(false);m8View.active=true;m8View.stack=[];m8View.journey=[selected.id];}
 else if(m8View.lens!==l)m8View.journey=[selected.id];
 m8View.lens=l;refreshSelectionMarkers();frameGovernor.invalidate();
}
function m8Travel(id,back=false){
 if(!m8Enabled()||!m8View.active||busy||metaBusy||!worldById.has(id))return;
 const token=!back?beginViewMove('flower'):null;
 if(!back){const row=m8RankAt(selected.id).lenses.find(r=>r.id===m8View.lens)?.visibleTop.find(q=>q.id===id);if(!row){finishViewMove(token,false);return;}m8View.stack.push(selected.id);m8View.journey.push(id);}
 m8View.moving=true;try{selectNode(id,true);finishViewMove(token,true)}catch(e){finishViewMove(token,false);throw e}finally{m8View.moving=false;}
 frameGovernor.invalidate();
}
function m8Return(){
 if(!m8Enabled()||!m8View.active||busy||metaBusy)return;
 m8View.stack=visibleReturnStack(m8View.stack,worldById);
 if(!m8View.stack.length){refreshM8Quick();return;}
 const id=m8View.stack.pop();m8View.journey=[id];m8Travel(id,true);
}
function refreshM8Quick(){
 const panel=$('m8Quick');if(!panel)return;
 document.documentElement.dataset.m8Controls=String(m8Enabled()&&!busy&&!metaBusy);
 if(!m8Enabled()||busy||metaBusy){if(!m8Enabled()&&m8View.active)m8Close({resume:false});panel.hidden=true;return;}
 panel.hidden=false;
 if(m8View.active&&m8View.anchor!==selected.id&&!m8View.moving){m8View.stack=[];m8View.journey=[selected.id];}
 let ledger=null;
 if(m8View.active){try{ledger=m8RankAt(selected.id);}catch(e){toast('聞き方の比較ができません：'+e.message);m8Close({resume:false});}}
 if(ledger){m8View.stack=visibleReturnStack(m8View.stack,worldById);if(m8View.journey.some(id=>!worldById.has(id)))m8View.journey=[selected.id];const next=quickRankView(ledger,m8View.lens),changed=!m8View.current||m8View.current.anchorId!==next.anchorId||m8View.current.lens!==next.lens||m8View.current.rows.map(r=>r.id+':'+r.rank).join('|')!==next.rows.map(r=>r.id+':'+r.rank).join('|');
  if(changed){m8View.previous=m8View.current;m8View.current=next;m8View.startedAt=performance.now();frameGovernor.invalidate();}
  m8View.anchor=selected.id;$('m8RankCanvas').hidden=false;
 }
 renderM8Quick(panel,{ledger,lens:m8View.lens,active:m8View.active,canBack:m8View.stack.length>0,hideBack:unifiedNavigation,describe:m8Describe,onLens:m8Choose,onVisit:id=>m8Travel(id),onBack:m8Return,onClose:()=>{m8Close();refreshSelectionMarkers();frameGovernor.invalidate()},onDetails:()=>openInfo('m8-details',true),onPath:()=>openInfo('m8-path',true),onEar:()=>openInfo('m8-ear',true),onBridge:()=>openInfo('m8-bridge',true),onGrains:()=>openInfo('m8-grains',true)});
}
function drawM8Threads(t){
 if(!m8View.active||!m8View.current||!m8Enabled()||quietView||busy||metaBusy)return;
 const screen=id=>{const n=worldById.get(id),p=n&&(renderer?getPos(n):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(id));return p&&growthFrontVisible(p,camera,sphereMode,34)&&(sphereMode!=='off'||view==='map'||growthTerrainVisible(p,camera,terrain))?selectedScreenAnchor(id):null;};
 if(drawM8Quick($('m8RankCanvas'),{now:t,startedAt:m8View.startedAt,previous:m8View.previous,current:m8View.current,screen,size:{width:canvas.clientWidth,height:canvas.clientHeight},dpr:devicePixelRatio,reduced}))frameGovernor.invalidate();
}
function renderM8Details(){
 if(!m8Enabled()||!m8View.active){body.append(create('p','まず、1秒の音を選び聞き方を開いてね。'));return;}
 const led=m8RankAt(selected.id);body.append(create('p','同じ1秒の音・三つの定規で比較できた候補だけを順位にします。音の位置は音色の投影のまま。糸は順位の表示であり閾値辺や物理的距離ではありません。','note'));
 const h=led.candidateCounts;body.append(create('p','共通支持 '+h.jointlySupported+'/'+h.requested+'件、比較不能 '+h.excluded+'件、表示中 '+h.visibleJointlySupported+'件'));
 for(const q of led.lenses){const box=create('div',null,'info-card');box.append(create('b',M8_QUICK_LABELS[q.id]),create('p','順位 · '+q.metric+' · '+q.units,'note'));for(const r of q.visibleTop){const b=panelButton(r.rank+'位 '+m8Describe(r.id)+' / '+r.distance.toFixed(4),()=>{info.close();m8Choose(q.id);m8Travel(r.id)},!worldById.has(r.id));box.append(b)}if(!q.visibleTop.length)box.append(create('p','表示できる比較候補なし。'));body.append(box);}
 if(led.excluded.length){const d=create('details'),h=create('summary','比較不能の理由 '+led.excluded.length+'件');d.append(h);for(const q of led.excluded.slice(0,40))d.append(create('p',m8Describe(q.id)+' · '+q.reason,'note'));if(led.excluded.length>40)d.append(create('p','表示は先頭40件。台帳には全件を保持。','note'));body.append(d);}
 if(realVisitsReady&&!demo){
  const d=create('details'),title=create('summary','訪問の折り目（宣言との順位比較・試験）');d.append(title);
  d.append(create('p','本人が確認した別日の同じ場所・異なる場所の直接ペアのみ。地理的距離や音源の同一性は推定しません。','note'));
  try{const x=compareM8PlaceFold(led,{pairs:realVisits.pairs,describeVisitPair:p=>describeVisitPair(p,assets),limit:12});
   if(x.counts){const c=x.counts;d.append(create('p','同じ場所 '+c.same+'区間／異なる場所 '+c.different+'区間／未比較 '+c.excluded+'区間。反転候補 '+c.reversals+'/'+c.tested+'組。独立訪問数ではありません。'));
    for(const a of x.comparisons){d.append(create('b',m8Describe(a.sameId)+' ↔ '+m8Describe(a.differentId)));for(const w of a.byLens)if(w.kind!=='unknown-incompatible-observer-definition')d.append(create('p',M8_QUICK_LABELS[w.lens]+'：同じ場所 '+w.sameRank+'位、異なる場所 '+w.differentRank+'位'+(w.kind==='ordinal-place-reversal-candidate'?'（反転候補）':''),'note'));}
   }else d.append(create('p','現在の宣言台帳を確認できません。','note'));
  }catch(e){d.append(create('p','比較可能な訪問の証拠がありません：'+e.message,'note'));}
  body.append(d);
 }

}
function renderM8Path(){
 if(!m8Enabled()||!m8View.active){body.append(create('p','1秒の音を選んで聞き方を開いてね。'));return;}
 body.append(create('p','選んだ聞き方の順位の道を譜面にします。元音の区間を変えず、比較不能・無音を区別。原音の譜面に追加するまでは再生しません。','note'));
 const target=create('div');body.append(target);
 const render=plan=>{m8View.latestPath=plan;target.replaceChildren();const box=create('div',null,'info-card');box.append(create('b','道 '+plan.path.length+'音 · '+M8_QUICK_LABELS[plan.lens]),create('p','停止理由：'+(plan.stop?.reason??'完了'),'note'));
  for(const [i,c] of plan.cues.entries()){box.append(create('div',(i+1)+'. '+m8Describe(c.id)+(c.kind==='numeric-only'?'（数値見本）':c.kind==='observed-silence'?'（実際の無音）':'')+(i?('／ '+plan.segments[i-1]?.relation?.rank+'位'):'')));}
  const valid=recoverM8RelationshipPath(plan).valid,playable=valid&&storageMode==='ready'&&!locked()&&plan.status==='ok'&&plan.cues.length>0&&plan.cues.every(c=>c.kind!=='numeric-only'&&!!c.sourceRef&&!!m8EarResolve({...c.sourceRef,rate:c.sourceRef.sourceRate,scaleSeconds:1})&&worldById.has(c.id))&&score.length+plan.cues.length<=MAX_SCORE;
  box.append(panelButton('原音の譜面に追加（音は鳴らさない）',async()=>{if(!playable)return;try{const key='soundrium-m8-path:'+String(projectRevision)+':'+String(Date.now()),v=JSON.stringify(plan);if(v.length>2000000)throw Error('関係台帳が保存上限を超えました。');const existingKeys=Object.keys(localStorage).filter(k=>k.startsWith('soundrium-m8-path:'));if(existingKeys.length>=12)throw Error('関係台帳の保存上限（12件）です。新しい記録は保存しません。');localStorage.setItem(key,v);if(!await editScore([...score,...plan.cues.map(c=>c.id)])){localStorage.removeItem(key);throw Error('原音の譜面の保存が未確認です。');}toast('関係の証拠と原音の譜面を保存しました。');}catch(e){toast('譜面への追加を確認できません：'+e.message)}},!playable),
  panelButton('この道の証拠を保存（JSON）',()=>{const b=new Blob([JSON.stringify(plan,null,2)],{type:'application/json'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='soundrium-relationship-path.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},!valid));target.append(box,create('p','関係の証拠は端末内に別保存。既存の世界のしおりへの同梱は未対応。','note'));
 };
 const run=autoSteps=>{try{const path=m8View.journey.length?m8View.journey:[selected.id];render(buildM8RelationshipPath({startId:autoSteps?selected.id:path[0],lens:m8View.lens,manualIds:autoSteps?[]:path.slice(1),autoSteps,maxSteps:16},{rankAt:m8RankAt,resolve:traversalResolve}));}catch(e){target.replaceChildren(create('p',e.message,'note'));}};
 body.append(panelButton('歩いた道を譜面にする',()=>run(0)),panelButton('自動で4駅探す',()=>run(4)));
 try{const m=buildM8RelationshipMeasure(selected.id,m8View.lens,{rankAt:m8RankAt,resolve:traversalResolve});const card=create('div',null,'info-card');card.append(create('b','この花の小節'),create('p','Xと選んだ聞き方の上位3候補。未計測は休符の記録で、音源を作りません。','note'));for(const q of m.slots||[])card.append(create('div',q.kind==='unknown-rest'||!q.id?'休符（未計測）':m8Describe(q.id)+'・'+(q.classification?.kind==='common'?'共通':q.classification?.kind==='disagree'?'違う聞き方':'比較の証拠あり')));body.append(card);}catch(e){body.append(create('p','小節の観測ができません：'+e.message,'note'));}
 if(m8View.latestPath?.lens===m8View.lens&&m8View.latestPath.startId===selected.id)render(m8View.latestPath);
 const history=create('details');history.append(create('summary','以前に保存した関係の証拠'));
 try{const keys=Object.keys(localStorage).filter(k=>k.startsWith('soundrium-m8-path:')).sort().reverse();
  if(!keys.length)history.append(create('p','保存された道はまだありません。','note'));
  for(const k of keys.slice(0,12)){if(!/^soundrium-m8-path:[0-9]+:[0-9]+$/.test(k))continue;const raw=localStorage.getItem(k);if(!raw||raw.length>2000000)continue;let saved;try{saved=JSON.parse(raw);}catch{continue;}if(!recoverM8RelationshipPath(saved).valid){history.append(create('p','未確認の記録。現在の結果として使いません。','note'));continue;}
   const x=create('div',null,'info-card');x.append(create('b',(M8_QUICK_LABELS[saved.lens]||saved.lens)+'・'+saved.cues.length+'区間'),create('p','過去の証拠（版 '+k.split(':')[1]+'）・現在の順位ではありません。','note'));
   for(const [i,c] of saved.cues.entries())x.append(create('div',(i+1)+'. '+m8Describe(c.id)));
   history.append(x);
  }
 }catch{history.append(create('p','端末の証拠を確認できません。','note'));}
 body.append(history);
}
function stopM8Ear(){m8EarPanel?.dispose();m8EarPanel=null;m8EarPlayer?.dispose();m8EarPlayer=null;}
function m8EarResolve(ref){
 const src=scoreTarget(ref?.id),n=src?.node,a=src?.asset?.analysis;
 if(!ref||!n||!a||!worldById.has(ref.id)||hiddenSourceHashes.has(ref.sourceHash)||n.numericOnly||ref.scaleSeconds!==1||n.id!==ref.id||n.sourceHash!==ref.sourceHash||a.hash!==ref.sourceHash||n.comparisonDomain!==ref.sourceDomain||n.startFrame!==ref.startFrame||n.endFrame!==ref.endFrame||n.endFrame-n.startFrame!==ref.rate||a.sampleRate!==ref.rate)return null;
 return src;
}
function renderM8Ear(){
 stopM8Ear();if(!m8Enabled()||selected.numericOnly||storageMode!=='ready'){body.append(create('p','端末に保存した実録音の1秒を選んでね。数値見本は試聴できません。','note'));return;}
 body.append(create('p','三つの定規で順位が反転した音を、姿や順位を隠して聴きます。押した時だけ原音を再生します。回答は音響地図を書き換えません。','note'));
 let trial;try{trial=makeEarTrial(m8RankAt(selected.id),{available:ref=>!!m8EarResolve(ref),revisionToken:String(projectRevision)});}catch(e){body.append(create('p','比較の準備ができません。'+e.message,'note'));return;}
 if(!trial){body.append(create('p','この音には、三つの条件で測れ、原音も確認できる明確な反転候補がまだありません。別の花を選んでね。','note'));return;}
 const holder=create('div',null,'info-card m8-ear');body.append(holder);const earStore=createM8EarStore();
 m8EarPanel=mountM8Ear(holder,{trial,playIds:async(refs,{signal})=>{
  if(captureAudioBlocked()||signal.aborted||!refs.every(r=>m8EarResolve(r)))throw Error('元音の支持が見つかりません。');stopAudio();stopScore();stopWorldListening();m8EarPlayer?.dispose();
  const exact=new Map(refs.map(r=>[r.id,r]));const instance=createScorePlayer({audio:$('m8EarAudio'),resolve:id=>m8EarResolve(exact.get(id)),onState:st=>{if(st.error)toast('元音の試聴に失敗しました。');}});m8EarPlayer=instance;
  signal.addEventListener('abort',()=>{if(m8EarPlayer===instance){instance.dispose();m8EarPlayer=null;}},{once:true});
  if(!await instance.play(refs.map(r=>r.id)))throw Error('試聴を開始できません。');
 },stop:()=>{m8EarPlayer?.dispose();m8EarPlayer=null;},onSave:r=>earStore.append(r)});
 body.append(create('p','回答の端末内別台帳は、既存の世界のしおりには含まれません。','note'));
}
const m8CoreSnapshot=async()=>{if(storageMode!=='ready'||demo)return null;const snapshot=await readProjectRevision();return snapshot.revision===projectRevision&&JSON.stringify(snapshot.assetOrder)===JSON.stringify([...assets.keys()])?snapshot:null;};
const m8BridgeJournal=()=>createM8BridgeJournal({readCoreSnapshot:m8CoreSnapshot});
async function m8RecordBridge(before,after,sourceHash){
 if(storageMode!=='ready'||demo||!await sidecarCoreCurrent(after))return;
 try{const receipt=await buildM8BridgeReceipt({beforeRows:before.rows,afterRows:after.rows,beforeRevision:before.revision,afterRevision:after.revision,sourceHash,beforeSourceOrder:before.sources,afterSourceOrder:after.sources});if(!await sidecarCoreCurrent(after))throw Error('世界の版が変更されました。');await m8BridgeJournal().append(receipt);m8BridgeFailure=null;}
 catch(e){m8BridgeFailure=e.message||'橋の記録が未保存です。';}
}
function m8SelectEvidence(id){if(!worldById.has(id))return;info.close();selectNode(id,true);}
async function m8ShowBridgePath(infoPath){const ids=infoPath?.ids;if(!Array.isArray(ids)||ids.length<2||ids.some(id=>!worldById.has(id)))return;let core;try{core=await m8CoreSnapshot()}catch{}if(!core||core.revision!==infoPath.receiptRevision){toast('橋の証拠は過去の版です。現在の結果として投影しません。');return;}m8BridgeTrace={ids:ids.slice(),data:fragments};$('m8BridgeCanvas').hidden=false;$('m8BridgeOff').hidden=false;info.close();selectNode(ids[0],true);frameGovernor.invalidate();toast('音の関係の道を表示。実際の地理の橋ではありません。');}
function m8CloseBridge() {m8BridgeTrace=null;$('m8BridgeCanvas').hidden=true;$('m8BridgeOff').hidden=true;frameGovernor.invalidate();}
function drawM8Bridge(){if(!m8BridgeTrace||quietView)return;if(m8BridgeTrace.data!==fragments||m8BridgeTrace.ids.some(id=>!worldById.has(id))){m8CloseBridge();return;}const canvas2=$('m8BridgeCanvas'),w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);if(!w||!h)return;if(canvas2.width!==Math.round(w*d)||canvas2.height!==Math.round(h*d)){canvas2.width=Math.round(w*d);canvas2.height=Math.round(h*d);}const ctx=canvas2.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);ctx.lineWidth=3;ctx.strokeStyle='#e8c77d';ctx.shadowColor='#4f735e';ctx.shadowBlur=4;ctx.setLineDash([9,5]);for(let i=1;i<m8BridgeTrace.ids.length;i++){const a=selectedScreenAnchor(m8BridgeTrace.ids[i-1]),b=selectedScreenAnchor(m8BridgeTrace.ids[i]);if(!a||!b)continue;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}ctx.setLineDash([]);}
async function renderM8Bridge(){
 const token=++m8PanelToken,h=create('div',null,'m8-panel');h.append(create('p','録音追加と関係の変化を確認しています。','note'));body.append(h);
 try{const journal=m8BridgeJournal(),latest=await journal.readLatest(),history=await journal.readHistory();if(token!==m8PanelToken||!h.isConnected)return;
 mountM8BridgePanel(h,{journal:latest,history,nodeLabel:m8Describe,sourceLabel:hash=>assets.get(hash)?.name||hash.slice(0,8),canSelectNode:id=>worldById.has(id),onSelectNode:m8SelectEvidence,onShowPath:m8ShowBridgePath});
 if(m8BridgeFailure)h.append(create('p','直近の橋の保存は未確認：'+m8BridgeFailure,'note'));if(m8BridgeTrace)h.append(panelButton('橋の証拠を閉じる',()=>{m8CloseBridge();openInfo('m8-bridge')}));
 }catch(e){if(h.isConnected)h.replaceChildren(create('p','橋の記録を確認できません：'+e.message,'note'));}
}
function queueM8Child(record){
 if(!record?.file||!record.analysis?.fragments?.length)return;
 m8ChildState.set(record.hash,{state:'queued'});m8ChildQueue.push({hash:record.hash,record});scheduleM8Child();
}
let m8PageInactive=false;
function scheduleM8Child(){if(m8PageInactive||m8ChildDrainTimer!==null||m8ChildRunning||!m8ChildQueue.length)return;m8ChildDrainTimer=setTimeout(()=>{m8ChildDrainTimer=null;void drainM8Child();},200);}
async function drainM8Child(){
 if(m8PageInactive||m8ChildRunning||!m8ChildQueue.length)return;if(busy||metaBusy){scheduleM8Child();return;}
 const j=m8ChildQueue.shift();if(!assets.has(j.hash)||storageMode!=='ready'){m8ChildState.set(j.hash,{state:'unavailable',reason:'元世界未接続'});scheduleM8Child();return;}
 m8ChildRunning=true;m8ChildState.set(j.hash,{state:'running'});let worker,finish;
 try{
  if(typeof Worker==='undefined')throw Error('この端末の短尺度Workerを利用できません。');
  worker=new Worker('./m8-child-worker.mjs',{type:'module'});
  const task=workerRequest(worker,{file:j.record.file,analysis:j.record.analysis},{decode:m=>m?.progress!==undefined?{kind:'progress',progress:m.progress}:m?.error?{kind:'error',error:m.error}:m?.result?{kind:'result',value:m.result}:null,onProgress:m=>m8ChildState.set(j.hash,{state:'running',progress:m.progress})});
  finish=task.cancel;m8ChildWorker={worker,hash:j.hash,cancel:()=>{j.cancelled=true;finish();}};const outcome=await task.promise;
  if(j.cancelled||m8PageInactive)throw Error('ページを離れたため観測を中断しました。');
  if(!outcome?.valid)throw Error(outcome?.reason??'短尺度比較の支持がありません。');
  const currentCore=await m8CoreSnapshot();if(!currentCore||!currentCore.assetOrder.includes(j.hash)||!assets.has(j.hash)||!matchesM8ChildAnalysis(outcome.record,assets.get(j.hash).analysis))throw Error('元世界が変更されたため保存しません。');
  const index=await loadM8ChildIndex();if(j.cancelled||m8PageInactive||assets.get(j.hash)?.analysis!==j.record.analysis)throw Error('ページを離れたため観測を中断しました。');await appendM8ChildSource(outcome.record,index.revision);m8ChildState.set(j.hash,{state:'ready'});
 }catch(e){m8ChildState.set(j.hash,{state:'unavailable',reason:e.message??'保存未確認'});}
 finally{worker?.terminate();if(m8ChildWorker?.hash===j.hash)m8ChildWorker=null;m8ChildRunning=false;scheduleM8Child();if(info.open&&panelKind==='m8-grains')openInfo('m8-grains');}
}
async function renderM8Grains(){
 const h=create('div',null,'m8-panel');body.append(h);
 if(!m8Enabled()||selected.numericOnly){h.append(create('p','端末に追加した実録音の1秒を選んでね。','note'));return;}
 const token=++m8PanelToken,anchor=selected,scale=m8ShortScale;
 h.append(create('p','追加時に保存した短い区間を比較。既存の元録音の読み直しは行いません。','note'));
 const state=m8ChildState.get(anchor.sourceHash);if(state?.state==='queued'||state?.state==='running'){h.append(create('p','追加した短い粒の観測が'+(state.state==='queued'?'待機中':'準備中')+'です。','note'));if(m8ChildWorker?.hash===anchor.sourceHash)h.append(panelButton('短尺度観測を中止',()=>{m8ChildWorker?.worker.terminate();m8ChildWorker?.cancel();}));}
 const target=create('div');target.append(create('p','端末内の派生観測の支持を確認しています…','note'));h.append(target);
 try{const records=new Map();for(const [hash,asset] of assets){
  if(token!==m8PanelToken||!h.isConnected)return;try{const r=await getM8ChildSource(hash,undefined,{analysis:asset.analysis});if(r)records.set(hash,r);}catch{/* incompatible or damaged source is unavailable, never re-read */}
 }
 if(token!==m8PanelToken||!h.isConnected||selected?.id!==anchor.id)return;
 const by=row=>records.get(row.sourceHash);
 const derive=(r,phase=0)=>by(r)?deriveStoredM8Parent(by(r),r.id,scale,phase):null;
 const candidates=fragments.filter(r=>r.id!==anchor.id).map(r=>({id:r.id,derived:derive(r),reason:by(r)?null:'追加時の派生観測なし'}));
 const phaseRecords=r=>[-250,0,250].map(p=>derive(r,p)).filter(Boolean);
 const phaseAnchor={id:anchor.id,phases:phaseRecords(anchor)},phaseCandidates=fragments.filter(r=>r.id!==anchor.id).map(r=>({id:r.id,phases:phaseRecords(r)}));
 const anchorDerived=derive(anchor),anchorPhases=phaseAnchor.phases.filter(x=>x.valid),nominal=new Map(candidates.map(c=>[c.id,c.derived])),phaseExcludedReasons={};
 const phaseCandidateIds=phaseCandidates.filter(r=>{const d=nominal.get(r.id);if(!d?.valid||!anchorDerived?.valid||d.domain!==anchorDerived.domain){phaseExcludedReasons[r.id]='同じ定規の子観測がない';return false;}if(!anchorPhases.length||!anchorPhases.every(a=>r.phases.some(x=>x.valid&&x.phaseMs===a.phaseMs&&x.domain===a.domain))){phaseExcludedReasons[r.id]='基準の全支持位相を共有しないため別枠';return false;}return true;}).map(r=>r.id);
 const model=buildM8ShortScalePanelModel({parentId:anchor.id,scaleMs:scale,anchor:anchorDerived,candidates,phaseAnchor,phaseCandidates,phaseCandidateIds,phaseExcludedReasons,status:records.has(anchor.sourceHash)?'current':'missing',reason:state?.reason??'この録音の追加時の子観測は未保存'});
 mountM8ShortScalePanel(target,{model,nodeLabel:m8Describe,canSelectNode:id=>worldById.has(id),onSelectNode:m8SelectEvidence,onScaleChange:ms=>{m8ShortScale=ms;openInfo('m8-grains');}});
 }catch(e){if(target.isConnected)target.replaceChildren(create('p','短尺度観測の支持が確認できません：'+e.message,'note'));}
}

function comparisonRender(){
 if(m8View.active&&selected)return {anchorId:selected.id,rows:[]};
 return (placementLens||comparisonLens!=='texture')&&selected?{anchorId:selected.id,rows:comparisonResult?.visible||[]}:null;
}
function refreshSelectionMarkers(){
 frameGovernor.invalidate();updateComparison();refreshM8Quick();
 dispose(selectedLinks);dispose(marker);selectedLinks=null;marker=null;if(!selected||!renderer)return;
 const p=getPos(selected);if(!p)return;
 marker=new THREE.Mesh(new THREE.TorusGeometry(view==='map'?1.0:1.05,.026,5,40),new THREE.MeshBasicMaterial({color:0xf9f0ad,toneMapped:false,transparent:true,opacity:.94,depthTest:false}));marker.position.copy(p);if(sphereMode==='off')marker.rotation.x=Math.PI/2;else marker.quaternion.copy(camera.quaternion);marker.renderOrder=9;regionRoot.add(marker);
 if(m8View.active)return;
 const group=new THREE.Group();const lookup=new Map(world.nodes.map(n=>[n.id,n]));
 const ranking=!!placementLens||comparisonLens!=='texture',linkRows=ranking?(comparisonResult?.visible||[]).map(r=>({id:r.id,d:r.distance,rank:r.rank})):(selected.neighborDistances||[]).slice(0,8);
 for(const {id,d,rank} of linkRows){const other=lookup.get(id),q=getPos(other);if(!q)continue;
  const mid=p.clone().lerp(q,.5);if(view!=='map'&&sphereMode==='off')mid.y+=.45+Math.min(4,p.distanceTo(q)*.085);
  const points=new THREE.QuadraticBezierCurve3(p,mid,q).getPoints(24);
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:ranking?0xd98945:0xf9e7a5,transparent:true,opacity: .74}));line.userData={evidence:!ranking,comparisonRanking:ranking,rank,a:selected.id,b:id,d};group.add(line);
 }regionRoot.add(group);selectedLinks=group;
}
function srcOf(n){if(!n||demo||n.numericOnly)return null;return assets.get(n.sourceHash);}
const fmtTime=n=>Number.isFinite(n)?(Math.floor(n/60)+':'+Math.floor(n%60).toString().padStart(2,'0')):'—';
function refreshMacroState(){
 const id=selected?.id||null;if(worldScale!==1000||!macroScale||!id){macroSelection=null;macroCacheWorld=null;macroCacheId=null;return;}
 const k=id+':'+macroScale;if(macroCacheWorld===world&&macroCacheId===k)return;
 macroCacheWorld=world;macroCacheId=k;const recipe=macroRecipe(world,id,macroScale);macroSelection=recipe?{enabled:true,selectedId:id,recipe,sourceElapsedSeconds:null,artReveal:1}:null;
}
function macroMeasures(){
 if(macroInput===fragments&&macroLedger)return macroLedger;
 const metadata=new Map([...assets].map(([h,a])=>[h,{hash:h,sourceRate:a.analysis.sampleRate,frameCount:a.analysis.frameCount}]));
 macroLedger=compileMacroObservations(fragments,{structureTimeline:structureTimeline(fragments),sourceMetadataByHash:metadata});macroInput=fragments;return macroLedger;
}
function refreshGroundCover(){
 const active=mixedAppearance(appearanceVersion)&&worldScale===1000&&world&&terrain&&(sphereMode!=='off'||view!=='map');
 const key=active?[renderWorld||world,terrain,style,sphereMode]:null;if(key&&groundCoverKey&&key.every((x,i)=>x===groundCoverKey[i]))return;
 if(groundCoverLayer){groundCoverLayer.userData.dispose();groundCoverLayer.removeFromParent();groundCoverLayer=null;}
 const next=buildVisualLayer(key,{buildPlan:()=>buildGroundCoverPlan(renderWorld||world,terrain,style,sphereMode),buildLayer:renderer?buildGroundCoverLayer:null,addLayer:g=>regionRoot.add(g),disposeLayer:g=>g.userData.dispose()});
 groundCoverPlan=next.plan;groundCoverKey=next.key;groundCoverLayer=next.layer;
 if(next.error)console.warn('Ground cover display unavailable',next.error);showProjectionWarning(next.error?'一部の地表装飾を省略中 · 観測値は保持':null,'ground');
}
function refreshSkyWeave(){
 const active=skyAppearance(appearanceVersion)&&worldScale===1000&&world&&terrain&&(sphereMode!=='off'||view!=='map');
 const key=active?[renderWorld||world,terrain,style,sphereMode]:null;
 if(key&&skyWeaveKey&&key.every((x,i)=>x===skyWeaveKey[i])||!key&&!skyWeaveKey)return;
 cpu?.clearWeaveCaches?.();sphereCPU?.clearWeaveCaches?.();
 if(skyWeaveLayer){skyWeaveLayer.userData.dispose();skyWeaveLayer.removeFromParent();skyWeaveLayer=null;}
 const next=buildVisualLayer(key,{buildPlan:()=>buildSkyWeavePlan(renderWorld||world,terrain,style,sphereMode),buildLayer:renderer?buildSkyWeaveLayer:null,addLayer:g=>regionRoot.add(g),disposeLayer:g=>g.userData.dispose()});
 skyWeavePlan=next.plan;skyWeaveKey=next.key;skyWeaveLayer=next.layer;
 if(next.error)console.warn('Sky weave display unavailable',next.error);showProjectionWarning(next.error?'一部の空の装飾を省略中 · 観測値は保持':null,'sky');
}
function refreshLandforms(){
 const active=landAppearances.has(appearanceVersion)&&worldScale===1000&&world&&terrain&&(sphereMode!=='off'||view!=='map');
 const key=active?[renderWorld||world,terrain,style,sphereMode]:null;
 if(key&&landformsKey&&key.every((x,i)=>x===landformsKey[i])||!key&&!landformsKey)return;
 cpu?.clearWeaveCaches?.();sphereCPU?.clearWeaveCaches?.();
 if(landformsLayer){landformsLayer.userData.dispose();landformsLayer.removeFromParent();landformsLayer=null;}
 const next=buildVisualLayer(key,{buildPlan:()=>pendingLandformsAdoption?.take(renderWorld||world,terrain,style,sphereMode,view)??buildLandformsPlan(renderWorld||world,terrain,style,sphereMode),buildLayer:renderer?buildLandformsLayer:null,addLayer:g=>regionRoot.add(g),disposeLayer:g=>g.userData.dispose()});
 landformsPlan=next.plan;landformsKey=next.key;landformsLayer=next.layer;
 if(next.error)console.warn('Landforms display unavailable',next.error);showProjectionWarning(next.error?'一部の地形装飾を省略中 · 観測値は保持':null,'land');
}
// Regional geometry and its evidence are derived from the immutable active
// world/terrain/style/version. Both coordinate systems are already in each
// accepted component; changing camera or display mode does not re-observe.
function sameM7SheetKey(a,b){return a===b||!!a&&!!b&&a.length===b.length&&a.every((x,i)=>x===b[i]);}
function disposeM7SheetLayer(){
 if(m7SheetLayer){m7SheetLayer.userData.dispose();m7SheetLayer.removeFromParent();m7SheetLayer=null;}
 m7SheetLayerKey=null;
}
function stopM7SheetJob(){
 const job=m7SheetJob;m7SheetJob=null;
 if(job){clearTimeout(job.timer);clearTimeout(job.watchdog);job.worker?.terminate();}
}
function startM7SheetJob(model,key){
 const job={key,renderer,worker:null,timer:null,watchdog:null,binding:{generation:++m7SheetJobSerial,appearance:appearanceVersion,lens,scale:worldScale,style,placement:placementLens,includeRegional:!placementLens}};
 m7SheetJob=job;
 const current=()=>m7SheetJob===job&&sameM7SheetKey(key,m7SheetPlanKey)&&world===key[0]&&(renderWorld||world)===key[1]&&terrain===key[2]&&style===job.binding.style&&appearanceVersion===job.binding.appearance&&placementLens===job.binding.placement&&lens===job.binding.lens&&worldScale===job.binding.scale;
 const live=()=>current()&&renderer===job.renderer;
 const fail=e=>{if(!current())return;stopM7SheetJob();if(renderer!==job.renderer){refreshM7Sheets();return;}m7SheetIssue='補助立体の証明を確認できません。基礎世界と原音は保持されています。再表示を試せます。';console.warn('M7 regional computation unavailable',e);syncM7SheetStatus(null);refreshPanel('recipe');refreshPanel('inspect');refreshPanel('appearance');};
 // Next task permits the verified base scene/status to paint before copying
 // derived data. The exact original proof still runs, but only in a worker.
 const begin=async ()=>{
  try{
   if(!live()){if(current()){stopM7SheetJob();refreshM7Sheets();}return;}
   const digest=await sheetTerrainDigest(key[2]);
   if(!live()){if(current()){stopM7SheetJob();refreshM7Sheets();}return;}
   const worker=job.worker=new Worker('./m7-sheet-worker.mjs',{type:'module'});
   worker.onerror=e=>fail(e.message);worker.onmessageerror=()=>fail('worker-message-error');
   worker.onmessage=async ({data:d})=>{
    if(!live()){if(current()){stopM7SheetJob();refreshM7Sheets();}return;}
    try{
     if(d?.error||d?.protocol!==SHEET_WORKER_PROTOCOL||JSON.stringify(d.binding)!==JSON.stringify(job.binding)||d.digest!==digest||!Object.hasOwn(d,'plan')||(d.plan!==null&&(d.plan.version!==M7_SHEETS_VERSION||!Array.isArray(d.plan.components)||!Array.isArray(d.plan.rejected))))throw Error(d?.error??'worker-result-mismatch');
     if(await sheetTerrainDigest(key[2])!==digest)throw Error('terrain-changed-during-proof');
     if(!live()){if(current()){stopM7SheetJob();refreshM7Sheets();}return;}
     stopM7SheetJob();m7CachedPlan=d.plan;m7PlanBuilt=true;m7SheetIssue=null;
     clearWorldviewFrame();frameGovernor.invalidate();
     try{refreshM7Sheets();}catch(e){disposeM7SheetLayer();m7CachedPlan=null;m7SheetPlan=null;r2EvidencePlan=null;m7PlanBuilt=false;m7SheetIssue='補助立体の表示に失敗しました。基礎世界と原音は保持されています。';console.warn('M7 regional display unavailable',e);syncM7SheetStatus(null);}
     refreshPanel('recipe');refreshPanel('inspect');refreshPanel('appearance');
    }catch(e){fail(e);}
   };
   job.watchdog=setTimeout(()=>fail('worker-timeout'),120000);
   worker.postMessage({protocol:SHEET_WORKER_PROTOCOL,binding:job.binding,digest,model:sheetWorkerModel(model)});
  }catch(e){fail(e);}
 };
 job.timer=setTimeout(begin,0);
}
function appendM7ProofNotice(target){
 if(!r2Appearance(appearanceVersion)||(!m7SheetJob&&!m7SheetIssue))return;
 target.append(create('p',m7SheetIssue??'補助立体の観測記録は証明計算中です。未計測や不成立とは異なります。','note'));
 if(m7SheetIssue)target.append(panelButton('補助立体の証明を再試行',()=>{m7SheetIssue=null;refreshM7Sheets();refreshPanel('recipe');refreshPanel('inspect');refreshPanel('appearance');}));
}
function refreshM7Sheets(){
 const x5=x5Family(appearanceVersion),r2=r2Appearance(appearanceVersion);
 const ready=!!((x5||appearanceVersion===M7_X3_APPEARANCE&&!placementLens)&&worldScale===1000&&world&&terrain);
 const active=ready&&(sphereMode!=='off'||view!=='map');
 const model=renderWorld||world;
 const planKey=ready?[world,model,terrain,style,appearanceVersion,placementLens,lens,worldScale]:null;
 if(!sameM7SheetKey(planKey,m7SheetPlanKey)){
  stopM7SheetJob();disposeM7SheetLayer();m7SheetPlanKey=planKey;
  m7CachedPlan=null;m7PlanBuilt=false;m7SheetPlan=null;r2EvidencePlan=null;m7SheetIssue=null;
 }
 if(m7SheetJob&&m7SheetJob.renderer!==renderer)stopM7SheetJob();
 // R2 evidence remains available even in map mode, but not until a
 // complete matching proof arrives. Previous versions stay synchronous.
 if(ready&&!m7PlanBuilt&&(active||r2)){
  if(r2){if(!m7SheetJob&&!m7SheetIssue)startM7SheetJob(model,planKey);}
  else{m7CachedPlan=x5?buildM7X5RenderPlan(model,terrain,style,{includeRegional:!placementLens}):buildM7SheetPlan(model,terrain);m7PlanBuilt=true;}
 }
 r2EvidencePlan=r2&&ready?m7CachedPlan:null;
 m7SheetPlan=active?m7CachedPlan:null;
 const layerKey=renderer&&m7SheetPlan?[renderer,m7SheetPlan,style,sphereMode]:null;
 if(!sameM7SheetKey(layerKey,m7SheetLayerKey)){
  disposeM7SheetLayer();
  if(layerKey){m7SheetLayer=buildM7SheetLayer(m7SheetPlan,style,sphereMode);regionRoot.add(m7SheetLayer);}
  m7SheetLayerKey=layerKey;
 }
 syncM7SheetStatus(null);
}
const x5KindNames={'column-row':'柱列','open-arch':'洞門','membrane':'膜','ribbon':'リボン','finite-sector-fan':'扇','multi-panel-crown':'膜の冠','crystal-cluster':'結晶群','sky-particle-cluster':'空の粒群','basin':'水盤','shelf':'棚','dune':'砂丘','folded-bank':'折れ岸','open-rim':'開いた縁','tower':'層の塔','folded-layer':'折り層','layered-strata':'重なる地層','strata-tower':'重層の塔','alternating-layer-shelf':'交互に重なる棚','draped-rim':'地面に沿う縁','draped-shelf':'斜面の棚','draped-dune':'斜面の砂丘','draped-bank':'斜面の岸','vertical-woven-wall':'縦の織り壁'};
function x5KindsDetail(plan){return Object.entries(plan?.stats?.kinds??{}).map(([k,v])=>(x5KindNames[k]??k)+' '+v).join('・');}
function r2CountDetail(plan){const t=plan?.stats?.structureCounts;if(!t)return '';const secondary=Object.entries(t.secondaryDescriptors).map(([k,v])=>(x5KindNames[k]??k)+' '+v).join('・');return '主造形 '+t.primaryTotal+'（個体 '+t.localOwnerCount+'、地域 '+t.regionalComponentCount+'）'+(secondary?'、副特徴 '+secondary:'')+'。分類未確定 '+t.rejected.length+'。';}
function r2RegionalDetail(plan){const t=plan?.stats?.r2Regional;if(!t)return '';return '地層：成立 '+t.accepted+'・競合で非表示 '+t.hidden+'・高さ超過 '+t.heightExceeded+'・支持不足 '+t.supportUnavailable+(Number.isInteger(t.lowDirectionVariation)?'・方向を定義する変化不足 '+t.lowDirectionVariation:'')+'・未証明 '+t.unproved+'。';}
function r3WallDetail(plan){const t=plan?.stats?.r3WallTransitions;if(!t)return '';return '織り壁：成立 '+t.complete+'・条件不足 '+t.unsupported+'・待ち '+t.pending+'・対象外 '+t.none+'。';}
function r2LayerDetail(plan){const t=plan?.stats?.r2LayerTransitions;if(!t)return '';return '棚：成立 '+t.complete+'・部分候補あり '+t.completeWithPending+'・成立待ち '+t.pending+'・条件不足 '+t.unsupported+'・未定義 '+t.none+'。近距離保護では棚をまとめて非表示にし、元の観測点を保持します。';}
function r1TransitionDetail(plan){const t=plan?.stats?.r1Transitions;if(!t)return '';return '原寸を保持した成立待ち '+t.pending+'個体・成立と部分候補が併存 '+t.completeWithPending+'個体・条件未成立 '+t.unsupported+'個体。';}
function syncM7SheetStatus(stats){
 refreshGuide();
 let note=$('m7SheetStatus');
 if(m7SheetJob||m7SheetIssue){
  if(!note){note=create('small','');note.id='m7SheetStatus';$('zoneIndicator').append(note);}
  const message=m7SheetIssue??'補助立体の証明を計算中…（基礎世界を表示）';
  if(note.dataset.sheetState!==message){
   note.dataset.sheetState=message;note.textContent=message;note.title=message;
   if(m7SheetIssue){const retry=create('button','再試行');retry.type='button';retry.onclick=()=>{m7SheetIssue=null;refreshM7Sheets();};note.append(retry);}
  }
  return;
 }
 if(note?.dataset.sheetState){note.remove();note=null;}
 if(!m7SheetPlan||(!m7SheetPlan.components.length&&!m7SheetPlan.x5Version)){if(note)note.remove();return;}
 if(!note){note=create('small','');note.id='m7SheetStatus';$('zoneIndicator').append(note);}
 const shown=stats?.shown??m7SheetPlan.components.length,hidden=stats?.nearHidden??0,prefix=stats?.incomplete??0;
 const message=m7SheetPlan.x5Version?'新景観 '+Object.keys(m7SheetPlan.stats.kinds??{}).length+'種 · '+(m7SheetPlan.stats.structureOwners??0)+'か所'+(m7SheetPlan.rejected.length?' · 条件外 '+m7SheetPlan.rejected.length:'')+(hidden?' · 近距離保護 '+hidden:prefix?' · 完了待ち':''):'折り層 '+shown+' / '+m7SheetPlan.components.length+' · 表示専用'+(hidden?' · 近距離保護 '+hidden:prefix?' · 観測済み範囲の表示待ち':'');
 if(note.textContent!==message)note.textContent=message;
 note.title=(m7SheetPlan.x5Version?(x5KindsDetail(m7SheetPlan)||'新構造の支持が確認されていません。')+'。観測完了時の構造。'+r1TransitionDetail(m7SheetPlan)+r2RegionalDetail(m7SheetPlan)+r2LayerDetail(m7SheetPlan)+r2CountDetail(m7SheetPlan)+r3WallDetail(m7SheetPlan)+'元の観測点で選択し、補助立体は独立した着地点ではありません。':'音響関係や歩ける地面ではありません。既存地面で散歩・着地します。支持が確認できない構造は省略します。');
}
function refreshRoots(){
 const active=rootsEnabled&&worldScale===1000&&!placementLens&&world&&terrain&&(sphereMode!=='off'||view!=='map');
 const key=active?[world,terrain,style,sphereMode,selected?.id??null]:null;
 if(key&&rootsKey&&key.every((x,i)=>x===rootsKey[i])||!key&&!rootsKey)return;
 if(rootsLayer){rootsLayer.userData.dispose?.();rootsLayer.removeFromParent();rootsLayer=null;}rootsPlan=null;rootsKey=key;
 if(!active)return;
 try{rootsPlan=buildRootsPlan(world,terrain,style,sphereMode,{selectedId:selected?.id??null});if(renderer){rootsLayer=buildRootsLayer(rootsPlan);regionRoot.add(rootsLayer);}}catch(e){console.warn('根の表示を中止',e);rootsPlan=null;}
}
function switchRoots(on){rootsEnabled=!!on;refreshRoots();frameGovernor.invalidate();updateProjectBadge();}
let recurrencePair=null;
function canShowRecurrence(m,i,j){return !demo&&!locked()&&!quietView&&!placementLens&&worldScale===1000&&recurrencePairAnchors(m,i,j,worldById);}
function showRecurrencePair(m,i,j){
 const current=recurrenceWitness(fragments,selected?.id,m.scale,macroMeasures().windows),pair=canShowRecurrence(current,i,j);
 if(!pair||!recurrencePairAnchors(m,i,j,worldById)||pair.a!==m.supports[i].id||pair.b!==m.supports[j].id)return;
 recurrencePair={pair,world,selectedId:selected.id};$('recurrenceCanvas').hidden=false;$('recurrenceOff').hidden=false;info.close();frameGovernor.invalidate();toast('反復候補の時間対応です。音響地図の新しい辺ではありません。');
}
function closeRecurrencePair(){if(!recurrencePair)return;recurrencePair=null;$('recurrenceCanvas').hidden=true;$('recurrenceOff').hidden=true;frameGovernor.invalidate();}
function drawRecurrencePair(){
 const s=recurrencePair;if(!s)return;
 if(s.world!==world||selected?.id!==s.selectedId||worldScale!==1000||placementLens||quietView||locked()){closeRecurrencePair();return;}
 try{
  const point=id=>{const n=worldById.get(id),p=n&&(renderer?getPos(n):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(id));return p&&growthFrontVisible(p,camera,sphereMode,34)&&(sphereMode!=='off'||view==='map'||growthTerrainVisible(p,camera,terrain))?selectedScreenAnchor(id):null;};
  if(!drawRecurrenceOverlay($('recurrenceCanvas'),s.pair,point,canvas.clientWidth,canvas.clientHeight,devicePixelRatio))closeRecurrencePair();
 }catch{closeRecurrencePair();}
}
function renderRoots(){
 body.append(create('p','青緑の根は、確認済みの音色定規の関係。土地の支持が途切れる場所では根も切れます。空では青緑の糸として現れます。'),
 create('p','金色の節は有効な周期候補の間隔を表します。実際の発音の位相・音源の移動・テンポではありません。地理の道、譜面の順序、順位反転の線とは別です。','note'));
 if(worldScale!==1000||placementLens){body.append(create('p','元の音色の1秒地図だけで使えます。'));return;}
 body.append(panelButton(rootsEnabled?'根と節の表示をやめる':'根と節を世界に映す',()=>{switchRoots(!rootsEnabled);openInfo('roots');}));
 if(rootsEnabled&&rootsPlan){const t=rootsPlan.stats;body.append(create('p','表示の根・糸 '+t.displayedEdges+' / 適格な確定辺 '+t.eligibleEdges+'、周期候補の節 '+t.displayedRhythms+'地点。表示上限あり。描かれない確定関係も台帳に残ります。','note'));}
 if(selected&&!selected.numericOnly)mountRecurrenceWitness(body,{getModel:scale=>recurrenceWitness(fragments,selected?.id,scale,scale===1?[]:macroMeasures().windows),canShowPair:canShowRecurrence,onShowPair:showRecurrencePair,openPoint:id=>{if(!worldById.has(id)){toast('この音は現在の地図に表示されていません。');return;}guideTo(id);info.close();}});
 else body.append(create('p','実録音の音のかけらを選ぶと、反復の織り目を見られます。','note'));
 if(view==='map'&&sphereMode==='off')body.append(panelButton('庭で根を見る',()=>{preset('bird');info.close();}));
 else body.append(panelButton('世界を見に行く',()=>info.close()));
 const e=create('details'),img=document.createElement('img');img.src='./roots-comparison.png';img.loading='lazy';img.className='specimen-sheet';img.alt='仮想数値による確定関係の根と周期候補の節の形の比較';e.append(create('summary','形の標本（数値診断）'),create('p','根と節を見やすくした仮想数値の診断図です。本番の景色ではありません。','note'),img);body.append(e);
}
function refreshMacroAccent(){
 const enabled=macroAccentScale&&!placementLens&&worldScale===1000&&(sphereMode!=='off'||view!=='map')&&world&&terrain;
 const key=enabled?[world,terrain,macroAccentScale,style,sphereMode]:null;
 if(key&&macroAccentKey&&key.every((x,i)=>x===macroAccentKey[i]))return;
 if(macroAccentLayer){macroAccentLayer.userData.dispose();macroAccentLayer.removeFromParent();macroAccentLayer=null;}
 macroAccentPlan=null;macroAccentKey=key;
 if(!enabled)return;
 const measureMap=new Map(macroMeasures().windows.map(w=>[w.support.memberIds[0]+'|'+w.scaleSeconds,w]));
 macroAccentPlan=buildMacroAccentPlan(world,terrain,macroAccentScale,style,sphereMode,measureMap);
 if(renderer){macroAccentLayer=buildMacroAccentLayer(macroAccentPlan);regionRoot.add(macroAccentLayer);}
}
function closeMacro(){macroScale=0;macroAccentScale=0;refreshMacroAccent();macroSelection=null;macroCacheWorld=null;macroCacheId=null;macroLayer.userData.clear();updateProjectBadge();}
function renderSelected(){
 refreshGuide();
 if(!selected&&$('m8Quick')){if(m8View.active)m8Close({resume:false});$('m8Quick').hidden=true;document.documentElement.dataset.m8Controls='false';}
 if(directBloomState&&selected?.id!==directBloomState.plan.id)closeDirectBloom();
 refreshMacroState();syncClusterBadge();
 refreshRoots();const n=selected;if(microWorldState&&n?.id!==microWorldState.selectedId)closeMicroWorld();if(!n){$('selectedLabel').disabled=true;$('microBtn').disabled=true;$('selectedLabel').textContent='音のかけらを探そう';$('selectedMeta').textContent='花・雲・光を触ると、元の断片が分かるよ。';$('playBtn').disabled=true;$('addScoreBtn').disabled=true;syncFlowerActions();updateViewHistoryUI();return;}
 const a=srcOf(n);$('selectedLabel').disabled=false;$('selectedLabel').textContent=(n.zone==='sky'?'空の音':n.zone==='ground'?'大地の音':n.zone==='horizon'?'境界の音':'未比較の音')+' ・ '+familyName(n)+' · '+selectedTime(n);
 $('selectedMeta').textContent= n.numericOnly?'数値サンプル（音声なし） · 関係 '+(n.neighbors?.length||0)+'本':(a?(notesReady?titleFor(notesState,a):a.name):'元録音')+' · '+(n.rmsDb===null?(n.shortOnly&&n.level?.silence!==true&&!n.shortVisual?.level?.silence?'音量未定義':'無音'):Number.isFinite(n.rmsDb)?n.rmsDb.toFixed(1)+' dBFS':'音量未定義')+' · '+(n.notComparable?'比較不能':placementLens?'別配置・順位のみ':'音色関係 '+(n.neighbors?.length||0)+'本');
 $('microBtn').disabled=!a||!!n.shortOnly||busy||metaBusy||storageMode==='archive';$('playBtn').disabled=!a||captureAudioBlocked();$('playBtn').textContent=playing?'■':'▷';$('addScoreBtn').disabled=coreMutationPending()||!a||busy||metaBusy||score.length>=MAX_SCORE;syncFlowerActions();updateViewHistoryUI();
}
function selectNode(id,visit=false){
 if(recurrencePair&&selected?.id!==id)closeRecurrencePair();
 if(contradictionView&&id!==contradictionView.anchorId)closeContradiction();
 if(selected?.id!==id){cancelMicro(false);closeMicroWorld();}
 const n=world.nodes.find(v=>v.id===id)||shortData.find(v=>v.id===id);if(!n)return;
 const token=beginViewMove('flower');let success=false;try{selected=n;renderSelected();refreshSelectionMarkers();
 if(visit&&worldById.has(n.id)&&n.valid&&!n.notComparable){manualNavigation();visitNode(n);}success=true;}finally{finishViewMove(token,success);}
}
function visitNode(n){if(renderer||cpu){if(sphereMode!=='off'){focusSphere(n);return;}const p=getPos(n);if(!p)return;const from=new THREE.Vector3(p.x+4,p.y+1.8,p.z+6);lookAt(from,p);footCamera=false;}
}
function updateGrowthBadge(){
 const btn=$('growthBtn'),back=$('growthReturn'),other=$('newScaleBtn');back.hidden=!growthBefore;
 const options=[1000,250,50].filter(s=>s!==worldScale).map(s=>({scale:s,count:(s===1000?fragments:shortData.filter(n=>n.scaleMs===s)).filter(n=>recentImportSources.has(n.sourceHash)&&!hiddenSourceHashes.has(n.sourceHash)).length})).filter(x=>x.count>0);
 nextGrowthScale=options[0]?.scale??null;other.hidden=nextGrowthScale===null;other.disabled=busy||metaBusy||backupBusy;if(options.length)other.textContent=(nextGrowthScale===1000?'1秒':nextGrowthScale+'ms')+'にも '+options[0].count+'件';
 const v0=growthRecord&&growthVisibility(growthRecord,growthBaseWorld||world||{nodes:[]});if(placementLens){btn.hidden=true;back.hidden=true;return;}btn.hidden=!growthRecord||!(v0.count||growthRecord.unsupported.length||v0.hidden.length);
 if(btn.hidden)return;
 const v=growthVisibility(growthRecord,world||{nodes:[]});$('growthCount').textContent=v.count?'育った場所 '+v.count:'追加記録 '+growthRecord.unsupported.length;
 btn.disabled=busy||metaBusy||backupBusy;back.disabled=btn.disabled;
}
function viewState(){
 return {sphereMode,view,fov:camera.fov,far:camera.far,comparisonLens,position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),up:camera.up.toArray(),controls:{...sphereControls},yaw,pitch,footCamera,selectedId:selected?.id??null,phase};
}
// These poses deliberately never enter metaFor, project revisions, or a world bookmark.
function navigationContext(){
 if(placementLens||!['ready','ephemeral'].includes(storageMode))return null;
 return [demo?(fragments.length?'numeric:'+String(fragments[0]?.id).slice(0,80):'empty'):'world:'+String(assets.keys().next().value),PROJECTION_VERSION,lens,worldScale].join('|');
}
function rememberNavigation(){
 const context=navigationContext();if(!context)return;
 const pose=navigationSavePose(context,viewState(),scoreAutoPose);
 if(navigationMemory.remember(context,pose))navigationMemory.setActiveMode(context,modeOf(pose));
}
function manualNavigation(){scoreAutoPose=null;if(typeof stopAutoStroll==='function')stopAutoStroll('manual-input');}
function autoStrollPose(){return {x:camera.position.x,y:camera.position.y,z:camera.position.z,yaw,pitch};}
function autoStrollRevision(){return [projectRevision,historyEpoch,geometrySerial,worldScale,lens,appearanceVersion,style].join('|');}
function autoStrollAllowed(){
 return !!world&&!!terrain&&!!objects&&!demo&&assets.size>0&&['ready','ephemeral'].includes(storageMode)&&!busy&&!metaBusy&&!coreMutationPending()&&!pendingImport&&!captureAudioBlocked()&&!inlineCaptureBlocked()&&!quietView&&!placementLens&&worldScale===1000&&sphereMode==='off'&&view==='walk'&&!animateWorld&&phase>=.999&&!renderingHalted&&!scoreState.playing&&!scoreState.pending&&!playing&&!pendingPlay&&!worldListenPlayer&&!wholeShortPlaying&&!microAudio&&!landingArmed;
}
function autoStrollRunning(){return autoStroll?.snapshot().state==='running';}
function autoStrollCurrent(){return !!autoStrollScope&&autoStrollScope.world===world&&autoStrollScope.terrain===terrain&&autoStrollScope.objects===objects&&autoStrollScope.renderWorld===renderWorld&&autoStrollScope.revision===autoStrollRevision();}
const AUTO_STROLL_REASONS={'manual-input':'手動操作で終了しました。','context-changed':'景色・観測の条件が変わったため終了しました。','support-changed':'先の地面を確認できないため停止しました。','start-not-supported-ground':'支持された地面に立ってから始めてね。','no-supported-visible-stops':'今の庭には歩いて巡れる実測地点がありません。','no-continuous-supported-route':'ここから連続して歩ける経路がありません。','too-many-nodes':'この庭の観測数では試験散歩を開始できません。','stopped':'自動散歩を終了しました。'};
function syncAutoStrollUI(force=false){
 const panel=$('autoStrollPanel');if(!panel)return;
 const a=autoStroll?.snapshot(),running=a?.state==='running',paused=a?.state==='paused',allowed=autoStrollAllowed();
 const message=running?'自動散歩 '+Math.min(a.index+1,a.total)+' / '+a.total+' 地点':paused?'一時停止中・手動操作で終了':autoStrollNotice||(!allowed?'平面の実測庭・完成表示で利用できます。':'支持された地面を、ゆっくり巡ります。');
 const key=[message,running,paused,allowed,sphereMode].join('|');if(!force&&key===autoStrollUIKey)return;autoStrollUIKey=key;
 $('autoStrollState').textContent=message;$('autoStrollStart').disabled=!allowed||running||paused;$('autoStrollStart').hidden=running||paused;
 $('autoStrollPause').hidden=!running&&!paused;$('autoStrollPause').disabled=paused&&!allowed;$('autoStrollPause').textContent=paused?'再開':'一時停止';
 $('autoStrollStop').hidden=!running&&!paused;
 if(running||paused)$('moveHint').textContent=running?'自動散歩中・手動操作で終了':'自動散歩を一時停止中';
 else $('moveHint').textContent=sphereMode==='outside'?'WASD / 方向キーで球を回す':'WASD / 方向キー · ドラッグで見回す';
}
function stopAutoStroll(reason='stopped'){
 if(!autoStroll)return;const a=autoStroll.snapshot();if(!['running','paused'].includes(a.state))return;
 autoStroll.stop(reason);autoStrollNotice=AUTO_STROLL_REASONS[reason]??AUTO_STROLL_REASONS.stopped;autoStrollScope=null;syncAutoStrollUI();frameGovernor.invalidate();
}
function pauseAutoStroll(){if(autoStrollRunning()){autoStroll.pause();syncAutoStrollUI();frameGovernor.invalidate();}}
function startAutoStroll(){
 if(!autoStrollAllowed()||autoStrollRunning()||autoStroll?.snapshot().state==='paused')return;
 const revision=autoStrollRevision(),pose=autoStrollPose();
 const plan=planAutoStroll({nodes:world.nodes,getVisiblePosition:getPos,terrain,pose,revision});
 if(!plan.ready){autoStrollNotice=AUTO_STROLL_REASONS[plan.reason]??'散歩の準備を確認できません。';syncAutoStrollUI();return;}
 // Never jump to the first node. A valid current pose is the route origin.
 autoStroll=createAutoStrollController({plan,terrain});autoStrollScope={world,terrain,objects,renderWorld,revision};autoStrollNotice='';scoreAutoPose=null;
 closeExplore();keys.clear();pressed.clear();pointerMap.clear();canvas.focus({preventScroll:true});
 autoStroll.start({pose:autoStrollPose(),revision:autoStrollRevision()});syncAutoStrollUI();frameGovernor.invalidate();
}
function resumeAutoStroll(){
 if(autoStroll?.snapshot().state!=='paused'||!autoStrollAllowed())return;
 if(!autoStrollCurrent()){stopAutoStroll('context-changed');return;}
 closeExplore();keys.clear();pressed.clear();pointerMap.clear();canvas.focus({preventScroll:true});
 const a=autoStroll.resume({pose:autoStrollPose(),revision:autoStrollRevision()});
 if(a.state==='stopped'){autoStrollNotice=AUTO_STROLL_REASONS[a.reason]??AUTO_STROLL_REASONS.stopped;autoStrollScope=null;}
 syncAutoStrollUI();frameGovernor.invalidate();
}
function autoStrollGuard(){
 if(!autoStroll||!['running','paused'].includes(autoStroll.snapshot().state))return;
 if(!autoStrollCurrent()||!autoStrollAllowed()||document.hidden){stopAutoStroll('context-changed');return;}
 if(autoStrollRunning()&&worldInputBlocked())pauseAutoStroll();
}
function stepAutoStroll(dt){
 if(!autoStrollRunning())return false;
 if(keys.size||pressed.size||pointerMap.size){stopAutoStroll('manual-input');return false;}
 autoStrollGuard();if(!autoStrollRunning())return true;
 const a=autoStroll.tick({dt,pose:autoStrollPose(),revision:autoStrollRevision()});
 if(a.state==='stopped'){autoStrollNotice=AUTO_STROLL_REASONS[a.reason]??AUTO_STROLL_REASONS.stopped;autoStrollScope=null;syncAutoStrollUI();return true;}
 const p=a.pose;camera.position.set(p.x,p.y,p.z);yaw=p.yaw;pitch=p.pitch;footCamera=true;camera.rotation.set(pitch,yaw,0,'YXZ');
 if(a.state==='complete'){autoStrollNotice='散歩が終わりました。';autoStrollScope=null;rememberNavigation();}
 syncAutoStrollUI();return true;
}
function clearLandingReturn(){landingBefore=null;}
function navigationMarker(){
 const m=viewMarker(sphereMode,sphereControls,camera.position.toArray(),yaw);
 return sphereMode==='off'&&view!=='walk'?{...m,...flatOverviewCenter(camera.position.toArray(),yaw,pitch)}:m;
}
function applyNavigationPose(pose,{refresh=true,surface=terrain}={}){
 manualNavigation();clearLandingReturn();cancelLanding();keys.clear();pressed.clear();pointerMap.clear();sphereMode=pose.sphereMode;view=pose.view;camera.fov=pose.fov;
 Object.assign(sphereControls,pose.controls);yaw=pose.yaw;pitch=pose.pitch;footCamera=pose.footCamera;
 if(sphereMode!=='off')sphereCameraPose(camera,sphereMode,sphereControls,surface);
 else {camera.far=160;camera.position.fromArray(pose.position);camera.quaternion.fromArray(pose.quaternion);camera.up.fromArray(pose.up);if(view==='walk'&&footCamera)camera.position.y=(surface?.userData.heightAt(camera.position.x,camera.position.z)??0)+2.45;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);}
 if(refresh)updateView();lastMapRender=0;frameGovernor.invalidate();
}
function navigateExplore(mode){
 const before=viewState(),old=modeOf(before);if(mode===old)return;
 rememberNavigation();manualNavigation();clearLandingReturn();const context=navigationContext(),prior=context&&navigationMemory.get(context,mode);
 if(prior){applyNavigationPose(prior);return;}
 // First trip to another projection: carry its virtual centre, not a physical location.
 const point=navigationMarker();
 if(mode==='outside'||mode==='inside'){
  setSphereMode(mode,false);camera.fov=mode==='outside'?49:70;
  Object.assign(sphereControls,{lon:wrapLon(clamp(point.x,-MAP_EXTENT,MAP_EXTENT)*Math.PI/MAP_EXTENT),lat:clamp(point.z*Math.PI/(2*MAP_EXTENT),-1.43,1.43)});
  if(mode==='outside')sphereControls.zoom=1;else if(before.sphereMode!=='inside'){sphereControls.heading=1.5;sphereControls.pitch=-.16;}
  sphereCameraPose(camera,mode,sphereControls,terrain);updateView();
 }else{
  sphereMode='off';view=mode;camera.fov=64;camera.far=160;camera.up.set(0,1,0);footCamera=false;cancelLanding();keys.clear();pressed.clear();pointerMap.clear();
  if(mode==='walk'){camera.position.set(clamp(point.x,-64,64),(terrain?.userData.heightAt(point.x,point.z)??0)+2.45,clamp(point.z,-64,64));yaw=before.sphereMode==='off'?before.yaw:-before.controls.heading;pitch=-.16;camera.rotation.set(pitch,yaw,0,'YXZ');footCamera=true;}
  else {const pose=flatOverviewPose(mode,point);lookAt(pose.position,pose.target);}
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);updateView();
 }
 lastMapRender=0;frameGovernor.invalidate();
}
function restoreNavigation(restoreActiveMode=false){const context=navigationContext(),current=modeOf(viewState()),mode=context&&restoreActiveMode?navigationMemory.getActiveMode(context)||current:current,pose=context&&navigationMemory.get(context,mode);if(pose)applyNavigationPose(pose);else if(restoreActiveMode&&mode!==current){const globe=mode==='inside'||mode==='outside';restoreDisplayMode({sphereMode:globe?mode:'off',view:globe?view:mode});}}
function restoreViewState(){
 if(!growthBefore)return;manualNavigation();clearLandingReturn();const old=growthBefore;growthBefore=null;
 stopScore();stopAudio();sphereMode=old.sphereMode;view=old.view;Object.assign(sphereControls,old.controls);
 camera.fov=old.fov;camera.far=old.far??camera.far;comparisonLens=old.comparisonLens??comparisonLens;camera.position.fromArray(old.position);camera.quaternion.fromArray(old.quaternion);camera.up.fromArray(old.up);
 yaw=old.yaw;pitch=old.pitch;footCamera=old.footCamera;selected=worldById.get(old.selectedId)||null;phase=old.phase;if(sphereMode!=='off')sphereCameraPose(camera,sphereMode,sphereControls,terrain);else camera.updateProjectionMatrix();updateView();renderSelected();syncTimeUI();updateGrowthBadge();toast('もとの視点に戻りました。');
}
function guideTo(id,garden=false,reason='growth'){
 const n=worldById.get(id);if(!n||n.notComparable||!n.valid){toast('この音は現在の地図に表示されていません。');return}
 const token=beginViewMove(reason==='nearby'?'nearby':'growth');let success=false;try{if(!growthBefore)growthBefore=viewState();
 if(garden){manualNavigation();clearLandingReturn();sphereMode='off';view='walk';camera.up.set(0,1,0);camera.fov=55;camera.updateProjectionMatrix();updateView();}
 selectNode(id,true);
 if(sphereMode==='outside'){camera.fov=Math.min(camera.fov,35);camera.updateProjectionMatrix();}
 if(info.open)info.close();
 updateGrowthBadge();success=true;toast(reason==='nearby'?'仮想地図の近くにある景色です。音の測定距離とは別です。':'この音から育った場所です。');}finally{finishViewMove(token,success);}
}
function growthRenderState(t){
 if(!growthRecord||placementLens)return null;
 const ids=growthVisibility(growthRecord,world).ids;
 return {ids,ageSec:Math.max(0,(t-growthRecord.created)/1000),mode:reduced||growthMarks?'static':'fade'};
}
function pick(x,y){if(pickWorldviewEvidence(x,y))return;if(cpu&&!renderer){const r=canvas.getBoundingClientRect();const id=(sphereMode!=='off'?sphereCPU:cpu).pick(x-r.left,y-r.top);if(id?.kind==='display-group'){lodGroup=id;openInfo('lod');}else if(id!=null)selectNode(id);return;}if(!renderer)return;const r=canvas.getBoundingClientRect();ndc.set((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2);raycaster.setFromCamera(ndc,camera);
 const roots=sphereMode!=='off'?[worldrium?.userData.objects]:view==='map'?[mapGroup]:[objects,atmosphere];
 const candidates=[];for(const g of roots)g?.traverse(o=>{if(Array.isArray(o.userData?.nodeIds)&&o.visible&&o.userData.selectable!==false)candidates.push(o)});
 const hits=raycaster.intersectObjects(candidates,false);
 for(const hit of hits){const id=hit.object.userData.nodeIds[hit.instanceId??0];if(id!=null){selectNode(id,false);return;}}
}
function stopAudio(){if(typeof worldSynth!=='undefined')worldSynth.quiet();++playToken;audioStartTask?.cancel();audioStartTask=null;audio.pause();playing=false;pendingPlay=false;playEnd=null;microAudio=false;playingSelectionId=null;playingSelectionLabel=null;$('playBtn').textContent='▷';syncMicroAudio();syncFlowerActions();}
function releaseClip(){audio.removeAttribute('src');audio.load();if(clipUrl)URL.revokeObjectURL(clipUrl);clipUrl=null;}
async function playSelection(){
 const n=selected,a=srcOf(n);if(!a||!n||captureLive()||(typeof inlineCaptureActive==='function'&&inlineCaptureActive())||(typeof captureOutputBlocked==='function'&&captureOutputBlocked()))return;
 if(playingSelectionId===n.id&&(playing||pendingPlay))return;stopWorldListening();stopScore();stopAudio();releaseClip();const source=resolveStoredInterval(a,n.id);if(!source){toast('この元録音の区間を確認できません。');return}
 const token=++playToken;pendingPlay=true;playingSelectionId=n.id;playingSelectionLabel=(notesReady?titleFor(notesState,a):a.name)+' '+selectedTime(n);syncFlowerActions();
 try{releaseClip();clipUrl=URL.createObjectURL(makeExcerpt(source.asset,source.node));audio.src=clipUrl;audioStartTask=boundedPlay(audio);await audioStartTask.promise;
 if(token!==playToken)return;audioStartTask=null;pendingPlay=false;playing=true;syncFlowerActions();
 }catch(e){if(token===playToken){stopAudio();releaseClip();toast('このWAV形式は端末の試聴機能で再生できませんでした。')}}
}
audio.addEventListener('ended',()=>{if(playing)stopAudio()});
audio.addEventListener('pause',()=>{if(playing&&audio.paused&&!audio.ended)stopAudio();});
audio.addEventListener('error',()=>{if((playing||pendingPlay)&&clipUrl&&(audio.src===clipUrl||audio.getAttribute('src')===clipUrl)&&audio.error){stopAudio();releaseClip();toast('元録音の再生に失敗しました。')}});
$('playBtn').addEventListener('click',playSelection);

async function runAnalysis(file,plan,job){
 const notice=(f,d)=>{if(importJob===job&&!job.abort.signal.aborted){updateProgress(f,d);importHUD.analysisProgress(f,d);}};
 const opts={onProgress:notice,signal:job.abort.signal,metadataBudgetBytes:plan.metadataBudgetBytes,knownHashes:plan.knownHashes,previewProgress:true};
 if(typeof Worker==='undefined')return analyzeWavBlob(file,opts);
 let worker;try{worker=new Worker('./m10-analysis-worker.mjs',{type:'module'})}catch(e){return analyzeWavBlob(file,opts)}
 const task=workerRequest(worker,{source:file,metadataBudgetBytes:plan.metadataBudgetBytes,knownHashes:plan.knownHashes,previewProgress:true},{signal:job.abort.signal,decode:m=>m?.progress!=null?{kind:'progress',progress:m.progress,detail:m.detail}:m?.error?{kind:'error',error:m.error}:m?.result?{kind:'result',value:m.result}:null,onProgress:m=>notice(m.progress,m.detail)});
 return task.promise;
}
function updateProgress(f,d){const hashing=d?.phase==='hash';$('progressBar').style.width=(100*(hashing ? .12*(d.totalBytes?d.hashedBytes/d.totalBytes:0):.12+.88*f)).toFixed(0)+'%';setStatus(hashing?'元録音を照合しています '+(d.hashedBytes/1048576).toFixed(1)+' / '+(d.totalBytes/1048576).toFixed(1)+' MiB':'音のかけらを調べています '+d.done+' / '+d.total)}
async function initProject({forPendingImport=false}={}){
 busy=true;let prepared=null;$('sourceTag').textContent='世界の保存状態を確認中';updateProjectBadge();setStatus('端末内の世界を確認しています…');
 try{
  const saved=await loadProject({...storeOptions,onRestoreProgress:event=>{
   if(event.phase==='read')setStatus('保存領域から世界を読み取っています…');
   else if(event.phase==='verify')setStatus('元録音を照合しています '+event.index+'/'+event.count+' · '+(event.bytes/1048576).toFixed(1)+' / '+(event.totalBytes/1048576).toFixed(1)+' MiB');
   else if(event.phase==='validate')setStatus('観測台帳・譜面・校正を確認しています…');
  }});storageMode='ready';
  if(saved&&saved.assets.length)rememberCommittedCore(saved.meta,saved.assets);
  if(saved&&saved.assets.length){
   if(saved.meta.version!=='soundrium-ledger-v1'||!Number.isSafeInteger(saved.meta.revision)||!Array.isArray(saved.meta.score)||!Array.isArray(saved.meta.hiddenSourceHashes))throw Error('保存済み世界の版が一致しません。');
   const restored=saved.assets.flatMap(fragmentRecords),restoredShort=saved.assets.flatMap(grainsFor),ids=new Set([...restored,...restoredShort].map(f=>f.id)),hashes=new Set(saved.assets.map(a=>a.hash));
   if(saved.meta.score.some(id=>!ids.has(id))||saved.meta.hiddenSourceHashes.some(h=>!hashes.has(h)))throw Error('保存済み譜面や録音層の参照が不完全です。');
   const hidden=new Set(saved.meta.hiddenSourceHashes),display=displayOf(saved.meta);setStatus('照合済みの元録音から景色を準備しています…');await allowRestorePaint();
   if(saved.compatibility?.mode==='archive-only'){
    assets=new Map(saved.assets.map(a=>[a.hash,a]));fragments=restored;shortData=restoredShort;score=saved.meta.score.slice();hiddenSourceHashes=hidden;projectRevision=saved.meta.revision;archiveMeta=saved.meta;demo=false;storageMode='archive';
    commitWorld(prepareWorld([],{},lens,style,new Set(),APPEARANCE_VERSION),true);$('sourceTag').textContent='保全中の世界 · '+assets.size+'件';setStatus('未対応の版です。元録音・譜面をしおりで保全できます。');$('fallback').textContent='この版の景色にはまだ対応していません。元の世界は書き換えません。';$('fallback').hidden=false;return;
   }
   prepared=prepareWorld(restored,saved.meta.calibrationByDomain||{},display.lens,display.style,hidden,display.appearanceVersion,{rows:restoredShort,shortCals:saved.meta.shortCalibrationByScale||{50:{},250:{}},scale:display.worldScale,placement:null,sourceAssets:saved.assets});
   assets=new Map(saved.assets.map(a=>[a.hash,a]));fragments=restored;shortData=restoredShort;demo=false;score=saved.meta.score.slice();hiddenSourceHashes=hidden;projectRevision=saved.meta.revision;appearanceMigrations=saved.meta.appearanceMigrations||[];
   if(forPendingImport){resetViewHistory();selected=null;growthRecord=null;growthBefore=null;placementBeforeView=null;placementCals.clear();placementPriorCals.clear();resetComposite();}
   restoreWithPreparedView(display,prepared,true);if(forPendingImport){renderSelected();refreshSelectionMarkers();}if(renderingHalted){storageMode='blocked';throw Error('描画停止');}$('sourceTag').textContent=assets.size+'件の録音';setStatus(fragments.length+'個の1秒のかけら・'+shortData.length+'個の短い区間を復元しました。');
  }else{
   // A confirmed empty latest world may be from another tab. Do not label
   // the old in-memory world "empty" while retaining its stale revision.
   if(forPendingImport&&(assets.size||committedCoreSnapshot||!demo)){
    const d={lens:'coarse',style:'garden',view:'walk',sphereMode:'off',worldScale:1000,appearanceVersion:M7_R3_APPEARANCE};
    prepared=prepareWorld([],{},d.lens,d.style,new Set(),d.appearanceVersion,{rows:[],shortCals:{50:{},250:{}},scale:1000,placement:null,sourceAssets:[]});
    assets=new Map();fragments=[];shortData=[];score=[];hiddenSourceHashes=new Set();projectRevision=saved?.meta.revision??0;appearanceMigrations=[];archiveMeta=null;demo=true;
    resetViewHistory();selected=null;growthRecord=null;growthBefore=null;placementBeforeView=null;placementCals.clear();placementPriorCals.clear();resetComposite();
    restoreWithPreparedView(d,prepared,false);renderSelected();if(!renderingHalted)committedCoreSnapshot=null;
   }
   if(forPendingImport)projectRevision=saved?.meta.revision??0;
   if(renderingHalted)throw Error('描画停止');$('sourceTag').textContent='まだ音のない世界';setStatus('まだ音のない世界。最初のWAVや録音で育ててみよう。');}
 }catch(e){
  releaseUnadopted(prepared);if(!committedCoreSnapshot)$('sourceTag').textContent='世界の状態を確認できません';
  storageMode=e.code==='unavailable'&&!committedCoreSnapshot?'ephemeral':'blocked';setStatus(committedCoreSnapshot?(forPendingImport?'表示の復元を確認できません。元WAVを保持したまま、もう一度この画面で保存を確かめてね。':'録音の照合は完了しましたが表示復元に失敗しました。世界のしおりで保全できます。再読み込みで確認してください。'):e.message||'端末内保存を確認できません。');
 }finally{busy=false;updateProjectBadge();if(!forPendingImport){void loadGrowthHistory();scheduleRevisionJournalCheck();}if(info.open&&!['notes','help','micro'].includes(panelKind))openInfo(panelKind);}
}
function cancelImport(){const j=importJob;if(!j||j.commit)return;if(j.batch)j.batch.cancelled=true;j.abort.abort();$('cancelImport').disabled=true;setStatus('観測を中断しています…');importHUD.update({phase:'analyze',message:'観測を中断しています…'});}
async function importFile(file,batch=null,nameHint=null,captureMetadata=null){
 const ingestedAt=Date.now();
 if(demo&&placementLens){await switchPlacement(null);if(placementLens)return IO.NOT_ADDED;}
 if(!file||busy||metaBusy||coreMutationPending()||pendingImport||storageMode==='blocked'||storageMode==='archive'||storageMode==='checking')return IO.NOT_ADDED;
 if(quietView)setQuietView(false);closeMicroWorld();stopScore();stopAudio();releaseClip();busy=true;updateProjectBadge();let prepared=null,committed=false,durable=false,record=null,error=null;const baseRevision=projectRevision,baseAssetOrder=[...assets.keys()],baseStorageMode=storageMode,temporary=baseStorageMode==='ephemeral';const job={abort:new AbortController(),batch,commit:false};importJob=job;$('cancelImport').hidden=false;$('cancelImport').disabled=false;
 importHUD.begin({name:file.name||nameHint||'元録音'});if(!info.open)canvas.focus({preventScroll:true});
 try{
  setStatus('元録音の長さと保存容量を確認しています…');importHUD.update({phase:'read',message:'元録音の長さと保存容量を確認しています…'});
  const plan=await preflightImport(file,{assets:[...assets.values()],meta:metaFor(),signal:job.abort.signal});
  setStatus('WAVを観測しています…');importHUD.update({phase:'analyze',done:0,total:plan.completeFragments,message:'WAVを観測しています…'});$('progress').hidden=false;$('progressBar').style.width='0%';
  let a=plan.completeFragments?await runAnalysis(file,plan,job):null;
  if(!a||a.unobservedTailFrames>0){setStatus('短い音の粒と残余を観測しています…');a=await buildShortSource(file,a,{onProgress:(f,d)=>{if(importJob===job&&!job.abort.signal.aborted){updateProgress(f,d);importHUD.analysisProgress(f,d,{short:true});}},signal:job.abort.signal})}
  if(job.abort.signal.aborted){const e=Error('観測を中断しました。');e.name='AbortError';throw e}if(assets.has(a.hash))throw Error('この録音は、すでにこの世界にあります。');
  if(!demo&&fragments.length+a.fragments.length>MAX_PROJECT_FRAGMENTS)throw Error('研究版は合計360個（約360秒）までの断片に対応。現在の世界は保持します。');
  record={hash:a.hash,file,name:typeof file.name==='string'&&file.name.trim()?file.name:typeof nameHint==='string'&&nameHint.trim()?nameHint:'source.wav',analysis:a,provenance:captureMetadata?.terminalVerified===false?undefined:makeSourceProvenance(a,{ingestedAt,captureMetadata})};const wasDemo=demo,candidate=fragmentRecords(record),incoming=wasDemo?candidate:[...fragments,...candidate],newGrains=grainsFor(record),incomingShort=[...shortData,...newGrains];
  if(!shortPointLimitOK([...assets.values(),record]))throw Error('短い粒の観測上限（各尺度360）を超えています。元の世界は保持します。');
  const names=[...assets.keys(),a.hash],hidden=wasDemo?new Set():hiddenSourceHashes;
  const nextScale=wasDemo&&!candidate.length?(newGrains.some(n=>n.scaleMs===50)?50:newGrains.some(n=>n.scaleMs===250)?250:50):worldScale;
  const worldBefore=wasDemo||nextScale!==worldScale?null:growthBaseWorld||world;
  const historyBefore={revision:projectRevision,sources:[...assets.keys()],rows:wasDemo?[]:fragments,grains:shortData,cals:wasDemo?{}:calByLens,shortCals:shortCalibrationByScale,appearance:appearanceVersion,style,lens};
  const proposedAssets=[...assets.values(),record];
  assertMetadataBudget(metaFor({cals:wasDemo?{}:calByLens,scale:nextScale,grainRows:incomingShort,order:names,hidden,entries:score}),proposedAssets);
  importHUD.update({phase:'prepare',message:'音の定規を裏側で計算しています。今の庭はそのままです。'});
  const numericBase=await prepareNumericalBase({fragments:incoming,calibration:wasDemo?{}:calByLens,rows:incomingShort,shortCals:shortCalibrationByScale,lens,scale:nextScale,hiddenSourceHashes:[...hidden],appearance:appearanceVersion,placement:wasDemo?null:placementLens,sourceMetadata:proposedAssets.map(a=>({hash:a.hash,sourceRate:a.analysis.sampleRate,frameCount:a.analysis.frameCount}))},job);
  abortPreparation(job.abort.signal);
  importHUD.update({phase:'prepare',message:numericBase?'新しい景色を組み立てています。今の庭はそのままです。':'端末で数値と景色を順番に準備します。'});
  prepared=await runStagedPreparation(prepareWorldSteps(incoming,wasDemo?{}:calByLens,lens,style,hidden,appearanceVersion,{rows:incomingShort,scale:nextScale,placement:wasDemo?null:placementLens,sourceAssets:proposedAssets,numericBase}),{signal:job.abort.signal,isCurrent:()=>importJob===job&&projectRevision===baseRevision&&storageMode===baseStorageMode&&!renderingHalted,onStage:step=>{if(importJob===job&&!job.abort.signal.aborted)importHUD.update({phase:'prepare',message:step.label});}});
  abortPreparation(job.abort.signal);
  // G0b.7 research: existing normal walk view only; first demo, placement,
  // short grain, bird, map and sphere contexts retain their original path.
  if(typeof prepareCooperativeLandformsCandidate==='function'&&!wasDemo&&nextScale===1000&&prepared.chosenPlacement===null&&sphereMode==='off'&&view==='walk'&&landAppearances.has(appearanceVersion)&&prepared.groups[0]&&(renderer||cpu)){
   const candidateStyle=style,candidateMode=sphereMode,candidateView=view;
   const current=()=>importJob===job&&projectRevision===baseRevision&&storageMode===baseStorageMode&&!renderingHalted&&style===candidateStyle&&sphereMode===candidateMode&&view===candidateView;
   importHUD.update({phase:'prepare',message:'大地の装飾を準備しています。今の庭はそのままです。'});
   try{prepared.landformsCandidate=await prepareCooperativeLandformsCandidate(prepared.art||prepared.next,prepared.groups[0],candidateStyle,candidateMode,candidateView,{signal:job.abort.signal,isCurrent:current,onStage:step=>{if(current()&&!job.abort.signal.aborted)importHUD.update({phase:'prepare',message:step.label});}});}
   catch(error){abortPreparation(job.abort.signal);if(!current())throw error;console.warn('Detached landforms preparation unavailable; use exact existing plan',error);}
  }
  abortPreparation(job.abort.signal);
  const assertImportBase=()=>{
   if(renderingHalted||storageMode!==baseStorageMode||importJob!==job||projectRevision!==baseRevision||baseAssetOrder.join('|')!==[...assets.keys()].join('|'))throw Error('世界または表示の状態が変わったため、元録音を保持して追加を中断しました。');
  };
  assertImportBase();
  const m=metaFor({cals:prepared.cals,shortCals:prepared.shortCals,scale:nextScale,grainRows:incomingShort,order:names,hidden,entries:score});assertMetadataBudget(m,proposedAssets);job.commit=true;$('cancelImport').hidden=true;setStatus('録音と地図を端末に保存しています…');importHUD.update({phase:'preserve',message:temporary?'一時表示の準備中（端末保存なし）':'録音と地図を端末に保存しています…'});
  await yieldPreparationFrame(); // no world/ledger mutation yet; cancellation boundary is closed.
  assertImportBase(); // rendering can halt while the main thread yields.
  if(baseStorageMode==='ready'){await appendAsset(record,m,storeOptions);durable=true;projectRevision=m.revision;rememberCommittedCore(m,proposedAssets);if(renderingHalted||storageMode!==baseStorageMode)throw Error('元録音の保存完了後、景色の表示が停止しました。');}
  if(wasDemo){resetViewHistory();demo=false;selected=null;placementBeforeView=null;placementCals.clear();placementPriorCals.clear();resetComposite();renderSelected();}
  assets.set(a.hash,record);fragments=incoming;shortData=incomingShort;hiddenSourceHashes=hidden;
  growthRecord=recordGrowth(worldBefore,prepared.growthBase||prepared.next,a.hash,batch?.record||null,performance.now(),durable?currentGrowthWitnessView(nextScale,hidden):null);
  if(batch)batch.record=growthRecord;recentImportSources=new Set(growthRecord.sources);growthBefore=null;growthMarks=false;
  importHUD.update({phase:'commit',durable,message:durable?'保存済みの世界へ切り替えています…':'一時表示の世界へ切り替えています…'});
  commitWorld(prepared,wasDemo);if(renderingHalted)throw Error('描画停止');committed=true;if(durable){const after={revision:projectRevision,sources:names,rows:incoming,grains:incomingShort,cals:prepared.cals,shortCals:prepared.shortCals,appearance:appearanceVersion,style,lens};enqueueImportSidecars(historyBefore,after,record,candidate,newGrains);}$('sourceTag').textContent=assets.size===1?record.name:assets.size+'件の録音';
  const invalid=candidate.filter(f=>!f.valid).length;
  setStatus(candidate.length+'個の1秒のかけら・'+newGrains.length+'個の短い区間を追加'+(invalid?'（1秒比較不能 '+invalid+'）':'')+'。'+(storageMode==='ready'?' 保存済み。':' 一時モード。'));
  toast(growthRecord.added.length?'新しい録音層が育ちました。「育った場所」から見つけられます。':nextGrowthScale!==null?'現在とは別の尺度が育ちました。上の案内で見に行けます。':newGrains.length?'短い音は粒の庭から見つけられます。':'録音は保存しました。比較可能な景色は増えていません。');
 }catch(e){
  error=e;releaseUnadopted(prepared);
  const outcome=classifyImportOutcome({durable,displayed:false,adopting:!!prepared&&adoptionStartedWorlds.has(prepared),temporary,errorCode:e?.code});
  if(outcome===IO.NOT_ADDED&&typeof summarizeDImportIssue==='function'&&typeof lastDImportIssue!=='undefined'){
   const issue=summarizeDImportIssue(e);if(issue)lastDImportIssue=issue;
  }
  if([IO.UNKNOWN,IO.SAVED_VIEW_ERROR,IO.TEMPORARY_VIEW_ERROR].includes(outcome)){
   storageMode='blocked';
   pendingImport={file,record,baseRevision,baseAssetOrder,nameHint,captureMetadata,outcome,check:null};
   const msg=importOutcomeNotice(outcome,{held:true});setStatus(msg);toast(msg);
  }else{toast(e.message||'WAVを読み込めませんでした。');setStatus((e.message||'取り込みは未完了。')+' '+importOutcomeNotice(outcome));blockStorageFailure(e);}
  committed=false;
 }
 finally{if(importJob===job){importJob=null;importHUD.finish();}$('cancelImport').hidden=true;busy=false;$('file').value='';$('progress').hidden=true;updateProjectBadge();}
 const outcome=classifyImportOutcome({durable,displayed:committed,adopting:!!prepared&&adoptionStartedWorlds.has(prepared),temporary,errorCode:error?.code});
 if(pendingImport===null&&outcome===IO.TEMPORARY)setStatus(importOutcomeNotice(outcome));
 return outcome;
}
$('importBtn').onclick=()=>{if(captureAudioBlocked())return;if(worldSynth.enabled)void worldSynth.unlock();if(!busy&&!metaBusy&&!coreMutationPending()&&!['blocked','archive','checking'].includes(storageMode))openInfo('add-sound',true)};
function notifyUnstartedImports(remaining){
 if(!remaining.length)return;
 const names=remaining.map(file=>file.name||'名称不明のWAV');
 const msg='残り'+names.length+'件はまだ加えていません（'+names.join('、')+'）。元のファイルから再開できます。';
 if(pendingImport)pendingImport.unstartedNames=names;
 setStatus(msg);toast(msg);if(pendingImport&&info.open&&panelKind==='import-recovery')openInfo('import-recovery');
}
async function importChosenFiles(chosen){
 const batch={record:null,cancelled:false};
 for(let i=0;i<chosen.length;i++){
  if(batch.cancelled){notifyUnstartedImports(chosen.slice(i));break;}
  const outcome=await importFile(chosen[i],batch);
  if(storageMode==='blocked'||pendingImport||batch.cancelled||outcome===IO.UNKNOWN){notifyUnstartedImports(chosen.slice(i+1));break;}
  if(!await waitImportSidecars()){
   toast('派生記録の終了を確認できないため、残りの録音の追加を止めました。元のファイルから再開できます。');notifyUnstartedImports(chosen.slice(i+1));break;
  }
 }
}
$('cancelImport').onclick=cancelImport;$('file').addEventListener('change',e=>void importChosenFiles([...e.target.files]));
const displayLocked=()=>busy||metaBusy||['archive','blocked','checking'].includes(storageMode);
// A view-only change does not change the observation/score identity or cause
// a full recording-ledger CAS. The existing core display fields remain valid
// fallback/defaults for old clients and are written on the next core save.
async function saveViewChange(action){
 if(displayLocked())return false;
 metaBusy=true;updateProjectBadge();const before=viewState(),beforeLanding=landingBefore,beforeScoreAutoPose=scoreAutoPose;
 try{action();rememberNavigation();return true;}
 catch(e){
  landingBefore=beforeLanding;scoreAutoPose=beforeScoreAutoPose;sphereMode=before.sphereMode;view=before.view;Object.assign(sphereControls,before.controls);camera.fov=before.fov;camera.far=before.far??camera.far;camera.position.fromArray(before.position);camera.quaternion.fromArray(before.quaternion);camera.up.fromArray(before.up);yaw=before.yaw;pitch=before.pitch;footCamera=before.footCamera;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);try{updateView();rememberNavigation();}catch(renderError){storageMode='blocked';setStatus('視点の復帰を確認できません。元録音は保全画面から確認できます。');console.warn('View recovery failed',renderError);}toast(e.message||'視点を変更できませんでした。');return false;}
 finally{metaBusy=false;updateProjectBadge();}
}
async function changeDisplay(kind,next){
 if(displayLocked()||coreMutationPending())return;rememberNavigation();metaBusy=true;updateProjectBadge();let prep=null;const revisionBefore=projectRevision;
 try{const nextStyle=kind==='style'?next:style,nextLens=kind==='lens'?next:lens;
  prep=prepareWorld(fragments,calByLens,nextLens,nextStyle);
  if(!demo&&storageMode==='ready')await persistMeta({...metaFor({cals:prep.cals,shortCals:prep.shortCals}),style:nextStyle,lens:nextLens});
  style=nextStyle;lens=nextLens;commitWorld(prep);if(kind==='lens'){restoreNavigation();rememberNavigation();}prep=null;toast(kind==='style'?(mixedAppearance(appearanceVersion)?'同じ混成世界の顔料を変えました。':style==='garden'?'庭の世界':'光と結晶の世界（同じ観測データ）'):(lens==='coarse'?'粗い8帯域の地理':'細かな32帯域の地理'));
 }catch(e){adoptionFailure(e,prep,revisionBefore);toast(e.message||'表示を変更できませんでした。');}
 finally{metaBusy=false;updateProjectBadge();}
}
$('styleBtn').addEventListener('click',()=>void changeDisplay('style',style==='garden'?'abstract':'garden'));
function syncExploreUI(){
 const outside=sphereMode==='outside',inside=sphereMode==='inside';
 $('landingBtn').hidden=!outside;$('landingBtn').setAttribute('aria-pressed',String(landingArmed));
 $('returnExplore').hidden=!(sphereMode==='inside'&&landingBefore);
 $('miniMapCurrent').textContent=outside?'● 視点中心':'● 現在地';
 $('miniMapHint').textContent=outside?'地図を押して球を回す':'地図を押して移動（仮想位置）';
 $('nearestScenery').disabled=!world?.nodes.some(n=>n.valid&&!n.notComparable&&!n.visualUnsupported&&n.zone!=='sky');
 $('moveHint').textContent=outside?'WASD / 方向キーで球を回す':'WASD / 方向キー · ドラッグで見回す';
 if(typeof syncAutoStrollUI==='function')syncAutoStrollUI(true);
 for(const b of $('exploreMenu').querySelectorAll('[data-explore]'))b.setAttribute('aria-pressed',String(b.dataset.explore===(sphereMode==='off'?view:sphereMode)));
 if(outside){for(const [id,name] of Object.entries({forward:'北側を見渡す',back:'南側を見渡す',left:'左側を見渡す',right:'右側を見渡す'}))$(id).setAttribute('aria-label',name)}
 else for(const [id,name] of Object.entries({forward:'前へ歩く',back:'後ろへ歩く',left:'左へ移動',right:'右へ移動'}))$(id).setAttribute('aria-label',name);
}
function getMapMarker(){return navigationMarker();}
function renderMinimap(t){if(quietView||!$('miniMapPanel').open||t-lastMapRender<120)return;lastMapRender=t;if(world){const m=getMapMarker(),key=[world,sphereMode,m.x,m.z,m.angle,m.overview];if(mapDirty.changed(key)){minimap.render(world,m,sphereMode!=='off');mapDirty.commit(key);}}}
$('miniMapPanel').addEventListener('toggle',()=>{lastMapRender=0;frameGovernor.invalidate()});
$('miniMapCanvas').addEventListener('click',e=>{
 if(info.open||displayLocked()||quietView)return;
 const token=beginViewMove('minimap');const r=e.currentTarget.getBoundingClientRect(),p=worldPoint(e.clientX-r.left,e.clientY-r.top,sphereMode!=='off',r.width,r.height);
 manualNavigation();keys.clear();pressed.clear();cancelLanding();
 if(sphereMode!=='off'){sphereControls.lon=wrapLon(p.x*Math.PI/MAP_EXTENT);sphereControls.lat=clamp(p.z*Math.PI/(2*MAP_EXTENT),-1.43,1.43);sphereCameraPose(camera,sphereMode,sphereControls,terrain);}
 else {if(view==='walk'){camera.position.x=p.x;camera.position.z=p.z;camera.position.y=(terrain?.userData.heightAt(p.x,p.z)??0)+2.45;footCamera=true;}else{const pose=flatOverviewPose(view,p);lookAt(pose.position,pose.target);}camera.updateMatrixWorld(true);}
 lastMapRender=0;frameGovernor.invalidate();canvas.focus({preventScroll:true});finishViewMove(token,true);
});
$('nearestScenery').onclick=()=>{
 if(info.open||displayLocked())return;
 const n=nearestScenery(world?.nodes,getMapMarker(),sphereMode!=='off');if(!n){toast('まだ近くに景色はありません。');return;}
 // Existing guide selects the exact source-linked node; nearest means virtual
 // map position, never acoustic similarity or physical location.
 guideTo(n.id,false,'nearby');lastMapRender=0;frameGovernor.invalidate();canvas.focus({preventScroll:true});
};
function setQuietView(on){
 if(on&&typeof stopAutoStroll==='function')stopAutoStroll('context-changed');
 if(on&&inlineCaptureActive()){toast('録音中は停止ボタンを表示します。');return;}
 if(on&&importJob){toast('観測中は進捗と中断ボタンを表示します。');return;}
 quietView=!!on;menuCoordinator.closeAll();clearWorldviewFrame();closeWorldview();if(quietView){closeDirectBloom();closeRecurrencePair();echoOverlay?.clear();}cancelLanding();closeExplore();keys.clear();pressed.clear();pointerMap.clear();
 document.documentElement.dataset.quietScene=quietView?'true':'false';$('quietSceneControls').hidden=!quietView;
 if(!quietView)stopWorldListening();
 syncQuietControls();
 $('quietViewBtn').setAttribute('aria-pressed',String(quietView));frameGovernor.invalidate();
 canvas.focus({preventScroll:true});
}
$('quietViewBtn').onclick=()=>setQuietView(true);
$('exitQuietView').onclick=()=>setQuietView(false);
const canQuietWorld=()=>!demo&&worldScale===1000&&!placementLens&&world&&mixedAppearance(appearanceVersion)&&!['checking','archive','blocked'].includes(storageMode);
function syncQuietControls(){
 $('quietSound').disabled=!(lastSynthPlan?.measured??0)||!!worldListenPlayer||busy||metaBusy;
 $('quietScore').disabled=!score.length||scoreState.playing||scoreState.pending||busy||metaBusy||storageMode==='archive';
 $('quietStop').disabled=!(worldSynth.enabled||worldListenPlayer||scoreState.playing||scoreState.pending||playing||pendingPlay);
}
$('quietSound').onclick=()=>{
 if(captureAudioBlocked()||!quietView||!soundmapPlan().measured)return;
 stopWorldListening();stopScore();stopAudio();releaseClip();worldSynth.setEnabled(true);void worldSynth.unlock();syncQuietControls();
};
$('quietScore').onclick=()=>{stopWorldListening();startScore(0);syncQuietControls()};
$('quietStop').onclick=()=>{worldSynth.setEnabled(false);stopWorldListening();stopScore();stopAudio();releaseClip();syncQuietControls()};

function scenicContext(){
 return {scale:worldScale,lens,style,appearance:appearanceVersion,projection:PROJECTION_VERSION,placement:placementLens||'',sources:demo?'demo':JSON.stringify([...assets.keys()].filter(h=>!hiddenSourceHashes.has(h)))};
}
const sceneLabel=p=>p.sphereMode==='inside'?'球内散歩':p.sphereMode==='outside'?'球外':p.view==='walk'?'平面散歩':p.view==='bird'?'平面鳥瞰':'観測座標';
async function restoreScenery(row){
 if(displayLocked())return;
 const oldContext=!contextMatches(row.context,scenicContext()),pose=row.pose;
 const alignFeet=m6Family(appearanceVersion)&&pose.sphereMode==='off'&&pose.view==='walk'&&pose.footCamera;
 if(info.open)info.close();
 const saved=await saveViewChange(()=>{
  manualNavigation();clearLandingReturn();cancelLanding();keys.clear();pressed.clear();sphereMode=pose.sphereMode;view=pose.view;camera.fov=pose.fov;
  Object.assign(sphereControls,pose.controls);yaw=pose.yaw;pitch=pose.pitch;footCamera=pose.footCamera;
  if(sphereMode!=='off')sphereCameraPose(camera,sphereMode,sphereControls,terrain);
  else {camera.far=160;camera.position.fromArray(pose.position);camera.quaternion.fromArray(pose.quaternion);camera.up.fromArray(pose.up);if((oldContext||alignFeet)&&view==='walk'&&footCamera)camera.position.y=(terrain?.userData.heightAt(camera.position.x,camera.position.z)??0)+2.45;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);}
  updateView();lastMapRender=0;frameGovernor.invalidate();
 });
 if(!saved)return;
 toast(oldContext?'今の世界のまま保存した視点に移動しました（地図の条件は保存時と異なります）。':alignFeet?'保存した視点に移動しました（高さは現在の地形に合わせました）。':'景色のしおりを開きました。');
 canvas.focus({preventScroll:true});
}
function renderScenery(){
 body.append(create('p','今の視点・画角を、この端末に名前付きで保存します。世界を育てた後も同じ場所を訪れられます。録音や表示層、尺度、造形は変えません。','note'));
 const form=create('form',null,'scenery-form'),input=create('input');input.type='text';input.maxLength=60;input.placeholder='景色の名前';input.value=sceneLabel(viewState())+' '+new Date().toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'});input.required=true;input.setAttribute('aria-label','景色の名前');
 const add=create('button','いまの景色を保存');add.type='submit';form.append(input,add);body.append(form);
 const list=create('div',null,'scenery-list'),status=create('p',null,'note');status.setAttribute('role','status');body.append(status,list);
 const draw=()=>{list.replaceChildren();let rows;try{rows=readScenery(localStorage);}catch(e){status.textContent=e.message||'端末の保存領域を確認できません。';add.disabled=true;return}
  status.textContent=rows.length+' / 48件 · 端末内に保存（世界のしおりとは別）';
  if(!rows.length)list.append(create('p','まだ景色のしおりがありません。','note'));
  for(const row of rows){const item=create('div',null,'scenery-item'),go=create('button'),name=create('b',row.name),meta=create('small',sceneLabel(row.pose)+' · '+(row.context.scale===1000?'1秒':row.context.scale+'ms')+(contextMatches(row.context,scenicContext())?'':' · 地図の条件が異なる'));
   go.type='button';go.append(name,meta);go.onclick=()=>void restoreScenery(row);const del=create('button','削除');del.type='button';del.setAttribute('aria-label',row.name+'を削除');del.onclick=()=>{try{removeScenery(localStorage,row.id);draw();toast('景色のしおりを削除しました。')}catch(e){toast(e.message||'削除できませんでした。')}};item.append(go,del);list.append(item);
  }
 };
 form.onsubmit=e=>{e.preventDefault();const name=input.value.trim();if(!name)return;
  try{saveScenery(localStorage,{id:crypto.randomUUID(),name,created:Date.now(),pose:viewState(),context:scenicContext()});draw();toast('この景色を端末に保存しました。');}
  catch(err){status.textContent=err.message||'端末に保存できませんでした。';}
 };
 draw();
 mountSceneryPack(body,{getRows:()=>readScenery(localStorage),currentSourceOrder:()=>[...assets.keys()],currentContext:scenicContext,onNotice:toast});
}
$('sceneryBtn').onclick=()=>{closeExplore();openInfo('scenery')};
function hideLandingPreview(){$('landingMarker').hidden=true;}
function cancelLanding(){landingArmed=false;explorationGestures?.invalidate();$('landingMarker').hidden=true;$('landingHint').hidden=true;$('landingBtn').setAttribute('aria-pressed','false');canvas.classList.remove('landing-armed');}
function armLanding(){if(sphereMode!=='outside'||displayLocked())return;landingArmed=true;menuCoordinator.closeAll();$('landingHint').hidden=false;$('landingBtn').setAttribute('aria-pressed','true');canvas.classList.add('landing-armed');}
function landingAt(x,y){
 const r=canvas.getBoundingClientRect(),xx=x-r.left,yy=y-r.top,base=globeLanding(camera,r.width,r.height,xx,yy);
 if(!base)return null;
 const ray=globeLandRay(camera,r.width,r.height,xx,yy);
 // The globe is transparent: prioritize a visible actual patch (near or rear)
 // rather than landing blindly on the glass in front of an island.
 const p=renderer?ray.intersectObject(worldrium?.userData.innerTerrain??new THREE.Group(),false)[0]?.point:sphereCPU?.landRay?.(ray.ray);
 return p?{...landingCoordinates(p),terrainHit:true}:base;
}
function showLanding(x,y){const p=landingAt(x,y),m=$('landingMarker');m.hidden=!p;if(p){m.style.left=x+'px';m.style.top=y+'px';m.classList.toggle('unmeasured',!p.terrainHit&&(terrain?.userData.supportAt(p.x,p.z)??0)<=.006);}return p;}
async function landAt(x,y){
 if(sphereMode!=='outside'||!landingArmed||displayLocked())return;
 const p=landingAt(x,y);if(!p){toast('球の上に人マークを置いてね。');return;}
 if(displayLocked())return;
 const token=beginViewMove('landing'),before=viewState();rememberNavigation();manualNavigation();cancelLanding();
 const landed=await saveViewChange(()=>{setSphereMode('inside',false);landingBefore=before;camera.fov=70;Object.assign(sphereControls,{lon:p.lon,lat:p.lat,heading:0,pitch:-.16});sphereCameraPose(camera,'inside',sphereControls,terrain);updateView()});
 finishViewMove(token,landed===true&&sphereMode==='inside');if(sphereMode!=='inside'){landingBefore=null;syncExploreUI();}else{canvas.focus({preventScroll:true});toast(p.terrainHit||(terrain?.userData.supportAt(p.x,p.z)??0)>.006?'ここから散歩を始めます。':'未観測の場所です。仮想の海面から見渡します。');}
}
function setExploreOpen(open){menuCoordinator.set('exploreMenu',open);if(open){pauseAutoStroll();keys.clear();pressed.clear();syncAutoStrollUI();}}
function closeExplore(){setExploreOpen(false);}
$('viewBtn').setAttribute('aria-controls','exploreMenu');$('viewBtn').setAttribute('aria-expanded','false');
$('viewBtn').addEventListener('click',()=>{closeWorldview();cancelLanding();setExploreOpen($('exploreMenu').hidden);keys.clear();pressed.clear()});
$('closeExplore').onclick=()=>{closeExplore();$('viewBtn').focus({preventScroll:true})};
$('exploreSpeed').onchange=e=>{walkSpeed=Number(e.target.value)||1};
$('autoStrollStart').onclick=startAutoStroll;$('autoStrollPause').onclick=()=>{if(autoStrollRunning())pauseAutoStroll();else resumeAutoStroll();};$('autoStrollStop').onclick=()=>stopAutoStroll();
$('exploreMenu').querySelectorAll('[data-explore]').forEach(b=>b.onclick=()=>{const mode=b.dataset.explore;closeExplore();if(mode===modeOf(viewState())){canvas.focus({preventScroll:true});return;}const token=beginViewMove('explore');void saveViewChange(()=>{
 navigateExplore(mode);
 }).then(ok=>finishViewMove(token,ok));canvas.focus({preventScroll:true})});
$('resetExplore').onclick=()=>{manualNavigation();cancelLanding();if(sphereMode==='off'){preset(view);}else if(sphereMode==='outside'){Object.assign(sphereControls,{lon:.42,lat:.18,zoom:1});camera.fov=49;sphereCameraPose(camera,sphereMode,sphereControls,terrain);}else{sphereControls.pitch=0;camera.fov=70;sphereCameraPose(camera,sphereMode,sphereControls,terrain);} rememberNavigation();closeExplore();canvas.focus({preventScroll:true})};
$('returnExplore').onclick=()=>{if(!landingBefore||sphereMode!=='inside'||displayLocked())return;rememberNavigation();const old=landingBefore;closeExplore();void saveViewChange(()=>{manualNavigation();setSphereMode('outside',false);Object.assign(sphereControls,old.controls);camera.fov=old.fov;sphereCameraPose(camera,'outside',sphereControls,terrain);updateView()});canvas.focus({preventScroll:true})};
$('cancelLanding').onclick=()=>{cancelLanding();canvas.focus({preventScroll:true})};
const peg=$('landingBtn');
peg.addEventListener('click',e=>{if(e.detail===0)armLanding()});

$('sphereBtn').addEventListener('click',()=>{
 if(!unifiedNavigation&&sphereMode==='inside'&&landingBefore){$('returnExplore').click();return;}
 const token=beginViewMove('explore');void saveViewChange(()=>navigateExplore(sphereMode==='inside'?'outside':sphereMode==='off'?'outside':'inside')).then(ok=>finishViewMove(token,ok));
});
$('lensBtn').addEventListener('click',()=>void changeDisplay('lens',lens==='coarse'?'detail':'coarse'));
async function changeAppearance(target){
 if(coreMutationPending()||busy||metaBusy||['checking','blocked','archive'].includes(storageMode))return;
 if(!appearanceRegistry.has(target)||target===appearanceVersion)return;
 // One explicit action, a reversible rendering choice, never an automatic migration.
 let prepared=null,revisionBefore=null,revisionDurable=false;metaBusy=true;updateProjectBadge();
 try{
  if(!demo&&storageMode==='ready')revisionBefore=revisionSnapshot();
  prepared=prepareWorld(fragments,calByLens,lens,style,hiddenSourceHashes,target);
  if(!demo&&storageMode==='ready'){
   const result=await upgradeProjectAppearance({expectedRevision:projectRevision,expectedAppearanceVersion:appearanceVersion,expectedAssetOrder:[...assets.keys()],targetAppearanceVersion:target,confirm:true},storeOptions);
   projectRevision=result.meta.revision;appearanceMigrations=result.meta.appearanceMigrations||[];revisionDurable=true;rememberCommittedCore(result.meta);
  }
  appearanceVersion=target;if(m7Active())resetM7Time();commitWorld(prepared);prepared=null;if(revisionDurable)await recordWorldRevision(revisionBefore,revisionSnapshot(),{kind:'G'});toast(appearanceRegistry.get(target).label+'に切り替えました。原音・地図・譜面は同じです。');if(info.open)info.close();
 }catch(e){adoptionFailure(e,prepared,revisionBefore?.revision??null);toast(e.message||'造形を変更できませんでした。')}
 finally{metaBusy=false;updateProjectBadge()}
}
$('appearanceBtn').onclick=()=>openInfo('appearance');
function setWorldview(next=worldview.mode,together=worldview.together){
 worldview=worldviewState(next,together);clearWorldviewFrame();
 document.documentElement.dataset.worldview=worldview.mode;
 $('worldviewBtn').textContent='世界観：'+WORLDVIEW_LABELS[worldview.mode];
 $('worldviewEvidenceTogether').checked=worldview.together;
 for(const b of $('worldviewMenu').querySelectorAll('[data-worldview]'))b.setAttribute('aria-pressed',String(b.dataset.worldview===worldview.mode));
 $('worldviewCanvas').hidden=!worldview.structure&&!worldview.evidence;
 $('worldviewLegend').hidden=$('worldviewCanvas').hidden;
 frameGovernor.invalidate();
}
function closeWorldview(){menuCoordinator.set('worldviewMenu',false);}
$('worldviewBtn').setAttribute('aria-controls','worldviewMenu');$('worldviewBtn').setAttribute('aria-expanded','false');
$('worldviewBtn').onclick=()=>{ const panel=$('worldviewMenu');menuCoordinator.set('worldviewMenu',panel.hidden);keys.clear();pressed.clear(); };
$('closeWorldview').onclick=()=>{closeWorldview();($('worldviewBtn').getClientRects().length?$('worldviewBtn'):$('sceneryMenu')?.querySelector('summary'))?.focus({preventScroll:true});};
for(const b of $('worldviewMenu').querySelectorAll('[data-worldview]'))b.onclick=()=>{setWorldview(b.dataset.worldview);closeWorldview();canvas.focus({preventScroll:true});};
$('worldviewEvidenceTogether').onchange=e=>setWorldview(worldview.mode,e.target.checked);
function clearWorldviewFrame(){
 worldviewFrame=null;lastWorldviewDraw=0;
 const cv=$('worldviewCanvas'),ctx=cv?.getContext('2d');
 if(ctx&&cv.width&&cv.height){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();}
}
function worldviewPointAnchor(id){
 const sphere=sphereMode!=='off',n=worldById.get(id),p=renderer?getPos(n):(sphere?sphereCPU:cpu)?.anchorOf?.(id);
 if(!p||!growthFrontVisible(p,camera,sphereMode,34)||!sphere&&view!=='map'&&!growthTerrainVisible(p,camera,terrain))return null;
 return selectedScreenAnchor(id);
}
function paintWorldview(t,force=false){
 if($('worldviewCanvas').hidden||!force&&t-lastWorldviewDraw<72)return;lastWorldviewDraw=t;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const sphere=sphereMode!=='off';
 const project=v=>{const q=new THREE.Vector3(...v).project(camera);if(![q.x,q.y,q.z].every(Number.isFinite)||q.z< -1||q.z>1||q.x< -1||q.x>1||q.y< -1||q.y>1)return null;return {x:(q.x+1)*.5*w,y:(1-q.y)*.5*h};};
 camera.updateMatrixWorld(true);
 const structure=worldview.structure?worldviewStructure(m7VisibleSheets(m7SheetPlan,camera,sphere,phase).components,sphere,project):null;
 const evidence=worldview.evidence?worldviewEvidence(demo?[]:(world?.nodes??[]),world?.edges??[],r2EvidencePlan?.r2Evidence,selected?.id,worldviewPointAnchor):null;
 drawWorldview($('worldviewCanvas'),w,h,devicePixelRatio,structure,evidence);
 worldviewFrame=evidence?{world,view,sphereMode,width:w,height:h,points:evidence.points,state:worldview}:null;
 const label=[structure&&(structure.lines.length?'実体の構造線（透視）'+(structure.capped?' · 表示上限':''):'この視点・時刻に構造線なし'),evidence&&('実測地点 '+evidence.points.length+' / '+evidence.total+(evidence.capped?' · 表示上限':'')+' · 橙輪：構造の条件外、点で詳細')].filter(Boolean).join(' / ');
 if($('worldviewLegend').textContent!==label)$('worldviewLegend').textContent=label;
}

setWorldview();
function pickWorldviewEvidence(x,y){
 const f=worldviewFrame;
 if(!worldviewFrameMatches(f,{world,view,sphereMode,state:worldview,width:canvas.clientWidth,height:canvas.clientHeight,quiet:quietView,hidden:document.hidden}))return false;
 const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return false;
 const checked=worldviewConfirmedEvidenceHits(f.points,(x-r.left)*f.width/r.width,(y-r.top)*f.height/r.height,id=>{
  const n=worldById.get(id);return n?.valid===true&&n.numericOnly===false&&!n.notComparable?worldviewPointAnchor(id):null;
 });
 if(checked.stale){paintWorldview(performance.now(),true);toast('視点・時間が変わりました。観測点をもう一度選んでね。');return true;}
 const hits=checked.ids;if(!hits.length)return false;
 if(hits.length===1){selectNode(hits[0],false);openInfo('recipe');}
 else {worldviewHitChoices={world,state:worldview,ids:hits};openInfo('worldview-points');}
 return true;
}
function renderWorldviewHits(){
 body.append(create('p','触れた位置に近い、実際に描かれた観測点です。音の距離が同じという意味ではありません。'));
 const choice=worldviewHitChoices,list=create('div',null,'info-card');
 if(!choice||choice.world!==world||choice.state!==worldview){body.append(create('p','表示が変わりました。地図の点をもう一度選んでね。','note'));return;}
 for(const id of choice.ids){const n=worldById.get(id);if(!n?.valid||n.numericOnly!==false||n.notComparable)continue;
  const a=srcOf(n),name=a?(notesReady?titleFor(notesState,a):a.name):'元録音';
  list.append(panelButton(name+' · '+selectedTime(n),()=>{
   if(choice.world!==world||choice.state!==worldview||!worldById.has(id)){toast('表示が変わりました。観測点を選び直してね。');info.close();return;}
   selectNode(id,false);openInfo('recipe');
  }));
 }
 body.append(list);
}
function create(tag,text,cls){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el}
const info=$('info'),body=$('infoBody');
let panelKind='inspect';
function panelButton(label,fn,disabled=false,id=null){const b=create('button',label);b.type='button';b.disabled=disabled;if(id)b.id=id;b.onclick=e=>{const prior=explicitPanelBefore;explicitPanelNav++;if(!prior&&world&&info.open&&!historyBlocked())explicitPanelBefore=historySnapshot();try{return fn(e)}finally{explicitPanelNav--;explicitPanelBefore=prior;}};return b}
function locked(){return coreMutationPending()||busy||metaBusy||storageMode==='blocked'||storageMode==='archive'||storageMode==='checking'||demo}
function refreshPanel(kind){if(info.open&&panelKind===kind)openInfo(kind)}
async function setHidden(next){
 if(locked())return;closeMicroWorld();stopScore();stopAudio();releaseClip();metaBusy=true;updateProjectBadge();let prep=null;const revisionBefore=projectRevision;
 try{prep=prepareWorld(fragments,calByLens,lens,style,next);await persistMeta(metaFor({cals:prep.cals,shortCals:prep.shortCals,hidden:next}));hiddenSourceHashes=next;commitWorld(prep);prep=null;toast('表示する録音層を変更しました。原音は保持しています。');}
 catch(e){adoptionFailure(e,prep,revisionBefore);toast(e.message||'変更できませんでした。');}
 finally{metaBusy=false;updateProjectBadge();refreshPanel('layers');}
}
async function switchScale(scale){
 if(placementLens&&scale!==1000){await switchPlacement(null);if(placementLens)return;}
 if(locked()||![50,250,1000].includes(scale)||scale===worldScale)return;
 const token=beginViewMove('scale');rememberNavigation();stopScore();stopAudio();releaseClip();closeMicroWorld();cancelMicro(false);metaBusy=true;updateProjectBadge();let prep=null,success=false;const revisionBefore=projectRevision;
 try{prep=prepareWorld(fragments,calByLens,lens,style,hiddenSourceHashes,appearanceVersion,{scale});
  if(!unifiedNavigation||!sameCalibration(prep.cals,calByLens)||!sameCalibration(prep.shortCals,shortCalibrationByScale)){if(unifiedNavigation&&!confirm('この尺度の新しい定規を確定します。元録音・元の尺度の定規は保持します。進めますか？')){releaseUnadopted(prep);prep=null;return;}await persistMeta(metaFor({cals:prep.cals,shortCals:prep.shortCals,scale}));}
  comparisonLens='texture';closeMacro();selected=null;growthRecord=null;growthBefore=null;
  if(recentImportSources.size)for(const h of recentImportSources)growthRecord=recordGrowth(null,prep.next,h,growthRecord,performance.now(),currentGrowthWitnessView(scale));
  commitWorld(prep,false);restoreNavigation();if(sphereMode==='off'&&view==='walk'&&footCamera){camera.position.y=(terrain?.userData.heightAt(camera.position.x,camera.position.z)??0)+2.45;camera.updateMatrixWorld(true);}rememberNavigation();prep=null;renderSelected();syncTimeUI();success=!renderingHalted;toast(scaleLabel(scale)+'へ。元の録音はそのままだよ。');
 }catch(e){adoptionFailure(e,prep,revisionBefore);toast(e.message||'尺度を変えられませんでした。');}
 finally{metaBusy=false;updateProjectBadge();refreshPanel('grain');finishViewMove(token,success);}
}
async function attachOldTail(a){
 if(locked()||storageMode!=='ready'||a.analysis.shortLedger||!a.analysis.unobservedTailFrames)return;
 closeMicroWorld();stopScore();stopAudio();busy=true;updateProjectBadge();let prep=null;const revisionBefore=projectRevision;
 try{
  const saved=await loadProject(storeOptions);if(saved?.meta.revision!==projectRevision)throw Object.assign(Error('別の画面で世界が変わりました。再読み込みしてね。'),{code:'conflict'});
  const analysis=await buildShortSource(a.file,a.analysis,{onProgress:updateProgress}),record={...a,analysis},nextAssets=[...assets.values()].map(x=>x.hash===a.hash?record:x);
  if(!shortPointLimitOK(nextAssets))throw Error('短尺度の上限です。元の世界は保持します。');
  const rows=nextAssets.flatMap(grainsFor);prep=prepareWorld(fragments,calByLens,lens,style,hiddenSourceHashes,appearanceVersion,{rows});
  const meta={...saved.meta,revision:projectRevision+1,shortCalibrationByScale:prep.shortCals,shortLedgerVersion:SHORT_LEDGER_VERSION};
  const installed=await attachShortLedger(a.hash,analysis,meta,storeOptions);projectRevision=installed.meta.revision;rememberCommittedCore(installed.meta,nextAssets);assets.set(a.hash,record);shortData=rows;commitWorld(prep);prep=null;toast('末尾を観測しました。元の1秒観測は変更していません。');
 }catch(e){adoptionFailure(e,prep,revisionBefore);toast(e.message||'末尾を観測できませんでした。');}
 finally{busy=false;updateProjectBadge();refreshPanel('layers');}
}
function macroWindows(){
 if(worldScale!==1000||demo||placementLens)return [];
 const m=new Map();for(const n of world.nodes){for(const w of n.structure?.longWindows||[]){if(!m.has(w.id))m.set(w.id,w);}}return [...m.values()];
}
async function switchPlacement(target,requestedWeights=null){
 if(busy||metaBusy||['blocked','archive','checking'].includes(storageMode)||worldScale!==1000||target&&target!=='composite'&&!PLACEMENT_LENSES.some(x=>x.id===target))return;
 let nextWeights;try{nextWeights=target==='composite'?canonicalWeights(requestedWeights??compositeWeights):null;}catch(e){toast(e.message);return;}
 if(target===placementLens&&(target!=='composite'||weightKey(nextWeights)===weightKey(compositeWeights)))return;
 const token=beginViewMove('placement');let success=false;const priorPlacement=placementLens;if(!placementLens&&target)placementBeforeView=viewState();const restoreView=placementLens&&!target?placementBeforeView:null;stopScore();stopAudio();releaseClip();closeMicroWorld();closeMacro();closeStereoOverlay();metaBusy=true;updateProjectBadge();let prep=null;
 try{prep=prepareWorld(fragments,calByLens,lens,style,hiddenSourceHashes,appearanceVersion,{placement:target,compositeWeights:nextWeights});const id=selected?.id;comparisonLens='texture';commitWorld(prep,true);prep=null;if(target==='composite')compositeDraft={...compositeWeights};
  if(restoreView){sphereMode=restoreView.sphereMode;view=restoreView.view;Object.assign(sphereControls,restoreView.controls);camera.fov=restoreView.fov;camera.far=restoreView.far??camera.far;comparisonLens=restoreView.comparisonLens??'texture';camera.position.fromArray(restoreView.position);camera.quaternion.fromArray(restoreView.quaternion);camera.up.fromArray(restoreView.up);yaw=restoreView.yaw;pitch=restoreView.pitch;footCamera=restoreView.footCamera;phase=restoreView.phase;camera.updateProjectionMatrix();placementBeforeView=null;updateView();}
  const targetId=restoreView?restoreView.selectedId:id;selected=targetId?worldById.get(targetId)||null:null;renderSelected();refreshSelectionMarkers();syncTimeUI();success=!renderingHalted;toast(target?placementLabel(target)+'：一時の別配置です。':'元の音色地図へ戻りました。');}
 catch(e){adoptionFailure(e,prep);if(!priorPlacement)placementBeforeView=null;toast(e.message||'別の地図を表示できませんでした。');}
 finally{metaBusy=false;updateProjectBadge();if(info.open&&(panelKind==='placement'||panelKind==='compare'))openInfo(panelKind);finishViewMove(token,success);}
}
async function reframePlacement(restore=false){
 if(!placementLens||busy||metaBusy)return;const mode=placementLens,key=placementKey(mode),prior=placementCals.get(key);if(!prior||restore&&!placementPriorCals.has(key))return;
 const target=restore?placementPriorCals.get(key):{};metaBusy=true;updateProjectBadge();let prep=null;
 try{prep=prepareWorld(fragments,calByLens,lens,style,hiddenSourceHashes,appearanceVersion,{placement:mode,placementCal:target});commitWorld(prep,true);prep=null;placementPriorCals.set(key,prior);toast(restore?'一つ前の一時定規に戻しました。':'今の全観測で一時地図だけを並べ直しました。');}
 catch(e){adoptionFailure(e,prep);toast(e.message||'一時地図を並べ直せませんでした。');}
 finally{metaBusy=false;updateProjectBadge();if(info.open&&(panelKind==='placement'||panelKind==='compare'))openInfo(panelKind);}
}
function renderRecipeCardFor(n,target=body){
 if(!n||worldScale!==1000)return;
 appendM7ProofNotice(target);
 const evidence=r2EvidencePlan?.r2Evidence?.filter(x=>x.ownerId===n.id)??[];
 if(evidence.length){const card=create('div',null,'info-card');card.append(create('b','地層の観測記録'));const labels={accepted:'表示条件成立','conflict-hidden':'他の層との立体競合で非表示','height-exceeded':'台または高さの上限外','support-unavailable':'支持や観測不足','low-direction-variation':'計測済み・方向を定義する変化が不足','unproved':'立体の証明未成立'};for(const e of evidence){const from=e.source?.startFrame/e.source?.sourceRate,to=e.source?.endFrame/e.source?.sourceRate;card.append(create('p',(Number.isFinite(from)&&Number.isFinite(to)?from.toFixed(1)+'〜'+to.toFixed(1)+'秒：':'')+(labels[e.status]??e.status)),create('small',(e.distances??e.centerline?.distances??[]).map(x=>x.toFixed(3)).join(' / ')+(e.reason?' · '+e.reason:'')));if(e.directionProof){const x=e.directionProof;card.append(create('small','測定された重心方向の変化：'+x.activeSteps+'/'+x.expectedSteps+'、最低 '+x.minActiveSteps+'。音色全体が不変とは限りません。'));}if(e.failureProof){const f=e.failureProof,vals=[['台座の必要高',f.baseHeight],['台座上限',f.pedestalLimit],['必要な持ち上げ',f.lift],['直下地面の最小高',f.footprintMin],['地層の高さ差',f.heightRise],['高さ差上限',f.heightRiseLimit],['三角形数',f.triangleCount],['三角形上限',f.triangleLimit]].filter(([,v])=>Number.isFinite(v));if(vals.length)card.append(create('small','不成立時の実計算値（造形座標）: '+vals.map(([label,v])=>label+' '+v.toFixed(3)).join('・')));else card.append(create('small','不足した支持・未計測の数値は補いません。'));}if(e.blockingKeys?.length)card.append(create('small','競合相手 '+e.blockingKeys.length+'件。音の関係や位置の変化ではありません。'));}card.append(create('p','非表示でも元の観測点、録音、距離はそのまま残ります。地域同士の競合は検査しますが、個体の壁や棚との全面的な非交差は未証明です。','note'));target.append(card);}
 const local=r2EvidencePlan?.localWitnesses?.find(x=>x.ownerId===n.id)?.r2LayerTransition;
 if(local){const card=create('div',null,'info-card');const labels={complete:'成立','complete-with-pending':'成立・一部の槽は待機',pending:'成立待ち',unsupported:'条件未成立',none:'観測不足'};card.append(create('b','局所の棚の観測記録'),create('p',labels[local.status]??local.status));if(local.slots!==undefined)card.append(create('small','成立 '+local.slots+' / '+local.scheduledSlots+' 槽'));if(local.reason)card.append(create('small',local.reason));card.append(create('p','成立しない時は元の個体の姿を保ちます。近くでは補助立体を非表示にして、元の観測点で選択します。','note'));target.append(card);}
 const wall=r2EvidencePlan?.localWitnesses?.find(x=>x.ownerId===n.id)?.r3WallTransition,sequence=visualRecipe(n)?.m7x5?.directionSequence;
 if(wall&&sequence){const card=create('div',null,'info-card'),labels={complete:'成立',pending:'待ち',unsupported:'未成立',none:'対象外'};card.append(create('b','縦の織り壁の観測記録'),create('p',labels[wall.status]??wall.status));if(sequence.valid){card.append(create('small','同方向隣接率 '+(Number.isFinite(sequence.sameDirectionRatio)?sequence.sameDirectionRatio.toFixed(3):'未定義')+'・反転 '+sequence.reversalCount+'・最長連続 '+sequence.longestRun));}if(wall.reason)card.append(create('small',wall.reason));card.append(create('p','音の相対スペクトル重心の時間方向であり、音源の実空間方向ではありません。','note'));target.append(card);}
 const current=visualRecipe(n),m=current?.m6;
 if(m){
  const card=create('div',null,'info-card'),top=m.topology,fmt=v=>Number.isFinite(v)?v.toFixed(3):'未定義';
  card.dataset.sceneIntent=current?.m7?'m7-current':'m6-current';
  card.append(create('b',current?.m7?'現在のM7の景色':'現在のM6の景色'),create('div',(n.zone==='sky'?'空の表現：':'形のつながり：')+familyName(n)));
  if(top?.scores){
   const scoreText=Object.entries(top.scores).map(([k,v])=>SILHOUETTE_LABELS[k]+' '+fmt(v)).join(' / ');
   card.append(create('div',scoreText),create('small','次点との差 '+fmt(top.margin)+(top.margin<SILHOUETTE_RULES.marginReport?'（境界に近い候補）':'')));
  }else card.append(create('small',n.zone==='sky'?'観測できた調波Hは膜、過渡Pは短い光、残差Rは霧。Motionは動き、Shapeは開閉、Levelは明度。未定義の観測は表現に足さない。':top?'Shapeを確認できないため既定の形。':'旧W2の比較表示。'));
  const m7=current?.m7;if(m7){
   if(m7.valid){const w=m7.writers;card.append(create('div','形の文法：腕・層の実効ランク '+fmt(w.rank?.value)+' · 曲がり '+fmt(w.direction?.value)),create('small','相対共変動 '+fmt(w.correlation?.value)+' · 面積の観測 '+fmt(w.entropy?.value)+' · 局所の伸び '+fmt(w.extension?.value)),create('small','完成スロット '+m7.slots.completeCount+' · 境界を育つ部分 '+(m7.slots.visibleCount-m7.slots.completeCount)+'。音源数や物理的な方向の推定ではありません。'));}
   else card.append(create('small','新しい形の支持がないため、既存の姿を維持します。'));
  }
  const macro=m.macro;
  if(macro){
   const region=macro.region,arrangement=macro.arrangement;
   if(region)card.append(create('div','30秒の地域性：稜線 '+fmt(region.ridgeContinuity)+' · 棚 '+fmt(region.terraceHold)+' · 角張り '+fmt(region.angularity)),create('small','支持内だけの上乗せ。'+region.memberIds.length+'個の完全1秒区間（地形の標高推定ではありません）。'));
   if(arrangement){const state={periodic:'周期候補',nonperiodic:'周期候補なし・例示的非周期配置',unknown:'未定義・旧配置を維持'}[arrangement.rhythmState];card.append(create('div','5秒の群落：'+state),create('small','周期 '+fmt(arrangement.rhythm.periodSeconds)+' 秒 · RR '+fmt(arrangement.RR)+'（反復飾りのみ）。位相は不明。'));}
   const geometryGroupId=['ground','horizon'].includes(n.zone)?terrain?.userData?.macroLandscape?.geometryGroupIdAt?.(n.x,n.z):null;
   card.append(create('small','幾何群落 '+(geometryGroupId==null?'未対応':String(geometryGroupId))+' · 音響群落 '+(macro.acousticGroupId?'確認済み辺あり':'未確認')+'（地表支持ラスタと音響の確認辺は独立）'));
  }
  const col=m.color,aff=m.affinity;
  if(col&&[col.h,col.s,col.l].every(Number.isFinite)){
   const sw=create('span',null,'tag');sw.style.backgroundColor='hsl('+Math.round(360*col.h)+' '+Math.round(100*col.s)+'% '+Math.round(100*col.l)+'%)';
   sw.style.display='inline-block';sw.style.width='28px';sw.style.height='18px';sw.style.border='1px solid #788b7d';sw.style.verticalAlign='middle';
   const line=create('div');line.append(sw,create('span',' 詳細32帯域の顔料 '+(aff?.u===null?'未定義・中立色':fmt(aff?.u)+' · 峰 '+(col.peaks?.length??0))));card.append(line);
  }
  const labels={forest:'葉',snow:'雪',crystal:'光鉱',shore:'岸辺'};
  const weights=w=>w?Object.keys(labels).map(k=>labels[k]+' '+(100*w[k]).toFixed(0)+'%').join(' / '):'未定義';
  card.append(create('div','個体配分：'+weights(aff?.individual)),create('div','周囲の顔料：'+weights(aff?.contextual)),create('small','近傍混合 '+fmt(aff?.contextMix)+' · 形の種類は近傍に左右されません。'),create('p',n.zone==='sky'?'空の表現は音源・天候・方角の推定ではありません。':'1秒包絡の支えから形のつながりを選ぶ試験造形。物理的な結晶・樹木・岩などの音源分類ではありません。','note'));
  target.append(card);
  const old=create('details');old.append(create('summary','旧造形レシピ（記録・比較用）'));target.append(old);target=old;
 }
 const a=srcOf(n),r=n.recipe;let ops={paintAt,stateAt};
 if(r?.version===RICH_VERSION)ops={paintAt:richPaintAt,stateAt:richStateAt};
 else if(r?.version===PAPER_VERSION)ops={paintAt:paperPaintAt,stateAt:paperStateAt};
 else if(r?.version===MOSAIC_VERSION)ops={paintAt:mosaicPaintAt,stateAt:mosaicStateAt};
 else if(r?.version!==LEGACY_APPEARANCE_VERSION)ops={};
 mountRecipeCard(target,n,{...ops,sourceName:a?.name,sourceTitle:a&&notesReady?titleFor(notesState,a):null,phase,abstract:style==='abstract',familyLabels:FAMILY_LABEL,
 neighborOf:id=>{const f=fragmentById(id),v=worldById.get(id),asset=srcOf(f);return f?{name:asset?.name||f.sourceName,start:f.start,end:f.end,visible:!!v&&!v.notComparable&&v.valid&&!hiddenSourceHashes.has(f.sourceHash)}:null;},
 onNeighbor:id=>{const f=worldById.get(id);if(f?.valid&&!f.notComparable){info.close();selectNode(id,true);}}});
}
function renderCompositeControl(){
 const card=create('div',null,'info-card composite-control'),head=create('b','重みで世界を読み直す'),desc=create('p','音色・包絡・構造・変化・音量の比率を選び、合計100％で適用。0％は使わない観測。選んだ観測が全部そろう音だけに位置を与えます。','note');
 card.append(head,desc);
 const fields=create('div',null,'composite-fields'),inputs={};
 for(const c of COMPONENTS){const label=create('label',c.label),input=create('input');input.type='number';input.inputMode='numeric';input.min='0';input.max='100';input.step='1';input.value=String(compositeDraft[c.id]??0);input.id='composite-'+c.id;input.setAttribute('aria-label',c.label+'の重み（％）');label.htmlFor=input.id;label.append(input,create('span','％'));inputs[c.id]=input;fields.append(label);}
 card.append(fields);
 const summary=create('p',null,'composite-total'),apply=panelButton('この配分で一時地図を開く',()=>{try{const w=canonicalWeights(compositeDraft);void switchPlacement('composite',w);}catch(e){toast(e.message)}},true,'applyComposite');
 apply.type='button';summary.setAttribute('aria-live','polite');
 const update=()=>{
  const raw=Object.fromEntries(COMPONENTS.map(c=>[c.id,inputs[c.id].value.trim()!==''?Number(inputs[c.id].value):NaN]));
  compositeDraft=raw;
  const total=Object.values(raw).reduce((s,x)=>s+x,0);let valid=false;try{canonicalWeights(raw);valid=true;}catch{}
  summary.textContent='合計 '+(Number.isFinite(total)?total:'—')+'％ / 100％'+(valid?'':' ・100％になるよう調整');
  apply.disabled=!valid||busy||metaBusy||locked()||(placementLens==='composite'&&weightKey(raw)===weightKey(compositeWeights));
 };
 for(const input of Object.values(inputs))input.addEventListener('input',update);
 const reset=panelButton('初期配分へ戻す',()=>{for(const c of COMPONENTS)inputs[c.id].value=String(DEFAULT_WEIGHTS[c.id]);update();},busy||metaBusy,'resetComposite');
 const active=placementLens==='composite'?create('p','適用中：'+COMPONENTS.map(c=>c.label+' '+compositeWeights[c.id]+'％').join(' / '),'note'):null;
 if(active)card.append(active);if(demo)card.append(create('p','完全な支持を持つ録音を追加すると、複合定規を試せます。','note'));card.append(summary,apply,reset,create('p','音量は有界な相対値、変化量は平均TVを使用。複合距離は選んだ意匠の定規で、物理距離や音源分類ではありません。','note'));
 update();body.append(card);
}
function renderPlacement(){
 appendLodControl(body);
 body.append(create('p','同じ録音を、別の観測定規や重みの組合せで並べ直す一時の観測地図。元の音色座標・音響関係・世界のしおりを書き換えません。支持のない音は位置を持ちません。'));
 body.append(create('p','一時地図では比較可能な特徴ベクトルだけで固定投影します。距離の閾値はまだ定めていません。画面上の近さと測定距離は別です。再読込後は元の地図に戻ります。','note'));
 if(worldScale!==1000){body.append(panelButton('1秒の庭へ戻る',async()=>{await switchScale(1000);openInfo('placement')},locked()));return;}
 const primary=create('div',null,'placement-primary');primary.append(panelButton(placementLens?'元の音色地図へ戻る':'● 元の音色地図',()=>switchPlacement(null),!placementLens||busy||metaBusy),panelButton('世界を見に行く',()=>info.close()));body.append(primary);
 const groups=create('div',null,'placement-grid'),more=create('details'),moreGrid=create('div',null,'placement-grid');more.append(create('summary','時間と記憶の定規（3種類）'),moreGrid);
 for(const [i,l] of PLACEMENT_LENSES.entries()){const b=panelButton((placementLens===l.id?'● ':'')+placementLabel(l.id),()=>switchPlacement(l.id),placementLens===l.id||busy||metaBusy);b.append(create('small',({'shape-envelope':'20個の相対音量の形','morphology-hpr':'H/P/Rの三成分','motion-tv':'帯域変化量の平均','level-rms':'原音のRMS・線形値','recurrence-rate':'再帰率 RR','recurrence-rqa3':'再帰率・連続・滞留','prediction-errors':'直前と過去中央値との誤差'}[l.id]||l.basis)));(i<4?groups:moreGrid).append(b);}
 body.append(groups,more);if(PLACEMENT_LENSES.slice(4).some(l=>l.id===placementLens))more.open=true;
 renderCompositeControl();
 if(!placementLens)return;
 const s=world.stats,c=create('div',null,'info-card');c.append(create('b',placementLabel(placementLens)),create('div','比較できる点 '+s.comparableNodes+' / 不可 '+s.notComparableNodes+' / 定規の単位 '+({'linear FS RMS':'線形RMS差','Hellinger':'Hellinger距離','absolute mean TV difference':'平均TVの絶対差','fixed normalised RMS Euclidean':'正規化特徴のRMS差','weighted RMS of component distances (0–1)':'成分距離の重み付きRMS（0〜1）'}[s.metricUnits]||s.metricUnits)),create('div','固定投影rank '+(s.projectionRank??'領域ごと')+'。閾値なし・順位のみ。'));body.append(c);
 body.append(panelButton('今の全録音で一時地図を並べ直す',()=>reframePlacement(false),busy||metaBusy),panelButton('一つ前の一時定規へ戻る',()=>reframePlacement(true),busy||metaBusy||!placementPriorCals.has(placementKey(placementLens))),panelButton('座標図で全配置点を見る',()=>{setSphereMode('off');preset('map');info.close()}));
 if(selected){renderRecipeCardFor(selected);appendVisitEvidence(body,selected);}
 if(selected){const r=rankCurrentPlacement(selected.id);body.append(create('p','選択した観測の独立順位：比較可能 '+r.comparableCount+' / 不可 '+r.excludedCount));for(const x of r.visible||[]){const n=worldById.get(x.id);if(n){const b=panelButton((srcOf(n)?.name||'数値例')+' '+selectedTime(n)+' 距離 '+x.distance.toFixed(4),()=>{info.close();selectNode(n.id,true)});if(placementLens==='composite'&&x.components)b.append(create('small',x.components.map(p=>(COMPONENTS.find(c=>c.id===p.id)?.label??p.id)+' '+p.distance.toFixed(3)).join(' / ')));body.append(b)}}}
 const list=create('details');list.append(create('summary','位置のある音（'+s.comparableNodes+'）'));for(const n of world.nodes.filter(n=>!n.notComparable)){list.append(panelButton((srcOf(n)?.name||'数値例')+' '+selectedTime(n)+(n.visualUnsupported?' · 座標のみ':''),()=>{if(n.visualUnsupported){setSphereMode('off');preset('map')}info.close();selectNode(n.id,true)}));}body.append(list);makePointShelf(list);
 if(s.notComparableNodes)body.append(create('p','未支持の観測は元の録音と台帳に保持されています。座標や距離を与えません。','note'));
}
function renderMacros(){
 if(longMacroOpen){renderMacroMap(body,{session:longMacroSession,ledger:macroMeasures(),assets,hidden:[...hiddenSourceHashes],locked:()=>locked()||storageMode!=='ready',score:()=>score,editScore,notify:toast,back:()=>{longMacroOpen=false;openInfo('macro')},close:()=>{longMacroOpen=false;info.close()},refresh:()=>openInfo('macro'),returnParent:async id=>{if(locked())return;if(placementLens){await switchPlacement(null);if(placementLens)return;}if(worldScale!==1000)await switchScale(1000);if(worldScale!==1000||!worldById.has(id)){toast('この1秒は現在の世界に表示されていません。');return;}longMacroOpen=false;selectNode(id,true);openInfo('inspect')}});return;}
 body.append(panelButton('5秒・30秒の独立地図を開く',()=>{longMacroOpen=true;openInfo('macro')},locked()));

 if(placementLens){body.append(create('p','地層と樹冠は元の音色の地図の上に重ねる表現です。別配置を閉じると表示できます。'),panelButton('元の音色地図へ戻る',async()=>{await switchPlacement(null);openInfo('macro')}));return;}
 body.append(create('p','いくつかの1秒の音が、ひと続きの記憶になって見える。5秒の地層と30秒の樹冠は、完全な連続窓から観測された時間構造を形にします。'));
 body.append(create('p','元の1秒地図は動きません。形の大きさ・向きは局所的な表現であり、追加の音響距離や物理的な位置を示しません。全区間を観測し終えた姿です。','note'));
 if(worldScale!==1000){body.append(panelButton('1秒の庭に戻って見る',async()=>{await switchScale(1000);openInfo('macro')},locked()));return;}
 const wins=macroWindows(),names={5:'時間の地層',30:'時間の樹冠'},f=v=>Number.isFinite(v)?v.toFixed(3):'未定義';
 const buttons=create('div',null,'score-controls');for(const ms of [5,30]){const count=wins.filter(w=>w.scaleSeconds===ms).length;buttons.append(panelButton((macroScale===ms?'● ':'')+names[ms]+' · '+count,()=>{macroScale=ms;refreshMacroState();updateProjectBadge();openInfo('macro')},!count,'macroScale'+ms));}body.append(buttons);
 const toggles=create('div',null,'score-controls');for(const scale of [5,30]){toggles.append(panelButton((macroAccentScale===scale?'● ':'')+names[scale]+'を世界に重ねる',()=>{macroAccentScale=macroAccentScale===scale?0:scale;refreshMacroAccent();updateProjectBadge();openInfo('macro')},!wins.some(w=>w.scaleSeconds===scale),'macroAccent'+scale));}body.append(toggles);
 if(macroAccentPlan){body.append(create('p','世界に重ねた時間の造形 '+macroAccentPlan.stats.renderedWindows+' / '+macroAccentPlan.stats.supportedWindows+'窓。既存の土地・空にだけ置き、新しい測定位置は作りません。','note'));body.append(panelButton('重ねた世界を見る',()=>info.close()))}
 if(macroScale){body.append(panelButton('世界で形を見る',()=>{info.close();refreshMacroState()},!macroSelection));body.append(panelButton('時間の形を閉じる',()=>{closeMacro();openInfo('macro')}));}
 const ledger=macroMeasures();body.append(create('p','全記録の完全窓：5秒 '+ledger.stats.perScale[5].complete+' / 30秒 '+ledger.stats.perScale[30].complete+'。未支持の窓 '+ledger.stats.unknownWindows+'。','note'));
 if(!wins.length){body.append(create('p','5秒以上の連続した実測を含む録音を追加すると、この部屋に現れます。短い録音をつなげて長い窓にはしません。','note'));return;}
 const shown=wins.filter(w=>!macroScale||w.scaleSeconds===macroScale),byKey=new Map(ledger.windows.map(w=>[w.scaleSeconds+':'+w.support.memberIds[0],w]));
 const macroLenses=[['texture-conditional-detail','音色・等時間条件付き分布'],['shape-envelope','時間の包絡'],['motion-within-TV','1秒内の帯域変化'],['motion-between-H','1秒間の音色変化']];
 if(macroCompareId){const center=ledger.windows.find(w=>w.id===macroCompareId);if(center){const c=create('div',null,'info-card');c.append(create('b','長尺度の音を比べる'),create('p',(assets.get(center.sourceHash)?.name||'録音')+' '+fmtTime(center.start)+'–'+fmtTime(center.end)+' ・ '+center.scaleSeconds+'秒。元の地図とは別の定規です。'));const sel=create('select');sel.setAttribute('aria-label','長尺度を比べる定規');for(const [id,label] of macroLenses){const op=create('option',label);op.value=id;op.selected=id===macroCompareLens;sel.append(op)}sel.onchange=()=>{macroCompareLens=sel.value;openInfo('macro')};c.append(sel);
 const rows=ledger.windows.filter(w=>w.id!==center.id&&w.scaleSeconds===center.scaleSeconds).map(w=>({w,d:macroDistance(center,w,macroCompareLens)})),valid=rows.filter(x=>x.d!==null).sort((a,b)=>a.d-b.d||a.w.id.localeCompare(b.w.id));c.append(create('p','同尺度で比較可能 '+valid.length+' / 比較不能 '+(rows.length-valid.length)+'。非表示の層も含めた順位。','note'));for(const [i,x] of valid.slice(0,6).entries()){c.append(create('div',(i+1)+' · '+(assets.get(x.w.sourceHash)?.name||'録音')+' '+fmtTime(x.w.start)+'–'+fmtTime(x.w.end)+' · 距離 '+f(x.d)+(hiddenSourceHashes.has(x.w.sourceHash)?' · 非表示':'')))}c.append(panelButton('比較を閉じる',()=>{macroCompareId=null;openInfo('macro')}));body.append(c);}}

 for(const w of shown){const first=worldById.get(w.memberIds[0]),last=worldById.get(w.memberIds.at(-1)),candidate=w.memberIds.map(id=>worldById.get(id)).find(n=>n&&macroRecipe(world,n.id,w.scaleSeconds)),c=create('div',null,'info-card'),r=w.recurrence,ry=w.rhythm;
   c.append(create('b',names[w.scaleSeconds]+' · '+(assets.get(w.source)?.name||'録音')),create('div',fmtTime(first?.start)+'–'+fmtTime(last?.end)+' · '+w.memberIds.length+'個の連続した1秒観測'),create('div','再帰 RR '+f(r?.valid?r.RR:null)+' / DET '+f(r?.valid?r.DET:null)+' / LAM '+f(r?.valid?r.LAM:null)),create('div','周期：'+(ry?.valid?(ry.strongest?f(ry.strongest.periodSeconds)+'秒候補':'支持内で候補なし'):'未定義')));
   const measure=byKey.get(w.scaleSeconds+':'+w.memberIds[0]);if(measure){
     const q=measure.level,tx=measure.texture.conditional,m=measure.motion,sh=measure.shape,h=measure.morphology,values=create('div',null,'macro-values');
     values.append(create('div','Level '+(q.valid?(q.silence?'無音':f(q.rmsDb)+' dBFS'):'未定義')),create('div','Shape 時間分布 '+f(sh.valid?sh.temporalSpread:null)+' / 対比 '+f(sh.valid?sh.contrast:null)),create('div','Motion 1秒内 '+f(m.within.valid?m.within.meanTV:null)+' / 1秒間 '+f(m.between.valid?m.between.meanHellinger:null)),create('div','H/P/R 等時間比 '+(h.valid?[h.H,h.P,h.R].map(f).join(' / '):'未定義')));
     if(tx.valid){const br=create('div',null,'barrow');tx.coarse.forEach((v,i)=>{const bar=create('i');bar.style.height=(5+95*v/Math.max(...tx.coarse,.0001))+'%';bar.title='帯域 '+(i+1)+' '+f(v);br.append(bar)});values.append(create('p','8帯域：非ゼロの1秒分布を等時間で平均（絶対エネルギー平均・生の長窓FFTではありません）','note'),br)}
     c.append(values,panelButton('この時間を別の窓と比べる',()=>{macroCompareId=measure.id;openInfo('macro')}));
     c.append(panelButton('この'+w.scaleSeconds+'秒の原音区間を譜面の末尾へ追加',async()=>{try{await editScore(appendMacroToScore(score,measure,assets.get(measure.sourceHash),{maxScore:MAX_SCORE}));if(panelKind==='macro'&&info.open)openInfo('macro');}catch(e){toast(e.message||'元録音の範囲を確認できません。')}},locked()||!assets.has(measure.sourceHash)||score.length+w.scaleSeconds>MAX_SCORE));
   }
   c.append(panelButton('この時間の形へ',()=>{macroScale=w.scaleSeconds;info.close();selectNode(candidate.id,true);refreshMacroState();updateProjectBadge();toast(names[w.scaleSeconds]+'：観測を終えた時間の形。')},!candidate));
   if(!candidate)c.append(create('p','この窓は位置または必要な観測の支持が足りず、形は生成しません。','note'));
   body.append(c);
 }
}
function stopWholeShort(){if(wholeShortPlaying){wholeShortPlaying=false;stopAudio();releaseClip();}}
function cancelWholeShort(){wholeShortSession.cancel();stopWholeShort()}
async function playWholeShort(blob){
 if(captureAudioBlocked()||locked()||panelKind!=='whole-short'||!info.open)return;
 stopWholeShort();stopScore();stopAudio();releaseClip();
 const token=++playToken;pendingPlay=true;wholeShortPlaying=true;
 try{clipUrl=URL.createObjectURL(blob);audio.src=clipUrl;audioStartTask=boundedPlay(audio);await audioStartTask.promise;if(token!==playToken)return;audioStartTask=null;pendingPlay=false;playing=true;}
 catch(e){if(token===playToken){stopWholeShort();toast('元録音の再生ができませんでした。')}}
}
function renderWholeShortPanel(){
 renderWholeShort(body,{session:wholeShortSession,assets,hidden:[...hiddenSourceHashes],locked:()=>locked()||captureLive(),refresh:()=>refreshPanel('whole-short'),
 close:()=>info.close(),back:()=>openInfo('grain'),listen:playWholeShort,stop:stopWholeShort,
 openShortProbe:(row,rows)=>openObserverProbe(row.sourceHash,row.id,makeShortProbeContext(row,rows,'verified-page'),'whole-short'),
 returnParent:async id=>{
  if(locked())return;cancelWholeShort();if(placementLens){await switchPlacement(null);if(placementLens)return;}if(worldScale!==1000)await switchScale(1000);
  if(worldScale!==1000)return;
  if(!worldById.has(id)){toast('この1秒は現在の地図に表示されていません。');return;}
  selectNode(id,true);openInfo('inspect');
 }});
}
function renderGrains(){
 body.append(panelButton('音を比べる（この尺度の定規）',()=>openInfo('compare')));
 if(selected?.shortOnly&&[50,250].includes(selected.scaleMs)&&srcOf(selected))body.append(panelButton('選択した短窓を元音から追加観測',()=>openStoredShortProbe(srcOf(selected),selected.id),locked()));
 body.append(panelButton('録音全体の短い音の地図',()=>openInfo('whole-short'),locked()));
 appendLodControl(body);
 body.append(create('p','1秒に満たない音も捨てずに観測する部屋。50msと250msは別々の定規と座標を持つ世界です。録音済みの完全な窓だけを使い、足りない長さを補いません。'));
 const controls=create('div',null,'score-controls');for(const ms of [1000,250,50]){const rows=ms===1000?(demo?[]:fragments):shortData.filter(r=>r.scaleMs===ms),count=rows.length,fresh=rows.filter(n=>recentImportSources.has(n.sourceHash)).length;controls.append(panelButton((ms===worldScale?'● ':'')+scaleLabel(ms)+' '+count+(fresh?'（+'+fresh+'）':''),()=>switchScale(ms),locked()||ms===worldScale,'scale'+ms));}body.append(controls);
 body.append(panelButton('庭を見る',()=>info.close()),panelButton('重なる音を探す',()=>openInfo('clusters')),panelButton('左右の音を観測する',()=>openInfo('stereo')));
 body.append(panelButton('5秒の地層・30秒の樹冠',()=>openInfo('macro')),panelButton('別の観測地図を見る',()=>openInfo('placement')));
 if(demo){body.append(create('p','まず実際のWAVを追加してね。','note'));return}
 if(worldScale!==1000){body.append(create('p','位置のある粒 '+world.stats.located+' / 無音 '+world.stats.observedSilence+' / 比較不能 '+world.stats.unavailable+'。粒の伸び方は観測された時間内の包絡。1秒の地図・H/P/Rとは別です。','note'))}
 if(selected?.shortOnly){const n=selected,row=shortData.find(r=>r.id===n.id);if(row){const c=create('div',null,'info-card');c.append(create('b','選択した粒：'+familyName(n)),create('div',selectedTime(row)+' · '+(row.scaleMs===null?'Levelのみ':row.scaleMs+'ms')),create('div','音量 '+(row.level?.silence?'無音':Number.isFinite(row.level?.rmsDb)?row.level.rmsDb.toFixed(2)+' dBFS':'未定義')),create('div','包絡対比 '+(Number.isFinite(row.shape?.contrast)?row.shape.contrast.toFixed(3):'未定義')+' / 帯域変化 '+(Number.isFinite(row.motion?.meanTV)?row.motion.meanTV.toFixed(3):'未定義')));body.append(c);}}
 const grainAssets=listWindow('grain-assets',[...assets.values()].filter(a=>grainsFor(a).length),10);
 body.append(pageNav('grain-assets',grainAssets,()=>openInfo('grain')));
 for(const a of grainAssets.items){const rows=grainsFor(a),hidden=hiddenSourceHashes.has(a.hash),c=create('div',null,'info-card'),points=create('details');
  const filtered=rows.filter(r=>r.scaleMs===worldScale||r.scaleMs===null),key='grains:'+a.hash+':'+worldScale;
  c.append(create('b',a.name),create('div',hidden?'非表示の録音層':'表示中'));
  points.append(create('summary','音の粒と残余 '+filtered.length+'件'));
  const content=create('div');
  const renderPoints=()=>{const pg=listWindow(key,filtered,20);content.replaceChildren(pageNav(key,pg,renderPoints));
   for(const row of pg.items){const n=worldById.get(row.id),tag=row.scaleMs===null?'残余・Levelのみ':n?.notComparable?'比較不能':familyName(n);content.append(panelButton(selectedTime(row)+' · '+tag,()=>{info.close();selectNode(row.id,true)},hidden));}};
  renderPoints();points.append(content);c.append(points);if(worldScale===1000)c.append(create('p','粒を表示するには短尺度を選択。','note'));body.append(c);
 }
 if(!shortData.length)body.append(create('p','親のない粒はまだありません。1秒内の短窓は音の顕微鏡で確認できます。旧録音の末尾は録音の層から追加観測できます。'));
 body.append(panelButton('録音の層へ',()=>openInfo('layers')));
}
function appendRealVisitEvidence(container,n){
 if(!realVisitsReady||demo||worldScale!==1000||!n)return;
 const pairs=realVisits.pairs.filter(p=>p.b===n.sourceHash);if(!pairs.length)return;
 const card=create('div',null,'info-card');card.append(create('b','現地の再訪（本人確認した組）'));
 for(const p of pairs.slice(0,20)){const v=supportForPair(p,assets,fragments,n),a=assets.get(p.a);
  card.append(create('div',(a?.name??'未接続')+'：'+v.reason),create('p',v.support?'先行'+v.support.K+'区間で近い観測 '+(v.support.supported?'あり':'なし')+'（組単位）':'比較支持：未確定','note'));
 }
 card.append(create('p','Texture・1秒の固定K=4のみ。希少率、独立試行数、Level、Stereoの比較は未測定です。取り込み順の既知prefixと現在の本人確認から再評価。複数組を訪問回数に足しません。','note'),panelButton('実訪問の確認へ',()=>openInfo('real-visits')));container.append(card);
}
async function initRealVisits(){try{realVisits=await loadVisits();realVisitsReady=true;realVisitsIssue=null}catch(e){realVisitsReady=false;realVisitsIssue=e.message||'実訪問を読み込めませんでした。'}if(info.open&&panelKind==='real-visits')openInfo('real-visits');}
async function saveRealVisitOnly(next,revision){
 const before=realVisits,snapshot=revisionSnapshot();let saved;
 try{saved=await saveVisits(next,revision);realVisits=saved;echoOverlay?.clear();renderSelected();}
 catch(e){realVisitsReady=false;realVisitsIssue=e.message;throw e;}
 // Declaration correction is a separate event, not proof of a new visit.
 try{const evidence=await visitCorrectionEvidence(before,saved,[...snapshot.rows,...snapshot.grains]);
  if(evidence.length)await recordWorldRevision(snapshot,snapshot,{kind:'F',visitRevision:saved.revision,evidence,verifyVisit:async()=>{const v=await loadVisits();return v.revision===saved.revision;}});
 }catch{revisionIssue='訪問記録は保存済みですが、訂正の年輪を確認できません。';}
 return saved;
}
let echoOverlay=null;
function echoContext(){
 return {assets,assetOrder:[...assets.keys()],worldToken:world,nodes:world?.nodes??[],
 projectRevision,visitRevision:realVisits.revision,scale:worldScale,demo,placement:placementLens,
 displayToken:view+':'+sphereMode,terrainToken:terrain,appearanceVersion,style,lens,ready:realVisitsReady&&storageMode==='ready'&&!busy&&!metaBusy&&!quietView};
}
function showEchoOverlay(plan,ctx){
 if(!echoOverlay)echoOverlay=createEchoOverlay({stage:$('stage'),getContext:echoContext,getNode:id=>worldById.get(id),
 getPosition:n=>renderer?getPos(n):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(n.id),getCamera:()=>camera,readCore:readProjectRevision,readVisits:loadVisits,getSphereMode:()=>sphereMode,getFrontVisible:p=>growthFrontVisible(p,camera,sphereMode,34),onClear:()=>frameGovernor.invalidate()});
 const maturity=m6Family(appearanceVersion)&&terrain&&(sphereMode!=='off'||view!=='map')?planM6VisitMaturity(plan,terrain):null;
 if(echoOverlay.show(plan,ctx,maturity)){info.close();frameGovernor.invalidate();toast('照合した一組の対応印。緑は再訪観測、琥珀は先行観測。局所の支持がある再訪は紙の輪、それ以外は投影印。成熟年齢ではありません。');}
}
async function recordVerifiedVisit(plan,ctx,pair){
 try{
  if(!plan.ok||!plan.supported.length)return;
  const snap=revisionSnapshot(),verifyVisit=async()=>{const v=await loadVisits();return v.revision===ctx.visitRevision&&v.pairs.some(p=>JSON.stringify(p)===JSON.stringify(pair));};
  if(snap.revision!==ctx.projectRevision||!await verifyVisit())return;
  const j=(await getRevisionStore().read()).journal;
  const evidence=await verifiedVisitEvidence(plan,pair,snap.rows,ctx.visitRevision,j,new Map([...assets].map(([h,a])=>[h,a.analysis.frameCount])));
  if(!evidence.length)return;
  await recordWorldRevision(snap,snap,{kind:'E',visitRevision:ctx.visitRevision,evidence,verifyVisit});
 }catch{revisionIssue='再訪の照合結果は保持しましたが、年輪の記録を確認できません。';}
}
function renderRealVisits(){
 if(!realVisitsReady){body.append(create('p',realVisitsIssue||'実訪問を読み込み中…','note'),panelButton('記録を再読込',()=>void initRealVisits()),panelButton('メモ帳へ',()=>openInfo('notes')));return;}
 const memoryPackPanel=mountVisitPack(body,{getState:()=>realVisits,getAssets:()=>assets,readCore:readProjectRevision,readState:loadVisits,onSaved:(saved,coreStillCurrent)=>{realVisits=saved;realVisitsReady=coreStillCurrent!==false;echoOverlay?.clear();if(!realVisitsReady)realVisitsIssue='世界が更新されました。再読み込みしてね。';renderSelected()},onNotice:toast,onRefresh:()=>{if(info.open&&panelKind==='real-visits')openInfo('real-visits')}});
 const recordingPairPanel=mountRealVisit(body,{state:realVisits,getAssets:()=>assets,titleForAsset:a=>notesReady?titleFor(notesState,a):a.name,onSave:saveRealVisitOnly,onRefresh:()=>{if(info.open&&panelKind==='real-visits')openInfo('real-visits')},onBack:()=>openInfo('notes')});
 const echoPanel=mountEchoVisits(body,{getContext:echoContext,readCore:readProjectRevision,readVisits:loadVisits,inspect:inspectVisitAsset,describeVisitPair,observeArchive,onLocate:id=>{if(worldById.has(id)){guideTo(id);info.close();}},onShowOverlay:showEchoOverlay,onVerifiedWitness:recordVerifiedVisit});
 realVisitPanel={destroy(){echoPanel.destroy();memoryPackPanel.destroy();recordingPairPanel.destroy()}};
}
async function initNotes(){
 try{notesState=await loadNotes();notesReady=true;notesIssue=null}
 catch(e){notesIssue=e.message||'メモ帳の保存領域を確認できませんでした。';notesReady=false}
 if(info.open&&(panelKind==='notes'||panelKind==='layers'))openInfo(panelKind);
}
async function saveNotesOnly(next,revision){
 const saved=await saveNotes(next,revision);notesState=saved;renderSelected();return saved;
}
function exportRecordingNotes(){
 if(!notesReady||notesWorking)return;const b=new Blob([serializeNotes(notesState)],{type:'application/json'});if(notesExportUrl)URL.revokeObjectURL(notesExportUrl);
 notesExportUrl=URL.createObjectURL(b);const a=document.createElement('a');a.href=notesExportUrl;a.download='Soundrium-recording-notes.json';document.body.append(a);a.click();a.remove();toast('記録のメモ帳を保存しました。原音は含みません。');
}
async function readRecordingNotes(file){
 if(!file||!notesReady||notesWorking)return;notesWorking=true;notesImport=null;
 try{const incoming=await parseNotes(file);notesImport=previewNotesImport(notesState,incoming,[...assets.keys()]);}
 catch(e){toast(e.message||'メモ帳を読み込めませんでした。')}
 finally{notesWorking=false;$('notesFile').value='';openInfo('notes')}
}
async function acceptRecordingNotes(){
 if(!notesImport?.ready||!notesImport.merged||notesWorking)return;notesWorking=true;
 try{await saveNotesOnly(notesImport.merged,notesState.revision);notesImport=null;toast('メモ帳を重ねました。元録音はそのままです。')}
 catch(e){toast(e.message||'メモを復元できませんでした。')}
 finally{notesWorking=false;openInfo('notes')}
}
function openRecordingNote(hash){noteAssetHash=hash;openInfo('notes')}
function renderNotes(){
 body.append(panelButton('実訪問の確認（録音2件）',()=>openInfo('real-visits')));
 body.append(create('p','音を録った日のこと、呼び名、訪問のまとまりを残す小さなメモ帳。計測値とは別の記録なので、名前を変えても世界の音響距離は変わりません。'));
 if(!notesReady){body.append(create('p',notesIssue||'メモ帳を読み込んでいます…','note'));body.append(panelButton('もう一度確認する',()=>void initNotes()));return;}
 body.append(create('p','メモ帳はしおりと別の端末内保存。バックアップするときは原音入りのしおりと、このメモ帳JSONの両方を保存してね。','note'));
 const controls=create('div',null,'score-controls');controls.append(panelButton('メモ帳を保存',exportRecordingNotes,notesWorking),panelButton('メモ帳を読み込む',()=>$('notesFile').click(),notesWorking));body.append(controls);
 if(notesImport){const c=create('div',null,'info-card');c.append(create('b','読み込むメモ帳の確認'),create('div','現在の録音と照合 '+notesImport.attached+' / 原音未接続 '+notesImport.orphaned+' / 競合 '+notesImport.conflicts.length));
  if(notesImport.ready){c.append(create('div','本人確認の保存記録：現在の録音 '+notesImport.confirmedAttached+' / 未接続 '+notesImport.confirmedOrphaned));c.append(panelButton('確認済みメモも含めて、既存を守って追加する',acceptRecordingNotes,notesWorking));}else c.append(create('p','内容の違う同じ記録があるため、上書きしません。現在のメモは保持します。','note'));c.append(panelButton('読み込みをやめる',()=>{notesImport=null;openInfo('notes')}));body.append(c);}
 const asset=assets.get(noteAssetHash);if(asset){notesPanelEditor=mountRecordingNote(body,{asset,notes:notesState,availableHashes:[...assets.keys()],onSave:saveNotesOnly,onCancel:()=>{noteAssetHash=null;openInfo('notes')}});body.append(panelButton('録音の層へ戻る',()=>{noteAssetHash=null;openInfo('layers')}));return;}
 const details=describeNotes(notesState,[...assets.values()]);body.append(create('p','現在の録音メモ '+details.attached.length+' / 原音未接続 '+details.orphaned.length+'。未接続は同じSHAの原音が来るまで保全します。','note'));
 if(details.visits.length){const c=create('div',null,'info-card');c.append(create('b','録音機会ラベル（本人確認は録音ごと）'));for(const v of details.visits)c.append(create('div',v.label+' · '+v.attachedCount+'録音 / 確認済 '+v.confirmedCount));body.append(c)}
 for(const a of assets.values()){const note=noteFor(notesState,a.hash),c=create('div',null,'info-card');c.append(create('b',titleFor(notesState,a)));if(note.title.trim())c.append(create('div','元ファイル名：'+a.name));if(note.note)c.append(create('p',note.note,'note'));c.append(panelButton('この録音のメモを編集',()=>openRecordingNote(a.hash)));body.append(c);}
 if(!assets.size)body.append(create('p','録音を追加すると、このメモ帳と結びつきます。','note'));
}
function clearPendingImport(){if(pendingImportURL){URL.revokeObjectURL(pendingImportURL);pendingImportURL=null;}pendingImport=null;}
function downloadPendingImport(){
 if(!pendingImport?.file)return;if(pendingImportURL)URL.revokeObjectURL(pendingImportURL);
 pendingImportURL=URL.createObjectURL(pendingImport.file);const a=document.createElement('a');a.href=pendingImportURL;a.download=pendingImport.file.name||pendingImport.nameHint||'Soundrium-recording.wav';document.body.append(a);a.click();a.remove();toast('保持した元WAVの保存操作を開始しました。');
}
// All releases use confirmed saved bytes, or a separate explicit decision
// about a proven absent recording. A conflict only blocks WRITES, not reads.
const samePendingIdentity=(check,current)=>!!check&&!!current&&check.revision===current.revision&&Array.isArray(check.assetOrder)&&JSON.stringify(check.assetOrder)===JSON.stringify(current.assetOrder);
async function readPendingCheck(p){
 try{return await reconcileUncertainAppend({hash:p.record.hash,file:p.file,baseRevision:p.baseRevision,baseAssetOrder:p.baseAssetOrder});}
 catch{return {state:'unknown',revisionConflict:true};}
}
async function verifyPendingImport(){
 const p=pendingImport;if(!p?.record||pendingImportBusy||busy||metaBusy||p.outcome===IO.TEMPORARY_VIEW_ERROR)return;
 p.leaveArmedAt=null;pendingImportBusy=true;updateProjectBadge();openInfo('import-recovery');
 try{p.check=await readPendingCheck(p);}
 finally{pendingImportBusy=false;updateProjectBadge();if(pendingImport===p&&info.open&&panelKind==='import-recovery')openInfo('import-recovery');}
}
async function retryPendingImport(){
 const p=pendingImport;if(!p||pendingImportBusy||busy||metaBusy||p.check?.state!=='absent'||p.check.revisionConflict)return;
 p.leaveArmedAt=null;pendingImportBusy=true;updateProjectBadge();
 const check=await readPendingCheck(p);
 pendingImportBusy=false;p.check=check;
 if(check.state!=='absent'||check.revisionConflict){updateProjectBadge();openInfo('import-recovery');return;}
 clearPendingImport();storageMode='ready';
 if(captureResult?.file===p.file){captureImportOutcome=IO.NOT_ADDED;captureNotice=importOutcomeNotice(IO.NOT_ADDED,{held:true});openInfo('capture');updateCapturePanel();return;}
 info.close();let outcome;
 try{outcome=await importFile(p.file,null,p.nameHint,p.captureMetadata);}
 catch{
  pendingImport={...p,outcome:IO.UNKNOWN,check:null,leaveArmedAt:null};storageMode='blocked';await verifyPendingImport();return;
 }
 if(outcome===IO.NOT_ADDED){
  // A retry can fail before it commits, e.g. quota. Recheck rather than
  // leaving a proven-absent recording in an endless retry loop.
  pendingImport={...p,outcome,check:null,leaveArmedAt:null};storageMode='blocked';toast('追加できませんでした。元WAVはこの画面に残っています。');await verifyPendingImport();
 }else if(pendingImport&&p.unstartedNames)pendingImport.unstartedNames=p.unstartedNames;
 updateProjectBadge();
}
async function restorePendingWorld(p,{expectFound}){
 // This function is read-only: even when another tab has changed the
 // revision, open its latest fully verified world rather than retry a write.
 const check=await readPendingCheck(p);p.check=check;
 if(expectFound?check.state!=='found'||!check.verifiedOriginal:check.state!=='absent')return false;
 try{stopScore();stopAudio();releaseClip();await initProject({forPendingImport:true});}catch{storageMode='blocked';return false;}
 const ready=storageMode==='ready';storageMode='blocked';updateProjectBadge();
 if(!ready||projectRevision!==check.revision||!samePendingIdentity(check,{revision:projectRevision,assetOrder:[...assets.keys()]})||assets.has(p.record.hash)!==expectFound)return false;
 // A different tab may have changed the ledger during the full WAV check.
 let current;try{current=await readProjectRevision();}catch{return false;}
 if(!samePendingIdentity(check,current)){p.check={state:'unknown',revisionConflict:true};return false;}
 return true;
}
function finishPendingWorld(p,{keepCapture=false}={}){
 if(captureResult?.file===p.file){
  if(keepCapture){captureImportOutcome=IO.NOT_ADDED;captureNotice=importOutcomeNotice(IO.NOT_ADDED,{held:true});}
  else clearCaptureResult();
 }
 clearPendingImport();storageMode='ready';updateCapturePanel();info.close();void loadGrowthHistory();scheduleRevisionJournalCheck();
}
async function reopenVerifiedImport(){
 const p=pendingImport;if(!p||pendingImportBusy||busy||metaBusy||p.check?.state!=='found'||!p.check.verifiedOriginal)return;
 p.leaveArmedAt=null;pendingImportBusy=true;updateProjectBadge();
 try{if(await restorePendingWorld(p,{expectFound:true})){finishPendingWorld(p);toast('保存した元録音と世界を確認しました。');}}
 finally{pendingImportBusy=false;updateProjectBadge();if(pendingImport===p&&info.open)openInfo('import-recovery');}
}
async function leaveAbsentImport(){
 const p=pendingImport;if(!p||pendingImportBusy||busy||metaBusy||p.check?.state!=='absent')return;
 // Second tap must be intentional. For selected files the user confirms
 // that the original is accessible elsewhere; microphone PCM stays held.
 const now=performance.now();
 if(p.leaveArmedAt==null){
  p.leaveArmedAt=now;openInfo('import-recovery');
  setTimeout(()=>{if(pendingImport===p&&p.leaveArmedAt===now&&info.open&&panelKind==='import-recovery')openInfo('import-recovery');},710);return;
 }
 if(now-p.leaveArmedAt<700)return;
 p.leaveArmedAt=null;pendingImportBusy=true;updateProjectBadge();
 try{if(await restorePendingWorld(p,{expectFound:false})){
  const keepCapture=captureResult?.file===p.file;finishPendingWorld(p,{keepCapture});toast(keepCapture?'最新の世界を開きました。未追加の録音はこの画面に残しています。':'この音は加えず、最新の世界を開きました。');
 }}finally{pendingImportBusy=false;updateProjectBadge();if(pendingImport===p&&info.open)openInfo('import-recovery');}
}
function renderImportRecovery(){
 const p=pendingImport;if(!p){body.append(create('p','確認待ちの録音はありません。'));return;}
 body.append(create('p',importOutcomeNotice(p.outcome,{held:true})),create('p','この画面のWAVは、再読み込みや終了で失われる場合があります。まず手元へ保存できます。','note'));
 body.append(panelButton('確認待ちの元WAVを端末へ保存',downloadPendingImport,!p.file));
 if(p.unstartedNames?.length)body.append(create('p','残り'+p.unstartedNames.length+'件はまだ加えていません（'+p.unstartedNames.join('、')+'）。元のファイルから再開できます。','note'));
 if(p.outcome===IO.TEMPORARY_VIEW_ERROR){body.append(create('p','一時世界は永続保存されていません。元WAVを保存してから、新しい画面を開くか終了してください。','note'));return;}
 const c=p.check;
 if(pendingImportBusy)body.append(create('p','保存された原音と台帳を照合しています…','note'));
 else if(c?.state==='found'&&c.verifiedOriginal)body.append(create('p',c.revisionConflict?'元WAVの一致を確認しました。別画面で更新された最新の世界も、書き換えずこの画面で開けます。':'保存台帳と元WAVの内容が一致しました。世界をこの画面で開き直せます。'));
 else if(c?.state==='absent')body.append(create('p',c.revisionConflict?'保存台帳にこの録音がなく、別画面で世界が変わりました。ここからの再追加は止めています。元WAVを確保してから最新の世界を開けます。':'保存台帳にこの録音はありません。もう一度追加するか、この音を加えずに世界へ戻れます。'));
 else if(c)body.append(create('p','まだ保存の成否を確認できません。追加・破棄せず、WAVを保存してね。'));
 body.append(panelButton('この画面で保存を確かめる',()=>void verifyPendingImport(),pendingImportBusy||!p.record));
 if(c?.state==='absent'){
  if(!c.revisionConflict)body.append(panelButton('追加を再試行する',()=>void retryPendingImport(),pendingImportBusy));
  const keepCapture=captureResult?.file===p.file,armed=p.leaveArmedAt!=null;
  if(armed)body.append(create('p',(performance.now()-p.leaveArmedAt<700?'少し間をおいて、もう一度選んでね。 ':'')+(keepCapture?'この録音は追加せず、この画面に保持したまま世界を開きます。':'元WAVを端末に保存したこと、または選んだ元ファイルが手元にあることを確認してください。この画面での控えは終了します。'),'note'));
  body.append(panelButton(armed?(keepCapture?'元WAVを保持して世界を開く':'元WAVを手元に確保済み：世界を開く'):'この音は加えずに世界へ戻る',()=>void leaveAbsentImport(),pendingImportBusy||armed&&performance.now()-p.leaveArmedAt<700));
  if(armed)body.append(panelButton('戻るのをやめる',()=>{p.leaveArmedAt=null;openInfo('import-recovery')},pendingImportBusy));
 }
 if(c?.state==='found'&&c.verifiedOriginal)body.append(panelButton(c.revisionConflict?'最新の世界を開く（書き換えません）':'確認した世界を開く',()=>void reopenVerifiedImport(),pendingImportBusy));
}
function renderDWorldCapacity(){
 // Existing VM/read-only test harnesses can omit the presentation helper.
 if(typeof readDWorldCapacityLight!=='function'||typeof mountDWorldCapacity!=='function'||typeof metaFor!=='function')return;
 const rows=[...assets.values()],rev=projectRevision,kind=panelKind,mode=storageMode;
 const data=readDWorldCapacityLight({assets:rows,meta:metaFor(),storageMode:mode});
 mountDWorldCapacity(body,data,{issue:typeof lastDImportIssue==='undefined'?null:lastDImportIssue,
  isCurrent:()=>info.open&&panelKind===kind&&projectRevision===rev&&storageMode===mode&&
   assets.size===rows.length&&rows.every(a=>assets.get(a.hash)===a),
  canMeasure:()=>!captureLive()&&!inlineCaptureActive()&&!busy&&!metaBusy&&!captureAdding,
  getMetadataBytes:()=>projectMetadataBytes(metaFor(),rows)});

}
// Integrated M12 source controls within the original app. The old world
// renderer stays authoritative until the new presentation adapter is ready.
let rootCorpusSession=null,rootCorpusBusyOwned=false,rootCorpusPanel=null;
let rootRecorder=null,rootRecorderHost=null,rootSceneHost=null,rootM12AudioURL=null,rootM12Audio=null,rootM12ExportURL=null,rootM12ScoreData=null,rootM12ScoreGeneration=0,rootM12SynthInput=null,rootM12SynthPlan=null,rootM12SynthKey=null,rootDetail=null;
function rootCorpusCanMutate(){return !busy&&!metaBusy&&!coreMutationPending()&&!pendingImport&&!captureAudioBlocked()&&!inlineCaptureBlocked()&&!captureResult&&!captureAdding&&!['checking','blocked','archive'].includes(storageMode);}
function releaseRootM12Audio(){rootM12ScoreGeneration++;if(rootM12Audio){try{rootM12Audio.pause();rootM12Audio.removeAttribute('src');}catch{}rootM12Audio=null;}if(rootM12AudioURL){URL.revokeObjectURL(rootM12AudioURL);rootM12AudioURL=null;}}
function releaseRootM12Export(){if(rootM12ExportURL){URL.revokeObjectURL(rootM12ExportURL);rootM12ExportURL=null;}}
const rootViewCycle=createViewCycle(),rootStyleToggle=createStyleToggle();
let rootViewPending=false,rootAutoPending=false;
let rootSoundGeneration=0,rootSoundPending=false;
function startRootAutoWhenReady(q){
 if(!rootAutoPending||rootViewPending||!rootRecorder||q.meshState!=='ready'||!['garden-walk','inside','scene'].includes(q.mode))return;
 rootAutoPending=false;if(!q.auto)rootRecorder.api.globe.toggleAuto();
}
async function rootM12Action(action){
 const g=rootRecorder?.api.globe;if(!g)return;
 const stats=g.stats(),p=rootRecorder.api.presentation.snapshot().visible?.packet;
 if(action==='guide'){if(rootRecorder.api.stats().phase==='recovery-needed'){openIntegratedRecorder();return;}if(captureAudioBlocked()){toast('録音を続けています。詳細設定は停止後に開けます。');return;}rootRecorder.collapse();openInfo('m12-details',true);return;}
 if(action==='sound'){if(captureAudioBlocked())return;$('worldSynthToggle').click();return;}
 if(!rootSceneHost?.active()){
  if(action==='view'){const current=modeOf(viewState()),order=['bird','walk','outside','inside'],target=order[(order.indexOf(current)+1)%order.length];const token=beginViewMove('explore');menuCoordinator.closeAll();await saveViewChange(()=>navigateExplore(target)).then(ok=>finishViewMove(token,ok));}
  else if(action==='style'){setWorldview(worldview.mode==='abstract'?'figurative':'abstract',false);}
  else if(action==='inspect-point'&&selected)openInfo('recipe',true);
  return;
 }
 if(action==='view'){
  if(rootViewPending)return;rootAutoPending=false;rootViewPending=true;
  const target=rootViewCycle.next(stats.mode);try{await g.setMode(target);const actual=g.stats().mode;rootViewCycle.settled(actual);if(actual!==target)toast((BASIC_VIEW_LABELS[target]??'指定の視点')+'はこの端末の描画方式では使えません。現在の視点を保ちます。');}finally{rootViewPending=false;}
 }else if(action==='style'){
  const next=rootStyleToggle.next(stats.style);g.setStyle(next);try{localStorage.setItem('soundrium-m12-style',next);}catch{}if(stats.mode==='map'){rootViewCycle.reset();await g.setMode('garden');}
 }else if(action==='sphere'){rootAutoPending=false;rootViewCycle.reset();await g.setMode(stats.mode==='inside'?'scene':'inside');}
 else if(action==='stroll'){
  if(stats.auto){rootAutoPending=false;g.stopAuto();return;}
  if(rootAutoPending){rootAutoPending=false;toast('自動散歩の準備を取り消しました。');return;}
  if(rootViewPending)return;rootAutoPending=true;
  if(stats.mode==='garden'||stats.mode==='map'){rootViewPending=true;rootViewCycle.reset();try{await g.setMode('garden-walk');}finally{rootViewPending=false;}if(g.stats().mode!=='garden-walk'){rootAutoPending=false;toast('この端末では一人称の自動散歩を開始できません。');return;}}
  startRootAutoWhenReady(g.stats());if(rootAutoPending)toast('景色の準備ができたら自動散歩を始めます。');
 }
 else if(action==='scale'){const scales=p?.layers.map(l=>l.scaleSeconds)??[];if(scales.length){g.setScale(scales[(scales.indexOf(stats.scale)+1)%scales.length]);}}
 else if(action==='guide')openInfo('m12-details',true);
 else if(action==='inspect-point')openInfo('m12-guide',true);
}
function renderRootM12Details(){
 const r=rootRecorder?.api,q=r?.globe.stats(),active=!!rootSceneHost?.active(),research=$('app').dataset.m14Research==='true';
 const group=(title,subtitle,children)=>{const d=create('details',null,'m14-settings-group'),summary=create('summary');summary.append(create('b',title),create('small',subtitle));d.append(summary,...children);body.append(d);return d;};
 const go=(kind)=>()=>openInfo(kind);
 const legacy=(kind)=>()=>{if(active)rootSceneHost.showLegacy();openInfo(kind);};
 const btn=(label,fn,disabled=false)=>panelButton(label,fn,disabled);
 const worldButtons=active?[
  btn('自動散歩：'+(q?.auto?'停止':'開始'),()=>{info.close();void rootM12Action('stroll');}),
  btn(q?.mode==='map'?'通常の景色へ':'音響観測地図',async()=>{rootAutoPending=false;rootViewCycle.reset();await r.globe.setMode(q.mode==='map'?'garden':'map');info.close();}),
  btn('配色・造形・GPU／CPU・VA',go('m12-appearance')),
  btn('従来の庭・研究表示に切替',()=>{rootSceneHost.showLegacy();openInfo('m12-details');})
 ]:[
  btn(autoStrollRunning()?'自動散歩を停止':'自動散歩',()=>{info.close();if(autoStrollRunning())stopAutoStroll();else startAutoStroll();}),
  btn('小さな地図・散歩・視点の詳細',()=>{info.close();setExploreOpen(true);}),
  btn('従来の庭の造形・配色',go('appearance')),
  btn('景色のしおり',go('scenery')),
  btn('新しい観測世界に戻る',()=>{info.close();rootSceneHost.arm();},!rootSceneHost.shown())
 ];
 group('世界','散歩・地図・造形・描画方式',worldButtons);
 group('音','録音・再生・原音と合成音',[
  btn('録音履歴・原音の保存・詳しい録音設定',()=>openIntegratedRecorder()),
  btn('録音の層',go(active?'m12-layers':'layers')),
  btn('原音の譜面',go(active?'m12-score':'score')),
  btn('世界を聴く・合成音・書き出し',go(active?'m12-listen':'world-listening'))
 ]);
 group('観測','尺度・顕微鏡・関係・研究',active?[
  btn('選んだ音の理由・原音・顕微鏡',go('m12-guide')),
  btn('観測尺度：'+(q?.scale??1)+'秒（切替）',()=>{void rootM12Action('scale');openInfo('m12-details');}),
  btn('詳しい音響観測・関係研究（従来の庭）',legacy('inspect'))
 ]:[
  btn('ワールドガイド',()=>openGuide('world')),btn('観測室・各種研究機能',go('inspect')),
  btn('尺度・粒の庭',go('grain')),btn('音を比べる',go('compare')),btn('選んだ音の顕微鏡',go('micro'),!srcOf(selected)),
  btn('音の関係・時間・左右',go('stereo')),btn('成長の記録',go('growth'))
 ]);
 group('管理','再構築・バックアップ・復元・使い方',[
  btn('世界の再構築・録音の層',go('m12-layers')),
  btn('世界のしおり・保存／復元',go(active?'m12-backup':'backup')),
  btn('従来世界のしおり・バックアップ',legacy('backup')),
  btn('使い方',go('help')),
  btn(research?'すっきりした表示に戻す':'従来の操作群を表示（比較・研究用）',()=>{if(!research&&active)rootSceneHost.showLegacy();$('app').dataset.m14Research=String(!research);info.close();})
 ]);
 // Settings categories are one-at-a-time, preserving a single open surface.
 for(const d of body.querySelectorAll('.m14-settings-group'))d.addEventListener('toggle',()=>{if(d.open)for(const other of body.querySelectorAll('.m14-settings-group[open]'))if(other!==d)other.open=false;});
}
function ensureRootRecorder(){
 if(rootRecorder)return rootRecorder;
 try{
  rootSceneHost=createRootSceneHost({app:$('app'),stage:$('stage'),onAction:rootM12Action,
   onActivate:()=>{try{localStorage.setItem('soundrium-main-view-v1','m12');}catch{}silenceCaptureAudio();keys.clear();pressed.clear();stopAutoStroll('context-changed');frameGovernor.invalidate();},
   onDeactivate:()=>{rootSoundGeneration++;rootSoundPending=false;rootAutoPending=false;rootViewCycle.reset();rootDetail?.cancel();try{localStorage.setItem('soundrium-main-view-v1','legacy');}catch{}releaseRootM12Audio();worldSynth.setEnabled(false);worldSynth.quiet();lastSynthKey=null;lastSynthPlan=null;rootRecorder?.api.globe.stopAuto();frameGovernor.invalidate();}});
  rootDetail=createRootDetailController({eligible:()=>!!rootSceneHost?.active()&&!rootRecorder?.api.active()&&!captureAudioBlocked(),install:(art,key)=>{
   const r=rootRecorder?.api;if(!r)return;
   if(!art){void r.globe.setLegacyArt(null);return;}
   if(r.stats().world?.revisionHash===key&&r.globe.stats().scale===1&&!r.active())void r.globe.setLegacyArt(art);
  }});
  try{if(localStorage.getItem('soundrium-m12-detail')==='light')rootDetail.setPreferred(false);}catch{}
  rootRecorderHost=document.createElement('div');rootRecorderHost.id='m12RootRecorder';rootRecorderHost.hidden=true;rootRecorderHost.setAttribute('aria-label','サウンドリウム本体の長時間録音');$('app').append(rootRecorderHost);
  let initialViewMode='garden';try{const saved=localStorage.getItem('soundrium-m12-display-mode');if(localStorage.getItem('soundrium-main-view-v1')==='m12'&&['garden','garden-walk','scene','map','inside'].includes(saved))initialViewMode=saved;}catch{}
  rootRecorder=createEmbeddedRecorder({host:rootRecorderHost,viewCanvas:rootSceneHost.canvas,initialViewMode,onPrimaryBegin:()=>{if(info.open)info.close();rootSceneHost.arm();},captureFence:{
   acquire:()=>{if(!rootCorpusCanMutate())return false;rootSoundGeneration++;rootSoundPending=false;rootDetail?.cancel();return acquireCaptureOutput('m12');},
   ready:()=>captureOutputReady('m12'),
   markStarted:()=>{if(captureOutputOwned('m12'))captureOutputFence.started=true;},
   release:()=>releaseCaptureOutput('m12')
  },onPresentation:p=>{rootSceneHost?.present(p);syncM15SkySummary(p.stats);startRootAutoWhenReady(p.stats);if(p.visible?.packet&&(p.stats.meshState==='ready'||p.stats.mode==='map'))try{localStorage.setItem('soundrium-m12-display-mode',p.stats.mode);}catch{}rootDetail?.offer({packet:p.visible?.packet,scale:p.stats.scale,owners:p.stats.owners,meshState:p.stats.meshState});},onCommitted:r=>{if(r.outcome==='numeric-reconstructed'||r.outcome==='numeric-partial')toast('保全した原音から観測世界を育てました。');if(rootCorpusSession&&!rootCorpusSession.snapshot().active&&!rootCorpusSession.snapshot().closed)void rootCorpusSession.send('load').catch(()=>{});}});
  delete $('app').dataset.m14Loading;$('app').dataset.m14Simple='true';$('app').dataset.m14Research='false';$('importBtn').querySelector('span').textContent='WAVを追加';
  try{const saved=localStorage.getItem('soundrium-m12-style');if(['garden','light','abstract'].includes(saved)){rootStyleToggle.remember(saved);rootRecorder.api.globe.setStyle(saved);}}catch{}
  return rootRecorder;
 }catch(e){delete $('app').dataset.m14Loading;rootRecorderHost?.remove();rootRecorderHost=null;rootRecorder=null;rootDetail?.dispose();rootDetail=null;rootSceneHost?.dispose();rootSceneHost=null;toast('長時間録音の準備ができません。以前の世界はそのままです。');return null;}
}
async function restoreRootM12Mode(){
 // Mount the same recorder on the initial screen, with details folded.
 // Preserve an explicitly selected legacy world. Never migrate originals here.
 const r=ensureRootRecorder();if(!r)return;
 let preference=null;try{preference=localStorage.getItem('soundrium-main-view-v1');}catch{}
 if(preference==='m12'||preference===null&&demo)rootSceneHost.arm();
}
function openIntegratedRecorder(){
 menuCoordinator.closeAll();
 if(info.open)info.close();const r=ensureRootRecorder();if(r)r.open();
}
async function presentIntegratedCommit(r){
 if(!r.packet)return;const recorder=ensureRootRecorder();if(!recorder)return;
 rootSceneHost.arm();if(await recorder.api.acceptCommitted(r.packet,r.terrain)){if(info.open&&panelKind==='add-sound')info.close();toast('新しい観測版を確定しました。造形の準備ができるまで以前の庭を保持します。');}
}
function renderRootM12Layers(){
 const r=rootRecorder?.api,session=ensureRootCorpusSession(),s=session.snapshot(),cat=s.catalog;
 body.append(create('p','音を加えるたびに全録音を同じ世界で観測します。個々のファイルは島になりません。','note'));
 if(!cat){body.append(create('p','保存済み原音を確認中…','note'),panelButton('履歴を更新',()=>void session.send('load').then(()=>{if(panelKind==='m12-layers'&&info.open)openInfo('m12-layers');}).catch(e=>toast(e.message)),!!s.active));if(!s.active&&!s.error)void session.send('load').then(()=>{if(panelKind==='m12-layers'&&info.open)openInfo('m12-layers');}).catch(e=>toast(e.message));return;}
 body.append(create('b','保全済み原音 '+cat.sources.length+'件・追加記録 '+cat.occurrences.length+'件'));
 for(const src of cat.sources){const row=create('div',null,'info-card'),name=cat.occurrences.find(o=>o.sourceHash===src.sourceHash)?.label||src.sourceHash.slice(0,12)+'…',seconds=src.header.frameCount/src.header.sampleRate;row.append(create('b',name),create('p',seconds.toFixed(2)+'秒 ｜ '+src.header.sampleRate+'Hz ｜ '+(src.state==='observed'?'観測済み':'原音保全済み・観測待ち')+(src.unknownTail?' ｜ 末尾不明':'') ,'note'));body.append(row);}
 const label=create('label','世界を再構築する際の処理の余裕'),select=document.createElement('select');
 for(const [v,t] of [['balanced','標準'],['light','軽め（粗い観測尺度を優先）'],['fine','詳細優先（比較予算内）']]){const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o);}label.append(select);body.append(label);
 body.append(panelButton('世界を育て直す',async()=>{try{let v=await session.send('rebuild',{budgets:rootCorpusBudget(select.value)});if(v.packet)await presentIntegratedCommit(v);if(panelKind==='m12-layers'&&info.open)openInfo('m12-layers');}catch(e){toast(e.message);}},!!s.active||!!r?.active()||!cat.sources.length),panelButton('音を追加',()=>openInfo('add-sound')));
}
function syncM15SkySummary(q){
 const a=document.getElementById('m15SkySummary'),x=q?.skySummary;if(!a||!x)return;
 a.textContent='空の遠景標本：表示 '+x.shown+'／'+(x.filter==='all'?'主候補 ':'候補 ')+x.eligible+' ｜ 重複 '+x.suppressed.overlap+' ｜ 予算 '+x.suppressed.budget+' ｜ 離隔 '+x.suppressed.clearance;
}
function renderRootM12Appearance(){
 const r=rootRecorder?.api,q=r?.globe.stats(),v=r?.presentation.snapshot().visible?.packet;if(!r||!q){body.append(create('p','新しい世界の準備ができていません。','note'));return;}
 const detail=rootDetail?.snapshot();
 if(q.skySummary){const summary=create('p',null,'note');summary.id='m15SkySummary';body.append(summary);syncM15SkySummary(q);}
 if(q.terrainVersion)body.append(create('p','音響地表：新しい地表意図 ｜ 有効描画標本 '+(q.terrainSummary?.measuredSamples??0)+' ｜ 新植物 '+(q.specimenSummary?.shown??0)+'/'+(q.specimenSummary?.eligible??0)+'（画面上の描画件数）','note'));
 body.append(create('p','描画の軽さや見た目だけを変更します。原音、観測点、場所、関係の定規は変更しません。','note'),create('p','現在：'+(q.renderer==='webgl2'?'GPU':'CPU')+' ｜ '+q.scale+'秒尺度 ｜ 詳細造形 '+(q.legacyOwners??0)+'地点。'+(q.legacyReason?' '+q.legacyReason:'') ,'note'));
 const changeStyle=async(style)=>{rootStyleToggle.remember(style);r.globe.setStyle(style);try{localStorage.setItem('soundrium-m12-style',style);}catch{}if(r.globe.stats().mode==='map')await r.globe.setMode('garden');openInfo('m12-appearance');};
 body.append(create('b','世界観の見方'),panelButton('庭の世界（具象）',()=>void changeStyle('garden')),panelButton('光の世界',()=>void changeStyle('light')),panelButton('抽象レイヤー',()=>void changeStyle('abstract')),panelButton('音響観測地図',async()=>{await r.globe.setMode('map');openInfo('m12-appearance');}));
 body.append(panelButton(detail?.preferred?'軽い造形を優先':'従来の詳細造形を優先',()=>{const value=!detail?.preferred;rootDetail?.setPreferred(value);try{localStorage.setItem('soundrium-m12-detail',value?'rich':'light');}catch{}openInfo('m12-appearance');}),
 panelButton(q.rendererChoice==='gpu'?'CPU描画へ':'GPU描画へ',async()=>{await r.globe.setRenderer(q.rendererChoice==='gpu'?'cpu':'gpu');openInfo('m12-appearance');}),
 panelButton(q.decorations?'音響造形を隠す':'音響造形を表示',()=>{r.globe.setDecorations(!q.decorations);openInfo('m12-appearance');}),
 panelButton(q.threads?'音の糸を隠す':'音の糸を表示',()=>{r.globe.setThreads(!q.threads);openInfo('m12-appearance');}));
 const filter=document.createElement('select');for(const [id,name] of [['all','全種類'],['bamboo-shoot','タケノコ'],['rhythm-chimes','小鐘'],['return-weave','織り壁'],['prediction-fork','予想芽'],['motion-strata','揺らぎの地層'],['pinnula-tacita','余白の羽状葉'],['ramus-resonans','分岐する響き'],['campanula-auris','耳を澄ます花'],['window-tree','窓の樹'],['time-ring-tower','時輪の塔'],['glass-organ','玻璃のオルガン'],['migrant-seed','渡り種'],['inverse-rain','逆雨の泉'],['sky-specimen','空の標本箱']]){const o=document.createElement('option');o.value=id;o.textContent=name;filter.append(o);}filter.value=q.decorationFilter;filter.onchange=()=>r.globe.setDecorationFilter(filter.value);const label=create('label','造形の種類');label.append(filter);body.append(label);
 const held=r.presentation.snapshot().held;body.append(panelButton(held?'VA表示保留を解除':'VA表示保留（録音・解析を継続）',()=>{r.presentation.hold(!held);openInfo('m12-appearance');}),panelButton('従来の造形・配色の設定',()=>{rootSceneHost.showLegacy();openInfo('appearance');}));
}
function rootM12SynthesisPlan(){
 const r=rootRecorder?.api,v=r?.presentation.snapshot().visible?.packet,q=r?.globe.stats(),input=rootM12SynthInput;
 if(!v||v.provisional||r.active()||!input||input.revisionHash!==v.revisionHash||input.scaleSeconds!==q.scale||r.stats().world?.revisionHash!==v.revisionHash)return null;
 const listener=['inside','garden-walk'].includes(q.mode)&&q.walk?{x:q.walk.x,z:q.walk.z}:{overview:true};
 const key=[input.revisionHash,q.scale,q.mode,Math.round((listener.x??0)*4),Math.round((listener.z??0)*4)];
 if(!rootM12SynthKey||!key.every((x,i)=>x===rootM12SynthKey[i])){rootM12SynthKey=key;rootM12SynthPlan=buildWorldSynthesisPlan(input.rows,{listener,wrap:['garden','garden-walk'].includes(q.mode)?null:86});}
 return rootM12SynthPlan;
}
// The basic sound switch is an explicit user gesture. Unlock only during
// that gesture; commit a verified input only for the same display/ruler.
// Any stop, capture, mode departure or stale response leaves output quiet.
async function toggleRootM12Sound(){
 if(captureAudioBlocked())return;
 if(rootSoundPending||worldSynth.enabled&&worldSynth.state==='ready'){
  rootSoundGeneration++;rootSoundPending=false;worldSynth.setEnabled(false);worldSynth.quiet();tickWorldSynth();return;
 }
 const r=rootRecorder?.api,v=r?.presentation.snapshot().visible?.packet,q=r?.globe.stats();
 if(!v||v.provisional||r.active()||r.stats().world?.revisionHash!==v.revisionHash){toast('確定した世界ができると地形の音を聴けます。');return;}
 const gen=++rootSoundGeneration,session=ensureRootCorpusSession();rootSoundPending=true;worldSynth.setEnabled(true);
 // Call unlock synchronously within the click. Until verified synthesis input
 // exists tickWorldSynth cannot schedule any plan, and the output stays quiet.
 const ready=worldSynth.unlock();tickWorldSynth();
 try{
  if(!rootM12SynthesisPlan()?.measured){const out=await session.send('synth-input',{revisionHash:v.revisionHash,scaleSeconds:q.scale});
   if(gen!==rootSoundGeneration||captureAudioBlocked()||!rootSceneHost?.active()||r.active()||r.stats().world?.revisionHash!==v.revisionHash||r.globe.stats().scale!==q.scale)throw Error('観測版が変わったため、音の準備を停止しました。');
   rootM12SynthInput=out.input;rootM12SynthKey=null;rootM12SynthPlan=null;
  }
  if(!await ready||!rootM12SynthesisPlan()?.measured)throw Error('地形の音を準備できませんでした。');
  if(gen!==rootSoundGeneration||captureAudioBlocked()||!rootSceneHost?.active())return;
 }catch(e){if(gen===rootSoundGeneration){worldSynth.setEnabled(false);worldSynth.quiet();if(!captureAudioBlocked())toast(e.message);}}
 finally{if(gen===rootSoundGeneration){rootSoundPending=false;tickWorldSynth();}}
}
function renderRootM12Listening(){
 const r=rootRecorder?.api,v=r?.presentation.snapshot().visible?.packet,q=r?.globe.stats(),p=rootM12SynthesisPlan();
 body.append(create('p','観測した帯域分布・包絡・動きと、世界の仮想位置から響きを合成します。原音を再現するものではなく、観測世界の音です。','note'));
 const allowed=!!v&&!v.provisional&&r.stats().world?.revisionHash===v.revisionHash&&!r.active();
 body.append(create('p',p?.measured?'観測地点 '+p.measured+'個・原音 '+p.sourceCount+'件から合成します。':'現在の観測世界の帯域根拠を確認してください。','note'));
 body.append(panelButton('地形の音の根拠を照合',async()=>{if(!allowed)return;try{const out=await ensureRootCorpusSession().send('synth-input',{revisionHash:v.revisionHash,scaleSeconds:q.scale});if(r.stats().world?.revisionHash!==v.revisionHash||r.globe.stats().scale!==q.scale||r.active())return;rootM12SynthInput=out.input;rootM12SynthKey=null;rootM12SynthPlan=null;if(panelKind==='m12-listen'&&info.open)openInfo('m12-listen');}catch(e){toast(e.message);}},!allowed));
 const lab=create('label','合成音の音量'),gain=document.createElement('input');gain.type='range';gain.min='0';gain.max='1';gain.step='.05';gain.value=String(worldSynth.volume);gain.oninput=()=>worldSynth.setVolume(Number(gain.value));lab.append(gain);body.append(lab);
 body.append(panelButton('♫ 地形の音で散歩する',()=>{if(captureAudioBlocked()||!rootM12SynthesisPlan()?.measured)return;worldSynth.setEnabled(true);void worldSynth.unlock();info.close();},!p?.measured),
  panelButton('合成音をWAVで保存（12秒）',async()=>{const plan=rootM12SynthesisPlan();if(!plan?.measured)return;try{const wav=await renderWorldSynthesisWav(plan,{volume:worldSynth.volume});const url=URL.createObjectURL(wav),link=document.createElement('a');link.href=url;link.download='Soundrium-M12-terrain-synthesis.wav';link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);toast('地形の合成音を保存しました。元の録音は変更していません。');}catch(e){toast(e.message);}},!p?.measured),
  panelButton('合成音を停止',()=>{worldSynth.setEnabled(false);worldSynth.quiet();}),panelButton('元の音を聴く・譜面',()=>openInfo('m12-score')));
}
function renderRootM12Score(){
 const r=rootRecorder?.api,session=ensureRootCorpusSession(),s=session.snapshot();
 body.append(create('p','選んだ原音の時間区間を並べて聴きます。世界が再構築されても、譜面は保存時の正確な原音と区間を参照します。','note'));
 if(!rootM12ScoreData){body.append(create('p','保存した譜面を読み込み中…','note'));if(!s.active)void session.send('score-load').then(v=>{rootM12ScoreData=v.score;if(panelKind==='m12-score'&&info.open)openInfo('m12-score');}).catch(e=>toast(e.message));return;}
 const score=rootM12ScoreData,rows=score.cues;body.append(create('b','原音 '+rows.length+'区間'));
 const player=create('audio');player.controls=true;player.hidden=true;player.style.width='100%';const now=create('p','準備した原音は再生ボタンで聴けます。','note');
 const continuous=document.createElement('input');continuous.type='checkbox';continuous.checked=true;const label=create('label','順番に続けて再生');label.prepend(continuous);body.append(label,player,now);
 async function prepareCue(index,auto=false){
  if(r?.active()||!rows[index])return;releaseRootM12Audio();const generation=rootM12ScoreGeneration,key=rows[index].key;
  try{const out=await session.send('score-original',{selection:{expectedRevision:score.revision,key}});
   if(!player.isConnected||panelKind!=='m12-score'||generation!==rootM12ScoreGeneration||out.key!==key||out.scoreRevision!==score.revision||r?.active())return;
   rootM12AudioURL=URL.createObjectURL(out.blob);rootM12Audio=player;player.src=rootM12AudioURL;player.hidden=false;now.textContent=(index+1)+' / '+rows.length+' ｜ '+((out.cue.endFrame-out.cue.startFrame)/out.cue.rate).toFixed(3)+'秒';
   player.onended=()=>{if(generation===rootM12ScoreGeneration&&continuous.checked&&index+1<rows.length)void prepareCue(index+1,true);};
   if(auto)try{await player.play();}catch{now.textContent+=' ｜ 再生ボタンを押してください。';}
  }catch(e){toast(e.message);}
 }
 const edit=async(keys)=>{releaseRootM12Audio();try{const v=await session.send('score-edit',{selection:{expectedRevision:score.revision,keys}});rootM12ScoreData=v.score;if(panelKind==='m12-score'&&info.open)openInfo('m12-score');}catch(e){toast(e.message);}};
 body.append(panelButton('先頭の音を準備',()=>void prepareCue(0),!rows.length||r?.active()),panelButton('再生を停止',()=>{releaseRootM12Audio();player.hidden=true;now.textContent='停止しました。';}));
 for(let i=0;i<rows.length;i++){const cue=rows[i],card=create('div',null,'info-card'),keys=rows.map(c=>c.key);card.append(create('b',(i+1)+' ｜ '+cue.sourceHash.slice(0,8)+'…'),create('p',(cue.startFrame/cue.rate).toFixed(3)+'–'+(cue.endFrame/cue.rate).toFixed(3)+'秒','note'),panelButton('原音を開く',()=>void prepareCue(i),r?.active()),panelButton('↑',()=>{[keys[i-1],keys[i]]=[keys[i],keys[i-1]];void edit(keys);},i===0||r?.active()),panelButton('↓',()=>{[keys[i+1],keys[i]]=[keys[i],keys[i+1]];void edit(keys);},i===rows.length-1||r?.active()),panelButton('譜面から外す',()=>void edit(keys.filter(k=>k!==cue.key)),r?.active()));body.append(card);}
 body.append(panelButton('譜面を更新',()=>void session.send('score-load').then(v=>{rootM12ScoreData=v.score;if(panelKind==='m12-score'&&info.open)openInfo('m12-score');}).catch(e=>toast(e.message))),panelButton('従来の世界の譜面',()=>{rootSceneHost.showLegacy();openInfo('score');}));
}
function renderRootM12Backup(){
 const r=rootRecorder?.api,v=r?.presentation.snapshot().visible?.packet;
 body.append(create('p','確定した観測世界のZIPを手元へ保存します。原音WAVは含みません。録音室で原音を別途保存できます。旧版のしおりは変更しません。','note'));
 const spectral=document.createElement('input'),chronology=document.createElement('input');spectral.type=chronology.type='checkbox';const a=create('label','8/32帯域の観測根拠を同梱'),b=create('label','録音日時の根拠も同梱（任意・日時を含む）');a.prepend(spectral);b.prepend(chronology);body.append(a,b);
 const eligible=!!v&&!v.provisional&&r.stats().world?.revisionHash===v.revisionHash&&!r.active();
 body.append(panelButton('確定した観測世界をZIPで保存',async()=>{if(!eligible||r.stats().world?.revisionHash!==v.revisionHash||r.active())return;try{const out=await ensureRootCorpusSession().send('export-world',{revisionHash:v.revisionHash,includeSpectral:spectral.checked,includeChronology:chronology.checked});const e=out.exported;if(panelKind!=='m12-backup'||!info.open||e.revisionHash!==v.revisionHash||r.stats().world?.revisionHash!==v.revisionHash)return;releaseRootM12Export();rootM12ExportURL=URL.createObjectURL(e.blob);const link=create('a','ZIPを保存');link.href=rootM12ExportURL;link.download=e.filename;body.append(link);link.click();}catch(e){toast(e.message);}},!eligible),panelButton('原音の録音履歴・WAV保存',()=>openIntegratedRecorder()),panelButton('従来の世界のしおり',()=>{rootSceneHost.showLegacy();openInfo('backup');}));
}
function ensureRootCorpusSession(){
 if(!rootCorpusSession||rootCorpusSession.snapshot().closed){
  rootCorpusSession=createRootCorpusSession();
  rootCorpusSession.subscribe(s=>{
   if(s.active&&!rootCorpusBusyOwned){if(!busy){busy=true;rootCorpusBusyOwned=true;}}
   else if(!s.active&&rootCorpusBusyOwned){rootCorpusBusyOwned=false;busy=false;}
   updateProjectBadge();
  });
 }return rootCorpusSession;
}
function renderRootM12Guide(){
 const r=rootRecorder?.api,p=r?.presentation.snapshot().visible?.packet,q=r?.globe.stats();if(!p){body.append(create('p','表示できる観測世界はまだありません。','note'));return;}
 const l=p.layers.find(x=>x.scaleSeconds===q.scale),n=l?.nodes.find(x=>x.id===q.selected),source=n&&(p.sourceEvidence??[]).find(s=>s.sourceHash===n.sourceHash);
 body.append(create('p','録音ごとに島を作らず、同じ定規の音をひとつの世界に重ねています。見た目の近さと音響の近さは違います。'),create('b','現在の観測世界'),create('p',(p.provisional?'録音中の暫定観測':'確定した観測')+' ｜ '+q.scale+'秒尺度、'+q.owners+'地点、確定した近い関係 '+q.nearEdges+'件。'),create('p',(p.provisional?'録音中の保存確認済み範囲と以前の観測。':'原音 '+(p.sourceEvidence?.length??0)+'件。')+'尺度や定規が異なる観測を混同しません。未知部分も無理に形にしません。','note'));
 if(n){const f=l.scene?.nodes?.find(x=>x.id===n.id);body.append(create('b','選んだ音のかけら'),create('p',source?((n.startFrame/source.rate).toFixed(3)+'〜'+(n.endFrame/source.rate).toFixed(3)+'秒、'+n.zone+'。'):'観測区間未確認。'),create('p',f?.form?'造形：'+(f.form.kind??f.form.family??'音響観測からの形'):'造形未成立','note'));
  const measured=f?.evidence,form=f?.form,fmt=(x,d=2)=>Number.isFinite(x)?x.toFixed(d):'未観測';
  if(form&&measured){const card=create('div',null,'info-card'),name={forest:'森・樹冠',snow:'雪・棚',crystal:'氷・結晶',shore:'岸辺・段丘'};
   const dominant=name[form.dominant]??form.family;card.append(create('b','なぜこの形なの？'),create('p',dominant+'を中心とする造形。帯域の分布と時間包絡で形を選び、近い音の観測が色の個性に加わります。'),create('div','半径 '+fmt(form.radius)+' ／ 高さ '+fmt(form.rise)+' ／ 傾き '+fmt(form.lean)),create('div','近傍による色の混合 '+fmt(form.contextMix*100,1)+'%（根拠 '+form.contextCount+'地点）'));
   const details=document.createElement('details'),summary=create('summary','詳しい観測値を読む');details.append(summary,create('p','音量 RMS '+fmt(measured.level?.rmsDb,1)+' dBFS。時間の広がり '+fmt(measured.shape?.spread)+'、強弱の差 '+fmt(measured.shape?.contrast)+'。'),create('p','H/P/R：'+[measured.morphology?.H,measured.morphology?.P,measured.morphology?.R].map(x=>fmt(x,3)).join(' / ')+'。時間のゆらぎ '+fmt(measured.motion?.withinTV,3)+'、反復性 '+fmt(measured.structure?.recurrence?.RR,3)+'。'));
   const w=form.individual;if(w)details.append(create('p','個体の造形比：'+Object.keys(name).map(k=>name[k]+' '+fmt(w[k]*100,1)+'%').join(' ｜ ')));
   details.append(create('p','値はこの尺度・定規に限ります。描画上の距離、実際の音源位置、未計測の特徴を表す値ではありません。','note'));card.append(details);body.append(card);
  }

  const terrain=r.globe.selectedTerrain?.();if(terrain?.sky){
   const sky=terrain.sky,m=sky.metrics,card=create('div',null,'info-card'),fmt=x=>Number.isFinite(x)?x.toFixed(3):'未観測';
   card.append(create('b','空の遠景標本'),create('p',sky.primary?'主造形：'+SKY_NAMES[sky.primary]:'従来の空の造形（新しい条件は未成立）'),create('p',describeSky(sky),'note'));
   if(m)card.append(create('p','平均TV '+fmt(m.TV)+' ／ 最大TV '+fmt(m.maxTV)+' ／ 秒間H '+fmt(m.B)+' ／ H '+fmt(m.H)+' ／ 包絡対比 '+fmt(m.shape?.contrast),'note'));
   card.append(create('p','元の観測地点からの表示。物理的な高度や飛行方向ではありません。','note'));body.append(card);
  }if(terrain&&n.zone!=='sky'){const names={grass:'草',rock:'岩',sand:'砂',snow:'雪',ice:'氷',spring:'泉'};const card=create('div',null,'info-card');card.append(create('b','地表の音響観測'),create('p',Object.keys(names).map(k=>names[k]+' '+(Number.isFinite(terrain.terrain.scores[k])?(terrain.terrain.scores[k]*100).toFixed(0)+'%':'未対応')).join(' ｜ ')),create('p','地表強度は個別の観測からの造形候補。合計100%にはなりません。実際の素材や音源の同定ではありません。','note'));for(const plant of terrain.specimens??[])card.append(create('p',({'pinnula-tacita':'余白の羽状葉','ramus-resonans':'分岐する響き','campanula-auris':'耳を澄ます花'}[plant.kind]??plant.kind)+'：'+(plant.status==='eligible'?'発生候補':plant.status==='unavailable'?'根拠未対応':'条件外'),'note'));body.append(card);}
  const selectedRevision=p.revisionHash,selectedId=n.id;
  const playable=!p.provisional&&r.stats().world?.revisionHash===selectedRevision&&!r.active()&&p.support.some(s=>s.id===selectedId&&s.state==='observed');
  body.append(panelButton('選んだ原音を開く',async()=>{releaseRootM12Audio();if(!playable||r.stats().world?.revisionHash!==selectedRevision||r.active())return;try{const v=await ensureRootCorpusSession().send('original',{selection:{revisionHash:selectedRevision,id:selectedId}});if(panelKind!=='m12-guide'||r.globe.stats().selected!==selectedId||r.stats().world?.revisionHash!==selectedRevision)return;rootM12AudioURL=URL.createObjectURL(v.blob);rootM12Audio=document.createElement('audio');rootM12Audio.controls=true;rootM12Audio.src=rootM12AudioURL;body.append(rootM12Audio);}catch(e){toast(e.message);}},!playable));
  body.append(panelButton('原音の譜面に追加',async()=>{
   if(!playable||r.active()||r.stats().world?.revisionHash!==selectedRevision)return;
   try{const session=ensureRootCorpusSession(),prior=(await session.send('score-load')).score;
    const v=await session.send('score-add',{selection:{expectedRevision:prior.revision,worldRevision:selectedRevision,id:selectedId}});rootM12ScoreData=v.score;toast('原音の区間を譜面に追加しました。');}
   catch(e){toast(e.message);}
  },!playable));
  const microscopeHost=create('div',null,'m12-microscope');
  body.append(panelButton('音の顕微鏡（50・250ms）',async()=>{
   releaseRootM12Audio();if(!playable||r.active()||r.stats().world?.revisionHash!==selectedRevision)return;
   try{const v=await ensureRootCorpusSession().send('microscope',{selection:{revisionHash:selectedRevision,id:selectedId}});
    if(!microscopeHost.isConnected||panelKind!=='m12-guide'||r.globe.stats().selected!==selectedId||r.stats().world?.revisionHash!==selectedRevision||v.microscope?.ownerId!==selectedId)return;
    renderM12Microscope(microscopeHost,v.microscope,{onGrainClear:releaseRootM12Audio,onGrain:async selection=>{
     if(r.active()||r.stats().world?.revisionHash!==selectedRevision)return;
     try{const g=await ensureRootCorpusSession().send('grain-original',{selection});const audio=microscopeHost.querySelector('[data-grain-audio]');
      if(!microscopeHost.isConnected||r.globe.stats().selected!==selectedId||g.worldRevision!==selectedRevision||g.ownerId!==selectedId||audio?.dataset.grainId!==g.grainId)return;
      releaseRootM12Audio();rootM12AudioURL=URL.createObjectURL(g.blob);rootM12Audio=audio;audio.src=rootM12AudioURL;audio.hidden=false;
     }catch(e){toast(e.message);}
    }});
   }catch(e){toast(e.message);}
  },!playable),microscopeHost);
  const near=l.edges.filter(e=>e.a===n.id||e.b===n.id).sort((a,b)=>a.d-b.d||(a.a+'|'+a.b).localeCompare(b.a+'|'+b.b));body.append(create('p','確認された近い関係 '+near.length+'件。','note'));
  for(const e of near.slice(0,8)){const other=e.a===n.id?e.b:e.a;body.append(panelButton('関係をたどる ｜ 距離 '+e.d.toFixed(4),()=>{r.globe.select(other);r.globe.focus();openInfo('m12-guide');}));}
 }else {body.append(create('p','景色に触れて一つの音を選んでね。','note'));const first=l?.nodes.find(x=>x.comparable);if(first)body.append(panelButton('観測地点へ',()=>{r.globe.select(first.id);r.globe.focus();openInfo('m12-guide');}));}
 const detailAllowed=!p.provisional&&q.scale===1&&r.stats().world?.revisionHash===p.revisionHash&&!r.active();
 body.append(panelButton(q.legacyRequested?'軽い造形に戻す':'従来の詳細造形（1秒・GPU）',async()=>{
  if(q.legacyRequested){rootDetail?.setPreferred(false);try{localStorage.setItem('soundrium-m12-detail','light');}catch{}await r.globe.setLegacyArt(null);openInfo('m12-guide');return;}
  if(!detailAllowed)return;try{const a=await ensureRootCorpusSession().send('legacy-art',{revisionHash:p.revisionHash});if(r.stats().world?.revisionHash!==p.revisionHash||r.active())return;await r.globe.setLegacyArt(a.art);openInfo('m12-guide');}catch(e){toast(e.message);}
 },!detailAllowed&&!q.legacyRequested));
 body.append(panelButton('音を追加',()=>openInfo('add-sound')),panelButton('録音の詳細設定',()=>openIntegratedRecorder()),panelButton('従来の庭・しおりへ戻る',()=>{info.close();rootSceneHost.showLegacy();}));
}
function mountIntegratedCorpus(host){
 try{
  rootCorpusPanel?.dispose();rootCorpusPanel=mountRootCorpusPanel(host,ensureRootCorpusSession(),{canMutate:()=>rootCorpusCanMutate(),onCommitted:r=>void presentIntegratedCommit(r)});
 }catch(e){host.append(create('p','新しい観測基盤の準備ができません。以前の世界はそのままです。','note'));}
}
window.addEventListener('pagehide',()=>{rootCorpusSession?.cancel();});
document.addEventListener('click',e=>{
 if(!rootSceneHost?.active())return;
 const hit=e.target?.closest?.('#guideBtn,#openHelp,#layersBtn,#compareBtn,#grainBtn,#worldviewBtn,#appearanceBtn,#backupBtn,#worldListenBtn,#scoreBtn,#worldSynthToggle,#viewBtn,#styleBtn,#lensBtn,#inspectBtn');
 if(!hit)return;e.preventDefault();e.stopImmediatePropagation();
 if(hit.id==='viewBtn'){rootM12Action('view');return;}if(hit.id==='grainBtn'||hit.id==='lensBtn'){rootM12Action('scale');return;}
 if(hit.id==='layersBtn'){openInfo('m12-layers',true);return;}if(hit.id==='backupBtn'){openInfo('m12-backup',true);return;}if(hit.id==='scoreBtn'){openInfo('m12-score',true);return;}if(hit.id==='worldListenBtn'){openInfo('m12-listen',true);return;}if(hit.id==='worldSynthToggle'){void toggleRootM12Sound();return;}
 if(hit.id==='appearanceBtn'){openInfo('m12-appearance',true);return;}if(hit.id==='worldviewBtn'||hit.id==='styleBtn'){void rootM12Action('style');return;}
 openInfo('m12-guide',true);
},true);

function renderAddSound(){
 body.append(create('p','録音するか、WAVを追加すると世界が育ちます。もとの音は残ります。'));
 const recorderCard=create('div',null,'info-card');recorderCard.append(create('b','その場で長く音を録る'),create('p','本体を開いたまま、録音の保全・解析・景色の暫定観測を行います。','note'),panelButton('録音の詳細設定',()=>openIntegratedRecorder(),!rootCorpusCanMutate()));if($('app').dataset.m14Research==='true')body.append(recorderCard);
 mountIntegratedCorpus(body);
 const legacy=document.createElement('details');legacy.className='m12-later-settings';legacy.append(create('summary','詳しい設定・従来の庭の録音'));body.append(legacy);
 const before=[...body.children];
 body.append(create('p','従来の庭に音を追加する場合はこちら（従来の保存枠）。','note'));
 if(typeof renderDWorldCapacity==='function')renderDWorldCapacity();
 const tile=create('div',null,'info-card');tile.append(create('b','手元にある音'),create('p','WAVファイルを選んで、元の音と観測を端末に保存。','note'),panelButton('WAVファイルを選ぶ',()=>{info.close();$('file').click()},busy||metaBusy||['checking','blocked','archive'].includes(storageMode)));body.append(tile);
 const mic=create('div',null,'info-card');mic.append(create('b','いま、その場所の音'),create('p','開始ボタンを押した時だけマイクを使う試験版。最大'+CAPTURE_MAX_SECONDS+'秒（残り容量に応じて短縮）、録音後に保存か追加を選べます。','note'),panelButton(captureResult?'未追加の録音を確認':'その場で音を録る（試験版）',()=>openInfo('capture')));body.append(mic);
 const walkCard=create('div',null,'info-card');walkCard.append(create('b','散歩しながら録音'),create('p','今の庭を歩きながら、録音と端末保全を並行します。標準2分、10分は実験。確定した観測は独立した小庭に表示します。公式世界にはまだ追加しません。','note'),panelButton('歩きながら音を録る（試験）',()=>openInfo('live-inline',true),!inlineCaptureCanStart()));body.append(walkCard);
 const liveCard=create('div',null,'info-card');liveCard.append(create('b','長い音を保全する（M10実験室）'),create('p','録音と端末保全を分けて確認する独立試験です。標準2分・10分は明示同意の実験。ここではまだ世界へ追加しません。','note'),panelButton('長時間録音の試験室を開く',()=>{if(inlineCaptureActive())return;silenceCaptureAudio();window.open('./m10-live-lab.html','_blank','noopener,noreferrer')},captureLive()||!!captureResult||captureAdding||busy||metaBusy||!!pendingImport));body.append(liveCard);
 const recoveryCard=create('div',null,'info-card');recoveryCard.append(create('b','録音の保全試験室（別ページ・任意）'),create('p','通常の録音とは別の試験です。途中で止まっても端末に確定できた原PCMだけを保存。実iPhone未検証。','note'),panelButton('保全試験室を開く',()=>{window.open('./recovery-capture.html','_blank','noopener,noreferrer')},captureLive()||!!captureResult||captureAdding||busy||metaBusy));body.append(recoveryCard);
 captureDiagnosticsPanel?.destroy();captureDiagnosticsPanel=mountCaptureDiagnostics(body,{getContext:()=>({assets:[...assets.values()],meta:metaFor()}),blocked:()=>busy||metaBusy||captureLive()||storageMode==='checking'||storageMode==='blocked'||storageMode==='archive'});
 for(const child of [...body.children])if(!before.includes(child))legacy.append(child);
}
function captureLive(){return ['requesting','recording','stopping'].includes(captureState.status);}
function inlineCaptureActive(){return typeof inlineCapture!=='undefined'&&!!inlineCapture?.active;}
function inlineCaptureBlocked(){return typeof inlineCapture!=='undefined'&&!!(inlineCapture?.active||inlineCapture?.closePending);}
function captureOutputBlocked(){return typeof captureOutputFence!=='undefined'&&!!captureOutputFence;}
function captureAudioBlocked(){return captureLive()||inlineCaptureActive()||(typeof captureOutputBlocked==='function'&&captureOutputBlocked());}
function captureOutputOwned(owner){return typeof captureOutputFence!=='undefined'&&captureOutputFence?.owner===owner;}
function fenceMedia(media){
 const f=captureOutputFence;if(!f)return;
 if(!f.media.has(media))f.media.set(media,media.muted);
 media.muted=true;
}
function acquireCaptureOutput(owner){
 if(captureOutputFence||!['short','inline','m12'].includes(owner))return false;
 const f={owner,deadline:Infinity,started:false,media:new Map(),timer:null};captureOutputFence=f;
 try{
  if(typeof worldSynth.isolateOutput!=='function')throw Error('再生出力を停止できません。');
  const receipt=worldSynth.isolateOutput();
  if(!receipt||receipt.isolated!==true||!Number.isFinite(receipt.settleMs)||receipt.settleMs<0)throw Error('再生出力の停止を確認できません。');
  for(const media of document.querySelectorAll('audio,video'))fenceMedia(media);
  silenceCaptureAudio();
  const settleMs=Math.max(500,receipt.settleMs);f.deadline=performance.now()+settleMs;
  f.timer=setTimeout(()=>{if(captureOutputFence===f){if(owner==='short')updateCapturePanel();else if(owner==='inline')inlineCapture?.refreshGate();}},settleMs+5);
  updateProjectBadge();return {settleMs};
 }catch(e){releaseCaptureOutput(owner);toast(e.message||'再生出力を停止できません。');return false;}
}
function releaseCaptureOutput(owner){
 if(!captureOutputOwned(owner))return false;
 const f=captureOutputFence;captureOutputFence=null;clearTimeout(f.timer);
 // No automatic playback or synth re-enable. Restore mute preferences only
 // after stopping every element again; preserve any initially muted element.
 for(const [media,wasMuted] of f.media){try{media.pause();if(media.paused)media.muted=wasMuted;}catch{}}
 try{worldSynth.releaseOutput();}catch{}
 updateProjectBadge();return true;
}
function captureOutputReady(owner){return captureOutputOwned(owner)&&performance.now()>=captureOutputFence.deadline&&!document.hidden;}
function prepareShortCapture(){
 if(!captureAvailable()||captureLive()||captureOutputBlocked())return;
 acquireCaptureOutput('short');updateCapturePanel();
}
function cancelShortPreparation(){if(captureOutputOwned('short')&&!captureOutputFence.started){releaseCaptureOutput('short');updateCapturePanel();}}
function finishShortOutput(){if(captureOutputOwned('short')&&captureOutputFence.started&&!captureLive()&&localCapture.canStart)releaseCaptureOutput('short');}
function shortCaptureReady(){return captureOutputReady('short');}
function prepareInlineOutput(){if(!inlineCaptureCanStart())return false;return acquireCaptureOutput('inline');}
function releaseInlineOutput(){releaseCaptureOutput('inline');}
function inlineCaptureCanStart(){
 return !!inlineCapture&&!inlineCaptureBlocked()&&!captureLive()&&(!captureOutputBlocked()||captureOutputOwned('inline'))&&captureSupported()&&localCapture.canStart&&!busy&&!metaBusy&&!coreMutationPending()&&!pendingImport&&!pendingImportBusy&&!captureAdding&&!captureResult&&!quietView&&!['checking','blocked','archive'].includes(storageMode);
}
function silenceCaptureAudio(){
 // Stop pending starts as well as already-playing channels before requesting mic.
 worldSynth.setEnabled(false);worldSynth.quiet();stopM8Ear();stopWorldListening();stopWholeShort();stopScore();stopAudio();releaseClip();
 for(const media of document.querySelectorAll('audio,video'))media.pause();
}
function inlineActiveChanged(active){
 if(active){if(!busy){busy=true;inlineBusyOwned=true;}}
 else if(inlineBusyOwned){inlineBusyOwned=false;busy=false;}
 updateProjectBadge();syncQuietControls();frameGovernor.invalidate();
}
function beforeInlineStart(){
 if(!inlineBusyOwned||!busy||!inlineCaptureActive()||captureLive()||!localCapture.canStart||metaBusy||coreMutationPending()||pendingImport||captureAdding||captureResult||quietView)return false;
 if(typeof captureOutputReady==='function'&&!captureOutputReady('inline'))return false;
 if(typeof captureOutputFence!=='undefined'&&captureOutputFence)captureOutputFence.started=true;
 // Legacy standalone extractor lacks the output-preparation controller.
 if(typeof captureOutputReady!=='function')silenceCaptureAudio();return true;
}
function inlineCaptureStarted(){
 if(info.open&&panelKind==='live-inline')info.close();
 keys.clear();pressed.clear();canvas.focus({preventScroll:true});frameGovernor.invalidate();
}
function requestCloseInfo(){
 if(panelKind==='capture'&&captureLive()){const w=$('captureWarning');if(w){w.hidden=false;w.textContent='録音中です。音を残すなら「録音を終了」、取り消すなら「中断して破棄する」を選んでね。';}return;}
 info.close();
}
function requestDiscardLiveCapture(){
 if(!captureLive())return;
 if(!captureLiveDiscardArmed){captureLiveDiscardArmed=true;captureLiveDiscardAfter=holdCaptureChoice();updateCapturePanel();return;}
 if(performance.now()<captureLiveDiscardAfter)return;
 captureLiveDiscardArmed=false;localCapture.cancel();
}
function requestDiscardCapture(){
 if(!captureResult||captureAdding||pendingImport)return;
 if(!captureDiscardArmed){captureDiscardArmed=true;captureDiscardAfter=holdCaptureChoice();updateCapturePanel();return;}
 if(performance.now()<captureDiscardAfter)return;
 clearCaptureResult();
}
function captureBudget(){
 const seconds=Math.min(CAPTURE_MAX_SECONDS,MAX_PROJECT_FRAGMENTS-(demo?0:fragments.length)),bytes=Math.min(CAPTURE_MAX_BYTES,MAX_PROJECT_BYTES-[...assets.values()].reduce((n,a)=>n+(a.file?.size||0),0));
 return {maxSeconds:Math.max(0,seconds),maxBytes:Math.max(0,Math.floor(bytes))};
}
function captureSupported(){return !!(window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&(window.AudioContext||window.webkitAudioContext)&&window.AudioWorkletNode);}
function captureAvailable(){const b=captureBudget();return !inlineCaptureBlocked()&&(typeof captureOutputBlocked!=='function'||!captureOutputBlocked()||captureOutputOwned('short'))&&!pendingImport&&captureSupported()&&localCapture.canStart&&!coreMutationPending()&&!busy&&!metaBusy&&!captureAdding&&!captureResult&&!['checking','blocked','archive'].includes(storageMode)&&assets.size<360&&b.maxSeconds>0&&b.maxBytes>1024;}
function clearCaptureResult(){
 if(captureUrl){URL.revokeObjectURL(captureUrl);captureUrl=null;}captureResult=null;captureNotice='';captureImportOutcome=null;captureDiscardArmed=false;captureLiveDiscardArmed=false;captureAddAfter=captureDiscardAfter=captureLiveDiscardAfter=0;captureState={status:'idle'};liveGarden.finish(false);updateCapturePanel();
}
function updateCapturePanel(){
 if(typeof finishShortOutput==='function')finishShortOutput();
 if(typeof inlineCapture!=='undefined')inlineCapture?.refreshGate();
 $('pendingCaptureBtn').hidden=!captureResult;$('pendingCaptureBtn').disabled=busy||metaBusy||captureAdding;
 if(panelKind!=='capture'||!info.open&&!$('captureStatus'))return;const el=$('captureStatus');if(!el)return;
 const st=captureState,live=captureLive(),b=captureBudget(),now=performance.now();
 const reviewingResult=!!captureResult&&now<captureAddAfter,waitingLiveDiscard=captureLiveDiscardArmed&&now<captureLiveDiscardAfter,waitingReadyDiscard=captureDiscardArmed&&now<captureDiscardAfter;
 const msg=captureAdding?'録音を世界に追加しています…':captureResult?(captureNotice||'録音を保持しています。まだ世界には追加していません。'):st.status==='requesting'?'マイクの許可を待っています…':st.status==='recording'?'録音中 · '+(st.duration||0).toFixed(2)+'秒':st.status==='stopping'?'録音の終了を確認しています…':st.error||(!localCapture.canStart?(localCapture.closeIssue||'前の録音を終了処理しています…'):!captureSupported()?'このブラウザでは端末録音が利用できません。WAV追加をご利用ください。':'まだマイクは使っていません。');
 el.textContent=msg+(captureResult&&localCapture.closeIssue?' '+localCapture.closeIssue:'');el.dataset.captureState=st.status;
 $('captureMeter').value=captureResult?captureResult.metadata.duration:(st.duration||0);$('captureMeter').max= Math.max(1,b.maxSeconds);
 const prepared=typeof captureOutputOwned==='function'&&captureOutputOwned('short'),ready=typeof shortCaptureReady!=='function'||shortCaptureReady();
 const prepButton=$('capturePrepare'),releaseButton=$('capturePrepareCancel'),prepStatus=$('capturePrepareStatus');
 if(prepButton){prepButton.hidden=live||!!captureResult||prepared;prepButton.disabled=!captureAvailable();}
 if(releaseButton){releaseButton.hidden=live||!!captureResult||!prepared;releaseButton.disabled=live||!prepared;}
 if(prepStatus)prepStatus.textContent=prepared?(ready?'再生出力停止済み。開始を押すとマイクを使います。':'再生出力停止後の待機中…'):'準備で再生出力を止めます。外部・室内の音は録音されます。';
 $('captureStart').disabled=live||!captureAvailable()||!ready;$('captureStop').disabled=st.status!=='recording';
 $('captureCancel').disabled=!live||captureAdding||waitingLiveDiscard;$('captureCancel').textContent=waitingLiveDiscard?'中断・破棄の確認中…':captureLiveDiscardArmed?'本当に録音を中断して破棄する':'中断して破棄する';$('captureReady').hidden=!captureResult;
 $('captureAdd').disabled=reviewingResult||coreMutationPending()||!captureResult||!!pendingImport||!!captureImportOutcome&&captureImportOutcome!==IO.NOT_ADDED||busy||metaBusy||captureAdding||['checking','blocked','archive'].includes(storageMode);
 $('captureDiscard').disabled=!captureResult||captureAdding||!!pendingImport||waitingReadyDiscard;$('captureDiscard').textContent=waitingReadyDiscard?'破棄の確認中…':captureDiscardArmed?'本当に手元の録音を手放す':captureImportOutcome===IO.TEMPORARY?'この画面の元WAVの控えを閉じる':'この未追加録音を破棄';$('captureUndoDiscard').hidden=!captureDiscardArmed;$('captureSave').disabled=!captureResult||captureAdding;
 $('captureDetails').textContent=captureResult?captureResult.metadata.duration.toFixed(3)+'秒 · '+captureResult.metadata.sampleRate+' Hz / '+captureResult.metadata.channels+'ch · '+(captureResult.file.size/1048576).toFixed(2)+' MiB · 32-bit float WAV':'最大 '+b.maxSeconds+'秒 · 最大 '+(b.maxBytes/1048576).toFixed(1)+' MiB';
 $('captureBack').disabled=captureAdding||live;if(!live)$('captureWarning').hidden=true;
 const mappedOutcomes={[IO.NOT_ADDED]:'not-added',[IO.UNKNOWN]:'unknown',[IO.SAVED]:'durable-success',[IO.SAVED_VIEW_ERROR]:'durable-view-failure',[IO.TEMPORARY]:'ephemeral-success',[IO.TEMPORARY_VIEW_ERROR]:'ephemeral-view-failure'};
 updateCapturePrimary(capturePrimaryUI,{status:st.status,hasResult:!!captureResult,adding:captureAdding,reviewingResult,canStart:!$('captureStart').disabled,canAdd:!$('captureAdd').disabled,canReconcile:!!pendingImport&&!pendingImportBusy&&pendingImport.outcome!==IO.TEMPORARY_VIEW_ERROR,canWorld:true,outcome:mappedOutcomes[captureImportOutcome]??null,storageMode,blockedReason:!captureSupported()&&!captureResult?'このブラウザでは端末録音が利用できません。手元のWAVを追加してね。':storageMode==='blocked'?'保存状態を確認してから進めてね。':busy||metaBusy||coreMutationPending()?'現在の観測・保存の終了を待ってね。':null});
 syncFlowerActions();updateViewHistoryUI();
}
function startLocalRecording(){
 if(!captureAvailable()||(typeof shortCaptureReady==='function'&&!shortCaptureReady()))return;
 if(typeof captureOutputFence!=='undefined'&&captureOutputFence)captureOutputFence.started=true;
 captureLiveDiscardArmed=false;captureLiveDiscardAfter=0;stopM8Ear();stopWorldListening();stopScore();stopAudio();releaseClip();captureState={status:'requesting'};updateCapturePanel();liveGarden.start();void localCapture.start(captureBudget());
}
function downloadCapture(){
 if(!captureResult)return;if(captureUrl)URL.revokeObjectURL(captureUrl);
 captureUrl=URL.createObjectURL(captureResult.file);const a=document.createElement('a');a.href=captureUrl;a.download=captureResult.file.name||captureResult.metadata.filename||'Soundrium-recording.wav';document.body.append(a);a.click();a.remove();
 toast('取得したWAVを保存する操作を開始しました。');
}
async function addCapture(){
 if(!captureResult||performance.now()<captureAddAfter||pendingImport||captureImportOutcome&&captureImportOutcome!==IO.NOT_ADDED||busy||metaBusy||captureAdding||['checking','blocked','archive'].includes(storageMode))return;
 const r=captureResult;captureDiscardArmed=false;captureDiscardAfter=0;captureAdding=true;updateCapturePanel();info.close();
 try{const outcome=await importFile(r.file,null,r.metadata.filename,r.metadata);captureImportOutcome=outcome;if(outcome===IO.SAVED){clearCaptureResult();}else{captureState={status:'ready',metadata:r.metadata};captureNotice=importOutcomeNotice(outcome,{held:true});toast(captureNotice);}}
 finally{captureAdding=false;updateCapturePanel();updateProjectBadge();if(captureResult&&!info.open&&panelKind==='capture')openInfo('capture');}
}
function renderCapture(){
 body.append(create('p','いまいる場所の音を、あなたが開始ボタンを押したときだけ録ります。試験版・最大'+CAPTURE_MAX_SECONDS+'秒（残り容量に応じて短縮）。マイクの許可は端末が確認します。音はこの端末の中だけで扱います。'));
 body.append(create('p','録音中の試聴・音の合成なし。ブラウザが取得したPCMをそのままWAVに格納します。端末によるマイク処理・サンプルレートなどは機材依存で、校正済みの生マイクとは限りません。','note'));
 if(storageMode==='ephemeral')body.append(create('p','この端末では永続保存できません。録音を手元に残すため、世界へ追加する前に元WAVを保存してね。','note'));
 const card=create('div',null,'info-card capture-panel'),st=create('p');st.id='captureStatus';st.setAttribute('role','status');const meter=create('progress');meter.id='captureMeter';meter.max=CAPTURE_MAX_SECONDS;meter.value=0;meter.setAttribute('aria-label','録音済みの秒数');
 const d=create('p',null,'note');d.id='captureDetails';const warning=create('p',null,'note');warning.id='captureWarning';warning.hidden=true;warning.setAttribute('role','alert');card.append(st,meter,d,warning);const garden=create('div',null,'info-card capture-garden');garden.id='captureGarden';card.append(garden);drawLiveGarden(garden,liveGarden.getState());
 const prepStatus=create('p','準備で再生出力を止めます。外部・室内の音は録音されます。','note');prepStatus.id='capturePrepareStatus';prepStatus.setAttribute('role','status');card.append(prepStatus);
 const prepButtons=create('div',null,'score-controls');prepButtons.append(panelButton('録音の準備',prepareShortCapture,!captureAvailable(),'capturePrepare'),panelButton('準備解除',cancelShortPreparation,true,'capturePrepareCancel'));card.append(prepButtons);
 const buttons=create('div',null,'score-controls');buttons.append(panelButton('● 録音を開始',startLocalRecording,!captureAvailable()||!shortCaptureReady(),'captureStart'),panelButton('■ 録音を終了',()=>localCapture.stop(),true,'captureStop'),panelButton('中断して破棄する',requestDiscardLiveCapture,true,'captureCancel'));card.append(buttons);
 const ready=create('div',null,'capture-ready');ready.id='captureReady';ready.append(create('b','録れた音をどうする？'),create('p','「世界へ追加」を押すまで観測台帳に保存しません。ページを再読込・終了すると、この未追加の録音は失われます。先に元WAVを保存できます。','note'),panelButton('世界へ追加',()=>void addCapture(),true,'captureAdd'),panelButton('元WAVを端末へ保存',downloadCapture,true,'captureSave'),panelButton('この未追加録音を破棄',requestDiscardCapture,true,'captureDiscard'),panelButton('破棄しない',()=>{captureDiscardArmed=false;updateCapturePanel()},false,'captureUndoDiscard'));card.append(ready);
 if(pendingImport)card.append(panelButton('この画面で保存を確かめる',()=>openInfo('import-recovery'),pendingImportBusy));
 body.append(card,create('p','入力の時刻・チャンネルが変化した場合は、途切れる前までの連続区間だけを保持し、欠けた部分は補いません。画面を離れたりマイクが切断された場合は、安全のため中断することがあります。録音できない場合は今まで通りWAV追加を使えます。周囲の人のプライバシーにも配慮してね。','note'),panelButton('録音の層へ戻る',()=>openInfo('layers'),false,'captureBack'));
 // Keep the original Stop/Start and recovery card in its former position.
 if(typeof renderDWorldCapacity==='function')renderDWorldCapacity();
 capturePrimaryUI=mountCapturePrimary(card,{onReconcile:()=>openInfo('import-recovery'),onWorld:()=>info.close()});updateCapturePanel();
}
// Separate, read-only observer probe. Not part of the persistent world.
let commonObserverPanel=null,commonObserverHash=null;
function openCommonObserver(hash){
 commonObserverHash=hash;openInfo('common-observer');
}
function renderCommonObserver(){
 const a=assets.get(commonObserverHash);
 if(!a){body.append(create('p','元録音がありません。'));return;}
 body.append(create('b',notesReady?titleFor(notesState,a):a.name));
 commonObserverPanel=mountCommonObserver(body,{asset:a,currentAsset:()=>assets.get(commonObserverHash),getAssets:()=>assets,readCore:readProjectRevision,
 allow:()=>!locked()&&!captureLive(),onBack:()=>openInfo('layers')});
}
let observerProbePanel=null,observerProbeHash=null,observerProbeSelectedId=null,observerProbeShortContext=null,observerProbeBackKind='layers';
function openObserverProbe(hash,id=null,shortContext=null,backKind='layers'){
 observerProbeHash=hash;observerProbeSelectedId=id;observerProbeShortContext=shortContext;observerProbeBackKind=backKind;openInfo('observer-probe');
}
function openStoredShortProbe(a,id){
 const rows=shortRows(a.analysis,{includeResidual:false}),target=rows.find(r=>r.id===id);
 if(!target){toast('確定した短窓がありません。');return;}
 openObserverProbe(a.hash,id,makeShortProbeContext(target,rows,'stored-tail'),'grain');
}
let directBloomState=null;
function canDirectBloom(p,a){
 return !!$('directBloomCanvas')&&!!$('directBloomOff')&&!locked()&&!captureLive()&&!demo&&!quietView&&assets.get(a.hash)===a&&canAnchorBloom(p,{node:worldById.get(p.id),asset:a,scaleMs:worldScale,alternate:!!placementLens});
}
function placeDirectBloom(p,a){
 if(!canDirectBloom(p,a))return;
 selectNode(p.id,true);directBloomState={plan:p,asset:a,world};
 $('directBloomCanvas').hidden=false;$('directBloomOff').hidden=false;
 if(info.open)info.close();frameGovernor.invalidate();toast('同じ音の位置に、追加観測の仮の花を飾りました。');
}
function closeDirectBloom(){
 if(!directBloomState)return;
 directBloomState=null;const cv=$('directBloomCanvas'),off=$('directBloomOff');if(cv)cv.hidden=true;if(off)off.hidden=true;frameGovernor.invalidate();
}
function drawDirectBloom(){
 const s=directBloomState;if(!s)return;
 if(s.world!==world||selected?.id!==s.plan.id||!canDirectBloom(s.plan,s.asset)){closeDirectBloom();return;}
 try{
  const n=worldById.get(s.plan.id),p=renderer?getPos(n):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(n.id);
  const visible=p&&growthFrontVisible(p,camera,sphereMode,34)&&(sphereMode!=='off'||view==='map'||growthTerrainVisible(p,camera,terrain));
  if(!drawDirectBloomOverlay($('directBloomCanvas'),s.plan,visible?selectedScreenAnchor(s.plan.id):null,canvas.clientWidth,canvas.clientHeight,devicePixelRatio))closeDirectBloom();
 }catch{closeDirectBloom();}
}
function renderObserverProbe(){
 const a=assets.get(observerProbeHash);
 if(!a){body.append(create('p','元録音がありません。'));return;}
 body.append(create('b',notesReady?titleFor(notesState,a):a.name));
 observerProbePanel=mountObserverProbe(body,{asset:a,selectedId:observerProbeSelectedId,shortContext:observerProbeShortContext,
  currentAsset:()=>assets.get(observerProbeHash),canBloom:p=>canDirectBloom(p,a),onBloom:p=>placeDirectBloom(p,a),
  allow:()=>!locked()&&!captureLive(),
  onBack:()=>openInfo(observerProbeBackKind)});
}
// Explicit one-recording, read-only audit. Do not run on import or play media.
let reobserveHash=null,reobserveJob=null,reobserveSerial=0,reobserveReport=null,reobserveIssue='',reobserveProgress=0;
function cancelReobserve(message='照合を中断しました。元録音・保存値は変更していません。'){
 if(!reobserveJob)return;const job=reobserveJob;reobserveJob=null;job.worker.terminate();reobserveIssue=message;reobserveProgress=0;
}
function openReobserve(hash){
 cancelReobserve();reobserveHash=hash;reobserveReport=null;reobserveIssue='';reobserveProgress=0;openInfo('reobserve');
}
function updateReobserveProgress(){
 const meter=$('reobserveMeter'),label=$('reobserveStatus');if(meter)meter.value=reobserveProgress;
 if(label)label.textContent=reobserveJob?'元録音を再観測中… '+Math.floor(reobserveProgress*100)+'％':reobserveIssue||(reobserveReport?'照合完了。':'まだ照合していません。');
}
function startReobserve(){
 const asset=assets.get(reobserveHash);if(!asset||busy||metaBusy||reobserveJob||storageMode==='archive'||storageMode==='blocked'||captureLive())return;
 stopScore();stopAudio();releaseClip();reobserveReport=null;reobserveIssue='';reobserveProgress=0;
 let worker;try{worker=new Worker('./reobserve-worker.mjs',{type:'module'});}catch(e){reobserveIssue='この端末ではバックグラウンド照合を開始できません。';refreshPanel('reobserve');return;}
 const job={worker,id:++reobserveSerial,hash:asset.hash};reobserveJob=job;
 const finish=(error,result)=>{if(reobserveJob!==job)return;reobserveJob=null;worker.terminate();reobserveReport=result??null;reobserveIssue=error||'';reobserveProgress=result?1:0;refreshPanel('reobserve');};
 worker.onmessage=({data:d})=>{if(reobserveJob!==job||d.id!==job.id)return;if(Number.isFinite(d.progress)){reobserveProgress=Math.max(reobserveProgress,Math.min(1,d.progress));updateReobserveProgress();}
  else if(d.result){if(d.result.sourceHash!==job.hash||d.result.readOnly!==true)finish('照合結果の識別子が不正です。');else finish('',d.result);}
  else if(d.cancelled)finish('照合を中断しました。');else if(d.error)finish(d.error);};
 worker.onerror=()=>finish('照合用の処理を完了できませんでした。原音・保存値は変更していません。');
 try{worker.postMessage({id:job.id,asset:{hash:asset.hash,file:asset.file,analysis:asset.analysis}})}catch(e){finish('録音を照合処理へ渡せませんでした。');}
 refreshPanel('reobserve');
}
function renderReobserve(){
 const a=assets.get(reobserveHash);
 body.append(create('p','保存済みの元WAVから、同じ版・同じ支持範囲の観測を独立に計算し、記録と比べます。元録音・地図・譜面・保存観測を変更しません。録音や再生は行いません。'));
 if(!a){body.append(create('p','この録音を確認できません。'));return;}
 body.append(create('b',notesReady?titleFor(notesState,a):a.name),create('p','長い録音は時間がかかります。画面を閉じる、離れる、または中断ボタンを押すと処理を停止します。','note'));
 const st=create('p');st.id='reobserveStatus';st.setAttribute('role','status');
 const meter=create('progress');meter.id='reobserveMeter';meter.max=1;meter.value=reobserveProgress;meter.setAttribute('aria-label','再観測の進捗');
 body.append(st,meter,panelButton('元音を再観測して照合',startReobserve,!!reobserveJob||busy||metaBusy||storageMode==='archive'||storageMode==='blocked'),
 panelButton('照合を中断',()=>{cancelReobserve();refreshPanel('reobserve')},!reobserveJob));
 updateReobserveProgress();
 const r=reobserveReport;if(r){const card=create('div',null,'info-card'),c=r.counts,sc=r.scope;
  card.append(create('b',r.status==='exact'?'照合：一致':r.status==='within-tolerance'?'照合：許容丸め差内':'照合：不一致あり'),
   create('div','一致 '+c.exact+' / 丸め差 '+c.withinTolerance+' / 不一致 '+c.different),
   create('div','対象：'+sc.parentCount+'個の1秒区間・'+sc.shortCount+'個の保存済み短区間 / '+sc.sampleRate+' Hz'),
   create('div','未観測末尾 '+sc.unobservedTailFrames+' frames（保存されていない観測は照合対象外）'),
   create('p','元PCMハッシュ確認済み。同じ実装での再現性の結果で、測定の知覚的妥当性・世界の校正の正しさを証明するものではありません。','note'));
  if(r.policyDifferences.length)card.append(create('p','保存時の120秒上限と現在の360秒上限は資源方針の差であり、観測値の不一致には含めません。','note'));
  if(r.firstDifferences.length){const detail=create('details');detail.append(create('summary','差の例（最大24件）'));for(const d of r.firstDifferences.slice(0,24))detail.append(create('p',d.path+'：保存 '+String(d.saved)+' → 再計算 '+String(d.current)));card.append(detail);}
  if(r.status==='mismatch')card.append(create('p','自動的な書き換えはしません。元WAVとしおりを保管して確認してください。','note'));body.append(card);
 }
 body.append(panelButton('録音の層へ戻る',()=>openInfo('layers')));
}
const listPageState=new Map();
function listWindow(key,rows,size=20){
 const r=pageSlice(rows,listPageState.get(key),size);listPageState.set(key,r.page);return r;
}
function pageNav(key,r,rerender){
 const d=create('div',null,'list-page-nav');if(r.pages===1)return d;
 const label=create('span',(r.start+1)+'–'+r.end+' / '+r.total+'件');label.setAttribute('role','status');
 const nav=delta=>{listPageState.set(key,r.page+delta);rerender();};
 d.append(panelButton('前へ',()=>nav(-1),r.page===0),label,panelButton('次へ',()=>nav(1),r.page===r.pages-1));return d;
}
function renderProvenance(a){
 const box=create('details',null,'source-provenance'),summary=create('summary','録音の由来と端末取得条件');box.append(summary);
 const p=a.provenance;
 if(!p){box.append(create('p','以前の録音：取得条件・追加時刻の由来情報は保存されていません。後から推測して補いません。','note'));return box;}
 const fmt=t=>Number.isFinite(t)?new Date(t).toLocaleString('ja-JP'):'不明';
 box.append(create('div','端末に取り込んだ時刻：'+fmt(p.ingestedAt)),create('div','実データ '+p.sampleRate+' Hz / '+p.channels+'ch / '+p.frames+' frames'),create('div','元WAVハッシュ：'+p.sourceHash.slice(0,12)+'…（由来情報の暗号署名ではありません）'));
 if(p.kind==='wav-import'){box.append(create('p','手元のWAV。録音した日時・機器・場所は不明。端末への取り込み時刻とは別です。','note'));return box;}
 const q=p.acquisition;if(q){box.append(create('div','アプリ内録音（Web Audio PCM）'),create('div','コンテキスト区間 ['+q.firstContextFrame+', '+q.endContextFrame+')'),create('div','最初のデータ受取：'+fmt(q.firstChunkReceivedAt)),create('div','終了通知受取：'+fmt(q.doneReceivedAt)),create('div','終了理由：'+(q.endReason==='limit'?'設定上限':q.endReason==='interrupted'?'入力中断前の連続区間':'明示停止')));
 const names={sampleRate:'サンプルレート',channelCount:'チャンネル',echoCancellation:'エコー抑制',noiseSuppression:'ノイズ抑制',autoGainControl:'自動ゲイン'};
 for(const [k,name] of Object.entries(names)){const req=q.requestedConstraints[k],actual=q.actualTrackSettings[k],label=v=>v===undefined?'不明':v===true?'有効':v===false?'無効':typeof v==='object'?'希望 '+v.ideal+' / 上限 '+v.max:String(v);
  box.append(create('div',name+'：要求 '+label(req)+' / 取得設定 '+label(actual)));}
 box.append(create('p','受取時刻は機器の実録音時刻ではありません。端末側の音声処理や時計の違いを測定上の同条件とみなしません。GPS・機器識別子は取得しません。','note'));}
 return box;
}
function toggleNumericExample(kind='legacy'){
 if(!demo||assets.size||busy||metaBusy||captureLive()||!['ready','ephemeral'].includes(storageMode))return;
 const next=kind==='m8'?makeM8NumericDemo():fragments.length?[]:makeDemo();
 try{
  const prepared=prepareWorld(next,{},lens,style,new Set(),appearanceVersion,{scale:1000,rows:[],shortCals:{50:{},250:{}},placement:null});
  resetViewHistory();fragments=next;selected=null;placementBeforeView=null;placementCals.clear();placementPriorCals.clear();resetComposite();commitWorld(prepared,true);renderSelected();refreshSelectionMarkers();
  $('sourceTag').textContent=kind==='m8'?M8_NUMERIC_DEMO_LABEL:next.length?'数値の見本・音声なし':'まだ音のない世界';
  setStatus(next.length?'仮想数値だけの見本。最初の録音を追加すると入れ替わります。':'まだ音のない世界。最初のWAVや録音で育ててみよう。');
  if(kind==='m8'&&worldById.has(M8_NUMERIC_DEMO_ANCHOR)){info.close();selectNode(M8_NUMERIC_DEMO_ANCHOR,true);m8Choose('texture-detail');}else openInfo('layers');
 }catch(e){toast('見本の表示を変更できませんでした。');}
}
function renderLayers(){
 if(storageMode==='blocked'&&committedCoreSnapshot){body.append(create('p','元録音 '+committedCoreSnapshot.assets.length+'件を照合済みですが、現在の表示または最新版は未確認です。空の世界として扱いません。'),panelButton('元録音をしおりで保全',()=>openInfo('backup')));return;}
 body.append(create('p','追加した録音を一層ずつ残します。同じ定規の録音は既存の地図に追加。異なるサンプルレートの録音は独立した地図を重ね、相互の距離は計算しません。'));
 body.append(create('p',storageMode==='ready'?'録音・観測・表示する層・譜面は、このブラウザの保存領域に保存されます。別端末との同期や永久保証はありません。元のWAVは別途保管してね。':$('saveState').textContent,'note'));
 body.append(panelButton(captureResult?'未追加の録音を確認':'その場で音を録る（試験版）',()=>openInfo('capture'),storageMode==='checking'||storageMode==='archive'||busy||metaBusy),panelButton('WAVを追加する',()=>{info.close();$('file').click()},busy||metaBusy||storageMode==='checking'||storageMode==='blocked'||storageMode==='archive'),panelButton('録音のメモ帳',()=>{noteAssetHash=null;openInfo('notes')}),panelButton('成長の年輪',()=>{historyPage=0;openInfo('history');void loadGrowthHistory()}),panelButton('世界のしおり（保存・復元）',()=>openInfo('backup'),busy||metaBusy||backupBusy||storageMode==='checking'));
 if(demo){body.append(create('p',fragments.length?'仮想数値の見本です。最初の録音で入れ替わり、観測台帳には残りません。':'ここにはまだ観測された音がありません。最初の録音で世界が育ちます。'),panelButton(fragments.length?'音のない世界へ戻る':'音声なしの数値見本を見る',()=>toggleNumericExample(),busy||metaBusy||captureLive()||!['ready','ephemeral'].includes(storageMode)),panelButton(M8_NUMERIC_DEMO_LABEL,()=>toggleNumericExample('m8'),busy||metaBusy||captureLive()||!['ready','ephemeral'].includes(storageMode)));return}
 body.append(panelButton('すべての録音層を表示',()=>setHidden(new Set()),locked()||hiddenSourceHashes.size===0));
 const layerPage=listWindow('layers',[...assets],10);body.append(pageNav('layers',layerPage,()=>openInfo('layers')));
 for(const [hash,a] of layerPage.items){
  const card=create('div',null,'info-card layer-row'),label=create('label',null,'layer-toggle'),chk=document.createElement('input');chk.type='checkbox';chk.checked=!hiddenSourceHashes.has(hash);chk.disabled=locked();chk.setAttribute('aria-label',a.name+' の層を表示');
  chk.onchange=()=>{const n=new Set(hiddenSourceHashes);if(chk.checked)n.delete(hash);else n.add(hash);chk.disabled=true;void setHidden(n)};
  label.append(chk,create('b',notesReady?titleFor(notesState,a):a.name));card.append(label,create('div',a.analysis.fragments.length+'個の1秒断片 · '+a.analysis.sampleRate+' Hz / '+a.analysis.channels+'ch'),create('div',(a.file.size/(1024*1024)).toFixed(2)+' MiB · '+(chk.checked?'表示中':'非表示')));
  const p=panelButton('この録音の1秒区間を順に追加',()=>editScore([...score,...a.analysis.fragments.map(f=>f.id)]),locked()||!a.analysis.fragments.length||score.length+a.analysis.fragments.length>MAX_SCORE);
  card.append(renderProvenance(a),p,panelButton('元音と観測を照合',()=>openReobserve(hash),locked()),panelButton('元音の追加観測',()=>openObserverProbe(hash),locked()||!a.analysis.fragments.length),panelButton('共通帯域・直接観測',()=>openCommonObserver(hash),locked()));if(notesReady){const note=noteFor(notesState,a.hash);if(note.title.trim())card.append(create('div','元ファイル名：'+a.name));card.append(panelButton('録音の名前・メモを編集',()=>openRecordingNote(a.hash)));}
  const rows=grainsFor(a);if(rows.length){card.append(create('div','短尺度：'+[50,250].map(ms=>ms+'ms '+rows.filter(r=>r.scaleMs===ms).length).join(' / ')+' / 残余 '+rows.filter(r=>r.scaleMs===null).length));
   for(const ms of [50,250]){const ids=rows.filter(r=>r.scaleMs===ms).map(r=>r.id);if(ids.length)card.append(panelButton(ms+'msの記録順を譜面に追加',()=>editScore([...score,...ids]),locked()||score.length+ids.length>MAX_SCORE))}
   card.append(panelButton('粒と残余を見る',()=>openInfo('grain')));
  }else if(a.analysis.unobservedTailFrames>0)card.append(panelButton('旧録音の末尾を観測する',()=>attachOldTail(a),locked()||storageMode!=='ready'));
  body.append(card);
 }
}
async function editScore(next){
 if(locked()||next.length>MAX_SCORE)return false;stopScore();metaBusy=true;updateProjectBadge();
 try{await persistMeta(metaFor({entries:next}));score=next.slice();if(!score.length)toggleRoute(false);toast('世界の譜面を更新したよ。');return true;}
 catch(e){blockStorageFailure(e);toast(e.message||'譜面を保存できませんでした。');return false;}
 finally{metaBusy=false;updateProjectBadge();refreshPanel('score');}
}
function addSelected(){if(selected&&srcOf(selected)){void editScore([...score,selected.id]);}}
function startScore(index=0){
 if(typeof worldSynth!=='undefined')worldSynth.quiet();
 if((typeof captureAudioBlocked==='function'&&captureAudioBlocked())||!score.length||busy||metaBusy||storageMode==='archive')return;stopAudio();releaseClip();stopScore();
 preScoreMotion={animate:animateWorld,m7:m7Active(),phase,hold:m7HoldElapsed,appearance:appearanceVersion,scale:worldScale};
 animateWorld=false;if(m7Active())completeM7ScoreView();
 scoreAudio.muted=scoreMuted;if(info.open)info.close();void scorePlayer.play(score.slice(),index);
}
// World listening is a separate nonpersistent, user-initiated editing preview.
// It never mutates the original score, observations, project, or source WAV.
let worldListenPlayer=null,worldListenEntries=[],worldListenMode='world',worldListenIntensity=1,worldListenMuted=false;
let worldListenExportPanel=null;
function closeListeningExport(){if(worldListenExportPanel){worldListenExportPanel.destroy();worldListenExportPanel=null;}}
function stopWorldListening(){
 if(typeof worldSynth!=='undefined')worldSynth.quiet();
 if(!worldListenPlayer)return;
 const p=worldListenPlayer;worldListenPlayer=null;p.dispose();
}
function refreshWorldListening(st){
 const status=$('worldListenStatus'),a=$('worldListenOriginal'),b=$('worldListenEdited'),z=$('worldListenStop');
 const running=!!(st.playing||st.pending);
 if(a)a.disabled=running||!worldListenEntries.length;
 if(b)b.disabled=running||!worldListenEntries.length;
 if(z)z.disabled=!running;
 if(!status)return;
 if(st.error){status.textContent=st.error;return;}
 if(!running){status.textContent='待機中 · 比較する区間 '+worldListenEntries.length;return;}
 const e=worldListenEntries[st.index];if(!e){status.textContent='再生区間を確認中…';return}
 const source=assets.get(e.sourceHash);
 status.textContent=(worldListenMode==='world'?'世界の変換':'原音')+' '+(st.index+1)+' / '+worldListenEntries.length+
  ' · '+(source?.name||'元録音')+' · '+st.elapsed.toFixed(2)+'秒'+
  (worldListenMode==='world'?' · 速度×'+e.rate.toFixed(2)+' / 音量 '+Math.round(e.volume*100)+'%':'');
}
function renderWorldListening(){
 closeListeningExport();stopWorldListening();worldListenEntries=[];
 const synthesis=soundmapPlan();
 const synthCard=create('div',null,'info-card');synthCard.append(create('b','地形の音（合成）'),create('p','育った空・大地と、表示中の録音の観測値を重ねて新しい響きにします。散歩する場所によって響きも変わります。元録音ではなく、地図の造形を聴くための合成音です。'));
 const gainLabel=create('label',null,'world-listen-strength'),gainSl=create('input');gainSl.type='range';gainSl.min='0';gainSl.max='1';gainSl.step='.05';gainSl.value=String(worldSynth.volume);gainSl.setAttribute('aria-label','地形の音の音量');gainSl.oninput=()=>worldSynth.setVolume(Number(gainSl.value));gainLabel.append(create('b','合成音の音量'),gainSl);synthCard.append(gainLabel);
 synthCard.append(panelButton('♫ 地形の音で散歩する',()=>{if(captureAudioBlocked())return;worldSynth.setEnabled(true);void worldSynth.unlock();info.close();},!synthesis.measured),panelButton('合成音をWAVで保存（12秒）',async()=>{if(!synthesis.measured)return;try{const wav=await renderWorldSynthesisWav(synthesis,{volume:worldSynth.volume});const u=URL.createObjectURL(wav),a=document.createElement('a');a.href=u;a.download='Soundrium-terrain-synthesis.wav';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);toast('地形の合成音を保存しました。元録音はそのままです。');}catch(e){toast(e.message||'合成音の保存に失敗しました。');}},!synthesis.measured));
 synthCard.append(create('p',synthesis.measured?synthesis.sourceCount+'層・'+synthesis.measured+'観測地点の響きを合成。':'実録音を加えると地形の音が育ちます。','note'));body.append(synthCard);
 body.append(create('p','世界の音色の地図を、耳でも辿る実験です。元音は保持したまま、今の景色に対応した編集を試聴できます。'));
 if(demo||worldScale!==1000||placementLens||!world||!mixedAppearance(appearanceVersion)||['checking','archive','blocked'].includes(storageMode)){
  body.append(create('p','実録音を追加し、1秒の混ざり合う世界（空と大地の織り目・花冠の庭など）から開いてね。','note'));
  body.append(panelButton('世界の造形へ',()=>openInfo('appearance')),panelButton('録音の層へ',()=>openInfo('layers')));
  return;
 }
 const plan=buildWorldListeningPlan(fragments,world,{resolve:scoreTarget,intensity:worldListenIntensity});
 worldListenEntries=plan.entries;
 const card=create('div',null,'info-card');
 card.append(create('b','同じ録音を、二つの聴き方で'),create('p',
  '現在の可視録音層 · 比較できる'+plan.entries.length+'区間 · 元の長さ '+plan.duration.toFixed(1)+'秒 / 変換後 約'+plan.editedDuration.toFixed(1)+'秒。'));
 const count=plan.entries.filter(e=>e.contextual).length;
 body.append(card);
 const label=create('label',null,'world-listen-strength'),slider=create('input'),val=create('span',Math.round(worldListenIntensity*100)+'%');
 slider.type='range';slider.min='0';slider.max='1';slider.step='.1';slider.value=String(worldListenIntensity);slider.setAttribute('aria-label','世界の変換の強さ');
 slider.oninput=()=>{val.textContent=Math.round(Number(slider.value)*100)+'%'};
 slider.onchange=()=>{worldListenIntensity=Number(slider.value);openInfo('world-listening')};
 label.append(create('b','変換の強さ'),slider,val);body.append(label);
 const status=create('div','待機中 · 比較する区間 '+worldListenEntries.length,'score-status');status.id='worldListenStatus';body.append(status);
 const controls=create('div',null,'score-controls');
 const btnA=panelButton('▷ 原音を聴く',()=>startWorldListening('original'),!plan.entries.length,'worldListenOriginal');
 const btnB=panelButton('◉ 録音を世界に沿って変換',()=>startWorldListening('world'),!plan.entries.length,'worldListenEdited');
 const btnS=panelButton('■ 停止',()=>stopWorldListening(),true,'worldListenStop');
 controls.append(btnA,btnB,btnS);body.append(controls);
 const muteLabel=create('label',null,'layer-toggle'),mute=create('input');mute.type='checkbox';mute.checked=worldListenMuted;mute.onchange=()=>{worldListenMuted=mute.checked;$('worldListeningAudio').muted=worldListenMuted;};muteLabel.append(mute,create('span','無音で動作を確認'));body.append(muteLabel);
 body.append(create('p','上の地形の合成とは別の、元の録音順の区間再生・書き出しです。元音を変更せず、試聴を閉じると停止します。','note'));
 worldListenExportPanel=mountListeningExport(body,{plan,getContext:()=>({
 enabled:panelKind==='world-listening'&&!demo&&worldScale===1000&&!placementLens&&!busy&&!metaBusy&&!(worldListenPlayer?.getState?.().playing||worldListenPlayer?.getState?.().pending)&&['ready','ephemeral'].includes(storageMode),
 projectRevision,worldToken:world,intensity:worldListenIntensity,storageMode,assetOrder:[...assets.keys()],assets:new Map(assets)
 }),readCoreSnapshot:readProjectRevision});
 {
  const detail=create('details');detail.append(create('summary','観測と変換の内訳'));
  detail.append(create('p','葉・雪・光鉱・岸辺の混成比率を速度と音量に写します。帯域の変化は速度に弱く反映します。近い音が加わると、以前の音の変換も変わり得ます。これは測定値ではなく造形を聴くためのルールです。','note'),create('p','近傍混成を持つ区間 '+count+' · 非表示/位置なし '+plan.hiddenOrMissing+' · 未定義 '+plan.undefinedCount+' · 元音照合不可 '+plan.unavailable+'。','note'),create('p','先頭12区間の変換値'));
  for(const e of plan.entries.slice(0,12)){
   const x=create('div',null,'score-row');
   x.append(create('div',(assets.get(e.sourceHash)?.name||'元録音')+' · '+(e.startFrame/assets.get(e.sourceHash).analysis.sampleRate).toFixed(2)+'秒 · ×'+e.rate.toFixed(2)+' / '+Math.round(e.volume*100)+'%','score-row-label'));
   detail.append(x);
  }body.append(detail);
 }
 body.append(panelButton('自分で並べる原音の譜面へ',()=>openInfo('score')));
}
function startWorldListening(mode,fromQuiet=false){
 if(captureAudioBlocked()||(fromQuiet?!quietView:!info.open||panelKind!=='world-listening')||!worldListenEntries.length||busy||metaBusy||['checking','archive','blocked'].includes(storageMode))return;
 const entries=worldListenEntries.slice();
 stopScore();stopAudio();releaseClip();stopWorldListening();worldListenEntries=entries;
 const edits=new Map(entries.map(e=>[e.id,e]));
 worldListenMode=mode;const element=$('worldListeningAudio');
 element.muted=worldListenMuted;element.volume=1;element.playbackRate=1;element.preservesPitch=true;
 worldListenPlayer=createScorePlayer({audio:element,resolve:scoreTarget,
  editCue:mode==='world'?(id=>edits.get(id)):null,onState:st=>{refreshWorldListening(st);if(fromQuiet&&st.error){toast(st.error);stopWorldListening();syncQuietControls();}},
  onEnd:()=>{if($('worldListenStatus'))$('worldListenStatus').textContent='最後まで再生しました。もう一方と聴き比べてね。';if(fromQuiet){stopWorldListening();syncQuietControls();}}});
 void worldListenPlayer.play(entries.map(e=>e.id));
}
function renderScore(){
 body.append(create('p','世界から拾った元録音の断片を、あなたが選んだ順番で聴く譜面です。録音そのものを差し替えたり、音を新しく作ったりしません。'),panelButton('世界の観測に沿って音を変換',()=>openInfo('world-listening')));
 const status=create('div',scoreState.error||(scoreState.playing||scoreState.pending?'再生中 '+(scoreState.index+1)+' / '+score.length:'待機中 · '+score.length+'区間'),'score-status');status.id='scoreStatus';body.append(status);
 const controls=create('div',null,'score-controls');
 controls.append(panelButton('▶ 譜面を再生',()=>startScore(0),!score.length||scoreState.playing||scoreState.pending||busy||metaBusy||storageMode==='archive','scoreStart'),panelButton('■ 停止',()=>scorePlayer.stop(),!(scoreState.playing||scoreState.pending),'scoreStop'));
 body.append(controls);
 if(score.length){const p=routePlan();body.append(create('p','紫の点線：自分で並べた譜面の順番。音響距離・地理的な道ではなく、表示できない区間は線を切ります。番号は譜面の一覧で選べます。','score-route-key'));body.append(panelButton(routeShown?'● 譜面の道を閉じる':'譜面の道を世界に描く',()=>{toggleRoute(!routeShown);if(routeShown)info.close();else openInfo('score')}));body.append(create('p','今の地図にある区間 '+p.stats.locatedCues+' / '+p.stats.scoreLength+'。位置なし・別尺度・非表示 '+(p.stats.scoreLength-p.stats.locatedCues)+'。','note'));}
 const follow=create('label',null,'layer-toggle'),ch=document.createElement('input');ch.type='checkbox';ch.checked=scoreFollow;ch.onchange=()=>{scoreFollow=ch.checked};follow.append(ch,create('span','音の位置へ視点を追従'));body.append(follow);const ml=create('label',null,'layer-toggle'),mc=document.createElement('input');mc.type='checkbox';mc.checked=scoreMuted;mc.onchange=()=>{scoreMuted=mc.checked;scoreAudio.muted=scoreMuted;};ml.append(mc,create('span','無音で譜面の視点変化を確認'));body.append(ml);
 const actions=create('div',null,'score-controls');actions.append(panelButton('選択した音を＋',addSelected,locked()||!srcOf(selected)||score.length>=MAX_SCORE),panelButton('全録音の1秒区間を順に追加',()=>editScore([...score,...fragments.map(n=>n.id)]),locked()||!fragments.length||score.length+fragments.length>MAX_SCORE));body.append(actions);
 if(!score.length){body.append(create('p','地図の花や光をタップして、下の＋で最初の断片を加えてね。録音層からも追加できます。','note'));return}
 const scorePage=listWindow('score',score,20);body.append(pageNav('score',scorePage,()=>openInfo('score')));
 const strip=create('div',null,'score-strip');scorePage.items.forEach((id,j)=>{const i=scorePage.start+j;const n=fragmentById(id),a=srcOf(n);const tile=create('button',String(i+1),'score-tile');tile.type='button';tile.dataset.scoreIndex=String(i);tile.dataset.playing=String(scoreState.index===i&&(scoreState.playing||scoreState.pending));tile.title=(a?.name||'元録音不明')+' '+selectedTime(n);tile.setAttribute('aria-label','譜面の'+(i+1)+'番目を表示');tile.onclick=()=>{const visible=worldById.has(id)||n?.shortOnly&&!hiddenSourceHashes.has(n.sourceHash);if(visible){info.close();selectNode(id,true)}else toast('この録音層は非表示、または別尺度の庭です。')};strip.append(tile)});body.append(strip);
 const list=create('div',null,'score-list');
 scorePage.items.forEach((id,j)=>{const i=scorePage.start+j,n=fragmentById(id),a=srcOf(n),row=create('div',null,'score-row'),label=create('div',null,'score-row-label');label.append(create('b',(i+1)+'. '+(a?.name||'元録音不明')),create('span',selectedTime(n)+(hiddenSourceHashes.has(n?.sourceHash)?' · 非表示の層':'')));row.append(label);
 const rowButtons=create('div',null,'score-row-buttons'),move=(delta)=>{const q=score.slice();[q[i],q[i+delta]]=[q[i+delta],q[i]];void editScore(q)};
 rowButtons.append(panelButton('↑',()=>move(-1),locked()||i===0),panelButton('↓',()=>move(1),locked()||i===score.length-1),panelButton('▶',()=>startScore(i),busy||metaBusy||storageMode==='archive'||!a),panelButton('×',()=>editScore(score.filter((_,j)=>j!==i)),locked()));row.append(rowButtons);list.append(row);});body.append(list,pageNav('score',scorePage,()=>openInfo('score')));
 body.append(panelButton('譜面の並びを空にする（元録音は残す）',()=>{if(confirm('譜面の並びだけを空にします。録音・地図は保持します。よろしいですか？'))void editScore([])},locked()));
}
function displayOf(meta){
 return {view:['walk','bird','map'].includes(meta?.view)?meta.view:'walk',style:meta?.style==='abstract'?'abstract':'garden',lens:meta?.lens==='detail'?'detail':'coarse',sphereMode:['outside','inside'].includes(meta?.sphereMode)?meta.sphereMode:'off',appearanceVersion:appearanceRegistry.has(meta?.appearanceVersion)?meta.appearanceVersion:LEGACY_APPEARANCE_VERSION,worldScale:[50,250,1000].includes(meta?.worldScale)?meta.worldScale:1000};
}
function applyDisplay(d){const wasM7=m7Active();view=d.view;style=d.style;lens=d.lens;appearanceVersion=d.appearanceVersion;worldScale=d.worldScale;sphereMode='off';if(m7Active())resetM7Time();else if(wasM7){phase=0;animateWorld=!reduced;}}
function restoreDisplayMode(d){if(d.sphereMode==='off')preset(d.view);else setSphereMode(d.sphereMode,true)}
// Resolve a saved mode before scene adoption, so an opening globe does not
// first build the flat GPU presentation. Explicit bookmark import uses its own mode.
function prepareInitialDisplay(d,prepared,preferLocal){
 applyDisplay(d);
 const context=preferLocal?navigationContext():null;
 const fallback=d.sphereMode==='off'?d.view:d.sphereMode,mode=context&&navigationMemory.getActiveMode(context)||fallback;
 const pose=context&&navigationMemory.get(context,mode);
 if(pose){applyNavigationPose(pose,{refresh:false,surface:prepared.groups[0]??terrain});return false;}
 const globe=mode==='inside'||mode==='outside';sphereMode=globe?mode:'off';view=globe?d.view:mode;
 if(globe){camera.fov=mode==='outside'?49:70;Object.assign(sphereControls,{zoom:1,heading:1.5,pitch:.42});}
 else {camera.fov=64;presetCamera(view);}
 return mode==='inside';
}
function restoreWithPreparedView(d,prepared,preferLocal){
 const focusInside=prepareInitialDisplay(d,prepared,preferLocal);commitWorld(prepared,false);
 if(focusInside)setSphereMode('inside',true);
}
function allowRestorePaint(){return new Promise(resolve=>setTimeout(resolve,0));}

let backupUrl=null,backupUrlTimer=0;
async function exportBackup(allowStale=false){
 if((demo&&!committedCoreSnapshot)||busy||metaBusy||backupBusy||pendingImportBusy)return;
 const pendingAtExport=pendingImport;let routeRecovery=false;backupBusy=true;busy=true;updateProjectBadge();refreshPanel('backup');stopScore();stopAudio();releaseClip();
 try{
  setStatus('世界のしおりをまとめています…');
  let snapshot=committedCoreSnapshot;const stale=allowStale===true&&storageMode==='blocked'&&!!snapshot;
  async function verifyCurrent(){
   // Never silently label an old in-memory world the latest durable world.
   let current;
   try{current=await readProjectRevision();}
   catch(e){if(pendingAtExport){routeRecovery=true;throw Object.assign(Error('確認待ちの録音があります。最新のしおりを確認できません。先にこの画面で保存を確かめてね。'),{code:e?.code});}throw e;}
   if(current.revision!==snapshot.meta.revision||JSON.stringify(current.assetOrder)!==JSON.stringify(snapshot.meta.assetOrder)){
    storageMode='blocked';if(pendingAtExport){routeRecovery=true;throw Error('確認待ちの録音があります。古いしおりの出力は中止しました。先にこの画面で保存を確かめてね。');}
    throw Error('別の画面で世界が更新されました。古いしおりの出力を中止しました。再読み込み後に保存してください。');
   }
  }
  if(snapshot&&!stale)await verifyCurrent();
  else if(!snapshot&&storageMode==='ephemeral'&&!demo)snapshot={assets:[...assets.values()],meta:{...metaFor(),revision:Math.max(1,projectRevision)}};
  if(!snapshot){if(pendingAtExport){routeRecovery=true;throw Error('しおりにできる照合済みの元録音がありません。先にこの画面で保存を確かめてね。');}throw Error('照合済みの元録音がありません。保存領域を初期化せず再読み込みしてください。');}
  const blob=await createWorldBackup(snapshot);
  if(committedCoreSnapshot&&!stale)await verifyCurrent();
  if(backupUrl){URL.revokeObjectURL(backupUrl);clearTimeout(backupUrlTimer)}
  const link=document.createElement('a'),url=URL.createObjectURL(blob);backupUrl=url;
  link.href=url;link.download='Soundrium-'+(stale?'last-verified-not-latest-':'')+'r'+snapshot.meta.revision+'-'+new Date().toISOString().slice(0,10)+'.soundrium';document.body.append(link);link.click();link.remove();
  backupUrlTimer=setTimeout(()=>{if(backupUrl===url){URL.revokeObjectURL(url);backupUrl=null}},120000);
  const pendingIncluded=!!pendingAtExport?.record&&snapshot.assets.some(a=>a.hash===pendingAtExport.record.hash);
  const pendingNote=pendingAtExport?(pendingIncluded?' 確認待ちの録音の保存版を含みます。残りの保存確認もこの画面で続けてね。':' 確認待ちの1件は入っていません。元WAVは別に保存してね。'):'';
  const staleNote=stale?(pendingAtExport?' 先にこの画面で保存を確かめてね。端末は消去しないでね。':' 端末を消去せず、再読み込みで最新の世界も確認してください。'):' ダウンロード先を確認してね。';
  setStatus((stale?'最後に照合したしおり（最新未確認）を用意しました。':'世界のしおりを用意しました。')+staleNote+pendingNote);toast((stale?'最新未確認のしおりです。':'原音と地図を一緒に保存できます。')+pendingNote);
 }catch(e){blockStorageFailure(e);setStatus(e.message||'しおりを作れませんでした。');toast(e.message||'しおりを作れませんでした。')}
 finally{backupBusy=false;busy=false;updateProjectBadge();if(routeRecovery&&pendingImport===pendingAtExport)openInfo('import-recovery');else refreshPanel('backup')}
}
async function importBackup(file){
 if(!file||coreMutationPending()||busy||metaBusy||backupBusy)return;
 if(!demo||assets.size||storageMode!=='ready'){toast('しおりの復元は空の新しいブラウザ世界だけで行えます。');return}
 if(file.size>MAX_BACKUP_BYTES){toast('しおりのサイズ上限を超えています。');return}
 backupBusy=true;busy=true;let prepared=null,durable=false,adoptionStarted=false;updateProjectBadge();refreshPanel('backup');stopScore();stopAudio();releaseClip();
 try{
  setStatus('しおりの版と元録音のハッシュを確認しています…');
  const snapshot=await readWorldBackup(file),d=displayOf(snapshot.meta),restored=snapshot.assets.flatMap(fragmentRecords),restoredShort=snapshot.assets.flatMap(grainsFor),hidden=new Set(snapshot.meta.hiddenSourceHashes);
  if(worldCompatibility(snapshot.meta,storeOptions).mode==='archive-only')throw Error('このしおりの造形・投影版は未対応です。元ファイルは変更しません。');
  // Prepare and validate all render data before any local write.
  prepared=prepareWorld(restored,snapshot.meta.calibrationByDomain||{},d.lens,d.style,hidden,d.appearanceVersion,{rows:restoredShort,shortCals:snapshot.meta.shortCalibrationByScale||{50:{},250:{}},scale:d.worldScale,placement:null,sourceAssets:snapshot.assets});
  setStatus('検証済みの世界を空の保存領域へ復元しています…');
  const installed=await importProject(snapshot,storeOptions);durable=true;rememberCommittedCore(installed.meta,installed.assets);
  assets=new Map(installed.assets.map(a=>[a.hash,a]));fragments=restored;shortData=restoredShort;score=installed.meta.score.slice();hiddenSourceHashes=hidden;projectRevision=installed.meta.revision;appearanceMigrations=installed.meta.appearanceMigrations||[];
  resetViewHistory();demo=false;selected=null;growthRecord=null;growthBefore=null;placementBeforeView=null;placementCals.clear();placementPriorCals.clear();resetComposite();adoptionStarted=true;restoreWithPreparedView(d,prepared,false);if(renderingHalted)throw Error('描画停止');rememberNavigation();
  renderSelected();$('sourceTag').textContent=assets.size+'件の録音';setStatus(assets.size+'層・'+fragments.length+'個の1秒断片・'+shortData.length+'短区間・'+score.length+'譜面区間を復元しました。');
  toast('世界のしおりを復元しました。');void loadGrowthHistory();scheduleRevisionJournalCheck();if(info.open)info.close();
  }catch(e){
  // Once commitWorld has begun, groups may already belong to the live scene.
  // Do not dispose them again. Block writes and require reload on partial adoption.
  releaseUnadopted(prepared);
  if(durable){
   storageMode='blocked';
   setStatus('しおりの端末保存は完了しましたが、表示の復元に失敗しました。元のしおりを保管し、再読み込みして確認してください。');
   toast('保存済みです。表示更新だけ失敗しました。再読み込みしてください。');
  }else{
   setStatus(e.message||'しおりを復元できませんでした。');
   toast(e.code==='write-uncertain'?'復元の成否を確認できません。元のしおりを保管し再読み込みしてください。':e.message||'復元できませんでした。以前の世界には書き込みません。');
   blockStorageFailure(e);
  }
 }
 finally{backupBusy=false;busy=false;$('backupFile').value='';updateProjectBadge();refreshPanel('backup')}
}
function renderBackup(){
 if(pendingImport)body.append(create('p','確認待ちの録音が1件あります。しおりは照合済みの保存版だけです（未確認の元WAVは別途保存）。この画面を再読み込みする前に保存を確かめてね。','note'),panelButton('確認待ちの録音を確かめる',()=>openInfo('import-recovery'),pendingImportBusy||busy||metaBusy));
 const scope=create('div',null,'backup-note');
 scope.append(create('b','別端末へ移す前の確認'),create('p','元の音と原音の譜面は世界のしおりに入ります。視点切替はこの端末の表示設定です（画角と位置はタブ内、表示モードだけ再起動後も復元）。別端末へ最新の視点を移す場合は景色のしおりも保存してね。M8の道の理由・橋の証拠・聞き比べの回答・追加した短い粒の観測は、このブラウザの別記録です。現在のしおりには入りません。','note'),create('p','世界を守る保存先は複数あります。最初に元音付きのしおりを保存して、別端末の空の世界に復元します。以下は別の記録です。ダウンロード操作の開始は保存済みの証明ではありません。ファイルの存在と内容を確認してから、旧端末を消去してください。','note'));
 const cardLink=(name,text,label,run,disabled=false)=>{const c=create('div',null,'info-card');c.append(create('b',name),create('p',text,'note'),panelButton(label,run,disabled));scope.append(c)};
 cardLink('録音メモ','別JSON。本人確認メモも含み、既存と競合しない記録だけ追加できます。','メモ帳の保存・読み込み',()=>{noteAssetHash=null;openInfo('notes')});
 cardLink('実訪問の記憶','別JSON。しおり復元後、原WAV全SHA／PCM／順序を照合し、空の実訪問台帳へ明示復元。希少率は復元・推定しません。','実訪問の記憶パックへ',()=>openInfo('real-visits'));
 cardLink('成長の年輪','別JSONを書き出せます。移行先への年輪台帳の復元は未対応。過去を作り直しません。','年輪の記録へ',()=>openInfo('history'));
 cardLink('過去の世界','別JSONの静止画像・保存観測条件を、元音照合のうえ別端末で閲覧可能。移行した記録から景色を再構成しません。この端末分と移行済の記録はそれぞれ保存してください。','世界の記憶へ',mountPastWorld);
 cardLink('観測証書','別JSON。元音を照合した空の証書台帳へ明示移行。保存された証書は未照合として扱い、fresh観測をし直します。仮の追加観測庭はしおりへ入りません。','観測証書の記憶パックへ',()=>{const h=assets.keys().next().value;if(h)openCommonObserver(h)},!assets.size);
 cardLink('分割台帳の点検（研究版）','手元の元音付きしおりを読み取り専用で照合し、保存観測と固定座標を分割ページから検証できます。移行・復元・上限変更は行いません。','独立した点検ページを開く',()=>window.open('./paged-index.html','_blank','noopener,noreferrer'));
 cardLink('Living表示枝','全段階の別JSONを退避可能。元世界や保存枝の復元ではありません。','Living表示枝へ',()=>openInfo('living-branch'));
 cardLink('景色のしおり','名前・視点・表示条件を別JSONへ退避し、別端末で閲覧できます。景色の再構成や端末のしおり一覧への復元は行いません。','景色のしおりへ',()=>openInfo('scenery'));
 cardLink('未処理の録音','通常の未追加録音、保全試験室の確定PCMは元音しおりに入りません。必要なWAVを手元に保存。保全試験室は由来JSONも必ず保存してください。','音を追加・保全試験室へ',()=>openInfo('add-sound'));

 const backupAssets=committedCoreSnapshot?.assets||[...assets.values()],total=backupAssets.reduce((n,a)=>n+a.file.size,0);
 const card=create('div',null,'backup-note');card.append(create('b','世界のしおり'),create('p','あなたの世界を、元WAV・保存済み1秒/短尺度観測台帳・由来（記録がある場合）・録音層・校正・譜面と一緒にひとつのファイルへ。未保存の追加観測、別の記憶、未処理録音は含みません。端末外に送らず、手元にダウンロードできます。'));
 card.append(create('p',committedCoreSnapshot&&storageMode==='blocked'?'照合済み '+backupAssets.length+'録音層 · 元録音 '+(total/1048576).toFixed(1)+' MiB。表示できなくても保全可能（最新revisionを確認します）。':demo?'まだ保存する録音がありません。':assets.size+'録音層 · '+fragments.length+'個の1秒断片 · '+shortData.length+'短区間 · '+score.length+'譜面区間 · 元録音 '+(total/1048576).toFixed(1)+' MiB','note'));body.append(card);
 body.append(panelButton(backupBusy?'しおりを処理中…':'世界をしおりに保存',exportBackup,(demo&&!committedCoreSnapshot)||busy||metaBusy||backupBusy,'exportBackup'));if(notesReady&&notesState.records.length){body.append(create('p','録音メモは独立したメモ帳に保存されています。しおりと一緒にこちらも控えてね。','note'),panelButton('メモ帳も保存',exportRecordingNotes));}
 if(committedCoreSnapshot&&storageMode==='blocked')body.append(create('p','最後に照合した保存版 r'+committedCoreSnapshot.meta.revision+' は控えとして出力できます。最新の保存状態は確認できない場合があります。端末を消去しないでください。','note'),panelButton('最後に照合したしおり（最新未確認）',()=>exportBackup(true),busy||metaBusy||backupBusy));
 if(historyRecord?.history)body.append(panelButton('成長の年輪も確認・保存',()=>openInfo('history')));
 const restoreCard=create('div',null,'backup-note');restoreCard.append(create('b','しおりから世界をひらく'),create('p','復元先はまだ録音のないブラウザ世界に限ります。現在の世界との結合や上書きは行いません。'));
 restoreCard.append(create('p',demo&&storageMode==='ready'&&!committedCoreSnapshot?'空の世界なら復元できます。':'この世界の保存状態を守るため、復元による上書きは無効です。','note'));body.append(restoreCard);
 body.append(panelButton('しおりファイルを選ぶ',()=>$('backupFile').click(),!demo||busy||metaBusy||backupBusy||storageMode!=='ready','importBackup'));
 body.append(create('p','原音の内容を含むファイルです。共有・保管場所は自分で選んでね。書き出し後のダウンロード先も確認してください。解析版やしおりの形式が非対応、欠損・破損した場合は復元しません。古いアプリ版は由来情報付きしおりに対応しません。','note'));
 body.append(scope);
}
function getGrowthStore(){
 if(!historyStore)historyStore=createGrowthStore({readCoreSnapshot:readProjectRevision,historyOps});return historyStore;
}
async function loadGrowthHistory(){
 if(storageMode!=='ready')return;
 return runHistory(async()=>{try{historyRecord=await getGrowthStore().read();historyIssue=null;}
 catch(e){historyIssue='成長の年輪の読み込みに問題があります。元の年輪を自動で書き換えません。';}
 if(info.open&&panelKind==='history')openInfo('history');});
}
async function startGrowthHistory(){
 if(coreMutationPending()||historyBusy||busy||metaBusy||storageMode!=='ready')return;
 const expectedCore={revision:projectRevision,assetOrder:[...assets.keys()]};historyBusy=true;openInfo('history');
 return runHistory(async()=>{try{historyRecord=await getGrowthStore().initializeBaseline({expectedCore,confirm:true});historyIssue=null;toast('この世界の年輪を、ここから残します。');}
 catch(e){historyIssue='年輪の開始を確認できません。既存の記録は上書きしません。';}
 finally{historyBusy=false;if(info.open&&panelKind==='history')openInfo('history');}});
}
function historyView(snapshot,ms){return {scaleMs:ms,lens:snapshot.lens,style:snapshot.style,appearanceVersion:ms===1000?snapshot.appearance:GRAIN_VISUAL_VERSION,projectionVersion:PROJECTION_VERSION,scope:'all-records'};}
// Optional ledgers must not hold the primary import lock. Every stage checks
// its immutable committed revision; existing store CAS checks remain authoritative.

function yieldSidecar(){return new Promise(resolve=>setTimeout(resolve,0));}
async function sidecarCoreCurrent(snapshot){
 if(m8PageInactive||activeImportSidecar?.after===snapshot&&activeImportSidecar.cancelled||storageMode!=='ready'||demo||projectRevision!==snapshot.revision)return false;
 try{const c=await readProjectRevision();return !m8PageInactive&&!(activeImportSidecar?.after===snapshot&&activeImportSidecar.cancelled)&&storageMode==='ready'&&projectRevision===snapshot.revision&&c.revision===snapshot.revision&&JSON.stringify(c.assetOrder)===JSON.stringify(snapshot.sources);}catch{return false;}
}
function scheduleImportSidecars(){
 if(m8PageInactive||document.hidden||importSidecarRunning||importSidecarTimer!==null||!importSidecarQueue.length)return;
 importSidecarTimer=setTimeout(()=>{importSidecarTimer=null;void drainImportSidecars();},250);
}
// A hung sidecar may still own an IDB transaction. Do not start competing
// primary writes. Exploration stays enabled; after a diagnostic deadline the
// multi-file job stops and the owner can reload with primary data preserved.
function waitImportSidecars(){
 if(!coreMutationPending())return Promise.resolve(true);
 return new Promise(resolve=>{
  let timer=null,done=false;
  const complete=ok=>{if(done)return;done=true;if(timer!==null)clearTimeout(timer);document.removeEventListener('visibilitychange',reset);importSidecarWaiters=importSidecarWaiters.filter(x=>x!==complete);resolve(ok);};
  const reset=()=>{if(timer!==null)clearTimeout(timer);timer=null;if(!document.hidden)timer=setTimeout(()=>complete(false),120000);};
  importSidecarWaiters.push(complete);document.addEventListener('visibilitychange',reset);reset();
 });
}
function finishImportSidecarWaiters(ok=true){for(const resolve of importSidecarWaiters.slice())resolve(ok);}
function enqueueImportSidecars(before,after,source,parentRows,shortRowsNew){
 const visitRevision=realVisits.revision??0;
 // Snapshot model metadata, not original audio; the optional child request owns
 // only this explicitly imported source, never a historical recording.
 importSidecarQueue.push({before,after,sourceHash:source.hash,parentRows,shortRowsNew,visitRevision,metadata:new Map([...assets].map(([h,a])=>[h,{hash:h,sourceRate:a.analysis.sampleRate,frameCount:a.analysis.frameCount}]))});
 importSidecarStatus={revision:after.revision,status:'queued'};queueM8Child(source);scheduleImportSidecars();
}
async function drainImportSidecars(){
 if(m8PageInactive||importSidecarRunning||!importSidecarQueue.length)return;
 if(busy||metaBusy||document.hidden){scheduleImportSidecars();return;}
 const j=importSidecarQueue.shift();activeImportSidecar=j;importSidecarRunning=true;
 let watchdog=null,timedOut=false;
 const resetWatch=()=>{if(watchdog!==null)clearTimeout(watchdog);watchdog=null;if(!document.hidden)watchdog=setTimeout(()=>{timedOut=true;j.cancelled=true;j.revisionWorker?.cancel();importSidecarStatus={revision:j.after.revision,status:'missing',reason:'派生記録の終了は未確認です。録音は保存済み。録音を追加する前にページを開き直して確認してください。'};importSidecarMissing.set(j.after.revision,importSidecarStatus.reason);finishImportSidecarWaiters(false);updateProjectBadge();if(info.open&&panelKind==='history')openInfo('history');},120000);};
 document.addEventListener('visibilitychange',resetWatch);resetWatch();
 const stages=[
  ['年輪',()=>recordCommittedGrowth(j.before,j.after,{hash:j.sourceHash},j.parentRows,j.shortRowsNew)],
  ['世界の変化',()=>recordWorldRevision(j.before,j.after,{kind:'A',newRows:j.parentRows,newGrains:j.shortRowsNew,visitRevision:j.visitRevision,metadata:j.metadata,requireCurrent:true})],
  ['橋',()=>m8RecordBridge(j.before,j.after,j.sourceHash)]
 ];
 try{
  for(const [label,run] of stages){
   await yieldSidecar();
   if(timedOut||!await sidecarCoreCurrent(j.after))throw Error('世界の版が変わったため派生観測は未確認です。過去を補いません。');
   importSidecarStatus={revision:j.after.revision,status:'running',label};resetWatch();await run();
  }
  if(timedOut||!await sidecarCoreCurrent(j.after))throw Error('世界の版が更新されました。記録は現在の証拠ではありません。');
  importSidecarStatus={revision:j.after.revision,status:'finished'};
 }catch(e){importSidecarStatus={revision:j.after.revision,status:'missing',reason:e.message};importSidecarMissing.set(j.after.revision,e.message);
  if(await sidecarCoreCurrent(j.after)){try{
   const observationToken=await worldObservationToken({rows:j.after.rows,grains:j.after.grains,calibration:{cals:j.after.cals,short:j.after.shortCals}});
   const key=await makeRevisionKey({coreRevision:j.after.revision,sourceOrder:j.after.sources,transformVersion:revisionTransform(j.after.appearance),observationToken,visitRevision:j.visitRevision});
   const store=getRevisionStore(),saved=await store.read();
   if(await sidecarCoreCurrent(j.after)&&!saved.journal.records.some(r=>r.bundle.key.coreRevision===key.coreRevision&&r.bundle.key.sourceOrderToken===key.sourceOrderToken&&r.bundle.key.observationToken===key.observationToken&&r.bundle.events.some(x=>x.kind==='A')))revisionJournal=(await store.markGap(key,{expectedGeneration:saved.generation,reason:'deferred-import-sidecar-missing'})).journal;
  }catch{/* A different world or concurrent CAS conflict must remain unconfirmed. */}}
 }
 finally{if(watchdog!==null)clearTimeout(watchdog);document.removeEventListener('visibilitychange',resetWatch);importSidecarRunning=false;activeImportSidecar=null;if(!coreMutationPending())finishImportSidecarWaiters(!timedOut);updateProjectBadge();updateCapturePanel();scheduleImportSidecars();if(info.open&&panelKind==='history')openInfo('history');}
}
function scheduleRevisionJournalCheck(){
 if(revisionCheckTimer!==null||revisionLoading||m8PageInactive||storageMode!=='ready'||demo)return;
 revisionCheckTimer=setTimeout(()=>{revisionCheckTimer=null;if(busy||metaBusy||document.hidden||coreMutationPending()){scheduleRevisionJournalCheck();return;}void loadRevisionJournal({verifyObservations:false});},500);
}
function historyWorld(snapshot,ms){
 if(ms===1000){const full=compileLayeredWorld(snapshot.rows,{lens:snapshot.lens,calibrationByDomain:snapshot.cals,hiddenSourceHashes:[],seed:177}).world;
  return appearanceRegistry.get(snapshot.appearance).attach(full,{allFragments:snapshot.rows});
 }
 const short=compileShortWorld(snapshot.grains,{scaleMs:ms,lens:snapshot.lens,calibrationByScale:snapshot.shortCals,hiddenSourceHashes:[],compileLayeredWorld,multiscaleDistance,seed:177});return attachGrainIntents(short.world);
}
async function recordCommittedGrowth(before,after,source,parentRows,shortRowsNew){
 return runHistory(async()=>{
 // This is independent best-effort history, after verified core persistence;
 // no history error may damage or roll back committed source/score data.
 try{
  if(!await sidecarCoreCurrent(after))throw Error('年輪の世界版が変更されました。');
  const state=await getGrowthStore().read();historyRecord=state;if(state.status!=='ready')return;if(!state.coreBinding?.ok){historyIssue='この世界と年輪を照合できないため、新しい年輪の書込みを止めました。';return;}
  const now=new Date().toISOString(),events=[];
  for(const ms of [1000,50,250]){
    const ids=(ms===1000?parentRows:shortRowsNew.filter(r=>r.scaleMs===ms&&Array.isArray(r.parents)&&r.parents.length===0)).map(n=>n.id);
    if(ms!==1000&&!ids.length&&!before.grains.some(r=>r.scaleMs===ms&&Array.isArray(r.parents)&&!r.parents.length))continue;
    await yieldSidecar();if(!await sidecarCoreCurrent(after))throw Error('年輪の世界版が変更されました。');
    const old=before.sources.length?historyWorld(before,ms):null;await yieldSidecar();const newWorld=historyWorld(after,ms);
    events.push(historyOps.buildGrowthEvent({kind:'append',sourceHash:source.hash,beforeRevision:before.revision,afterRevision:after.revision,beforeSources:before.sources,afterSources:after.sources,beforeView:old?historyView(before,ms):null,afterView:historyView(after,ms),oldWorld:old,newWorld,sourceObservationIds:ids,recordedAt:now,calibrationTokensBefore:await historyOps.calibrationTokensForWorld(old),calibrationTokensAfter:await historyOps.calibrationTokensForWorld(newWorld)}));
  }
  if(!await sidecarCoreCurrent(after))throw Error('年輪の世界版が変更されました。');
  historyRecord=await getGrowthStore().append({expectedHead:state.head,events,committedCore:{revision:after.revision,assetOrder:after.sources}});historyIssue=historyRecord.coreBinding?.ok?null:'年輪は保存しましたが、その後に世界の更新を検知しました。再読み込みで確認してね。';
 }catch(e){historyIssue='録音は保存しましたが、年輪の記録を確認できませんでした。前の年輪と世界は保持します。';console.warn('Growth sidecar could not be committed',e?.code||e?.name);}
 if(info.open&&panelKind==='history')openInfo('history');});
}
const historyLabels={forest:'葉',snow:'雪',crystal:'光鉱',shore:'岸辺'},historyColors={forest:'#84ad86',snow:'#b0d2e0',crystal:'#b39acd',shore:'#dec188'};
// M6 journal is deliberately independent of the old v1 growth history and core.
let revisionStore=null,revisionJournal=null,revisionIssue=null,revisionLoading=false,revisionQueue=Promise.resolve();
const REV_PENDING_KEY='soundrium.world-revision.pending.v1',REV_PENDING_V2='soundrium.world-revision.pending.v2.';
function pendingRevisionReceipts(){const result=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k===REV_PENDING_KEY||k?.startsWith(REV_PENDING_V2)){try{const r=JSON.parse(localStorage.getItem(k));if(r)result.push({name:k,key:r.key??r,bundleId:r.bundleId??null,attempt:r.attempt??k});}catch{}}}}catch{}return result;}
function clearRevisionReceipt(name){if(name)try{localStorage.removeItem(name);}catch{}}
const revisionTransform=appearance=>appearance+'@'+HISTORICAL_IMPLEMENTATION_TOKEN;
const revisionEventLabels={A:'録音追加',B:'地域をつなぐ観測',C:'確認できた遠さ',D:'30秒の地域性',E:'実再訪',F:'宣言の訂正',G:'造形版の変更'};
function getRevisionStore(){return revisionStore??=createWorldRevisionStore({readCoreSnapshot:readProjectRevision});}
function revisionSnapshot(){return {revision:projectRevision,sources:[...assets.keys()],rows:fragments,grains:shortData,cals:calByLens,shortCals:shortCalibrationByScale,appearance:appearanceVersion,style:'garden',lens:'detail'};}
async function recordingRevisionContext(snapshot){
 const w=historyWorld({...snapshot,lens:'detail',style:'garden'},1000);if(m6Family(snapshot.appearance))attachMacroWorld(w,snapshot.rows);const tokens=await worldRevisionTokens({world:w,rows:snapshot.rows,grains:snapshot.grains,calibration:{cals:snapshot.cals,short:snapshot.shortCals},implementationToken:HISTORICAL_IMPLEMENTATION_TOKEN,appearance:snapshot.appearance});
 return {world:w,...tokens};
}
function recordWorldRevision(before,after,change){const run=revisionQueue.then(()=>commitRevisionEvent(before,after,change));revisionQueue=run.catch(()=>{});return run;}
async function commitRevisionEvent(before,after,change){
 let key=null,receiptName=null,bundleId=null,revisionWorker=null;
 try{
  if(change.verifyVisit&&!await change.verifyVisit())return;
  if(change.requireCurrent&&!await sidecarCoreCurrent(after))throw Error('世界の版が変更されました。');
  // Only automatic append A, with an exact current-sidecar fence. Other kinds,
  // explicit visits and legacy/replay contexts retain the old serial path.
  if(change.kind==='A'&&change.requireCurrent===true&&!change.verifyVisit&&typeof Worker!=='undefined'&&typeof supportsRevisionAppend==='function'&&typeof createRevisionWorkerSession==='function'&&supportsRevisionAppend(before,after)){
   let worker;try{worker=new Worker('./m11-revision-worker.mjs',{type:'module'});}catch{/* Before dispatch only: unsupported worker may use the original route. */}
   if(worker){revisionWorker=createRevisionWorkerSession(worker);if(activeImportSidecar?.after===after)activeImportSidecar.revisionWorker=revisionWorker;}
  }
  let next;
  if(revisionWorker){
   // Old recordingRevisionContext uses the current assets (after append) for
   // BOTH contexts. deriveAppendEvidence uses the captured change.metadata.
   const contextMetadata=[...assets].map(([h,a])=>({hash:h,sourceRate:a.analysis.sampleRate,frameCount:a.analysis.frameCount}));
   const evidenceMetadata=change.metadata??new Map(contextMetadata.map(a=>[a.hash,a]));
   // Send no file/PCM and no live scene, just the original numerical ledgers.
   const snap=x=>({appearance:x.appearance,rows:x.rows,grains:x.grains,cals:x.cals,shortCals:x.shortCals});
   next=await revisionWorker.after({before:snap(before),after:snap(after),contextMetadata,evidenceMetadata,newRows:change.newRows,newGrains:change.newGrains,implementationToken:HISTORICAL_IMPLEMENTATION_TOKEN});
   if(!await sidecarCoreCurrent(after))throw Error('世界の版が変更されました。');
  }else next=await recordingRevisionContext(after);
  key=await makeRevisionKey({coreRevision:after.revision,sourceOrder:after.sources,transformVersion:revisionTransform(after.appearance),observationToken:next.observationToken,visitRevision:change.visitRevision??realVisits.revision??0});
  // A unique provisional receipt cannot be confused with another pair E at the same core and visit revision.
  const attempt=crypto.randomUUID();receiptName=pendingRevisionReceipts().length<64?REV_PENDING_V2+attempt:null;
  if(receiptName)try{localStorage.setItem(receiptName,JSON.stringify({key,bundleId:null,attempt}));}catch{}
  await yieldSidecar();if(change.requireCurrent&&!await sidecarCoreCurrent(after))throw Error('世界の版が変更されました。');
  let prior,evidence;
  if(revisionWorker){
   const prepared=await revisionWorker.continue();
   if(!await sidecarCoreCurrent(after))throw Error('世界の版が変更されました。');
   prior=prepared.before;evidence=prepared.evidence;
  }else{
   prior=await recordingRevisionContext(before);
   if(change.kind==='A'){
   const metadata=change.metadata??new Map([...assets].map(([h,a])=>[h,{hash:h,sourceRate:a.analysis.sampleRate,frameCount:a.analysis.frameCount}]));
   const macro=compileMacroObservations(after.rows,{structureTimeline:structureTimeline(after.rows),sourceMetadataByHash:metadata});
   evidence=await deriveAppendEvidence({beforeWorld:prior.world,afterWorld:next.world,newRows:change.newRows,newGrains:change.newGrains,macroLedger:macro,beforeCalibration:before.cals,afterCalibration:after.cals});
  }else if(change.kind==='G')evidence=[{kind:'G',affectedIds:[],witnessIds:[],evidence:{fromVersion:revisionTransform(before.appearance),toVersion:revisionTransform(after.appearance)}}];
  else evidence=change.evidence??[];
  }
  if(!evidence.length){clearRevisionReceipt(receiptName);return;}
  const store=getRevisionStore(),state=await store.read();
  if(change.kind==='E'&&(state.journal.omitted.count||state.journal.records.some(r=>r.bundle.events.some(e=>e.kind==='E'&&evidence.some(x=>x.evidence.pairId===e.evidence.pairId))))){clearRevisionReceipt(receiptName);return;}
  if(change.verifyVisit&&!await change.verifyVisit()){clearRevisionReceipt(receiptName);return;}
  const bundle=await makeRevisionBundle({key,beforeIntentToken:before.sources.length?prior.intentToken:null,afterIntentToken:next.intentToken,evidence});
  bundleId=bundle.bundleId;if(receiptName)try{localStorage.setItem(receiptName,JSON.stringify({key,bundleId,attempt}));}catch{}
  if(change.requireCurrent&&!await sidecarCoreCurrent(after))throw Error('世界の版が変更されました。');
  const result=await store.append(bundle,{expectedGeneration:state.generation});
  revisionJournal=result.journal;clearRevisionReceipt(receiptName);revisionIssue=result.coreStatus==='current'&&(!change.verifyVisit||await change.verifyVisit())?null:'年輪を保存しましたが、世界または訪問記録の更新を検知しました。再読込みで照合してください。';
 }catch(e){
  revisionIssue='世界は保存済みですが、新しい年輪の記録を確認できません。欠落を過去の観測として補いません。';
  console.warn('World revision journal could not be committed',e?.code||e?.name);
  // No valid after-token: route a started worker failure to the existing outer
  // sidecar missing/gap path, never report a successful empty append or rerun.
  if(revisionWorker&&!key)throw e;
  if(key&&storageMode==='ready'&&!m8PageInactive&&(!change.requireCurrent||await sidecarCoreCurrent(after))){try{const store=getRevisionStore(),state=await store.read();if(storageMode!=='ready'||m8PageInactive||change.requireCurrent&&!await sidecarCoreCurrent(after))return;revisionJournal=(await store.markGap(key,{expectedGeneration:state.generation,reason:'sidecar-commit-missing:'+(bundleId??receiptName??'unknown')})).journal;clearRevisionReceipt(receiptName);}catch{}}
 }finally{if(revisionWorker){revisionWorker.cancel();if(activeImportSidecar?.revisionWorker===revisionWorker)delete activeImportSidecar.revisionWorker;}}
 refreshGuide();if(info.open&&panelKind==='history')openInfo('history');
}
async function loadRevisionJournal({verifyObservations=true}={}){
 if(revisionLoading||storageMode!=='ready'||demo)return;if(coreMutationPending()){scheduleRevisionJournalCheck();return;}revisionLoading=true;
 try{const store=getRevisionStore(),s=await store.read();revisionJournal=s.journal;
  const core=await readProjectRevision(),currentOrder=await sourceOrderToken(core.assetOrder);
  if(core.revision!==projectRevision||JSON.stringify(core.assetOrder)!==JSON.stringify([...assets.keys()])){revisionIssue='別の画面で世界が更新されたため、年輪の照合・更新を中止しました。';return;}
  // Exact bundle match, never a match on revision key alone. Old v1 receipts
  // lack a bundle ID; retain uncertainty instead of attributing another event.
  for(const receipt of pendingRevisionReceipts()){
   const pending=receipt.key;
   const already=receipt.bundleId&&revisionJournal.records.some(r=>r.bundle.bundleId===receipt.bundleId);
   if(already)clearRevisionReceipt(receipt.name);
   else if(pending.sourceOrderToken===currentOrder&&pending.coreRevision<=core.revision){
    try{const state=await store.read();if(storageMode!=='ready'||m8PageInactive)return;revisionJournal=(await store.markGap(pending,{expectedGeneration:state.generation,reason:'interrupted-commit:'+(receipt.bundleId??receipt.attempt)})).journal;clearRevisionReceipt(receipt.name);}catch{}
   }
  }
  const last=revisionJournal.records.at(-1)?.bundle.key;revisionIssue=null;
  if(!last&&assets.size)revisionIssue='この世界の過去にはまだ年輪がありません。これからの観測を記録し、過去は補いません。';
  if(last&&!verifyObservations){revisionIssue=last.sourceOrderToken!==currentOrder||last.transformVersion!==revisionTransform(appearanceVersion)?'保存した年輪と現在の録音または造形版が異なります。詳細照合は未実行です。':'保存済みの年輪を開きました。現在の観測との詳細な照合は、下のボタンから実行できます。';}
  if(last&&verifyObservations){const snapshot=revisionSnapshot();await yieldSidecar();if(!await sidecarCoreCurrent(snapshot)){revisionIssue='世界の更新を検知したため年輪の照合は未確認です。';return;}const current=await recordingRevisionContext(snapshot);if(!await sidecarCoreCurrent(snapshot)){revisionIssue='世界の更新を検知したため年輪の照合は未確認です。';return;}
   if(last.sourceOrderToken!==currentOrder||last.transformVersion!==revisionTransform(appearanceVersion)||last.observationToken!==current.observationToken)revisionIssue='現在の録音・観測または造形版と最後の年輪が一致しません。途中の変更は未確認です。';else if(realVisitsReady&&last.visitRevision!==realVisits.revision)revisionIssue='訪問の宣言版と最後の年輪が異なります。新しい宣言だけでは再訪の観測を記録しません。';}
 }catch{revisionIssue='年輪の保存を確認できません。元の世界は変更しません。'}
 finally{revisionLoading=false;if(info.open&&panelKind==='history')openInfo('history');}
}
function renderRevisionJournal(){
 const card=create('div',null,'info-card');card.append(create('b','世界の変化の年輪（M6）'),create('p','録音追加、実際の観測証拠、造形版の変更を残します。視点・再生・非表示の切替は記録しません。過去の変化は補いません。','note'));
 if(importSidecarStatus)card.append(create('p','追加時の派生記録 · 版 '+importSidecarStatus.revision+'：'+({queued:'待機中',running:importSidecarStatus.label+'の準備中',finished:'処理終了（個別結果を確認）',missing:importSidecarStatus.reason}[importSidecarStatus.status]),'note'));
 if(importSidecarMissing.size)card.append(create('p','派生記録の未確認版：'+[...importSidecarMissing.keys()].join('、')+'。録音本体の保存とは別です。','note'));
 if(revisionIssue)card.append(create('p',revisionIssue,'note'));
 if(!revisionJournal){card.append(panelButton('世界の年輪を確認',()=>void loadRevisionJournal(),revisionLoading||storageMode!=='ready'));return card;}
 const j=revisionJournal;card.append(create('p','保存版 '+j.revision+' · '+j.records.length+'件 · 未確認の記録 '+j.gaps.length+'件 · 省略 '+j.omitted.count+'件'),panelButton('現在の世界と詳細照合',()=>void loadRevisionJournal(),revisionLoading||coreMutationPending()||storageMode!=='ready'));
 for(const r of j.records.slice(-8).reverse())card.append(create('small','版 '+r.bundle.key.coreRevision+'：'+distinctRevisionLabels(r.bundle.events)));
 if(j.gaps.length)card.append(create('p','未確認の保存があります。過去の証拠は復元していません。','note'));
 card.append(panelButton('新しい年輪を書き出す（JSON）',()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(j)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='Soundrium-world-revision-v1.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}));
 return card;
}
function distinctRevisionLabels(events){return [...new Set(events.map(e=>revisionEventLabels[e.kind]??e.kind))].join('・')}
function historyWeightRow(ev,title){
 const item=create('div',null,'history-witness'),family=(ev?.family&&(FAMILY_LABEL[ev.family]||GRAIN_LABELS[ev.family]||ev.family))||'表示支持なし';item.append(create('small',title),create('b',family));
 const weights=ev?.mosaic?.weights;if(weights){const stack=create('div',null,'history-stack');for(const k of Object.keys(historyLabels)){const part=create('i');part.style.width=(100*weights[k])+'%';part.style.background=historyColors[k];part.title=historyLabels[k]+' '+(weights[k]*100).toFixed(1)+'%';stack.append(part);}item.append(stack,create('small',Object.keys(historyLabels).map(k=>historyLabels[k]+' '+(100*weights[k]).toFixed(1)+'%').join(' · ')));}
 if(ev?.mosaic?.context?.mix!=null)item.append(create('small','近傍の造形配分 '+(ev.mosaic.context.mix*100).toFixed(1)+'%'));else if(ev?.mosaic)item.append(create('small','近傍混成の記録なし'));
 return item;
}
function historyDeltaCard(d,e){
 const c=create('div',null,'history-delta'),asset=assets.get(d.after.sourceHash),rate=asset?.analysis?.sampleRate,name=asset?.name||'元録音の参照',span=d.after.sourceSpan;
 c.append(create('b',name),create('small',rate?(span[0]/rate).toFixed(3)+'–'+(span[1]/rate).toFixed(3)+'秒':'元フレーム '+span.join('–')));
 const pair=create('div',null,'history-pair');if(d.before)pair.append(historyWeightRow(d.before,'追加前'));pair.append(historyWeightRow(d.after,d.status==='added'?'新しく育った姿':d.status==='unsupported'?'比較支持なし':'追加後'));c.append(pair);
 if(d.status==='changed')c.append(create('p','変化：'+d.changes.map(k=>({placement:'配置',family:'形の種類',mosaic:'素材配分',context:'近傍の造形条件',availability:'観測支持'}[k]||k)).join('・'),'note'));
 const n=worldById.get(d.id);if(e.afterView.scaleMs===worldScale&&n?.valid&&!n.notComparable&&n.sourceHash===d.after.sourceHash&&n.startFrame===span[0]&&n.endFrame===span[1]&&!hiddenSourceHashes.has(n.sourceHash))c.append(panelButton('今の世界でこの音を見る',()=>{info.close();selectNode(n.id,true);}));
 return c;
}
async function exportGrowthHistory(){
 if(historyBusy)return;try{const json=await getGrowthStore().exportJson();if(historyExportUrl)URL.revokeObjectURL(historyExportUrl);historyExportUrl=URL.createObjectURL(new Blob([json],{type:'application/json'}));const a=document.createElement('a');a.href=historyExportUrl;a.download='Soundrium-growth-history.json';document.body.append(a);a.click();a.remove();toast('年輪のJSONを保存する操作を開始しました。');}catch(e){toast('年輪の保存ができませんでした。');}
}
function lodPins(){
 const ids=new Set(traversalShown?traversalPath:[]);if(selected)ids.add(selected.id);if(scoreState.playing||scoreState.pending)ids.add(scoreState.id);
 if(placementLens||comparisonLens!=='texture'){for(const r of comparisonResult?.visible||[])ids.add(r.id);}if(contradictionView)for(const id of [contradictionView.anchorId,contradictionView.aId,contradictionView.bId])ids.add(id);
 else for(const e of selected?.neighborDistances?.slice(0,8)||[])ids.add(e.id);
 if(growthMarks)for(const id of growthRecord?.added||[])ids.add(id);
 return ids;
}
function switchLod(on){
 if(!cpu||renderer){toast('遠景群落はCPUの軽量表示専用です。');return;}
 lodEnabled=!!on;lodGroup=null;lodStats=null;frameGovernor.invalidate();updateProjectBadge();toast(lodEnabled?'遠くの小さな形を群落表示にまとめます。元の観測点は全て残ります。':'すべての形を個別表示に戻しました。');
}
function appendLodControl(target){
 if(!cpu||renderer)return;
 const c=create('div',null,'info-card');c.append(create('b','遠景を見渡す（軽量表示）'),create('p','遠い小さな形が重なる所を、観測点のまとまりとして表示できます。元の音、地図、観測点を減らしません。選択音と比較中の音は個別表示。座標図は全点表示です。','note'),panelButton(lodEnabled?'● 遠景群落をやめる':'遠景を群落にまとめる',()=>{switchLod(!lodEnabled);info.close();}));
 if(lodStats)c.append(create('div','この視点：個別 '+(lodStats.detail+lodStats.small)+' / 群落 '+lodStats.groups+' · 観測点 '+lodStats.visible),panelButton('今の群落一覧を見る',()=>openInfo('lod-list'),!lodStats.groupRows.length));
 target.append(c);
}
function renderLodList(){
 body.append(create('p','いま見えている遠景の群落。画面上の表示を整理しただけで、音の測定距離が近いという意味ではありません。'));
 if(!lodEnabled||!lodStats?.groupRows.length){body.append(create('p','この視点ではまとめられた群落がありません。','note'));return;}
 const list=create('details');list.open=true;list.append(create('summary',lodStats.groupRows.length+'群落'));
 for(const g of lodStats.groupRows)list.append(panelButton(g.count+'個の音 · '+(g.zone==='sky'?'上空':g.zone==='ground'?'大地':'境界'),()=>{lodGroup=g;openInfo('lod')}));
 body.append(list);makePointShelf(list,{placeholder:'群落の件数・領域で絞る'});
}
function renderLodGroup(){
 const g=lodGroup,sourceOrder=[...assets.keys()],choices=lodChoices(world,g).sort((a,b)=>{const na=worldById.get(a.id),nb=worldById.get(b.id);return sourceOrder.indexOf(na?.sourceHash)-sourceOrder.indexOf(nb?.sourceHash)||(na?.startFrame??0)-(nb?.startFrame??0)||String(a.id).localeCompare(String(b.id));});
 body.append(create('p','遠くに重なった '+(g?.count||0)+'個の観測。群落は描画の記号で、代表音を自動で選んだり再生することはありません。'));
 body.append(panelButton('群落一覧へ',()=>openInfo('lod-list')));
 if(!choices.length){body.append(create('p','この群落の観測を確認できません。現在の世界から選んでください。','note'));return;}
 const list=create('details');list.open=true;list.append(create('summary','この群落の全ての観測'));
 for(const row of choices){const n=worldById.get(row.id),available=!!(n?.valid&&!n.notComparable&&!hiddenSourceHashes.has(n.sourceHash));list.append(panelButton((srcOf(n)?.name||row.sourceName||'数値例')+' · '+selectedTime(n)+' · '+familyName(n),()=>{const current=worldById.get(row.id);if(!current?.valid||current.notComparable)return;info.close();selectNode(row.id,true);},!available));}
 body.append(list);makePointShelf(list);
}
function compilePastBase(p){
 const d=p.display;
 if(d.projectionVersion!==PROJECTION_VERSION||!appearanceRegistry.has(d.appearanceVersion)||!['walk','bird','map'].includes(d.view)||!['off','inside','outside'].includes(d.sphereMode)||!['garden','abstract'].includes(d.style)||!['coarse','detail'].includes(d.lens))throw Error('unsupported display');
 const rows=p.assets.flatMap(fragmentRecords),grains=p.assets.flatMap(grainsFor);
 const base=compileLayeredWorld(rows,{lens:d.lens,calibrationByDomain:d.calibrationByDomain,hiddenSourceHashes:d.hiddenSourceHashes,seed:177});
 let shortCals=d.shortCalibrationByScale,activeShort=null;
 for(const ms of [50,250]){
  const out=compileShortWorld(grains,{scaleMs:ms,lens:d.lens,calibrationByScale:shortCals,hiddenSourceHashes:d.hiddenSourceHashes,compileLayeredWorld,multiscaleDistance,seed:177});
  shortCals=out.calibrationByScale;if(ms===d.worldScale)activeShort=out.world;
 }
 let w;
 if(d.worldScale===1000){w=appearanceRegistry.get(d.appearanceVersion).attach(base.world,{allFragments:rows});annotateStructure(w,rows);attachMacroWorld(w,rows,p.assets);}
 else{w=attachGrainIntents(activeShort);}
 return {world:w,calibrationByDomain:base.calibrationByDomain,shortCalibrationByScale:shortCals};
}
function renderPastBase(result,canvas){
 const d=result.display,w=result.world,pipeline=d.worldScale===1000?appearanceRegistry.get(d.appearanceVersion):GRAIN_PIPELINE;
 const width=Math.max(240,Math.min(600,Math.round(canvas.getBoundingClientRect().width)||380)),height=Math.round(width*.75);
 const c=new THREE.PerspectiveCamera(64,width/height,.05,160);let pastTerrain=null,pastObjects=null;
 try{
  pastTerrain=pipeline.terrain(w,d.style);const pastSheets=r2Appearance(d.appearanceVersion)?buildM7R2RenderPlan(w,pastTerrain,d.style):x5Family(d.appearanceVersion)?buildM7X5RenderPlan(w,pastTerrain,d.style):d.appearanceVersion===M7_X3_APPEARANCE?buildM7SheetPlan(w,pastTerrain):null;
  if(d.sphereMode==='off'){
   const [pos,target]=d.view==='walk'?[[13,8.5,41],[0,3,0]]:d.view==='bird'?[[24,49,61],[0,2,0]]:[[44,27,49],[0,0,0]];
   c.position.set(...pos);c.lookAt(...target);c.updateProjectionMatrix();c.updateMatrixWorld(true);
   const r=createCpuRenderer(canvas);r.resize(width,height);r.render(w,pastTerrain,c,d.style,d.view,null,1,null,null,null,null,null,null,null,null,null,pastSheets);
  }else{
   c.fov=d.sphereMode==='outside'?49:70;
   const controls={lon:.42,lat:.18,heading:1.50,pitch:.42,zoom:1};
   sphereCameraPose(c,d.sphereMode,controls,pastTerrain);c.updateProjectionMatrix();c.updateMatrixWorld(true);
   pastObjects=pipeline.objects(w,pastTerrain,d.style);
   const r=createSphereCpuRenderer(canvas);r.resize(width,height);r.render(w,pastTerrain,c,d.style,d.sphereMode,null,1,pastObjects?.userData.positions,null,null,null,null,null,null,null,null,null,pastSheets);
  }
 }finally{dispose(pastObjects);dispose(pastTerrain)}
}
function mountPastWorld(){
 openHistoricalWorldPanel({
  loadVerifiedCore:()=>loadProject(storeOptions),readCoreSnapshot:readProjectRevision,
  implementationToken:HISTORICAL_IMPLEMENTATION_TOKEN,compile:compilePastBase,renderPreview:renderPastBase,
  enabled:()=>storageMode==='ready'&&!busy&&!metaBusy&&!demo&&assets.size>0,
  onReturn:()=>{if(info.open)info.close()}
 });
}
function mountPastWorldV2(){
 openHistoricalWorldV2Panel({
  loadVerifiedCore:()=>loadProject(storeOptions),readCoreSnapshot:readProjectRevision,
  readSidecarBinding:async()=>{const state=await getRevisionStore().read(),j=state.journal,core=await readProjectRevision();
   if(!j.revision)return historicalSidecarBinding(null);
   const last=j.records.at(-1)?.bundle.key;
   if(!last||last.sourceOrderToken!==await sourceOrderToken(core.assetOrder)||last.transformVersion!==revisionTransform(appearanceVersion)||last.observationToken!==(await recordingRevisionContext(revisionSnapshot())).observationToken)throw Error('sidecar-revision-unavailable');
   return historicalSidecarBinding(j);},
  implementationToken:HISTORICAL_IMPLEMENTATION_TOKEN,transformVersion:revisionTransform(appearanceVersion),compile:compilePastBase,renderPreview:renderPastBase,
  enabled:()=>storageMode==='ready'&&!busy&&!metaBusy&&!demo&&assets.size>0,
  onReturn:()=>{if(info.open)info.close()}
 });
}
function renderHistory(){
 body.append(renderRevisionJournal(),panelButton('新しい世界の記憶（v2）',mountPastWorldV2));
 body.append(panelButton('世界の記憶・過去の地図（従来版）',mountPastWorld));
 body.append(create('p','新しい録音が加わったとき、元の音の景色がどう変わったかを残す、世界の成長記録。元のWAV・音響の距離・校正・譜面とは別の記録です。'));
 body.append(create('p','元の音色定規で、追加日の観測を全録音層について比較します（非表示も含む）。異なる定規や造形・校正の違いは変化と混同せず、比較支持がなければ未確認。録音した日ではなく世界へ追加した日時です。50ms未満の残余はLevel台帳に保全し、形の年輪には含めません。','note'));
 if(storageMode!=='ready'){body.append(create('p','この端末では永続的な年輪の記録を開始できません。録音をしおりに保存する機能は別です。','note'));return;}
 if(coreMutationPending())body.append(create('p','最新の録音の年輪を確認中です。以下の記録は確認済みの過去の記録のみです。','note'));
 if(historyIssue)body.append(create('p',historyIssue,'note'));
 if(!historyRecord){body.append(panelButton('年輪の記録を確認',()=>void loadGrowthHistory(),historyBusy));return;}
 if(historyRecord.status==='uninitialized'){body.append(create('p','過去の録音を勝手に復元しません。今ある世界を基点に、これからの追加を記録できます。'));body.append(panelButton('ここから成長を記録する',()=>void startGrowthHistory(),coreMutationPending()||historyBusy||busy||metaBusy));return;}
 const h=historyRecord.history,bound=historyRecord.coreBinding;
 body.append(create('div','今の年輪：'+h.events.length+'件（録音追加） · 開始時の録音 '+h.baselineSources.length+'層','info-card'));
 if(!bound?.ok){body.append(create('p','現在の世界との対応を確認できません。元の年輪は保全し、現在の場所と対応づけません。','note'),panelButton('年輪の記録を手元に保存',exportGrowthHistory));return;}
 if(bound.state==='older-prefix')body.append(create('p','まだ年輪に残っていない録音 '+bound.missingSources+'層。欠落を過去の変化として作りません。','note'));
 if(h.omitted.events||h.omitted.evidence)body.append(create('p','容量上限により古い年輪 '+h.omitted.events+'件、詳細 '+h.omitted.evidence+'件を省略。元の世界は保持。','note'));
 body.append(panelButton('年輪の記録を手元に保存（別JSON）',exportGrowthHistory),create('p','年輪は世界のしおりとは別に保存します。録音順と保存版を照合する観察記録であり、別の世界との履歴の同一性を証明しません。JSON単体に原音・復元メッシュは含まれず、外部JSONの読み込みはありません。','note'));
 if(!h.events.length){body.append(create('p','これから新しい録音を加えると、ここに年輪が増えていくよ。'));return;}
 const groups=h.events.slice().reverse(),pages=Math.ceil(groups.length/8),page=Math.min(historyPage,pages-1);historyPage=page;
 for(const [i,g] of groups.slice(page*8,page*8+8).entries()){const el=create('details');el.open=i===0;const event=g.views[0],name=assets.get(event.sourceHash)?.name||'録音',day=new Date(event.recordedAt).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  el.append(create('summary',day+' · '+name));if(g.gapBefore)el.append(create('p','この年輪より前に、未記録の録音追加があります。','note'));
  for(const e of g.views){const t=create('div',null,'info-card history-event'),title=e.afterView.scaleMs===1000?'1秒の庭':e.afterView.scaleMs+'msの粒の庭',counts=e.counts;t.append(create('b',title),create('small','追加時の定規 '+(e.afterView.lens==='coarse'?'8帯域':'32帯域')+' · '+(appearanceRegistry.get(e.afterView.appearanceVersion)?.label||'粒の造形')),create('div','新しい姿 '+counts.added+' · 既存の変化 '+counts.changed+' · 比較不能 '+counts.unsupported+' · 未確認 '+counts.unknown));
    if(e.coverage!=='comparable-full-view')t.append(create('p','比較前の全景色がないため、以前の変化は評価していません。','note'));
    const rows=e.deltas.slice().sort((a,b)=>Number(b.status==='changed')-Number(a.status==='changed')||e.afterSources.indexOf(a.after.sourceHash)-e.afterSources.indexOf(b.after.sourceHash)||a.after.sourceSpan[0]-b.after.sourceSpan[0]||a.id.localeCompare(b.id)),show=rows.slice(0,6);for(const row of show)t.append(historyDeltaCard(row,e));
    if(rows.length>show.length){const details=create('details');details.append(create('summary','ほかの記録 '+(rows.length-show.length)+'件'));let built=false;details.ontoggle=()=>{if(details.open&&!built){built=true;const tail=rows.slice(6),list=create('div'),nav=create('div',null,'score-controls'),status=create('span'),prev=panelButton('前の24件',()=>{p--;draw()}),next=panelButton('次の24件',()=>{p++;draw()});let p=0;function draw(){list.replaceChildren(...tail.slice(p*24,(p+1)*24).map(row=>historyDeltaCard(row,e)));status.textContent=(p*24+1)+'–'+Math.min(tail.length,(p+1)*24)+' / '+tail.length;prev.disabled=p===0;next.disabled=(p+1)*24>=tail.length;}nav.append(prev,status,next);details.append(list,nav);draw();}};t.append(details);}
    if(e.unknown.length)t.append(create('p','未確認の例：'+e.unknown[0].reason.replace('comparison calibration changed','定規の校正が変わった').replace('prior view missing','以前の観測図がない').replace('later view missing; not deletion','後の観測図なし（削除ではない）'),'note'));
    if(e.omittedEvidence)t.append(create('p','詳細の上限で '+e.omittedEvidence+'件を省略。','note'));el.append(t);
  }body.append(el);
 }
 const nav=create('div',null,'score-controls');nav.append(panelButton('新しい年輪へ',()=>{historyPage--;openInfo('history')},page===0),create('span',(page+1)+' / '+pages),panelButton('古い年輪へ',()=>{historyPage++;openInfo('history')},page===pages-1));body.append(nav);
}
function currentGrowthWitnessView(ms=worldScale,hidden=hiddenSourceHashes){
 return witnessView({scaleMs:ms,lens,style,appearanceVersion:ms===1000?appearanceVersion:GRAIN_VISUAL_VERSION,projectionVersion:PROJECTION_VERSION,hiddenSources:[...hidden]});
}
function renderGrowth(){
 body.append(panelButton('成長の年輪を見る',()=>openInfo('history')));
 if(!growthRecord){body.append(create('p','録音を追加すると、育った場所がここに並びます。'));return}
 const vg=growthVisibility(growthRecord,world),ids=new Set(vg.ids),sourceNames=growthRecord.sources.map(h=>assets.get(h)?.name||'録音');
 const card=create('div',null,'info-card'),zones={ground:0,horizon:0,sky:0};
 for(const id of growthRecord.added){const n=worldById.get(id);if(n&&n.zone in zones)zones[n.zone]++}
 card.append(create('b','録音から育った場所'),create('p',sourceNames.join('・')),create('div','新しい景色 '+growthRecord.added.length+' · 姿・位置が変わった既存点 '+growthRecord.changed.length),create('div','表示中の追加：大地 '+zones.ground+' / 境界 '+zones.horizon+' / 空 '+zones.sky),create('div','比較不能 '+growthRecord.unsupported.length+' · 非表示の層 '+vg.hidden.length));body.append(card);
 renderGrowthWitness(body,growthRecord,{currentView:currentGrowthWitnessView(),onGuide:id=>guideTo(id),nameFor:h=>assets.get(h)?.name||'元録音'});
 body.append(create('p','球面の反対側にも景色があります。見たい場所を選んでね。','note'));
 const marks=create('label',null,'layer-toggle'),mc=document.createElement('input');mc.type='checkbox';mc.checked=growthMarks;mc.onchange=()=>{growthMarks=mc.checked};marks.append(mc,create('span','追加した場所の目印を固定表示'));body.append(marks);
 if(vg.ids.length){
   const list=create('div',null,'growth-list'),representative=[];
   const ordered=[...growthRecord.added,...growthRecord.changed].filter(id=>ids.has(id));
   const content=(id)=>{const n=worldById.get(id),title=legacyFamilyName(n)+' · '+(n.zone==='ground'?'大地':n.zone==='sky'?'空':'境界'),src=assets.get(n.sourceHash)?.name||n.sourceName||'録音';return [title,src+' '+selectedTime(n)+' · '+(growthRecord.added.includes(id)?'新しい景色':'姿・位置が変化')]};
   const zonesSeen=new Set(),familiesSeen=new Set();
   for(const id of ordered){const n=worldById.get(id);if(!zonesSeen.has(n.zone)){representative.push(id);zonesSeen.add(n.zone);familiesSeen.add(visualFamily(n.recipe))}}
   for(const id of ordered){const n=worldById.get(id);if(representative.length>=5)break;if(!representative.includes(id)&&!familiesSeen.has(visualFamily(n.recipe))){representative.push(id);familiesSeen.add(visualFamily(n.recipe))}}
   const row=id=>{const [title,sub]=content(id),b=panelButton(title,()=>guideTo(id));b.className='growth-item';b.append(create('small',sub));return b};
   body.append(create('h3','新しい景色へ'));for(const id of representative)list.append(row(id));body.append(list);
   if(sphereMode!=='off'&&representative.length){const garden=panelButton('最初の景色を庭で見る',()=>guideTo(representative[0],true));garden.className='soft-action';body.append(garden)}
   if(ordered.some(id=>!representative.includes(id))){const more=create('details'),summary=create('summary','すべての場所（'+ordered.length+'）'),all=create('div',null,'growth-list');more.append(summary);for(const id of ordered)all.append(row(id));more.append(all);body.append(more)}
 }
 if(vg.hidden.length){body.append(create('p','非表示の録音層にも追加記録があります。表示を戻すと探せます。','note'));body.append(panelButton('録音の層を確認',()=>openInfo('layers')))}
 if(growthBefore&&!unifiedNavigation)body.append(panelButton('もとの視点に戻る',()=>{info.close();restoreViewState()}));
 body.append(panelButton('今回の案内を閉じる',()=>{growthRecord=null;growthBefore=null;updateGrowthBadge();info.close()}));
}
function syncMicroAudio(){const b=$('microListen');if(b){b.textContent=microAudio?'短窓の再生を停止':'選んだ短窓の原音を聴く';b.disabled=!microSelected||captureAudioBlocked()}}
function cancelMicro(refresh=false){
 const job=microJob;microJob=null;microSerial++;if(job){job.abort?.abort();job.worker?.terminate();}
 if(microAudio){stopAudio();releaseClip();}
 if(refresh&&info.open&&panelKind==='micro')openInfo('micro');
}
function microCacheKey(n){return n?microObservationCacheKey(n,srcOf(n),'both'):null;}
function readMicroCache(n){
 const key=microCacheKey(n);if(key===null)return null;
 const result=microCache.get(key);if(!result)return null;
 // The key binds source/span/scale/version/domain; use the existing strict
 // source check as an additional guard, then refresh the 20-entry LRU.
 try{verifyMicroResult(srcOf(n),n,result)}catch{microCache.delete(key);return null;}
 microCache.delete(key);microCache.set(key,result);return result;
}
function microStatus(s,ratio=null){const el=$('microStatus'),bar=$('microProgress');if(el)el.textContent=s;if(bar){bar.hidden=ratio===null;bar.value=ratio===null?0:ratio;}}
async function startMicro(){
 const parent=selected,asset=srcOf(parent);if(!parent||!asset||busy||metaBusy||storageMode==='archive')return;
 const key=microCacheKey(parent);if(key===null){microError='元録音の1秒と短窓の観測条件を確認できません。';if(info.open&&panelKind==='micro')openInfo('micro');return;}if(readMicroCache(parent)||microJob?.key===key)return;
 cancelMicro(false);microError=null;
 const job={key,id:'micro-'+(++microSerial),abort:new AbortController(),worker:null};microJob=job;
 const progress=(n,d)=>{if(microJob===job)microStatus('元録音を照合し、短い窓を観測しています '+(d?.done??0)+' / '+(d?.total??24),clamp(n,0,1));};
 microStatus('元録音のSHA-256とサンプル情報を確認しています…',0);
 try{
  const source=asset.file;if(microJob!==job)return;
  const a=asset.analysis,analysis={hash:a.hash,sampleRate:a.sampleRate,channels:a.channels,frameCount:a.frameCount,layout:a.layout};
  const range={startFrame:parent.startFrame,endFrame:parent.endFrame},scales=[50,250];
  let result;
  if(typeof Worker!=='undefined')try{job.worker=new Worker('./multiscale-worker.mjs',{type:'module'})}catch{}
  if(job.worker){
   result=await workerRequest(job.worker,{type:'start',jobId:job.id,source,analysis,scales,range},{signal:job.abort.signal,accept:m=>m?.jobId===job.id&&microJob===job,decode:m=>m.type==='progress'?{kind:'progress',progress:m.progress,detail:m.detail}:m.type==='result'?{kind:'result',value:m.result}:{kind:'error',error:m.error},onProgress:m=>progress(m.progress,m.detail)}).promise;
  }else result=await analyzeMultiscaleBlob(source,{analysis,scales,range,onProgress:progress,signal:job.abort.signal});
  if(microJob!==job||selected?.id!==parent.id||microCacheKey(selected)!==key||srcOf(selected)!==asset)return;
  verifyMicroResult(asset,parent,result);microCache.set(key,result);while(microCache.size>MAX_MICRO_CACHE)microCache.delete(microCache.keys().next().value);
  microJob=null;if(info.open&&panelKind==='micro')openInfo('micro');
 }catch(e){if(microJob===job){microJob=null;microError=e.message||'観測に失敗しました。';if(info.open&&panelKind==='micro')openInfo('micro')}}
 finally{job.worker?.terminate();if(microJob===job)microJob=null;}
}
function microRank(){
 const box=$('microRankResults');if(!box)return;box.replaceChildren();
 if(!microSelected||!selected){box.append(create('p','短い葉を選ぶと、同じ時間幅の観測同士の近さを調べられます。'));syncMicroAudio();return}
 const result=readMicroCache(selected),rows=result?.scales?.[microSelected.scaleMs]?.observations||[];
 const matches=[];let missing=0;
 for(const x of rows){if(x.id===microSelected.id)continue;const d=multiscaleDistance(microSelected,x,microRankLens);if(d===null||!Number.isFinite(d))missing++;else matches.push({x,d})}
 matches.sort((a,b)=>a.d-b.d||a.x.startFrame-b.x.startFrame);
 box.append(create('b','同じ '+microSelected.scaleMs+'ms 内の距離順位'),create('p','比較可能 '+matches.length+' · 未定義／比較不能 '+missing+'。異なる尺度の距離は混合しません。','note'));
 for(const {x,d} of matches.slice(0,4)){const off=Math.round(1000*(x.startFrame-selected.startFrame)/result.sourceRate),b=panelButton(off+'ms · 距離 '+d.toFixed(4),()=>microView?.select(x.id));b.className='soft-action';box.append(b)}
 syncMicroAudio();
}
async function playMicroSelection(){
 if(captureAudioBlocked())return;
 if(microAudio){stopAudio();releaseClip();return}
 const parent=selected,asset=srcOf(parent),result=readMicroCache(parent),child=microSelected;
 if(!parent||!asset||!result||!child)return;
 stopScore();stopAudio();releaseClip();const token=++playToken;pendingPlay=true;microAudio=true;syncMicroAudio();
 try{clipUrl=URL.createObjectURL(makeMicroExcerpt(asset,parent,result,child.id));audio.src=clipUrl;audioStartTask=boundedPlay(audio);await audioStartTask.promise;if(token!==playToken)return;audioStartTask=null;pendingPlay=false;playing=true;syncMicroAudio();}
 catch(e){if(token===playToken){stopAudio();releaseClip();toast(e.message||'短窓の試聴ができませんでした。')}}
}
function closeMicroWorld(){
 microWorldState=null;microWorldLayer.userData.clear();m6MicroSurfaceLayer.userData.clear();m6MicroCpuAtlas=null;$('microOverlayOff').hidden=true;
}
function projectMicroWorld(){
 const n=selected,result=readMicroCache(n);if(!n||!result||n.notComparable||!n.valid||n.visualUnsupported){toast('この音には現在の地図上の表示地点がありません。');return}
 try{
   // The microscope model is the authority; no text/DOM-label inference or
   // lingering prior child can choose a different scale.
   const scale=microView?.activeScale;if(![50,250].includes(scale))throw Error('短窓の尺度を選び直してね。');
   const model=buildMicroModel(result,n.id,scale),m6=m6Family(appearanceVersion)&&worldScale===1000&&!!visualRecipe(n)?.m6;
   const morphology=m6?buildM6MicroMorphology(model,{parentId:n.id}):null;
   // Replace, never merge, the active parent or time scale. Map and old
   // appearance use the established local-time microscope, not mesh overlays.
   closeMicroWorld();microWorldState={enabled:true,model,morphology,selectedId:n.id};
   visitNode(n);$('microOverlayOff').textContent=scale+'msの観測を閉じる';$('microOverlayOff').hidden=false;info.close();frameGovernor.invalidate();toast(m6&&(sphereMode!=='off'||view!=='map')?scale+'msの短窓 '+morphology.zoneCount+'区画を個体の表面に映しました。形・位置・距離は変えません。':scale+'msの時間順の小さな葉を映しました。位置や距離は元の地図のままです。');
 }catch(e){toast(e.message||'この短窓を世界に映せませんでした。')}
}
function m6MicroSurfaceEnabled(state){return !!(state?.morphology&&m6Family(appearanceVersion)&&worldScale===1000&&selected?.id===state.selectedId&&selected?.valid&&!selected.notComparable&&!selected.visualUnsupported&&(sphereMode!=='off'||view!=='map'));}
function m6MicroCpuVisible(p){
 if(!growthFrontVisible(p,camera,sphereMode,34))return false;
 if(sphereMode==='off')return growthTerrainVisible(p,camera,terrain);
 if(sphereMode!=='inside')return true;
 const H=terrain?.userData?.heightAt,S=terrain?.userData?.supportAt;if(!H||!S)return false;
 // Follow the supported radial surface; flat height is not globe altitude.
 for(let i=1;i<=18;i++){
  const q=camera.position.clone().lerp(p,i/19),r=q.length();if(r<1e-5)continue;
  const x=Math.atan2(q.x,q.z)/Math.PI*MAP_EXTENT,z=Math.asin(clamp(q.y/r,-1,1))/(Math.PI/2)*MAP_EXTENT;
  if(S(x,z)>.008&&r>34-H(x,z)*.80+.30)return false;
 }
 return true;
}
function drawM6MicroCpu(state){
 const m=state?.morphology;if(!m||!objects)return;
 const flat=objects;
 if(m6MicroCpuAtlas?.m!==m||m6MicroCpuAtlas?.flat!==flat){
  const faces=collectM6MicroFaces(flat,m.parentId);
  m6MicroCpuAtlas={m,flat,plan:planM6MicroSurface(m,faces)};
 }
 const transform=sphereMode==='off'?null:m6MicroWorldriumLayout({nodes:[selected]},terrain,flat.userData.positions).transforms.get(m.parentId);
 if(sphereMode!=='off'&&!transform)return;
 const w=canvas.clientWidth,h=canvas.clientHeight,ctx=cpuLayer.getContext('2d');
 const project=p=>{const d=-p.clone().applyMatrix4(camera.matrixWorldInverse).z;if(d<=Math.max(camera.near,.08)||d>=camera.far)return null;const q=p.clone().project(camera);if(![q.x,q.y,q.z].every(Number.isFinite)||q.z< -1||q.z>1||Math.abs(q.x)>1||Math.abs(q.y)>1)return null;return {x:(q.x*.5+.5)*w,y:(.5-q.y*.5)*h};};
 const faceVisibility=v=>{const normal=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));return normal.dot(camera.position.clone().sub(v[0]))>1e-10;};
 ctx.save();try{drawM6MicroSurface2D(ctx,m6MicroCpuAtlas.plan,{phase,transform,project,visibility:m6MicroCpuVisible,faceVisibility});}finally{ctx.restore();}
}
function renderMicro(){
 const n=selected,a=srcOf(n);if(!n||!a){body.append(create('p','実録音の1秒のかけらを先に選ぶと、短い時間の世界をひらけます。'));return}
 const head=create('div',null,'info-card');head.append(create('b',a.name),create('p',fmtTime(n.start)+'–'+fmtTime(n.end)+' · 元の1秒の中を50msと250msの別の定規で観測。一時的に展開し、元録音・地図は変えません。'));body.append(head);
 const result=readMicroCache(n);
 if(result){
  const m6=m6Family(appearanceVersion)&&worldScale===1000&&!!visualRecipe(n)?.m6;
  body.append(panelButton(m6?'選んだ短窓の表面を映す':'短い時間の葉を世界に映す',projectMicroWorld,n.notComparable||!n.valid||n.visualUnsupported));
  if(m6)body.append(create('p','250msは4区画、50msは20区画。元の1秒の個体の実際の面に、葉脈・粒・刻みを一つの尺度で映します。時間を進めると観測が完了した模様だけ現れます。地図表示では時間の葉の時計になります。CPU軽量表示は面の投影近似です。','note'));
  const target=create('div');body.append(target);microSelected=null;
  microView=mountMicroVisual(target,{onSelect(child){if(microAudio){stopAudio();releaseClip()}microSelected=child;microRank();}});
  const panel=create('div',null,'micro-result'),label=create('label','短い音を比べる定規','compare-label'),select=create('select');
  select.id='microRankLens';select.setAttribute('aria-label','短窓の比較定規');
  for(const [value,name] of [['texture-detail','質感（32帯域）'],['texture-coarse','質感（8帯域）'],['shape-envelope','包絡の形'],['motion-tv','帯域変動の大きさ']]){const o=create('option',name);o.value=value;o.selected=value===microRankLens;select.append(o)}
  select.onchange=()=>{microRankLens=select.value;microRank()};label.append(select);panel.append(label);
  const rows=create('div');rows.id='microRankResults';panel.append(rows);body.append(panel);
  body.append(panelButton('選んだ短窓の原音を聴く',playMicroSelection,true,'microListen'));
  body.append(create('p','再生は選択した元録音の正確なサンプル範囲のみ。ここでは音を生成・加工したり、譜面を変更したりしません。','note'));
  microView.update(result,n.id);return;
 }
 const status=create('p',microError||'短い音の観測の準備をしています。');status.id='microStatus';status.setAttribute('role','status');body.append(status);
 const bar=create('progress');bar.id='microProgress';bar.className='micro-progress';bar.max=1;bar.value=0;bar.hidden=!!microError;body.append(bar);
 if(microError)body.append(panelButton('もう一度観測',()=>{microError=null;openInfo('micro');}));
 else{body.append(panelButton('中断して閉じる',()=>{cancelMicro(false);info.close()}));void startMicro();}
}
function renderAppearance(){
 body.append(create('p','混ざり合う世界では、森・雪・光・水辺が同じ場所で混ざります。既存の音に新しい関係が加わると、個体の姿や土地の混成も変わります。選んだ造形版はしおりに記録されます。旧造形にはいつでも戻れます。録音・測定距離・座標・譜面は変えません。'));
 for(const [version,d] of [...appearanceRegistry].reverse()){
  const c=create('div',null,'info-card appearance-card');c.append(create('b',d.label),create('p',d.detail));if(version===appearanceVersion)appendM7ProofNotice(c);if(x5Family(version)&&version===appearanceVersion&&m7SheetPlan?.x5Version)c.append(create('p','確認された構造：'+(x5KindsDetail(m7SheetPlan)||'なし')+'（観測完了時。条件外 '+m7SheetPlan.rejected.length+'）','note'));if((version===M7_R1_APPEARANCE||r2Appearance(version))&&version===appearanceVersion&&m7SheetPlan?.stats?.r1Transitions)c.append(create('p',r1TransitionDetail(m7SheetPlan),'note'));if(r2Appearance(version)&&version===appearanceVersion&&r2EvidencePlan?.stats?.r2Regional)c.append(create('p',r2RegionalDetail(r2EvidencePlan)+r2CountDetail(r2EvidencePlan),'note'));
  const button=panelButton(version===appearanceVersion?'現在の造形':'この造形で見る',()=>changeAppearance(version),version===appearanceVersion||busy||metaBusy||storageMode==='archive'||storageMode==='blocked');
  if(version===appearanceVersion)button.className='soft-action';c.append(button);body.append(c);
 }
 const sample=create('details'),summary=create('summary','紙の海の造形標本（仮想数値）'),img=document.createElement('img');img.src='./paper-sea-forms.png';img.alt='10種類の新しい紙細工風造形の数値標本';img.loading='lazy';img.className='specimen-sheet';sample.append(summary,create('p','仮想数値を使った造形の標本です。実在の音源や生き物の分類ではありません。','note'),img);body.append(sample);
 const crown=create('details'),caption=create('summary','花冠の造形標本（仮想数値）'),pic=document.createElement('img');
 pic.src='./swirl-comparison.png';pic.alt='同じ仮想観測値から、ひらく葉・一巻き花・柔らかな層花へ変わる形の比較';pic.loading='lazy';pic.className='specimen-sheet';
 crown.append(caption,create('p','同じ仮想観測値の旧・新造形を比較しています。全ての音が花になるわけではありません。実際の観測条件で該当した音だけが花冠を持ちます。','note'),pic);body.append(crown);
}
function closeContradiction(){contradictionView=null;$('contradictionCanvas').hidden=true;$('contradictionOff').hidden=true;frameGovernor.invalidate();}
function drawContradictionView(){if(!contradictionView)return;drawContradiction($('contradictionCanvas'),contradictionView,id=>{const n=worldById.get(id);if(!n)return null;const p=renderer?getPos(n):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(id);if(!p||!growthFrontVisible(p,camera,sphereMode,34)||sphereMode==='off'&&view!=='map'&&!growthTerrainVisible(p,camera,terrain))return null;return selectedScreenAnchor(id);},canvas.clientWidth,canvas.clientHeight,devicePixelRatio);}
function renderContradictions(){
 body.append(create('p','同じ音Xに対し、二つの独立した観測が、AとBのどちらを近い順に選ぶか。両方の観測が成立した候補だけを比べます。'),
 create('p','各定規の事前に定めた工学的な差の幅を越え、順位が反転した三点を示します。知覚で校正された閾値や、音そのものの矛盾・遠近・音源分類ではありません。','note'));
 if(!selected||worldScale!==1000||placementLens||demo){body.append(create('p','元の1秒地図で実録音のかけらを選んでね。数値の庭、別尺度、別配置では原支持を確認できないため表示しません。'),panelButton('観測室へ',()=>openInfo('inspect')));return;}
 const anchor=selected;const describe=n=>n?(srcOf(n)?.name||n.sourceName||'元録音')+' '+selectedTime(n):'観測なし';
 body.append(create('b','X：'+describe(anchor)));
 const inputs=create('div',null,'contradiction-fields');
 const choices=[['A',contradictionA],['B',contradictionB]];
 const selects=[];
 for(const [i,[label,value]] of choices.entries()){const wrap=create('label','定規 '+label,'compare-label'),sel=create('select');sel.setAttribute('aria-label','反転比較の定規 '+label);
  for(const d of CONTRADICTION_LENSES){const o=create('option',d.label);o.value=d.id;o.selected=d.id===value;sel.append(o)}wrap.append(sel);inputs.append(wrap);selects.push(sel);}
 const actions=create('div',null,'score-controls'),results=create('div'),run=panelButton('二つの定規を照合',()=>{if(selects[0].value===selects[1].value)return;contradictionA=selects[0].value;contradictionB=selects[1].value;closeContradiction();results.replaceChildren();
   let report;try{report=compareObserverContradictions(placementRows(fragments),anchor.id,{lensA:contradictionA,lensB:contradictionB,hiddenSourceHashes:[...hiddenSourceHashes],limit:12,structureVector});}
   catch(e){results.append(create('p','照合できませんでした。'+e.message,'note'));return;}
   const c=report.candidateCounts,t=report.counts,summary=create('div',null,'info-card');summary.append(create('b','同じ条件で比べられる候補 '+c.jointlySupported+'件 / '+c.requested+'件'),create('div','支持不足 '+c.excluded+'件、表示中の比較可能 '+c.visibleJointlySupported+'件'),create('div','全 '+t.tested+'組：順位反転候補 '+t.reversals+'（表示可能 '+t.visibleReversals+'）'),create('div','同順位 '+t.ties+' / 差の幅以内 '+t.withinMargin+' / 同順位方向 '+t.sameOrder));results.append(summary);
   if(!report.triplets.length){results.append(create('p','表示できる順位反転候補はありません。未測定や非表示は、遠いという意味ではありません。','note'));return;}
   for(const [j,w] of report.triplets.entries()){const card=create('div',null,'info-card reversal-witness'),na=worldById.get(w.aId),nb=worldById.get(w.bId);
    card.append(create('b','反転候補 '+(j+1)),create('div','A：'+describe(na)),create('div','B：'+describe(nb)));
    const table=create('div',null,'reversal-columns');
    for(const [i,d] of w.comparisons.entries()){const lens=report.lenses[i],col=create('div',null,'reversal-column');col.style.borderColor=CONTRAST_COLORS[i];
      col.append(create('b',lens.label),create('div','X→A '+d.anchorToA.toFixed(4)+'（'+d.rankA+'位）'),create('div','X→B '+d.anchorToB.toFixed(4)+'（'+d.rankB+'位）'),create('div','差 '+d.delta.toFixed(4)+' / 幅 '+d.margin.toFixed(3)),create('p','順位上は '+(d.preferredId===w.aId?'A':'B')+' が先','note'));table.append(col);}
    const show=(mapMode=false)=>{if(mapMode){setSphereMode('off');preset('map');}contradictionView=w;$('contradictionCanvas').hidden=false;$('contradictionOff').hidden=false;frameGovernor.invalidate();info.close();toast('橙・青の線は別々の順位。音響関係や道ではありません。');};
    card.append(table,panelButton('この反転を世界に映す',()=>show(false),!na||!nb||!worldById.has(anchor.id)),panelButton('座標図で反転を映す',()=>show(true),!na||!nb||!worldById.has(anchor.id)));results.append(card);
   }
   results.append(create('p','全記録で順位を計算し、非表示の層は候補数には残します。橙と青は定規ごとの選択を示すだけ。距離の閾値や地理的な道ではありません。','note'));
 });
 const update=()=>{run.disabled=selects[0].value===selects[1].value||busy||metaBusy;};for(const sel of selects)sel.onchange=()=>{update();results.replaceChildren();};update();
 actions.append(run,panelButton('世界へ戻る',()=>info.close()));body.append(inputs,actions,results);
}
function renderCompare(){
 body.append(panelButton('音のつながりを辿る',()=>openInfo('traversal')));
 if(placementLens){renderPlacement();return;}
 body.append(panelButton('観測の配置そのものを変える',()=>openInfo('placement'),worldScale!==1000),panelButton('二つの定規の違いを見る',()=>openInfo('contradictions'),worldScale!==1000));
 const card=create('div',null,'info-card');card.append(create('b','音の見方を変える'),create('p','花や雲、地層の位置はTexture（音色）の地図。ここでは別の観測器で音を測り直し、同じ地図の上に距離順位を表示します。'));
 const label=create('label','比較する定規','compare-label'),select=create('select');select.id='compareLens';select.setAttribute('aria-label','比較する定規');
 const options=[{id:'texture',label:'音色（元の地図）'},...(worldScale===1000?COMPARISON_LENSES:SHORT_COMPARISONS)];
 for(const x of options){const op=create('option',x.label);op.value=x.id;op.selected=comparisonLens===x.id;select.append(op)}
 select.onchange=()=>{comparisonLens=select.value;refreshSelectionMarkers();updateProjectBadge();openInfo('compare')};
 label.append(select);card.append(label);body.append(card);
 if(!selected){body.append(create('p','まず世界のひとつの音を選んでね。世界でタップするか、観測室から選べます。'));body.append(panelButton('観測室で音を選ぶ',()=>openInfo('inspect')));return}
 const head=create('div',null,'info-card'),source=srcOf(selected)?.name||selected.sourceName||'数値例';
 head.append(create('b','比較の中心：'+familyName(selected)),create('p',source+' · '+selectedTime(selected)));body.append(head);
 if(comparisonLens==='texture'){
  body.append(create('p','元の音色レンズによる閾値内の関係。異なる比較条件の領域は結びません。'));
  for(const e of selected.neighborDistances?.slice(0,8)||[]){const n=worldById.get(e.id);if(n){const b=panelButton((srcOf(n)?.name||'数値例')+' '+fmtTime(n.start)+' · '+e.d.toFixed(4),()=>{info.close();selectNode(n.id,true)});b.className='soft-action';body.append(b)}}
  if(!selected.neighborDistances?.length)body.append(create('p','現在の閾値内には表示中の近い音がありません。','note'));return;
 }
 const def=comparisonDefinition(),r=comparisonResult;
 body.append(create('p','離散的な「近い／遠い」の閾値はまだ定めていません。琥珀の線は独立した比較での上位順位であり、元の関係グラフではありません。','note'));
 if(!r?.anchorAvailable){body.append(create('p','中心の音には、この定規に必要な完全支持の観測がありません。未測定・比較不能は距離ゼロや無限遠に置き換えません。','note'));return}
 const summary=create('div',null,'info-card');summary.append(create('b',def.label),create('div','比較可能 '+r.comparableCount+' ・ 表示中 '+r.visibleComparableCount+' ・ 比較不能 '+r.excludedCount),create('div','単位 '+def.units+' ・ 値域 '+def.range));body.append(summary);
 if(!r.visible.length){body.append(create('p','同じ条件で比較できる表示中の音がありません。','note'));return;}
 const list=create('div',null,'growth-list');
 for(const row of r.visible){const n=worldById.get(row.id);if(!n)continue;const name=srcOf(n)?.name||n.sourceName||'録音',rank='全記録 '+row.rank+'位',b=panelButton(rank+' · 距離 '+row.distance.toFixed(4),()=>{info.close();selectNode(n.id,!n.notComparable&&n.valid)});b.className='growth-item compare-row';b.append(create('small',name+' '+selectedTime(n)+(n.notComparable?' · 音色座標は未定義':'')));list.append(b)}
 body.append(list);body.append(create('p','非表示の録音も全記録の順位計算に含めています。表示の変更は測定値や順位を変えません。','note'));
}
let experimentGardenPanel=null,livingBranchPanel=null;
function renderLivingBranch(){
 livingBranchPanel=mountLivingBranchPanel(body,{loadVerifiedCore:()=>loadProject(storeOptions),readCoreSnapshot:readProjectRevision,allow:()=>!locked()&&!captureLive()&&storageMode==='ready'&&worldScale===1000&&!placementLens,onBack:()=>openInfo('experiment-garden'),notify:toast});
}
function renderExperimentGarden(){
 body.append(panelButton('Living表示枝：育ち方を保存・閲覧',()=>openInfo('living-branch')));

 if(demo||worldScale!==1000||placementLens||!world){body.append(create('p','元の1秒音色地図の実録音から開いてね。'));return;}
 experimentGardenPanel=mountExperimentGarden(body,{world,anchorId:selected?.id,currentWorld:()=>world,onBack:()=>openInfo('inspect')});
}
// M9.8 world guide: hands over references the page already holds, for reading only.
// Opening, refreshing or closing it changes no point, camera, selection or audio.
function guideRows(){return worldScale===1000?fragments:shortData.filter(n=>n.scaleMs===worldScale);}
function guideState(){
 const structures=x5Family(appearanceVersion)&&worldScale===1000,plan=r2Appearance(appearanceVersion)?r2EvidencePlan:m7CachedPlan;
 return {pending:busy||metaBusy||storageMode==='checking'?'working':null,structures,plan,
  proof:!structures?'not-applicable':m7SheetJob?'pending':m7SheetIssue?'failed':plan?'ready':'unknown',journalPending:coreMutationPending()||revisionLoading};
}
function guideSnapshot(){
 const g=guideState(),n=selected;
 return {pending:g.pending,storageMode,demo,revision:projectRevision,scaleMs:worldScale,lens,placement:placementLens?placementLabel(placementLens):null,
  appearanceVersion,appearanceLabel:appearanceRegistry.get(appearanceVersion)?.label??null,m6:m6Family(appearanceVersion),m7:m7Family(appearanceVersion),structures:g.structures,
  world,allNodes:guideRows(),recordings:assets.size,hiddenSources:[...hiddenSourceHashes],selectedId:n?.id??null,recipeOf:visualRecipe,familyName,
  formPlan:g.plan,proof:g.proof,synth:g.pending?null:soundmapPlan(),stereoMeasured:stereoCache.size,canListen:!!srcOf(n)&&!captureLive(),listenReason:captureLive()?'capturing':demo||n?.numericOnly?'sample':srcOf(n)?null:'source-missing',rateOf:x=>assets.get(x?.sourceHash)?.analysis?.sampleRate??null,
  journal:revisionJournal,journalIssue:revisionIssue,journalPending:g.journalPending,transformVersion:revisionTransform(appearanceVersion),growth:growthRecord,growthView:growthRecord?currentGrowthWitnessView():null};
}
function guideKey(){const g=guideState();return [projectRevision,world,worldScale,lens,placementLens,appearanceVersion,style,hiddenSourceHashes,selected?.id??null,g.pending,g.plan,g.proof,storageMode,demo,revisionJournal,revisionIssue,g.journalPending,growthRecord,stereoCache.size,assets.size,captureLive()];}
function guideData(){const evidence=collectGuideEvidence(guideSnapshot());return {evidence,words:narrateGuide(evidence)};}
function refreshGuide(){
 if(!guidePanel)return;const key=guideKey();if(guideKeyNow&&key.every((v,i)=>Object.is(v,guideKeyNow[i])))return;
 guideKeyNow=key;guidePanel.update(guideData());
}
function openGuide(tab='world'){guideTab=tab;openInfo('guide',true);}
function renderGuide(){
 guideKeyNow=guideKey();
 guidePanel=mountWorldGuide(body,{state:guideData(),tab:guideTab,opened:guideOpened,context:()=>({order:[...assets.keys()],nodes:guideRows()}),on:{
  tab:t=>{guideTab=t;},scrollTop:()=>{info.scrollTop=0;body.scrollTop=0;},close:()=>info.close(),
  select:id=>{selectNode(id);guidePanel?.show('form');},visit:id=>{info.close();selectNode(id,true);},
  listen:()=>{if((playing||pendingPlay)&&playingSelectionId===selected?.id){stopAudio();releaseClip();}else void playSelection();},quiet:()=>{stopAudio();releaseClip();},macro:()=>openInfo('macro',true),stereo:()=>openInfo('stereo',true),
  add:()=>openInfo('add-sound',true),layers:()=>openInfo('layers',true),scale:()=>openInfo('grain',true),inspect:()=>openInfo('inspect',true),example:()=>{toggleNumericExample();openGuide('world');},
  history:()=>{historyPage=0;openInfo('history',true);void loadGrowthHistory();},copy:text=>navigator.clipboard.writeText(text),
  download:(blob,name)=>{const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);}}});
 guidePanel.playing(playing||pendingPlay,playingSelectionId);
}
function openInfo(kind,fromUser=false){
 if(rootRecorder?.api.active()&&kind!=='import-recovery'){toast('録音中。停止してから詳細を開いてね。');return;}
 if(kind!=='m12-details')rootRecorder?.collapse();
 if(panelKind==='m12-guide'||panelKind==='m12-score')releaseRootM12Audio();if(panelKind==='m12-backup')releaseRootM12Export();
 if(typeof pauseAutoStroll==='function')pauseAutoStroll();
 if(inlineCaptureActive()){toast('録音中は停止ボタンから録音を終えてね。');return;}
 if(panelKind==='live-inline')inlineCapture?.closePreparation();
 if(panelKind==='capture'&&kind!=='capture'&&typeof cancelShortPreparation==='function')cancelShortPreparation();
 if(kind!=='import-recovery'&&pendingImport)pendingImport.leaveArmedAt=null;
 const panelToken=!rootSceneHost?.active()&&(fromUser||explicitPanelNav>0)&&(!info.open||panelKind!==kind)?beginViewMove('panel'):null;let panelSucceeded=false;try{
 menuCoordinator.closeAll();keys.clear();pressed.clear();m8PanelToken++;
 if(panelKind==='m8-ear'&&kind!=='m8-ear')stopM8Ear();
 if(kind==='compare'&&m8View.active){m8Close();refreshSelectionMarkers();}
 if(captureDiagnosticsPanel){captureDiagnosticsPanel.destroy();captureDiagnosticsPanel=null;}
 if(panelKind==='world-listening')stopWorldListening();
 if(livingBranchPanel){livingBranchPanel.destroy();livingBranchPanel=null;}
 if(experimentGardenPanel){experimentGardenPanel.destroy();experimentGardenPanel=null;}
 if(realVisitPanel){realVisitPanel.destroy();realVisitPanel=null;}
 if(panelKind==='whole-short'&&kind!=='whole-short')cancelWholeShort();
 if(kind!=='macro')longMacroOpen=false;
 const resetScroll=!info.open||panelKind!==kind;
 if(panelKind==='capture'&&kind!=='capture'&&captureLive()){requestCloseInfo();return;}if(kind!=='capture'){captureDiscardArmed=false;capturePrimaryUI=null;}if(panelKind==='reobserve'&&kind!=='reobserve')cancelReobserve();
 if(commonObserverPanel){commonObserverPanel.destroy();commonObserverPanel=null;}
 if(observerProbePanel){observerProbePanel.destroy();observerProbePanel=null;}
 if(traversalPanel){traversalPanel.destroy();traversalPanel=null;}if(notesPanelEditor){notesPanelEditor.destroy();notesPanelEditor=null;}if(panelKind==='micro'&&kind!=='micro')cancelMicro(false);if(microView){microView.destroy();microView=null;}closeListeningExport();panelKind=kind;if(guidePanel){guidePanel.destroy();guidePanel=null;}$('infoTitle').textContent=kind==='m12-details'?'詳細観測・設定':kind==='m12-appearance'?'世界の造形｜音の観測世界':kind==='m12-listen'?'世界を聴く｜音の観測世界':kind==='m12-score'?'原音の譜面｜音の観測世界':kind==='m12-layers'?'録音の層｜音の観測世界':kind==='m12-backup'?'世界のしおり｜音の観測世界':kind==='m12-guide'?'ワールドガイド｜音の観測世界':kind==='guide'?'ワールドガイド':kind==='m8-details'?'似ている音の記録':kind==='m8-path'?'道を譜面に':kind==='m8-ear'?'耳で比べる':kind==='m8-bridge'?'育つ橋':kind==='m8-grains'?'時間の粒':kind==='traversal'?'音のつながりを辿る':kind==='roots'?'関係の根と周期候補の節':kind==='contradictions'?'二つの定規の違い':kind==='common-observer'?'共通帯域・直接観測':kind==='observer-probe'?'元音の追加観測':kind==='living-branch'?'Living表示枝':kind==='experiment-garden'?'育て方の実験庭':kind==='reobserve'?'元音の再観測':kind==='recipe'?'この音の景色':kind==='worldview-points'?'重なる観測点':kind==='scenery'?'景色のしおり':kind==='help'?'世界の歩き方':kind==='layers'?'録音の層':kind==='add-sound'?'音を追加':kind==='capture'?'その場で音を録る':kind==='live-inline'?'歩きながら音を録る':kind==='import-recovery'?'録音の保存確認':kind==='score'?'世界の譜面':kind==='world-listening'?'世界を聴く':kind==='growth'?'どこが育った？':kind==='history'?'成長の年輪':kind==='lod'?'群落の音':kind==='lod-list'?'遠景の群落':kind==='backup'?'世界のしおり':kind==='compare'?'音の定規':kind==='appearance'?'世界の造形':kind==='micro'?'音の顕微鏡':kind==='whole-short'?'録音全体の短い音':kind==='grain'?'粒の庭':kind==='macro'?'時間の地層と樹冠':kind==='clusters'?'同じ場所に重なる音':kind==='real-visits'?'実訪問の確認':kind==='notes'?'録音のメモ帳':kind==='stereo'?'左右の音を観測':kind==='placement'||kind==='inspect'&&placementLens?'別の観測地図':'観測室';body.replaceChildren();
 if(kind==='m12-details')renderRootM12Details();else if(kind==='m12-appearance')renderRootM12Appearance();else if(kind==='m12-listen')renderRootM12Listening();else if(kind==='m12-score')renderRootM12Score();else if(kind==='m12-layers')renderRootM12Layers();else if(kind==='m12-backup')renderRootM12Backup();else if(kind==='m12-guide')renderRootM12Guide();else if(kind==='guide')renderGuide();else if(kind==='m8-details')renderM8Details();else if(kind==='m8-path')renderM8Path();else if(kind==='m8-ear')renderM8Ear();else if(kind==='m8-bridge')renderM8Bridge();else if(kind==='m8-grains')renderM8Grains();else if(kind==='whole-short')renderWholeShortPanel();else if(kind==='traversal')renderTraversal();else if(kind==='roots')renderRoots();else if(kind==='contradictions')renderContradictions();else if(kind==='common-observer')renderCommonObserver();else if(kind==='observer-probe')renderObserverProbe();else if(kind==='living-branch')renderLivingBranch();else if(kind==='experiment-garden')renderExperimentGarden();else if(kind==='reobserve')renderReobserve();else if(kind==='worldview-points')renderWorldviewHits();else if(kind==='recipe'){
  if(!selected)body.append(create('p','景色に触れて一つの音を選んでね。'));
  else if(worldScale!==1000||selected.shortOnly)renderGrains();
  else {body.append(panelButton('この形の理由を、やさしく読む',()=>openGuide('form')));renderRecipeCardFor(selected);body.append(panelButton('音のつながりを辿る',()=>openInfo('traversal')));body.append(panelButton('観測室でさらに詳しく見る',()=>openInfo('inspect')));if(srcOf(selected))body.append(panelButton('顕微鏡で1秒をひらく',()=>{microError=null;openInfo('micro')}));}
 }else if(kind==='scenery')renderScenery();else if(kind==='layers')renderLayers();else if(kind==='add-sound')renderAddSound();else if(kind==='capture')renderCapture();else if(kind==='live-inline'){if(inlineCapture)inlineCapture.openPreparation(body);else body.append(create('p','録音保全機能を準備できません。','note'));}else if(kind==='import-recovery')renderImportRecovery();else if(kind==='world-listening')renderWorldListening();else if(kind==='score')renderScore();else if(kind==='growth')renderGrowth();else if(kind==='history')renderHistory();else if(kind==='lod')renderLodGroup();else if(kind==='lod-list')renderLodList();else if(kind==='backup')renderBackup();else if(kind==='compare')renderCompare();else if(kind==='appearance')renderAppearance();else if(kind==='micro')renderMicro();else if(kind==='macro')renderMacros();else if(kind==='clusters')renderClusters();else if(kind==='real-visits')renderRealVisits();else if(kind==='notes')renderNotes();else if(kind==='stereo')renderStereo();else if(kind==='placement'||kind==='inspect'&&placementLens)renderPlacement();else if(kind==='grain'||kind==='inspect'&&worldScale!==1000)renderGrains();else if(kind==='help'){
  body.append(panelButton(unifiedNavigation?'従来の戻り方で見る（比較用）':'新しい戻り道を使う',()=>{unifiedNavigation=!unifiedNavigation;resetViewHistory();document.documentElement.dataset.unifiedNavigation=String(unifiedNavigation);refreshM8Quick();openInfo('help');}));
  const guide=create('div',null,'info-card quick-guide');guide.append(panelButton('ワールドガイド：この世界で何が起きているか',()=>openGuide('world')),create('b','まずは3つのことから'),panelButton('1　音を入れる → 世界が育つ',()=>openInfo('add-sound')),panelButton('2　散歩する → 景色を探す',()=>{info.close();$('viewBtn').click()}),panelButton('3　音を選ぶ → 聴く・比べる',()=>{info.close();toast('花・木・光に触れて音を選んでね。')}));if(demo)guide.append(panelButton('音声なしの見本を試す',()=>toggleNumericExample('m8'),busy||metaBusy));body.append(guide);
  for(const t of ['「音を追加」→「WAVファイルを選ぶ」から、手元の許可されたWAVだけを選びます。音は外へ送られません。','「録音」からその場で音を録る試験機能もあります。マイクは明示開始のみ。録ったあと保存・追加を選びます。','最初は音のない世界です。「録音の層」から仮想数値だけの見本を任意に見られます。WAVを加えると、観測された音のかけらから空と大地が育ちます。','WASD・方向キーまたは方向ボタンを長押しして移動。ドラッグで見回し、Shift＋方向キーでも視点を動かせます。花・浮かぶ光をタップして元の時間範囲を確認。▷を押すと、その既存録音を試聴できます。','「景色」→「造形版」で新しい景色と元の景色をいつでも切り替え。8帯域の幅や形、時間変化をより細かく見られます。録音、位置、関係、譜面は維持されます。庭／光の配色を切り替えても測定の関係は変わりません。時間のバーは各断片内部の1秒を8秒に拡大。自由に止めて見比べられます。「粗／細」で観測レンズを切り替え、「散歩・地図」で鳥瞰・3D観測座標を表示できます。','「散歩・地図」で球外・球内散歩・平面散歩・鳥瞰・観測座標を直接選択。球外の人マークを球にドラッグ、またはクリックして球面を選ぶと、そこから一人称で歩けます。球外のホイール／ピンチは拡大縮小。小さな地図から位置と向きを確認・移動できます。散歩・地図の「景色のしおり」で視点を端末保存、「鑑賞モード」で操作欄を一時非表示（Escまたは鑑賞を終える）。未観測部分は仮想海面で、音の測定を意味しません。平面のX/Zを経度・緯度に写し、高さを内側の深さへ対応させた表現です。','最初のWAVで実測世界が育ちます（見本を見ている場合は置き換わります）。以降は録音層を追加し、端末に保存します。各録音360秒かつ100MiB以下・合計360断片、録音合計300MiBまで。別レートは独立の比較領域として表示します。ブラウザの保存領域を削除すると消えるため、世界のしおりを手元へ保存してください。','「調べる」→「音の細かさ」で50ms／250msの親なし粒を別の地図として見ることができます。50msに満たない残余は音量の台帳にだけ残し、座標は作りません。','世界の譜面：選んだ音を＋で追加、または録音順を読み込んでから順番を編集します。元録音の指定区間のみを順に聴けます。新しい音は生成しません。']){
   body.append(create('p',t))
  }
 }else{
  if(selected){renderRecipeCardFor(selected);if(srcOf(selected)&&!selected.shortOnly)body.append(panelButton('音の顕微鏡で1秒をひらく',()=>{microError=null;openInfo('micro')}));}appendLodControl(body);
  body.append(create('p','地形は測定の3次元投影から生まれる表現です。投影した表示座標の上側を空、下側を大地として描きます。周波数の高低や音源の実空間位置ではありません。'));
  if(sphereMode!=='off')body.append(create('p','球面は同じ観測座標と同じ断片IDの可視化。球面上の見た目の距離から新しい音の関係は作りません。外からは透視表現、内からは実際に曲がった大地を見渡します。'));
  const s=world.stats,card=create('div',null,'info-card');
  card.append(create('b','現在の世界'),create('div',`${world.nodes.length}表示断片 / 全 ${fragments.length} / 比較可能 ${s.comparableNodes} / 比較不能 ${s.notComparableNodes} / 関係 ${s.nearPairs}本`),create('div',`空 ${s.zones.sky} ・ 大地 ${s.zones.ground} ・ 境界 ${s.zones.horizon}`),create('div',`定規：${lens==='coarse'?'8帯域':'32帯域'} Hellinger・q15暫定閾値 ${s.threshold===null?'領域別・または未定義':s.threshold.toFixed(4)}`),create('div',`校正参照：${s.referenceCount}断片・暫定`),create('div',`投影：固定PCA 3軸（rank ${s.projectionRank}）・クランプ ${s.displayClampedNodes}`),create('p','同じ比較領域では初期2点以上の校正後、追加しても元の距離と座標を保ちます。異なる比較条件の層は別の定規で重ね、相互比較しません。辺は投影位置でなく距離から作成。表示を180本までに制限している座標図も、測定関係の全数は保持。','note'));body.append(card);
  if(s.domains?.length){const dc=create('div',null,'info-card');dc.append(create('b','比較領域ごとの定規'));s.domains.forEach(d=>{const c=d.calibration;dc.append(create('div',d.visibleNodes+'/'+d.totalNodes+'断片 · '+(c?.threshold==null?'閾値未定義':c.threshold.toFixed(4))+' · '+((d.domain||'').match(/fs=([0-9]+)/)?.[1]||'数値')+' Hz'))});body.append(dc);}
  const visibleFamilies=m6Family(appearanceVersion)&&worldScale===1000?world.nodes.filter(n=>!n.notComparable&&!n.visualUnsupported&&visualRecipe(n)).reduce((out,n)=>{const label=familyName(n);out[label]=(out[label]??0)+1;return out},{}):null;
  const families=create('div',null,'info-card');families.append(create('b',visibleFamilies?'現在のM6景色の編成':'景色の編成'),create('div',demo?(fragments.length?'仮想の数値見本（音声観測ではありません）':'まだ観測された音はありません'):'取り込んだWAVの実測値から生成'),create('p',Object.entries(visibleFamilies??world.sceneStats.visualFamilies??world.sceneStats.families).map(([k,v])=>(FAMILY_LABEL[k]||k)+' '+v).join(' ・ ')||'まだ景色はありません。'),create('p','Textureが土地・地色、Shapeの完了窓エネルギー累積が伸長・包絡が開閉、Motionが動きと一時的色変化、H/P/Rが隆線・刻み・粒、Levelが光。形状は音源ラベルではありません。','note'));body.append(families);
  const noWrite=locked()||captureLive(),whyLocked=demo?'最初の実録音を加えてね。':captureLive()?'録音を終えてから操作してね。':'観測や保存の終了を待ってね。',a=srcOf(selected),probeAvailable=!!a&&!!selected&&!selected.shortOnly&&!selected.levelOnly&&a.analysis.fragments.some(f=>f.id===selected.id);
  const obs=(label,fn,disabled=false,reason=null)=>({button:panelButton(label,fn,disabled),reason});
  mountObservatoryShelf(body,[
   {kind:'observe',label:'観察する',description:'今ある世界を読む。原音・世界の記録を増やしません。',groups:[
    {label:'時間と尺度',icon:'score',commands:[obs('録音全体の短い音の地図',()=>openInfo('whole-short'),noWrite,whyLocked),obs('時間の地層・樹冠を見る',()=>openInfo('macro')),obs('時間の粒を比べる',()=>openInfo('m8-grains'),!selected,'先に音を一つ選んでね。')]},
    {label:'音と音の関係',icon:'observe',commands:[obs('元の音色地図・別の定規で比べる',()=>openInfo('compare')),obs('音のつながりを辿る',()=>openInfo('traversal')),obs('育つ橋の記録',()=>openInfo('m8-bridge')),obs('関係の根と周期候補の節',()=>openInfo('roots')),obs('重なる音を探す',()=>openInfo('clusters'))]},
    {label:'地図と実験',icon:'landscape',commands:[obs('別の観測地図を見る',()=>openInfo('placement')),obs('育て方の実験庭',()=>openInfo('experiment-garden'),demo||worldScale!==1000||!!placementLens||noWrite,demo?'実録音を加えてね。':worldScale!==1000?'1秒の庭に戻ってね。':placementLens?'元の音色地図に戻ってね。':whyLocked)]}]},
   {kind:'record',label:'記録を増やす',description:'必要な音を観測する、または記録を追加する。実行前に各画面で確かめられます。',groups:[
    {label:'音を観測する',icon:'observe',commands:[obs('この1秒を追加観測',()=>openObserverProbe(a.hash,selected.id),!probeAvailable||noWrite,!probeAvailable?'元録音の1秒を選んでね。':whyLocked),obs('左右の音を観測する',()=>openInfo('stereo')),obs('音を追加する',()=>openInfo('add-sound'),noWrite&&!demo,whyLocked)]},
    {label:'記録としおり',icon:'score',commands:[obs('録音のメモ帳',()=>openInfo('notes')),obs('成長の年輪',()=>{historyPage=0;openInfo('history');void loadGrowthHistory()}),obs('世界のしおり',()=>openInfo('backup'))]}]}
  ]);
  const matrix=world.structureStats;
  if(matrix){
    const k=matrix.visible,w=matrix.windows,ob=create('div',null,'info-card');ob.append(create('b','時間と記憶を調べる観測器'),create('div','Rhythm：支持 '+k.rhythm.supported+' / 周期候補 '+k.rhythm.candidatePresent+' / 候補なし '+k.rhythm.candidateAbsent+' / 未定義 '+k.rhythm.undefined),create('div','Recurrence：支持 '+k.recurrence.supported+' / 再帰なし '+k.recurrence.noRecurrence+' / 未定義 '+k.recurrence.undefined),create('div','Predictability：過去5秒以上の基準の誤差 '+k.prediction.supported+' / 未定義 '+k.prediction.undefined),create('div','Archive：先行記録近傍あり '+k.archive.exists+' / なし '+k.archive.absent+' / 不明 '+k.archive.unknown),create('div','5秒の窓 '+w[5].total+' / 30秒の窓 '+w[30].total),create('p','同じ録音の完全支持区間から計算。周期の候補はテンポや音源種の判定ではありません。再訪の支持と希少性は別で、独立訪問の確認がなければ推定しません。','note'));body.append(ob);
  }
  if(selected){
   const selectedDetails=create('details');selectedDetails.append(create('summary','選択中の観測：詳しい数値と記憶'));
   const n=selected,c=create('div',null,'info-card');
   if(worldScale===1000&&!n.shortOnly&&!n.levelOnly&&srcOf(n)?.analysis.fragments.some(f=>f.id===n.id))c.append(panelButton('この1秒を追加観測',()=>openObserverProbe(n.sourceHash,n.id),locked()));
   c.append(create('b','選択中の観測'),create('div',`${fmtTime(n.start)}–${fmtTime(n.end)} / ${n.zone||'比較不能'} / ${n.rmsDb===null?'無音':n.rmsDb.toFixed(2)+' dBFS'}`),create('div',`関係：${n.neighbors?.length||0}本`));
   if(n.recipe){const rec=n.recipe;const p=create('div',null,'info-card');p.append(create('b',(visualRecipe(n)?.m6?'旧造形記録：':'')+legacyFamilyName(n)),create('div','造形規則：'+rec.rule),create('div','土質表現：'+({stone:'石',glass:'ガラス砂',meadow:'草地',moss:'苔丘'}[rec.biome]||'—')),create('div','Shape 包絡対比：'+(rec.shape?rec.shape.contrast.toFixed(3):'未定義')),create('div','Motion 平均TV：'+(rec.motion?rec.motion.meanTV.toFixed(3):'未定義')),create('div',rec.micro?'H/P/R：'+[rec.micro.H,rec.micro.P,rec.micro.R].map(v=>Math.round(v*100)+'%').join(' / '):'H/P/R：未定義'));
   p.append(create('p',n.numericOnly?'仮想数値サンプル。音声観測ではありません。':'1秒の実支持区間から観測した値。H/P/Rは音源種の判定ではありません。','note'));c.append(p);}
   if(n.recipe?.mosaic){const m=n.recipe.mosaic,labels={forest:'葉',snow:'雪',crystal:'光鉱',shore:'岸辺'},c2=create('div',null,'info-card');c2.append(create('b',visualRecipe(n)?.m6?'旧造形配分（記録・比較用）':'混ざり合う造形の条件'));for(const k of Object.keys(labels)){const row=create('div',null,'mosaic-weight-row'),a=create('span',labels[k]),bar=create('div',null,'mosaic-weight-track'),fill=create('i');fill.style.width=(100*(m.weights[k]||0)).toFixed(1)+'%';fill.dataset.family=k;bar.append(fill);row.append(a,bar,create('span',Math.round(100*(m.weights[k]||0))+'%'));c2.append(row);}if(skyAppearance(appearanceVersion)&&n.zone==='sky'){const e=skyWeavePlan?.entries.find(e=>e.recipe.id===n.id);c2.append(create('div',e?'空の織り目：'+e.parts.length+'個の局所表現・観測を終えた時間だけ変化':'空の織り目：表示支持なし'));}c2.append(create('p','個体の音響特徴と、全記録の同じ定規の確定関係を組み合わせた造形上の配分。物理的な雪や植物の分類ではありません。','note'));if(m.context)c2.append(create('div','確定近傍 '+(m.context.usedNeighbors?.length||0)+'件 · 造形変化 '+(m.context.changed?'あり':'なし')));c.append(c2);}
   if(n.structure){
     const o=n.structure,sc=create('div',null,'info-card'),f=x=>Number.isFinite(x)?x.toFixed(3):'未定義';
     const rhythm=o.rhythm?.strongest,rr=o.recurrence,pr=o.predictability,ar=o.archive;
     sc.append(create('b','時間・記憶の観測'),create('div','周期候補：'+(rhythm?f(rhythm.periodSeconds)+'秒 / 相関 '+f(rhythm.acf):o.rhythm?.valid?'支持内で候補なし':'支持不足・未定義')),create('div','再帰率 RR '+f(rr?.RR)+'・DET '+f(rr?.DET)+'・LAM '+f(rr?.LAM)),create('div','直前値／過去中央値の誤差：'+f(pr?.previousError)+' / '+f(pr?.medianError)),create('div','先行記録：'+(ar?.state==='exists-in-comparable-prefix'?'近い観測あり':ar?.state==='absent-in-comparable-prefix'?'比較可能範囲内に近い観測なし':'比較範囲が未定義')));
     if(n.recipe?.bands){const row=create('div',null,'barrow');n.recipe.bands.forEach(b=>{const bar=create('i');bar.style.height=(5+95*b.width/.77)+'%';bar.title='帯域 '+(b.band+1)+'・造形幅 '+f(b.width);row.append(bar)});sc.append(create('p','8つの相対帯域 → 花弁・枝・雲・結晶の幅や厚み。色と配置は別規則。','note'),row);}
     for(const win of o.longWindows||[])sc.append(create('div',win.scaleSeconds+'秒支持：周期 '+(win.rhythm?.strongest?f(win.rhythm.strongest.periodSeconds)+'秒':win.rhythm?.valid?'候補なし':'未定義')+' / 再帰 '+f(win.recurrence?.RR)));
     const evidence=n.structureVisual?.archive?.visibleEvidence||[];
     for(const e of evidence.slice(0,4)){const prior=worldById.get(e.id);if(prior){const b=panelButton('先行記録 '+fmtTime(prior.start)+' · 距離 '+f(e.distance),()=>{info.close();selectNode(e.id,true)});b.className='soft-action';sc.append(b)}}
     appendVisitEvidence(sc,n);
     sc.append(create('p','新造形では再帰を輪の重なり、周期候補を局所の光の揺らぎ、過去の予測誤差を別色の光で表現します。元録音の再生位置や測定済み距離は変えません。','note'));c.append(sc);
   }
   if(n.valid){const bars=create('div',null,'barrow');(lens==='coarse'?n.coarse:n.detail).forEach(v=>{const bar=create('i');bar.style.height=(2+98*v/Math.max(...(lens==='coarse'?n.coarse:n.detail),.0001))+'%';bars.append(bar)});c.append(bars)}
   c.append(create('p','土壌・色はTextureの表現文法。Shapeは包絡と組み合わせた輪郭、Motionは動き、Morphologyは表面、Levelは光。','note'));selectedDetails.append(c);
   if(n.neighborDistances?.length){selectedDetails.append(create('h3','近い音へ'));n.neighborDistances.slice(0,5).forEach(e=>{const other=world.nodes.find(v=>v.id===e.id);const b=create('button',` ${fmtTime(other.start)} ・ 距離 ${e.d.toFixed(3)}`);b.onclick=()=>{info.close();selectNode(e.id,true)};selectedDetails.append(b);})}
   body.append(selectedDetails);
  }
  const list=create('div',null,'info-card');list.append(create('b','観測器（M1・景色の形成）'),create('div','Level・Texture・Shape・Motion・Morphology：1秒の実支持。Shapeは50ms包絡、Motionは64ms/16msの帯域分布差、Morphologyは線形STFTの9×9中央値・margin2の診断マスク（境界を除外）。'),create('p','Rhythm・Recurrenceは1/5/30秒支持、Predictabilityは過去5〜20の非重複1秒基準、Archiveは先行記録の近傍参照。Stereoと50/250ms別投影は専用の観測室で実行できます。校正希少性、独立訪問のMemory、学習モデルのSemanticは研究中です。時間バーは各断片内部の録音済み1秒を8秒に拡大し、完了50ms窓のエネルギー累積比を見かけの発育に割り当てます。同時刻録音の同期や未来予測・長期成長ではありません。','note'));body.append(list);if(!demo){for(const a of assets.values()){const m=a.analysis.manifest,c=create('div',null,'info-card');c.append(create('b',a.name),create('div',m.sourceRate+' Hz / '+a.analysis.channels+'ch / '+m.sourceFormat+' '+m.sourceBits+'bit'),create('div',Array.isArray(m.bandHz)?'比較帯域 '+m.bandHz.join('–')+' Hz・チャンネル平均パワー':'1秒用観測なし。短尺度・残余の台帳を参照。'));body.append(c)}}
  if(!demo){const b=create('button','録音層の一覧へ');b.onclick=()=>openInfo('layers');body.append(b)}
  const shelf=create('details');shelf.append(create('summary','音のかけら一覧'));const grid=create('div',null,'fragment-list');
  world.nodes.filter(n=>!n.notComparable).forEach(n=>{const b=panelButton((n.sourceName?n.sourceName+' · ':'')+fmtTime(n.start)+' ・ '+(n.zone==='sky'?'空':n.zone==='ground'?'大地':'境界')+' · '+familyName(n),()=>{info.close();selectNode(n.id,true)});grid.append(b)});shelf.append(...grid.children);body.append(shelf);shelf.open=true;makePointShelf(shelf);
  if(world.stats.notComparableNodes){body.append(create('h3','比較できない断片'));world.nodes.filter(n=>n.notComparable).forEach(n=>{const b=create('button',(n.sourceName?n.sourceName+' · ':'')+fmtTime(n.start)+' ・ '+(n.reason||'比較不能'));b.onclick=()=>{selectNode(n.id);info.close()};body.append(b);})}
 }
 if(!info.open){if(kind==='m12-details'&&info.show){info.dataset.m14Settings='true';info.show();}else if(info.showModal)info.showModal();else info.open=true}
 if(info.dataset.m14Settings==='true'&&kind!=='m12-details'&&!['capture','import-recovery','live-inline'].includes(kind))body.prepend(panelButton('← 詳細設定に戻る',()=>openInfo('m12-details')));
 if(resetScroll){info.scrollTop=0;body.scrollTop=0;}if(kind==='capture')updateCapturePanel();const nav=$('viewNavigation');if(nav&&$('viewNavModal'))$('viewNavModal').append(nav);panelSucceeded=true;updateViewHistoryUI();
 }finally{finishViewMove(panelToken,panelSucceeded);}
}
$('placementBack').onclick=()=>void switchPlacement(null);$('mosaicIntroBtn').onclick=()=>openInfo('appearance');$('newScaleBtn').onclick=()=>{if(nextGrowthScale!==null)void switchScale(nextGrowthScale)};$('stereoOverlayOff').onclick=closeStereoOverlay;$('notesFile').onchange=e=>void readRecordingNotes(e.target.files[0]);$('clusterBtn').onclick=()=>{clusterMode='exact';openInfo('clusters')};$('grainBtn').onclick=()=>openInfo('grain',true);$('macroOverlayOff').onclick=closeMacro;$('microOverlayOff').onclick=closeMicroWorld;$('microBtn').onclick=()=>{microError=null;openInfo('micro')};$('compareBtn').onclick=()=>openInfo('compare',true);$('recoveryBackupBtn').onclick=()=>openInfo('backup');
$('backupBtn').onclick=()=>openInfo('backup',true);$('backupFile').onchange=e=>{void importBackup(e.target.files[0]);};$('growthBtn').onclick=()=>openInfo('growth',true);$('growthReturn').onclick=restoreViewState;
$('m8BridgeOff').onclick=m8CloseBridge;$('traversalOff').onclick=()=>clearTraversal();$('rootsOff').onclick=()=>switchRoots(false);$('contradictionOff').onclick=closeContradiction;$('directBloomOff')?.addEventListener('click',closeDirectBloom);$('lodOff').onclick=()=>switchLod(false);$('scoreRouteOff').onclick=()=>toggleRoute(false);$('scoreStopQuick').onclick=()=>scorePlayer.stop();$('layersBtn').onclick=()=>openInfo('layers',true);$('scoreBtn').onclick=()=>openInfo('score',true);$('addScoreBtn').onclick=()=>addSelected();
$('worldListenBtn').onclick=()=>openInfo('world-listening',true);$('inspectBtn').onclick=()=>openInfo('inspect',true);$('guideBtn')?.addEventListener('click',()=>openGuide('world'));$('selectedLabel').onclick=()=>openInfo('recipe',true);$('openHelp').onclick=()=>openInfo('help',true);$('closeInfo').onclick=requestCloseInfo;$('pendingCaptureBtn').onclick=()=>openInfo(pendingImport?'import-recovery':'capture');$('importRecoveryBtn').onclick=()=>openInfo('import-recovery');$('viewBackBtn').onclick=()=>{menuCoordinator.closeAll();void restoreHistoryView();};
function motion(dx,dy){
 manualNavigation();if(sphereMode!=='off'){
  if(sphereMode==='outside'){sphereControls.lon=wrapLon(sphereControls.lon-dx*.006);sphereControls.lat=clamp(sphereControls.lat+dy*.005,-1.43,1.43);}
  else{sphereControls.heading-=dx*.005;sphereControls.pitch=clamp(sphereControls.pitch-dy*.0045,-1.4,1.4)}
  sphereCameraPose(camera,sphereMode,sphereControls,terrain);return;
 }
 yaw-=dx*.0045;pitch=clamp(pitch-dy*.0045,-1.43,1.43);camera.rotation.set(pitch,yaw,0,'YXZ');}
explorationGestures=bindExplorationGestures({
 eventRoot:window,canvas,peg,pointerMap,
 isArmed:()=>landingArmed,canArm:()=>sphereMode==='outside'&&!displayLocked(),arm:armLanding,cancel:cancelLanding,
 preview:showLanding,hidePreview:hideLandingPreview,
 onCanvasPress:()=>{stopAutoStroll('manual-input');closeExplore();canvas.focus({preventScroll:true});},
 onLand:(x,y)=>void landAt(x,y),onPick:(x,y)=>{if(!quietView)pick(x,y);},onOrbit:motion,
 onPinch:delta=>{manualNavigation();if(sphereMode==='outside')outsideZoom(sphereControls,-delta*.004);else camera.fov=clamp(camera.fov-delta*.045,34,85);camera.updateProjectionMatrix();if(sphereMode!=='off')sphereCameraPose(camera,sphereMode,sphereControls,terrain);},
});
canvas.addEventListener('wheel',e=>{e.preventDefault();manualNavigation();if(landingArmed)explorationGestures?.invalidate();hideLandingPreview();if(sphereMode==='outside')outsideZoom(sphereControls,clamp(e.deltaY,-150,150)*.002);else camera.fov=clamp(camera.fov+e.deltaY*.035,34,85);camera.updateProjectionMatrix();if(sphereMode!=='off')sphereCameraPose(camera,sphereMode,sphereControls,terrain);},{passive:false});
for(const id of ['forward','back','left','right']){const b=$(id);b.addEventListener('pointerdown',e=>{stopAutoStroll('manual-input');e.preventDefault();canvas.focus({preventScroll:true});pressed.add(id);b.setPointerCapture?.(e.pointerId)});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>pressed.delete(id));}
function worldInputBlocked(e){
 const target=e?.target??document.activeElement;
 return navigationInputBlocked({modal:info.open||(typeof exteriorModal!=='undefined'&&!!exteriorModal?.isOpen),explore:!$('exploreMenu').hidden,worldview:!$('worldviewMenu').hidden,dock:!!document.querySelector('.world-dock-group[open]:not([hidden])'),editor:!!target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false]),summary,button:not(.move-btn),[role=button]'),modified:!!(e?.ctrlKey||e?.metaKey||e?.altKey)});
}
window.addEventListener('focusin',e=>{if(worldInputBlocked(e)){keys.clear();pressed.clear();}});
window.addEventListener('keydown',e=>{
 if(rootSceneHost?.active()&&!info.open)return;
 if(info.open&&panelKind==='capture'&&e.repeat&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();return;}
 if(e.key==='Escape'&&!info.open){
  if(e.defaultPrevented)return;
  if(!$('worldviewMenu').hidden){closeWorldview();$('worldviewBtn').focus({preventScroll:true});e.preventDefault();return;}
  if(!$('exploreMenu').hidden){closeExplore();$('viewBtn').focus({preventScroll:true});e.preventDefault();return;}
  const dock=document.querySelector('.world-dock-group[open]:not([hidden])');if(dock){dock.open=false;dock.querySelector('summary')?.focus({preventScroll:true});e.preventDefault();return;}
  if(quietView){setQuietView(false);e.preventDefault();return;}
  if(landingArmed){cancelLanding();canvas.focus({preventScroll:true});e.preventDefault();}
  return;
 }
 if(e.defaultPrevented||worldInputBlocked(e))return;
 const key=navigationKey(e.key);if(key){stopAutoStroll('manual-input');if(key!=='shift')e.preventDefault();keys.add(key)}
});
window.addEventListener('keyup',e=>keys.delete(navigationKey(e.key)));window.addEventListener('blur',()=>{stopAutoStroll('context-changed');stopWorldListening();stopScore();stopAudio();releaseClip();cancelLanding();explorationGestures?.reset();keys.clear();pressed.clear()});
document.addEventListener('pointerdown',e=>{if(info.open&&info.dataset.m14Settings==='true'&&!info.contains(e.target)){if(!['capture','import-recovery','live-inline'].includes(panelKind)&&!captureLive())info.close();}},true);
info.addEventListener('close',()=>{if(!info.open)delete info.dataset.m14Settings;});
info.addEventListener('cancel',e=>{if(panelKind==='capture'&&captureLive()){e.preventDefault();requestCloseInfo();}});
info.addEventListener('close',()=>{releaseRootM12Export();releaseRootM12Audio();if(pendingImport)pendingImport.leaveArmedAt=null;});
info.addEventListener('close',()=>{if(!info.open){guidePanel?.destroy();guidePanel=null;if(panelKind==='live-inline')inlineCapture?.closePreparation();if(panelKind==='capture')cancelShortPreparation();}});
window.addEventListener('beforeunload',e=>{if(captureResult||pendingImport||captureLive()){e.preventDefault();e.returnValue='';}});
window.addEventListener('beforeunload',e=>{if(inlineCaptureActive()){e.preventDefault();e.returnValue='';}});
info.addEventListener('close',()=>{capturePrimaryUI=null;if(!info.open&&$('viewNavHome')&&$('viewNavigation'))$('viewNavHome').prepend($('viewNavigation'));updateViewHistoryUI();m8PanelToken++;if(panelKind==='m8-ear')stopM8Ear();closeListeningExport();captureDiagnosticsPanel?.destroy();captureDiagnosticsPanel=null;stopWorldListening();if(livingBranchPanel){livingBranchPanel.destroy();livingBranchPanel=null;}if(experimentGardenPanel){experimentGardenPanel.destroy();experimentGardenPanel=null;}if(realVisitPanel){realVisitPanel.destroy();realVisitPanel=null;}if(commonObserverPanel){commonObserverPanel.destroy();commonObserverPanel=null;}if(observerProbePanel){observerProbePanel.destroy();observerProbePanel=null;}cancelWholeShort();longMacroOpen=false;if(panelKind==='reobserve')cancelReobserve();if(panelKind==='stereo')stopStereo();if(panelKind==='capture'&&captureState.status==='recording')localCapture.stop();else if(panelKind==='capture'&&captureState.status==='requesting')localCapture.cancel();frameGovernor.invalidate();keys.clear();pressed.clear();if(panelKind==='micro'){cancelMicro(false);microView?.destroy();microView=null;}});
document.addEventListener('visibilitychange',()=>{clearWorldviewFrame();frameGovernor.reset();if(document.hidden){cancelShortPreparation();stopAutoStroll('context-changed');stopWorldListening();stopStereo();closeMicroWorld();closeDirectBloom();closeRecurrencePair();echoOverlay?.clear();captureDiagnosticsPanel?.cancel();cancelLanding();explorationGestures?.reset();commonObserverPanel?.cancel('画面を離れたため観測を中断しました。');observerProbePanel?.cancel('画面を離れたため観測を中断しました。');cancelWholeShort();cancelReobserve('画面を離れたため照合を中断しました。');stopScore();stopAudio();releaseClip();keys.clear();pressed.clear();if(microJob)microError='画面を離れたため観測を中断しました。';cancelMicro(false);}else if(info.open&&panelKind==='micro'&&microError){openInfo('micro');}else if(info.open&&panelKind==='whole-short'){openInfo('whole-short');}else if(info.open&&panelKind==='reobserve'&&reobserveIssue){openInfo('reobserve');}});
function walk(dt){
 if(worldInputBlocked()){keys.clear();pressed.clear();return;}
 if(keys.has('shift')&&sphereMode!=='outside'){const dx=(keys.has('arrowright')?1:0)-(keys.has('arrowleft')?1:0),dy=(keys.has('arrowdown')?1:0)-(keys.has('arrowup')?1:0);if(dx||dy)motion(dx*dt*160,dy*dt*160);}
 const f=(pressed.has('forward')||(!keys.has('shift')||sphereMode==='outside')&&keys.has('arrowup')||keys.has('w')?1:0)-(pressed.has('back')||(!keys.has('shift')||sphereMode==='outside')&&keys.has('arrowdown')||keys.has('s')?1:0);
 const h=(pressed.has('right')||(!keys.has('shift')||sphereMode==='outside')&&keys.has('arrowright')||keys.has('d')?1:0)-(pressed.has('left')||(!keys.has('shift')||sphereMode==='outside')&&keys.has('arrowleft')||keys.has('a')?1:0);
 if(!f&&!h)return;
 manualNavigation();if(landingArmed)explorationGestures?.invalidate();
 if(sphereMode==='outside'){sphereControls.lon=wrapLon(sphereControls.lon+h*dt*.7*walkSpeed);sphereControls.lat=clamp(sphereControls.lat+f*dt*.6*walkSpeed,-1.43,1.43);sphereCameraPose(camera,sphereMode,sphereControls,terrain);return;}
 if(sphereMode==='inside'){moveOnSphere(sphereControls,f,h,dt,walkSpeed);sphereCameraPose(camera,sphereMode,sphereControls,terrain);return;}
 const v=new THREE.Vector3(-Math.sin(yaw)*f+Math.cos(yaw)*h,0,-Math.cos(yaw)*f-Math.sin(yaw)*h).normalize().multiplyScalar(dt*(view==='walk'?7:12)*walkSpeed);if(view==='walk'){camera.position.add(v);camera.position.x=clamp(camera.position.x,-64,64);camera.position.z=clamp(camera.position.z,-64,64);}else{const p=moveFlatOverview(camera.position.toArray(),yaw,pitch,v);camera.position.x=p.x;camera.position.z=p.z;}
 if(view==='walk'&&terrain){footCamera=true;const y=terrain.userData.heightAt(camera.position.x,camera.position.z)+2.45;camera.position.y=THREE.MathUtils.lerp(camera.position.y,y,Math.min(1,dt*2.8));}
}
function syncTimeUI(){
 const live=scoreState.playing||scoreState.pending,completedScore=m7Active()&&live;
 const phaseText=(m7Active()&&phase<1?Math.min(.99,phase):phase).toFixed(2);$('worldTime').value=phaseText;$('timeValue').textContent=completedScore?'完成景観 · 譜面':(worldScale===1000?phaseText+'秒':(phase*worldScale).toFixed(0)+'ms')+(live&&worldById.get(scoreState.id)?.valid?' · 譜面':'');
 const cue=$('scoreCueTime');cue.hidden=!live;if(live){const n=fragmentById(scoreState.id),located=worldById.get(scoreState.id);cue.textContent='譜面 '+(scoreState.index+1)+'/'+score.length+' · '+scoreState.elapsed.toFixed(3)+' / '+scoreState.duration.toFixed(3)+'秒'+(located?.valid&&!located.notComparable?'':hiddenSourceHashes.has(n?.sourceHash)?' · 非表示の層：原音のみ':n?.levelOnly?' · 残余：原音のみ':' · 別尺度/無座標：原音のみ');}
 $('timeModeLabel').textContent=m7Active()?'音の1秒（演出8秒＋完成2秒）':worldScale===1000?'音の1秒（演出8秒）':'音の'+worldScale+'ms（演出8秒）';
 $('timeBtn').textContent=animateWorld?'Ⅱ':'▶';$('timeBtn').setAttribute('aria-label',m7Active()?(animateWorld?'時間変化を止め完成形へ戻す':'局所1秒の成長を見る'):(animateWorld?'時間変化を一時停止':'時間変化を再開'));
}
$('timeBtn').onclick=()=>{clearWorldviewFrame();stopScore();if(m7Active()){if(animateWorld)resetM7Time();else{phase=0;m7HoldElapsed=0;animateWorld=true;frameGovernor.invalidate();}}else animateWorld=!animateWorld;syncTimeUI()};
$('replayBtn').onclick=()=>{clearWorldviewFrame();stopScore();phase=0;if(m7Active()){m7HoldElapsed=0;animateWorld=true;frameGovernor.invalidate();}syncTimeUI()};
$('worldTime').oninput=e=>{clearWorldviewFrame();stopScore();animateWorld=false;phase=Number(e.target.value);m7HoldElapsed=0;frameGovernor.invalidate();syncTimeUI()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)rememberNavigation();else scheduleImportSidecars();});
window.addEventListener('pagehide',()=>{rememberNavigation();m8PageInactive=true;if(activeImportSidecar)activeImportSidecar.cancelled=true;finishImportSidecarWaiters(false);if(importSidecarTimer!==null)clearTimeout(importSidecarTimer);importSidecarTimer=null;if(revisionCheckTimer!==null)clearTimeout(revisionCheckTimer);revisionCheckTimer=null;if(importSidecarQueue.length){importSidecarStatus={revision:importSidecarQueue.at(-1).after.revision,status:'missing',reason:'ページを離れたため追加観測は未確認です。'};for(const j of importSidecarQueue)importSidecarMissing.set(j.after.revision,'ページ離脱');importSidecarQueue.length=0;}for(const j of m8ChildQueue)m8ChildState.set(j.hash,{state:'unavailable',reason:'ページを離れたため観測を中断しました。再観測は行いません。'});m8ChildQueue.length=0;m8ChildWorker?.cancel();if(m8ChildDrainTimer!==null)clearTimeout(m8ChildDrainTimer);m8ChildDrainTimer=null;});
window.addEventListener('pageshow',e=>{m8PageInactive=false;scheduleM8Child();scheduleImportSidecars();if(e.persisted)scheduleRevisionJournalCheck();});
// Keep the walking surface clear of the actual, responsive evidence panel.
const bottomStack=document.querySelector('#app>.bottom');
function updateM8DockClearance(){if(!bottomStack)return;const h=Math.ceil(bottomStack.getBoundingClientRect().height);document.documentElement.style.setProperty('--m8-bottom-height',h+'px');}
if(bottomStack&&typeof ResizeObserver!=='undefined'){new ResizeObserver(updateM8DockClearance).observe(bottomStack);}
window.addEventListener('resize',updateM8DockClearance);
function loop(t){
 requestAnimationFrame(loop);
 try{drawFrame(t);}catch(error){if(renderer)switchToCpuProjection(error);else if(!renderingHalted)haltVisualRendering(error);}
}
function drawFrame(t){
 if(rootSceneHost?.active())return;
 // The numerical renderer is also embedded without the optional navigation controller.
 if(typeof autoStrollGuard==='function')autoStrollGuard();
 if(playing&&playEnd!==null&&audio.currentTime>=playEnd)stopAudio();
 if(renderingHalted||!renderer&&!cpu)return;const n=worldById.get(scoreState.id),moving=!!(keys.size||pressed.size||pointerMap.size||(typeof autoStrollRunning==='function'&&autoStrollRunning()));
 const renderHz=renderer?30:sphereMode!=='off'?(moving?12:18):22;
 const completedScore=m7Active()&&(scoreState.playing||scoreState.pending);
 // Camera, scene plans, explicit overlays and time together define display
 // state. Keep animated markers and fades alive; a completed idle world is
 // no longer rasterized every tick.
 const frameKey=()=>[renderer,cpu,world,terrain,renderWorld,style,view,sphereMode,selected,phase,worldScale,marker,landformsPlan,skyWeavePlan,groundCoverPlan,m7SheetPlan,macroAccentPlan,stereoPlan,rootsPlan,lodEnabled,quietView,score,score.length,routeShown,routeKey,traversalShown,traversalPlan,m8View.active,m8View.current,m8BridgeTrace,macroSelection,microWorldState,directBloomState,contradictionView,recurrencePair,growthRecord,growthMarks,worldview,scoreState,echoOverlay?.enabled,!!growthRecord&&t-growthRecord.created<=12000+100,camera.position.x,camera.position.y,camera.position.z,camera.quaternion.x,camera.quaternion.y,camera.quaternion.z,camera.quaternion.w,camera.fov,camera.aspect];
 const growthFading=!!growthRecord&&!placementLens&&!reduced&&!growthMarks&&t-growthRecord.created<=12000+100;
 const overlayAnimating=!!(m8View.active||echoOverlay?.enabled||worldview.structure||worldview.evidence);
 const dynamic=(animateWorld&&!completedScore)||!!(marker&&!reduced)||growthFading||overlayAnimating||scoreState.playing||scoreState.pending;
 const tick=frameGovernor.tick(t,{hidden:document.hidden,modal:info.open,phase,animate:m7Active()?false:animateWorld,reduced,scorePlaying:scoreState.playing,scorePending:scoreState.pending,scorePosition:scoreAudio.currentTime,scoreDuration:scoreState.duration,scoreLocated:!completedScore&&!!(n?.valid&&!n.notComparable),moving,dynamic,dirty:renderDirty.changed(frameKey()),renderHz});
 if(completedScore)phase=1;
 else if(m7Active()&&animateWorld&&tick.active){const next=advanceM7Reveal(phase,m7HoldElapsed,tick.elapsed);phase=next.phase;m7HoldElapsed=next.holdElapsed;}else phase=tick.phase;clock+=tick.elapsed;for(const step of tick.walkSteps){if(typeof stepAutoStroll!=='function'||!stepAutoStroll(step))walk(step);}if(!document.hidden&&!info.open)renderMinimap(t);if(!document.hidden&&t-lastTimeUI>80){lastTimeUI=t;syncTimeUI();if(quietView)syncQuietControls()}
 if(!tick.draw)return;
 if(sphereMode!=='off'){if(renderer)worldrium?.userData.update?.(phase);else objects?.userData.update?.(phase,false);}
 else if(view!=='map'){atmosphere?.userData.update?.(phase);phenomena?.userData.update?.(phase);objects?.userData.update?.(phase,false);}
 if(typeof exteriorDrawConfirmed==='function')exteriorDrawConfirmed();
 if(marker&&selected){const p=getPos(selected);marker.visible=!!p;if(p)marker.position.copy(p);if(sphereMode!=='off')marker.quaternion.copy(camera.quaternion);
  for(const line of selectedLinks?.children||[]){const other=world.nodes.find(n=>n.id===line.userData.b),q=getPos(other);line.visible=!!(p&&q);if(!p||!q)continue;const mid=p.clone().lerp(q,.5);if(view!=='map'&&sphereMode==='off')mid.y+=.45+Math.min(4,p.distanceTo(q)*.085);const attr=line.geometry.attributes.position;for(let i=0;i<attr.count;i++){const t=i/(attr.count-1),a=1-t;attr.setXYZ(i,a*a*p.x+2*a*t*mid.x+t*t*q.x,a*a*p.y+2*a*t*mid.y+t*t*q.y,a*a*p.z+2*a*t*mid.z+t*t*q.z)}attr.needsUpdate=true;line.frustumCulled=false;}
 }
 
 const growth=growthRenderState(t);
 const microState=microWorldState&&selected?.id===microWorldState.selectedId?microWorldState:null;
 const microSurface=m6MicroSurfaceEnabled(microState),microClock=microSurface?null:microState;
 const microOptions={width:canvas.clientWidth,height:canvas.clientHeight,sphereMode,sphereRadius:34,mapExtent:MAP_EXTENT,view,terrain};
 const microPos=id=>renderer?getPos(worldById.get(id)):(sphereMode==='off'?cpu:sphereCPU)?.anchorOf?.(id)||null;
 if(renderer){if(macroSelection)macroLayer.userData.update(macroSelection,camera,microPos,microOptions);else if(macroLayer.visible)macroLayer.userData.clear();if(microClock)microWorldLayer.userData.update(microClock,camera,microPos,microOptions);else if(microWorldLayer.visible)microWorldLayer.userData.clear();
  const microAnchor=microSurface?getPos(selected):null;
  if(microSurface&&microAnchor&&growthFrontVisible(microAnchor,camera,sphereMode,34)){const selectedObjects=sphereMode==='off'?objects:worldrium?.userData.objects;selectedObjects?.updateMatrixWorld(true);m6MicroSurfaceLayer.userData.update(microState.morphology,selectedObjects,{phase});}
  else if(m6MicroSurfaceLayer.visible){m6MicroSurfaceLayer.userData.clear();}}
 if(marker&&!reduced)marker.scale.setScalar(1+.035*Math.sin(clock*2.6));if(renderer){skyWeaveLayer?.userData.update(phase);landformsLayer?.userData.update(phase);syncM7SheetStatus(m7SheetLayer?.userData.update(camera,phase)??null);growthMarkerGroup.userData.update(growth,camera,id=>getPos(worldById.get(id)),{width:canvas.clientWidth,height:canvas.clientHeight,sphereMode,sphereRadius:34,terrain:sphereMode==='off'&&view!=='map'?terrain:null});renderer.render(scene,camera);}else if(cpu){const lodOptions=lodEnabled?{enabled:true,pinIds:lodPins()}:null;const result=sphereMode!=='off'?sphereCPU.render(renderWorld||world,terrain,camera,style,sphereMode,selected,phase,objects?.userData.positions,growth,comparisonRender(),macroAccentPlan,stereoPlan,groundCoverPlan,skyWeavePlan,landformsPlan,lodOptions,rootsPlan,m7SheetPlan):cpu.render(view==='map'?world:renderWorld||world,terrain,camera,style,view,selected,phase,growth,comparisonRender(),macroAccentPlan,stereoPlan,groundCoverPlan,skyWeavePlan,landformsPlan,lodOptions,rootsPlan,m7SheetPlan);syncM7SheetStatus(result?.m7SheetStats??null);lodStats=result?.lod||null;if(macroSelection)drawMacro2D(cpuLayer.getContext('2d'),macroSelection,camera,microPos,microOptions);if(microSurface)drawM6MicroCpu(microState);else if(microClock)drawMicroWorld2D(cpuLayer.getContext('2d'),microClock,camera,microPos,microOptions);}
 paintWorldview(t);drawRoute();drawTraversal();if(typeof drawM8Bridge==='function')drawM8Bridge();if(typeof drawM8Threads==='function')drawM8Threads(t);drawContradictionView();drawDirectBloom();drawRecurrencePair();echoOverlay?.draw();renderDirty.commit(frameKey());
}
// Soundmap is a presentation-only layer. Audio is initially enabled but
// browsers require a user gesture before any sound. Never sound a numeric demo.
let lastSynthPlan=null,lastSynthKey=null;
function soundmapPlan(){
 if(demo||!world||!assets.size||!['ready','ephemeral'].includes(storageMode))return buildWorldSynthesisPlan([]);
 const visible=new Set([...assets.keys()].filter(h=>!hiddenSourceHashes.has(h)));
 return buildWorldSynthesisPlan((renderWorld||world).nodes,{listener:getMapMarker(),heightAt:terrain?.userData?.heightAt,wrap:sphereMode==='off'?null:MAP_EXTENT*2,visibleSources:visible});
}
function tickWorldSynth(){
 const b=$('worldSynthToggle');if(!b)return;
 const blocked=document.hidden||busy||metaBusy||captureLive()||(typeof captureOutputBlocked==='function'&&captureOutputBlocked())||info.open||playing||pendingPlay||scoreState.playing||scoreState.pending||wholeShortPlaying||microAudio||[...document.querySelectorAll('audio')].some(a=>!a.paused);
 // Always update the plan for the quiet-mode controls but avoid needless media work.
 const m12=!!rootSceneHost?.active();
 if(!blocked&&!m12){
  const l=getMapMarker(),key=[world,renderWorld,terrain,demo,storageMode,assets.size,hiddenSourceHashes,sphereMode,Math.round(l.x*4),Math.round(l.z*4),!!l.overview];
  if(!lastSynthKey||!key.every((v,i)=>Object.is(v,lastSynthKey[i]))){lastSynthPlan=soundmapPlan();lastSynthKey=key;}
 }
 const plan=m12?rootM12SynthesisPlan():lastSynthPlan;
 const active=!blocked&&worldSynth.enabled&&worldSynth.state==='ready'&&!!plan?.measured;
 if(active)worldSynth.update(plan);else worldSynth.quiet();
 const label=m12&&rootSoundPending?'♫ 音：準備中':!worldSynth.enabled?'♫ 音：OFF':worldSynth.state==='unavailable'?'♫ 音：未対応':active?'♫ 音：ON':'♫ 地形の音';
 if(b.textContent!==label)b.textContent=label;
 b.setAttribute('aria-pressed',String(worldSynth.enabled));b.dataset.sounding=String(active);
 if(rootSceneHost){
  const q=rootRecorder?.api.globe.stats(),mode=m12?q?.mode:({bird:'garden',walk:'garden-walk',outside:'scene',inside:'inside',map:'map'}[modeOf(viewState())]??'garden');
  rootSceneHost.updateControls({mode,style:m12?q?.style:worldview.mode==='abstract'?'abstract':'garden',sound:active||rootSoundPending,blocked:captureAudioBlocked()});
  $('app').dataset.m14Selected=String(!!selected&&!demo);$('app').dataset.m14SaveWarning=String(['blocked','archive','ephemeral'].includes(storageMode)||!!pendingImport||coreMutationPending());$('app').dataset.m14Moving=String(['walk','inside','outside'].includes(modeOf(viewState())));
 }b.title=active?'地形から合成した音を停止':'地形の音を聴く（合成・原音とは別）';
}
function initWorldSynthUI(){
 $('worldSynthToggle').onclick=()=>{
 if(captureAudioBlocked())return;
 if(worldSynth.enabled&&worldSynth.state==='ready'){worldSynth.setEnabled(false);tickWorldSynth();return;}
 worldSynth.setEnabled(true);void worldSynth.unlock().then(()=>tickWorldSynth());
};
// The initial Add Sound click is explicit user interaction; unlock without
// producing sound until genuine observations have been committed.
document.addEventListener('pointerdown',e=>{if(!captureAudioBlocked()&&worldSynth.enabled&&worldSynth.state==='waiting'&&!e.target.closest?.('#worldSynthToggle,#autoStrollPanel,.exterior-entry,#m10ExteriorDialog')&&(e.target.closest?.('#importBtn')||(!demo&&assets.size&&!info.open)))void worldSynth.unlock();},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)worldSynth.quiet();});
 window.addEventListener('pagehide',()=>worldSynth.dispose(),{once:true});
 setInterval(tickWorldSynth,250);
}
makeRenderer();resize();
try{inlineCapture=mountLiveInline({host:$('app'),canStart:inlineCaptureCanStart,onBeforeStart:beforeInlineStart,onActiveChange:inlineActiveChanged,onStarted:inlineCaptureStarted,onAvailability:()=>inlineCapture?.refreshGate(),onPrepareOutput:prepareInlineOutput,onReleaseOutput:releaseInlineOutput});}catch(error){console.warn('M10 inline capture unavailable',error);}
document.addEventListener('play',e=>{if(captureAudioBlocked()&&e.target instanceof HTMLMediaElement){if(captureOutputBlocked())fenceMedia(e.target);else e.target.muted=true;e.target.pause();}},true);
window.addEventListener('resize',resize);rebuild(true);syncTimeUI();requestAnimationFrame(loop);void initProject().then(()=>restoreRootM12Mode());void initNotes();void initRealVisits();initWorldSynthUI();


// M10 exterior is a separate, non-persisted display of the completed R3
// committed scene. No old sphere camera, mode, landing or score writes.
function exteriorPoseMatches(){const p=exteriorPoseRefs;return !!p&&p.world===world&&p.renderWorld===renderWorld&&p.terrain===terrain&&p.objects===objects&&p.phase===phase&&phase===1&&!animateWorld&&sphereMode==='off'&&view!=='map'&&p.geometrySerial===geometrySerial&&p.appearance===appearanceVersion&&p.lens===lens&&p.style===style;}
function exteriorDrawConfirmed(){
 if(phase!==1||animateWorld||sphereMode!=='off'||view==='map'){if(exteriorPoseRefs){exteriorPoseRefs=null;exteriorPoseSerial++;}}
 else if(!exteriorPoseMatches()){exteriorPoseRefs={world,renderWorld,terrain,objects,phase,geometrySerial,appearance:appearanceVersion,lens,style};exteriorPoseSerial++;}
 if(!$('exploreMenu').hidden)syncExteriorChoices();
}
function exteriorCurrentScope(){
 const committed=committedCoreSnapshot?.meta;
 const coreReady=!!committed&&committed.revision===projectRevision&&JSON.stringify(committed.assetOrder)===JSON.stringify([...assets.keys()])&&JSON.stringify(committed.hiddenSourceHashes??[])===JSON.stringify([...hiddenSourceHashes])&&sameCalibration(committed.calibrationByDomain,calByLens)&&committed.appearanceVersion===appearanceVersion&&committed.lens===lens&&committed.style===style&&committed.worldScale===worldScale&&!busy&&!metaBusy&&!pendingImport&&!pendingImportBusy&&!coreMutationPending()&&!captureAdding;
 const sourcePlayback=!!(playing||pendingPlay||scoreState.playing||scoreState.pending||wholeShortPlaying||microAudio||worldListenPlayer||m8EarPlayer||[...document.querySelectorAll('audio,video')].some(a=>!a.paused));
 return {world,renderWorld,terrain,objects,projectRevision,historyEpoch,geometrySerial,geometryToken:geometrySignature(worldScale,placementLens,lens),poseGeneration:exteriorPoseSerial,appearance:appearanceVersion,style,lens,scale:worldScale,phase,storageMode,coreReady,pendingImport:!!pendingImport,demo,placement:placementLens,renderingHalted,recording:!!(captureAudioBlocked()||inlineCaptureBlocked()),playing:!!(worldSynth.enabled||sourcePlayback),sourcePlayback,synthEnabled:worldSynth.enabled,autoStrolling:['running','paused'].includes(autoStroll?.snapshot().state),documentHidden:document.hidden,animate:animateWorld,completedPoseConfirmed:exteriorPoseMatches(),sphereMode,view};
}
function syncExteriorChoices(){
 const b=$('exteriorBtn'),p=$('exteriorPrepareBtn');if(!b||!p)return;const scope=exteriorCurrentScope(),choice=exteriorStopChoice(scope);b.disabled=!exteriorEntryGate(scope);p.hidden=!choice;p.textContent=choice;p.disabled=!exteriorEntryGate(scope,{stopFirst:true});
}
exteriorModal=createExteriorModal({getCurrent:exteriorCurrentScope,
 beforeOpen:()=>{menuCoordinator.closeAll();keys.clear();pressed.clear();pointerMap.clear();cancelLanding();},
 afterClose:()=>{keys.clear();pressed.clear();pointerMap.clear();$('viewBtn').focus({preventScroll:true});frameGovernor.invalidate();},
 stopSynth:()=>{worldSynth.setEnabled(false);tickWorldSynth();},stopStroll:()=>stopAutoStroll('stopped'),notice:toast});
$('exteriorBtn').onclick=()=>void exteriorModal.open();
$('exteriorPrepareBtn').onclick=()=>void exteriorModal.open({stopFirst:true});
$('viewBtn').addEventListener('click',syncExteriorChoices);
