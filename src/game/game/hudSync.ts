import type { Game } from "../game"
import { evaluateAch } from "../achievements"
import { LEVELS } from "../levels"
import { lsSet } from "../utils"
import { UPGRADE_DEFS } from "../upgrades"
import type { ScoreEntry } from "../types"
import { formatChallengeHud } from "../campaignChallenges"
import { getActiveRelicIds } from "../campaignRelics"
import { getActiveModuleIds } from "../campaignModules"
import { getActiveSynergies, SYNERGIES_META } from "../synergies"

import { currentMapView } from "./campaignFlow"
import { getSavedCampaignSummary } from "./campaignSave"
import { levelDisplayName } from "./levelBuild"

export function saveTop(g: Game) {
  if (g.score <= 0) return
  const entry: ScoreEntry = { score: g.score, nick: g.nick }
  /* записи, сделанные до появления ника, считаем рекордами текущего игрока */
  const withNick = (list: ScoreEntry[]): ScoreEntry[] =>
    g.nick ? list.map((e) => (e.nick ? e : { ...e, nick: g.nick })) : list
  if (g.mode === "endless") {
    const survivalSeconds = Math.max(0, Math.round(g.time - (g.endlessStartTime ?? g.time)))
    const endlessEntry: ScoreEntry = { ...entry, timeSeconds: survivalSeconds }
    g.topEndless = withNick([...g.topEndless, endlessEntry])
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
    lsSet("sharoboy-top-endless", JSON.stringify(g.topEndless))
  } else if (g.mode === "daily") {
    g.topDaily = withNick([...g.topDaily, entry])
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
    lsSet("sharoboy-top-daily", JSON.stringify(g.topDaily))
  } else if (g.mode === "boss_rush") {
    g.topBossRush = withNick([...g.topBossRush, entry])
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
    lsSet("sharoboy-top-bossrush", JSON.stringify(g.topBossRush))
  } else {
    g.top = withNick([...g.top, entry])
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
    lsSet("sharoboy-top", JSON.stringify(g.top))
  }
}

export function syncEffectsHud(g: Game) {
  const t = g.time
  const activeSynergies = getActiveSynergies(g)

  // Оповещение игрока при активации новой синергии
  for (const synId of activeSynergies) {
    if (!g.notifiedSynergies.has(synId)) {
      g.notifiedSynergies.add(synId)
      const meta = SYNERGIES_META[synId]
      g.fx.popups.push({
        x: g.w / 2,
        y: g.h * 0.42,
        text: `СИНЕРГИЯ: ${meta.name.toUpperCase()}!`,
        color: meta.color,
        t: 0,
        size: 18,
      })
      g.fx.rings.push({
        x: g.w / 2,
        y: g.h * 0.42,
        r: 10,
        maxR: 90,
        color: meta.glowColor,
        t: 0,
      })
      g.sfx.power()
    }
  }
  for (const synId of g.notifiedSynergies) {
    if (!activeSynergies.includes(synId)) {
      g.notifiedSynergies.delete(synId)
    }
  }

  const key = [
    t < g.wideUntil ? 1 : 0,
    t < g.slowUntil ? 1 : 0,
    t < g.fastUntil ? 1 : 0,
    t < g.shrinkUntil ? 1 : 0,
    t < g.laserUntil ? 1 : 0,
    g.laserArmed ? 1 : 0,
    t < g.rocketUntil ? 1 : 0,
    t < g.fireUntil ? 1 : 0,
    t < g.frostUntil ? 1 : 0,
    t < g.sparkUntil ? 1 : 0,
    t < g.pierceUntil ? 1 : 0,
    t < g.explosiveUntil ? 1 : 0,
    t < g.bigUntil ? 1 : 0,
    t < g.magnetUntil ? 1 : 0,
    !g.settings?.chargedBounce
      ? 0
      : (g.paddle.charge ?? 0) >= 1
        ? 2
        : (g.paddle.charge ?? 0) > 0
          ? 1
          : 0,
    activeSynergies.join(","),
  ].join("")
  if (key !== g.effectsKey) {
    g.effectsKey = key
    pushHud(g)
  }
}

export function pushHud(g: Game) {
  const fresh = evaluateAch({
    score: g.score,
    combo: g.combo,
    wave: g.wave,
    won: g.phase === "won",
    bossKills: g.runBossKills,
    livesLost: g.runLivesLost,
    coins: g.coins,
    upgradeLevels: Object.values(g.upgrades).reduce((a, b) => a + b, 0),
    upgradesMaxed: UPGRADE_DEFS.every((d) => (g.upgrades[d.id] ?? 0) >= d.max),
    sparkKills: g.runSparkKills,
    chargedBounces: g.runChargedBounces,
    darkArenaCleared: g.darkArenaCleared,
    defeatedMinibossKinds: g.defeatedMinibossKinds,
  })
  if (fresh.length) {
    g.achQueue.push(...fresh.map((a) => a.id))
    g.sfx.achievement()
  }
  g.onHud({
    phase: g.phase,
    score: g.score,
    best: g.best,
    lives: g.lives,
    level: g.mode === "endless" ? g.wave : g.level,
    levelCount:
      g.mode === "boss_rush"
        ? 8
        : g.mode === "custom" && g.customPlaylist
          ? g.customPlaylist.maps.length
          : g.mode === "endless"
            ? -1
            : (g.campaign?.tiers ?? LEVELS.length),
    levelName: levelDisplayName(g),
    mode: g.mode,
    wave: g.wave,
    combo: g.combo,
    blocksLeft: g.blocks.length,
    muted: g.sfx.muted,
    musicMuted: g.sfx.musicMuted,
    musicVolume: g.sfx.musicVolume,
    sfxVolume: g.sfx.sfxVolume,
    banner: g.banner,
    stuck: g.balls.some((b) => b.stuck),
    newRecord: g.newRecord,
    shield: g.shield,
    wideOn: g.time < g.wideUntil,
    slowOn: g.time < g.slowUntil,
    fastOn: g.time < g.fastUntil,
    shrinkOn: g.time < g.shrinkUntil,
    laserOn: g.time < g.laserUntil || g.laserArmed,
    laserArmed: g.laserArmed,
    rocketOn: g.time < g.rocketUntil,
    fireOn: g.time < g.fireUntil || (Boolean(g.campaignRelics?.relicFire) && g.combo >= 3),
    frostOn: g.time < g.frostUntil,
    sparkOn: g.time < g.sparkUntil,
    pierceOn: g.time < g.pierceUntil,
    explosiveOn: g.time < g.explosiveUntil,
    bigOn: g.time < g.bigUntil,
    magnetOn: g.time < g.magnetUntil,
    coins: g.coins,
    crystals: g.crystals,
    metaCrystals: g.metaCrystals ?? 0,
    cosmetics: g.cosmetics,
    upgrades: { ...g.upgrades },
    tacticalModules: { ...g.tacticalModules },
    activeRelics: getActiveRelicIds(g.campaignRelics),
    campaignModules: getActiveModuleIds(g.campaignModules),
    selectedClass: g.selectedClass,
    unlockedClasses: g.unlockedClasses,
    unlockedBlueprints: g.unlockedBlueprints,
    discoveredModuleModal: g.discoveredModuleModal,
    savedCampaign: g.phase === "menu" ? getSavedCampaignSummary() : null,
    activeSynergies: getActiveSynergies(g),
    top: g.top,
    topEndless: g.topEndless,
    topDaily: g.topDaily,
    topBossRush: g.topBossRush,
    bossRushIndex: g.bossRushIndex,
    map: currentMapView(g),
    campaignEvent: g.campaignEvent,
    campaignEventData: g.campaignEventData,
    campaignPendingBattle: g.campaignPendingBattleNodeId !== null,
    campaignShop: g.campaignShop,
    campaignModifiers: g.campaignModifiers?.length ? [...g.campaignModifiers] : undefined,
    activeChallenge: g.activeChallenge ? formatChallengeHud(g.activeChallenge) : null,
    waveDraft: g.waveDraft,
    draftModifiers: g.draftModifiers?.length ? [...g.draftModifiers] : undefined,
    endlessXp: g.mode === "endless" && g.endlessXp ? { ...g.endlessXp } : null,
    endlessUpgrades:
      g.mode === "endless" && g.endlessUpgrades ? { ...g.endlessUpgrades } : undefined,
    endlessEvolutions:
      g.mode === "endless" && g.endlessEvolutions
        ? Object.keys(g.endlessEvolutions).filter((k) => g.endlessEvolutions[k])
        : undefined,
    orbitalArmadaCooldown: g.mode === "endless" ? g.orbitalArmadaCooldown : undefined,
    endlessSurvivalSeconds:
      g.mode === "endless"
        ? Math.max(0, Math.round(g.time - (g.endlessStartTime ?? g.time)))
        : undefined,
    endlessThreatTime: g.mode === "endless" ? g.endlessThreatTime : undefined,
    bossTransmission: g.bossTransmission,
    bossDialog: g.bossTransmission,
    finalBossDefeated: g.finalBossDefeated,
    scoreBreakdown: g.scoreBreakdown,
    intermediateScore: g.intermediateScore,
    charge: g.settings?.chargedBounce ? (g.paddle.charge ?? 0) : 0,
    newAchievements: g.achQueue.splice(0),
  })
}

export function setBanner(g: Game, text: string) {
  g.banner = text
  g.bannerTimer = 2.2
  g.transition = 0.5
}

/* ---------- отрисовка ---------- */
