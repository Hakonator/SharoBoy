import type { Game } from "../game"
import { BASE_BALL_RADIUS, BIG_BALL_RADIUS } from "../physics"
import { LEVELS } from "../levels"
import { rand, lsSet } from "../utils"
import { nodeById } from "../campaignMap"
import { computeRunMultipliers, hasModifier, CAMPAIGN_MODIFIERS_MAP } from "../campaignModifiers"
import type { CampaignModifierId } from "../campaignModifiers"
import {
  DRAFT_MAX_PICKS,
  DRAFT_MODIFIER_IDS,
  applyDraftPick,
  isDraftWave,
  rollDraftOptions,
} from "../endlessDraft"
import {
  applyEndlessEvolution,
  applyEndlessMutation,
  ENDLESS_MUTATIONS,
  type EndlessMutationId,
  isEndlessEvolutionId,
  isEndlessMutationId,
} from "../endlessMutations"
import { gainEndlessXp, openLevelUpDraft } from "../endlessXp"
import { recordChallengeBallLost, recordChallengeShieldLost } from "../campaignChallenges"
import { recordQuestProgress } from "../dailyQuests"
import { isAbsoluteBulwarkActive } from "../synergies"
import { triggerHaptic } from "../haptics"
import { fixedVariant } from "../bossVariants"
import {
  applyFinalScoreBreakdown,
  computeScoreBreakdown,
  computeSectorRank,
  resetRunStats,
  sectorRankCrystals,
  FAST_CLEAR_PAR_SECONDS,
} from "../scoreBreakdown"
import { awardCampaignModule } from "../campaignModules"
import { hasBlueprint } from "../campaignBlueprints"

import { applyTrack } from "./audioControls"
import { enterMapView } from "./campaignFlow"
import { clearCampaignSave, saveCampaignState } from "./campaignSave"
import { pushHud, saveTop, setBanner } from "./hudSync"
import { buildLevel, buildWave, serveBall, BOSS_RUSH_SEQUENCE } from "./levelBuild"
import { advanceCustomPlaylist, advanceBossRush } from "./modes"
import { blockTop } from "./paddleControl"
import { addCoins, addMetaCrystals } from "./progress"

export function resetRun(g: Game) {
  resetRunStats(g)
  g.intermediateScore = null
  g.intermediateScoreContinue = null
  /* Черновик бесконечного режима живёт ровно один забег. */
  g.draftModifiers = []
  g.waveDraft = null
  g.draftWaveHandled = 0
  g.endlessXp = null
  g.endlessPendingLevelUps = 0
  g.endlessUpgrades = {}
  g.endlessEvolutions = {}
  g.endlessVortexCoins = 0
  g.orbitalArmadaCooldown = 0
  g.endlessShieldTimer = 0
  g.levelScoreStart = 0
  g.levelBlocksStart = 0
  g.customWinCondition = null
  g.customTargetBlocks = []
  g.onCustomComplete = null
  g.bossSys.clear()
  g.boomQueue = []
  g.campaign = null
  g.campaignPlayerId = -1
  g.campaignVisited = []
  g.campaignVisible = []
  g.campaignTerminalsSeen = []
  g.campaignPendingBattleNodeId = null
  g.campaignShop = null
  g.campaignShops = {}
  g.campaignEventData = null
  g.campaignPerks = {}
  g.campaignRelics = {}
  g.campaignSparkBounceCount = 0
  g.bulwarkBlockedThisLevel = false
  g.overdriveUsedThisRun = false
  g.notifiedSynergies?.clear()
  g.activeSpec = null
  g.onBossNode = false
  g.activeChallenge = null
  g.score = 0
  g.lives = 3 + (g.upgrades.life ?? 0)
  g.combo = 0
  g.level = 1
  g.newRecord = false
  g.runBossKills = 0
  g.runLivesLost = 0
  g.runChargedBounces = 0
  g.runSparkKills = 0
  g.darkArenaCleared = false
  g.debugBallDamage = 1
  g.fx.clear()
  g.powers = []
  g.projectiles = []
  /* Ракетка начинает партию по центру: шар клеится на неё в serveBall,
       и они появляются вместе, а не в разных концах поля. */
  g.paddle.x = g.w / 2
  g.paddle.vx = 0
  g.paddle.rot = 0
  g.paddleImpulse = null
  g.prevLeftDown = false
  g.prevRightDown = false
  g.wideUntil = 0
  g.slowUntil = 0
  g.fastUntil = 0
  g.shrinkUntil = 0
  g.laserUntil = 0
  g.laserArmed = false
  g.rocketUntil = 0
  g.fireUntil = 0
  g.frostUntil = 0
  g.sparkUntil = 0
  g.pierceUntil = 0
  g.explosiveUntil = 0
  g.bigUntil = 0
  for (const b of g.balls) {
    if (b.r === BIG_BALL_RADIUS) b.r = BASE_BALL_RADIUS
  }
  g.sparkQueue = []
  g.magnetUntil = 0
  g.magneticPaddleUntil = 0
  g.aimAngle = -Math.PI / 2
  g.shield = (g.upgrades.shieldStart ?? 0) > 0 ? 1 : 0
  g.bossCleanHits = 0
  g.weaponCd = 0
  g.effectsKey = ""
  g.transition = 0
  g.sfx?.setUnderwater?.(false)
  g.sfx?.setBattleIntensity?.("calm")
}

export function launch(g: Game) {
  let launched = false
  for (const b of g.balls) {
    if (b.stuck) {
      b.stuck = false
      const ang = g.isAimGuideActive() ? g.aimAngle : -Math.PI / 2 + rand(-0.3, 0.3)
      b.vx = Math.cos(ang) * b.speed
      b.vy = Math.sin(ang) * b.speed
      launched = true
    }
  }
  if (launched) {
    g.sfx.launch()
    g.input?.consumeTapFire()
    if (g.input) g.input.keys.space = false
    pushHud(g)
  }
}

/* ---------- построение уровней ---------- */

export function addScore(g: Game, n: number, x: number, y: number, color: string, size: number) {
  const { scoreMultiplier } = computeRunMultipliers(g.campaignModifiers)
  const finalN = Math.round(n * scoreMultiplier)
  g.score += finalN
  g.runBlocksScore = (g.runBlocksScore ?? 0) + finalN
  if (g.score > g.best) {
    g.best = g.score
    g.newRecord = true
    lsSet("sharoboy-best", String(g.best))
  }
  g.fx.popups.push({ x, y, text: `+${finalN}`, color, t: 0, size })
}

/* ---------- хост для BossSystem ---------- */

/** Начисление очков без попапа и проверки рекорда (как было в damageBoss/killBoss). */
export function addRawScore(g: Game, n: number) {
  g.score += n
  g.runBossesScore = (g.runBossesScore ?? 0) + n
}

/** Смерть босса засчитана в статистику партии (для достижений). */
export function onBossKilled(g: Game) {
  g.runBossKills++
  // Задания дня: «Казнь босса» считает победы над боссами в любом режиме (T-059).
  recordQuestProgress({ bossKills: 1 })
  if (g.mode === "endless" && !g.debugBossType) {
    if (g.endlessXp) {
      gainEndlessXp(g, 100)
    }
    g.bossDefeated = false
    return
  }
  /* Победа над боссом сама по себе закрывает уровень: `updateStep` считает
     `bossDefeated` достаточным условием и не ждёт зачистки остатков арены. */
  g.bossDefeated = true
}

/* ---------- переходы ---------- */

/** Прекращает стрельбу и снимает все эффекты оружия и очередей при победе / завершении уровня. */
export function stopWeaponsAndAura(g: Game): void {
  g.weaponsSys?.stop?.()
  g.laserUntil = 0
  g.laserArmed = false
  g.laserArmedUntil = 0
  g.laserWasOn = false
  g.rocketUntil = 0
  g.weaponCd = 0
  g.projectiles = []
  if (g.fx) {
    g.fx.lightnings = []
  }
  if (g.sparkQueue) {
    g.sparkQueue.length = 0
  }
  if (g.boomQueue) {
    g.boomQueue.length = 0
  }
  g.sfx?.setBattleIntensity?.("calm")
}

export function onLevelCleared(g: Game) {
  stopWeaponsAndAura(g)
  if (hasModifier(gameModifiers(g), "dark_arena")) {
    g.darkArenaCleared = true
  }
  g.runSectorsCleared = (g.runSectorsCleared ?? 0) + 1
  if (
    g.runSectorStartTime > 0 &&
    g.time - g.runSectorStartTime <= FAST_CLEAR_PAR_SECONDS &&
    !g.levelLostBall
  ) {
    g.runFastClears = (g.runFastClears ?? 0) + 1
  }
  if (!g.levelLostBall) {
    g.score += 500
    if (g.score > g.best) {
      g.best = g.score
      g.newRecord = true
      lsSet("sharoboy-best", String(g.best))
    }
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.42,
      text: "ЧИСТО! +500",
      color: "#5dffb0",
      t: 0,
      size: 26,
    })
    g.sfx.power()
  }
  g.flash = 1
  g.hitStop = Math.max(g.hitStop, 0.35)
  if (g.mode === "custom") {
    if (g.customPlaylist && g.customPlaylistIndex + 1 < g.customPlaylist.maps.length) {
      g.score += 500
      g.lives = Math.min(g.lives + 1, 5)
      g.sfx.levelClear()
      showIntermediateScore(g, () => advanceCustomPlaylist(g), {
        title: `УРОВЕНЬ ${g.level} ПРОЙДЕН`,
        subtitle: `Мини-кампания: ${g.customPlaylist.metadata.title}`,
      })
      return
    }
    applyFinalScoreBreakdown(g)
    finishCustomRun(g, "won")
    return
  }
  if (g.mode === "endless") {
    g.score += 200 + g.wave * 50
    g.lives = Math.min(g.lives + 1, 5)
    g.sfx.levelClear()
    showIntermediateScore(g, () => advanceEndlessWave(g), {
      title: `ВОЛНА ${g.wave} ЗАВЕРШЕНА`,
      subtitle: g.wave % 5 === 0 ? "Волна босса пройдена!" : "Бесконечный режим",
    })
    return
  }
  if (g.mode === "boss_rush") {
    g.score += 1500 + g.bossRushIndex * 350
    g.lives = Math.min(g.lives + 1, 5)
    g.sfx.levelClear()
    const nextIdx = g.bossRushIndex + 1
    if (nextIdx < BOSS_RUSH_SEQUENCE.length) {
      const nextKind = BOSS_RUSH_SEQUENCE[nextIdx]
      const nextName = fixedVariant(nextKind).name
      showIntermediateScore(g, () => advanceBossRush(g), {
        title: `БОСС ${g.bossRushIndex + 1}/8 ПОВЕРЖЕН!`,
        subtitle: `Следующий противник: ${nextName}`,
      })
      return
    }
    saveTop(g)
    applyFinalScoreBreakdown(g)
    g.phase = "won"
    addMetaCrystals(g, 250)
    g.input.releaseLock()
    pushHud(g)
    return
  }
  if (g.mode === "campaign" && g.campaign) {
    if (g.onBossNode) {
      g.onBossNode = false
      const isFinalBoss = !g.campaign || g.campaignPlayerId === g.campaign.bossId
      if (isFinalBoss) {
        if (!g.finalBossDefeated && g.activeBossKind) {
          g.finalBossDefeated = g.activeBossKind
        }
        // Финальный босс карты повержен — забег пройден.
        applyFinalScoreBreakdown(g)
        g.phase = "won"
        const mult = g.campaignRelics.relicConverter ? 1.5 : 1.0
        const earnedCoins = Math.round(g.crystalsRunTotal * mult)
        if (earnedCoins > 0) {
          addCoins(g, earnedCoins)
        }
        g.crystalsRunTotal = 0
        addMetaCrystals(g, 150)
        clearCampaignSave()
        g.input.releaseLock()
        applyTrack(g)
        g.sfx.win()
        // Эпилог: бронестворки станции раскрываются, крио-биогель стравливается
        // в вакуум — сцена финального экрана звучит синхронно с анимацией.
        g.sfx.stationHatch()
        g.sfx.gelVent()
        saveTop(g)
        pushHud(g)
        return
      }

      // Промежуточный босс Акта или дуо-босс квест-ветки повержен
      const currentNode = g.campaign ? nodeById(g.campaign, g.campaignPlayerId) : undefined
      if (currentNode?.isDuoBoss) {
        const veinMult = 1 + 0.25 * (g.upgrades.crystalVein ?? 0)
        addMetaCrystals(g, 40)
        g.addCrystals(Math.round(50 * veinMult))
        awardCampaignModule(g, undefined, "ДУО-БОСС")
        if (g.shield < 3) {
          g.shield++
        }
        g.fx.popups.push({
          x: g.w / 2,
          y: g.h * 0.45,
          text: "ДУО-БОСС ПОВЕРЖЕН! +40 💠",
          color: "#c084fc",
          t: 0,
          size: 24,
        })
        g.sfx.win()
        showIntermediateScore(g, () => enterMapView(g), {
          title: "ДУО-БОСС ПОВЕРЖЕН!",
          metaCrystals: 40,
          eventDescription:
            "Парный титан сокрушен! Командный протокол синхронизации противников распался на искрящиеся обломки. В центральном отсеке обнаружен ценный боевой модуль челнока.",
        })
        return
      }

      const actNumber = currentNode && currentNode.tier < 15 ? 1 : 2
      const actReward = actNumber === 1 ? 25 : 50
      addMetaCrystals(g, actReward)
      if (g.shield < 3) {
        g.shield++
      }
      g.fx.popups.push({
        x: g.w / 2,
        y: g.h * 0.45,
        text: `АКТ ${actNumber === 1 ? "I" : "II"} ПРОЙДЕН! +${actReward} 💠`,
        color: "#38bdf8",
        t: 0,
        size: 24,
      })
      g.sfx.levelClear()
      showIntermediateScore(g, () => enterMapView(g), {
        title: `АКТ ${actNumber === 1 ? "I" : "II"} — БОСС ПОВЕРЖЕН!`,
        metaCrystals: actReward,
        eventDescription:
          actNumber === 1
            ? "Электрический гул утих, и фильтры, перегонявшие густой биогель, замерли. В наступившей тишине слышно лишь, как где-то глубоко внутри станции отсчитывают циклы её спящие системы. Первая преграда пройдена, но воздух — или то, что здесь его заменяет — стал заметно тяжелее."
            : "Бой окончен, и в глубинах коллектора памяти впервые за эпоху воцарился порядок. Данные, прежде запертые в «стазисе», начинают струиться по каналам, проливая мягкое, пульсирующее сияние на путь впереди. Это больше не просто путь сквозь тьму — это дорога к истине, которая уже совсем близко, и кажется, что даже сами стены станции стали чуть менее враждебными.",
      })
      return
    }
    // Обычный или элитный узел зачищен: награда кристаллами и щитом
    const currentNode = g.campaign ? nodeById(g.campaign, g.campaignPlayerId) : undefined
    const challenge = g.activeChallenge
    const veinMult = 1 + 0.25 * (g.upgrades.crystalVein ?? 0)

    if (challenge) {
      const isSuccess = !challenge.failed
      const meta = isSuccess ? challenge.def.rewardMeta : undefined
      const crystals = isSuccess
        ? Math.round(challenge.def.rewardCrystals * veinMult)
        : Math.round(15 * veinMult)

      if (isSuccess) {
        // Успешный взлом схрона / прохождение испытания!
        addMetaCrystals(g, meta!)
        g.addCrystals(crystals)
        if (challenge.def.kind === "blitz_cache") {
          const vaultCoins = hasBlueprint(g, "blueprint_vault") ? 250 : 150
          addCoins(g, vaultCoins)
          awardCampaignModule(g, undefined, "ТАЙНИК СТАНЦИИ")
        } else if (currentNode?.isQuest) {
          awardCampaignModule(g, undefined, "КВЕСТ-ВЕТКА")
        }
        if (g.shield < 3) g.shield++
        const popupText =
          challenge.def.kind === "blitz_cache"
            ? `СХРОН ВЗЛОМАН! +${meta} 💠 +${crystals} 💎 +150 🪙`
            : `ИСПЫТАНИЕ ПРОЙДЕНО! +${meta} 💠 +${crystals} 💎`
        g.fx.popups.push({
          x: g.w / 2,
          y: g.h * 0.46,
          text: popupText,
          color: challenge.def.kind === "blitz_cache" ? "#34d399" : "#38bdf8",
          t: 0,
          size: 24,
        })
        g.sfx.win()
      } else {
        // Испытание провалено
        g.addCrystals(crystals)
        const popupText =
          challenge.def.kind === "blitz_cache"
            ? `СХРОН ЗАБЛОКИРОВАН! +${crystals} 💎`
            : `ИСПЫТАНИЕ ПРОВАЛЕНО! +${crystals} 💎`
        g.fx.popups.push({
          x: g.w / 2,
          y: g.h * 0.48,
          text: popupText,
          color: "#f87171",
          t: 0,
          size: 20,
        })
        g.sfx.levelClear()
      }
      g.activeChallenge = null
      const screenTitle =
        challenge.def.kind === "blitz_cache"
          ? isSuccess
            ? "СХРОН УСПЕШНО ВЗЛОМАН!"
            : "ТАЙНИК ЗАБЛОКИРОВАН"
          : isSuccess
            ? "ИСПЫТАНИЕ ПРОЙДЕНО!"
            : "ИСПЫТАНИЕ ЗАВЕРШЕНО"
      showIntermediateScore(g, () => enterMapView(g), {
        title: screenTitle,
        crystals,
        metaCrystals: meta,
      })
      return
    }

    const isChallenge = currentNode?.isChallenge ?? false
    const baseWinCrystals = Math.round((isChallenge ? 40 : 10) * veinMult)
    g.addCrystals(baseWinCrystals)
    if (isChallenge && g.shield < 3) {
      g.shield++
    }
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.48,
      text: isChallenge ? `ИСПЫТАНИЕ! +${baseWinCrystals} 💎` : `ПОБЕДА! +${baseWinCrystals} 💎`,
      color: isChallenge ? "#e879f9" : "#c084fc",
      t: 0,
      size: 22,
    })
    g.sfx.levelClear()
    showIntermediateScore(g, () => enterMapView(g), {
      title: isChallenge ? "ИСПЫТАНИЕ ЗАВЕРШЕНО" : "СЕКТОР ЗАЧИЩЕН",
      subtitle: isChallenge ? "Узел-испытание" : "Боевой сектор",
      crystals: baseWinCrystals,
    })
    return
  }
  g.sfx.levelClear()
  if (g.level >= LEVELS.length) {
    applyFinalScoreBreakdown(g)
    g.phase = "won"
    g.input.releaseLock()
    applyTrack(g)
    g.sfx.win()
    saveTop(g)
    pushHud(g)
    return
  }
  showIntermediateScore(g, () => advanceClassicLevel(g), {
    title: `УРОВЕНЬ ${g.level} ЗАВЕРШЁН`,
    subtitle: LEVELS[g.level - 1]?.name,
  })
}

/**
 * Насколько «Гипер-разгон» ускоряет уже летящий шар при выборе в черновике
 * (совпадает с множителем стартовой скорости в `serveBall`).
 */
const HYPER_SPEED_BALL_MULT = 1.25

/* ---------- черновик мутаторов бесконечного режима (T-056) ---------- */

/**
 * Действующие в текущем забеге мутаторы: выбранные в кампании плюс взятые
 * в черновике бесконечного режима. Именно этот список видят все проверки
 * `hasModifier`; множители очков продолжают считать только `campaignModifiers`,
 * поэтому рекорды бесконечного режима остаются сравнимыми.
 */
export function gameModifiers(g: Game): CampaignModifierId[] {
  if (!g.draftModifiers?.length) return g.campaignModifiers ?? []
  const all = [...(g.campaignModifiers ?? [])]
  for (const id of g.draftModifiers) {
    if (!all.includes(id)) all.push(id)
  }
  return all
}

/**
 * Открывает выбор мутатора после боссовой волны (5, 10, 15…).
 * Возвращает true, если выбор действительно открыт.
 */
export function openWaveDraft(g: Game, clearedWave = g.wave): boolean {
  if (g.mode !== "endless") return false
  if (!isDraftWave(clearedWave)) return false
  if (g.draftWaveHandled === clearedWave) return false
  const taken = g.draftModifiers ?? []
  const options = rollDraftOptions(g.draftSeed || 1, clearedWave, taken)
  g.draftWaveHandled = clearedWave
  if (options.length === 0) return false
  g.waveDraft = {
    wave: clearedWave,
    options,
    taken: [...taken],
    remainingPicks: Math.max(0, DRAFT_MAX_PICKS - taken.length - 1),
  }
  g.input?.releaseLock?.()
  if (g.input) g.input.pointerX = null
  if (g.paddle) g.paddle.vx = 0
  g.sfx?.setUnderwater?.(true)
  g.sfx.levelClear()
  pushHud(g)
  return true
}

/**
 * Применяет выбор из черновика. Возвращает true, если мутатор действительно взят.
 * Все побочные эффекты, которых требует выбранный мутатор (жизни, скорость шара),
 * применяются здесь — ровно один раз.
 */
export function pickWaveDraft(
  g: Game,
  pick: CampaignModifierId | EndlessMutationId | string | null
): boolean {
  if (!g.waveDraft) return false

  // Выбор уровневой мутации в бесконечном режиме (T-076):
  if (g.mode === "endless" && pick && isEndlessMutationId(pick)) {
    const newLvl = applyEndlessMutation(g, pick)
    const def = ENDLESS_MUTATIONS[pick]
    if (!g.draftModifiers) g.draftModifiers = []
    if (!g.draftModifiers.includes(pick as CampaignModifierId)) {
      g.draftModifiers.push(pick as CampaignModifierId)
    }
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.42,
      text: `${def.title} ${"★".repeat(newLvl)}!`,
      color: def.badgeColor,
      t: 0,
      size: 22,
    })
    g.sfx.power()

    g.waveDraft = null
    if (g.paddle) g.paddle.vx = 0
    if (g.input) g.input.pointerX = null
    if (g.endlessPendingLevelUps && g.endlessPendingLevelUps > 0) {
      g.endlessPendingLevelUps--
      const nextLevel = (g.endlessXp?.level ?? 1) - g.endlessPendingLevelUps
      openLevelUpDraft(g, nextLevel)
      return true
    }
    g.sfx?.setUnderwater?.(false)
    g.runSectorStartTime = g.time
    pushHud(g)
    return true
  }

  // Выбор сверх-эволюции в бесконечном режиме (T-077):
  if (g.mode === "endless" && pick && isEndlessEvolutionId(pick)) {
    applyEndlessEvolution(g, pick)
    if (!g.draftModifiers) g.draftModifiers = []
    if (!g.draftModifiers.includes(pick as CampaignModifierId)) {
      g.draftModifiers.push(pick as CampaignModifierId)
    }

    g.waveDraft = null
    if (g.paddle) g.paddle.vx = 0
    if (g.input) g.input.pointerX = null
    if (g.endlessPendingLevelUps && g.endlessPendingLevelUps > 0) {
      g.endlessPendingLevelUps--
      const nextLevel = (g.endlessXp?.level ?? 1) - g.endlessPendingLevelUps
      openLevelUpDraft(g, nextLevel)
      return true
    }
    g.sfx?.setUnderwater?.(false)
    g.runSectorStartTime = g.time
    pushHud(g)
    return true
  }

  // Пропуск выбора (Escape / кнопка «Пропустить»)
  if (pick === null) {
    g.waveDraft = null
    if (g.paddle) g.paddle.vx = 0
    if (g.input) g.input.pointerX = null
    if (g.endlessPendingLevelUps && g.endlessPendingLevelUps > 0) {
      g.endlessPendingLevelUps--
      const nextLevel = (g.endlessXp?.level ?? 1) - g.endlessPendingLevelUps
      openLevelUpDraft(g, nextLevel)
      return false
    }
    g.sfx?.setUnderwater?.(false)
    g.runSectorStartTime = g.time
    pushHud(g)
    return false
  }

  const before = g.draftModifiers ?? []
  const maxPicks = g.waveDraft.level !== undefined ? DRAFT_MODIFIER_IDS.length : DRAFT_MAX_PICKS
  const after = applyDraftPick(before, pick as CampaignModifierId, maxPicks)
  if (pick && after.length > before.length) {
    /* Разово догоняем последствия, которые в кампании применяются на старте. */
    if (pick === "dense_armor") {
      for (const b of g.blocks) b.hp += 1
    }
    if (pick === "hyper_speed") {
      for (const ball of g.balls) ball.speed *= HYPER_SPEED_BALL_MULT
    }
    /* `glass_paddle` не трогаем: ширину ракетки каждый кадр пересчитывает
       `Physics.updatePaddle` от `baseW`, а хост читает объединённый список
       мутаторов — эффект включится сам на следующем кадре. */
    if (pick === "low_bounce" || pick === "heavy_gravity") {
      /* Эти мутаторы читаются физикой каждый кадр — разовых правок не нужно. */
    }
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.42,
      text: `МУТАТОР: ${CAMPAIGN_MODIFIERS_MAP[pick as CampaignModifierId]?.title ?? pick}!`,
      color: CAMPAIGN_MODIFIERS_MAP[pick as CampaignModifierId]?.badgeColor ?? "#a855f7",
      t: 0,
      size: 22,
    })
    g.sfx.power()
  }
  g.draftModifiers = after
  g.waveDraft = null
  if (g.paddle) g.paddle.vx = 0
  if (g.input) g.input.pointerX = null
  if (g.endlessPendingLevelUps && g.endlessPendingLevelUps > 0) {
    g.endlessPendingLevelUps--
    const nextLevel = (g.endlessXp?.level ?? 1) - g.endlessPendingLevelUps
    openLevelUpDraft(g, nextLevel)
    return after.length > before.length
  }
  g.sfx?.setUnderwater?.(false)
  g.runSectorStartTime = g.time
  pushHud(g)
  return after.length > before.length
}

export function advanceEndlessWave(g: Game) {
  const clearedWave = g.wave
  g.wave++
  g.bulwarkBlockedThisLevel = false
  g.notifiedSynergies?.clear()
  g.levelScoreStart = g.score
  g.levelBlocksStart = g.runBlocksDestroyed ?? 0
  buildWave(g, g.wave)
  applyTrack(g) // новый случайный трек на новую волну
  clearAllEffects(g)
  g.balls = []
  serveBall(g)
  setBanner(g, g.wave % 5 === 0 ? `ВОЛНА ${g.wave} — БОСС!` : `ВОЛНА ${g.wave}`)
  /* Выбор выдаётся за **пройденную** волну-босса: `g.wave` уже указывает на
     следующую, поэтому передаём номер зачищенной волны. Порядок подачи шара
     и баннера не меняется. */
  openWaveDraft(g, clearedWave)
  pushHud(g)
}

export function advanceClassicLevel(g: Game) {
  g.level++
  g.bulwarkBlockedThisLevel = false
  g.notifiedSynergies?.clear()
  g.levelScoreStart = g.score
  g.levelBlocksStart = g.runBlocksDestroyed ?? 0
  buildLevel(g, g.level)
  applyTrack(g) // новый случайный трек на новый уровень
  clearAllEffects(g)
  g.balls = []
  serveBall(g)
  setBanner(g, `УРОВЕНЬ ${g.level} — ${LEVELS[g.level - 1].name}`)
  pushHud(g)
}

export function showIntermediateScore(
  g: Game,
  continueAction?: () => void,
  context?: {
    title?: string
    subtitle?: string
    crystals?: number
    metaCrystals?: number
    eventDescription?: string
  }
) {
  stopWeaponsAndAura(g)
  const breakdown = computeScoreBreakdown(g)
  const prevScore = g.levelScoreStart ?? 0
  const currentScore = g.score ?? 0
  const levelScore = Math.max(0, currentScore - prevScore)
  const prevBlocks = g.levelBlocksStart ?? 0
  const currentBlocks = g.runBlocksDestroyed ?? 0
  const levelBlocks = Math.max(0, currentBlocks - prevBlocks)
  const isClean = !g.levelLostBall
  const isFast =
    g.runSectorStartTime > 0 &&
    g.time - g.runSectorStartTime <= FAST_CLEAR_PAR_SECONDS &&
    !g.levelLostBall
  const elapsed =
    g.runSectorStartTime > 0 ? Math.max(0, Math.round(g.time - g.runSectorStartTime)) : 0
  const isDirectLevel = !g.campaign

  /* Ранг сектора считается ровно здесь и один раз: окно промежуточного счёта —
     единственная точка показа результата сектора. Кристаллы за ранг начисляются
     в том же вызове, поэтому повторный показ окна по тому же сектору бонус не
     дублирует (новый сектор начинается с нового runSectorStartTime). */
  const sectorPar = FAST_CLEAR_PAR_SECONDS
  const sectorRank = computeSectorRank(
    {
      timeSeconds: elapsed,
      par: sectorPar,
      lostBall: !isClean,
      maxCombo: g.runMaxCombo ?? 0,
    },
    { won: true }
  )
  const rankCrystals = sectorRankCrystals(sectorRank)
  /* Кристаллы выдаются один раз на сектор: идентификатор сектора — время его
     старта. Повторная отрисовка окна (или повторный вызов для того же сектора)
     показывает ту же награду, но не начисляет её снова. */
  const sectorId = g.runSectorStartTime ?? 0
  const alreadyAwarded = g.sectorRankAwardedFor === sectorId
  if (rankCrystals > 0 && !alreadyAwarded) {
    g.sectorRankAwardedFor = sectorId
    g.addCrystals(rankCrystals)
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.38,
      text: `РАНГ ${sectorRank}! +${rankCrystals} 💎`,
      color: sectorRank === "S" ? "#ffc94d" : "#5dffb0",
      t: 0,
      size: 22,
    })
    g.sfx.power()
  }

  g.intermediateScore = {
    title: context?.title ?? (isDirectLevel ? `УРОВЕНЬ ${g.level} ЗАВЕРШЁН` : "СЕКТОР ЗАЧИЩЕН"),
    subtitle: context?.subtitle ?? (isDirectLevel ? LEVELS[g.level - 1]?.name : undefined),
    eventDescription: context?.eventDescription,
    levelScore,
    previousScore: prevScore,
    totalScore: currentScore,
    levelBlocks,
    totalBlocks: currentBlocks,
    maxCombo: g.runMaxCombo ?? 0,
    lives: Math.max(0, g.lives ?? 0),
    shields: Math.max(0, g.shield ?? 0),
    isCleanClear: isClean,
    isFastClear: isFast,
    timeSeconds: elapsed,
    sectorRank,
    sectorRankCrystals: rankCrystals,
    sectorParSeconds: sectorPar,
    mutatorBonusPercent: breakdown.mutatorBonusPercent,
    crystalsEarned: context?.crystals,
    metaCrystalsEarned: context?.metaCrystals,
    items: breakdown.items,
  }
  g.intermediateScoreContinue = continueAction ?? null
  g.input.releaseLock()
  g.balls = []
  g.projectiles = []
  g.powers = []
  g.boomQueue = []
  saveCampaignState(g)
  pushHud(g)
}

export function loseLife(g: Game) {
  // DEV-бессмертие (F4): жизнь не списывается — при потере шара просто
  // подаём новый, попадание бомбы игнорируется (шары остаются на месте).
  if (g.invincible) {
    if (g.balls.length === 0) serveBall(g)
    return
  }
  if (g.activeChallenge) {
    recordChallengeShieldLost(g.activeChallenge)
    recordChallengeBallLost(g.activeChallenge, () => {
      g.fx.popups.push({
        x: g.w / 2,
        y: g.h * 0.42,
        text: "ИСПЫТАНИЕ ПРОВАЛЕНО!",
        color: "#f87171",
        t: 0,
        size: 20,
      })
      pushHud(g)
    })
  }
  if (hasModifier(gameModifiers(g), "ironman")) {
    g.lives = 0
  } else {
    g.lives--
  }
  g.runLivesLost++
  g.levelLostBall = true
  if (g.campaignRelics?.relicCombo) {
    g.combo = Math.floor(g.combo / 2)
  } else {
    g.combo = 0
  }
  g.shake = 10
  g.sfx.loseLife()
  triggerHaptic("damage", g.settings?.haptics)
  g.wideUntil = 0
  g.slowUntil = 0
  g.fastUntil = 0
  g.shrinkUntil = 0
  g.laserUntil = 0
  g.laserArmed = false
  g.rocketUntil = 0
  g.fireUntil = 0
  g.frostUntil = 0
  g.sparkUntil = 0
  g.pierceUntil = 0
  g.explosiveUntil = 0
  g.bigUntil = 0
  for (const b of g.balls) {
    if (b.r === BIG_BALL_RADIUS) b.r = BASE_BALL_RADIUS
  }
  g.sparkQueue = []
  g.magnetUntil = 0
  g.magneticPaddleUntil = 0
  g.weaponCd = 0
  g.powers = []
  g.projectiles = []
  g.paddle.rot = 0 // Сброс поворота при потере мяча
  g.paddleImpulse = null
  g.prevLeftDown = false
  g.prevRightDown = false
  if (g.lives <= 0) {
    if (g.campaignRelics?.relicOverdrive && !g.overdriveUsedThisRun) {
      g.overdriveUsedThisRun = true
      g.lives = 1
      g.shield = Math.max(g.shield, 1)
      g.shake = 16
      g.flash = 1
      g.sfx.power()
      g.fx.rings.push({
        x: g.paddle.x,
        y: g.paddle.y,
        r: 10,
        color: "#f59e0b",
        t: 0,
        maxR: 90,
      })
      g.fx.popups.push({
        x: g.w / 2,
        y: g.h * 0.45,
        text: "АВАРИЙНЫЙ ОВЕРДРАЙВ!",
        color: "#f59e0b",
        t: 0,
        size: 26,
      })
      serveBall(g)
      saveCampaignState(g)
      pushHud(g)
      return
    }
    applyFinalScoreBreakdown(g)
    if (g.mode === "custom") {
      finishCustomRun(g, "over")
      return
    }
    if (g.mode === "campaign" || g.mode === "daily") {
      const mult = g.campaignRelics.relicConverter ? 1.5 : 1.0
      const earnedCoins = Math.round(g.crystalsRunTotal * mult)
      if (earnedCoins > 0) {
        addCoins(g, earnedCoins)
      }
      g.crystalsRunTotal = 0
      if (g.mode === "campaign") {
        clearCampaignSave()
      }
    }
    g.phase = "over"
    g.input.releaseLock()
    applyTrack(g)
    g.sfx.gameOver()
    saveTop(g)
    pushHud(g)
    return
  }
  // Ситуативная механика: «Тактическое снабжение» (Tactical Aid)
  // При критическом положении (осталась 1 жизнь) игроку сбрасывается спасительный бонус.
  // Мутатор «Сухой закон» отключает и его — иначе правило теряет смысл.
  if (hasModifier(gameModifiers(g), "no_powers")) {
    /* поддержка не выдаётся */
  } else if (g.lives === 1) {
    const aidType = g.shield === 0 ? "shield" : "wide"
    g.powers.push({
      x: g.w / 2 + rand(-60, 60),
      y: blockTop(g) + 15,
      vy: 110,
      type: aidType,
      t: 0,
    })
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.42,
      text: aidType === "shield" ? "ПОДДЕРЖКА: ЩИТ!" : "ПОДДЕРЖКА: ШИРОКАЯ РАКЕТКА!",
      color: "#5dffb0",
      t: 0,
      size: 18,
    })
  } else if (g.lives === 2 && Math.random() < 0.6) {
    const aidType = Math.random() < 0.5 ? "wide" : "slow"
    g.powers.push({
      x: g.w / 2 + rand(-80, 80),
      y: blockTop(g) + 15,
      vy: 110,
      type: aidType,
      t: 0,
    })
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.42,
      text: "ПОДДЕРЖКА СНАБЖЕНИЕМ!",
      color: "#5dffb0",
      t: 0,
      size: 16,
    })
  }
  serveBall(g)
  saveCampaignState(g)
  pushHud(g)
}

function finishCustomRun(g: Game, result: "won" | "over") {
  const onComplete = g.onCustomComplete
  g.onCustomComplete = null
  g.customPlaylist = null
  g.customPlaylistIndex = 0
  g.toMenu()
  onComplete?.(result)
}

/** Попадание бомбы осьминога по ракетке — отнимает жизнь. */
export function onBombHitPaddle(g: Game) {
  if (g.phase !== "playing") return
  if (isAbsoluteBulwarkActive(g)) {
    g.sfx.shieldHit()
    triggerHaptic("heavy", g.settings?.haptics)
    g.shake = 6
    g.fx.burst(g.paddle.x, g.paddle.y, "#10b981", 16, 200)
    g.fx.rings.push({
      x: g.paddle.x,
      y: g.paddle.y,
      r: 10,
      color: "#10b981",
      t: 0,
      maxR: 70,
    })
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.48,
      text: "АБСОЛЮТНЫЙ БАСТИОН: БОМБА ОТРАЖЕНА! 🛡️",
      color: "#10b981",
      t: 0,
      size: 20,
    })
    pushHud(g)
    return
  }
  if (g.campaignRelics?.relicBulwark && !g.bulwarkBlockedThisLevel) {
    g.bulwarkBlockedThisLevel = true
    g.sfx.shieldHit()
    g.shake = 8
    g.fx.rings.push({
      x: g.paddle.x,
      y: g.paddle.y,
      r: 10,
      color: "#67e8f9",
      t: 0,
      maxR: 60,
    })
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.48,
      text: "БАСТИОН: БОМБА ПОГЛОЩЕНА!",
      color: "#67e8f9",
      t: 0,
      size: 20,
    })
    pushHud(g)
    return
  }
  loseLife(g)
}

/** Полный сброс временных эффектов между уровнями/волнами. */
export function clearAllEffects(g: Game) {
  g.slowUntil = 0
  g.fastUntil = 0
  g.shrinkUntil = 0
  g.laserUntil = 0
  g.laserArmed = false
  g.rocketUntil = 0
  g.fireUntil = 0
  g.frostUntil = 0
  g.sparkUntil = 0
  g.pierceUntil = 0
  g.explosiveUntil = 0
  g.bigUntil = 0
  for (const b of g.balls) {
    if (b.r === BIG_BALL_RADIUS) b.r = BASE_BALL_RADIUS
  }
  g.sparkQueue = []
  g.magnetUntil = 0
  g.magneticPaddleUntil = 0
  g.weaponCd = 0
  g.shield = 0
  g.laserWasOn = false
  g.powers = []
  g.projectiles = []
  g.combo = 0
  g.paddle.rot = 0
  g.paddleImpulse = null
  g.prevLeftDown = false
  g.prevRightDown = false
  g.effectsKey = ""
  pushHud(g)
}
