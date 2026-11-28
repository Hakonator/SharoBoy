import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { makeEnv } from "./campaignFlow.helpers"
import { nodeById, type CampaignMap, type CampaignNode } from "./campaignMap"
import { CAMPAIGN_SAVE_LS_KEY, clearCampaignSave, loadCampaignSave } from "./game/campaignSave"
import { launch, loseLife } from "./game/runFlow"
import type { Game } from "./game"

function makeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
    removeItem: (k: string) => {
      map.delete(k)
    },
    clear: () => {
      map.clear()
    },
  }
}

describe("сохранение и восстановление кампании", () => {
  let storage: ReturnType<typeof makeStorage>

  beforeEach(() => {
    storage = makeStorage()
    vi.stubGlobal("localStorage", storage)
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("toMenu сохраняет кампанию без конверсии кристаллов в монеты и восстанавливает её при повторном входе", () => {
    const env1 = makeEnv()
    const g1 = env1.game
    g1.startGame(["dense_armor"])
    env1.step(2)

    const map = g1.campaign as CampaignMap
    const nextNodeId = map.edges.find((e) => e.from === map.startId)!.to
    const shopNode: CampaignNode = {
      id: 901,
      tier: 1,
      x: 0.2,
      y: 0.5,
      isBoss: false,
      isEvent: false,
      isShop: true,
      name: "ЛАВКА СОХРАНЕНИЯ",
    }
    map.nodes.push(shopNode)
    map.edges.push({ from: map.startId, to: 901 })
    g1.campaignVisible.push(901)

    g1.enterMapNode(901)
    g1.addCrystals(35)
    g1.campaignRelics.relicShield = true
    g1.campaignModules.laser = true
    g1.score = 1234
    const expectedCrystals = g1.crystals

    const coinsBeforeMenu = g1.coins
    g1.toMenu()

    expect(g1.phase).toBe("menu")
    expect(g1.campaign).toBeNull()
    expect(g1.coins).toBe(coinsBeforeMenu)
    expect(g1.top.length).toBe(0)
    expect(loadCampaignSave()).not.toBeNull()

    // Имитация перезагрузки игры / обновления версии (новый экземпляр Game с тем же localStorage)
    g1.destroy()
    const hudSnapshots: { savedCampaign?: unknown }[] = []
    const env2 = makeEnv()
    const g2 = env2.game
    ;(g2 as unknown as { onHud: (h: { savedCampaign?: unknown }) => void }).onHud = (h) => {
      hudSnapshots.push(h)
    }
    g2.attach()

    const lastHud = hudSnapshots[hudSnapshots.length - 1]
    expect(lastHud?.savedCampaign).toMatchObject({
      nodeName: "ЛАВКА СОХРАНЕНИЯ",
      tier: 1,
      lives: 3,
      score: 1234,
      crystals: expectedCrystals,
    })

    const restored = g2.resumeCampaign()
    expect(restored).toBe(true)
    expect(g2.phase).toBe("map")
    expect(g2.campaign?.seed).toBe(map.seed)
    expect(g2.campaignPlayerId).toBe(901)
    expect(g2.campaignVisited).toContain(901)
    expect(g2.campaignShop?.nodeId).toBe(901)
    expect(g2.campaignRelics.relicShield).toBe(true)
    expect(g2.campaignModules.laser).toBe(true)
    expect(g2.campaignModifiers).toEqual(["dense_armor"])
    expect(g2.crystals).toBe(expectedCrystals)
    expect(g2.score).toBe(1234)
    expect(nodeById(g2.campaign!, nextNodeId)).toBeTruthy()
    g2.destroy()
  })

  it("восстанавливает бой в режиме паузы при выходе или перезагрузке посреди сражения с шаром в полёте", () => {
    const env1 = makeEnv()
    const g1 = env1.game
    g1.startGame()
    env1.step(2)

    const map = g1.campaign!
    const combatId = map.edges
      .map((e) => e.to)
      .find((id) => {
        const n = nodeById(map, id)
        return n && !n.isEvent && !n.isShop
      })!

    g1.enterMapNode(combatId)
    env1.step(2)
    expect(g1.phase).toBe("playing")

    // Запускаем шар и имитируем прогресс в бою
    launch(g1)
    g1.transition = 0
    g1.bannerTimer = 0
    g1.countdown = 0
    env1.step(5)
    expect(g1.balls.some((b) => !b.stuck)).toBe(true)

    const initialBlocks = g1.blocks.length
    if (g1.blocks.length > 1) {
      g1.blocks[0]!.dead = true
      g1.blocks.splice(0, 1)
    }
    const savedBlocksCount = g1.blocks.length
    expect(savedBlocksCount).toBe(initialBlocks - 1)

    g1.wideUntil = g1.time + 12
    g1.score = 777
    g1.toMenu()
    g1.destroy()

    // Новый экземпляр Game (перезагрузка)
    const env2 = makeEnv()
    const g2 = env2.game
    expect(g2.resumeCampaign()).toBe(true)
    // Поскольку шар летел, игра открывается на паузе, чтобы не потерять мяч сразу
    expect(g2.phase).toBe("paused")
    expect(g2.blocks.length).toBe(savedBlocksCount)
    expect(g2.score).toBe(777)
    expect(g2.wideUntil).toBeGreaterThan(g2.time)
    expect(g2.balls.some((b) => !b.stuck)).toBe(true)
    g2.destroy()
  })

  it("восстанавливает экран промежуточных итогов сектора и корректно переводит обратно на карту", () => {
    const env1 = makeEnv()
    const g1 = env1.game
    g1.startGame()
    env1.step(2)

    const map = g1.campaign!
    const combatId = map.edges
      .map((e) => e.to)
      .find((id) => {
        const n = nodeById(map, id)
        return n && !n.isEvent && !n.isShop
      })!

    g1.enterMapNode(combatId)
    env1.step(2)
    g1.blocks.length = 0
    g1.bossSys.clear()
    g1.transition = 0
    g1.bannerTimer = 0
    g1.countdown = 0
    g1.minibosses.length = 0
    g1.powers.length = 0
    env1.step(3)

    expect(g1.intermediateScore).not.toBeNull()
    g1.destroy()

    const env2 = makeEnv()
    const g2 = env2.game
    expect(g2.resumeCampaign()).toBe(true)
    expect(g2.intermediateScore).not.toBeNull()
    g2.continueFromIntermediateScore()
    expect(g2.intermediateScore).toBeNull()
    expect(g2.phase).toBe("map")
    g2.destroy()
  })

  it("сохраняет кампанию по событию beforeunload перед обновлением страницы", () => {
    const listeners = new Map<string, (() => void)[]>()
    const env1 = makeEnv()
    const origAdd = window.addEventListener
    window.addEventListener = ((type: string, cb: () => void) => {
      const list = listeners.get(type) ?? []
      list.push(cb)
      listeners.set(type, list)
      origAdd.call(window, type, cb)
    }) as typeof window.addEventListener

    const g1 = env1.game
    // Переподключаем attach с записью слушателей
    g1.attach()
    g1.startGame()
    env1.step(2)
    g1.score = 4242

    // Имитация выгрузки страницы при обновлении версии
    for (const cb of listeners.get("beforeunload") ?? []) cb()
    g1.destroy()

    const env2 = makeEnv()
    const g2 = env2.game
    expect(g2.resumeCampaign()).toBe(true)
    expect(g2.score).toBe(4242)
    g2.destroy()
  })

  it("очищает сохранённую кампанию при поражении, победе, сбросе аккаунта и старте новой кампании", () => {
    const env = makeEnv()
    const g = env.game

    // 1. Поражение очищает сохранение
    g.startGame()
    env.step(2)
    const map = g.campaign!
    const combatId = map.edges
      .map((e) => e.to)
      .find((id) => {
        const n = nodeById(map, id)
        return n && !n.isEvent && !n.isShop
      })!
    g.enterMapNode(combatId)
    env.step(2)
    g.lives = 1
    loseLife(g as unknown as Game)
    expect(g.phase).toBe("over")
    expect(loadCampaignSave()).toBeNull()

    // 2. Победа над финальным боссом очищает сохранение
    g.startGame()
    env.step(2)
    const map2 = g.campaign!
    g.campaignPlayerId = map2.bossId
    g.onBossNode = true
    g.blocks.length = 0
    g.bossSys.clear()
    g.transition = 0
    g.bannerTimer = 0
    g.countdown = 0
    g.phase = "playing"
    env.step(3)
    expect(g.phase).toBe("won")
    expect(loadCampaignSave()).toBeNull()

    // 3. Сброс аккаунта очищает сохранение
    g.startGame()
    env.step(2)
    expect(loadCampaignSave()).not.toBeNull()
    g.resetAccountData()
    expect(loadCampaignSave()).toBeNull()

    // 4. Повреждённое или устаревшее сохранение игнорируется без ошибок
    storage.setItem(CAMPAIGN_SAVE_LS_KEY, JSON.stringify({ version: 999, bad: true }))
    expect(loadCampaignSave()).toBeNull()
    expect(g.resumeCampaign()).toBe(false)

    clearCampaignSave()
    g.destroy()
  })
})
