import { describe, expect, it } from "vitest"

import {
  applyEndlessEvolution,
  applyEndlessMutation,
  ENDLESS_EVOLUTION_IDS,
  ENDLESS_EVOLUTIONS,
  ENDLESS_MUTATION_IDS,
  ENDLESS_MUTATIONS,
  fireGoldenVortexBarrage,
  getBiogelCatalystDropBonus,
  getBiogelMagnetRadius,
  getChronoDamperDamageMultiplier,
  getChronoDamperSpeedMultiplier,
  getElectricCascadeTargetCount,
  getEligibleEvolutions,
  getEnergyBufferInterval,
  getExplosivePayloadStats,
  getKineticImpulseDamageBonus,
  isEndlessEvolutionId,
  isEndlessMutationId,
  isEvolutionEligible,
  renderStars,
  rollEndlessMutationOptions,
  stepEndlessEnergyBuffer,
  tryTriggerOrbitalArmadaSave,
} from "./endlessMutations"

describe("endlessMutations (T-076 & T-077: Пул мутаций и Сверх-эволюции)", () => {
  describe("Каталог и идентификаторы", () => {
    it("содержит ровно 8 сбалансированных мутаций", () => {
      expect(ENDLESS_MUTATION_IDS).toHaveLength(8)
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

    it("содержит ровно 4 сверх-эволюции с корректными рецептами", () => {
      expect(ENDLESS_EVOLUTION_IDS).toHaveLength(4)
      for (const id of ENDLESS_EVOLUTION_IDS) {
        expect(isEndlessEvolutionId(id)).toBe(true)
        const def = ENDLESS_EVOLUTIONS[id]
        expect(def.id).toBe(id)
        expect(def.title).toBeTruthy()
        expect(def.desc).toBeTruthy()
        expect(def.recipeDesc).toBeTruthy()
        expect(def.icon).toBeTruthy()
        expect(def.ingredients).toHaveLength(2)
        expect(isEndlessMutationId(def.ingredients[0])).toBe(true)
        expect(isEndlessMutationId(def.ingredients[1])).toBe(true)
        expect(def.requiredLevels).toHaveLength(2)
        expect(def.requiredLevels[0]).toBeGreaterThanOrEqual(3)
        expect(def.requiredLevels[1]).toBeGreaterThanOrEqual(3)
      }
    })

    it("корректно валидирует неизвестные идентификаторы", () => {
      expect(isEndlessMutationId("non_existent")).toBe(false)
      expect(isEndlessMutationId("")).toBe(false)
      expect(isEndlessEvolutionId("non_existent")).toBe(false)
      expect(isEndlessEvolutionId("")).toBe(false)
    })
  })

  describe("Прогрессия характеристик мутаций", () => {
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

    it("Разрывной заряд: масштабирует радиус взрыва и урон с уровнем", () => {
      expect(getExplosivePayloadStats(0)).toEqual({ radius: 0, damage: 0, maxTargets: 0 })
      expect(getExplosivePayloadStats(1)).toEqual({ radius: 55, damage: 1, maxTargets: 6 })
      expect(getExplosivePayloadStats(2)).toEqual({ radius: 70, damage: 1, maxTargets: 8 })
      expect(getExplosivePayloadStats(3)).toEqual({ radius: 85, damage: 2, maxTargets: 10 })
      expect(getExplosivePayloadStats(4)).toEqual({ radius: 100, damage: 2, maxTargets: 12 })
    })

    it("Электро-каскад: масштабирует число поражаемых блоков", () => {
      expect(getElectricCascadeTargetCount(0)).toBe(0)
      expect(getElectricCascadeTargetCount(1)).toBe(2)
      expect(getElectricCascadeTargetCount(2)).toBe(3)
      expect(getElectricCascadeTargetCount(3)).toBe(4)
      expect(getElectricCascadeTargetCount(4)).toBe(5)
    })
  })

  describe("Рецепты и готовность сверх-эволюций (T-077)", () => {
    it("isEvolutionEligible точно проверяет соответствие рецепту", () => {
      // Сверхновая Бездны: kinetic_impulse: 5 + explosive_payload: 4
      expect(
        isEvolutionEligible("void_supernova", { kinetic_impulse: 4, explosive_payload: 4 })
      ).toBe(false)
      expect(
        isEvolutionEligible("void_supernova", { kinetic_impulse: 5, explosive_payload: 3 })
      ).toBe(false)
      expect(
        isEvolutionEligible("void_supernova", { kinetic_impulse: 5, explosive_payload: 4 })
      ).toBe(true)

      // Если уже взята — не предлагать повторно
      expect(
        isEvolutionEligible(
          "void_supernova",
          { kinetic_impulse: 5, explosive_payload: 4 },
          { void_supernova: true }
        )
      ).toBe(false)
    })

    it("getEligibleEvolutions возвращает все разблокированные рецепты", () => {
      const upgrades = {
        kinetic_impulse: 5,
        explosive_payload: 4,
        biogel_catalyst: 4,
        biogel_magnet: 4,
      }
      const eligible = getEligibleEvolutions(upgrades, {})
      expect(eligible).toContain("void_supernova")
      expect(eligible).toContain("golden_vortex")
      expect(eligible).not.toContain("static_railgun")
      expect(eligible).not.toContain("orbital_armada")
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

    it("гарантированно включает карточку сверх-эволюции, когда рецепт готов", () => {
      const upgrades = {
        electric_cascade: 4,
        chrono_damper: 4,
      }
      const options = rollEndlessMutationOptions(777, 12, upgrades, {})
      expect(options).toHaveLength(3)
      const evoCard = options.find((o) => o.id === "static_railgun")
      expect(evoCard).toBeDefined()
      expect(evoCard?.isEvolution).toBe(true)
      expect(evoCard?.title).toBe("Статический Рельсотрон")
      expect(evoCard?.stars).toBe("👑 УЛЬТИМЕЙТ")
      expect(evoCard?.deltaDesc).toContain("РЕЦЕПТ ВЫПОЛНЕН")
    })

    it("исключает мутации, достигшие максимального уровня (DoD 3)", () => {
      const maxedUpgrades: Record<string, number> = {
        kinetic_impulse: 5,
        chrono_damper: 4,
        biogel_catalyst: 5,
        biogel_magnet: 5,
        explosive_payload: 4,
        electric_cascade: 4,
      }
      const evolutions = {
        void_supernova: true,
        static_railgun: true,
        golden_vortex: true,
      }
      // Остались только multiball_core (max 3) и energy_buffer (max 3)
      const options = rollEndlessMutationOptions(999, 10, maxedUpgrades, evolutions)
      expect(options).toHaveLength(2)
      const ids = options.map((o) => o.id)
      expect(ids).toContain("multiball_core")
      expect(ids).toContain("energy_buffer")
      expect(ids).not.toContain("kinetic_impulse")
      expect(ids).not.toContain("chrono_damper")
    })

    it("возвращает пустой массив, когда все мутации и эволюции прокачаны до предела", () => {
      const allMaxed: Record<string, number> = {
        kinetic_impulse: 5,
        chrono_damper: 4,
        biogel_catalyst: 5,
        biogel_magnet: 5,
        multiball_core: 3,
        energy_buffer: 3,
        explosive_payload: 4,
        electric_cascade: 4,
      }
      const allEvos: Record<string, boolean> = {
        void_supernova: true,
        static_railgun: true,
        golden_vortex: true,
        orbital_armada: true,
      }
      expect(rollEndlessMutationOptions(100, 20, allMaxed, allEvos)).toEqual([])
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

  describe("applyEndlessEvolution (T-077)", () => {
    it("разблокирует флаг эволюции и для orbital_armada спавнит +2 постоянных мяча", () => {
      const game = {
        endlessEvolutions: {} as Record<string, boolean>,
        balls: [
          {
            x: 400,
            y: 500,
            vx: 0,
            vy: -400,
            r: 9,
            speed: 400,
            stuck: false,
            stuckOffset: 0,
            trail: [],
            squash: 0,
            sinceHit: 0,
          },
        ],
        shield: 0,
        w: 800,
        h: 600,
      }

      applyEndlessEvolution(game, "orbital_armada")
      expect(game.endlessEvolutions["orbital_armada"]).toBe(true)
      expect(game.balls).toHaveLength(3) // Базовый + 2 дополнительных
    })
  })

  describe("fireGoldenVortexBarrage (T-077)", () => {
    it("наносит урон 3 всем блокам в лазерных колоннах и генерирует вспышки", () => {
      let laserPlayed = false
      const blocks = [
        // Колонна 1 (x ~ 200 при w = 800): попадает
        { id: 1, x: 200, y: 150, rx: 20, ry: 10, hp: 4, dead: false },
        // Центр (x ~ 400 при w = 800): попадает
        { id: 2, x: 400, y: 150, rx: 20, ry: 10, hp: 2, dead: false },
        // Вне колонн (x = 300): не задет
        { id: 3, x: 300, y: 150, rx: 15, ry: 10, hp: 5, dead: false },
      ]
      const fx = {
        burst: () => {},
        rings: [] as Array<{
          x: number
          y: number
          r: number
          maxR: number
          color: string
          t: number
        }>,
        popups: [] as Array<{
          x: number
          y: number
          text: string
          color: string
          t: number
          size: number
        }>,
      }

      fireGoldenVortexBarrage({
        w: 800,
        h: 600,
        blocks: blocks as unknown as Parameters<typeof fireGoldenVortexBarrage>[0]["blocks"],
        fx,
        sfx: {
          laser: () => {
            laserPlayed = true
          },
        },
      })

      expect(laserPlayed).toBe(true)
      expect(blocks[0].hp).toBe(1)
      expect(blocks[1].dead).toBe(true)
      expect(blocks[2].hp).toBe(5) // Не тронут
      expect(fx.popups[0].text).toContain("ЗОЛОТОЙ ВИХРЬ")
    })
  })

  describe("tryTriggerOrbitalArmadaSave (T-077)", () => {
    it("спасает партию при потере всех шаров, восстанавливает 3 щита и запускает кулдаун 45 с", () => {
      let powerPlayed = false
      const game = {
        mode: "endless",
        endlessEvolutions: { orbital_armada: true },
        orbitalArmadaCooldown: 0,
        balls: [],
        paddle: { x: 400, y: 550 },
        shield: 0,
        w: 800,
        h: 600,
        fx: {
          burst: () => {},
          rings: [] as Array<{
            x: number
            y: number
            r: number
            maxR: number
            color: string
            t: number
          }>,
          popups: [] as Array<{
            x: number
            y: number
            text: string
            color: string
            t: number
            size: number
          }>,
        },
        sfx: {
          power: () => {
            powerPlayed = true
          },
          shieldHit: () => {},
        },
      }

      const saved = tryTriggerOrbitalArmadaSave(game)
      expect(saved).toBe(true)
      expect(powerPlayed).toBe(true)
      expect(game.shield).toBe(3)
      expect(game.orbitalArmadaCooldown).toBe(45)
      expect(game.balls).toHaveLength(2)

      // Повторная попытка во время кулдауна должна вернуть false
      expect(tryTriggerOrbitalArmadaSave(game)).toBe(false)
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
