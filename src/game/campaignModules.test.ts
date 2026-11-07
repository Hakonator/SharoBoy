import { describe, expect, it, vi } from "vitest"

import {
  CAMPAIGN_MODULE_DEFS,
  CAMPAIGN_MODULE_DEFS_MAP,
  getActiveModuleIds,
  getRandomUndiscoveredModule,
  awardCampaignModule,
} from "./campaignModules"
import { makeEnv } from "./campaignFlow.helpers"
import type { Game } from "./game"

describe("campaignModules (T-081)", () => {
  it("CAMPAIGN_MODULE_DEFS содержит 8 боевых модулей челнока", () => {
    expect(CAMPAIGN_MODULE_DEFS.length).toBe(8)
    const ids = CAMPAIGN_MODULE_DEFS.map((m) => m.id)
    expect(ids).toContain("laser")
    expect(ids).toContain("shield")
    expect(ids).toContain("magnet")
    expect(ids).toContain("spark")
    expect(ids).toContain("rockets")
    expect(ids).toContain("comboMaster")
    expect(ids).toContain("aimGuide")
    expect(ids).toContain("coinMagnet")
  })

  it("getActiveModuleIds возвращает только активные модули", () => {
    expect(getActiveModuleIds({})).toEqual([])
    expect(getActiveModuleIds({ laser: true, shield: false, rockets: true })).toEqual([
      "laser",
      "rockets",
    ])
  })

  it("getRandomUndiscoveredModule выбирает только несобранные модули", () => {
    const allExceptLaser = {
      shield: true,
      magnet: true,
      spark: true,
      rockets: true,
      comboMaster: true,
      aimGuide: true,
      coinMagnet: true,
    }
    const picked = getRandomUndiscoveredModule(allExceptLaser)
    expect(picked?.id).toBe("laser")

    const allOwned = { ...allExceptLaser, laser: true }
    expect(getRandomUndiscoveredModule(allOwned)).toBeNull()
  })

  it("awardCampaignModule выдаёт модуль, играет triumphant звук и ставит discoveredModuleModal", () => {
    const { game } = makeEnv()
    const g = game as unknown as Game
    vi.spyOn(g.sfx, "triumph")

    const awarded = awardCampaignModule(g, "rockets", "СХРОН")
    expect(awarded?.id).toBe("rockets")
    expect(g.campaignModules.rockets).toBe(true)
    expect(g.sfx.triumph).toHaveBeenCalledTimes(1)
    expect(g.discoveredModuleModal).toEqual({
      id: "rockets",
      name: CAMPAIGN_MODULE_DEFS_MAP.rockets.name,
      subtitle: CAMPAIGN_MODULE_DEFS_MAP.rockets.subtitle,
      desc: CAMPAIGN_MODULE_DEFS_MAP.rockets.desc,
      icon: "rocket",
      rarity: "epic",
      source: "СХРОН",
    })
    expect(g.fx.popups.length).toBe(1)
    expect(g.banner).toContain("МОДУЛЬ:")
    g.destroy()
  })

  it("awardCampaignModule при всех открытых модулях конвертирует награду в монеты и кристаллы", () => {
    const { game } = makeEnv()
    const g = game as unknown as Game
    vi.spyOn(g.sfx, "win")

    for (const def of CAMPAIGN_MODULE_DEFS) {
      g.campaignModules[def.id] = true
    }
    const initialCoins = g.coins
    const initialCrystals = g.crystals
    const awarded = awardCampaignModule(g)
    expect(awarded).toBeNull()
    expect(g.coins).toBe(initialCoins + 150)
    expect(g.crystals).toBe(initialCrystals + 50)
    expect(g.sfx.win).toHaveBeenCalledTimes(1)
    g.destroy()
  })
})
