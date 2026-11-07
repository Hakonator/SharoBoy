import { describe, expect, it } from "vitest"

import {
  applyEndlessMutation,
  ENDLESS_MUTATION_IDS,
  ENDLESS_MUTATIONS,
  getBiogelCatalystDropBonus,
  getBiogelMagnetRadius,
  getChronoDamperDamageMultiplier,
  getChronoDamperSpeedMultiplier,
  getEnergyBufferInterval,
  getKineticImpulseDamageBonus,
  isEndlessMutationId,
  renderStars,
  rollEndlessMutationOptions,
  stepEndlessEnergyBuffer,
} from "./endlessMutations"

describe("endlessMutations (T-076: Пул уровневых мутаций и Хроно-демпфер)", () => {
  describe("Каталог и идентификаторы", () => {
    it("содержит ровно 6 сбалансированных мутаций", () => {
      expect(ENDLESS_MUTATION_IDS).toHaveLength(6)
      for (const id of ENDLESS_MUTATION_IDS) {
        expect(isEndlessMutationId(id)).toBe(true)
        expect(ENDLESS_MUTATIONS[id].id).toBe(id)
        expect(ENDLESS_MUTATIONS[id].title).toBeTruthy()
        expect(ENDLESS_MUTATIONS[id].desc).toBeTruthy()
        expect(ENDLESS_MUTATIONS[id].icon).toBeTruthy()
        expect(ENDLESS_MUTATIONS[id].maxLevel).toBeGreaterThanOrEqual(3)
        expect(ENDLESS_MUTATIONS[id].maxLevel).toBeLessThanOrEqual(5)
      }
    })

    it("корректно валидирует неизвестные идентификаторы", () => {
      expect(isEndlessMutationId("non_existent")).toBe(false)
      expect(isEndlessMutationId("")).toBe(false)
    })
  })

  describe("Прогрессия характеристик", () => {
    it("Кинетический импульс: урон растет +1 -> +2 -> +3 -> +4 -> +6", () => {
      expect(getKineticImpulseDamageBonus(0)).toBe(0)
      expect(getKineticImpulseDamageBonus(1)).toBe(1)
      expect(getKineticImpulseDamageBonus(2)).toBe(2)
      expect(getKineticImpulseDamageBonus(3)).toBe(3)
      expect(getKineticImpulseDamageBonus(4)).toBe(4)
      expect(getKineticImpulseDamageBonus(5)).toBe(6)
    })

    it("Хроно-демпфер: замедляет скорость на -8% -> -15% -> -22% -> -30%", () => {
      expect(getChronoDamperSpeedMultiplier(0)).toBe(1.0)
      expect(getChronoDamperSpeedMultiplier(1)).toBeCloseTo(0.92)
      expect(getChronoDamperSpeedMultiplier(2)).toBeCloseTo(0.85)
      expect(getChronoDamperSpeedMultiplier(3)).toBeCloseTo(0.78)
      expect(getChronoDamperSpeedMultiplier(4)).toBeCloseTo(0.7)
    })

    it("Хроно-демпфер: компенсирует замедление бонусом урона +25% -> +50% -> +75% -> +100%", () => {
      expect(getChronoDamperDamageMultiplier(0)).toBe(1.0)
      expect(getChronoDamperDamageMultiplier(1)).toBe(1.25)
      expect(getChronoDamperDamageMultiplier(2)).toBe(1.5)
      expect(getChronoDamperDamageMultiplier(3)).toBe(1.75)
      expect(getChronoDamperDamageMultiplier(4)).toBe(2.0)
    })

    it("Катализатор биогеля: увеличивает шанс дропа монеток до +75%", () => {
      expect(getBiogelCatalystDropBonus(0)).toBe(0)
      expect(getBiogelCatalystDropBonus(1)).toBe(0.15)
      expect(getBiogelCatalystDropBonus(3)).toBe(0.45)
      expect(getBiogelCatalystDropBonus(5)).toBe(0.75)
    })

    it("Магнит биогеля: расширяет радиус притяжения от 80 до 550 px", () => {
      expect(getBiogelMagnetRadius(0)).toBe(0)
      expect(getBiogelMagnetRadius(1)).toBe(80)
      expect(getBiogelMagnetRadius(3)).toBe(260)
      expect(getBiogelMagnetRadius(5)).toBe(550)
    })

    it("Энергетический буфер: ускоряет регенерацию щита от 30 до 15 с", () => {
      expect(getEnergyBufferInterval(0)).toBe(0)
      expect(getEnergyBufferInterval(1)).toBe(30)
      expect(getEnergyBufferInterval(2)).toBe(22)
      expect(getEnergyBufferInterval(3)).toBe(15)
    })
  })

  describe("renderStars", () => {
    it("генерирует правильное количество заполненных и пустых звёзд", () => {
      expect(renderStars(0, 5)).toBe("☆☆☆☆☆")
      expect(renderStars(1, 5)).toBe("★☆☆☆☆")
      expect(renderStars(3, 5)).toBe("★★★☆☆")
      expect(renderStars(5, 5)).toBe("★★★★★")
      expect(renderStars(2, 3)).toBe("★★☆")
      expect(renderStars(3, 3)).toBe("★★★")
    })
  })

  describe("rollEndlessMutationOptions", () => {
    it("возвращает до 3 уникальных вариантов выбора с дельтами и звёздами", () => {
      const options = rollEndlessMutationOptions(12345, 1, {})
      expect(options).toHaveLength(3)
      const ids = new Set(options.map((o) => o.id))
      expect(ids.size).toBe(3)

      for (const opt of options) {
        expect(opt.currentLevel).toBe(0)
        expect(opt.nextLevel).toBe(1)
        expect(opt.stars).toBe(renderStars(0, opt.maxLevel))
        expect(opt.deltaDesc).toBeTruthy()
      }
    })

    it("детерминирован для одного и того же сида и уровня", () => {
      const a = rollEndlessMutationOptions(42, 5, { kinetic_impulse: 1 })
      const b = rollEndlessMutationOptions(42, 5, { kinetic_impulse: 1 })
      expect(a).toEqual(b)
    })

    it("исключает мутации, достигшие максимального уровня (DoD 3)", () => {
      const maxedUpgrades: Record<string, number> = {
        kinetic_impulse: 5,
        chrono_damper: 4,
        biogel_catalyst: 5,
        biogel_magnet: 5,
      }
      // Остались только multiball_core (max 3) и energy_buffer (max 3)
      const options = rollEndlessMutationOptions(999, 10, maxedUpgrades)
      expect(options).toHaveLength(2)
      const ids = options.map((o) => o.id)
      expect(ids).toContain("multiball_core")
      expect(ids).toContain("energy_buffer")
      expect(ids).not.toContain("kinetic_impulse")
      expect(ids).not.toContain("chrono_damper")
    })

    it("возвращает пустой массив, когда все 6 мутаций прокачаны до предела", () => {
      const allMaxed: Record<string, number> = {
        kinetic_impulse: 5,
        chrono_damper: 4,
        biogel_catalyst: 5,
        biogel_magnet: 5,
        multiball_core: 3,
        energy_buffer: 3,
      }
      expect(rollEndlessMutationOptions(100, 20, allMaxed)).toEqual([])
    })
  })

  describe("applyEndlessMutation", () => {
    it("наращивает уровень мутации до максимума и не превышает его", () => {
      const game = {
        endlessUpgrades: {} as Record<string, number>,
        shield: 0,
        balls: [
          {
            x: 100,
            y: 100,
            vx: 0,
            vy: 100,
            r: 9,
            speed: 400,
            stuck: false,
            stuckOffset: 0,
            trail: [],
            squash: 0,
            sinceHit: 0,
          },
        ],
      }

      const lvl1 = applyEndlessMutation(game, "kinetic_impulse")
      expect(lvl1).toBe(1)
      expect(game.endlessUpgrades["kinetic_impulse"]).toBe(1)

      for (let i = 2; i <= 5; i++) {
        expect(applyEndlessMutation(game, "kinetic_impulse")).toBe(i)
      }
      // Повторный выбор на 5 ур. не превышает maxLevel
      expect(applyEndlessMutation(game, "kinetic_impulse")).toBe(5)
      expect(game.endlessUpgrades["kinetic_impulse"]).toBe(5)
    })

    it("при выборе энергетического буфера дает +1 щит и запускает таймер", () => {
      const game = {
        endlessUpgrades: {} as Record<string, number>,
        shield: 1,
        balls: [
          {
            x: 100,
            y: 100,
            vx: 0,
            vy: 100,
            r: 9,
            speed: 400,
            stuck: false,
            stuckOffset: 0,
            trail: [],
            squash: 0,
            sinceHit: 0,
          },
        ],
        endlessShieldTimer: 0,
      }

      applyEndlessMutation(game, "energy_buffer")
      expect(game.shield).toBe(2)
      expect(game.endlessShieldTimer).toBe(30)
    })

    it("при выборе мульти-ядра немедленно добавляет дополнительный шар на поле", () => {
      const game = {
        endlessUpgrades: {} as Record<string, number>,
        shield: 0,
        balls: [
          {
            x: 200,
            y: 300,
            vx: 50,
            vy: -300,
            r: 9,
            speed: 400,
            stuck: false,
            stuckOffset: 0,
            trail: [],
            squash: 0,
            sinceHit: 0,
          },
        ],
      }

      applyEndlessMutation(game, "multiball_core")
      expect(game.balls).toHaveLength(2)
      expect(game.balls[1].x).toBe(200)
      expect(game.balls[1].y).toBe(300)
    })
  })

  describe("stepEndlessEnergyBuffer", () => {
    it("пассивно восстанавливает щит по истечении таймера", () => {
      const game = {
        mode: "endless",
        shield: 1,
        endlessUpgrades: { energy_buffer: 1 },
        endlessShieldTimer: 0.1,
      }

      // Шаг 0.2 с — таймер обнуляется
      stepEndlessEnergyBuffer(game, 0.2)
      expect(game.shield).toBe(2)
      expect(game.endlessShieldTimer).toBe(30)
    })

    it("не регенерирует щит сверх максимума 5", () => {
      const game = {
        mode: "endless",
        shield: 5,
        endlessUpgrades: { energy_buffer: 3 },
        endlessShieldTimer: 0.1,
      }

      stepEndlessEnergyBuffer(game, 0.2)
      expect(game.shield).toBe(5)
      expect(game.endlessShieldTimer).toBe(15)
    })
  })
})
