import type { Game } from "../game"
import type { MapPlaylistSpec, PlayerMapSpec } from "../mapSpec"
import { mapSpecToBlocks } from "../mapAdapter"
import { fixedVariant } from "../bossVariants"
import type { CampaignModifierId } from "../campaignModifiers"
import { getDailyRunInfo, markTodayDailyPlayed } from "../daily"
import { daySeed } from "../utils"
import { createEndlessXpState } from "../endlessXp"

import { applyTrack } from "./audioControls"
import { startCampaignMap } from "./campaignFlow"
import {
  clearCampaignSave,
  isCampaignActive,
  restoreCampaignState,
  saveCampaignState,
} from "./campaignSave"
import { pushHud, saveTop, setBanner } from "./hudSync"
import { buildBossRushStage, buildWave, serveBall, BOSS_RUSH_SEQUENCE } from "./levelBuild"
import { applyUpgrades, addCoins } from "./progress"
import { resetRun } from "./runFlow"

/** Старт забега: генерирует карту кампании и открывает экран карты (фог войны). */
export function startGame(g: Game, modifiers?: CampaignModifierId[]) {
  g.sfx.ensure()
  g.sfx.ui()
  clearCampaignSave()
  g.mode = "campaign"
  g.wave = 0
  g.waveSpec = null
  resetRun(g)
  g.campaignModifiers = modifiers ? [...modifiers] : []
  if (g.campaignModifiers.includes("ironman")) {
    g.lives = 1
  }
  startCampaignMap(g)
}

/** Восстанавливает сохранённую незавершённую кампанию при возврате из меню или после перезагрузки. */
export function resumeCampaign(g: Game): boolean {
  return restoreCampaignState(g)
}

/** Старт ежедневного испытания (Daily Run): единый суточный сид, фиксированные мутаторы. */
export function startDaily(g: Game, date = new Date()) {
  g.sfx.ensure()
  g.sfx.ui()
  g.mode = "daily"
  g.wave = 0
  g.waveSpec = null
  resetRun(g)
  const daily = getDailyRunInfo(date)
  g.campaignModifiers = [...daily.modifiers]
  if (g.campaignModifiers.includes("ironman")) {
    g.lives = 1
  }
  g.campaignSeed = daily.campaignSeed
  markTodayDailyPlayed(date)
  startCampaignMap(g)
  setBanner(g, `ЕЖЕДНЕВНОЕ ИСПЫТАНИЕ — ${daily.dateFormatted}`)
  pushHud(g)
}

export function startEndless(g: Game) {
  g.sfx.ensure()
  g.sfx.ui()
  g.mode = "endless"
  g.wave = 1
  g.waveSpec = { name: "ВОЛНА 1", speed: 400 }
  resetRun(g)
  /* Сид черновика фиксируется на старте: наборы опций совпадают у всех, кто
     начал забег в тот же день, и не зависят от порядка кликов. */
  g.draftSeed = daySeed()
  buildWave(g, 1)
  /* Чистый лист («Выживание в Бездне», T-073): купленные в меню мета-апгрейды
     не накладываются. Игрок начинает в базовой комплектации с 3 жизнями. */
  g.lives = 3
  g.shield = 0
  g.paddleWidthMult = 1
  g.laserArmed = false
  g.laserArmedUntil = 0
  g.laserUntil = 0
  g.laserWasOn = false
  g.magnetUntil = 0
  g.endlessXp = createEndlessXpState()
  g.endlessPendingLevelUps = 0
  g.endlessUpgrades = {}
  g.endlessEvolutions = {}
  g.endlessVortexCoins = 0
  g.orbitalArmadaCooldown = 0
  g.endlessShieldTimer = 0
  g.endlessStartTime = g.time
  g.endlessMilestonesTriggered = {}
  g.endlessThreatTime = 0
  g.endlessSurvivalSeconds = 0
  g.endlessMeteorTimer = 0
  g.endlessMeteorSpawnCooldown = 0

  g.runSectorStartTime = g.time
  g.levelScoreStart = g.score
  g.levelBlocksStart = g.runBlocksDestroyed ?? 0
  serveBall(g)
  g.phase = "playing"
  applyTrack(g)
  setBanner(g, "ВЫЖИВАНИЕ В БЕЗДНЕ — УРОВЕНЬ 1")
  pushHud(g)
}

/** Старт режима «Босс-раш» (Boss Rush): 8 последовательных боссов подряд. */
export function startBossRush(g: Game) {
  g.sfx.ensure()
  g.sfx.ui()
  g.mode = "boss_rush"
  g.bossRushIndex = 0
  g.bossRushStartTime = g.time
  g.wave = 0
  g.waveSpec = null
  resetRun(g)
  g.mode = "boss_rush"
  g.lives = 4
  buildBossRushStage(g, 0)
  applyUpgrades(g)
  if (g.tacticalModules.magnetStart) {
    g.magnetUntil = g.time + 4 * (g.upgrades.magnet ?? 0)
  }
  g.laserArmed = (g.upgrades.laser ?? 0) > 0
  g.laserArmedUntil = g.laserArmed ? Number.POSITIVE_INFINITY : 0
  const firstKind = BOSS_RUSH_SEQUENCE[0]
  const firstName = fixedVariant(firstKind).name
  setBanner(g, `БОСС-РАШ [1/8]: ${firstName}`)
  serveBall(g)
  g.phase = "playing"
  applyTrack(g)
  pushHud(g)
}

/** Переход к следующему боссу в режиме «Босс-раш». */
export function advanceBossRush(g: Game) {
  g.bossRushIndex += 1
  if (g.bossRushIndex >= BOSS_RUSH_SEQUENCE.length) {
    return
  }
  buildBossRushStage(g, g.bossRushIndex)
  applyUpgrades(g)
  const kind = BOSS_RUSH_SEQUENCE[g.bossRushIndex]
  const name = fixedVariant(kind).name
  setBanner(g, `БОСС-РАШ [${g.bossRushIndex + 1}/8]: ${name}`)
  serveBall(g)
  g.phase = "playing"
  applyTrack(g)
  pushHud(g)
}

/** Starts a single custom-map test run; completion is reported to its caller. */
export function startCustomMap(
  g: Game,
  spec: PlayerMapSpec,
  onComplete?: (result: "won" | "over") => void
) {
  g.sfx.ensure()
  g.sfx.ui()
  g.mode = "custom"
  g.customPlaylist = null
  g.customPlaylistIndex = 0
  g.wave = 0
  g.waveSpec = null
  resetRun(g)
  g.mode = "custom"
  g.customWinCondition = spec.winCondition
  g.onCustomComplete = onComplete ?? null
  g.blocks = mapSpecToBlocks(spec)
  g.customTargetBlocks =
    spec.winCondition.kind === "targets"
      ? spec.winCondition.targetIds.map(
          (id) => g.blocks[spec.blocks.findIndex((block) => block.id === id)]
        )
      : []
  g.blocksInitial = Math.max(1, g.blocks.length)
  applyUpgrades(g)
  g.level = 1
  g.customLevelName = spec.metadata.title
  g.levelLostBall = false
  g.runSectorStartTime = g.time
  serveBall(g)
  g.phase = "playing"
  applyTrack(g)
  setBanner(g, spec.metadata.title)
  pushHud(g)
}

function loadPlaylistMap(g: Game, spec: PlayerMapSpec, level: number, _levelCount?: number) {
  g.customWinCondition = spec.winCondition
  g.blocks = mapSpecToBlocks(spec)
  g.customTargetBlocks =
    spec.winCondition.kind === "targets"
      ? spec.winCondition.targetIds.map(
          (id) => g.blocks[spec.blocks.findIndex((block) => block.id === id)]
        )
      : []
  g.blocksInitial = Math.max(1, g.blocks.length)
  g.level = level
  g.customLevelName = spec.metadata.title
  g.levelLostBall = false
  g.runSectorStartTime = g.time
  serveBall(g)
  g.phase = "playing"
  applyTrack(g)
  setBanner(g, spec.metadata.title)
  pushHud(g)
}

export function startCustomPlaylist(
  g: Game,
  playlist: MapPlaylistSpec,
  onComplete?: (result: "won" | "over") => void
) {
  if (playlist.maps.length === 0) return
  g.sfx.ensure()
  g.sfx.ui()
  g.mode = "custom"
  g.customPlaylist = playlist
  g.customPlaylistIndex = 0
  g.onCustomComplete = onComplete ?? null
  resetRun(g)
  g.mode = "custom"
  applyUpgrades(g)
  loadPlaylistMap(g, playlist.maps[0]!, 1, playlist.maps.length)
}

export function advanceCustomPlaylist(g: Game): boolean {
  if (!g.customPlaylist) return false
  g.customPlaylistIndex += 1
  if (g.customPlaylistIndex >= g.customPlaylist.maps.length) {
    return false
  }
  const nextMap = g.customPlaylist.maps[g.customPlaylistIndex]!
  loadPlaylistMap(g, nextMap, g.customPlaylistIndex + 1, g.customPlaylist.maps.length)
  return true
}

export function toMenu(g: Game) {
  g.sfx.ui()
  g.input.releaseLock()
  const suspendingCampaign = isCampaignActive(g)
  if (suspendingCampaign) {
    saveCampaignState(g)
  } else {
    if (g.mode !== "custom") saveTop(g)
    if (g.mode === "daily" && g.crystalsRunTotal > 0) {
      const mult = g.campaignRelics.relicConverter ? 1.5 : 1.0
      const earnedCoins = Math.round(g.crystalsRunTotal * mult)
      if (earnedCoins > 0) {
        addCoins(g, earnedCoins)
      }
    }
  }
  g.crystals = 0
  g.crystalsRunTotal = 0
  g.campaignRelics = {}
  g.campaignSparkBounceCount = 0
  g.phase = "menu"
  g.mode = "campaign"
  g.bossRushIndex = 0
  g.bossRushStartTime = 0
  g.customWinCondition = null
  g.customTargetBlocks = []
  g.customPlaylist = null
  g.customPlaylistIndex = 0
  g.onCustomComplete = null
  g.campaign = null
  g.campaignMbSeen = {}
  g.minibossPity = 0
  g.campaignEvent = null
  g.campaignEventTarget = -1
  g.campaignSpentEvents = []
  g.campaignPlayerId = -1
  g.campaignVisited = []
  g.campaignVisible = []
  g.activeSpec = null
  g.onBossNode = false
  g.campaignModifiers = []
  g.draftModifiers = []
  g.waveDraft = null
  g.endlessXp = null
  g.endlessPendingLevelUps = 0
  g.endlessUpgrades = {}
  g.endlessEvolutions = {}
  g.endlessVortexCoins = 0
  g.orbitalArmadaCooldown = 0
  g.endlessShieldTimer = 0
  g.endlessStartTime = g.time
  g.endlessMilestonesTriggered = {}
  g.endlessThreatTime = 0
  g.endlessSurvivalSeconds = 0
  g.endlessMeteorTimer = 0
  g.endlessMeteorSpawnCooldown = 0
  g.activeChallenge = null
  applyTrack(g)
  g.balls = []
  g.blocks = []
  g.powers = []
  g.projectiles = []
  g.bossSys.clear()
  g.boomQueue = []
  g.banner = null
  g.fx.clear()
  g.shake = 0
  g.flash = 0
  g.hitStop = 0
  g.sfx.setUnderwater(false)
  pushHud(g)
}

/** Завершить тест пользовательской карты и сообщить вызывающей стороне о выходе. */
export function stopCustomMap(g: Game) {
  if (g.mode !== "custom") return
  const callback = g.onCustomComplete
  toMenu(g)
  callback?.("over")
}

export function togglePause(g: Game) {
  if (g.intermediateScore || g.waveDraft) return
  if (g.phase === "playing") {
    g.phase = "paused"
    g.input.keys.space = false
    g.input.releaseLock()
    g.sfx.setUnderwater(true)
    g.sfx.ui()
    saveCampaignState(g)
  } else if (g.phase === "paused") {
    g.phase = "playing"
    g.countdown = 3
    g.sfx.setUnderwater(false)
    g.sfx.ui()
  }
  pushHud(g)
}
