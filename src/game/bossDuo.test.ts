import { describe, expect, it, vi } from "vitest"

import {
  buildCryoTandem,
  buildReefHunters,
  buildElectricCouncil,
  buildDuoBossArena,
  getDuoBossTitle,
} from "./bossDuo"
import { BossSystem, type BossHost } from "./boss"
import { cryoTurbinesAlive } from "./bossCryo"
import { collideBoss } from "./physics/collide"
import type { Ball, BossState } from "./types"
import { drawBoss, drawDuoBossHealthBars } from "./render/boss"

function makeHost(over: Partial<BossHost> = {}): BossHost {
  const host: BossHost = {
    w: 800,
    h: 600,
    blockTop: 40,
    time: 0,
    shake: 0,
    hitStop: 0,
    flash: 0,
    blocks: [],
    powers: [],
    boomQueue: [],
    paddle: { x: 400, y: 560, w: 160, h: 18, rot: 0, baseW: 160, vx: 0, squash: 1 },
    fx: {
      burst: vi.fn(),
      rings: [],
      lightnings: [],
      popups: [],
    } as never,
    sfx: {
      brick: vi.fn(),
      freeze: vi.fn(),
      thud: vi.fn(),
      zap: vi.fn(),
      bossPhase: vi.fn(),
      bossDie: vi.fn(),
      power: vi.fn(),
      setBattleIntensity: vi.fn(),
    } as never,
    addRawScore: vi.fn(),
    onBossKilled: vi.fn(),
    pushHud: vi.fn(),
    killBoss: vi.fn(),
    ...over,
  }
  return host
}

function makeMockCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
  } as unknown as CanvasRenderingContext2D
}

describe("bossDuo — Сборка и составы арен (T-082)", () => {
  it("getDuoBossTitle возвращает названия для всех трёх составов", () => {
    expect(getDuoBossTitle("cryo_tandem")).toBe("ДУО-БОСС: КРИО-ТАНДЕМ")
    expect(getDuoBossTitle("reef_hunters")).toBe("ДУО-БОСС: ОХОТНИКИ РИФОВ")
    expect(getDuoBossTitle("electric_council")).toBe("ДУО-БОСС: КОНСИЛИУМ")
  })

  it("buildCryoTandem: спавнит два синхронных Крио-Дрона со своими турбинами", () => {
    const arena = buildCryoTandem(800, 600, 40)
    expect(arena.kind).toBe("cryo_tandem")
    expect(arena.boss1.duoName).toBe("КРИО-ДРОН АЛЬФА")
    expect(arena.boss2.duoName).toBe("КРИО-ДРОН БЕТА")
    expect(arena.boss1.ownerBossId).toBe(1)
    expect(arena.boss2.ownerBossId).toBe(2)
    expect(arena.boss1.isCryo).toBe(true)
    expect(arena.boss2.isCryo).toBe(true)
    expect(arena.boss1.x).toBeLessThan(arena.boss2.x)

    // Турбины привязаны к соответствующим дронам
    const alphaParts = arena.blocks.filter((b) => b.ownerBossId === 1)
    const betaParts = arena.blocks.filter((b) => b.ownerBossId === 2)
    expect(alphaParts.length).toBe(4) // 2 борта * 2 сегмента
    expect(betaParts.length).toBe(4)
    expect(cryoTurbinesAlive(arena.blocks, 1)).toBe(2)
    expect(cryoTurbinesAlive(arena.blocks, 2)).toBe(2)
  })

  it("buildReefHunters: спавнит Панцирного Краба и Штормовой Дрон", () => {
    const arena = buildReefHunters(800, 600, 50)
    expect(arena.kind).toBe("reef_hunters")
    expect(arena.boss1.duoName).toBe("ПАНЦИРНЫЙ КРАБ")
    expect(arena.boss2.duoName).toBe("ШТОРМОВОЙ ДРОН")
    expect(arena.boss1.isCrab).toBe(true)
    expect(arena.boss2.bombEvery).toBeGreaterThan(0)
    // Краб держит нижнюю линию, дрон висит выше
    expect(arena.boss1.y).toBeGreaterThan(arena.boss2.y)
    // Клешни принадлежат крабу
    const claws = arena.blocks.filter((b) => b.isClaw && b.ownerBossId === 1)
    expect(claws.length).toBe(6) // 2 клешни по 3 сегмента
  })

  it("buildElectricCouncil: спавнит Грозовую Медузу и Бездна-Миногу", () => {
    const arena = buildElectricCouncil(800, 600, 40, 45)
    expect(arena.kind).toBe("electric_council")
    expect(arena.boss1.duoName).toBe("ГРОЗОВАЯ МЕДУЗА")
    expect(arena.boss2.duoName).toBe("БЕЗДНА-МИНОГА")
    expect(arena.boss1.isJellyfish).toBe(true)
    expect(arena.boss2.isLamprey).toBe(true)

    const tentacles = arena.blocks.filter((b) => b.isTentacle && b.ownerBossId === 1)
    const lampreySegs = arena.blocks.filter((b) => b.isLampreySeg && b.ownerBossId === 2)
    expect(tentacles.length).toBeGreaterThan(0)
    expect(lampreySegs.length).toBeGreaterThan(0)
  })

  it("buildDuoBossArena собирает запрошенный тип арены", () => {
    const arena1 = buildDuoBossArena(800, 600, 40, "cryo_tandem")
    const arena2 = buildDuoBossArena(800, 600, 40, "reef_hunters")
    const arena3 = buildDuoBossArena(800, 600, 40, "electric_council")
    expect(arena1.kind).toBe("cryo_tandem")
    expect(arena2.kind).toBe("reef_hunters")
    expect(arena3.kind).toBe("electric_council")
  })
})

describe("BossSystem — Логика боя и переход в ярость (T-082)", () => {
  it("spawn(boss1, boss2) регистрирует двух боссов и bosses возвращает обоих", () => {
    const host = makeHost()
    const sys = new BossSystem(host)
    const arena = buildCryoTandem(800, 600, 40)
    sys.spawn(arena.boss1, arena.boss2)

    expect(sys.boss).toBe(arena.boss1)
    expect(sys.boss2).toBe(arena.boss2)
    expect(sys.bosses.length).toBe(2)
  })

  it("step обновляет обоих боссов одновременно", () => {
    const host = makeHost()
    const sys = new BossSystem(host)
    const arena = buildCryoTandem(800, 600, 40)
    sys.spawn(arena.boss1, arena.boss2)

    const x1_0 = arena.boss1.x
    const x2_0 = arena.boss2.x

    sys.step(0.5)

    expect(arena.boss1.t).toBe(0.5)
    expect(arena.boss2.t).toBe(0.5)
    expect(arena.boss1.x).not.toBe(x1_0)
    expect(arena.boss2.x).not.toBe(x2_0)
  })

  it("damage наносит урон целевому боссу и защищает при наличии турбин/клешней", () => {
    const host = makeHost()
    const sys = new BossSystem(host)
    const arena = buildCryoTandem(800, 600, 40)
    host.blocks = arena.blocks
    sys.spawn(arena.boss1, arena.boss2)

    // При целых турбинах урон по Alpha поглощается
    sys.damage(10, false, false, arena.boss1)
    expect(arena.boss1.hp).toBe(40)

    // Сбиваем одну турбину Alpha (ownerBossId: 1)
    const alphaTurbine = host.blocks.find((b) => b.ownerBossId === 1 && b.cryoSeg === 1)!
    alphaTurbine.dead = true
    sys.damage(10, false, false, arena.boss1)
    expect(arena.boss1.hp).toBe(30)
    // Beta не получила урон
    expect(arena.boss2.hp).toBe(40)
  })

  it("гибель одного из боссов переводит партнёра в ярость (lastStand = true), не завершая бой", () => {
    const host = makeHost()
    const sys = new BossSystem(host)
    const arena = buildCryoTandem(800, 600, 40)
    host.blocks = arena.blocks
    sys.spawn(arena.boss1, arena.boss2)

    // Сбиваем турбину Alpha для допуска урона
    const alphaTurbine = host.blocks.find((b) => b.ownerBossId === 1 && b.cryoSeg === 1)!
    alphaTurbine.dead = true

    // Наносим смертельный урон Alpha
    sys.damage(40, false, false, arena.boss1)

    // Alpha мёртв, выживший Beta стал основным боссом и перешёл в ярость!
    expect(sys.boss).toBe(arena.boss2)
    expect(sys.boss2).toBeNull()
    expect(arena.boss2.lastStand).toBe(true)
    expect(arena.boss2.angryPhase).toBe(true)
    expect(sys.lastDefeatedPartner?.name).toBe("КРИО-ДРОН АЛЬФА")
    // Бой продолжается: onBossKilled НЕ вызван!
    expect(host.onBossKilled).not.toHaveBeenCalled()
  })

  it("гибель второго босса завершает бой и вызывает onBossKilled", () => {
    const host = makeHost()
    const sys = new BossSystem(host)
    const arena = buildCryoTandem(800, 600, 40)
    host.blocks = arena.blocks
    sys.spawn(arena.boss1, arena.boss2)

    // Сбиваем турбины обоим
    host.blocks.forEach((b) => {
      if (b.isCryoPart && b.cryoSeg === 1) b.dead = true
    })

    // Убиваем Alpha
    sys.damage(40, false, false, arena.boss1)
    expect(host.onBossKilled).not.toHaveBeenCalled()

    // Убиваем Beta
    sys.damage(40, false, false, arena.boss2)
    expect(sys.boss).toBeNull()
    expect(sys.boss2).toBeNull()
    expect(host.onBossKilled).toHaveBeenCalledTimes(1)
  })
})

describe("Physics & Collision — Столкновения с двумя боссами", () => {
  it("collideBoss проверяет обоих боссов и отскакивает от того, с кем произошло столкновение", () => {
    const arena = buildCryoTandem(800, 600, 40)
    const damaged: BossState[] = []

    const world = {
      w: 800,
      h: 600,
      blockTop: 40,
      boss: arena.boss1,
      bosses: [arena.boss1, arena.boss2],
      blocks: [],
      balls: [],
      debugBallDamage: 5,
      fireActive: () => false,
      fx: { burst: vi.fn(), rings: [] },
      shake: 0,
      hitStop: 0,
      damageBoss: (_dmg: number, _fromWeapon: boolean, _isCrit?: boolean, target?: BossState) => {
        if (target) damaged.push(target)
      },
    }

    // Мяч летит в Alpha
    const ballAlpha: Ball = {
      x: arena.boss1.x,
      y: arena.boss1.y + arena.boss1.r + 2,
      vx: 0,
      vy: -200,
      r: 8,
      speed: 200,
      stuck: false,
      stuckOffset: 0,
      trail: [],
      squash: 0,
      sinceHit: 0,
    }

    collideBoss(world as never, ballAlpha)
    expect(damaged).toContain(arena.boss1)
    expect(ballAlpha.vy).toBeGreaterThan(0) // отскочил вниз

    damaged.length = 0

    // Мяч летит в Beta
    const ballBeta: Ball = {
      x: arena.boss2.x,
      y: arena.boss2.y + arena.boss2.r + 2,
      vx: 0,
      vy: -200,
      r: 8,
      speed: 200,
      stuck: false,
      stuckOffset: 0,
      trail: [],
      squash: 0,
      sinceHit: 0,
    }

    collideBoss(world as never, ballBeta)
    expect(damaged).toContain(arena.boss2)
    expect(ballBeta.vy).toBeGreaterThan(0)
  })
})

describe("Рендеринг дуо-боссов и полосок здоровья", () => {
  it("drawDuoBossHealthBars рисует полоски здоровья для двух живых боссов", () => {
    const ctx = makeMockCtx()
    const arena = buildCryoTandem(800, 600, 40)

    expect(() => {
      drawDuoBossHealthBars(ctx, arena.boss1, arena.boss2, 800)
    }).not.toThrow()

    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining("КРИО-ДРОН АЛЬФА"),
      expect.any(Number),
      expect.any(Number)
    )
    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining("КРИО-ДРОН БЕТА"),
      expect.any(Number),
      expect.any(Number)
    )
    expect(ctx.fillText).toHaveBeenCalledWith(
      "⚔️ ДУО-БИТВА",
      expect.any(Number),
      expect.any(Number)
    )
  })

  it("drawDuoBossHealthBars отображает поверженного партнера и статус ярости", () => {
    const ctx = makeMockCtx()
    const arena = buildCryoTandem(800, 600, 40)
    arena.boss2.lastStand = true

    expect(() => {
      drawDuoBossHealthBars(ctx, arena.boss2, null, 800, {
        name: "КРИО-ДРОН АЛЬФА",
        maxHp: 40,
        color: "#38bdf8",
      })
    }).not.toThrow()

    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining("💀 ПОВЕРЖЕН"),
      expect.any(Number),
      expect.any(Number)
    )
    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining("⚡ЯРОСТЬ!"),
      expect.any(Number),
      expect.any(Number)
    )
  })

  it("drawBoss рендерит обоих участников и полоски", () => {
    const ctx = makeMockCtx()
    const arena = buildCryoTandem(800, 600, 40)

    expect(() => {
      drawBoss(ctx, arena.boss1, [], arena.blocks, arena.boss2, {
        w: 800,
        defeatedPartner: null,
      })
    }).not.toThrow()
  })
})
