import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  SHUTTLE_CLASSES,
  SHUTTLE_CLASSES_MAP,
  loadUnlockedClasses,
  loadSelectedClass,
  unlockShuttleClass,
  selectShuttleClass,
} from "./campaignClasses"
import { STATION_BLUEPRINTS, unlockBlueprint, hasBlueprint } from "./campaignBlueprints"
import { initCampaignShuttle, startCampaignMap } from "./game/campaignFlow"
import { makeEnv } from "./campaignFlow.helpers"
import type { Game } from "./game"

describe("campaignClasses & campaignBlueprints (T-081)", () => {
  beforeEach(() => {
    const store: Record<string, string> = {}
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = String(v)
      },
      removeItem: (k: string) => {
        delete store[k]
      },
      clear: () => {
        for (const k of Object.keys(store)) delete store[k]
      },
    })
  })

  describe("Классы челноков", () => {
    it("SHUTTLE_CLASSES содержит 3 класса: Scout, Engineer, Assault", () => {
      expect(SHUTTLE_CLASSES.length).toBe(3)
      const ids = SHUTTLE_CLASSES.map((c) => c.id)
      expect(ids).toEqual(["scout", "engineer", "assault"])
      expect(SHUTTLE_CLASSES_MAP.scout.unlockCost).toBe(0)
      expect(SHUTTLE_CLASSES_MAP.engineer.unlockCost).toBe(50)
      expect(SHUTTLE_CLASSES_MAP.assault.unlockCost).toBe(100)
    })

    it("loadUnlockedClasses по умолчанию возвращает ['scout']", () => {
      expect(loadUnlockedClasses()).toEqual(["scout"])
    })

    it("unlockShuttleClass проверяет баланс мета-кристаллов, списывает и открывает класс", () => {
      const { game } = makeEnv()
      const g = game as unknown as Game
      g.metaCrystals = 60
      vi.spyOn(g.sfx, "achievement")

      expect(unlockShuttleClass(g, "engineer")).toBe(true)
      expect(g.metaCrystals).toBe(10)
      expect(g.unlockedClasses).toContain("engineer")
      expect(g.sfx.achievement).toHaveBeenCalledTimes(1)

      // Недостаточно кристаллов для assault
      expect(unlockShuttleClass(g, "assault")).toBe(false)
      expect(g.metaCrystals).toBe(10)
      expect(g.unlockedClasses).not.toContain("assault")
      g.destroy()
    })

    it("selectShuttleClass устанавливает активный класс только если он открыт", () => {
      const { game } = makeEnv()
      const g = game as unknown as Game
      g.unlockedClasses = ["scout", "engineer"]

      expect(selectShuttleClass(g, "engineer")).toBe(true)
      expect(g.selectedClass).toBe("engineer")
      expect(loadSelectedClass()).toBe("engineer")

      expect(selectShuttleClass(g, "assault")).toBe(false)
      expect(g.selectedClass).toBe("engineer")
      g.destroy()
    })
  })

  describe("Чертежи станции", () => {
    it("STATION_BLUEPRINTS содержит 3 чертежа: Vault, Teleport, Altar", () => {
      expect(STATION_BLUEPRINTS.length).toBe(3)
      const ids = STATION_BLUEPRINTS.map((b) => b.id)
      expect(ids).toEqual(["blueprint_vault", "blueprint_teleport", "blueprint_altar"])
    })

    it("unlockBlueprint проверяет баланс мета-кристаллов и разблокирует чертеж", () => {
      const { game } = makeEnv()
      const g = game as unknown as Game
      g.metaCrystals = 150

      expect(unlockBlueprint(g, "blueprint_vault")).toBe(true)
      expect(g.metaCrystals).toBe(90)
      expect(hasBlueprint(g, "blueprint_vault")).toBe(true)
      expect(hasBlueprint(g, "blueprint_teleport")).toBe(false)
      g.destroy()
    })
  })

  describe("Инициализация экспедиции челнока", () => {
    it("initCampaignShuttle настраивает характеристики челнока «Искатель»", () => {
      const { game } = makeEnv()
      const g = game as unknown as Game
      g.selectedClass = "scout"
      initCampaignShuttle(g)
      expect(g.lives).toBe(3)
      expect(g.shield).toBe(0)
      expect(g.laserArmed).toBe(false)
      expect(g.campaignModules.aimGuide).toBe(true)
      expect(g.paddleWidthMult).toBe(1.0)
      g.destroy()
    })

    it("initCampaignShuttle настраивает характеристики челнока «Бастион»", () => {
      const { game } = makeEnv()
      const g = game as unknown as Game
      g.selectedClass = "engineer"
      initCampaignShuttle(g)
      expect(g.lives).toBe(4)
      expect(g.shield).toBe(1)
      expect(g.laserArmed).toBe(false)
      expect(g.campaignModules.shield).toBe(true)
      expect(g.paddleWidthMult).toBe(1.15)
      g.destroy()
    })

    it("initCampaignShuttle настраивает характеристики челнока «Корсар»", () => {
      const { game } = makeEnv()
      const g = game as unknown as Game
      g.selectedClass = "assault"
      initCampaignShuttle(g)
      expect(g.lives).toBe(3)
      expect(g.shield).toBe(0)
      expect(g.laserArmed).toBe(true)
      expect(g.campaignModules.laser).toBe(true)
      expect(g.paddleWidthMult).toBe(0.95)
      g.destroy()
    })

    it("startCampaignMap стартует с базовой платформой выбранного челнока без старых глобальных улучшений (DoD 1)", () => {
      const { game } = makeEnv()
      const g = game as unknown as Game
      g.selectedClass = "scout"
      g.upgrades = { laser: 1, shieldStart: 1, magnet: 2 }

      startCampaignMap(g)
      // В кампании старые глобальные улучшения laser и shieldStart не дают автостарт
      expect(g.shield).toBe(0) // У скаута 0 щитов на старте
      expect(g.laserArmed).toBe(false) // У скаута нет лазера на старте
      expect(g.campaignModules.aimGuide).toBe(true) // Только модуль скаута
      expect(g.campaignModules.laser).toBeUndefined()
      g.destroy()
    })
  })
})
