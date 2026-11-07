import type { Game } from "./game"
import { lsGet, lsSet } from "./utils"
import { pushHud } from "./game/hudSync"
import { saveProgress } from "./game/progress"

export type ShuttleClassId = "scout" | "engineer" | "assault"

export interface ShuttleClassDef {
  id: ShuttleClassId
  name: string
  subtitle: string
  desc: string
  unlockCost: number // in meta-crystals 💠
  icon: string
  badgeIcon: string
  stats: {
    paddleWidthMult: number
    startingShields: number
    startingLives: number
    laserArmed: boolean
    aimGuide: boolean
    crystalBonusMult: number
  }
  features: string[]
}

export const SHUTTLE_CLASSES: ShuttleClassDef[] = [
  {
    id: "scout",
    name: "Челнок «Искатель»",
    subtitle: "Разведывательный класс",
    desc: "Сбалансированная платформа с дальномерным визором и повышенным сбором кристаллов (+25%). Разблокирован изначально.",
    unlockCost: 0,
    icon: "scout",
    badgeIcon: "🚀",
    stats: {
      paddleWidthMult: 1.0,
      startingShields: 0,
      startingLives: 3,
      laserArmed: false,
      aimGuide: true,
      crystalBonusMult: 1.25,
    },
    features: [
      "🎯 Баллистический визор «Дальномер»",
      "💎 +25% к сбору кристаллов в забеге",
      "⚖️ Сбалансированная платформа",
    ],
  },
  {
    id: "engineer",
    name: "Челнок «Бастион»",
    subtitle: "Инженерный класс",
    desc: "Укреплённая широкая платформа (+15% ширины) с установленным генератором энергощита (старт с 1 щитом) и 4 жизнями.",
    unlockCost: 50,
    icon: "engineer",
    badgeIcon: "🛡️",
    stats: {
      paddleWidthMult: 1.15,
      startingShields: 1,
      startingLives: 4,
      laserArmed: false,
      aimGuide: false,
      crystalBonusMult: 1.0,
    },
    features: [
      "🛡️ Старт с 1 энергетическим щитом",
      "❤️ 4 жизни корпуса вместо 3",
      "📏 Широкая платформа (+15% ширины)",
    ],
  },
  {
    id: "assault",
    name: "Челнок «Корсар»",
    subtitle: "Штурмовой класс",
    desc: "Боевой челнок с предустановленным лазерным орудием («Фотон-1» заряжен на старте каждого сектора) и повышенной маневренностью.",
    unlockCost: 100,
    icon: "assault",
    badgeIcon: "⚡",
    stats: {
      paddleWidthMult: 0.95,
      startingShields: 0,
      startingLives: 3,
      laserArmed: true,
      aimGuide: false,
      crystalBonusMult: 1.0,
    },
    features: [
      "🔴 Заряженный лазер «Фотон-1» в каждом секторе",
      "⚡ Компактная юркая ракетка",
      "💥 Высокий наступательный потенциал",
    ],
  },
]

export const SHUTTLE_CLASSES_MAP: Record<ShuttleClassId, ShuttleClassDef> = Object.fromEntries(
  SHUTTLE_CLASSES.map((c) => [c.id, c])
) as Record<ShuttleClassId, ShuttleClassDef>

export const SHUTTLE_CLASSES_STORAGE_KEY = "sharoboy-unlocked-classes"
export const SHUTTLE_SELECTED_STORAGE_KEY = "sharoboy-selected-class"

export function loadUnlockedClasses(): ShuttleClassId[] {
  const raw = lsGet(SHUTTLE_CLASSES_STORAGE_KEY)
  const defaultList: ShuttleClassId[] = ["scout"]
  if (!raw) return defaultList
  try {
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(
        (id): id is ShuttleClassId => id === "scout" || id === "engineer" || id === "assault"
      )
      if (!valid.includes("scout")) valid.unshift("scout")
      return valid
    }
    return defaultList
  } catch {
    return defaultList
  }
}

export function saveUnlockedClasses(classes: ShuttleClassId[]) {
  const unique = Array.from(new Set(classes))
  lsSet(SHUTTLE_CLASSES_STORAGE_KEY, JSON.stringify(unique))
}

export function loadSelectedClass(): ShuttleClassId {
  const raw = lsGet(SHUTTLE_SELECTED_STORAGE_KEY)
  if (raw === "engineer" || raw === "assault" || raw === "scout") {
    return raw
  }
  return "scout"
}

export function saveSelectedClass(classId: ShuttleClassId) {
  lsSet(SHUTTLE_SELECTED_STORAGE_KEY, classId)
}

/** Разблокировка челнока за мета-кристаллы. */
export function unlockShuttleClass(g: Game, classId: ShuttleClassId): boolean {
  const def = SHUTTLE_CLASSES_MAP[classId]
  if (!def) return false
  if (g.unlockedClasses.includes(classId)) return true

  const cost = def.unlockCost
  const meta = g.metaCrystals ?? 0
  if (meta < cost) return false

  g.metaCrystals = meta - cost
  g.unlockedClasses = [...g.unlockedClasses, classId]
  saveUnlockedClasses(g.unlockedClasses)
  saveProgress(g)
  g.sfx?.achievement?.()
  pushHud(g)
  return true
}

/** Выбор активного челнока для экспедиций. */
export function selectShuttleClass(g: Game, classId: ShuttleClassId): boolean {
  if (!g.unlockedClasses.includes(classId)) return false
  g.selectedClass = classId
  saveSelectedClass(classId)
  g.sfx?.ui?.()
  pushHud(g)
  return true
}
