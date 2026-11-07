import { TIER } from "../palette"
import { BRITTLE_CHAIN_MAX, SPIN_DEATH_DURATION, SPIN_MAX } from "../blockKinds"
import type { Block } from "../types"
import { clamp, compactInPlace, rand } from "../utils"
import type { PhysicsWorld } from "../physics"

/** Урон огненного ядра: множитель от обычного урона шара. */
export const FIREBALL_DAMAGE_MULT = 3

/** Множитель очков серии: растёт с комбо до ×3. */
export function comboMult(g: PhysicsWorld): number {
  return 1 + Math.min(g.combo, 20) * 0.1
}

function emitBlockShatter(
  g: PhysicsWorld,
  x: number,
  y: number,
  color: string,
  count: number,
  speed: number,
  impactAngle?: number
) {
  if (typeof g.fx.shatter === "function") {
    g.fx.shatter(x, y, color, count, speed, impactAngle)
  } else {
    g.fx.burst(x, y, color, count, speed)
  }
}

/** Урон блоку; при разрушении — очки, эффекты, дроп бонуса, «матрёшка». */
export function damageBlock(
  g: PhysicsWorld,
  b: Block,
  dmg = 1,
  allowBrittle = true,
  impactAngle?: number
) {
  if (b.dead) return
  const comboAtHit = g.combo
  dmg = Number.isFinite(dmg) ? Math.max(0, dmg) : 0
  // Блоки минибосса неразрушаемы: урон идёт в пул HP его существа.
  if (b.isMiniboss) {
    b.flash = 1
    const pan = clamp((b.x / g.w) * 2 - 1, -0.85, 0.85)
    g.sfx.brick(b.tier || 2, pan, g.combo)
    emitBlockShatter(g, b.x, b.y, "#ffc94d", 5, 130, impactAngle)
    g.hitStop = Math.max(g.hitStop, 0.015)
    g.damageMiniboss(dmg, b)
    return
  }
  if (b.sp?.armor !== undefined) {
    b.sp.armor = Number.isFinite(b.sp.armor) ? Math.max(0, b.sp.armor) : 0
  }
  if (b.sp?.armor && b.sp.armor > 0) {
    const absorbed = Math.min(b.sp.armor, dmg)
    b.sp.armor -= absorbed
    dmg -= absorbed
    // Испытание «Взломщик брони»: считаем именно снятые щиты, а не силу удара.
    if (absorbed > 0) g.onArmorBroken?.(absorbed)
    b.flash = 1
    const pan = clamp((b.x / g.w) * 2 - 1, -0.85, 0.85)
    if (dmg <= 0) {
      g.sfx.brick(b.tier, pan, g.combo)
      g.fx.burst(b.x, b.y, "#bfeaff", 6, 140)
      g.hitStop = Math.max(g.hitStop, 0.015)
      g.pushHud()
      return
    }
  }
  const finishingSpin = b.spinDeathT === 0
  if (dmg === 0 && !finishingSpin) return
  if (b.spinDeathT !== undefined && !finishingSpin) return
  const actualDmg = finishingSpin ? Math.max(1, b.hp) : Math.min(b.hp, Math.max(1, dmg))
  if (finishingSpin) {
    b.spinDeathT = undefined
    b.hp = 0
  } else {
    b.hp -= dmg
  }
  b.flash = 1
  g.onBlockDamage?.(actualDmg, b)
  const pan = clamp((b.x / g.w) * 2 - 1, -0.85, 0.85)
  if (b.hp > 0) {
    g.sfx.brick(b.tier, pan, g.combo)
    emitBlockShatter(g, b.x, b.y, TIER[b.tier].base, 6, 140, impactAngle)
    g.combo++
    g.addScore(10 * comboMult(g), b.x, b.y, "#9fd6ea", 12)
    g.hitStop = Math.max(g.hitStop, 0.014 + (b.tier === 3 ? 0.02 : 0))
    g.pushHud()
    return
  }
  if (!finishingSpin && b.sp?.rotVel !== undefined && b.hp <= 0) {
    b.hp = 1
    b.spinDeathT = SPIN_DEATH_DURATION
    if (b.sp.rotVel !== 0) b.sp.rotDir = b.sp.rotVel < 0 ? -1 : 1
    b.sp.rotDir ??= 1
    b.sp.rotVel = b.sp.rotDir * SPIN_MAX
    g.sfx.brick(b.tier, pan, g.combo)
    emitBlockShatter(g, b.x, b.y, TIER[b.tier].base, 6, 140, impactAngle)
    g.hitStop = Math.max(g.hitStop, 0.015)
    g.pushHud()
    return
  }
  if (allowBrittle && b.sp?.brittle) {
    const radius = Number.isFinite(b.sp.brittle.radius) ? Math.max(0, b.sp.brittle.radius) : 0
    const chainDamage = Number.isFinite(b.sp.brittle.damage) ? Math.max(0, b.sp.brittle.damage) : 0
    if (radius > 0 && chainDamage > 0) {
      const candidates: Block[] = []
      for (const other of g.blocks) {
        if (other === b || other.dead || other.isMiniboss) continue
        if (Math.hypot(other.x - b.x, other.y - b.y) > radius) continue
        candidates.push(other)
        if (candidates.length >= BRITTLE_CHAIN_MAX) break
      }
      for (const other of candidates) damageBlock(g, other, chainDamage, false)
      // Цепная детонация состоялась: засчитываем испытание один раз на каскад
      // (рекурсивные звенья идут с allowBrittle = false и хука не достигают).
      if (candidates.length > 0) g.onChainDetonation?.(candidates.length)
    }
  }
  b.dead = true
  g.onBlockDestroyed?.(b.tier)
  // Если уничтожен сегмент щупальца, то уничтожаем все сегменты,
  // которые дальше от туловища (с большим номером tentacleSeg).
  if (b.isTentacle) {
    const tentacleId = b.tentacleId
    const seg = b.tentacleSeg
    if (tentacleId !== undefined && seg !== undefined) {
      for (const other of g.blocks) {
        if (
          other.isTentacle &&
          other.tentacleId === tentacleId &&
          other.tentacleSeg !== undefined &&
          other.tentacleSeg > seg
        ) {
          other.dead = true
        }
      }
    }
  }
  compactInPlace(g.blocks, (x) => !x.dead)
  if (b.bomb && !b.boomQueued) {
    b.boomQueued = true
    g.boomQueue.push({ x: b.x, y: b.y, at: g.time + 0.09 })
  }
  if (b.splits) spawnScatter(g, b)
  g.combo++
  const mult = comboMult(g)
  g.addScore((30 + b.tier * 20) * mult, b.x, b.y, TIER[b.tier].base, 14 + b.tier * 2)
  if (b.frozen) {
    // замороженный блок колется с одного удара: веер ледяных осколков
    g.sfx.iceShatter(pan)
    g.fx.iceShatter(b.x, b.y)
  } else {
    g.sfx.destroy(b.tier, pan, g.combo)
    emitBlockShatter(
      g,
      b.x,
      b.y,
      TIER[b.tier].base,
      12 + b.tier * 4,
      190 + b.tier * 40,
      impactAngle
    )
  }
  g.fx.rings.push({
    x: b.x,
    y: b.y,
    r: 6,
    maxR: 44 + b.tier * 20,
    color: "rgba(234,247,255,0.75)",
    t: 0,
  })
  g.shake = Math.min(g.shake + b.tier, 9)
  g.hitStop = Math.max(g.hitStop, 0.018 + b.tier * 0.012)

  // Ситуативная механика: «Перегрузка комбо / Резонанс» (Combo Overdrive)
  // При серии попаданий >= 6 между соседними блоками проскакивают дуги электрорезонанса
  if (allowBrittle && comboAtHit >= 5) {
    if (comboAtHit === 5 && g.fx?.popups) {
      g.fx.popups.push({
        x: b.x,
        y: b.y - 24,
        text: "РЕЗОНАНС!",
        color: "#00f0ff",
        t: 0,
        size: 20,
      })
    }
    let closest: Block | null = null
    let closestDist = 160
    for (const other of g.blocks) {
      if (other === b || other.dead || other.isMiniboss) continue
      const d = Math.hypot(other.x - b.x, other.y - b.y)
      if (d < closestDist) {
        closestDist = d
        closest = other
      }
    }
    if (closest) {
      if (g.fx?.lightnings) {
        g.fx.lightnings.push({
          x1: b.x,
          y1: b.y,
          x2: closest.x,
          y2: closest.y,
          t: 0,
        })
      }
      g.sfx?.zap?.()
      g.fx?.burst?.(closest.x, closest.y, "#ffe95c", 6, 160)
      damageBlock(g, closest, 1, false)
    }
  }

  // вехи серии
  if (g.combo === 5 || g.combo === 10 || g.combo === 15) {
    const word = g.combo === 5 ? "ГОРЯЧО!" : g.combo === 10 ? "НЕУДЕРЖИМО!" : "БЕЗУМИЕ!"
    g.hitStop = Math.max(g.hitStop, 0.065)
    g.fx.popups.push({
      x: g.w / 2,
      y: g.h * 0.3,
      text: `${word} ×${g.combo}`,
      color: "#ffc94d",
      t: 0,
      size: 30,
    })
    g.fx.rings.push({
      x: g.w / 2,
      y: g.h * 0.3,
      r: 10,
      maxR: 160,
      color: "rgba(255,201,77,0.75)",
      t: 0,
    })
    g.sfx.levelClear()
  }

  // дроп из блока
  g.dropPower(b.x, b.y)

  // монеты
  if (Math.random() < 0.05) {
    g.powers.push({ x: b.x, y: b.y, vy: 150, type: "coin", t: 0 })
  }
  g.pushHud()
}

/** Завершить отложенное разрушение крутящихся блоков после их анимации. */
export function finishSpinDeaths(g: PhysicsWorld) {
  for (let i = g.blocks.length - 1; i >= 0; i--) {
    const block = g.blocks[i]
    if (block.spinDeathT === 0) damageBlock(g, block, 0)
  }
}

/** «Матрёшка»: вокруг разбитого блока рассыпаются 3–10 крупных шаров. */
export function spawnScatter(g: PhysicsWorld, b: Block) {
  if (g.blocks.length > 150) return
  const n = 3 + Math.floor(rand(0, 8))
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.4, 0.4)
    const d = Math.max(b.rx, b.ry) * rand(1.7, 2.4)
    const r = rand(17, 23)
    const cx = clamp(b.x + Math.cos(a) * d, r + 6, g.w - r - 6)
    const cy = clamp(b.y + Math.sin(a) * d, g.blockSpawnTop + r + 6, g.h * 0.72)
    g.blocks.push({
      x: cx,
      y: cy,
      rx: r,
      ry: r,
      rot: 0,
      circle: true,
      hp: 1,
      maxHp: 1,
      tier: 1,
      flash: 1,
      seed: rand(0, Math.PI * 2),
      dead: false,
      x0: cx,
      swayAmp: 0,
      swayFreq: 0,
      swayPh: 0,
      bomb: false,
      splits: false,
    })
  }
  g.fx.popups.push({ x: b.x, y: b.y, text: "РАССЫПЬ!", color: "#5dffb0", t: 0, size: 16 })
  g.fx.rings.push({ x: b.x, y: b.y, r: 8, maxR: 90, color: "rgba(93,255,176,0.7)", t: 0 })
  g.fx.burst(b.x, b.y, "#5dffb0", 10, 200)
}

/** Обновление бомб осьминога: движение и столкновение с ракеткой. */
export function updateBombs(g: PhysicsWorld, dt: number) {
  const p = g.paddle
  for (const b of g.blocks) {
    if (!b.bomb || b.hitsPaddle === undefined) continue
    // Движение бомбы
    b.x += (b.bombVx ?? 0) * dt
    b.y += (b.bombVy ?? 0) * dt
    // Отскок от боковых стен
    if (b.x - b.rx < 0) {
      b.x = b.rx
      b.bombVx = Math.abs(b.bombVx ?? 0)
    }
    if (b.x + b.rx > g.w) {
      b.x = g.w - b.rx
      b.bombVx = -Math.abs(b.bombVx ?? 0)
    }
    // Потеря за нижней границей
    if (b.y > g.h + b.ry * 2) {
      b.dead = true
      continue
    }
    // Столкновение с ракеткой
    const top = p.y - p.h / 2
    if (
      b.y + b.ry >= top &&
      b.y - b.ry <= p.y + p.h / 2 &&
      b.x >= p.x - p.w / 2 - b.rx &&
      b.x <= p.x + p.w / 2 + b.rx
    ) {
      b.dead = true
      // Бомба/молния отнимает жизнь
      g.onBombHitPaddle()
      g.shake = Math.min(g.shake + 8, 14)
      g.flash = 0.6
      if (b.lampreyBolt) {
        // плазменный сгусток миноги: зелёный разряд и искры
        g.sfx.zap()
        g.fx.burst(b.x, b.y, "#c8ff7a", 18, 300)
        g.fx.burst(b.x, b.y, "#9dff5c", 12, 220)
      } else if (b.bolt) {
        // разряд: электрический треск и голубые искры
        g.sfx.zap()
        g.fx.burst(b.x, b.y, "#ffe95c", 16, 280)
        g.fx.burst(b.x, b.y, "#7cf5ff", 10, 200)
      } else {
        g.sfx.explosion()
        g.fx.burst(b.x, b.y, "#ff6a5c", 20, 300)
        g.fx.burst(b.x, b.y, "#ffc94d", 12, 200)
      }
    }
  }
  compactInPlace(g.blocks, (x) => !x.dead)
}
