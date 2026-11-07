/**
 * Система бонусов и полевых событий: периодический спавн блоков сверху,
 * «дрейф» всего поля, выпадение/подбор бонусов. Все решения о последствиях
 * (звук, HUD, монеты) — через узкий PowersWorld.
 */
import type { Effects } from "./effects"
import type { SFX } from "./audio"
import { Physics } from "./physics"
import type {
  Ball,
  Block,
  BossState,
  GameMode,
  PaddleState,
  PaddleShapeKind,
  PowerType,
  PowerUp,
} from "./types"
import { clamp, fitTilt, rand } from "./utils"
import { isBallSpedUp } from "./physics/speed"
import { stepEndlessDensityGovernor } from "./endlessDensity"
import { buildPowerTable } from "./powers/table"
import { applyPower as applyPowerEffect } from "./powers/apply"

/** Хост-интерфейс: состояние движка, которым управляет система бонусов. */
export interface PowersWorld {
  readonly w: number
  readonly h: number
  /** Верхняя неигровая HUD-зона (мировые единицы): спавн/дрейф поля — ниже. */
  readonly blockTop: number
  /** Нижний край видимого HUD в обеих ориентациях — только для спавна блоков. */
  readonly blockSpawnTop: number
  readonly time: number
  readonly paddle: PaddleState
  readonly balls: Ball[]
  readonly blocks: Block[]
  readonly boss: BossState | null
  readonly blocksInitial: number
  /** Текущий режим партии: в кампании жизни выпадают только с минибоссов. */
  readonly mode: GameMode
  powers: PowerUp[]
  spawnTimer: number
  skyDropTimer: number
  wideUntil: number
  slowUntil: number
  fastUntil: number
  shrinkUntil: number
  rocketUntil: number
  fireUntil: number
  frostUntil: number
  sparkUntil: number
  /** Активность проникающего шара «Кинетический клинок», сек. */
  pierceUntil: number
  /** Активность взрывного шара «Плазменный заряд», сек. */
  explosiveUntil: number
  /** Активность увеличенного шара «Гравитационное ядро», сек. */
  bigUntil: number
  magnetUntil: number
  magneticPaddleUntil: number
  laserArmed: boolean
  laserArmedUntil: number
  /** Форма верхней поверхности ракетки (купол/чаша/грань) для зоны ловли. */
  paddleShape(): PaddleShapeKind
  shield: number
  lives: number
  shake: number
  fx: Effects
  sfx: SFX
  addCoins(n: number): void
  /** Начисление опыта биогеля при подборе xp_coin (T-074). */
  gainXp?(amount: number): void
  /** Адаптивное время угрозы в бесконечном режиме (T-078). */
  readonly endlessThreatTime?: number
  /** Базовый шанс выпадения xp_coin из разрушенного блока в бесконечном режиме. */
  readonly xpCoinChance?: number
  /** Радиус дистанционного притяжения монеток биогеля (T-076). */
  readonly biogelMagnetRadius?: number
  /** Коллбэк поимки xp_coin для механики «Золотого Вихря» (T-077). */
  onCatchXpCoin?(): void
  addScore?(n: number, x: number, y: number, color: string, size: number): void
  pushHud(): void
  buffDurationMult?: number
  coinMagnetLevel?: number
  isIronman?(): boolean
  /** Мутатор «Сухой закон»: бонусы не выпадают ниоткуда. */
  powersDisabled?(): boolean
  /** Бонус подобран (нужно испытанию «Охотник за бонусами»). */
  onPowerPicked?(type: PowerType): void
}

export class PowersSystem {
  constructor(private readonly g: PowersWorld) {}

  /** Периодически в верхней зоне появляются новые блоки (в основном одноразовые). */
  periodicSpawn(dt: number) {
    const g = this.g
    if (g.mode === "endless") {
      stepEndlessDensityGovernor(g, dt, g.endlessThreatTime)
      return
    }
    if (g.boss) return
    g.spawnTimer -= dt
    if (g.spawnTimer > 0) return
    g.spawnTimer = rand(16, 22)
    const cap = Math.min(g.blocksInitial + 12, 150)
    if (g.blocks.length >= cap) return
    for (let attempt = 0; attempt < 7; attempt++) {
      const kind = Math.random() < 0.6 ? "circle" : Math.random() < 0.5 ? "eh" : "ev"
      let rx: number
      let ry: number
      if (kind === "circle") {
        rx = ry = rand(14, 24)
      } else if (kind === "eh") {
        rx = rand(24, 44)
        ry = rand(12, 18)
      } else {
        rx = rand(12, 18)
        ry = rand(20, 34)
      }
      const cx = rand(rx + 10, g.w - rx - 10)
      // неигровая HUD-зона сверху: новые блоки появляются только ниже неё
      const lo = g.blockSpawnTop + ry + 6
      const cy = rand(lo, Math.max(lo, g.h * 0.5))
      let overlaps = false
      for (const b of g.blocks) {
        if (Math.abs(b.x - cx) < b.rx + rx + 8 && Math.abs(b.y - cy) < b.ry + ry + 8) {
          overlaps = true
          break
        }
      }
      if (overlaps) continue
      const hroll = Math.random()
      const hp = (hroll < 0.78 ? 1 : hroll < 0.95 ? 2 : 3) as 1 | 2 | 3
      const rot = kind !== "circle" && Math.random() < 0.5 ? fitTilt(rx, ry, 60, 46) : 0
      g.blocks.push({
        x: cx,
        y: cy,
        rx,
        ry,
        rot,
        circle: kind === "circle",
        hp,
        maxHp: hp,
        tier: hp,
        flash: 1,
        seed: rand(0, Math.PI * 2),
        dead: false,
        x0: cx,
        swayAmp: 0,
        swayFreq: 0,
        swayPh: 0,
        bomb: false,
        splits: Math.random() < 0.05,
      })
      g.fx.rings.push({ x: cx, y: cy, r: 4, maxR: 60, color: "rgba(124,245,255,0.7)", t: 0 })
      g.fx.popups.push({
        x: cx,
        y: cy - 20,
        text: "ПОПОЛНЕНИЕ!",
        color: "#7cf5ff",
        t: 0,
        size: 12,
      })
      break
    }
  }

  private pickPowerType(): PowerType {
    const g = this.g
    const table = buildPowerTable({
      boss: g.boss !== null,
      campaign: g.mode === "campaign" || g.mode === "daily",
      fewBlocks: g.blocks.length <= Math.max(5, g.blocksInitial * 0.3),
      // «Замедление» выпадает только когда шар разогнан ≥1.5× номинала
      // (эффект ускорения + перманентный разгон зачистки).
      spedUp: isBallSpedUp({
        slow: g.time < g.slowUntil,
        fast: g.time < g.fastUntil,
        cleared: 1 - g.blocks.length / g.blocksInitial,
      }),
    })
    let sum = 0
    for (const [, w] of table) sum += w
    let roll = Math.random() * sum
    for (const [t, w] of table) {
      roll -= w
      if (roll <= 0) return t
    }
    return "wide"
  }

  dropPower(x: number, y: number) {
    const g = this.g
    if (this.powersBlocked()) return

    // Выпадение энерго-осколков биогеля (XP Coins) в бесконечном режиме (T-074)
    if (g.mode === "endless") {
      const xpChance = g.xpCoinChance ?? 0.25
      if (Math.random() < xpChance) {
        g.powers.push({ x, y, vy: 130, type: "xp_coin", t: 0 })
      }
    }

    if (Math.random() < 0.12) {
      const type = this.pickPowerType()
      const skip =
        (type === "multi" && g.balls.length >= 4) ||
        (type === "life" && g.lives >= 5) ||
        (type === "shield" && g.shield >= 5)
      if (!skip) g.powers.push({ x, y, vy: 150, type, t: 0 })
    }
  }

  /** Периодический «небесный» сброс бонусов с верхней границы поля. */
  periodicPowerDrop(dt: number) {
    const g = this.g
    if (g.boss) return
    g.skyDropTimer -= dt
    if (g.skyDropTimer > 0) return
    g.skyDropTimer = rand(18, 27)
    if (this.powersBlocked()) return
    if (g.powers.length >= 6) return
    const type = this.pickPowerType()
    const x = rand(60, g.w - 60)
    g.powers.push({ x, y: -24, vy: 170, type, t: 0 })
    g.fx.rings.push({ x, y: 20, r: 6, maxR: 90, color: "rgba(234,247,255,0.7)", t: 0 })
    g.fx.popups.push({ x, y: 60, text: "С НЕБА!", color: "#eaf7ff", t: 0, size: 18 })
    g.sfx.power()
  }

  /** Зона ловли бонуса: поверхность ракетки в точке X бонуса ± допуск.
   *  Купол выше грани, чаша — ниже (вогнутая ловит бонус внутри себя). */
  private catchTopY(pw: PowerUp, p: PaddleState): number {
    const rel = clamp((pw.x - p.x) / (p.w / 2), -1, 1)
    return p.y - p.h / 2 - Physics.surfaceAt(p.w / 2, rel, this.g.paddleShape(), p.h)
  }

  updatePowers(dt: number) {
    const g = this.g
    const p = g.paddle
    const magnetLvl = g.coinMagnetLevel ?? 0
    const isPlatformMagnetActive = g.time < g.magnetUntil
    const hasMagnet = magnetLvl > 0 || isPlatformMagnetActive
    for (const pw of g.powers) {
      pw.t += dt
      pw.y += pw.vy * dt
      pw.x += Math.sin(pw.t * 4) * 14 * dt
      // Монетный и платформенный магнит: притягивание бонусов и кристаллов биогеля к ракетке
      if (hasMagnet) {
        const pullPower = isPlatformMagnetActive ? 2.5 : magnetLvl
        const pullDist = isPlatformMagnetActive ? 320 : 260
        const dy = p.y - pw.y
        if (dy > 0 && dy < pullDist && Math.abs(pw.x - p.x) < p.w / 2 + 150) {
          const sign = Math.sign(p.x - pw.x)
          pw.x += sign * Math.min(Math.abs(p.x - pw.x), 110 * pullPower * dt)
        }
      }
      // Дистанционный магнит биогеля (T-076): активное притяжение кристалла к платформе
      const biogelMagnetRadius = g.biogelMagnetRadius ?? 0
      if (pw.type === "xp_coin" && biogelMagnetRadius > 0) {
        const dist = Math.hypot(p.x - pw.x, p.y - pw.y)
        if (dist < biogelMagnetRadius && dist > 1) {
          const pullSpeed = 220 + biogelMagnetRadius * 0.4
          pw.x += ((p.x - pw.x) / dist) * pullSpeed * dt
          pw.y += ((p.y - pw.y) / dist) * pullSpeed * dt
        }
      }
      // Ловля на верхней поверхности: купол поднимает зону над телом ракетки
      const topY = this.catchTopY(pw, p)
      if (
        pw.y > topY - 12 &&
        pw.y < p.y + p.h / 2 + 12 &&
        pw.x > p.x - p.w / 2 - 14 &&
        pw.x < p.x + p.w / 2 + 14
      ) {
        pw.taken = true
        this.g.onPowerPicked?.(pw.type)
        this.applyPower(pw.type)
      }
    }
    g.powers = g.powers.filter((pw) => !pw.taken && pw.y < g.h + 40)
  }

  /** Мутатор «Сухой закон» отключает все источники бонусов. */
  private powersBlocked(): boolean {
    return Boolean(this.g.powersDisabled?.())
  }

  /** Применение эффекта бонуса — см. powers/apply.ts. */
  private applyPower(type: PowerType) {
    applyPowerEffect(this.g, type)
  }
}
