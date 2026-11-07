import { describe, expect, it } from "vitest"

import {
  countLiveBlocks,
  ENDLESS_DENSITY_BURST_THRESHOLD,
  ENDLESS_DENSITY_CRITICAL_THRESHOLD,
  ENDLESS_DENSITY_HARD_CAP,
  ENDLESS_DENSITY_MAX,
  ENDLESS_DENSITY_MIN,
  ENDLESS_SPAWN_SAFE_ZONE_Y_RATIO,
  getEndlessSpawnBatchSize,
  getEndlessSpawnInterval,
  spawnGovernorBlock,
  stepEndlessDensityGovernor,
} from "./endlessDensity"
import type { PowersWorld } from "./powers"
import type { Block } from "./types"
import { compactInPlace } from "./utils"

function makeMockPowersWorld(overrides: Partial<PowersWorld> = {}): PowersWorld {
  return {
    w: 960,
    h: 600,
    blockTop: 40,
    blockSpawnTop: 50,
    time: 0,
    paddle: { x: 480, y: 550, w: 100, baseW: 100, h: 16, vx: 0, squash: 0 },
    balls: [],
    blocks: [] as Block[],
    boss: null,
    blocksInitial: 30,
    mode: "endless",
    powers: [],
    spawnTimer: 1.5,
    skyDropTimer: 10,
    wideUntil: 0,
    slowUntil: 0,
    fastUntil: 0,
    shrinkUntil: 0,
    rocketUntil: 0,
    fireUntil: 0,
    frostUntil: 0,
    sparkUntil: 0,
    pierceUntil: 0,
    explosiveUntil: 0,
    bigUntil: 0,
    magnetUntil: 0,
    magneticPaddleUntil: 0,
    laserArmed: false,
    laserArmedUntil: 0,
    paddleShape: () => "dome",
    shield: 0,
    lives: 3,
    shake: 0,
    fx: {
      rings: [] as { x: number; y: number; r: number; maxR: number; color: string; t: number }[],
      popups: [] as { text: string; t: number }[],
      burst() {},
    } as unknown as PowersWorld["fx"],
    sfx: {} as unknown as PowersWorld["sfx"],
    addCoins() {},
    pushHud() {},
    ...overrides,
  } as PowersWorld
}

function makeBlock(overrides: Partial<Block> = {}): Block {
  return {
    x: 200,
    y: 150,
    rx: 20,
    ry: 15,
    rot: 0,
    circle: false,
    hp: 1,
    maxHp: 1,
    tier: 1,
    flash: 0,
    seed: 0,
    dead: false,
    x0: 200,
    swayAmp: 0,
    swayFreq: 0,
    swayPh: 0,
    bomb: false,
    splits: false,
    ...overrides,
  }
}

describe("endlessDensity (T-075: Автобалансир плотности поля)", () => {
  describe("countLiveBlocks", () => {
    it("считает только живые блоки и игнорирует разрушенные (dead: true)", () => {
      const blocks = [
        makeBlock({ dead: false }),
        makeBlock({ dead: true }),
        makeBlock({ dead: false }),
        makeBlock({ dead: true }),
        makeBlock({ dead: false }),
      ]
      expect(countLiveBlocks(blocks)).toBe(3)
    })

    it("возвращает 0 для пустого массива", () => {
      expect(countLiveBlocks([])).toBe(0)
    })
  })

  describe("getEndlessSpawnInterval", () => {
    it("при нехватке блоков (< 25) возвращает ускоренный интервал [0.4, 0.8] с", () => {
      for (let i = 0; i < 50; i++) {
        const interval = getEndlessSpawnInterval(ENDLESS_DENSITY_MIN - 1)
        expect(interval).toBeGreaterThanOrEqual(0.4)
        expect(interval).toBeLessThanOrEqual(0.8)
      }
    })

    it("при нормальной плотности [25..35] возвращает сбалансированный интервал [1.2, 2.0] с", () => {
      for (let i = 0; i < 50; i++) {
        const interval = getEndlessSpawnInterval(30)
        expect(interval).toBeGreaterThanOrEqual(1.2)
        expect(interval).toBeLessThanOrEqual(2.0)
      }
    })

    it("при избытке блоков (> 35) возвращает замедленный интервал [3.5, 5.0] с", () => {
      for (let i = 0; i < 50; i++) {
        const interval = getEndlessSpawnInterval(ENDLESS_DENSITY_MAX + 1)
        expect(interval).toBeGreaterThanOrEqual(3.5)
        expect(interval).toBeLessThanOrEqual(5.0)
      }
    })
  })

  describe("getEndlessSpawnBatchSize", () => {
    it("при достижении потолка >= 45 возвращает 0 (полный стоп спавна)", () => {
      expect(getEndlessSpawnBatchSize(ENDLESS_DENSITY_HARD_CAP)).toBe(0)
      expect(getEndlessSpawnBatchSize(ENDLESS_DENSITY_HARD_CAP + 10)).toBe(0)
    })

    it("при критическом опустошении (< 5 блоков) спавнит пачкой по 3 блока", () => {
      expect(getEndlessSpawnBatchSize(0)).toBe(3)
      expect(getEndlessSpawnBatchSize(ENDLESS_DENSITY_CRITICAL_THRESHOLD - 1)).toBe(3)
    })

    it("при умеренном опустошении (5..24 блоков) спавнит пачкой по 2 блока", () => {
      expect(getEndlessSpawnBatchSize(5)).toBe(2)
      expect(getEndlessSpawnBatchSize(ENDLESS_DENSITY_BURST_THRESHOLD)).toBe(2)
      expect(getEndlessSpawnBatchSize(ENDLESS_DENSITY_MIN - 1)).toBe(2)
    })

    it("при комфортной и плотной арене (25..44 блоков) спавнит по 1 блоку", () => {
      expect(getEndlessSpawnBatchSize(ENDLESS_DENSITY_MIN)).toBe(1)
      expect(getEndlessSpawnBatchSize(30)).toBe(1)
      expect(getEndlessSpawnBatchSize(44)).toBe(1)
    })
  })

  describe("spawnGovernorBlock и безопасная зона", () => {
    it("спавнит блок строго в верхней половине экрана (Y <= h * 0.52)", () => {
      const world = makeMockPowersWorld({ h: 600, blockSpawnTop: 50 })
      for (let i = 0; i < 20; i++) {
        const spawned = spawnGovernorBlock(world)
        expect(spawned).toBe(true)
      }

      for (const block of world.blocks) {
        expect(block.y + block.ry).toBeLessThanOrEqual(
          world.h * ENDLESS_SPAWN_SAFE_ZONE_Y_RATIO + 0.1
        )
        expect(block.y - block.ry).toBeGreaterThanOrEqual(world.blockSpawnTop)
      }
    })

    it("не размещает блок поверх существующего живого блока", () => {
      const world = makeMockPowersWorld({ w: 400, h: 400 })
      // Разместим блоки
      for (let i = 0; i < 15; i++) {
        spawnGovernorBlock(world)
      }

      // Проверяем взаимные перекрытия
      for (let i = 0; i < world.blocks.length; i++) {
        for (let j = i + 1; j < world.blocks.length; j++) {
          const a = world.blocks[i]
          const b = world.blocks[j]
          const overlapX = Math.abs(a.x - b.x) < a.rx + b.rx + 8
          const overlapY = Math.abs(a.y - b.y) < a.ry + b.ry + 8
          expect(overlapX && overlapY).toBe(false)
        }
      }
    })

    it("генерирует ринг-эффект, но НЕ спамит всплывающим текстом", () => {
      const world = makeMockPowersWorld()
      const popups = world.fx.popups as unknown[]
      const rings = world.fx.rings as unknown[]
      spawnGovernorBlock(world)

      expect(rings.length).toBe(1)
      expect(popups.length).toBe(0)
    })
  })

  describe("stepEndlessDensityGovernor", () => {
    it("мгновенно срезает таймер спавна до <= 0.8 с, если число блоков упало ниже 25", () => {
      const world = makeMockPowersWorld({
        blocks: Array.from({ length: 10 }, (_, i) => makeBlock({ x: 100 + i * 20 })),
        spawnTimer: 4.5,
      })

      stepEndlessDensityGovernor(world, 0.016)
      expect(world.spawnTimer).toBeLessThanOrEqual(0.8)
    })

    it("полностью блокирует спавн, если на поле >= 45 блоков", () => {
      const world = makeMockPowersWorld({
        blocks: Array.from({ length: ENDLESS_DENSITY_HARD_CAP }, (_, i) =>
          makeBlock({ x: 50 + i * 15 })
        ),
        spawnTimer: 0.05,
      })

      stepEndlessDensityGovernor(world, 0.1) // таймер обнуляется
      expect(world.blocks.length).toBe(ENDLESS_DENSITY_HARD_CAP)
      expect(world.spawnTimer).toBeGreaterThanOrEqual(3.5)
    })

    it("быстро восстанавливает пустую арену с 0 до 25+ блоков", () => {
      const world = makeMockPowersWorld({
        w: 960,
        h: 600,
        blocks: [],
        spawnTimer: 0,
      })

      // Симуляция 7 секунд без разрушений: арена быстро насыщается
      for (let t = 0; t < 7; t += 0.05) {
        stepEndlessDensityGovernor(world, 0.05)
      }

      const count = countLiveBlocks(world.blocks)
      expect(count).toBeGreaterThanOrEqual(ENDLESS_DENSITY_MIN)
      expect(count).toBeLessThanOrEqual(ENDLESS_DENSITY_MAX + 5)
    })

    it("удерживает плотность поля при непрерывном высоком DPS (интеграционный стресс-тест)", () => {
      const world = makeMockPowersWorld({
        w: 960,
        h: 600,
        blocks: Array.from({ length: 30 }, (_, i) =>
          makeBlock({ x: 50 + (i % 10) * 80, y: 100 + Math.floor(i / 10) * 40 })
        ),
        spawnTimer: 0.5,
      })

      // Симуляция 12 секунд игры: шаг dt = 0.05 с, игрок разрушает по 1 блоку раз в 0.4 с
      let nextDestruction = 0.4
      for (let t = 0; t < 12; t += 0.05) {
        stepEndlessDensityGovernor(world, 0.05)

        if (t >= nextDestruction && world.blocks.some((b) => !b.dead)) {
          const live = world.blocks.find((b) => !b.dead)
          if (live) live.dead = true
          // Удаляем разрушенные блоки как это делает destruction.ts
          compactInPlace(world.blocks, (b) => !b.dead)
          nextDestruction += 0.4
        }
      }

      const finalCount = countLiveBlocks(world.blocks)
      // Плотность стабильно держится в целевом диапазоне 25–35 (с запасом ±5)
      expect(finalCount).toBeGreaterThanOrEqual(ENDLESS_DENSITY_MIN - 4)
      expect(finalCount).toBeLessThanOrEqual(ENDLESS_DENSITY_MAX + 4)
    })

    it("не допускает переполнения арены при пассивном игроке (0 DPS)", () => {
      const world = makeMockPowersWorld({
        w: 960,
        h: 600,
        blocks: Array.from({ length: 30 }, (_, i) =>
          makeBlock({ x: 50 + (i % 10) * 80, y: 100 + Math.floor(i / 10) * 40 })
        ),
        spawnTimer: 0.1,
      })

      // Симулируем 20 секунд без разрушений
      for (let t = 0; t < 20; t += 0.05) {
        stepEndlessDensityGovernor(world, 0.05)
      }

      const finalCount = countLiveBlocks(world.blocks)
      // Число блоков никогда не должно превышать жесткий лимит 45
      expect(finalCount).toBeLessThanOrEqual(ENDLESS_DENSITY_HARD_CAP)
    })

    it("масштабирует характеристики блоков по индексу угрозы threatTime (T-078)", () => {
      // Tier 0 (ранняя игра, 0:00)
      const w0 = makeMockPowersWorld({ w: 960, h: 600, blocks: [] })
      for (let i = 0; i < 20; i++) spawnGovernorBlock(w0, 20, 0)
      expect(w0.blocks.length).toBe(20)
      expect(w0.blocks.every((b) => b.hp >= 1 && b.hp <= 2)).toBe(true)
      expect(w0.blocks.every((b) => !b.sp?.armor)).toBe(true)

      // Tier 1 (4:30+, threat 300): появление брони I
      const w1 = makeMockPowersWorld({ w: 960, h: 600, blocks: [] })
      for (let i = 0; i < 50; i++) spawnGovernorBlock(w1, 20, 300)
      expect(w1.blocks.some((b) => b.sp?.armor === 1)).toBe(true)
      expect(w1.blocks.every((b) => b.hp >= 2 && b.hp <= 3)).toBe(true)

      // Tier 2 (9:00+, threat 700): фазовые и цепные блоки
      const w2 = makeMockPowersWorld({ w: 960, h: 600, blocks: [] })
      for (let i = 0; i < 50; i++) spawnGovernorBlock(w2, 20, 700)
      expect(w2.blocks.some((b) => b.sp?.phase || b.sp?.brittle)).toBe(true)

      // Tier 3 (15:00+, threat 1000): броня II и магниты
      const w3 = makeMockPowersWorld({ w: 960, h: 600, blocks: [] })
      for (let i = 0; i < 50; i++) spawnGovernorBlock(w3, 20, 1000)
      expect(w3.blocks.some((b) => b.sp?.armor === 2)).toBe(true)
      expect(w3.blocks.some((b) => b.sp?.magnet)).toBe(true)

      // При активном боссе блоки спавнятся со щитом/бронёй
      const wBoss = makeMockPowersWorld({
        w: 960,
        h: 600,
        blocks: [],
        boss: {
          x: 400,
          y: 150,
          r: 40,
          hp: 100,
          maxHp: 100,
          baseY: 150,
          t: 0,
          flash: 0,
          dropTimer: 5,
        },
      })
      for (let i = 0; i < 20; i++) spawnGovernorBlock(wBoss, 20, 100)
      expect(wBoss.blocks.every((b) => (b.sp?.armor ?? 0) >= 1)).toBe(true)
    })
  })
})
