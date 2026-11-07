import type { Game } from "./game"
import { lsGet, lsSet } from "./utils"
import { pushHud } from "./game/hudSync"
import { saveProgress } from "./game/progress"

export type StationBlueprintId = "blueprint_vault" | "blueprint_teleport" | "blueprint_altar"

export interface StationBlueprintDef {
  id: StationBlueprintId
  name: string
  subtitle: string
  desc: string
  cost: number // in meta-crystals 💠
  icon: string
  perk: string
}

export const STATION_BLUEPRINTS: StationBlueprintDef[] = [
  {
    id: "blueprint_vault",
    name: "Чертеж: Сейф Сингулярности",
    subtitle: "Сверхзащищённый отсек",
    desc: "Модернизирует тайники станции: вскрытие схрона гарантированно приносит боевой модуль челнока и повышенный куш монет (+150 🪙).",
    cost: 60,
    icon: "vault",
    perk: "Гарантированный модуль и супер-бонус в тайниках",
  },
  {
    id: "blueprint_teleport",
    name: "Чертеж: Квантовый переход",
    subtitle: "Пространственные шлюзы",
    desc: "Разблокирует скрытые квантовые проходы между боковыми ветками карты станции для свободного маневрирования.",
    cost: 80,
    icon: "teleport",
    perk: "Тайные квантовые переходы между ветками карты",
  },
  {
    id: "blueprint_altar",
    name: "Чертеж: Нано-святилище",
    subtitle: "Технологии Предтеч",
    desc: "Алтари Бездны позволяют получить мощный боевой модуль челнока через квантовый резонанс без принесения в жертву прочности корпуса.",
    cost: 120,
    icon: "altar",
    perk: "Безопасное получение модулей у древних алтарей",
  },
]

export const STATION_BLUEPRINTS_MAP: Record<StationBlueprintId, StationBlueprintDef> =
  Object.fromEntries(STATION_BLUEPRINTS.map((b) => [b.id, b])) as Record<
    StationBlueprintId,
    StationBlueprintDef
  >

export const BLUEPRINTS_STORAGE_KEY = "sharoboy-unlocked-blueprints"

export function loadUnlockedBlueprints(): StationBlueprintId[] {
  const raw = lsGet(BLUEPRINTS_STORAGE_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (id): id is StationBlueprintId =>
          id === "blueprint_vault" || id === "blueprint_teleport" || id === "blueprint_altar"
      )
    }
    return []
  } catch {
    return []
  }
}

export function saveUnlockedBlueprints(blueprints: StationBlueprintId[]) {
  const unique = Array.from(new Set(blueprints))
  lsSet(BLUEPRINTS_STORAGE_KEY, JSON.stringify(unique))
}

export function unlockBlueprint(g: Game, id: StationBlueprintId): boolean {
  const def = STATION_BLUEPRINTS_MAP[id]
  if (!def) return false
  if (g.unlockedBlueprints.includes(id)) return true

  const cost = def.cost
  const meta = g.metaCrystals ?? 0
  if (meta < cost) return false

  g.metaCrystals = meta - cost
  g.unlockedBlueprints = [...g.unlockedBlueprints, id]
  saveUnlockedBlueprints(g.unlockedBlueprints)
  saveProgress(g)
  g.sfx?.achievement?.()
  pushHud(g)
  return true
}

export function hasBlueprint(
  g: { unlockedBlueprints?: readonly StationBlueprintId[] } | undefined,
  id: StationBlueprintId
): boolean {
  return Boolean(g?.unlockedBlueprints?.includes(id))
}
