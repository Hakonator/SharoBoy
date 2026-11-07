/**
 * Рогаликовая карта кампании (в духе Slay the Spire): направленный ациклический
 * граф слева-направо с туманом войны, ветвлением 1–3 и схождением всех ветвей
 * в единого финального босса.
 *
 * Генерация чистая и детерминированная: одна и та же цифра-сид всегда даёт
 * одинаковую карту (тот же ГПСЧ mulberry32, что у волн бесконечного режима).
 * Никаких обращений к DOM/движку — модуль тестируется автономно.
 */

import type { MinibossKind } from "./minibosses"
import type { CampaignChallenge } from "./campaignChallenges"
import type { BossVariantKind } from "./bossVariants"
import type { DuoBossKind } from "./types"

export {
  MAP_TIERS,
  MIN_BRANCHES,
  MAX_BRANCHES,
  MAX_TIER_WIDTH,
  EVENT_NODE_CHANCE,
  EVENT_MAX_BACK_TIERS,
  EVENT_TEXTS,
  EVENT_NAMES,
  GENERAL_EVENT_NAMES,
  TERMINAL_NAMES,
  SIDE_POCKET_NAMES,
  CACHE_NAMES,
  QUEST_NAMES,
  ALTAR_NAMES,
  getActTerminalTier,
  SHOP_NODE_CHANCE,
  CHALLENGE_NODE_CHANCE,
  SHOP_NAMES,
  CHALLENGE_NAMES,
  TIER_STEP_NODE_WIDTHS,
  generateCampaignMap,
} from "./campaignMapLayout"
export { createQuestChallenge, createCacheChallenge } from "./campaignChallenges"

export interface CampaignNode {
  /** Сквозной числовой идентификатор узла. */
  id: number
  /** Ярус слева-направо (0 — старт, tiers-1 — босс). */
  tier: number
  /**
   * Нормализованные координаты для отрисовки оверлеем карты.
   *
   * `x` выровнен по ярусам: узлы одного яруса делят одну колонку, шаг между
   * колонками — `TIER_STEP_NODE_WIDTHS` ширин узла, по краям полотна остаётся
   * по половине ширины узла. Полотно в ширина узлах — `(tiers − 1) * STEP + 1`,
   * `x` в диапазоне (0..2) при STEP = 2. Полотно рисуется шириной
   * `(tiers − 1) * step + nodeWidth` px (см. `src/ui/screens/map.tsx`), поэтому
   * расстояние между ярусами на экране постоянно: 2 ширины узла при любой
   * ширине экрана. `y` — доля высоты полотна (0..1).
   */
  x: number
  y: number
  /** Единственный финальный босс карты. */
  isBoss: boolean
  /** Узел-событие: без боя, переносит игрока на один из пройденных узлов. */
  isEvent: boolean
  /** Узел-магазин: торговля за монеты (жизни, щиты, временные перки). */
  isShop?: boolean
  /** Элитный узел-испытание: повышенная сложность и щедрая награда. */
  isChallenge?: boolean
  /** Сюжетный терминал станции «СФЕРА-1080» с записями бортового журнала. */
  isTerminal?: boolean
  /** Боковой тупиковый карман/отсек станции для побочных миссий и находок. */
  isSidePocket?: boolean
  /** Малый узел тайника/схрона: 30-секундная блиц-комната с контейнером наград (28x28). */
  isCache?: boolean
  /** Малый узел квеста-ответвления с особыми правилами боя (32x32). */
  isQuest?: boolean
  /** Древний алтарь жертвоприношений станции: получение даров/реликвий (36x36). */
  isAltar?: boolean
  /** Парный/групповой босс ответвления (T-082). */
  isDuoBoss?: boolean
  /** Вид дуо-босса: Крио-Тандем, Охотники рифов, Электрический консилиум (T-082). */
  duoBossKind?: DuoBossKind
  /** Квестовое боевое условие для узла-испытания. */
  challenge?: CampaignChallenge
  /** Вид босса для узлов боссов Актов и Финала. */
  bossKind?: BossVariantKind
  /** Отображаемое имя узла. */
  name: string
}

export interface CampaignEdge {
  from: number
  to: number
}

export interface CampaignMap {
  seed: number
  tiers: number
  nodes: CampaignNode[]
  edges: CampaignEdge[]
  startId: number
  bossId: number
}

/** Снимок карты для React-оверлея: что видно игроку и где он сейчас. */
export interface CampaignMapView {
  seed: number
  tiers: number
  nodes: CampaignNode[]
  edges: CampaignEdge[]
  startId: number
  bossId: number
  /** Расклад минибоссов по узлам (детерминирован сидом карты); в узле может
   *  быть и пара существ. */
  minibosses: Record<number, MinibossKind[]>
  /** Текущая позиция игрока (узел, на котором он стоит). */
  playerId: number
  /** Узлы, пройденные игроком (путь остаётся видимым). */
  visited: number[]
  /** Туман войны: узлы, рассеянные радаром станции (в радиусе 2 шагов от пройденных). */
  visible: number[]
  /** Узлы, доступные для перехода прямо сейчас (ровно 1 шаг от текущей позиции). */
  navigable?: number[]
  /** Цель текущего события-телепорта, показывается поверх тумана войны. */
  eventTargetId?: number
}

/**
 * Создаёт карту забега. Ширины ярусов блуждают с шагом ±1 в пределах 2..4
 * (развилка выбора 2–4 ветви) и принудительно сходятся к 1 на ярусе босса.
 * Включает боковые карманы (отсеки схронов) и внутриярусные переходы-коридоры,
 * образующие циклы и альтернативные маршруты станции.
 */

export function nodeById(map: CampaignMap, id: number): CampaignNode | undefined {
  return map.nodes.find((n) => n.id === id)
}

/** Узлы, достижимые из данного за один шаг (исходящие рёбра). */
export function outgoingIds(map: CampaignMap, id: number): number[] {
  return map.edges.filter((e) => e.from === id).map((e) => e.to)
}

/** Узлы, из которых можно попасть в данный (входящие рёбра). */
export function incomingIds(map: CampaignMap, id: number): number[] {
  return map.edges.filter((e) => e.to === id).map((e) => e.from)
}

/**
 * Туман войны: узлы, видимые игроку на карте.
 * Рассеивается вокруг всех пройденных узлов (visited) на радиус до radius шагов
 * (по умолчанию 2 шага) по коридорам станции.
 */
export function visibleFrom(
  map: CampaignMap,
  playerId: number,
  visited: number[] = [playerId],
  radius = 2
): number[] {
  const visible = new Set<number>()
  const queue: { id: number; dist: number }[] = []
  const distMap = new Map<number, number>()

  const startNodes = new Set<number>([...visited, playerId])
  for (const id of startNodes) {
    visible.add(id)
    distMap.set(id, 0)
    queue.push({ id, dist: 0 })
  }

  while (queue.length > 0) {
    const { id, dist } = queue.shift()!
    if (dist >= radius) continue

    for (const e of map.edges) {
      let neighbor = -1
      if (e.from === id) neighbor = e.to
      else if (e.to === id) neighbor = e.from
      if (neighbor === -1) continue

      const nextDist = dist + 1
      if (!distMap.has(neighbor) || distMap.get(neighbor)! > nextDist) {
        distMap.set(neighbor, nextDist)
        visible.add(neighbor)
        if (nextDist < radius) {
          queue.push({ id: neighbor, dist: nextDist })
        }
      }
    }
  }

  return Array.from(visible)
}

/**
 * Узлы, доступные для перехода прямо сейчас (ровно 1 шаг от текущей позиции игрока).
 * Включает:
 * 1. Исходящие коридоры (вперед или в боковые карманы).
 * 2. Входящие/обратные коридоры в уже исследованные узлы (свободный возврат / backtracking).
 * 3. Внутриярусные переходы (коридоры между отсеками одного яруса).
 */
export function navigableFrom(
  map: CampaignMap,
  playerId: number,
  visited: number[] = [playerId]
): number[] {
  const result: number[] = []
  for (const n of map.nodes) {
    if (n.id === playerId) continue
    if (isAdjacent(map, playerId, n.id, visited)) {
      result.push(n.id)
    }
  }
  return result
}

/**
 * Доступен ли узел targetId для перехода из текущей позиции playerId.
 * Поддерживает свободный возврат назад (backtracking) по уже пройденным секторам.
 */
export function isAdjacent(
  map: CampaignMap,
  playerId: number,
  targetId: number,
  visited?: number[]
): boolean {
  if (playerId === targetId) return false

  // Прямое исходящее ребро (вперед или в боковой карман)
  const hasOutgoing = map.edges.some((e) => e.from === playerId && e.to === targetId)
  if (hasOutgoing) return true

  // Обратное ребро (возврат назад по исследованным коридорам)
  const hasIncoming = map.edges.some((e) => e.to === playerId && e.from === targetId)
  if (hasIncoming) {
    if (visited === undefined) return true
    if (visited.includes(targetId)) return true

    // Внутриярусные переходы между отсеками одного яруса открыты в обе стороны
    const pNode = nodeById(map, playerId)
    const tNode = nodeById(map, targetId)
    if (pNode && tNode && pNode.tier === tNode.tier) return true
  }

  return false
}

/**
 * Проверяет наличие циклов в графе станции (включая контуры коридоров).
 */
export function hasCycles(map: CampaignMap): boolean {
  const adj = new Map<number, number[]>()
  for (const n of map.nodes) adj.set(n.id, [])
  for (const e of map.edges) {
    adj.get(e.from)?.push(e.to)
    adj.get(e.to)?.push(e.from)
  }

  const visited = new Set<number>()

  for (const node of map.nodes) {
    if (visited.has(node.id)) continue
    const stack: { current: number; parent: number | null }[] = [{ current: node.id, parent: null }]
    while (stack.length > 0) {
      const { current, parent } = stack.pop()!
      if (!visited.has(current)) {
        visited.add(current)
        for (const neighbor of adj.get(current) ?? []) {
          if (!visited.has(neighbor)) {
            stack.push({ current: neighbor, parent: current })
          } else if (neighbor !== parent) {
            return true
          }
        }
      }
    }
  }

  return false
}
