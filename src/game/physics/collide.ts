import type { Ball, Block, PaddleShapeKind } from "../types"
import { clamp } from "../utils"
import { BLOCK_MAGNET_STEER_RATE } from "../blockKinds"
import type { PhysicsWorld } from "../physics"

import { convexBump, surfaceAt } from "./shapes"
import { FIREBALL_DAMAGE_MULT, damageBlock } from "./destruction"
import { freezeCluster } from "./frost"
import { queueSparkChain, sparkChainTargets } from "./spark"
import { onBallHitSpecial } from "./special"

/**
 * Сколько блоков «Кинетический клинок» пробивает за один проход.
 * Проход — отрезок между двумя отскоками: счётчик `Ball.pierceLeft`
 * обнуляется при отскоке от ракетки, стены, блока, минибосса и босса.
 */
export const PIERCE_BLOCKS_PER_PASS = 3

/**
 * Радиус взрывной волны «Плазменного заряда».
 */
export const EXPLOSIVE_BALL_RADIUS = 72

/**
 * Лимит целей, поражаемых взрывной волной за один взрыв.
 */
export const EXPLOSIVE_BALL_MAX_TARGETS = 8

/**
 * Урон взрывной волны по соседним блокам.
 */
export const EXPLOSIVE_BALL_DAMAGE = 1

/**
 * Лимит сквозных пробитий клинком при активной синергии «Кинетический Снайпер».
 */
export const PIERCE_SNIPER_BLOCKS_PER_PASS = 6

/**
 * Радиус взрыва при активной синергии «Цепной Резонанс».
 */
export const CHAIN_RESONANCE_RADIUS = 108

/**
 * Лимит целей взрыва при активной синергии «Цепной Резонанс».
 */
export const CHAIN_RESONANCE_MAX_TARGETS = 14

/**
 * Урон взрывной волны при активной синергии «Цепной Резонанс».
 */
export const CHAIN_RESONANCE_DAMAGE = 2

/**
 * Радиус взрыва при активной синергии «Сверхновая».
 */
export const SUPERNOVA_RADIUS = 96

/**
 * Лимит целей взрыва при активной синергии «Сверхновая».
 */
export const SUPERNOVA_MAX_TARGETS = 12

/**
 * Урон взрывной волны при активной синергии «Сверхновая».
 */
export const SUPERNOVA_DAMAGE = 3

/**
 * Радиус взрыва при сверх-эволюции «Сверхновая Бездны» (T-077).
 */
export const VOID_SUPERNOVA_RADIUS = 135

/**
 * Лимит целей взрыва при сверх-эволюции «Сверхновая Бездны» (T-077).
 */
export const VOID_SUPERNOVA_MAX_TARGETS = 16

/**
 * Радиус парового взрыва при синергии «Термический Шок».
 */
export const THERMAL_SHOCK_STEAM_RADIUS = 80

/**
 * Лимит целей парового взрыва «Термический Шок».
 */
export const THERMAL_SHOCK_STEAM_MAX_TARGETS = 8

/**
 * Урон парового взрыва при синергии «Термический Шок».
 */
export const THERMAL_SHOCK_STEAM_DAMAGE = 2

/**
 * Радиус огненного следа при синергии «Термокопьё».
 */
export const THERMAL_LANCE_RADIUS = 40

/**
 * Лимит целей огненного следа при синергии «Термокопьё».
 */
export const THERMAL_LANCE_MAX_TARGETS = 8

/**
 * Урон огненного следа при синергии «Термокопьё».
 */
export const THERMAL_LANCE_DAMAGE = 1

/**
 * Длительность огненного следа при синергии «Термокопьё», сек.
 */
export const THERMAL_LANCE_DURATION = 1.5

/**
 * Множитель вертикальной составляющей отскока при мутаторе «Вязкая бездна»
 * (`low_bounce`): шар летит ниже, и его чаще приходится ловить сэйвом.
 */
export const LOW_BOUNCE_VY_MULT = 0.8

/**
 * Ослабляет вертикальный импульс отскока при мутаторе «Вязкая бездна».
 * Сохраняет знак и не даёт шару «залипнуть» в горизонтали: если после
 * ослабления вертикальная скорость почти исчезла, возвращает исходную —
 * иначе шар начинает ползти вдоль плоскости и уровень ломается.
 */
export function dampBounceVy(
  world: { lowBounceActive?(): boolean },
  vy: number,
  minVy = 40
): number {
  if (!world.lowBounceActive?.()) return vy
  const damped = vy * LOW_BOUNCE_VY_MULT
  return Math.abs(damped) < minVy ? vy : damped
}

/** Ситуативная механика: «Критический сэйв» (Clutch Rebound).
 *  Активируется при отскоке шара от самого края платформы (|rel| >= 0.78),
 *  либо в опасной ситуации при 1 жизни (|rel| >= 0.70), либо гарантированно
 *  при активной синергии «Абсолютный Бастион».
 *  Даёт стоп-кадр, мощный взрыв и заряжает шар удвоенным уроном на 2 попадания.
 */
export function applyClutchRebound(g: PhysicsWorld, ball: Ball, rel: number, paddlePan: number) {
  const isBulwark = Boolean(g.isAbsoluteBulwarkActive?.())
  const isEdge = Math.abs(rel) >= 0.78
  const isLowLives = (g.lives ?? 3) <= 1
  const isHighDanger = isBulwark || (isLowLives ? Math.abs(rel) >= 0.7 : isEdge)
  const now = g.time
  const lastClutch = g.lastClutchTime ?? -999
  if (isBulwark || (isHighDanger && now - lastClutch >= 2.5)) {
    if (g.lastClutchTime !== undefined) g.lastClutchTime = now
    ball.clutchHits = 2
    g.hitStop = Math.max(g.hitStop, isBulwark ? 0.05 : 0.08)
    g.shake = Math.min(g.shake + (isBulwark ? 2 : 3.5), 7)
    g.sfx.paddle(1, paddlePan)
    g.sfx.power()
    const color = isBulwark ? "#10b981" : "#ffd700"
    g.fx.burst(ball.x, ball.y, color, 14, 220)
    g.fx.rings.push({
      x: ball.x,
      y: ball.y,
      r: 8,
      maxR: 85,
      color: isBulwark ? "rgba(16, 185, 129, 0.85)" : "rgba(255, 215, 0, 0.85)",
      t: 0,
    })
    g.fx.popups.push({
      x: ball.x,
      y: ball.y - 28,
      text: isBulwark ? "БАСТИОН: СЭЙВ ×2! 🛡️" : "КРИТИЧЕСКИЙ СЭЙВ! ×2",
      color,
      t: 0,
      size: 18,
    })
    g.haptic?.("save")
    g.onClutchSave?.()
  }
}

/** Множитель импульса скорости шара при заряженном отскоке (+18%, T-060). */
export const CHARGED_BOUNCE_SPEED_MULT = 1.18

/**
 * Применение заряженного отскока ракетки: +18% скорости вдоль вектора отскока,
 * микро-пауза, вспышка, кольцо и всплывающий текст (T-060).
 */
export function applyChargedBounce(g: PhysicsWorld, ball: Ball, paddlePan: number): boolean {
  if (!g.chargedBounceActive?.()) return false
  ball.speed = Math.min(ball.speed * CHARGED_BOUNCE_SPEED_MULT, 1200)
  ball.vx *= CHARGED_BOUNCE_SPEED_MULT
  ball.vy *= CHARGED_BOUNCE_SPEED_MULT
  g.hitStop = Math.max(g.hitStop, 0.04)
  g.shake = Math.min(g.shake + 2, 6)
  g.sfx.paddle(1, paddlePan)
  g.fx.burst(ball.x, ball.y, "#ffe600", 12, 200)
  g.fx.rings.push({
    x: ball.x,
    y: ball.y,
    r: 10,
    maxR: 70,
    color: "rgba(255, 230, 0, 0.8)",
    t: 0,
  })
  g.fx.popups.push({
    x: ball.x,
    y: ball.y - 28,
    text: "ЗАРЯД! +18% ⚡",
    color: "#ffe600",
    t: 0,
    size: 18,
  })
  g.haptic?.("medium")
  g.onChargedBounce?.()
  g.consumeChargedBounce?.()
  return true
}

/** Отскок от ракетки: угол зависит от точки попадания и её скорости; магнит — прилипание. */
export function collidePaddle(g: PhysicsWorld, ball: Ball) {
  const p = g.paddle
  const rot = p.rot ?? 0
  // Трансформируем координаты шара в локальную систему ракетки (с учётом поворота)
  const dx = ball.x - p.x
  const dy = ball.y - p.y
  const cs = Math.cos(-rot)
  const sn = Math.sin(-rot)
  const lx = dx * cs - dy * sn
  const ly = dx * sn + dy * cs
  // Форма (купол/чаша) выходит за плоскую грань — расширяем зону проверки
  const shape = g.paddleShape()
  const bump = shape === "flat" ? 0 : convexBump(p.w / 2)
  const halfW = p.w / 2 + ball.r
  const halfH = p.h / 2 + ball.r + bump
  // Проверяем коллизию в локальных координатах
  if (Math.abs(lx) > halfW || Math.abs(ly) > halfH) return
  // Cooldown после предыдущего отскока: шар не должен повторно задевать
  // ракетку на следующих субшагах (особенно при её вращении по удержанию).
  if (ball.sinceHit < 0.05) return
  // Шар должен двигаться вниз (в локальных координатах)
  const lvy = ball.vx * sn + ball.vy * cs
  if (lvy <= 0) return
  const rel = clamp(lx / (p.w / 2), -1, 1)
  const paddlePan = clamp((ball.x / g.w) * 2 - 1, -0.85, 0.85)
  // магнит: шар прилипает вместо отскока
  if ((g.magnetActive() || g.magneticPaddleActive()) && !ball.stuck) {
    ball.stuck = true
    ball.stuckOffset = clamp(lx, -p.w / 2 + ball.r, p.w / 2 - ball.r)
    ball.vx = 0
    ball.vy = 0
    ball.squash = 1
    ball.sinceHit = 0
    g.sfx.paddle(Math.abs(rel), paddlePan)
    g.fx.burst(ball.x, p.y + ly - ball.r, "#4dff9e", 8, 140)
    return
  }
  // Купол (∪/∩): мяч отражается по нормали поверхности формы в точке
  // попадания. Купол «convex» разводит мяч к краям, чаша «concave»
  // сводит к центру — всё через единую формулу surfaceAt.
  if (shape !== "flat") {
    // Точная проверка: если шар ещё над поверхностью в этой точке —
    // контакта нет (грубая AABB-зона шире фактической поверхности).
    const ySurf = p.y - p.h / 2 - surfaceAt(p.w / 2, rel, shape, p.h)
    if (ball.y + ball.r < ySurf) return
    collidePaddleShape(g, ball, rel, shape)
    return
  }
  // Поворотный эффект (ЛКМ/ПКМ) меняет наклон ракетки — отскок зеркальный
  // по нормали ракетки, без арканоидного «искажения» (угол и так задаётся
  // наклоном). Арканоидная механика — только на не-повёрнутой ракетке.
  const nx = Math.sin(rot)
  const ny = -Math.cos(rot)
  if (g.paddleRotatable()) {
    const dot = ball.vx * nx + ball.vy * ny
    const rvx = ball.vx - 2 * dot * nx
    let rvy = ball.vy - 2 * dot * ny
    // Страховка: отскок не должен отправлять мяч вниз
    if (rvy > 0) rvy = -rvy
    ball.vx = rvx
    ball.vy = dampBounceVy(g, rvy)
  } else {
    // Классический арканоидный отскок (как в изначальной версии): угол зависит
    // от точки попадания (rel·1.05 рад ≈ ±60°) и от скорости движения ракетки —
    // «искажение» траектории в зависимости от места отскока.
    const ang = -Math.PI / 2 + rot + rel * 1.05 + clamp(p.vx * 0.0004, -0.3, 0.3)
    const sp = Math.hypot(ball.vx, ball.vy) || ball.speed
    ball.vx = Math.cos(ang) * sp
    ball.vy = dampBounceVy(g, Math.sin(ang) * sp)
    // Страховка: отскок не должен отправлять мяч вниз (при сильном наклоне)
    if (ball.vy > 0) {
      const s2 = Math.hypot(ball.vx, ball.vy) || 1
      ball.vy = -ball.vy
      const vxs = Math.sqrt(Math.max(s2 * s2 - ball.vy * ball.vy, 0))
      ball.vx = Math.sign(ball.vx || 1) * vxs
    }
  }
  // Корректируем позицию шара: выталкиваем вдоль нормали ракетки
  const pen = halfH + ball.r - Math.abs(ly) // глубина проникновения
  if (pen > 0) {
    ball.x = ball.x + nx * pen
    ball.y = ball.y + ny * pen
  }
  ball.squash = 1
  ball.sinceHit = 0
  p.squash = 1
  // отскок от ракетки закрывает текущий проход клинка
  ball.pierceLeft = undefined
  g.resetBossCleanHits?.()
  const relicMult = g.relicCombo ? 0.5 : 0
  const keepMult = Math.max(
    relicMult,
    g.comboMasterLevel ? (g.comboMasterLevel >= 2 ? 0.7 : 0.35) : 0
  )
  g.combo = Math.floor(g.combo * keepMult)
  if (Math.abs(rel) > 0.65) g.hitStop = Math.max(g.hitStop, 0.015)
  applyClutchRebound(g, ball, rel, paddlePan)
  applyChargedBounce(g, ball, paddlePan)
  g.sfx.paddle(Math.abs(rel), paddlePan)
  g.fx.burst(ball.x, ball.y - ball.r, "#7cf5ff", 6, 130)
  g.onPaddleBounce?.()
  g.pushHud()
}
/** Отскок от изогнутой поверхности ракетки (купол или чаша). Поверхность —
 *  парабола y(rel) = yTop - sign·bump·(1-rel²), sign = +1 купол / -1 чаша.
 *  Нормаль из наклона: dy/dx = -sign·2·bump·rel / halfW. Купол разводит мяч
 *  от центра к краям, чаша сводит к центру — единая формула surfaceAt. */
export function collidePaddleShape(
  g: PhysicsWorld,
  ball: Ball,
  rel: number,
  kind: PaddleShapeKind
) {
  const p = g.paddle
  const halfW = p.w / 2
  // Обе формы — ленты постоянной толщины с одинаковой глубиной (convexBump).
  const bump = convexBump(halfW)
  const sign = kind === "concave" ? -1 : 1
  // Наклон поверхности: f'(x) = sign·2·bump·rel / halfW (нормаль вверх).
  // Для convex (sign=+1) rel>0 → наклон вниз к краю, нормаль наружу вправо-
  // вверх; для concave — зеркально (к центру).
  const slope = (sign * 2 * bump * rel) / halfW
  const len = Math.hypot(slope, 1)
  const nx = slope / len
  const ny = -1 / len
  // Отражение: v' = v - 2(v·n)n
  const dot = ball.vx * nx + ball.vy * ny
  const rvx = ball.vx - 2 * dot * nx
  let rvy = ball.vy - 2 * dot * ny
  // Страховка: поверхность всегда отбрасывает мяч вверх
  if (rvy > 0) rvy = -rvy
  ball.vx = rvx
  ball.vy = dampBounceVy(g, rvy)
  // Скорость не должна упасть ниже нормы (плоский удар в вершину формы)
  const sp = Math.hypot(ball.vx, ball.vy)
  const minSpeed = ball.speed * 0.8
  if (sp < minSpeed) {
    const scale = minSpeed / (sp || 1)
    ball.vx *= scale
    ball.vy *= scale
  }
  // Выталкивание на поверхность формы в точке попадания
  const ySurf = p.y - p.h / 2 - surfaceAt(halfW, rel, kind, p.h)
  if (ball.y > ySurf - ball.r) ball.y = ySurf - ball.r
  ball.squash = 1
  ball.sinceHit = 0
  p.squash = 1
  g.resetBossCleanHits?.()
  const relicMult = g.relicCombo ? 0.5 : 0
  const keepMult = Math.max(
    relicMult,
    g.comboMasterLevel ? (g.comboMasterLevel >= 2 ? 0.7 : 0.35) : 0
  )
  g.combo = Math.floor(g.combo * keepMult)
  if (Math.abs(rel) > 0.65) g.hitStop = Math.max(g.hitStop, 0.015)
  const paddlePan = clamp((ball.x / g.w) * 2 - 1, -0.85, 0.85)
  applyClutchRebound(g, ball, rel, paddlePan)
  applyChargedBounce(g, ball, paddlePan)
  g.sfx.paddle(Math.abs(rel), paddlePan)
  g.onPaddleBounce?.()
  g.pushHud()
}
export function collideBlocks(g: PhysicsWorld, ball: Ball) {
  const fire = g.fireActive()
  for (const b of g.blocks) {
    if (b.dead) continue
    /* Снаряд босса без босса — «сирота»: двигать его больше некому, а рисует
       такие блоки только рендер босса. Коллайдер при этом настоящий, поэтому
       шар бился о невидимые точки арены. Такой блок не должен ни отражать
       шар, ни получать урон. */
    if (b.bomb && !g.boss) continue
    if (b.sp?.phase && !isBlockPhaseActive(b, g.time)) continue
    // Порталы на кулдауне после телепорта полностью прозрачны для шара:
    // не отражают его и не получают урон обычным/огненным попаданием.
    if (b.sp?.portalId !== undefined && (b.sp.portalCd ?? 0) > 0) continue
    const dx = ball.x - b.x
    const dy = ball.y - b.y
    const cs = Math.cos(b.rot)
    const sn = Math.sin(b.rot)
    const lx = dx * cs + dy * sn
    const ly = -dx * sn + dy * cs
    const isBox = b.shape === "rect" || b.shape === "round_rect"
    let wnx = 0
    let wny = 0
    const ex = b.rx + ball.r

    if (isBox) {
      const cr = b.shape === "round_rect" ? Math.min(12, b.rx * 0.5, b.ry * 0.5) : 0
      const hx = Math.max(0, b.rx - cr)
      const hy = Math.max(0, b.ry - cr)
      const cx = Math.max(-hx, Math.min(hx, lx))
      const cy = Math.max(-hy, Math.min(hy, ly))
      const cdx = lx - cx
      const cdy = ly - cy
      const distSq = cdx * cdx + cdy * cdy
      const effR = cr + ball.r
      if (distSq > effR * effR) continue

      let nx = 0
      let ny = 0
      let plx = 0
      let ply = 0
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq)
        nx = cdx / dist
        ny = cdy / dist
        plx = cx + nx * effR
        ply = cy + ny * effR
      } else {
        const dRight = hx - lx
        const dLeft = lx + hx
        const dTop = hy - ly
        const dBottom = ly + hy
        const minDist = Math.min(dRight, dLeft, dTop, dBottom)
        if (minDist === dRight) {
          nx = 1
          ny = 0
          plx = hx + effR
          ply = ly
        } else if (minDist === dLeft) {
          nx = -1
          ny = 0
          plx = -hx - effR
          ply = ly
        } else if (minDist === dTop) {
          nx = 0
          ny = 1
          plx = lx
          ply = hy + effR
        } else {
          nx = 0
          ny = -1
          plx = lx
          ply = -hy - effR
        }
      }
      wnx = nx * cs - ny * sn
      wny = nx * sn + ny * cs
      ball.x = b.x + plx * cs - ply * sn + wnx * 0.8
      ball.y = b.y + plx * sn + ply * cs + wny * 0.8
    } else {
      const ey = b.ry + ball.r
      const q = (lx * lx) / (ex * ex) + (ly * ly) / (ey * ey)
      if (q > 1) continue

      let nx = lx / (ex * ex)
      let ny = ly / (ey * ey)
      const nl = Math.hypot(nx, ny) || 1
      nx /= nl
      ny /= nl
      wnx = nx * cs - ny * sn
      wny = nx * sn + ny * cs
      const sc = 1 / Math.sqrt(Math.max(q, 1e-6))
      const plx = lx * sc
      const ply = ly * sc
      ball.x = b.x + plx * cs - ply * sn + wnx * 0.8
      ball.y = b.y + plx * sn + ply * cs + wny * 0.8
    }
    ball.sinceHit = 0
    // специальный блок (§6): пружина/вата/вращение/телепорт. Телепорт
    // поглощает контакт целиком (без отражения и урона от шара).
    if (onBallHitSpecial(g, b, ball, lx, ly, ex)) return
    const blockPan = clamp((b.x / g.w) * 2 - 1, -0.85, 0.85)
    if (fire && !b.isMiniboss && !(g.frostActive() && !b.frozen)) {
      // обычные блоки огонь прожигает насквозь (без отскока)
      const wasFrozen = Boolean(b.frozen)
      g.sfx.burn(blockPan)
      damageBlock(
        g,
        b,
        g.debugBallDamage * FIREBALL_DAMAGE_MULT,
        true,
        Math.atan2(ball.vy, ball.vx)
      )
      if (wasFrozen || Boolean(g.isThermalShockActive?.())) {
        applyThermalShockSteamAoE(g, b)
      }
      if (g.isThermalLanceActive?.()) {
        applyThermalLanceAoE(g, b)
      }
      continue
    }
    // морозный мяч: живой блок и соседи замораживаются вместо урона,
    // мяч просто отскакивает — раскол произойдёт от следующего удара
    if (g.frostActive() && !b.frozen && !b.isMiniboss && !b.bomb) {
      const frozen = freezeCluster(g.blocks, b)
      if (frozen.length > 0) {
        g.sfx.freeze(blockPan)
        g.fx.burst(b.x, b.y, "#bfeaff", 10, 140)
        g.fx.rings.push({
          x: b.x,
          y: b.y,
          r: 8,
          maxR: 86,
          color: "rgba(124,214,255,0.8)",
          t: 0,
        })
      }
      const fdot = ball.vx * wnx + ball.vy * wny
      if (fdot < 0) {
        ball.vx -= 2 * fdot * wnx
        ball.vy -= 2 * fdot * wny
      }
      ball.squash = 1
      return
    }
    /* Кинетический клинок: пробивает до PIERCE_BLOCKS_PER_PASS блоков за
       проход, нанося каждому обычный урон. Лимит живёт в шаре и обнуляется на
       каждом отскоке (ракетка, стена, минибосс, босс), поэтому шар награждает
       за точный угол, а не за подбор. Огонь и мороз приоритетнее: они
       обработаны выше, и до этой ветви дело доходит только когда они не
       сработали. */
    if (g.pierceActive() && !b.isMiniboss && !b.bomb) {
      const isSniper = Boolean(g.isSniperActive?.())
      const maxPierce = isSniper ? PIERCE_SNIPER_BLOCKS_PER_PASS : PIERCE_BLOCKS_PER_PASS
      const left = ball.pierceLeft ?? maxPierce
      if (left > 0) {
        ball.pierceLeft = left - 1
        const dmg = isSniper ? Math.ceil(g.debugBallDamage * 1.5) : g.debugBallDamage
        damageBlock(g, b, dmg, true, Math.atan2(ball.vy, ball.vx))
        if (isSniper) {
          g.fx.burst(b.x, b.y, "#00f5d4", 8, 160)
        }
        if (g.isThermalLanceActive?.()) {
          applyThermalLanceAoE(g, b)
        }
        if (g.isThunderBladeActive?.()) {
          applyThunderBladeAoE(g, b)
        }
        continue
      }
    }
    // блоки минибоссов (и любые — у обычного шара) отскакивают: «прожигание»
    // насквозь превращало минибосса в машинку урона; огонь бьёт ×3 от обычного
    const dot = ball.vx * wnx + ball.vy * wny
    if (dot < 0) {
      ball.vx -= 2 * dot * wnx
      ball.vy -= 2 * dot * wny
    }
    // любой отскок от блока закрывает текущий проход клинка
    ball.pierceLeft = undefined
    const impactAngle = Math.atan2(wny, wnx)
    const isJuggernaut = Boolean(g.isJuggernautActive?.())
    let dmg = g.debugBallDamage * (fire ? FIREBALL_DAMAGE_MULT : 1)
    if (isJuggernaut) {
      dmg += 1
      g.shake = Math.min(g.shake + 2, 6)
      g.fx.burst(b.x, b.y, "#c084fc", 10, 180)
      g.fx.rings.push({
        x: b.x,
        y: b.y,
        r: 6,
        maxR: 52,
        color: "rgba(192, 132, 252, 0.8)",
        t: 0,
      })
    }
    if (ball.clutchHits && ball.clutchHits > 0) {
      ball.clutchHits--
      dmg *= 2
      g.fx.burst(b.x, b.y, "#ffd700", 12, 200)
      g.fx.rings.push({
        x: b.x,
        y: b.y,
        r: 6,
        maxR: 44,
        color: "rgba(255, 215, 0, 0.85)",
        t: 0,
      })
    }
    damageBlock(g, b, dmg, true, impactAngle)
    if (b.isClaw) {
      const spd = Math.hypot(ball.vx, ball.vy)
      const targetSpd = clamp(spd * 1.15, 600, 1150)
      const scale = targetSpd / (spd || 1)
      ball.vx *= scale
      ball.vy *= scale
      g.fx.burst(b.x, b.y, "#ff9900", 8, 160)
    }
    // электрошар: обычный урон уже нанесён, искры цепочкой перескакивают
    // по соседним блокам (звенья бьют по расписанию из очереди); сам блок
    // удара исключён — свой урон он уже получил
    if (g.sparkActive()) {
      const isRailgun = Boolean(g.isStaticRailgunActive?.())
      const cascadeLevel = g.electricCascadeLevel?.() ?? 0
      const maxTargets = isRailgun ? 8 : cascadeLevel > 0 ? 1 + cascadeLevel : undefined
      const radius = isRailgun ? 250 : cascadeLevel > 0 ? 115 : undefined

      queueSparkChain(
        g.sparkQueue,
        sparkChainTargets(g.blocks, b, { exclude: b, max: maxTargets, radius }),
        b,
        g.time
      )
    }
    if (g.explosiveActive()) {
      applyExplosiveBallAoE(
        g,
        b,
        Boolean(g.isChainResonanceActive?.()),
        Boolean(g.isSupernovaActive?.()),
        Boolean(g.isCryoPlasmaActive?.()),
        Boolean(g.isVoidSupernovaActive?.()),
        g.explosivePayloadLevel?.() ?? 0
      )
    }
    return
  }
}

/** Фаза определяется абсолютным временем, без накопления таймерной ошибки. */
export function isBlockPhaseActive(b: Block, time: number): boolean {
  const phase = b.sp?.phase
  if (!phase) return true
  if (!Number.isFinite(phase.period) || phase.period <= 0) return true
  if (!Number.isFinite(phase.active) || !Number.isFinite(phase.offset)) return true
  const active = clamp(phase.active, 0, 1)
  const position = (((time + phase.offset) % phase.period) + phase.period) % phase.period
  return position < phase.period * active
}

/**
 * Паровой взрыв синергии «Термический Шок»:
 * Срабатывает при контакте огненного шара с замороженным блоком или при одновременной
 * активности огня и мороза. Высвобождает перегретый пар радиусом 80 px на урон 2.
 */
export function applyThermalShockSteamAoE(g: PhysicsWorld, source: Block) {
  const pan = clamp((source.x / g.w) * 2 - 1, -0.85, 0.85)
  g.sfx.burn(pan)
  g.fx.burst(source.x, source.y, "#06b6d4", 16, 200)
  g.fx.burst(source.x, source.y, "#ffffff", 12, 160)
  g.fx.rings.push({
    x: source.x,
    y: source.y,
    r: 6,
    maxR: THERMAL_SHOCK_STEAM_RADIUS,
    color: "rgba(6, 182, 212, 0.85)",
    t: 0,
  })
  g.fx.rings.push({
    x: source.x,
    y: source.y,
    r: 4,
    maxR: THERMAL_SHOCK_STEAM_RADIUS * 0.75,
    color: "rgba(255, 255, 255, 0.9)",
    t: 0,
  })

  const candidates: Block[] = []
  for (const other of g.blocks) {
    if (other === source || other.dead || other.isMiniboss || other.bomb) continue
    if (other.sp?.phase && !isBlockPhaseActive(other, g.time)) continue
    if (Math.hypot(other.x - source.x, other.y - source.y) > THERMAL_SHOCK_STEAM_RADIUS) continue
    candidates.push(other)
    if (candidates.length >= THERMAL_SHOCK_STEAM_MAX_TARGETS) break
  }

  for (const other of candidates) {
    if (!other.dead) {
      damageBlock(g, other, THERMAL_SHOCK_STEAM_DAMAGE, true)
    }
  }
}

/**
 * Огненный термический след синергии «Термокопьё»:
 * Срабатывает при пробивании блоков огненным проникающим шаром.
 * Наносит урон 1 в радиусе 40 px и создаёт термические кольца и искры.
 */
export function applyThermalLanceAoE(g: PhysicsWorld, source: Block) {
  const pan = clamp((source.x / g.w) * 2 - 1, -0.85, 0.85)
  g.sfx.burn(pan)
  g.fx.burst(source.x, source.y, "#ff5722", 12, 170)
  g.fx.burst(source.x, source.y, "#ffc107", 8, 120)
  g.fx.rings.push({
    x: source.x,
    y: source.y,
    r: 4,
    maxR: THERMAL_LANCE_RADIUS,
    color: "rgba(255, 87, 34, 0.9)",
    t: 0,
  })
  g.fx.rings.push({
    x: source.x,
    y: source.y,
    r: 2,
    maxR: THERMAL_LANCE_RADIUS * 0.7,
    color: "rgba(255, 193, 7, 0.85)",
    t: 0,
  })

  const candidates: Block[] = []
  for (const other of g.blocks) {
    if (other === source || other.dead || other.isMiniboss || other.bomb) continue
    if (other.sp?.phase && !isBlockPhaseActive(other, g.time)) continue
    if (Math.hypot(other.x - source.x, other.y - source.y) > THERMAL_LANCE_RADIUS) continue
    candidates.push(other)
    if (candidates.length >= THERMAL_LANCE_MAX_TARGETS) break
  }

  for (const other of candidates) {
    if (!other.dead) {
      damageBlock(g, other, THERMAL_LANCE_DAMAGE, true)
    }
  }
}

/**
 * Веер молний синергии «Громовой Клин»:
 * Срабатывает при пробивании блока кинетическим клинком при активном электрошаре / ауре.
 * Поражает до 2 ближайших живых блоков цепной молнией (T-067).
 */
export function applyThunderBladeAoE(g: PhysicsWorld, source: Block) {
  const pan = clamp((source.x / g.w) * 2 - 1, -0.85, 0.85)
  g.sfx.zap(pan)
  g.fx.burst(source.x, source.y, "#eab308", 8, 170)
  g.fx.burst(source.x, source.y, "#ffffff", 4, 120)
  const targets = sparkChainTargets(g.blocks, source, { max: 2, radius: 110, exclude: source })
  if (targets.length > 0) {
    queueSparkChain(g.sparkQueue, targets, source, g.time)
  }
}

/**
 * Взрывная волна «Плазменного заряда»: подрывает соседей в радиусе 72 на урон 1.
 * При мутации «Разрывной заряд» радиус и урон масштабируются с уровнем.
 * При активной синергии «Цепной Резонанс» радиус расширяется до 108 px,
 * урон удваивается до 2, лимит целей вырастает до 14, а цепные блоки детонируют.
 * При активной синергии «Сверхновая» радиус 96 px, урон 3 по 12 целям с магма-взрывом.
 * При активной синергии «Крио-плазма» задетые блоки замораживаются.
 * При сверх-эволюции «Сверхновая Бездны» радиус 135 px, лимит 16 целей и урон ×3.
 */
export function applyExplosiveBallAoE(
  g: PhysicsWorld,
  source: Block,
  isChainResonance = false,
  isSupernova = false,
  isCryoPlasma = false,
  isVoidSupernova = false,
  payloadLevel = 0
) {
  let radius = EXPLOSIVE_BALL_RADIUS
  let maxTargets = EXPLOSIVE_BALL_MAX_TARGETS
  let damage = EXPLOSIVE_BALL_DAMAGE
  let burstColor = "#ff8a3d"
  let ringColor = "rgba(255, 122, 54, 0.85)"

  if (payloadLevel > 0) {
    radius = 40 + payloadLevel * 15
    maxTargets = 4 + payloadLevel * 2
    damage = payloadLevel >= 3 ? 2 : 1
    burstColor = "#f97316"
    ringColor = "rgba(249, 115, 22, 0.85)"
  }

  if (isChainResonance) {
    radius = Math.max(radius, CHAIN_RESONANCE_RADIUS)
    maxTargets = Math.max(maxTargets, CHAIN_RESONANCE_MAX_TARGETS)
    damage = Math.max(damage, CHAIN_RESONANCE_DAMAGE)
    burstColor = "#ffaa00"
    ringColor = "rgba(255, 170, 0, 0.95)"
  }

  if (isSupernova) {
    radius = Math.max(radius, SUPERNOVA_RADIUS)
    maxTargets = Math.max(maxTargets, SUPERNOVA_MAX_TARGETS)
    damage = Math.max(damage, SUPERNOVA_DAMAGE)
    burstColor = "#ef4444"
    ringColor = "rgba(239, 68, 68, 0.95)"
  }

  if (isCryoPlasma) {
    burstColor = "#38bdf8"
    ringColor = "rgba(56, 189, 248, 0.9)"
  }

  if (isVoidSupernova) {
    radius = VOID_SUPERNOVA_RADIUS
    maxTargets = VOID_SUPERNOVA_MAX_TARGETS
    damage = Math.max(damage * 3, Math.round((g.debugBallDamage ?? 1) * 3))
    burstColor = "#c084fc"
    ringColor = "rgba(251, 191, 36, 0.95)"
  }

  g.fx.burst(
    source.x,
    source.y,
    burstColor,
    isVoidSupernova ? 26 : isSupernova ? 20 : isChainResonance ? 18 : 12,
    isVoidSupernova ? 300 : isSupernova ? 260 : isChainResonance ? 240 : 180
  )
  g.fx.rings.push({
    x: source.x,
    y: source.y,
    r: 8,
    maxR: radius,
    color: ringColor,
    t: 0,
  })

  if (isVoidSupernova) {
    g.fx.rings.push({
      x: source.x,
      y: source.y,
      r: 4,
      maxR: radius * 0.75,
      color: "rgba(192, 132, 252, 0.8)",
      t: 0,
    })
  }

  if (isCryoPlasma) {
    const pan = clamp((source.x / g.w) * 2 - 1, -0.85, 0.85)
    g.sfx.freeze(pan)
  }

  const candidates: Block[] = []
  for (const other of g.blocks) {
    if (other === source || other.dead || other.isMiniboss || other.bomb) continue
    if (other.sp?.phase && !isBlockPhaseActive(other, g.time)) continue
    if (Math.hypot(other.x - source.x, other.y - source.y) > radius) continue
    candidates.push(other)
    if (candidates.length >= maxTargets) break
  }

  for (const other of candidates) {
    if (!other.dead) {
      if (isCryoPlasma && !other.isMiniboss && !other.bomb) {
        other.frozen = true
      }
      damageBlock(g, other, damage, isChainResonance)
    }
  }

  if (isVoidSupernova) {
    g.shake = Math.min(g.shake + 5.5, 12)
    g.sfx.explosion()
  } else if (isSupernova) {
    g.shake = Math.min(g.shake + 3.5, 7)
  } else if (isChainResonance) {
    g.shake = Math.min(g.shake + 2.5, 6)
  }
}

/** Поле магнита прикладывается после нормализации скорости игровым циклом. */
export function applyBlockMagnets(g: PhysicsWorld, ball: Ball, dt: number) {
  let magnetVx = 0
  let magnetVy = 0
  let strongestFalloff = 0
  for (const block of g.blocks) {
    const magnet = block.sp?.magnet
    if (block.dead || !magnet || (block.sp?.phase && !isBlockPhaseActive(block, g.time))) continue
    if (!Number.isFinite(magnet.radius) || !Number.isFinite(magnet.force)) continue
    const dx = block.x - ball.x
    const dy = block.y - ball.y
    const distance = Math.hypot(dx, dy)
    const range = Math.max(0, magnet.radius)
    if (distance <= 1 || distance >= range) continue
    const falloff = 1 - distance / range
    strongestFalloff = Math.max(strongestFalloff, falloff)
    const repels = magnet.mode === "repel" || magnet.force < 0
    const polarity = repels ? -1 : 1
    const acceleration = Math.abs(magnet.force) * falloff * polarity
    magnetVx += (dx / distance) * acceleration
    magnetVy += (dy / distance) * acceleration
  }
  const magnetDelta = Math.hypot(magnetVx, magnetVy)
  const currentSpeed = Math.hypot(ball.vx, ball.vy)
  if (magnetDelta > 0 && currentSpeed > 0) {
    const from = Math.atan2(ball.vy, ball.vx)
    const to = Math.atan2(magnetVy, magnetVx)
    const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from))
    const maxTurn = BLOCK_MAGNET_STEER_RATE * strongestFalloff * dt
    const turn = clamp(delta, -maxTurn, maxTurn)
    const angle = from + turn
    ball.vx = Math.cos(angle) * currentSpeed
    ball.vy = Math.sin(angle) * currentSpeed
  }
}

/**
 * Гравитационная воронка (червоточина): притягивает шар к центру блока
 * с вихревым закручиванием (slingshot-эффект орбитального манёвра).
 */
export function applyGravityWells(g: PhysicsWorld, ball: Ball, dt: number) {
  for (const block of g.blocks) {
    const well = block.sp?.gravityWell
    if (block.dead || !well || (block.sp?.phase && !isBlockPhaseActive(block, g.time))) continue
    if (!Number.isFinite(well.radius) || !Number.isFinite(well.force)) continue
    const dx = block.x - ball.x
    const dy = block.y - ball.y
    const distance = Math.hypot(dx, dy)
    const range = Math.max(10, well.radius)
    if (distance <= 2 || distance >= range) continue
    const falloff = 1 - distance / range
    const nx = dx / distance
    const ny = dy / distance
    // Тангенциальный вихрь закручивает шар по орбите
    const tx = -ny * 0.35
    const ty = nx * 0.35
    const force = Math.abs(well.force) * falloff
    ball.vx += (nx + tx) * force * dt
    ball.vy += (ny + ty) * force * dt
    const speed = Math.hypot(ball.vx, ball.vy)
    const maxSpeed = 1100
    const minSpeed = 200
    if (speed > maxSpeed) {
      ball.vx = (ball.vx / speed) * maxSpeed
      ball.vy = (ball.vy / speed) * maxSpeed
    } else if (speed < minSpeed && speed > 0) {
      ball.vx = (ball.vx / speed) * minSpeed
      ball.vy = (ball.vy / speed) * minSpeed
    }
  }
}
/** Столкновение с боссом: круговое отражение + урон (огненное ядро бьёт сильнее). */
export function collideBoss(g: PhysicsWorld, ball: Ball) {
  if (ball.stuck) return
  const bosses = (g.bosses && g.bosses.length > 0 ? g.bosses : g.boss ? [g.boss] : []).filter(
    (b) => b && b.hp > 0
  )
  if (bosses.length === 0) return

  for (const bo of bosses) {
    const dx = ball.x - bo.x
    const dy = ball.y - bo.y
    const dist = Math.hypot(dx, dy)
    const min = bo.r + ball.r
    if (dist >= min) continue

    const nx = dx / (dist || 1)
    const ny = dy / (dist || 1)
    ball.x = bo.x + nx * (min + 1)
    ball.y = bo.y + ny * (min + 1)
    // отскок от босса закрывает текущий проход клинка (лимит не расходуется)
    ball.pierceLeft = undefined
    const dot = ball.vx * nx + ball.vy * ny
    if (dot < 0) {
      ball.vx -= 2 * dot * nx
      ball.vy -= 2 * dot * ny
    }
    ball.squash = 1
    ball.sinceHit = 0
    // Механика критического урона ×3: 3 последовательных чистых попадания без касания ракетки
    const cleanHits = (g.bossCleanHits ?? 0) + 1
    const isCrit = cleanHits >= 3
    if (g.bossCleanHits !== undefined) {
      g.bossCleanHits = isCrit ? 0 : cleanHits
    }
    let dmg = g.debugBallDamage * (g.fireActive() ? FIREBALL_DAMAGE_MULT : 1)
    if (ball.clutchHits && ball.clutchHits > 0) {
      ball.clutchHits--
      dmg *= 2
      g.fx.burst(bo.x, bo.y, "#ffd700", 16, 240)
    }
    const isJuggernaut = Boolean(g.isJuggernautActive?.())
    if (isJuggernaut) {
      dmg *= 3
      g.shake = Math.min(g.shake + 4.5, 9)
      g.hitStop = Math.max(g.hitStop, 0.05)
      g.fx.burst(bo.x, bo.y, "#c084fc", 18, 260)
      g.fx.rings.push({
        x: bo.x,
        y: bo.y,
        r: 12,
        maxR: 90,
        color: "rgba(192, 132, 252, 0.85)",
        t: 0,
      })
    }
    const isThermalShock = Boolean(g.isThermalShockActive?.())
    if (isThermalShock) {
      dmg *= 4
      g.shake = Math.min(g.shake + 5, 10)
      g.hitStop = Math.max(g.hitStop, 0.06)
      g.fx.burst(bo.x, bo.y, "#06b6d4", 20, 280)
      g.fx.rings.push({
        x: bo.x,
        y: bo.y,
        r: 12,
        maxR: 96,
        color: "rgba(6, 182, 212, 0.9)",
        t: 0,
      })
      g.fx.rings.push({
        x: bo.x,
        y: bo.y,
        r: 6,
        maxR: 70,
        color: "rgba(255, 122, 54, 0.9)",
        t: 0,
      })
    }
    const isThermalLance = Boolean(g.isThermalLanceActive?.())
    if (isThermalLance) {
      dmg += 2
      g.shake = Math.min(g.shake + 3, 8)
      g.hitStop = Math.max(g.hitStop, 0.04)
      g.fx.burst(bo.x, bo.y, "#ff5722", 16, 220)
      g.fx.rings.push({
        x: bo.x,
        y: bo.y,
        r: 8,
        maxR: 80,
        color: "rgba(255, 87, 34, 0.9)",
        t: 0,
      })
    }
    g.damageBoss(dmg, false, isCrit, bo)
    break
  }
}
