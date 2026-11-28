import { describe, expect, it } from "vitest"

import {
  MAX_BRANCHES,
  MIN_BRANCHES,
  generateCampaignMap,
  getActTerminalTier,
  hasCycles,
  incomingIds,
  isAdjacent,
  navigableFrom,
  nodeById,
  outgoingIds,
  visibleFrom,
  SIDE_POCKET_NAMES,
  CACHE_NAMES,
  QUEST_NAMES,
  ALTAR_NAMES,
  CHALLENGE_NAMES,
  SHOP_NAMES,
  type CampaignMap,
} from "./campaignMap"
import { EVENT_NAMES } from "./campaignMapLayout"

/** Все узлы, достижимые из start по исходящим рёбрам (обход в ширину). */
function reachableFrom(map: CampaignMap, start: number): Set<number> {
  const seen = new Set<number>()
  const queue = [start]
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]
    if (seen.has(id)) continue
    seen.add(id)
    for (const to of outgoingIds(map, id)) {
      if (!seen.has(to)) queue.push(to)
    }
  }
  return seen
}

describe("generateCampaignMap", () => {
  it("держит структурные инварианты на множестве сидов", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const map = generateCampaignMap(seed)

      // уникальные id и корректные координаты
      expect(new Set(map.nodes.map((n) => n.id)).size).toBe(map.nodes.length)
      for (const n of map.nodes) {
        expect(n.x).toBeGreaterThanOrEqual(0)
        expect(n.x).toBeLessThanOrEqual(1)
        expect(n.y).toBeGreaterThanOrEqual(0)
        expect(n.y).toBeLessThanOrEqual(1)
      }

      // ровно один старт (левый ярус) и боссы (актов и финальный)
      expect(map.nodes.filter((n) => n.tier === 0)).toHaveLength(1)
      expect(map.startId).toBe(map.nodes[0].id)
      const bosses = map.nodes.filter((n) => n.isBoss)
      expect(bosses).toHaveLength(3)
      expect(bosses[bosses.length - 1].id).toBe(map.bossId)
      expect(map.bossId).toBe(map.nodes[map.nodes.length - 1].id)

      // ярусы обычных боёв (кроме узлов боссов актов) не уже двух узлов (развилка выбора 2–4)
      for (let t = 1; t < map.tiers - 1; t++) {
        if (t === 9 || t === 19) {
          expect(map.nodes.filter((n) => n.tier === t && !n.isSidePocket).length).toBe(1)
        } else {
          expect(map.nodes.filter((n) => n.tier === t).length).toBeGreaterThanOrEqual(2)
        }
      }

      // ветвление магистрали: у обычного узла магистрали 2..4 исходящих вперед по магистрали, у босса — ни одного
      for (const n of map.nodes) {
        if (n.id === map.bossId || n.isSidePocket) {
          continue
        }
        const forwardOut = map.edges.filter((e) => {
          if (e.from !== n.id) return false
          const toNode = nodeById(map, e.to)
          return toNode && toNode.tier === n.tier + 1 && !toNode.isSidePocket
        })
        const nextWidth = map.nodes.filter((m) => m.tier === n.tier + 1 && !m.isSidePocket).length
        expect(forwardOut.length).toBeGreaterThanOrEqual(Math.min(MIN_BRANCHES, nextWidth))
        expect(forwardOut.length).toBeLessThanOrEqual(MAX_BRANCHES)
      }

      // достижимость от старта: у всех, кроме старта, есть родитель
      expect(incomingIds(map, map.startId)).toHaveLength(0)
      for (const n of map.nodes) {
        if (n.id === map.startId) continue
        expect(incomingIds(map, n.id).length).toBeGreaterThanOrEqual(1)
      }

      // граф содержит боковые тупиковые карманы станции и циклы
      const pockets = map.nodes.filter((n) => n.isSidePocket)
      expect(pockets.length).toBeGreaterThan(0)
      for (const p of pockets) {
        expect(
          p.isDuoBoss ||
            p.name.startsWith("ДУО-БОСС") ||
            SIDE_POCKET_NAMES.includes(p.name) ||
            CHALLENGE_NAMES.includes(p.name) ||
            SHOP_NAMES.includes(p.name) ||
            EVENT_NAMES.includes(p.name)
        ).toBe(true)
      }
      expect(hasCycles(map)).toBe(true)

      // все рёбра соединяют существующие узлы
      for (const e of map.edges) {
        const from = nodeById(map, e.from)
        const to = nodeById(map, e.to)
        expect(from).toBeDefined()
        expect(to).toBeDefined()
      }

      // от старта достижимы все узлы и финальный босс
      expect(reachableFrom(map, map.startId).size).toBe(map.nodes.length)
      expect(reachableFrom(map, map.startId).has(map.bossId)).toBe(true)
    }
  }, 20000)

  it("туман войны рассеивается радаром на 2 шага и позволяет свободный возврат назад", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const map = generateCampaignMap(seed)

      // из старта видны узлы 1-го и 2-го ярусов (радар радиуса 2)
      const first = visibleFrom(map, map.startId)
      const t1Nodes = map.nodes.filter((n) => n.tier === 1)
      const t2Nodes = map.nodes.filter((n) => n.tier === 2)
      for (const n of t1Nodes) expect(first).toContain(n.id)
      expect(first.some((id) => t2Nodes.some((n) => n.id === id))).toBe(true)

      // доступные для непосредственного перехода узлы (1 шаг)
      const navFirst = navigableFrom(map, map.startId)
      for (const id of navFirst) {
        expect(isAdjacent(map, map.startId, id)).toBe(true)
      }
      expect(isAdjacent(map, map.startId, map.startId)).toBe(false)

      // Симуляция перехода на узел 1-го яруса и свободного возврата назад:
      const t1Target = navFirst.find((id) => nodeById(map, id)?.tier === 1)!
      const visited = [map.startId, t1Target]

      // С узла t1Target игрок может свободно вернуться назад на startId
      const navT1 = navigableFrom(map, t1Target, visited)
      expect(navT1).toContain(map.startId)
      expect(isAdjacent(map, t1Target, map.startId, visited)).toBe(true)

      // Коридоры двусторонние: даже в непосещённый узел с входящим ребром можно перейти
      expect(isAdjacent(map, t1Target, map.startId, [t1Target])).toBe(true)

      // Несоединённый узел (например, на 2 яруса дальше) не является соседним
      const t3Node = map.nodes.find((n) => n.tier === 3)
      if (t3Node) {
        expect(isAdjacent(map, map.startId, t3Node.id, [map.startId])).toBe(false)
      }
    }
  })

  it("позволяет возвращаться с узла схождения в непосещённые узлы другого направления", () => {
    const customMap: CampaignMap = {
      seed: 1,
      tiers: 3,
      startId: 0,
      bossId: 3,
      nodes: [
        { id: 0, tier: 0, x: 0.1, y: 0.5, isBoss: false, isEvent: false, name: "СТАРТ" },
        { id: 1, tier: 1, x: 0.5, y: 0.3, isBoss: false, isEvent: false, name: "ВЕРХ" },
        { id: 2, tier: 1, x: 0.5, y: 0.7, isBoss: false, isEvent: false, name: "НИЗ" },
        { id: 3, tier: 2, x: 0.9, y: 0.5, isBoss: true, isEvent: false, name: "БОСС" },
      ],
      edges: [
        { from: 0, to: 1 },
        { from: 0, to: 2 },
        { from: 1, to: 3 },
        { from: 2, to: 3 },
      ],
    }

    // Игрок прошёл 0 -> 1 -> 3 (узел 2 не посещён, но соединён с 3 с другого направления)
    const visited = [0, 1, 3]
    const nav = navigableFrom(customMap, 3, visited)
    expect(nav).toContain(1)
    expect(nav).toContain(2)
    expect(isAdjacent(customMap, 3, 2, visited)).toBe(true)
    expect(isAdjacent(customMap, 3, 0, visited)).toBe(false)
  })

  it("разные сиды дают разные раскладки", () => {
    const signatures = new Set<string>()
    for (let seed = 1; seed <= 8; seed++) {
      const map = generateCampaignMap(seed)
      const edges = map.edges.map((e) => `${e.from}>${e.to}`).join("|")
      const positions = map.nodes
        .map((n) => `${n.id}:${n.x.toFixed(3)}:${n.y.toFixed(3)}`)
        .join("|")
      signatures.add(`${edges}__${positions}`)
    }
    expect(signatures.size).toBeGreaterThanOrEqual(7)
  })

  it("один и тот же сид воспроизводит карту бит-в-бит", () => {
    const a = generateCampaignMap(12345)
    const b = generateCampaignMap(12345)
    expect(b).toEqual(a)
  })

  it("узлы-события встречаются только в обычных боевых ярусах и без боссов", () => {
    let totalEvents = 0
    for (let seed = 1; seed <= 60; seed++) {
      const map = generateCampaignMap(seed)
      for (const n of map.nodes) {
        if (!n.isEvent) continue
        totalEvents++
        expect(n.isBoss).toBe(false)
        expect(n.tier).toBeGreaterThan(1)
        expect(n.tier).toBeLessThan(map.tiers - 1)
        expect(EVENT_NAMES).toContain(n.name)
      }
    }
    // за 60 карт события обязаны встретиться
    expect(totalEvents).toBeGreaterThan(0)
  })

  it("на первом боевом ярусе нет события, которое всегда переносит на старт", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const map = generateCampaignMap(seed)
      expect(map.nodes.filter((node) => node.tier === 1 && node.isEvent)).toHaveLength(0)
    }
  })

  it("дети держатся возле родителей: рёбра — короткие диагонали вверх/вниз", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const map = generateCampaignMap(seed)
      for (const e of map.edges) {
        const a = nodeById(map, e.from)!
        const b = nodeById(map, e.to)!
        // ребро не тянет через всю высоту карты — вертикальный разлёт ограничен
        expect(Math.abs(a.y - b.y), `сид ${seed}: ребро ${e.from}>${e.to}`).toBeLessThanOrEqual(0.5)
      }
    }
  })

  it("узлы-магазины встречаются начиная с 4-го яруса и никогда не являются боссами", () => {
    let totalShops = 0
    for (let seed = 1; seed <= 60; seed++) {
      const map = generateCampaignMap(seed)
      for (const n of map.nodes) {
        if (!n.isShop) continue
        totalShops++
        expect(n.isBoss).toBe(false)
        expect(n.isEvent).toBe(false)
        expect(n.tier).toBeGreaterThanOrEqual(4)
        expect(n.tier).toBeLessThan(map.tiers - 1)
        expect(["ТОРГОВЕЦ", "ЛАВКА ГЛУБИН", "ПОДВОДНЫЙ БАЗАР", "ТАЙНИК КОНТРАБАНДИСТА"]).toContain(
          n.name
        )
      }
    }
    expect(totalShops).toBeGreaterThan(0)
  })

  it("узлы-испытания встречаются в промежуточных ярусах", () => {
    let totalChallenges = 0
    for (let seed = 1; seed <= 60; seed++) {
      const map = generateCampaignMap(seed)
      for (const n of map.nodes) {
        if (!n.isChallenge) continue
        totalChallenges++
        expect(n.isBoss).toBe(false)
        expect(n.isEvent).toBe(false)
        expect(n.tier).toBeGreaterThanOrEqual(3)
        expect(n.tier).toBeLessThan(map.tiers - 1)
        expect([...CHALLENGE_NAMES, ...QUEST_NAMES]).toContain(n.name)
      }
    }
    expect(totalChallenges).toBeGreaterThan(0)
  })

  it("узлы боссов Актов имеют bossKind из соответствующих пулов и информативные имена", () => {
    const act1Bosses = new Set<string>()
    const act2Bosses = new Set<string>()
    const act3Bosses = new Set<string>()

    for (let seed = 1; seed <= 60; seed++) {
      const map = generateCampaignMap(seed)
      const bosses = map.nodes.filter((n) => n.isBoss)
      expect(bosses).toHaveLength(3)

      const [b1, b2, b3] = bosses
      // Пулы Актов I и II расширены альтернативными боссами (roadmap 1.2):
      // крио-дрон и электрическая минога выбираются по тому же сиду карты.
      expect(["king", "jellyfish", "cryo"]).toContain(b1.bossKind)
      expect(b1.name).toContain("БОСС: АКТ I")
      act1Bosses.add(b1.bossKind!)

      expect(["octopus", "crab", "lamprey"]).toContain(b2.bossKind)
      expect(b2.name).toContain("БОСС: АКТ II")
      act2Bosses.add(b2.bossKind!)

      expect(["kraken", "chrono"]).toContain(b3.bossKind)
      expect(b3.name).toContain("ФИНАЛЬНЫЙ БОСС")
      act3Bosses.add(b3.bossKind!)
    }

    expect(act1Bosses).toEqual(new Set(["king", "jellyfish", "cryo"]))
    expect(act2Bosses).toEqual(new Set(["octopus", "crab", "lamprey"]))
    expect(act3Bosses).toEqual(new Set(["kraken", "chrono"]))
  }, 15000)

  it("сюжетные терминалы станции «СФЕРА-1080» имеют валидные пороговые ярусы по каждому Акту", () => {
    // Для стандартной 30-ярусной кампании терминалы появляются перед боями ближе к концу актов:
    expect(getActTerminalTier(1, 30)).toBe(7) // Акт 1 (босс на ярусе 9)
    expect(getActTerminalTier(2, 30)).toBe(17) // Акт 2 (босс на ярусе 19)
    expect(getActTerminalTier(3, 30)).toBe(27) // Акт 3 (финальный босс на ярусе 29)

    // И для карт других размеров ярусы рассчитываются динамически:
    expect(getActTerminalTier(1, 15)).toBe(2)
    expect(getActTerminalTier(2, 15)).toBe(7)
    expect(getActTerminalTier(3, 15)).toBe(12)
  })

  it("T-080: генерирует малые узлы схронов, квестов и алтарей в боковых карманах станции", () => {
    let foundCache = false
    let foundQuest = false
    let foundAltar = false

    for (let seed = 1; seed <= 40; seed++) {
      const map = generateCampaignMap(seed)
      for (const n of map.nodes) {
        if (n.isCache) {
          foundCache = true
          expect(n.isSidePocket).toBe(true)
          expect(CACHE_NAMES).toContain(n.name)
          expect(n.challenge?.kind).toBe("blitz_cache")
          expect(n.challenge?.targetValue).toBe(30)
        }
        if (n.isQuest) {
          foundQuest = true
          expect(n.isSidePocket).toBe(true)
          expect(n.isChallenge).toBe(true)
          expect(n.challenge).toBeDefined()
          expect(n.tier).toBeGreaterThanOrEqual(3)
        }
        if (n.isAltar) {
          foundAltar = true
          expect(n.isSidePocket).toBe(true)
          expect(n.isEvent).toBe(true)
          expect(ALTAR_NAMES).toContain(n.name)
        }
      }
    }

    expect(foundCache).toBe(true)
    expect(foundQuest).toBe(true)
    expect(foundAltar).toBe(true)
  })
})
