import { describe, expect, it } from "vitest"

import { PowersSystem, type PowersWorld } from "./powers"
import { applyPower } from "./powers/apply"

/** Неигровая HUD-зона: спавн блоков — только ниже неё. */
describe("PowersSystem — неигровая HUD-зона сверху", () => {
  function makeWorld(over: Partial<PowersWorld> = {}): PowersWorld {
    return {
      w: 800,
      h: 900,
      blockTop: 300,
      blockSpawnTop: 300,
      time: 0,
      paddle: { x: 400, y: 850, w: 90, baseW: 90, h: 14, vx: 0, squash: 0 },
      balls: [],
      blocks: [],
      boss: null,
      blocksInitial: 5,
      mode: "campaign",
      powers: [],
      spawnTimer: 0,
      skyDropTimer: 0,
      fx: { rings: [], popups: [] as { text: string }[], burst() {} },
      pushHud() {},
      ...over,
    } as unknown as PowersWorld
  }

  it("периодический спавн не создаёт блоки в HUD-зоне", () => {
    const g = makeWorld()
    new PowersSystem(g).periodicSpawn(0.016)
    expect(g.blocks.length).toBeGreaterThan(0)
    for (const b of g.blocks) {
      expect(b.y - b.ry).toBeGreaterThanOrEqual(g.blockTop)
    }
  })

  it("периодический спавн оставляет landscape HUD свободным", () => {
    const g = makeWorld({ blockTop: 96, blockSpawnTop: 96 })
    new PowersSystem(g).periodicSpawn(0.016)
    expect(g.blocks.length).toBeGreaterThan(0)
    for (const block of g.blocks) {
      expect(block.y - block.ry).toBeGreaterThanOrEqual(96)
    }
  })

  it("в бесконечном режиме периодический спавн делегируется автобалансиру плотности", () => {
    const g = makeWorld({ mode: "endless", spawnTimer: 0, blocks: [] })
    new PowersSystem(g).periodicSpawn(0.016)
    expect(g.blocks.length).toBeGreaterThan(0)
    for (const b of g.blocks) {
      expect(b.y + b.ry).toBeLessThanOrEqual(g.h * 0.52 + 0.1)
    }
  })

  it("бонус магнитной ракетки включает временный захват шара", () => {
    const g = {
      ...makeWorld({ time: 10 }),
      magneticPaddleUntil: 0,
      sfx: { power() {} },
      fx: { popups: [], burst() {} },
      pushHud() {},
    }
    applyPower(g as unknown as Parameters<typeof applyPower>[0], "magneticPaddle")
    expect(g.magneticPaddleUntil).toBe(22)
  })

  it("бонус клинка взводит проникающий шар на 10 секунд", () => {
    const g = {
      ...makeWorld({ time: 10 }),
      pierceUntil: 0,
      sfx: { power() {} },
      fx: { popups: [], burst() {} },
      pushHud() {},
    }
    applyPower(g as unknown as Parameters<typeof applyPower>[0], "pierce")
    expect(g.pierceUntil).toBe(20)
  })

  it("бонус плазменного заряда взводит взрывной шар на 8 секунд", () => {
    const g = {
      ...makeWorld({ time: 10 }),
      explosiveUntil: 0,
      sfx: { power() {} },
      fx: { popups: [], burst() {} },
      pushHud() {},
    }
    applyPower(g as unknown as Parameters<typeof applyPower>[0], "explosive")
    expect(g.explosiveUntil).toBe(18)
  })

  it("бонус гравитационного ядра взводит увеличенный шар на 10 секунд и масштабирует шары", () => {
    const ball = { r: 9, stuck: false, speed: 600 }
    const g = {
      ...makeWorld({ time: 10 }),
      bigUntil: 0,
      balls: [ball],
      sfx: { power() {} },
      fx: { popups: [], burst() {} },
      pushHud() {},
    }
    applyPower(g as unknown as Parameters<typeof applyPower>[0], "big")
    expect(g.bigUntil).toBe(20)
    expect(ball.r).toBeCloseTo(14.4)
  })

  describe("Падающие монетки биогеля (XP Coins, T-074)", () => {
    it("dropPower в бесконечном режиме спавнит xp_coin со скоростью vy = 130", () => {
      const g = makeWorld({ mode: "endless", xpCoinChance: 1.0 })
      const sys = new PowersSystem(g)
      sys.dropPower(200, 150)

      const xpCoins = g.powers.filter((p) => p.type === "xp_coin")
      expect(xpCoins).toHaveLength(1)
      expect(xpCoins[0].x).toBe(200)
      expect(xpCoins[0].y).toBe(150)
      expect(xpCoins[0].vy).toBe(130)
    })

    it("dropPower вне бесконечного режима не создаёт xp_coin", () => {
      const g = makeWorld({ mode: "campaign" })
      const sys = new PowersSystem(g)
      for (let i = 0; i < 20; i++) {
        sys.dropPower(200, 150)
      }
      const xpCoins = g.powers.filter((p) => p.type === "xp_coin")
      expect(xpCoins).toHaveLength(0)
    })

    it("поимка xp_coin начисляет +25 XP, звук монетки и попап", () => {
      let gainedAmount = 0
      let coinSfxCalled = false
      const popups: { text: string }[] = []
      const g = {
        ...makeWorld({ time: 5 }),
        gainXp: (amt: number) => {
          gainedAmount += amt
        },
        sfx: {
          power() {},
          coin() {
            coinSfxCalled = true
          },
        } as unknown as PowersWorld["sfx"],
        fx: { popups, burst() {} } as unknown as PowersWorld["fx"],
        pushHud() {},
      }

      applyPower(g as unknown as Parameters<typeof applyPower>[0], "xp_coin")

      expect(gainedAmount).toBe(25)
      expect(coinSfxCalled).toBe(true)
      expect(popups).toHaveLength(1)
      expect(popups[0].text).toBe("+25 XP")
    })

    it("магнит платформы притягивает падающие монетки биогеля к ракетке", () => {
      const g = makeWorld({
        time: 5,
        magnetUntil: 15, // активен магнит
        paddle: { x: 400, y: 800, w: 100, baseW: 100, h: 20, vx: 0, squash: 0 },
        powers: [{ x: 300, y: 700, vy: 130, type: "xp_coin", t: 0 }],
        paddleShape: () => "flat",
      })
      const sys = new PowersSystem(g)

      // До шага физики монетка была на X = 300
      expect(g.powers[0].x).toBe(300)

      // Делаем шаг физики
      sys.updatePowers(0.1)

      // Монетка должна сместиться вправо в сторону центра ракетки (к 400)
      expect(g.powers[0].x).toBeGreaterThan(300)
    })

    it("дистанционный магнит биогеля притягивает xp_coin при активном радиусе (T-076)", () => {
      const g = makeWorld({
        time: 5,
        magnetUntil: 0, // обычный магнит выключен
        biogelMagnetRadius: 260, // активен перк Магнит биогеля ур. 3
        paddle: { x: 400, y: 800, w: 100, baseW: 100, h: 20, vx: 0, squash: 0 },
        powers: [{ x: 300, y: 700, vy: 130, type: "xp_coin", t: 0 }],
        paddleShape: () => "flat",
      })
      const sys = new PowersSystem(g)

      expect(g.powers[0].x).toBe(300)
      sys.updatePowers(0.1)
      expect(g.powers[0].x).toBeGreaterThan(300)
    })

    it("ловля xp_coin ракеткой помечает его подобранным и применяет эффект", () => {
      let gained = 0
      const g = makeWorld({
        time: 5,
        paddle: { x: 400, y: 800, w: 100, baseW: 100, h: 20, vx: 0, squash: 0 },
        powers: [{ x: 400, y: 790, vy: 130, type: "xp_coin", t: 0 }],
        paddleShape: () => "flat",
        gainXp: (amt: number) => {
          gained += amt
        },
        sfx: { power() {}, coin() {} } as unknown as PowersWorld["sfx"],
        fx: { popups: [] as { text: string }[], burst() {} } as unknown as PowersWorld["fx"],
      })
      const sys = new PowersSystem(g)

      sys.updatePowers(0.016)

      expect(gained).toBe(25)
      expect(g.powers).toHaveLength(0) // удалён после взятия
    })
  })
})
