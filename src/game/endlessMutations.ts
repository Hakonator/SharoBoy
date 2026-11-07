import { mulberry32 } from "./utils"
import type { Block } from "./types"

/**
 * Идентификаторы уровневых мутаций бесконечного режима (T-076, T-077).
 */
export type EndlessMutationId =
  | "kinetic_impulse"
  | "chrono_damper"
  | "biogel_catalyst"
  | "biogel_magnet"
  | "multiball_core"
  | "energy_buffer"
  | "explosive_payload"
  | "electric_cascade"

/**
 * Идентификаторы сверх-эволюций бесконечного режима (T-077).
 */
export type EndlessEvolutionId =
  "void_supernova" | "static_railgun" | "golden_vortex" | "orbital_armada"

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

export interface EndlessEvolutionDef {
  readonly id: EndlessEvolutionId
  readonly title: string
  readonly desc: string
  readonly recipeDesc: string
  readonly ingredients: readonly [EndlessMutationId, EndlessMutationId]
  readonly requiredLevels: readonly [number, number]
  readonly icon: string
  readonly color: string
  readonly glowColor: string
}

export interface EndlessDraftOptionCard {
  id: string
  title: string
  desc: string
  icon: string
  currentLevel: number
  nextLevel: number
  maxLevel: number
  deltaDesc: string
  badgeColor: string
  stars: string
  /** Флаг ультимативной эволюции для золотого стиля карточки (T-077). */
  isEvolution?: boolean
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
  explosive_payload: {
    id: "explosive_payload",
    title: "Разрывной заряд",
    desc: "Каждый отскок шара от блока порождает плазменную взрывную волну по площади.",
    icon: "💣",
    maxLevel: 4,
    badgeColor: "#f97316",
    getDeltaDesc(lvl: number) {
      if (lvl === 0) return "Взрыв при ударе (радиус 55 px, урон 1)"
      if (lvl === 1) return "Радиус взрыва: 55 → 70 px"
      if (lvl === 2) return "Урон взрыва: 1 → 2, радиус: 85 px"
      return "Радиус взрыва: 85 → 100 px, урон 2 (МАКС)"
    },
  },
  electric_cascade: {
    id: "electric_cascade",
    title: "Электро-каскад",
    desc: "Удары шара порождают цепные электрические разряды по соседним блокам.",
    icon: "⚡",
    maxLevel: 4,
    badgeColor: "#eab308",
    getDeltaDesc(lvl: number) {
      if (lvl === 0) return "Цепь молний: 2 соседних блока (урон 1)"
      if (lvl === 1) return "Цепь молний: 2 → 3 цели"
      if (lvl === 2) return "Цепь молний: 3 → 4 цели"
      return "Цепь молний: 4 → 5 целей, урон 2 (МАКС)"
    },
  },
}

export const ENDLESS_MUTATION_IDS: readonly EndlessMutationId[] = [
  "kinetic_impulse",
  "explosive_payload",
  "chrono_damper",
  "electric_cascade",
  "biogel_catalyst",
  "biogel_magnet",
  "multiball_core",
  "energy_buffer",
]

export const ENDLESS_EVOLUTIONS: Record<EndlessEvolutionId, EndlessEvolutionDef> = {
  void_supernova: {
    id: "void_supernova",
    title: "Сверхновая Бездны",
    desc: "Каждый удар детонирует весь смежный кластер блоков с колоссальным уроном ×3.",
    recipeDesc: "Кинетический импульс (ур. 5) + Разрывной заряд (ур. 4)",
    ingredients: ["kinetic_impulse", "explosive_payload"],
    requiredLevels: [5, 4],
    icon: "🌌",
    color: "#fbbf24",
    glowColor: "rgba(251, 191, 36, 0.6)",
  },
  static_railgun: {
    id: "static_railgun",
    title: "Статический Рельсотрон",
    desc: "Тяжелый шар-луч прошивает блоки насквозь и заливает поле разветвленными молниями.",
    recipeDesc: "Электро-каскад (ур. 4) + Хроно-демпфер (ур. 4)",
    ingredients: ["electric_cascade", "chrono_damper"],
    requiredLevels: [4, 4],
    icon: "⚡",
    color: "#38bdf8",
    glowColor: "rgba(56, 189, 248, 0.6)",
  },
  golden_vortex: {
    id: "golden_vortex",
    title: "Золотой Вихрь",
    desc: "Монетки биогеля притягиваются мгновенно со всего экрана; каждые 10 монет вызывают лазерный шквал.",
    recipeDesc: "Катализатор биогеля (ур. 4) + Магнит биогеля (ур. 4)",
    ingredients: ["biogel_catalyst", "biogel_magnet"],
    requiredLevels: [4, 4],
    icon: "🌀",
    color: "#f59e0b",
    glowColor: "rgba(245, 158, 11, 0.6)",
  },
  orbital_armada: {
    id: "orbital_armada",
    title: "Орбитальная Армада",
    desc: "Шары получают постоянные защитные ауры; при падении последнего шара срабатывает спасительный барьер раз в 45 сек.",
    recipeDesc: "Мульти-ядро (ур. 3) + Энергетический буфер (ур. 3)",
    ingredients: ["multiball_core", "energy_buffer"],
    requiredLevels: [3, 3],
    icon: "🛸",
    color: "#a855f7",
    glowColor: "rgba(168, 85, 247, 0.6)",
  },
}

export const ENDLESS_EVOLUTION_IDS: readonly EndlessEvolutionId[] = [
  "void_supernova",
  "static_railgun",
  "golden_vortex",
  "orbital_armada",
]

/** Проверка, является ли строка известным идентификатором мутации. */
export function isEndlessMutationId(id: string): id is EndlessMutationId {
  return id in ENDLESS_MUTATIONS
}

/** Проверка, является ли строка известным идентификатором сверх-эволюции. */
export function isEndlessEvolutionId(id: string): id is EndlessEvolutionId {
  return id in ENDLESS_EVOLUTIONS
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

/** Параметры взрыва от «Разрывного заряда» (радиус, урон, число целей). */
export function getExplosivePayloadStats(level: number): {
  radius: number
  damage: number
  maxTargets: number
} {
  if (level <= 0) return { radius: 0, damage: 0, maxTargets: 0 }
  if (level === 1) return { radius: 55, damage: 1, maxTargets: 6 }
  if (level === 2) return { radius: 70, damage: 1, maxTargets: 8 }
  if (level === 3) return { radius: 85, damage: 2, maxTargets: 10 }
  return { radius: 100, damage: 2, maxTargets: 12 }
}

/** Число целей цепи молний от «Электро-каскада». */
export function getElectricCascadeTargetCount(level: number): number {
  if (level <= 0) return 0
  if (level === 1) return 2
  if (level === 2) return 3
  if (level === 3) return 4
  return 5
}

/** Проверка выполнения условий рецепта сверх-эволюции (T-077). */
export function isEvolutionEligible(
  evolutionId: EndlessEvolutionId,
  upgrades: Record<string, number> = {},
  evolutions: Record<string, boolean> = {}
): boolean {
  if (evolutions[evolutionId]) return false
  const def = ENDLESS_EVOLUTIONS[evolutionId]
  if (!def) return false
  const [ing1, ing2] = def.ingredients
  const [req1, req2] = def.requiredLevels
  return (upgrades[ing1] ?? 0) >= req1 && (upgrades[ing2] ?? 0) >= req2
}

/** Получить список всех готовых к синтезу сверх-эволюций. */
export function getEligibleEvolutions(
  upgrades: Record<string, number> = {},
  evolutions: Record<string, boolean> = {}
): EndlessEvolutionId[] {
  return ENDLESS_EVOLUTION_IDS.filter((id) => isEvolutionEligible(id, upgrades, evolutions))
}

/** Вспомогательный рендерер текстовых звёзд уровня (например, "★★☆☆☆"). */
export function renderStars(currentLevel: number, maxLevel: number): string {
  const filled = Math.max(0, Math.min(currentLevel, maxLevel))
  const empty = Math.max(0, maxLevel - filled)
  return "★".repeat(filled) + "☆".repeat(empty)
}

/**
 * Детерминированный ролл вариантов выбора мутаций для Level Up черновика (3 опции).
 * 1. Проверяет готовые сверх-эволюции по рецептам (T-077) и гарантированно предлагает их.
 * 2. Исключает мутации, уже прокачанные до максимального уровня (DoD 3).
 */
export function rollEndlessMutationOptions(
  seed: number,
  level: number,
  upgrades: Record<string, number> = {},
  evolutions: Record<string, boolean> = {}
): EndlessDraftOptionCard[] {
  const result: EndlessDraftOptionCard[] = []

  // 1. Проверяем готовые сверх-эволюции
  const eligibleEvos = getEligibleEvolutions(upgrades, evolutions)
  if (eligibleEvos.length > 0) {
    const rngEvo = mulberry32(((seed | 0) * 9283 + level * 7919) | 0)
    const evoPool = [...eligibleEvos]
    // Предлагаем до 2 готовых эволюций, оставляя место и под обычные карточки
    const evoPicksCount = Math.min(2, evoPool.length)
    for (let i = 0; i < evoPicksCount; i++) {
      const idx = Math.floor(rngEvo() * evoPool.length)
      const evoId = evoPool[idx]!
      evoPool.splice(idx, 1)
      const def = ENDLESS_EVOLUTIONS[evoId]
      result.push({
        id: evoId,
        title: def.title,
        desc: def.desc,
        icon: def.icon,
        currentLevel: 1,
        nextLevel: 1,
        maxLevel: 1,
        deltaDesc: `👑 РЕЦЕПТ ВЫПОЛНЕН: ${def.recipeDesc}`,
        badgeColor: def.color,
        stars: "👑 УЛЬТИМЕЙТ",
        isEvolution: true,
      })
    }
  }

  // 2. Добираем обычные мутации до 3 карточек
  const remainingSlots = 3 - result.length
  if (remainingSlots > 0) {
    const available = ENDLESS_MUTATION_IDS.filter((id) => {
      const def = ENDLESS_MUTATIONS[id]
      const curLevel = upgrades[id] ?? 0
      return curLevel < def.maxLevel
    })

    if (available.length > 0) {
      const rng = mulberry32(((seed | 0) * 8191 + level * 104729) | 0)
      const pool = [...available]
      const picksCount = Math.min(remainingSlots, pool.length)

      for (let i = 0; i < picksCount; i++) {
        const idx = Math.floor(rng() * pool.length)
        const id = pool[idx]!
        pool.splice(idx, 1)
        const def = ENDLESS_MUTATIONS[id]
        const currentLevel = upgrades[id] ?? 0
        const nextLevel = currentLevel + 1
        result.push({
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
        })
      }
    }
  }

  return result
}

/**
 * Применение выбранной мутации:
 * - Увеличивает уровень в `g.endlessUpgrades`
 * - Мгновенно применяет он-пик эффект (щит для буфера, спавн шара для мульти-ядра, вспышки)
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
  } else if (mutationId === "explosive_payload") {
    if (g.paddle && g.fx) {
      g.fx.burst(g.paddle.x, g.paddle.y - 10, "#f97316", 14, 190)
    }
  } else if (mutationId === "electric_cascade") {
    if (g.paddle && g.fx) {
      g.fx.burst(g.paddle.x, g.paddle.y - 10, "#eab308", 14, 190)
    }
  }

  return newLevel
}

/**
 * Применение выбранной сверх-эволюции (T-077):
 * - Фиксирует разблокировку в `g.endlessEvolutions`
 * - Создаёт яркую праздничную анимацию синтеза
 * - Мгновенно применяет уникальные бонусы (например, спавн +2 шаров для Орбитальной Армады)
 */
export function applyEndlessEvolution(
  g: {
    endlessEvolutions?: Record<string, boolean>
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
    shield: number
    fx?: {
      burst: (x: number, y: number, color: string, count: number, speed: number) => void
      rings: Array<{ x: number; y: number; r: number; maxR: number; color: string; t: number }>
      popups: Array<{ x: number; y: number; text: string; color: string; t: number; size: number }>
    }
    w: number
    h: number
    shake?: number
    flash?: number
    sfx?: {
      win?: () => void
      power?: () => void
    }
  },
  evoId: EndlessEvolutionId
): void {
  if (!g.endlessEvolutions) g.endlessEvolutions = {}
  g.endlessEvolutions[evoId] = true

  const def = ENDLESS_EVOLUTIONS[evoId]
  if (!def) return

  if (g.fx) {
    g.fx.burst(g.w / 2, g.h * 0.45, def.color, 32, 320)
    g.fx.rings.push({
      x: g.w / 2,
      y: g.h * 0.45,
      r: 12,
      maxR: 190,
      color: def.glowColor,
      t: 0,
    })
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.4,
      text: `👑 СВЕРХ-ЭВОЛЮЦИЯ: ${def.title}! 👑`,
      color: def.color,
      t: 0,
      size: 24,
    })
  }

  g.sfx?.win?.()
  if (g.shake !== undefined) g.shake = Math.max(g.shake, 16)
  if (g.flash !== undefined) g.flash = 0.6

  if (evoId === "orbital_armada") {
    // Мгновенный спавн +2 дополнительных шаров для армады
    const donor = g.balls[0]
    const speed = donor?.speed ?? 450
    const bx = donor?.x ?? g.w / 2
    const by = donor?.y ?? g.h * 0.6
    for (let i = 0; i < 2; i++) {
      const ang = -Math.PI * 0.5 + (i === 0 ? -0.4 : 0.4)
      g.balls.push({
        x: bx,
        y: by,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        r: donor?.r ?? 8,
        speed,
        stuck: false,
        stuckOffset: 0,
        trail: [],
        squash: 0,
        sinceHit: 0,
      })
    }
  }
}

/**
 * Шквал орбитальных лазеров «Золотого Вихря» (T-077).
 * Вызывается каждые 10 собранных энерго-монеток биогеля:
 * 3 вертикальные лазерные колонны зачищают блоки по всей высоте арены.
 */
export function fireGoldenVortexBarrage(g: {
  w: number
  h: number
  blocks: Block[]
  fx?: {
    burst: (x: number, y: number, color: string, count: number, speed: number) => void
    rings: Array<{ x: number; y: number; r: number; maxR: number; color: string; t: number }>
    popups: Array<{ x: number; y: number; text: string; color: string; t: number; size: number }>
  }
  sfx?: { laser?: () => void }
  shake?: number
  damageBlock?: (block: Block, dmg: number) => void
  onBlockDestroyed?: (tier?: number) => void
}): void {
  const columns = [g.w * 0.25, g.w * 0.5, g.w * 0.75]
  g.sfx?.laser?.()
  if (g.shake !== undefined) g.shake = Math.min(g.shake + 5, 12)

  for (const cx of columns) {
    if (g.fx) {
      g.fx.rings.push({
        x: cx,
        y: g.h * 0.45,
        r: 6,
        maxR: 50,
        color: "rgba(251, 191, 36, 0.95)",
        t: 0,
      })
      g.fx.burst(cx, g.h * 0.4, "#fbbf24", 12, 220)
    }

    for (const b of g.blocks) {
      if (b.dead || b.isMiniboss || b.bomb) continue
      if (Math.abs(b.x - cx) <= b.rx + 14) {
        if (g.damageBlock) {
          g.damageBlock(b, 3)
        } else {
          b.hp = Math.max(0, b.hp - 3)
          if (b.hp <= 0) {
            b.dead = true
            g.onBlockDestroyed?.(b.tier)
          }
        }
      }
    }
  }

  if (g.fx) {
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.35,
      text: "⚡ ЗОЛОТОЙ ВИХРЬ // ШКВАЛ ЛАЗЕРОВ! ⚡",
      color: "#fbbf24",
      t: 0,
      size: 20,
    })
  }
}

/**
 * Аварийный кинетический барьер «Орбитальной Армады» (T-077).
 * При падении последнего шара спасает забег раз в 45 сек:
 * отбрасывает мячи вверх, восстанавливает силовой щит и генерирует мощную ударную волну.
 */
export function tryTriggerOrbitalArmadaSave(g: {
  mode?: string
  endlessEvolutions?: Record<string, boolean>
  orbitalArmadaCooldown?: number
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
  shield: number
  w: number
  h: number
  fx?: {
    burst: (x: number, y: number, color: string, count: number, speed: number) => void
    rings: Array<{ x: number; y: number; r: number; maxR: number; color: string; t: number }>
    popups: Array<{ x: number; y: number; text: string; color: string; t: number; size: number }>
  }
  sfx?: {
    power?: () => void
    shieldHit?: (pan: number) => void
  }
  shake?: number
  flash?: number
}): boolean {
  if (g.mode !== "endless") return false
  if (!g.endlessEvolutions?.orbital_armada) return false
  if ((g.orbitalArmadaCooldown ?? 0) > 0) return false

  g.orbitalArmadaCooldown = 45
  g.shield = Math.max(g.shield, 3)

  const px = g.paddle?.x ?? g.w / 2
  const py = (g.paddle?.y ?? g.h - 40) - 20
  const speed = 480
  const ang1 = -Math.PI * 0.5 - 0.35
  const ang2 = -Math.PI * 0.5 + 0.35

  g.balls.push(
    {
      x: px - 15,
      y: py,
      vx: Math.cos(ang1) * speed,
      vy: Math.sin(ang1) * speed,
      r: 8,
      speed,
      stuck: false,
      stuckOffset: 0,
      trail: [],
      squash: 0,
      sinceHit: 0,
    },
    {
      x: px + 15,
      y: py,
      vx: Math.cos(ang2) * speed,
      vy: Math.sin(ang2) * speed,
      r: 8,
      speed,
      stuck: false,
      stuckOffset: 0,
      trail: [],
      squash: 0,
      sinceHit: 0,
    }
  )

  if (g.fx) {
    g.fx.burst(px, py, "#c084fc", 24, 320)
    g.fx.rings.push({
      x: px,
      y: py,
      r: 10,
      maxR: 160,
      color: "rgba(192, 132, 252, 0.9)",
      t: 0,
    })
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.45,
      text: "🛡️ ОРБИТАЛЬНАЯ АРМАДА // АВАРИЙНЫЙ СПАСИТЕЛЬ! 🛡️",
      color: "#c084fc",
      t: 0,
      size: 20,
    })
  }

  g.sfx?.power?.()
  g.sfx?.shieldHit?.(0)
  if (g.shake !== undefined) g.shake = Math.min(g.shake + 6, 15)
  if (g.flash !== undefined) g.flash = 0.5

  return true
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
