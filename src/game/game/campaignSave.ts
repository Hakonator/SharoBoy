import type { Game } from "../game"
import type { BossPhases } from "../bossVariants"
import type { CampaignMap } from "../campaignMap"
import { nodeById } from "../campaignMap"
import type { CampaignModifierId } from "../campaignModifiers"
import type { CampaignModuleId, DiscoveredModuleData } from "../campaignModules"
import type { ShuttleClassId } from "../campaignClasses"
import type { CampaignRelicsState } from "../campaignRelics"
import type { ActiveChallengeState } from "../campaignChallenges"
import type { LevelSpec } from "../levels"
import type { MinibossKind } from "../minibosses"
import type { BossVariantKind } from "../bossVariants"
import type { BossTransmissionData } from "../bossDialogs"
import type { SynergyId } from "../synergies"
import type {
  Ball,
  Block,
  BossState,
  CampaignEventData,
  CampaignShopItem,
  CampaignShopState,
  IntermediateScoreData,
  MinibossCreature,
  MouthBubble,
  PaddleState,
  PowerUp,
  Projectile,
  SavedCampaignSummary,
} from "../types"
import { clamp, lsGet, lsRemove, lsSet } from "../utils"

import { applyTrack } from "./audioControls"
import { enterMapView } from "./campaignFlow"
import { pushHud } from "./hudSync"
import { paddleBottomOffset } from "./paddleControl"
import { realignOnOrientationChange } from "./rotateLayout"
import { resetRun } from "./runFlow"

export const CAMPAIGN_SAVE_LS_KEY = "sharoboy-campaign-save"
export const CAMPAIGN_SAVE_VERSION = 1

interface SerializedSparkHit {
  blockIndex: number
  from: { x: number; y: number }
  at: number
}

export interface CampaignSaveSnapshot {
  version: number
  savedAt: number
  time: number
  worldW: number
  worldH: number
  phase: "map" | "playing" | "paused"

  // Карта и прогресс забега
  campaign: CampaignMap
  campaignSeed: number
  campaignPlayerId: number
  campaignVisited: number[]
  campaignVisible: number[]
  campaignMbSeen: Record<number, MinibossKind[]>
  minibossPity: number
  campaignModifiers: CampaignModifierId[]
  selectedClass: ShuttleClassId
  campaignModules: Partial<Record<CampaignModuleId, boolean>>
  campaignRelics: CampaignRelicsState
  campaignPerks: {
    laserStart?: boolean
    wideStart?: boolean
    magnetStart?: boolean
    fireStart?: boolean
    coinBoost?: boolean
  }
  campaignShops: Record<number, CampaignShopItem[]>
  campaignShop: CampaignShopState | null
  campaignEvent: string | null
  campaignEventData: CampaignEventData | null
  campaignEventTarget: number
  campaignSpentEvents: number[]
  campaignTerminalsSeen: number[]
  campaignPendingBattleNodeId: number | null
  discoveredModuleModal: DiscoveredModuleData | null
  finalBossDefeated: BossVariantKind | null

  // Показатели и статистика забега
  score: number
  lives: number
  shield: number
  combo: number
  level: number
  crystals: number
  crystalsRunTotal: number
  paddleWidthMult: number
  bossCleanHits: number
  campaignSparkBounceCount: number
  bulwarkBlockedThisLevel: boolean
  overdriveUsedThisRun: boolean
  darkArenaCleared: boolean
  newRecord: boolean
  notifiedSynergies: SynergyId[]
  runBossKills: number
  runLivesLost: number
  runChargedBounces: number
  runSparkKills: number
  runBlocksDestroyed: number
  runBlocksScore: number
  runBossesScore: number
  runMaxCombo: number
  runCritHits: number
  runClutchSaves: number
  runSectorsCleared: number
  runFastClears: number
  runSectorStartTime: number
  levelScoreStart: number
  levelBlocksStart: number
  sectorRankAwardedFor: number | null

  // Боевое состояние (если выход произошёл в бою или на экране итогов сектора)
  intermediateScore: IntermediateScoreData | null
  activeSpec: LevelSpec | null
  onBossNode: boolean
  activeBossKind: BossVariantKind | null
  bossDefeated: boolean
  bossTransmission: BossTransmissionData | null
  bossTransmissionTimer: number
  levelLostBall: boolean
  blocksInitial: number
  blocks: Block[]
  balls: Ball[]
  powers: PowerUp[]
  projectiles: Projectile[]
  paddle: PaddleState
  aimAngle: number
  paddleImpulse: { dir: number; t: number } | null
  chargedImpulseUntil: number
  wideUntil: number
  slowUntil: number
  fastUntil: number
  shrinkUntil: number
  laserUntil: number
  laserArmed: boolean
  laserArmedUntil: number | "infinity"
  laserWasOn: boolean
  rocketUntil: number
  fireUntil: number
  frostUntil: number
  sparkUntil: number
  pierceUntil: number
  explosiveUntil: number
  bigUntil: number
  magnetUntil: number
  magneticPaddleUntil: number
  weaponCd: number
  spawnTimer: number
  skyDropTimer: number
  focusPulseTimer: number
  focusAlertShown: boolean
  lastClutchTime: number
  boomQueue: { x: number; y: number; at: number }[]
  sparkQueue: SerializedSparkHit[]
  minibosses: MinibossCreature[]
  mbGroupSeq: number
  mouthBubbles: MouthBubble[]
  mouthBubbleTimer: number
  mouthX: number
  mouthY: number
  fishMouth: boolean
  activeChallenge: ActiveChallengeState | null
  boss: {
    boss: BossState | null
    boss2: BossState | null
    lastDefeatedPartner: { name: string; maxHp: number; color: string } | null
    phases: BossPhases
  }
}

/** Идёт ли сейчас незавершённая кампания по карте, которую нужно сохранять. */
export function isCampaignActive(g: Game): boolean {
  return (
    g.mode === "campaign" &&
    Boolean(g.campaign) &&
    g.phase !== "menu" &&
    g.phase !== "over" &&
    g.phase !== "won"
  )
}

/** Собирает JSON-снимок текущей кампании для записи в localStorage. */
export function buildCampaignSaveSnapshot(g: Game): CampaignSaveSnapshot | null {
  if (!isCampaignActive(g) || !g.campaign) return null
  const phase: "map" | "playing" | "paused" =
    g.phase === "playing" || g.phase === "paused" ? g.phase : "map"

  const sparkQueue: SerializedSparkHit[] = []
  for (const hit of g.sparkQueue ?? []) {
    const blockIndex = g.blocks.indexOf(hit.block)
    if (blockIndex >= 0) {
      sparkQueue.push({ blockIndex, from: { x: hit.from.x, y: hit.from.y }, at: hit.at })
    }
  }

  return {
    version: CAMPAIGN_SAVE_VERSION,
    savedAt: Date.now(),
    time: g.time,
    worldW: g.w,
    worldH: g.h,
    phase,

    campaign: g.campaign,
    campaignSeed: g.campaignSeed,
    campaignPlayerId: g.campaignPlayerId,
    campaignVisited: [...g.campaignVisited],
    campaignVisible: [...g.campaignVisible],
    campaignMbSeen: { ...g.campaignMbSeen },
    minibossPity: g.minibossPity,
    campaignModifiers: [...(g.campaignModifiers ?? [])],
    selectedClass: g.selectedClass,
    campaignModules: { ...(g.campaignModules ?? {}) },
    campaignRelics: { ...(g.campaignRelics ?? {}) },
    campaignPerks: { ...(g.campaignPerks ?? {}) },
    campaignShops: { ...(g.campaignShops ?? {}) },
    campaignShop: g.campaignShop ? { ...g.campaignShop, items: [...g.campaignShop.items] } : null,
    campaignEvent: g.campaignEvent,
    campaignEventData: g.campaignEventData,
    campaignEventTarget: g.campaignEventTarget,
    campaignSpentEvents: [...g.campaignSpentEvents],
    campaignTerminalsSeen: [...g.campaignTerminalsSeen],
    campaignPendingBattleNodeId: g.campaignPendingBattleNodeId,
    discoveredModuleModal: g.discoveredModuleModal,
    finalBossDefeated: g.finalBossDefeated,

    score: g.score,
    lives: g.lives,
    shield: g.shield,
    combo: g.combo,
    level: g.level,
    crystals: g.crystals,
    crystalsRunTotal: g.crystalsRunTotal,
    paddleWidthMult: g.paddleWidthMult,
    bossCleanHits: g.bossCleanHits,
    campaignSparkBounceCount: g.campaignSparkBounceCount,
    bulwarkBlockedThisLevel: g.bulwarkBlockedThisLevel,
    overdriveUsedThisRun: g.overdriveUsedThisRun,
    darkArenaCleared: g.darkArenaCleared,
    newRecord: g.newRecord,
    notifiedSynergies: Array.from(g.notifiedSynergies ?? []),
    runBossKills: g.runBossKills,
    runLivesLost: g.runLivesLost,
    runChargedBounces: g.runChargedBounces,
    runSparkKills: g.runSparkKills,
    runBlocksDestroyed: g.runBlocksDestroyed,
    runBlocksScore: g.runBlocksScore,
    runBossesScore: g.runBossesScore,
    runMaxCombo: g.runMaxCombo,
    runCritHits: g.runCritHits,
    runClutchSaves: g.runClutchSaves,
    runSectorsCleared: g.runSectorsCleared,
    runFastClears: g.runFastClears,
    runSectorStartTime: g.runSectorStartTime,
    levelScoreStart: g.levelScoreStart,
    levelBlocksStart: g.levelBlocksStart,
    sectorRankAwardedFor: g.sectorRankAwardedFor,

    intermediateScore: g.intermediateScore,
    activeSpec: g.activeSpec,
    onBossNode: g.onBossNode,
    activeBossKind: g.activeBossKind,
    bossDefeated: g.bossDefeated,
    bossTransmission: g.bossTransmission,
    bossTransmissionTimer: g.bossTransmissionTimer,
    levelLostBall: g.levelLostBall,
    blocksInitial: g.blocksInitial,
    blocks: g.blocks,
    balls: g.balls,
    powers: g.powers,
    projectiles: g.projectiles,
    paddle: { ...g.paddle },
    aimAngle: g.aimAngle,
    paddleImpulse: g.paddleImpulse ? { ...g.paddleImpulse } : null,
    chargedImpulseUntil: g.chargedImpulseUntil,
    wideUntil: g.wideUntil,
    slowUntil: g.slowUntil,
    fastUntil: g.fastUntil,
    shrinkUntil: g.shrinkUntil,
    laserUntil: g.laserUntil,
    laserArmed: g.laserArmed,
    laserArmedUntil: Number.isFinite(g.laserArmedUntil)
      ? g.laserArmedUntil
      : g.laserArmed
        ? "infinity"
        : 0,
    laserWasOn: g.laserWasOn,
    rocketUntil: g.rocketUntil,
    fireUntil: g.fireUntil,
    frostUntil: g.frostUntil,
    sparkUntil: g.sparkUntil,
    pierceUntil: g.pierceUntil,
    explosiveUntil: g.explosiveUntil,
    bigUntil: g.bigUntil,
    magnetUntil: g.magnetUntil,
    magneticPaddleUntil: g.magneticPaddleUntil,
    weaponCd: g.weaponCd,
    spawnTimer: g.spawnTimer,
    skyDropTimer: g.skyDropTimer,
    focusPulseTimer: g.focusPulseTimer,
    focusAlertShown: g.focusAlertShown,
    lastClutchTime: g.lastClutchTime,
    boomQueue: g.boomQueue.map((q) => ({ ...q })),
    sparkQueue,
    minibosses: g.minibosses,
    mbGroupSeq: g.mbGroupSeq,
    mouthBubbles: g.mouthBubbles,
    mouthBubbleTimer: g.mouthBubbleTimer,
    mouthX: g.mouthX,
    mouthY: g.mouthY,
    fishMouth: g.fishMouth,
    activeChallenge: g.activeChallenge,
    boss: {
      boss: g.bossSys.boss,
      boss2: g.bossSys.boss2,
      lastDefeatedPartner: g.bossSys.lastDefeatedPartner ?? null,
      phases: { ...g.bossSys.phases },
    },
  }
}

/** Сохраняет текущую активную кампанию в localStorage. */
export function saveCampaignState(g: Game): void {
  const snap = buildCampaignSaveSnapshot(g)
  if (!snap) return
  try {
    lsSet(CAMPAIGN_SAVE_LS_KEY, JSON.stringify(snap))
  } catch {
    /* ignore serialization/quota errors */
  }
}

/** Удаляет сохранённую кампанию (при победе, поражении, рестарте или сбросе). */
export function clearCampaignSave(): void {
  lsRemove(CAMPAIGN_SAVE_LS_KEY)
}

/** Загружает и валидирует снимок сохранённой кампании из localStorage. */
export function loadCampaignSave(): CampaignSaveSnapshot | null {
  const raw = lsGet(CAMPAIGN_SAVE_LS_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object") return null
    const snap = parsed as Partial<CampaignSaveSnapshot>
    if (snap.version !== CAMPAIGN_SAVE_VERSION) return null
    if (
      !snap.campaign ||
      !Array.isArray(snap.campaign.nodes) ||
      !Array.isArray(snap.campaign.edges) ||
      snap.campaign.nodes.length === 0
    ) {
      return null
    }
    if (typeof snap.campaignPlayerId !== "number" || snap.campaignPlayerId < 0) return null
    if (typeof snap.lives !== "number" || snap.lives <= 0) return null
    return snap as CampaignSaveSnapshot
  } catch {
    return null
  }
}

/** Краткая сводка сохранённой кампании для отображения кнопки продолжения в меню. */
export function getSavedCampaignSummary(): SavedCampaignSummary | null {
  const snap = loadCampaignSave()
  if (!snap) return null
  const node = nodeById(snap.campaign, snap.campaignPlayerId)
  return {
    nodeName: node?.name ?? "КАРТА",
    tier: node?.tier ?? 0,
    tiers: snap.campaign.tiers ?? 1,
    lives: snap.lives,
    score: snap.score ?? 0,
    crystals: snap.crystals ?? 0,
  }
}

function scaleRestoredWorld(g: Game, snap: CampaignSaveSnapshot) {
  const ow = snap.worldW
  const oh = snap.worldH
  if (!ow || !oh || (ow === g.w && oh === g.h)) {
    g.paddle.y = g.h - paddleBottomOffset(g)
    g.paddle.x = clamp(g.paddle.x, g.paddle.w / 2 + 4, g.w - g.paddle.w / 2 - 4)
    return
  }

  const sx = g.w / ow
  const sy = g.h / oh
  for (const b of g.blocks) {
    b.x = clamp(b.x * sx, b.rx + 6, g.w - b.rx - 6)
    b.x0 = clamp(b.x0 * sx, b.rx + 6, g.w - b.rx - 6)
    b.y = clamp(b.y * sy, b.ry + 6, g.h * 0.75)
    if (typeof b.y0 === "number") b.y0 = clamp(b.y0 * sy, b.ry + 6, g.h * 0.75)
    if (typeof b.iceTargetX === "number") b.iceTargetX *= sx
    if (typeof b.iceTargetY === "number") b.iceTargetY *= sy
  }
  for (const ball of g.balls) {
    ball.x = clamp(ball.x * sx, ball.r + 2, g.w - ball.r - 2)
    ball.y = clamp(ball.y * sy, ball.r + 2, g.h - ball.r - 2)
    ball.trail = []
  }
  for (const p of g.powers) {
    p.x = clamp(p.x * sx, 16, g.w - 16)
    p.y = clamp(p.y * sy, 16, g.h - 16)
  }
  for (const pr of g.projectiles) {
    pr.x = clamp(pr.x * sx, 4, g.w - 4)
    pr.y = clamp(pr.y * sy, 4, g.h - 4)
  }
  for (const boss of [g.bossSys.boss, g.bossSys.boss2]) {
    if (!boss) continue
    boss.x = clamp(boss.x * sx, boss.r + 8, g.w - boss.r - 8)
    boss.y = clamp(boss.y * sy, boss.r + 8, g.h * 0.7)
    boss.baseY = clamp(boss.baseY * sy, boss.r + 8, g.h * 0.7)
    if (typeof boss.duoOffset === "number") boss.duoOffset *= sx
    for (const rift of boss.chronoRifts ?? []) {
      rift.x *= sx
      rift.y *= sy
    }
  }
  for (const q of g.boomQueue) {
    q.x *= sx
    q.y *= sy
  }
  g.mouthX *= sx
  g.mouthY *= sy
  g.paddle.x = clamp(g.paddle.x * sx, g.paddle.w / 2 + 4, g.w - g.paddle.w / 2 - 4)
  g.paddle.y = g.h - paddleBottomOffset(g)

  const wasPortrait = oh > ow
  realignOnOrientationChange(g, wasPortrait)
}

/** Восстанавливает состояние кампании из localStorage; возвращает true при успехе. */
export function restoreCampaignState(g: Game): boolean {
  const snap = loadCampaignSave()
  if (!snap) return false

  resetRun(g)
  g.mode = "campaign"
  g.time = typeof snap.time === "number" && snap.time >= 0 ? snap.time : 0
  g.lastCampaignAutosaveAt = g.time

  // Карта и прогресс
  g.campaign = snap.campaign
  g.campaignSeed = snap.campaignSeed ?? snap.campaign.seed
  g.campaignPlayerId = snap.campaignPlayerId
  g.campaignVisited = Array.isArray(snap.campaignVisited) ? [...snap.campaignVisited] : []
  g.campaignVisible = Array.isArray(snap.campaignVisible) ? [...snap.campaignVisible] : []
  g.campaignMbSeen = snap.campaignMbSeen ? { ...snap.campaignMbSeen } : {}
  g.minibossPity = snap.minibossPity ?? 0
  g.campaignModifiers = Array.isArray(snap.campaignModifiers) ? [...snap.campaignModifiers] : []
  if (snap.selectedClass) g.selectedClass = snap.selectedClass
  g.campaignModules = snap.campaignModules ? { ...snap.campaignModules } : {}
  g.campaignRelics = snap.campaignRelics ? { ...snap.campaignRelics } : {}
  g.campaignPerks = snap.campaignPerks ? { ...snap.campaignPerks } : {}
  g.campaignShops = snap.campaignShops ? { ...snap.campaignShops } : {}
  g.campaignShop = snap.campaignShop ?? null
  g.campaignEvent = snap.campaignEvent ?? null
  g.campaignEventData = snap.campaignEventData ?? null
  g.campaignEventTarget = snap.campaignEventTarget ?? -1
  g.campaignSpentEvents = Array.isArray(snap.campaignSpentEvents)
    ? [...snap.campaignSpentEvents]
    : []
  g.campaignTerminalsSeen = Array.isArray(snap.campaignTerminalsSeen)
    ? [...snap.campaignTerminalsSeen]
    : []
  g.campaignPendingBattleNodeId = snap.campaignPendingBattleNodeId ?? null
  g.discoveredModuleModal = snap.discoveredModuleModal ?? null
  g.finalBossDefeated = snap.finalBossDefeated ?? null

  // Показатели и статистика
  g.score = snap.score ?? 0
  g.lives = snap.lives
  g.shield = snap.shield ?? 0
  g.combo = snap.combo ?? 0
  g.level = snap.level ?? 1
  g.crystals = snap.crystals ?? 0
  g.crystalsRunTotal = snap.crystalsRunTotal ?? 0
  g.paddleWidthMult = snap.paddleWidthMult ?? 1
  g.bossCleanHits = snap.bossCleanHits ?? 0
  g.campaignSparkBounceCount = snap.campaignSparkBounceCount ?? 0
  g.bulwarkBlockedThisLevel = Boolean(snap.bulwarkBlockedThisLevel)
  g.overdriveUsedThisRun = Boolean(snap.overdriveUsedThisRun)
  g.darkArenaCleared = Boolean(snap.darkArenaCleared)
  g.newRecord = Boolean(snap.newRecord)
  g.notifiedSynergies = new Set(snap.notifiedSynergies ?? [])
  g.runBossKills = snap.runBossKills ?? 0
  g.runLivesLost = snap.runLivesLost ?? 0
  g.runChargedBounces = snap.runChargedBounces ?? 0
  g.runSparkKills = snap.runSparkKills ?? 0
  g.runBlocksDestroyed = snap.runBlocksDestroyed ?? 0
  g.runBlocksScore = snap.runBlocksScore ?? 0
  g.runBossesScore = snap.runBossesScore ?? 0
  g.runMaxCombo = snap.runMaxCombo ?? 0
  g.runCritHits = snap.runCritHits ?? 0
  g.runClutchSaves = snap.runClutchSaves ?? 0
  g.runSectorsCleared = snap.runSectorsCleared ?? 0
  g.runFastClears = snap.runFastClears ?? 0
  g.runSectorStartTime = snap.runSectorStartTime ?? 0
  g.levelScoreStart = snap.levelScoreStart ?? 0
  g.levelBlocksStart = snap.levelBlocksStart ?? 0
  g.sectorRankAwardedFor = snap.sectorRankAwardedFor ?? null

  // Боевое состояние
  g.intermediateScore = snap.intermediateScore ?? null
  g.intermediateScoreContinue = snap.intermediateScore ? () => enterMapView(g) : null
  g.activeSpec = snap.activeSpec ?? null
  g.onBossNode = Boolean(snap.onBossNode)
  g.activeBossKind = snap.activeBossKind ?? null
  g.bossDefeated = Boolean(snap.bossDefeated)
  g.bossTransmission = snap.bossTransmission ?? null
  g.bossTransmissionTimer = snap.bossTransmissionTimer ?? 0
  g.levelLostBall = Boolean(snap.levelLostBall)
  g.blocksInitial = Math.max(1, snap.blocksInitial ?? 1)
  g.blocks = Array.isArray(snap.blocks) ? snap.blocks : []
  g.balls = Array.isArray(snap.balls) ? snap.balls : []
  g.powers = Array.isArray(snap.powers) ? snap.powers : []
  g.projectiles = Array.isArray(snap.projectiles) ? snap.projectiles : []

  if (snap.paddle) {
    Object.assign(g.paddle, snap.paddle)
  }
  g.paddle.baseW = clamp(g.w * 0.18, 110, 200) * g.paddleWidthMult
  g.aimAngle = snap.aimAngle ?? -Math.PI / 2
  g.paddleImpulse = snap.paddleImpulse ?? null
  g.chargedImpulseUntil = snap.chargedImpulseUntil ?? 0
  g.wideUntil = snap.wideUntil ?? 0
  g.slowUntil = snap.slowUntil ?? 0
  g.fastUntil = snap.fastUntil ?? 0
  g.shrinkUntil = snap.shrinkUntil ?? 0
  g.laserUntil = snap.laserUntil ?? 0
  g.laserArmed = Boolean(snap.laserArmed)
  g.laserArmedUntil =
    snap.laserArmedUntil === "infinity" ? Number.POSITIVE_INFINITY : (snap.laserArmedUntil ?? 0)
  g.laserWasOn = Boolean(snap.laserWasOn)
  g.rocketUntil = snap.rocketUntil ?? 0
  g.fireUntil = snap.fireUntil ?? 0
  g.frostUntil = snap.frostUntil ?? 0
  g.sparkUntil = snap.sparkUntil ?? 0
  g.pierceUntil = snap.pierceUntil ?? 0
  g.explosiveUntil = snap.explosiveUntil ?? 0
  g.bigUntil = snap.bigUntil ?? 0
  g.magnetUntil = snap.magnetUntil ?? 0
  g.magneticPaddleUntil = snap.magneticPaddleUntil ?? 0
  g.weaponCd = snap.weaponCd ?? 0
  g.spawnTimer = snap.spawnTimer ?? 18
  g.skyDropTimer = snap.skyDropTimer ?? 22
  g.focusPulseTimer = snap.focusPulseTimer ?? 0
  g.focusAlertShown = Boolean(snap.focusAlertShown)
  g.lastClutchTime = snap.lastClutchTime ?? -999
  g.boomQueue = Array.isArray(snap.boomQueue) ? snap.boomQueue : []
  g.sparkQueue = (snap.sparkQueue ?? [])
    .map((hit) => {
      const block = g.blocks[hit.blockIndex]
      return block ? { block, from: hit.from, at: hit.at } : null
    })
    .filter((hit): hit is NonNullable<typeof hit> => hit !== null)

  g.minibosses = Array.isArray(snap.minibosses) ? snap.minibosses : []
  g.mbGroupSeq = snap.mbGroupSeq ?? 0
  g.mouthBubbles = Array.isArray(snap.mouthBubbles) ? snap.mouthBubbles : []
  g.mouthBubbleTimer = snap.mouthBubbleTimer ?? 0
  g.mouthX = snap.mouthX ?? 0
  g.mouthY = snap.mouthY ?? 0
  g.fishMouth = Boolean(snap.fishMouth)
  g.activeChallenge = snap.activeChallenge ?? null

  g.bossSys.clear()
  if (snap.boss?.phases) {
    g.bossSys.phases = { ...snap.boss.phases }
  }
  g.bossSys.boss = snap.boss?.boss ?? null
  g.bossSys.boss2 = snap.boss?.boss2 ?? null
  g.bossSys.lastDefeatedPartner = snap.boss?.lastDefeatedPartner ?? null

  g.input.releaseLock()
  g.input.clearKeys()
  g.banner = null
  g.bannerTimer = 0
  g.transition = 0
  g.countdown = 0
  g.fx.clear()
  g.effectsKey = ""

  if (snap.intermediateScore) {
    g.phase = "playing"
    g.sfx.setUnderwater(false)
  } else if (snap.phase === "playing" || snap.phase === "paused") {
    scaleRestoredWorld(g, snap)
    // Если шары уже были в полёте, открываем паузу — игрок не потеряет мяч сразу после загрузки.
    const allStuck = g.balls.length > 0 && g.balls.every((b) => b.stuck)
    if (snap.phase === "playing" && allStuck) {
      g.phase = "playing"
      g.sfx.setUnderwater(false)
    } else {
      g.phase = "paused"
      g.sfx.setUnderwater(true)
    }
  } else {
    g.phase = "map"
    g.sfx.setUnderwater(false)
  }

  g.sfx.ensure()
  g.sfx.ui()
  applyTrack(g)
  pushHud(g)
  return true
}
