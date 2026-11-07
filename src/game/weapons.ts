/**
 * Система оружия: ракеты по пробелу и лазерный луч, снаряды и взрывы.
 * Урон блокам делегируется физике, урон боссу — хозяину системы.
 */
import type { Effects } from "./effects"
import type { SFX } from "./audio"
import type { HapticPattern } from "./haptics"
import type { Block, BossState, PaddleState, PaddleShapeKind, Projectile } from "./types"
import { Physics } from "./physics"
import { PRISM_REFRACT_DAMAGE } from "./blockKinds"
import { clamp, rand, rotatedExtents } from "./utils"

/** Хост-интерфейс: состояние движка, которым управляет система оружия. */
export interface WeaponsWorld {
  readonly time: number
  readonly paddle: PaddleState
  readonly blocks: Block[]
  readonly boss: BossState | null
  readonly bosses?: readonly BossState[]
  projectiles: Projectile[]
  rocketUntil: number
  weaponCd: number
  laserArmed: boolean
  laserArmedUntil: number
  laserUntil: number
  laserWasOn: boolean
  /** Форма верхней поверхности ракетки: пилоны оружия стоят на ней. */
  paddleShape(): PaddleShapeKind
  shake: number
  flash: number
  fx: Effects
  sfx: SFX
  damageBlock(b: Block, dmg: number): void
  damageBoss(dmg: number, fromWeapon: boolean, target?: BossState): void
  haptic?(pattern: HapticPattern): void
}

export class WeaponsSystem {
  constructor(private readonly g: WeaponsWorld) {}

  /** Немедленно прекращает стрельбу и сбрасывает все эффекты оружия при победе / завершении уровня. */
  stop() {
    const g = this.g
    g.laserUntil = 0
    g.laserArmed = false
    g.laserArmedUntil = 0
    g.laserWasOn = false
    g.rocketUntil = 0
    g.weaponCd = 0
    g.projectiles = []
  }

  tryFire(dt: number, fire: boolean) {
    const g = this.g
    if (g.boss) {
      g.weaponCd = 0
      return
    }
    const rocketOn = g.time < g.rocketUntil
    if (!rocketOn || !fire) {
      g.weaponCd = 0
      return
    }
    g.weaponCd -= dt
    if (g.weaponCd > 0) return
    const p = g.paddle
    // Ракета стартует с пилона оружия: на выпуклой ракетке пилон стоит
    // на поверхности купола под точкой старта, иначе — над плоской гранью.
    g.projectiles.push({
      x: p.x,
      y: p.y - this.pylonHeight(0) - 6,
      vy: -560,
      kind: "rocket",
      r: 7,
      dead: false,
    })
    g.sfx.rocket()
    g.weaponCd = 0.32
    g.fx.burst(p.x, p.y - this.pylonHeight(0), "#ffc94d", 5, 120)
    if (g.projectiles.length > 48) g.projectiles.splice(0, g.projectiles.length - 48)
    p.squash = Math.max(p.squash, 0.35)
  }

  /** Высота пилона оружия над центром ракетки (поверхность формы под точкой px).
   *  Купол — выше грани, чаша — ниже; единая формула Physics.surfaceAt. */
  private pylonHeight(px: number): number {
    const p = this.g.paddle
    const rel = clamp(px / (p.w / 2), -1, 1)
    return p.h / 2 + Physics.surfaceAt(p.w / 2, rel, this.g.paddleShape(), p.h) + 8
  }

  /** Лазер-луч: взводится бонусом, залп по пробелу/клику, импульсы ~2 с. */
  updateLaser(fire: boolean) {
    const g = this.g
    if (g.boss) {
      g.laserArmed = false
      g.laserWasOn = false
      return
    }
    if (g.laserArmed && g.time > g.laserArmedUntil) g.laserArmed = false
    if (g.laserArmed && fire) {
      g.laserArmed = false
      g.laserUntil = g.time + 2
      g.laserWasOn = false
    }
    const active = g.time < g.laserUntil
    const cyc = g.time % 0.3
    const on = active && cyc < 0.17
    if (on && !g.laserWasOn) {
      g.sfx.laser()
      const p = g.paddle
      // Лазерные пилоны стоят на поверхности купола (bump под точкой),
      // иначе — на плоской грани (8px над ней). Высота согласована с рендером.
      this.beamHit(p.x - p.w * 0.36)
      if (this.g.laserUntil > 0) {
        this.beamHit(p.x + p.w * 0.36)
      }
      p.squash = Math.max(p.squash, 0.25)
    }
    g.laserWasOn = on && g.laserUntil > 0
  }

  private beamHit(px: number) {
    const g = this.g
    const pylonY = g.paddle.y - this.pylonHeight(px)
    let best: Block | null = null
    let bestHH = 0
    for (const b of g.blocks) {
      if (b.dead) continue
      const e = rotatedExtents(b.rx, b.ry, b.rot)
      if (Math.abs(b.x - px) > e.hw + 3) continue
      if (b.y + e.hh >= pylonY) continue
      if (!best || b.y > best.y) {
        best = b
        bestHH = e.hh
      }
    }
    if (best) {
      // Минибоссы невосприимчивы к лазеру: урон им наносит только шар.
      if (!best.isMiniboss) g.damageBlock(best, 3)
      g.fx.burst(px, best.y + bestHH, "#7cf5ff", 8, 180)
      g.fx.rings.push({
        x: px,
        y: best.y + bestHH,
        r: 4,
        maxR: 44,
        color: "rgba(124,245,255,0.85)",
        t: 0,
      })
      if (best.sp?.prism) {
        this.refractPrism(best)
      }
      if (
        !g.boss &&
        (!g.bosses || g.bosses.length === 0) &&
        (g.blocks.length === 0 || g.blocks.every((b) => b.dead))
      ) {
        this.stop()
      }
      return
    }
    const bosses = (g.bosses && g.bosses.length > 0 ? g.bosses : g.boss ? [g.boss] : []).filter(
      (b) => b && b.hp > 0
    )
    for (const b of bosses) {
      if (Math.abs(b.x - px) < b.r && b.y + b.r < pylonY) {
        g.damageBoss(2, true, b)
        g.fx.burst(px, b.y + b.r, "#7cf5ff", 8, 180)
        if (!g.boss && (!g.bosses || g.bosses.length === 0)) {
          this.stop()
        }
        break
      }
    }
  }

  private refractPrism(prism: Block) {
    const g = this.g
    const py = prism.y
    const e = rotatedExtents(prism.rx, prism.ry, prism.rot)
    g.fx.burst(prism.x, prism.y, "#e07cf5", 14, 220)
    g.fx.rings.push({
      x: prism.x,
      y: prism.y,
      r: 6,
      maxR: 54,
      color: "rgba(224,124,245,0.85)",
      t: 0,
    })
    for (const b of g.blocks) {
      if (b === prism || b.dead) continue
      const be = rotatedExtents(b.rx, b.ry, b.rot)
      if (Math.abs(b.y - py) <= be.hh + e.hh * 0.6) {
        if (!b.isMiniboss) g.damageBlock(b, PRISM_REFRACT_DAMAGE)
        g.fx.burst(b.x, b.y, "#7cf5ff", 6, 120)
      }
    }
  }

  updateProjectiles(dt: number) {
    const g = this.g
    for (const pr of g.projectiles) {
      pr.y += pr.vy * dt
      if (pr.y < -30) {
        pr.dead = true
        continue
      }
      if (Math.random() < 0.5) {
        g.fx.particles.push({
          x: pr.x + rand(-2, 2),
          y: pr.y + 10,
          vx: rand(-20, 20),
          vy: rand(40, 90),
          life: 0.25,
          maxLife: 0.25,
          size: rand(1.5, 3),
          color: "#ff8a3d",
          grav: 0,
        })
      }
      for (const b of g.blocks) {
        if (b.dead) continue
        const e = rotatedExtents(b.rx, b.ry, b.rot)
        if (Math.abs(pr.x - b.x) < e.hw + pr.r && Math.abs(pr.y - b.y) < e.hh + pr.r) {
          pr.dead = true
          if (pr.kind === "rocket") this.explode(pr.x, pr.y)
          break
        }
      }
      if (!pr.dead && g.boss) {
        if (Math.hypot(pr.x - g.boss.x, pr.y - g.boss.y) < g.boss.r + pr.r + 4) {
          pr.dead = true
          this.explode(pr.x, pr.y)
        }
      }
    }
    g.projectiles = g.projectiles.filter((pr) => !pr.dead)
  }

  explode(x: number, y: number) {
    const g = this.g
    g.haptic?.("heavy")
    g.sfx.explosion()
    g.shake = Math.min(g.shake + 5, 12)
    g.flash = Math.max(g.flash, 0.4)
    g.fx.rings.push({ x, y, r: 12, maxR: 150, color: "rgba(255,138,61,0.85)", t: 0 })
    g.fx.burst(x, y, "#ffc94d", 14, 270)
    g.fx.burst(x, y, "#ff8a3d", 10, 210)
    const R = 90
    for (const b of [...g.blocks]) {
      if (b.dead) continue
      // Минибоссы невосприимчивы к взрывам ракет: урон им наносит только шар.
      if (b.isMiniboss) continue
      if (Math.hypot(b.x - x, b.y - y) < R + Math.max(b.rx, b.ry)) g.damageBlock(b, 3)
    }
    const bosses = (g.bosses && g.bosses.length > 0 ? g.bosses : g.boss ? [g.boss] : []).filter(
      (b) => b && b.hp > 0
    )
    for (const b of bosses) {
      if (Math.hypot(b.x - x, b.y - y) < R + b.r) {
        g.damageBoss(3, true, b)
      }
    }
    if (
      !g.boss &&
      (!g.bosses || g.bosses.length === 0) &&
      (g.blocks.length === 0 || g.blocks.every((b) => b.dead))
    ) {
      this.stop()
    }
  }
}
