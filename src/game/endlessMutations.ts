import { mulberry32 } from "./utils"

/**
 * Идентификаторы уровневых мутаций бесконечного режима (T-076).
 */
export type EndlessMutationId =
  | "kinetic_impulse"
  | "chrono_damper"
  | "biogel_catalyst"
  | "biogel_magnet"
  | "multiball_core"
  | "energy_buffer"

export interface EndlessMutationDef {
  readonly id: EndlessMutationId
  readonly title: string
  readonly desc: string
  readonly icon: string
  readonly maxLevel: number
  readonly badgeColor: string
  /** Текст дельты изменений при переходе с текущего уровня на следующий. */
  getDeltaDesc(currentLevel: number): string
}

export interface EndlessDraftOptionCard {
  id: EndlessMutationId
  title: string
  desc: string
  icon: string
  currentLevel: number
  nextLevel: number
  maxLevel: number
  deltaDesc: string
  badgeColor: string
  stars: string
}

export const ENDLESS_MUTATIONS: Record<EndlessMutationId, EndlessMutationDef> = {
  kinetic_impulse: {
    id: "kinetic_impulse",
    title: "Кинетический импульс",
    desc: "Увеличивает базовый урон шара по блокам и боссам при каждом ударе.",
    icon: "💥",
    maxLevel: 5,
    badgeColor: "#f97316",
    getDeltaDesc(lvl: number) {
      if (lvl === 0) return "+1 к урону шара (базовый: 2)"
      if (lvl === 1) return "Урон шара: 2 → 3 (+1)"
      if (lvl === 2) return "Урон шара: 3 → 4 (+1)"
      if (lvl === 3) return "Урон шара: 4 → 5 (+1)"
      return "Урон шара: 5 → 7 (+2, МАКС)"
    },
  },
  chrono_damper: {
    id: "chrono_damper",
    title: "Хроно-демпфер",
    desc: "Замедляет шар, конвертируя сохранённую кинетическую энергию в сокрушительный бонус урона.",
    icon: "⏳",
    maxLevel: 4,
    badgeColor: "#06b6d4",
    getDeltaDesc(lvl: number) {
      if (lvl === 0) return "Скорость -8%, урон +25%"
      if (lvl === 1) return "Скорость: -8% → -15%, урон: +50%"
      if (lvl === 2) return "Скорость: -15% → -22%, урон: +75%"
      return "Скорость: -22% → -30%, урон: +100% (МАКС)"
    },
  },
  biogel_catalyst: {
    id: "biogel_catalyst",
    title: "Катализатор биогеля",
    desc: "Повышает шанс выпадения энерго-монеток биогеля из разрушенных блоков.",
    icon: "🧪",
    maxLevel: 5,
    badgeColor: "#10b981",
    getDeltaDesc(lvl: number) {
      if (lvl === 0) return "+15% к шансу дропа (итого 40%)"
      if (lvl === 1) return "Шанс дропа: 40% → 55%"
      if (lvl === 2) return "Шанс дропа: 55% → 70%"
      if (lvl === 3) return "Шанс дропа: 70% → 85%"
      return "Шанс дропа: 85% → 100% (МАКС)"
    },
  },
  biogel_magnet: {
    id: "biogel_magnet",
    title: "Магнит биогеля",
    desc: "Увеличивает радиус дистанционного автопритяжения монеток биогеля к платформе.",
    icon: "🧲",
    maxLevel: 5,
    badgeColor: "#a855f7",
    getDeltaDesc(lvl: number) {
      if (lvl === 0) return "+80 px к радиусу притяжения"
      if (lvl === 1) return "Радиус притяжения: 80 → 160 px"
      if (lvl === 2) return "Радиус притяжения: 160 → 260 px"
      if (lvl === 3) return "Радиус притяжения: 260 → 380 px"
      return "Радиус притяжения: 380 → 550 px (МАКС)"
    },
  },
  multiball_core: {
    id: "multiball_core",
    title: "Мульти-ядро",
    desc: "Добавляет постоянный дополнительный шар на арену без штрафа к урону.",
    icon: "🔮",
    maxLevel: 3,
    badgeColor: "#ec4899",
    getDeltaDesc(lvl: number) {
      if (lvl === 0) return "+1 постоянный шар (всего 2)"
      if (lvl === 1) return "+1 постоянный шар (всего 3)"
      return "+1 постоянный шар (всего 4, МАКС)"
    },
  },
  energy_buffer: {
    id: "energy_buffer",
    title: "Энергетический буфер",
    desc: "Пассивно генерирует силовой щит платформы с тактическим таймером восстановления.",
    icon: "🛡️",
    maxLevel: 3,
    badgeColor: "#3b82f6",
    getDeltaDesc(lvl: number) {
      if (lvl === 0) return "+1 щит, регенерация каждые 30 с"
      if (lvl === 1) return "Ускорение регена: 30 с → 22 с"
      return "Ускорение регена: 22 с → 15 с (МАКС)"
    },
  },
}

export const ENDLESS_MUTATION_IDS: readonly EndlessMutationId[] = [
  "kinetic_impulse",
  "chrono_damper",
  "biogel_catalyst",
  "biogel_magnet",
  "multiball_core",
  "energy_buffer",
]

/** Проверка, является ли строка известным идентификатором мутации. */
export function isEndlessMutationId(id: string): id is EndlessMutationId {
  return id in ENDLESS_MUTATIONS
}

/** Бонус к плоскому урону мяча от «Кинетического импульса» (+1 -> +2 -> +3 -> +4 -> +6). */
export function getKineticImpulseDamageBonus(level: number): number {
  if (level <= 0) return 0
  if (level === 1) return 1
  if (level === 2) return 2
  if (level === 3) return 3
  if (level === 4) return 4
  return 6
}

/**
 * Множитель скорости шара под эффектом «Хроно-демпфер» (-8% -> -15% -> -22% -> -30%).
 */
export function getChronoDamperSpeedMultiplier(level: number): number {
  if (level <= 0) return 1.0
  if (level === 1) return 0.92
  if (level === 2) return 0.85
  if (level === 3) return 0.78
  return 0.7
}

/**
 * Множитель урона мяча под эффектом «Хроно-демпфер» (+25% -> +50% -> +75% -> +100%).
 */
export function getChronoDamperDamageMultiplier(level: number): number {
  if (level <= 0) return 1.0
  if (level === 1) return 1.25
  if (level === 2) return 1.5
  if (level === 3) return 1.75
  return 2.0
}

/** Бонус к шансу выпадения монеток биогеля от «Катализатора биогеля» (+15% -> +75%). */
export function getBiogelCatalystDropBonus(level: number): number {
  if (level <= 0) return 0
  if (level === 1) return 0.15
  if (level === 2) return 0.3
  if (level === 3) return 0.45
  if (level === 4) return 0.6
  return 0.75
}

/** Радиус автопритяжения монеток биогеля от «Магнита биогеля» (px). */
export function getBiogelMagnetRadius(level: number): number {
  if (level <= 0) return 0
  if (level === 1) return 80
  if (level === 2) return 160
  if (level === 3) return 260
  if (level === 4) return 380
  return 550
}

/** Интервал перезарядки щита от «Энергетического буфера» (сек). */
export function getEnergyBufferInterval(level: number): number {
  if (level <= 0) return 0
  if (level === 1) return 30
  if (level === 2) return 22
  return 15
}

/** Вспомогательный рендерер текстовых звёзд уровня (например, "★★☆☆☆"). */
export function renderStars(currentLevel: number, maxLevel: number): string {
  const filled = Math.max(0, Math.min(currentLevel, maxLevel))
  const empty = Math.max(0, maxLevel - filled)
  return "★".repeat(filled) + "☆".repeat(empty)
}

/**
 * Детерминированный ролл вариантов выбора мутаций для Level Up черновика (3 опции).
 * Исключает мутации, уже прокачанные до максимального уровня (DoD 3).
 */
export function rollEndlessMutationOptions(
  seed: number,
  level: number,
  upgrades: Record<string, number> = {}
): EndlessDraftOptionCard[] {
  // Фильтруем пул: только те мутации, которые ещё не достигли maxLevel
  const available = ENDLESS_MUTATION_IDS.filter((id) => {
    const def = ENDLESS_MUTATIONS[id]
    const curLevel = upgrades[id] ?? 0
    return curLevel < def.maxLevel
  })

  if (available.length === 0) return []

  const rng = mulberry32(((seed | 0) * 8191 + level * 104729) | 0)
  const pool = [...available]
  const picksCount = Math.min(3, pool.length)
  const chosen: EndlessMutationId[] = []

  for (let i = 0; i < picksCount; i++) {
    const idx = Math.floor(rng() * pool.length)
    chosen.push(pool[idx]!)
    pool.splice(idx, 1)
  }

  return chosen.map((id) => {
    const def = ENDLESS_MUTATIONS[id]
    const currentLevel = upgrades[id] ?? 0
    const nextLevel = currentLevel + 1
    return {
      id,
      title: def.title,
      desc: def.desc,
      icon: def.icon,
      currentLevel,
      nextLevel,
      maxLevel: def.maxLevel,
      deltaDesc: def.getDeltaDesc(currentLevel),
      badgeColor: def.badgeColor,
      stars: renderStars(currentLevel, def.maxLevel),
    }
  })
}

/**
 * Применение выбранной мутации:
 * - Увеличивает уровень в `g.endlessUpgrades`
 * - Мгновенно применяет он-пик эффект (щит для буфера, спавн шара для мульти-ядра)
 */
export function applyEndlessMutation(
  g: {
    endlessUpgrades?: Record<string, number>
    shield: number
    balls: Array<{
      x: number
      y: number
      vx: number
      vy: number
      r: number
      speed: number
      stuck: boolean
      stuckOffset: number
      trail: unknown[]
      squash: number
      sinceHit: number
    }>
    paddle?: { x: number; y: number }
    fx?: { burst: (x: number, y: number, color: string, count: number, speed: number) => void }
    endlessShieldTimer?: number
  },
  mutationId: EndlessMutationId
): number {
  if (!g.endlessUpgrades) g.endlessUpgrades = {}
  const def = ENDLESS_MUTATIONS[mutationId]
  const curLevel = g.endlessUpgrades[mutationId] ?? 0
  if (curLevel >= def.maxLevel) return curLevel

  const newLevel = curLevel + 1
  g.endlessUpgrades[mutationId] = newLevel

  // Мгновенные бонусы при выборе:
  if (mutationId === "energy_buffer") {
    g.shield = Math.min(5, g.shield + 1)
    g.endlessShieldTimer = getEnergyBufferInterval(newLevel)
    if (g.paddle && g.fx) {
      g.fx.burst(g.paddle.x, g.paddle.y, "#3b82f6", 14, 180)
    }
  } else if (mutationId === "multiball_core") {
    // Спавним дополнительный шар
    const donor = g.balls[0]
    if (donor) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.8
      g.balls.push({
        x: donor.x,
        y: donor.y,
        vx: Math.cos(ang) * donor.speed,
        vy: Math.sin(ang) * donor.speed,
        r: donor.r,
        speed: donor.speed,
        stuck: false,
        stuckOffset: 0,
        trail: [],
        squash: 0,
        sinceHit: 0,
      })
      if (g.fx) {
        g.fx.burst(donor.x, donor.y, "#ec4899", 12, 160)
      }
    }
  }

  return newLevel
}

/**
 * Шаг пассивной регенерации щита от «Энергетического буфера» (T-076).
 */
export function stepEndlessEnergyBuffer(
  g: {
    mode?: string
    shield: number
    endlessUpgrades?: Record<string, number>
    endlessShieldTimer?: number
    fx?: { burst: (x: number, y: number, color: string, count: number, speed: number) => void }
    paddle?: { x: number; y: number }
  },
  dt: number
): void {
  if (g.mode !== "endless") return
  const level = g.endlessUpgrades?.energy_buffer ?? 0
  if (level <= 0) return

  const interval = getEnergyBufferInterval(level)
  g.endlessShieldTimer = (g.endlessShieldTimer ?? interval) - dt
  if (g.endlessShieldTimer <= 0) {
    g.endlessShieldTimer = interval
    if (g.shield < 5) {
      g.shield++
      if (g.paddle && g.fx) {
        g.fx.burst(g.paddle.x, g.paddle.y, "#3b82f6", 10, 160)
      }
    }
  }
}
