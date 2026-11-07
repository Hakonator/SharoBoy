import type { PowersWorld } from "./powers"
import type { Block } from "./types"
import type { BlockSpecial } from "./blockKinds"
import { clamp, fitTilt, rand } from "./utils"
import { getEndlessBlockTierSpec } from "./endlessEscalation"

/** Целевой минимум активных блоков на арене выживания (T-075). */
export const ENDLESS_DENSITY_MIN = 25
/** Целевой максимум комфортной плотности блоков на арене (T-075). */
export const ENDLESS_DENSITY_MAX = 35
/** Предельный потолок блоков: выше этого значения спавн полностью блокируется. */
export const ENDLESS_DENSITY_HARD_CAP = 45
/** Порог критического опустошения поля: активирует спавн пачками по 2 блока. */
export const ENDLESS_DENSITY_BURST_THRESHOLD = 15
/** Порог экстремального опустошения поля: спавн пачками по 3 блока. */
export const ENDLESS_DENSITY_CRITICAL_THRESHOLD = 5
/** Верхняя граница безопасной зоны спавна по высоте экрана (Y <= h * 0.52). */
export const ENDLESS_SPAWN_SAFE_ZONE_Y_RATIO = 0.52

/** Подсчёт числа живых (не разрушенных) блоков на поле. */
export function countLiveBlocks(blocks: readonly { dead?: boolean }[]): number {
  let count = 0
  for (let i = 0; i < blocks.length; i++) {
    if (!blocks[i].dead) count++
  }
  return count
}

/**
 * Рассчитать адаптивный интервал спавна (в секундах) по текущему количеству блоков:
 * - < 10 блоков: экстренное восстановление (0.3–0.5 с)
 * - < 25 блоков: ускоренный спавн (0.4–0.8 с) для быстрого насыщения мишенями
 * - 25..35 блоков: сбалансированный темп (1.2–2.0 с) для комфортного боя
 * - > 35 блоков: замедленный темп (3.5–5.0 с), предотвращающий перегруз
 */
export function getEndlessSpawnInterval(liveCount: number): number {
  if (liveCount < ENDLESS_DENSITY_CRITICAL_THRESHOLD * 2) {
    return rand(0.3, 0.5)
  }
  if (liveCount < ENDLESS_DENSITY_MIN) {
    return rand(0.4, 0.8)
  }
  if (liveCount <= ENDLESS_DENSITY_MAX) {
    return rand(1.2, 2.0)
  }
  return rand(3.5, 5.0)
}

/**
 * Рассчитать количество блоков для единовременного спавна:
 * - >= 45 блоков: 0 (жесткий потолок)
 * - < 5 блоков: 3 блока (экстренное восстановление)
 * - < 25 блоков: 2 блока (активное пополнение мишеней)
 * - иначе: 1 блок
 */
export function getEndlessSpawnBatchSize(liveCount: number): number {
  if (liveCount >= ENDLESS_DENSITY_HARD_CAP) return 0
  if (liveCount < ENDLESS_DENSITY_CRITICAL_THRESHOLD) return 3
  if (liveCount < ENDLESS_DENSITY_MIN) return 2
  return 1
}

/**
 * Спавн единичного блока в безопасной зоне арены без перекрытия других блоков
 * с учётом прогрессии тиров по индексу угрозы (T-078).
 * Возвращает `true`, если блок успешно размещён, или `false`, если не нашлось свободного места.
 */
export function spawnGovernorBlock(g: PowersWorld, maxAttempts = 20, threatTime?: number): boolean {
  const effectiveThreat = threatTime ?? g.endlessThreatTime ?? 0
  const tierSpec = getEndlessBlockTierSpec(effectiveThreat)

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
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

    const minX = rx + 12
    const maxX = Math.max(minX, g.w - rx - 12)
    const cx = rand(minX, maxX)

    // Безопасная зона: строго в верхней части арены (Y <= h * 0.52),
    // не перекрывая неигровую HUD-зону сверху.
    const lo = g.blockSpawnTop + ry + 6
    const hi = Math.max(lo, g.h * ENDLESS_SPAWN_SAFE_ZONE_Y_RATIO - ry)
    const cy = rand(lo, hi)

    // Проверка коллизий со всеми живыми блоками
    let overlaps = false
    for (let i = 0; i < g.blocks.length; i++) {
      const b = g.blocks[i]
      if (b.dead) continue
      if (Math.abs(b.x - cx) < b.rx + rx + 8 && Math.abs(b.y - cy) < b.ry + ry + 8) {
        overlaps = true
        break
      }
    }
    if (overlaps) continue

    // Генерация HP по спецификации тира (T-078)
    const hpSpread = tierSpec.hpMax - tierSpec.hpMin
    const rolledHp =
      hpSpread > 0 ? Math.round(tierSpec.hpMin + Math.random() * hpSpread) : tierSpec.hpMin
    const hp = Math.max(1, rolledHp)
    const tier = clamp(hp, 1, 3) as 1 | 2 | 3
    const rot = kind !== "circle" && Math.random() < 0.5 ? fitTilt(rx, ry, 60, 46) : 0

    // Специальные свойства блока (броня, фаза, магнит, хрупкость, воронка)
    const sp: BlockSpecial = {}
    let hasSpecial = false

    // Рубеж 15:00: пока босс жив на арене, блоки спавнятся со щитом/бронёй
    const bossShieldActive = g.boss !== null
    if (bossShieldActive || (tierSpec.armorChance > 0 && Math.random() < tierSpec.armorChance)) {
      const armorVal = bossShieldActive ? Math.max(1, tierSpec.armorValue) : tierSpec.armorValue
      sp.armor = armorVal
      sp.armorMax = armorVal
      hasSpecial = true
    }

    if (tierSpec.brittleChance > 0 && Math.random() < tierSpec.brittleChance) {
      sp.brittle = { radius: 75, damage: 1 }
      hasSpecial = true
    }

    if (tierSpec.phaseChance > 0 && Math.random() < tierSpec.phaseChance) {
      sp.phase = { period: 4.0, active: 2.6, offset: rand(0, Math.PI * 2) }
      hasSpecial = true
    }

    if (tierSpec.magnetChance > 0 && Math.random() < tierSpec.magnetChance) {
      sp.magnet = { radius: 85, force: 130 }
      hasSpecial = true
    }

    if (tierSpec.gravityWellChance > 0 && Math.random() < tierSpec.gravityWellChance) {
      sp.gravityWell = { radius: 180, force: 2200 }
      hasSpecial = true
    }

    const newBlock: Block = {
      x: cx,
      y: cy,
      rx,
      ry,
      rot,
      circle: kind === "circle",
      hp,
      maxHp: hp,
      tier,
      flash: 1,
      seed: rand(0, Math.PI * 2),
      dead: false,
      x0: cx,
      swayAmp: 0,
      swayFreq: 0,
      swayPh: 0,
      bomb: false,
      splits: Math.random() < 0.05,
      ...(hasSpecial ? { sp } : {}),
    }

    g.blocks.push(newBlock)

    // Визуальный импульс появления (аккуратный ринг без текстового шума)
    g.fx.rings.push({
      x: cx,
      y: cy,
      r: 4,
      maxR: 54,
      color: "rgba(124, 245, 255, 0.75)",
      t: 0,
    })

    return true
  }
  return false
}

/**
 * Шаг автобалансира плотности поля (T-075, T-078):
 * - Поддерживает целевую плотность 25–35 блоков.
 * - При резком уничтожении блоков мгновенно срезает таймер спавна до <= 0.8 с.
 * - При переполнении (>= 45 блоков) замораживает спавн.
 * - Учитывает индекс угрозы (threatTime) для прогрессии тиров блоков.
 */
export function stepEndlessDensityGovernor(g: PowersWorld, dt: number, threatTime?: number): void {
  const liveCount = countLiveBlocks(g.blocks)

  // 1. При переполнении спавн полностью блокируется
  if (liveCount >= ENDLESS_DENSITY_HARD_CAP) {
    g.spawnTimer = Math.max(g.spawnTimer, rand(3.5, 5.0))
    return
  }

  // 2. Адаптивное ускорение при падении плотности ниже минимума:
  // если игрок быстро очистил поле, а таймер спавна ещё длинный — срезаем его
  if (liveCount < ENDLESS_DENSITY_MIN && g.spawnTimer > 0.8) {
    g.spawnTimer = rand(0.4, 0.8)
  }

  g.spawnTimer -= dt
  if (g.spawnTimer > 0) return

  // 3. Такт спавна
  const batchSize = getEndlessSpawnBatchSize(liveCount)
  g.spawnTimer = getEndlessSpawnInterval(liveCount)

  const effectiveThreat = threatTime ?? g.endlessThreatTime ?? 0
  for (let i = 0; i < batchSize; i++) {
    if (countLiveBlocks(g.blocks) >= ENDLESS_DENSITY_HARD_CAP) break
    spawnGovernorBlock(g, 20, effectiveThreat)
  }
}
