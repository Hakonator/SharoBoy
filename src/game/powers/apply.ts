import { POWER_META } from "../palette"
import { BIG_BALL_RADIUS } from "../physics"
import type { PowerType } from "../types"
import { rand } from "../utils"
import type { PowersWorld } from "../powers"

/** Применение эффекта подобранного бонуса к состоянию движка. */
export function applyPower(g: PowersWorld, type: PowerType) {
  const meta = POWER_META[type]
  g.sfx.power()
  const popup = (text: string) =>
    g.fx.popups.push({
      x: g.paddle.x,
      y: g.paddle.y - 40,
      text,
      color: meta.color,
      t: 0,
      size: 18,
    })
  const mult = g.buffDurationMult ?? 1
  switch (type) {
    case "wide":
      g.wideUntil = g.time + 12 * mult
      g.shrinkUntil = 0
      popup("ШИРОКАЯ РАКЕТКА")
      break
    case "slow":
      g.slowUntil = g.time + 8 * mult
      g.fastUntil = 0
      popup("ЗАМЕДЛЕНИЕ")
      break
    case "shield":
      g.shield = Math.min(5, g.shield + 3)
      popup("ЗАЩИТНЫЙ ЭКРАН")
      break
    case "laser":
      // луч не стреляет сам: бонус взводит лазер, залп — по пробелу/клику
      g.laserArmed = true
      g.laserArmedUntil = g.time + 4 * mult
      popup("ЛАЗЕР ГОТОВ — ПРОБЕЛ")
      break
    case "rocket":
      g.rocketUntil = g.time + 12 * mult
      popup("РАКЕТЫ — ПРОБЕЛ")
      break
    case "fire":
      g.fireUntil = g.time + 8 * mult
      g.frostUntil = 0
      g.sparkUntil = 0
      popup("ОГНЕННОЕ ЯДРО!")
      break
    case "frost":
      g.frostUntil = g.time + 8 * mult
      g.fireUntil = 0
      g.sparkUntil = 0
      popup("МОРОЗНЫЙ МЯЧ!")
      break
    case "spark":
      g.sparkUntil = g.time + 8 * mult
      g.fireUntil = 0
      g.frostUntil = 0
      popup("ЭЛЕКТРОШАР!")
      break
    case "pierce":
      // Клинок не гасит другие стихии: огонь остаётся приоритетнее в коллизии,
      // но таймер клинка живёт своей жизнью.
      g.pierceUntil = g.time + 10 * mult
      popup("КИНЕТИЧЕСКИЙ КЛИНОК!")
      break
    case "explosive":
      // Взрывной шар не гасит другие стихии: таймер живёт своей жизнью.
      g.explosiveUntil = g.time + 8 * mult
      popup("ПЛАЗМЕННЫЙ ЗАРЯД!")
      break
    case "big":
      // Гравитационное ядро увеличивает радиус всех текущих шаров
      g.bigUntil = g.time + 10 * mult
      for (const b of g.balls) {
        b.r = BIG_BALL_RADIUS
      }
      popup("ГРАВИТАЦИОННОЕ ЯДРО!")
      break
    case "magnet":
      g.magnetUntil = g.time + 7 * mult
      popup("МАГНИТ!")
      break
    case "magneticPaddle":
      g.magneticPaddleUntil = g.time + 12 * mult
      popup("МАГНИТНАЯ РАКЕТКА!")
      break
    case "multi": {
      // ×3: добавляем ровно ДВА дополнительных шара (раньше клонировался
      // каждый свободный шар, и при одном шаре в игре появлялся лишь один).
      const donors = g.balls.filter((b) => !b.stuck)
      const base = donors[0] ?? g.balls[0]
      if (base) {
        for (let i = 0; i < 2; i++) {
          if (g.balls.length >= 6) break
          const d = donors[i] ?? base
          const ang = rand(-Math.PI * 0.85, -Math.PI * 0.15)
          g.balls.push({
            x: d.x,
            y: d.y,
            vx: Math.cos(ang) * d.speed,
            vy: Math.sin(ang) * d.speed,
            r: d.r,
            speed: d.speed,
            stuck: false,
            stuckOffset: 0,
            trail: [],
            squash: 0,
            sinceHit: 0,
          })
        }
      }
      popup("×3 ШАРА!")
      break
    }
    case "life":
      if (g.isIronman?.()) {
        g.addScore?.(1000, g.paddle.x, g.paddle.y - 40, "#ffd700", 20)
        popup("ЖЕЛЕЗНАЯ ВОЛЯ! +1000")
        break
      }
      g.lives = Math.min(5, g.lives + 1)
      popup("+1 ЖИЗНЬ")
      break
    case "coin":
      g.addCoins(1)
      popup("+1 МОНЕТА")
      g.sfx.coin()
      g.fx.burst(g.paddle.x, g.paddle.y - 12, "#ffd66b", 10, 170)
      break
    case "xp_coin":
      g.gainXp?.(25)
      g.onCatchXpCoin?.()
      popup("+25 XP")
      g.sfx.coin()
      g.fx.burst(g.paddle.x, g.paddle.y - 12, "#38bdf8", 12, 180)
      break
    case "fast":
      g.fastUntil = g.time + 7
      g.slowUntil = 0
      g.sfx.powerBad()
      popup("УСКОРЕНИЕ!")
      break
    case "shrink":
      g.shrinkUntil = g.time + 9
      g.wideUntil = 0
      g.sfx.powerBad()
      popup("УЗКАЯ РАКЕТКА!")
      break
  }
  g.fx.burst(g.paddle.x, g.paddle.y - 10, meta.color, 12, 190)
  g.pushHud()
}
