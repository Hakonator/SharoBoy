import type { Game } from "./game"
import type { Block } from "./types"
import type { BlockSpecial } from "./blockKinds"
import { clamp, rand } from "./utils"
import { addMiniboss } from "./game/minibossRuntime"
import { buildBossArena } from "./levelPatterns"
import { blockSpawnTop } from "./game/paddleControl"
import { pushHud } from "./game/hudSync"

/**
 * Идентификаторы ключевых рубежей 30-минутного таймлайна выживания (T-078).
 */
export type EndlessMilestoneId =
  "gravitational_tide" | "elite_incursion" | "arena_titan" | "meteor_storm" | "void_singularity"

export interface EndlessMilestoneDef {
  readonly id: EndlessMilestoneId
  readonly name: string
  /** Порог времени угрозы (в секундах) для срабатывания рубежа. */
  readonly threatTime: number
  readonly banner: string
}

/**
 * 5 ключевых рубежей выживания в Бездне:
 * - 4:30 (270 с) — «Гравитационный прилив» (смещение поля, тир 1 броня)
 * - 10:00 (600 с) — «Налёт элитной стаи» (2 быстрых минибосса)
 * - 15:00 (900 с) — «Титан Арены» (экваторный босс-рубеж)
 * - 22:00 (1320 с) — «Метеоритный шквал» (падающие бомбы сверху)
 * - 30:00+ (1800 с) — «Безумие Бездны: Ядро Сингулярности» (гравитационная воронка)
 */
export const ENDLESS_MILESTONES: readonly EndlessMilestoneDef[] = [
  {
    id: "gravitational_tide",
    name: "Гравитационный прилив",
    threatTime: 270, // 4:30
    banner: "⚠️ ГРАВИТАЦИОННЫЙ ПРИЛИВ: СМЕЩЕНИЕ ПОЛЯ",
  },
  {
    id: "elite_incursion",
    name: "Налёт элитной стаи",
    threatTime: 600, // 10:00
    banner: "🚨 ТРЕВОГА: НАЛЁТ ЭЛИТНОЙ СТАИ!",
  },
  {
    id: "arena_titan",
    name: "Титан Арены",
    threatTime: 900, // 15:00
    banner: "⚔️ РУБЕЖ: ТИТАН СИНГУЛЯРНОСТИ!",
  },
  {
    id: "meteor_storm",
    name: "Метеоритный шквал",
    threatTime: 1320, // 22:00
    banner: "☄️ ОПАСНОСТЬ: МЕТЕОРИТНЫЙ ШКВАЛ!",
  },
  {
    id: "void_singularity",
    name: "Безумие Бездны: Ядро Сингулярности",
    threatTime: 1800, // 30:00+
    banner: "🌀 БЕЗУМИЕ БЕЗДНЫ: ЯДРО СИНГУЛЯРНОСТИ!",
  },
]

export interface EndlessThreatContext {
  timeInEndless: number
  blocksDestroyed: number
  level: number
}

/**
 * Расчёт адаптивного индекса угрозы (Threat Time в секундах):
 * threatTime = timeInEndless * (1 + paceBonus),
 * где paceBonus плавно масштабируется от +0% до +50% в зависимости
 * от опережения нормативного темпа уничтожения блоков и уровня игрока.
 */
export function computeEndlessThreatTime(ctx: EndlessThreatContext): number {
  const t = Math.max(0, ctx.timeInEndless)
  if (t === 0) return 0

  // Нормативный темп: ~15 блоков в минуту (0.25 блока в секунду)
  const expectedBlocks = t * 0.25
  const surplusBlocks = Math.max(0, ctx.blocksDestroyed - expectedBlocks)

  // Бонус за высокий темп зачистки: до +25%
  const paceSurplusBonus = Math.min(0.25, (surplusBlocks / Math.max(40, expectedBlocks + 40)) * 0.5)

  // Бонус за уровень прокачки (каждый уровень выше 1 даёт +2% к темпу, до +25%)
  const levelBonus = Math.min(0.25, Math.max(0, (ctx.level - 1) * 0.02))

  const paceBonus = Math.min(0.5, paceSurplusBonus + levelBonus)
  return t * (1 + paceBonus)
}

/**
 * Спецификация тира блоков для спавна по времени угрозы.
 */
export interface EndlessBlockTierSpec {
  tier: 0 | 1 | 2 | 3 | 4
  hpMin: number
  hpMax: number
  armorChance: number
  armorValue: number
  brittleChance: number
  phaseChance: number
  magnetChance: number
  gravityWellChance: number
  chaosChance: number
}

/**
 * Определение характеристик блоков по шкале угрозы:
 * - 0:00 – 4:30 (< 270 с): базовые блоки (1–2 HP)
 * - 4:30 – 9:00 (270–540 с): Armor I (2–3 HP, броня 1 на 35% блоков)
 * - 9:00 – 15:00 (540–900 с): цепные и фазовые блоки (2–4 HP)
 * - 15:00 – 22:00 (900–1320 с): магнитные и тяжёлая броня II (3–5 HP)
 * - 22:00+ (>= 1320 с): хаос-блоки (4–8 HP, гравитационные воронки, композиты)
 */
export function getEndlessBlockTierSpec(threatTime: number): EndlessBlockTierSpec {
  if (threatTime < 270) {
    return {
      tier: 0,
      hpMin: 1,
      hpMax: 2,
      armorChance: 0,
      armorValue: 0,
      brittleChance: 0,
      phaseChance: 0,
      magnetChance: 0,
      gravityWellChance: 0,
      chaosChance: 0,
    }
  }

  if (threatTime < 540) {
    return {
      tier: 1,
      hpMin: 2,
      hpMax: 3,
      armorChance: 0.35,
      armorValue: 1,
      brittleChance: 0,
      phaseChance: 0,
      magnetChance: 0,
      gravityWellChance: 0,
      chaosChance: 0,
    }
  }

  if (threatTime < 900) {
    return {
      tier: 2,
      hpMin: 2,
      hpMax: 4,
      armorChance: 0.25,
      armorValue: 1,
      brittleChance: 0.25,
      phaseChance: 0.25,
      magnetChance: 0,
      gravityWellChance: 0,
      chaosChance: 0,
    }
  }

  if (threatTime < 1320) {
    return {
      tier: 3,
      hpMin: 3,
      hpMax: 5,
      armorChance: 0.35,
      armorValue: 2,
      brittleChance: 0.2,
      phaseChance: 0.2,
      magnetChance: 0.25,
      gravityWellChance: 0,
      chaosChance: 0,
    }
  }

  return {
    tier: 4,
    hpMin: 4,
    hpMax: 8,
    armorChance: 0.4,
    armorValue: 2,
    brittleChance: 0.25,
    phaseChance: 0.25,
    magnetChance: 0.25,
    gravityWellChance: 0.1,
    chaosChance: 0.3,
  }
}

/**
 * Базовая скорость шара в бесконечном режиме по индексу угрозы:
 * от 400 px/s (0:00) до 650 px/s (30:00+).
 */
export function getEndlessBaseSpeed(threatTime: number): number {
  const progress = clamp(threatTime / 1800, 0, 1)
  return Math.round(400 + progress * 250)
}

/**
 * Форматирование секунд выживания в формат ⏱ MM:SS.
 */
export function formatSurvivalTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const m = Math.floor(s / 60)
  const remSec = s % 60
  return `${m}:${remSec < 10 ? "0" : ""}${remSec}`
}

/**
 * Ручное или автоматическое срабатывание ключевого рубежа.
 */
export function triggerEndlessMilestone(g: Game, milestoneId: EndlessMilestoneId): boolean {
  if (!g.endlessMilestonesTriggered) {
    g.endlessMilestonesTriggered = {}
  }
  if (g.endlessMilestonesTriggered[milestoneId]) {
    return false
  }

  const milestone = ENDLESS_MILESTONES.find((m) => m.id === milestoneId)
  if (!milestone) return false

  g.endlessMilestonesTriggered[milestoneId] = true
  g.banner = milestone.banner
  g.bannerTimer = 2.4

  switch (milestoneId) {
    case "gravitational_tide": {
      g.sfx.warp()
      g.flash = 0.6
      g.shake = Math.min(g.shake + 6, 12)
      g.fx.rings.push({
        x: g.w / 2,
        y: g.h * 0.35,
        r: 10,
        maxR: 340,
        color: "rgba(124, 245, 255, 0.8)",
        t: 0,
      })
      break
    }

    case "elite_incursion": {
      g.sfx.bossPhase("jellyfish")
      g.flash = 0.7
      g.shake = Math.min(g.shake + 8, 14)
      g.fx.burst(g.w / 2, g.h * 0.3, "#ff5ca8", 30, 350)
      // Налёт двух существ: Медуза и Угорь
      addMiniboss(g, "jelly", 80)
      addMiniboss(g, "slippery_eel", 90)
      break
    }

    case "arena_titan": {
      g.sfx.bossPhase("chrono")
      g.flash = 0.9
      g.shake = Math.min(g.shake + 12, 18)
      g.fx.burst(g.w / 2, g.h * 0.3, "#ffc94d", 40, 400)
      // Спавн экваторного босса Арены
      const { boss, blocks } = buildBossArena(120, 4, 3, g.w, g.h, blockSpawnTop(g))
      g.bossSys.spawn(boss)
      g.blocks.push(...blocks)
      break
    }

    case "meteor_storm": {
      g.sfx.explosion()
      g.flash = 0.8
      g.shake = Math.min(g.shake + 10, 16)
      g.endlessMeteorTimer = 30 // 30 секунд метеоритного шквала
      g.endlessMeteorSpawnCooldown = 0.5
      break
    }

    case "void_singularity": {
      g.sfx.laser()
      g.flash = 1.0
      g.shake = Math.min(g.shake + 14, 20)
      g.fx.rings.push({
        x: g.w / 2,
        y: g.h * 0.35,
        r: 20,
        maxR: 450,
        color: "rgba(168, 85, 247, 0.9)",
        t: 0,
      })
      // Размещение постоянного ядра Квантовой Сингулярности
      const cx = g.w / 2
      const cy = g.h * 0.35
      const singularitySpecial: BlockSpecial = {
        gravityWell: { radius: 260, force: 3500 },
      }
      const singularityBlock: Block = {
        x: cx,
        y: cy,
        rx: 26,
        ry: 26,
        rot: 0,
        circle: true,
        hp: 25,
        maxHp: 25,
        tier: 3,
        flash: 1,
        seed: 0,
        dead: false,
        x0: cx,
        swayAmp: 0,
        swayFreq: 0,
        swayPh: 0,
        bomb: false,
        splits: false,
        sp: singularitySpecial,
      }
      g.blocks.push(singularityBlock)
      break
    }
  }

  pushHud(g)
  return true
}

/**
 * Такт обновления адаптивной эскалации и динамических рубежей бесконечного режима.
 */
export function stepEndlessMilestones(g: Game, dt: number): void {
  if (g.mode !== "endless" || g.phase !== "playing") return

  const elapsedRealTime = Math.max(0, g.time - (g.endlessStartTime ?? g.time))
  g.endlessSurvivalSeconds = Math.round(elapsedRealTime)

  const threatCtx: EndlessThreatContext = {
    timeInEndless: elapsedRealTime,
    blocksDestroyed: g.runBlocksDestroyed ?? 0,
    level: g.endlessXp?.level ?? 1,
  }

  const computedThreat = computeEndlessThreatTime(threatCtx)
  // Монотонный рост индекса угрозы
  g.endlessThreatTime = Math.max(g.endlessThreatTime ?? 0, computedThreat)

  // Обновление целевой скорости волны
  const targetSpeed = getEndlessBaseSpeed(g.endlessThreatTime)
  if (!g.waveSpec) {
    g.waveSpec = { name: "ВЫЖИВАНИЕ", speed: targetSpeed }
  } else {
    g.waveSpec.speed = targetSpeed
  }

  // Проверка наступления рубежей
  for (const milestone of ENDLESS_MILESTONES) {
    if (!g.endlessMilestonesTriggered?.[milestone.id]) {
      if (g.endlessThreatTime >= milestone.threatTime) {
        triggerEndlessMilestone(g, milestone.id)
      }
    }
  }

  // Обновление активного метеоритного шквала (рубеж 22:00)
  if (g.endlessMeteorTimer && g.endlessMeteorTimer > 0) {
    g.endlessMeteorTimer -= dt
    g.endlessMeteorSpawnCooldown = (g.endlessMeteorSpawnCooldown ?? 0) - dt

    if (g.endlessMeteorSpawnCooldown <= 0) {
      g.endlessMeteorSpawnCooldown = rand(1.2, 2.2)
      // Спавн падающего метеорита сверху
      const rx = 16
      const ry = 16
      const cx = rand(rx + 20, g.w - rx - 20)
      const cy = blockSpawnTop(g) + ry + 4
      const meteorBlock: Block = {
        x: cx,
        y: cy,
        rx,
        ry,
        rot: 0,
        circle: true,
        hp: 1,
        maxHp: 1,
        tier: 1,
        flash: 1,
        seed: rand(0, Math.PI * 2),
        dead: false,
        x0: cx,
        swayAmp: 0,
        swayFreq: 0,
        swayPh: 0,
        bomb: true,
        splits: false,
        hitsPaddle: true,
        isMeteor: true,
        bombVx: rand(-50, 50),
        bombVy: rand(180, 260),
      }
      g.blocks.push(meteorBlock)
      g.fx.burst(cx, cy, "#ff6a5c", 8, 160)
    }
  }
}
