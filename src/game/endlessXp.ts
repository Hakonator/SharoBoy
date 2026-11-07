/**
 * RPG-прогрессия опыта биогеля и уровней в бесконечном режиме («Выживание в Бездне», T-073).
 *
 * Накапливает опыт за нанесение урона блокам/боссам и за их уничтожение.
 * При заполнении шкалы опыта повышает уровень, ставит игру на тактическую паузу
 * и открывает окно синтеза мутаций (Level Up draft).
 */

import type { Game } from "./game"
import {
  ENDLESS_EVOLUTIONS,
  type EndlessEvolutionId,
  ENDLESS_MUTATIONS,
  type EndlessMutationId,
  rollEndlessMutationOptions,
} from "./endlessMutations"
import { pushHud } from "./game/hudSync"
import type { EndlessXpState } from "./types"

export type { EndlessXpState }

/**
 * Расчёт требуемого количества опыта для перехода с уровня `level` на `level + 1`.
 * Прогрессивная степенная кривая: XP_req(lvl) = 60 + 40 * lvl + 15 * lvl^1.4
 */
export function getRequiredXpForLevel(level: number): number {
  const lvl = Math.max(1, Math.floor(level))
  return Math.round(60 + 40 * lvl + 15 * Math.pow(lvl, 1.4))
}

/**
 * Бонусный опыт за разрушение блока в зависимости от его тира (1–3).
 * Тир 1: +10 XP, Тир 2: +15 XP, Тир 3: +20 XP.
 */
export function getBlockDestructionXp(tier = 1): number {
  const t = Math.max(1, Math.min(3, Math.floor(tier)))
  return 5 + t * 5
}

/**
 * Инициализирует состояние RPG-прогрессии биогеля со стартовым уровнем 1.
 */
export function createEndlessXpState(): EndlessXpState {
  return {
    level: 1,
    currentXp: 0,
    requiredXp: getRequiredXpForLevel(1),
    totalXp: 0,
  }
}

export interface GainXpResult {
  readonly leveledUp: boolean
  readonly newLevel: number
  readonly levelsGained: number
}

/**
 * Начисляет опыт биогеля в бесконечном режиме.
 * Если текущего опыта достаточно для Level Up, повышает уровень, воспроизводит
 * всплывающий попап и звук, и открывает (или ставит в очередь) выбор мутатора.
 */
export function gainEndlessXp(g: Game, amount: number): GainXpResult {
  if (g.mode !== "endless" || !g.endlessXp || amount <= 0) {
    return { leveledUp: false, newLevel: g.endlessXp?.level ?? 1, levelsGained: 0 }
  }

  const roundedAmount = Math.max(0, Math.round(amount))
  if (roundedAmount <= 0) {
    return { leveledUp: false, newLevel: g.endlessXp.level, levelsGained: 0 }
  }

  g.endlessXp.totalXp += roundedAmount
  g.endlessXp.currentXp += roundedAmount

  let levelsGained = 0
  while (g.endlessXp.currentXp >= g.endlessXp.requiredXp) {
    g.endlessXp.currentXp -= g.endlessXp.requiredXp
    g.endlessXp.level += 1
    levelsGained += 1
    g.endlessXp.requiredXp = getRequiredXpForLevel(g.endlessXp.level)
  }

  if (levelsGained > 0) {
    g.fx?.popups?.push({
      x: g.w / 2,
      y: g.h * 0.44,
      text: `НОВЫЙ УРОВЕНЬ! [${g.endlessXp.level}] 🧬`,
      color: "#38bdf8",
      t: 0,
      size: 26,
    })
    g.sfx?.power?.()

    if (g.waveDraft) {
      // Модалка уже открыта — накапливаем нераскрытые выборы в очередь
      g.endlessPendingLevelUps = (g.endlessPendingLevelUps ?? 0) + levelsGained
    } else {
      if (levelsGained > 1) {
        g.endlessPendingLevelUps = (g.endlessPendingLevelUps ?? 0) + (levelsGained - 1)
      }
      openLevelUpDraft(g, g.endlessXp.level)
    }
    pushHud(g)
    return { leveledUp: true, newLevel: g.endlessXp.level, levelsGained }
  }

  pushHud(g)
  return { leveledUp: false, newLevel: g.endlessXp.level, levelsGained: 0 }
}

/**
 * Открывает черновик синтеза мутаций при повышении уровня.
 * Ставит игру на тактическую паузу, гасит скорость ракетки и приглушает звук.
 */
export function openLevelUpDraft(g: Game, level = g.endlessXp?.level ?? 1): boolean {
  if (g.mode !== "endless") return false
  g.endlessUpgrades = g.endlessUpgrades ?? {}
  g.endlessEvolutions = g.endlessEvolutions ?? {}
  const optionCards = rollEndlessMutationOptions(
    g.draftSeed || 1,
    level,
    g.endlessUpgrades,
    g.endlessEvolutions
  )
  if (optionCards.length === 0) return false

  const takenCards = [
    ...Object.keys(g.endlessEvolutions)
      .filter((k) => g.endlessEvolutions[k])
      .map((k) => `👑 ${ENDLESS_EVOLUTIONS[k as EndlessEvolutionId]?.title ?? k}`),
    ...Object.entries(g.endlessUpgrades)
      .filter(([_, lvl]) => lvl > 0)
      .map(([id, lvl]) => `${ENDLESS_MUTATIONS[id as EndlessMutationId]?.title ?? id} ★${lvl}`),
  ]

  const hasEvolution = optionCards.some((c) => c.isEvolution)

  g.waveDraft = {
    wave: g.wave,
    options: optionCards.map((c) => c.id),
    optionCards,
    taken: takenCards,
    remainingPicks: 999,
    title: hasEvolution
      ? `👑 СВЕРХ-ЭВОЛЮЦИЯ // УРОВЕНЬ ${level}`
      : `🧬 СИНТЕЗ МУТАЦИЙ // УРОВЕНЬ ${level}`,
    subtitle: hasEvolution
      ? "Доступна Сверх-эволюция! Синтезируйте ультимативное супероружие!"
      : "Повышение уровня! Синтезируйте новую мутацию для усиления билда.",
    level,
  }

  g.input?.releaseLock?.()
  if (g.input) g.input.pointerX = null
  if (g.paddle) g.paddle.vx = 0
  g.sfx?.setUnderwater?.(true)
  if (hasEvolution) {
    g.sfx?.win?.()
  } else {
    g.sfx?.levelClear?.()
  }
  pushHud(g)
  return true
}
