import { describe, expect, it, vi } from "vitest"

import type { Game } from "./game"
import { makeEnv } from "./campaignFlow.helpers"
import {
  computeEndlessThreatTime,
  ENDLESS_MILESTONES,
  formatSurvivalTime,
  getEndlessBaseSpeed,
  getEndlessBlockTierSpec,
  stepEndlessMilestones,
  triggerEndlessMilestone,
} from "./endlessEscalation"

function makeStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  }
}

function makeMockGame(): Game {
  vi.stubGlobal("localStorage", makeStorage())
  const { g } = makeEnv()
  const game = g as unknown as Game
  game.startEndless()
  return game
}

describe("endlessEscalation", () => {
  describe("ENDLESS_MILESTONES", () => {
    it("содержит 5 ключевых рубежей с возрастающим временем угрозы", () => {
      expect(ENDLESS_MILESTONES).toHaveLength(5)
      expect(ENDLESS_MILESTONES.map((m) => m.id)).toEqual([
        "gravitational_tide",
        "elite_incursion",
        "arena_titan",
        "meteor_storm",
        "void_singularity",
      ])
      for (let i = 1; i < ENDLESS_MILESTONES.length; i++) {
        expect(ENDLESS_MILESTONES[i].threatTime).toBeGreaterThan(
          ENDLESS_MILESTONES[i - 1].threatTime
        )
      }
    })
  })

  describe("formatSurvivalTime", () => {
    it("форматирует секунды в MM:SS", () => {
      expect(formatSurvivalTime(0)).toBe("0:00")
      expect(formatSurvivalTime(9)).toBe("0:09")
      expect(formatSurvivalTime(59)).toBe("0:59")
      expect(formatSurvivalTime(60)).toBe("1:00")
      expect(formatSurvivalTime(270)).toBe("4:30")
      expect(formatSurvivalTime(600)).toBe("10:00")
      expect(formatSurvivalTime(900)).toBe("15:00")
      expect(formatSurvivalTime(1320)).toBe("22:00")
      expect(formatSurvivalTime(1800)).toBe("30:00")
      expect(formatSurvivalTime(3665)).toBe("61:05")
    })

    it("корректно обрабатывает отрицательные значения", () => {
      expect(formatSurvivalTime(-10)).toBe("0:00")
    })
  })

  describe("computeEndlessThreatTime", () => {
    it("возвращает 0 при нулевом времени", () => {
      expect(computeEndlessThreatTime({ timeInEndless: 0, blocksDestroyed: 0, level: 1 })).toBe(0)
    })

    it("при нормативном темпе зачистки и 1 уровне threatTime равен обычному времени", () => {
      // 120 сек * 0.25 = 30 блоков
      const threat = computeEndlessThreatTime({
        timeInEndless: 120,
        blocksDestroyed: 30,
        level: 1,
      })
      expect(threat).toBeCloseTo(120, 1)
    })

    it("начисляет бонус темпа за разрушенные блоки свыше норматива (до +25%)", () => {
      const threatNormal = computeEndlessThreatTime({
        timeInEndless: 200,
        blocksDestroyed: 50,
        level: 1,
      })
      const threatAggressive = computeEndlessThreatTime({
        timeInEndless: 200,
        blocksDestroyed: 400,
        level: 1,
      })

      expect(threatAggressive).toBeGreaterThan(threatNormal)
      // Бонус за уничтожение не превышает 25% при уровне 1
      expect(threatAggressive).toBeLessThanOrEqual(200 * 1.25)
    })

    it("начисляет бонус за уровень прокачки игрока", () => {
      const threatLvl1 = computeEndlessThreatTime({
        timeInEndless: 300,
        blocksDestroyed: 75,
        level: 1,
      })
      const threatLvl10 = computeEndlessThreatTime({
        timeInEndless: 300,
        blocksDestroyed: 75,
        level: 10,
      })

      expect(threatLvl10).toBeGreaterThan(threatLvl1)
    })

    it("суммарный бонус темпа строго ограничен потолком +50%", () => {
      const threatMax = computeEndlessThreatTime({
        timeInEndless: 600,
        blocksDestroyed: 9999,
        level: 99,
      })
      expect(threatMax).toBe(600 * 1.5) // ровно +50%
    })
  })

  describe("getEndlessBlockTierSpec", () => {
    it("Tier 0 (0:00 - 4:30, threat < 270): базовые блоки 1-2 HP без спецсвойств", () => {
      const spec = getEndlessBlockTierSpec(150)
      expect(spec.tier).toBe(0)
      expect(spec.hpMin).toBe(1)
      expect(spec.hpMax).toBe(2)
      expect(spec.armorChance).toBe(0)
      expect(spec.brittleChance).toBe(0)
      expect(spec.phaseChance).toBe(0)
      expect(spec.magnetChance).toBe(0)
      expect(spec.gravityWellChance).toBe(0)
    })

    it("Tier 1 (4:30 - 9:00, threat 270..539): блоки 2-3 HP с броней 1", () => {
      const spec = getEndlessBlockTierSpec(300)
      expect(spec.tier).toBe(1)
      expect(spec.hpMin).toBe(2)
      expect(spec.hpMax).toBe(3)
      expect(spec.armorChance).toBe(0.35)
      expect(spec.armorValue).toBe(1)
    })

    it("Tier 2 (9:00 - 15:00, threat 540..899): цепные и фазовые блоки 2-4 HP", () => {
      const spec = getEndlessBlockTierSpec(700)
      expect(spec.tier).toBe(2)
      expect(spec.hpMin).toBe(2)
      expect(spec.hpMax).toBe(4)
      expect(spec.brittleChance).toBe(0.25)
      expect(spec.phaseChance).toBe(0.25)
    })

    it("Tier 3 (15:00 - 22:00, threat 900..1319): магнитные блоки и тяжелая броня II (3-5 HP)", () => {
      const spec = getEndlessBlockTierSpec(1000)
      expect(spec.tier).toBe(3)
      expect(spec.hpMin).toBe(3)
      expect(spec.hpMax).toBe(5)
      expect(spec.armorValue).toBe(2)
      expect(spec.magnetChance).toBe(0.25)
    })

    it("Tier 4 (22:00+, threat >= 1320): хаос-блоки 4-8 HP с гравитационными воронками", () => {
      const spec = getEndlessBlockTierSpec(1500)
      expect(spec.tier).toBe(4)
      expect(spec.hpMin).toBe(4)
      expect(spec.hpMax).toBe(8)
      expect(spec.gravityWellChance).toBe(0.1)
      expect(spec.chaosChance).toBe(0.3)
    })
  })

  describe("getEndlessBaseSpeed", () => {
    it("масштабирует скорость от 400 до 650 px/s", () => {
      expect(getEndlessBaseSpeed(0)).toBe(400)
      expect(getEndlessBaseSpeed(900)).toBe(525)
      expect(getEndlessBaseSpeed(1800)).toBe(650)
      expect(getEndlessBaseSpeed(2500)).toBe(650) // ограничен потолком
    })
  })

  describe("triggerEndlessMilestone", () => {
    it("срабатывание 4:30 «gravitational_tide» выставляет баннер и звуковой эффект", () => {
      const g = makeMockGame()
      const warpSpy = vi.spyOn(g.sfx, "warp")
      const res = triggerEndlessMilestone(g, "gravitational_tide")
      expect(res).toBe(true)
      expect(g.banner).toContain("ГРАВИТАЦИОННЫЙ ПРИЛИВ")
      expect(warpSpy).toHaveBeenCalled()
      expect(g.fx.rings.length).toBeGreaterThan(0)
      expect(g.endlessMilestonesTriggered?.gravitational_tide).toBe(true)

      // Повторный вызов возвращает false
      expect(triggerEndlessMilestone(g, "gravitational_tide")).toBe(false)
    })

    it("срабатывание 10:00 «elite_incursion» спавнит двух существ", () => {
      const g = makeMockGame()
      const bossPhaseSpy = vi.spyOn(g.sfx, "bossPhase")
      const res = triggerEndlessMilestone(g, "elite_incursion")
      expect(res).toBe(true)
      expect(g.banner).toContain("НАЛЁТ ЭЛИТНОЙ СТАИ")
      expect(bossPhaseSpy).toHaveBeenCalledWith("jellyfish")
      expect(g.minibosses.length).toBe(2)
      expect(g.minibosses.map((m) => m.kind)).toContain("jelly")
      expect(g.minibosses.map((m) => m.kind)).toContain("slippery_eel")
    })

    it("срабатывание 15:00 «arena_titan» спавнит босса Арены", () => {
      const g = makeMockGame()
      const bossPhaseSpy = vi.spyOn(g.sfx, "bossPhase")
      const spawnSpy = vi.spyOn(g.bossSys, "spawn")
      const res = triggerEndlessMilestone(g, "arena_titan")
      expect(res).toBe(true)
      expect(g.banner).toContain("ТИТАН СИНГУЛЯРНОСТИ")
      expect(bossPhaseSpy).toHaveBeenCalledWith("chrono")
      expect(spawnSpy).toHaveBeenCalled()
      expect(g.bossSys.boss).not.toBeNull()
      expect(g.blocks.length).toBeGreaterThan(0)
    })

    it("срабатывание 22:00 «meteor_storm» запускает таймер метеоритного шквала", () => {
      const g = makeMockGame()
      const explosionSpy = vi.spyOn(g.sfx, "explosion")
      const res = triggerEndlessMilestone(g, "meteor_storm")
      expect(res).toBe(true)
      expect(g.banner).toContain("МЕТЕОРИТНЫЙ ШКВАЛ")
      expect(explosionSpy).toHaveBeenCalled()
      expect(g.endlessMeteorTimer).toBe(30)
    })

    it("срабатывание 30:00 «void_singularity» спавнит центральную сингулярность", () => {
      const g = makeMockGame()
      const laserSpy = vi.spyOn(g.sfx, "laser")
      const res = triggerEndlessMilestone(g, "void_singularity")
      expect(res).toBe(true)
      expect(g.banner).toContain("ЯДРО СИНГУЛЯРНОСТИ")
      expect(laserSpy).toHaveBeenCalled()
      const singularity = g.blocks.find((b) => b.sp?.gravityWell)
      expect(singularity).toBeDefined()
      expect(singularity?.sp?.gravityWell?.force).toBe(3500)
    })
  })

  describe("stepEndlessMilestones", () => {
    it("не производит действий, если режим не endless", () => {
      const g = makeMockGame()
      g.mode = "campaign"
      stepEndlessMilestones(g, 1)
      expect(g.endlessSurvivalSeconds).toBe(0)
    })

    it("автоматически активирует рубеж 4:30 при достижении threatTime >= 270", () => {
      const g = makeMockGame()
      g.time = 280
      g.endlessStartTime = 0
      stepEndlessMilestones(g, 0.016)

      expect(g.endlessMilestonesTriggered?.gravitational_tide).toBe(true)
      expect(g.banner).toContain("ГРАВИТАЦИОННЫЙ ПРИЛИВ")
      expect(g.waveSpec?.speed).toBeGreaterThanOrEqual(430)
    })

    it("спавнит падающие метеориты во время метеоритного шквала", () => {
      const g = makeMockGame()
      g.endlessMeteorTimer = 10
      g.endlessMeteorSpawnCooldown = 0.01

      stepEndlessMilestones(g, 0.02)

      const meteor = g.blocks.find((b) => b.isMeteor)
      expect(meteor).toBeDefined()
      expect(meteor?.bomb).toBe(true)
      expect(meteor?.hitsPaddle).toBe(true)
      expect(meteor?.bombVy).toBeGreaterThan(0)
    })
  })

  describe("Лидерборд и сохранение времени выживания (T-078)", () => {
    it("saveTop сохраняет timeSeconds в topEndless", async () => {
      const { saveTop } = await import("./game/hudSync")
      const { loadScoreEntries } = await import("./game/lifecycle")

      const g = makeMockGame()
      g.score = 12500
      g.nick = "TestSurv"
      g.time = 540
      g.endlessStartTime = 60 // 540 - 60 = 480 секунд (8:00)
      saveTop(g)

      expect(g.topEndless.length).toBeGreaterThan(0)
      const topRecord = g.topEndless[0]
      expect(topRecord.score).toBe(12500)
      expect(topRecord.nick).toBe("TestSurv")
      expect(topRecord.timeSeconds).toBe(480)

      const loaded = loadScoreEntries(g, "sharoboy-top-endless")
      expect(loaded.length).toBeGreaterThan(0)
      expect(loaded[0].timeSeconds).toBe(480)
    })
  })
})
