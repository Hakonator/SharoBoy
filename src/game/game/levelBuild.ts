import type { Game } from "../game"
import { Physics, baseBallRadius } from "../physics"
import { layoutBlocks, densityFactor, desktopDensity } from "../levelBuilder"
import { generateMotifSpec } from "../levelMotifs"
import { gridBlocks, buildBossArena } from "../levelPatterns"
import { LEVELS } from "../levels"
import { clamp, rand, mulberry32, daySeed } from "../utils"
import type { Ball, Block, BossState, DuoBossKind } from "../types"
import { fixedVariant, type BossVariant, type BossVariantKind } from "../bossVariants"
import { JELLY_SEG_RADII, JELLY_SEG_COUNT, JELLY_TENTACLES, JELLY_BOLT_EVERY } from "../bossJelly"
import { updateJellyTentacles } from "../bossJelly"
import { buildCrabBoss } from "../bossCrab"
import { buildChronoBoss } from "../bossChrono"
import { buildCryoDrone } from "../bossCryo"
import { buildLamprey } from "../bossLamprey"
import { buildKrakenBoss } from "../bossKraken"
import type { LevelSpec } from "../levels"
import { hasModifier } from "../campaignModifiers"
import { BRITTLE_RADIUS_MULT } from "../blockKinds"

import { pushHud } from "./hudSync"
import { gameModifiers } from "./runFlow"
import { resetMiniboss } from "./minibossRuntime"
import { blockTop } from "./paddleControl"
import { decorateBlocks } from "./blockSpawn"

export function buildLevel(g: Game, n: number) {
  buildFromSpec(g, LEVELS[n - 1])
}

export function buildFromSpec(g: Game, spec: LevelSpec) {
  g.levelLostBall = false
  g.bossSys.clear()
  // Новая арена — победа над прошлым боссом больше не считается зачисткой.
  g.bossDefeated = false
  g.boomQueue = []
  resetMiniboss(g)
  g.runSectorStartTime = g.time
  g.levelScoreStart = g.score
  g.levelBlocksStart = g.runBlocksDestroyed ?? 0
  g.intermediateScore = null
  g.intermediateScoreContinue = null
  const top = blockTop(g)
  if ("boss" in spec) {
    const { boss, blocks } = buildBossArena(
      spec.boss.hp,
      spec.boss.minions,
      spec.boss.bombs,
      g.w,
      g.h,
      top
    )
    g.bossSys.spawn(boss)
    g.blocks = blocks
  } else if ("layout" in spec) {
    const seededLayout = "motif" in spec
    const rng = seededLayout ? mulberry32(spec.seed) : undefined
    const layoutDensity = seededLayout ? desktopDensity(g.cssW) : densityFactor(g.w, g.h)
    g.blocks = layoutBlocks(spec, g.w, g.h, layoutDensity, top, rng)
  } else {
    g.blocks = gridBlocks(spec, g.w, g.h, densityFactor(g.w, g.h), top)
  }
  // спецблоки §6: только для обычных уровней (не боссовых арен)
  if (!("boss" in spec)) decorateLevel(g)
  if (hasModifier(gameModifiers(g), "dense_armor")) {
    for (const b of g.blocks) {
      if (!b.isMiniboss && !b.isTentacle && !b.isClaw) {
        b.hp += 1
        b.maxHp += 1
      }
    }
  }
  if (hasModifier(gameModifiers(g), "brittle_world")) makeWorldBrittle(g.blocks)
  g.blocksInitial = Math.max(1, g.blocks.length)
}

/**
 * Мутатор «Хрупкий мир»: каждый обычный блок превращается в цепной, чтобы
 * разрушение разлеталось по арене. Радиус по умолчанию — как у хрупкого блока
 * из расстановки спецблоков, поэтому прочность и броню не трогаем.
 */
function makeWorldBrittle(blocks: Block[]) {
  for (const b of blocks) {
    if (b.dead || b.isMiniboss || b.isTentacle || b.isClaw || b.bomb || b.minionOrbit) continue
    if (b.sp?.brittle) continue
    b.sp = { ...b.sp, brittle: { radius: Math.max(b.rx, b.ry) * BRITTLE_RADIUS_MULT, damage: 1 } }
  }
}

/** Детерминированная расстановка спецблоков: кампания — по уровню, бесконечный — по волне. */
function decorateLevel(g: Game) {
  const lvl = g.mode === "endless" ? g.wave : g.level
  const seed =
    g.mode === "endless"
      ? daySeed() * 31 + lvl * 7919
      : g.campaignSeed
        ? (g.campaignSeed + lvl * 7919) | 0
        : lvl * 1013 + 17
  decorateBlocks(g.blocks, lvl, mulberry32(seed))
}

export function buildWave(g: Game, n: number) {
  g.waveSpec = { name: `ВОЛНА ${n}`, speed: clamp(380 + n * 22, 380, 650) }
  if (n % 5 === 0) {
    buildBossLevel(g, 38 + n * 4, Math.min(5, 3 + Math.floor(n / 10)), 4)
    return
  }
  const spec = generateMotifSpec(daySeed() * 31 + n * 7919, n, g.waveSpec.speed)
  buildFromSpec(g, spec)
}

export function buildBossLevel(g: Game, hp: number, minions: number, bombs: number) {
  resetMiniboss(g)
  const { boss, blocks } = buildBossArena(hp, minions, bombs, g.w, g.h, blockTop(g))
  g.bossSys.spawn(boss)
  g.blocks = blocks
  g.blocksInitial = Math.max(1, blocks.length)
}

/** Финальный босс кампании — осьминог: тело + щупальца, параметры из варианта. */
export function buildOctopusBossLevel(g: Game, variant: BossVariant) {
  g.bossSys.clear()
  g.bossDefeated = false
  g.boomQueue = []
  resetMiniboss(g)
  g.blocks = []
  const boss = buildOctopusBoss(g, variant.hp, variant)
  g.bossSys.setPhases(variant)
  g.bossSys.spawn(boss)
  g.blocksInitial = Math.max(1, g.blocks.length)
}

/** Финальный босс кампании — Кракен Бездны: двухфазный колосс с перерождением в Ядро Разлома. */
export function buildKrakenBossLevel(g: Game, variant: BossVariant) {
  g.bossSys.clear()
  g.bossDefeated = false
  g.boomQueue = []
  resetMiniboss(g)
  g.blocks = []
  const { boss, blocks } = buildKrakenBoss(g.w, g.h, variant.hp, variant)
  g.blocks = blocks
  g.bossSys.setPhases(variant)
  g.bossSys.spawn(boss)
  g.blocksInitial = Math.max(1, g.blocks.length)
}

/** Финальный босс кампании — грозовая медуза: пульсирующий купол + отростки. */
export function buildJellyfishBossLevel(g: Game, variant: BossVariant) {
  g.bossSys.clear()
  g.bossDefeated = false
  g.boomQueue = []
  resetMiniboss(g)
  const boss = buildJellyfishBoss(g, variant.hp, variant)
  g.bossSys.setPhases(variant)
  g.bossSys.spawn(boss)
  g.blocksInitial = Math.max(1, g.blocks.length)
}

/** Босс «Меха-Краб»: бронированный панцирь + две защитные клешни. */
export function buildCrabBossLevel(g: Game, variant: BossVariant) {
  g.bossSys.clear()
  g.bossDefeated = false
  g.boomQueue = []
  resetMiniboss(g)
  g.blocks = []
  const { boss, blocks } = buildCrabBoss(g.w, g.h, variant.hp, variant)
  g.bossSys.setPhases(variant)
  g.bossSys.spawn(boss)
  g.blocks = blocks
  g.blocksInitial = Math.max(1, blocks.length)
}

/** Босс «Повелитель Времени»: хроносфера, стрелки циферблата и временные воронки. */
export function buildChronoBossLevel(g: Game, variant: BossVariant) {
  g.bossSys.clear()
  g.bossDefeated = false
  g.boomQueue = []
  resetMiniboss(g)
  g.blocks = []
  const { boss, blocks } = buildChronoBoss(g.w, g.h, variant.hp, variant)
  g.bossSys.setPhases(variant)
  g.bossSys.spawn(boss)
  g.blocks = blocks
  g.blocksInitial = Math.max(1, blocks.length)
}

/** Босс «Крио-Дрон Утилизатор»: корпус + две тарелки-турбины, ледяные преграды. */
export function buildCryoBossLevel(g: Game, variant: BossVariant) {
  g.bossSys.clear()
  g.bossDefeated = false
  g.boomQueue = []
  resetMiniboss(g)
  g.blocks = []
  const { boss, blocks } = buildCryoDrone(g.w, g.h, variant.hp, variant)
  g.bossSys.setPhases(variant)
  g.bossSys.spawn(boss)
  g.blocks = blocks
  // Лёд, который дрон сбросит в бою, не входит в цели уровня — в blocksInitial
  // попадают только турбины, существующие при спавне.
  g.blocksInitial = Math.max(1, blocks.length)
}

/** Босс «Глубинная Электрическая Минога»: сегментированное тело по периметру. */
export function buildLampreyBossLevel(g: Game, variant: BossVariant) {
  g.bossSys.clear()
  g.bossDefeated = false
  g.boomQueue = []
  resetMiniboss(g)
  g.blocks = []
  const { boss, blocks } = buildLamprey(g.w, g.h, blockTop(g), variant.hp)
  boss.angryAt = variant.angryAt
  boss.lastStandAt = variant.lastStandAt
  g.bossSys.setPhases(variant)
  g.bossSys.spawn(boss)
  g.blocks = blocks
  g.blocksInitial = Math.max(1, blocks.length)
}

/** Последовательность 8 боссов режима «Босс-раш». */
export const BOSS_RUSH_SEQUENCE: readonly BossVariantKind[] = [
  "king",
  "cryo",
  "jellyfish",
  "lamprey",
  "crab",
  "octopus",
  "chrono",
  "kraken",
]

/** Строит арену выбранного босса для этапа режима «Босс-раш». */
export function buildBossRushStage(g: Game, index: number) {
  const kind = BOSS_RUSH_SEQUENCE[index] ?? "king"
  const tier = index < 2 ? 1 : index < 5 ? 2 : 3
  const phases = index >= 5 ? 2 : 1
  const variant = fixedVariant(kind, tier, { phases })

  g.bossSys.clear()
  g.blocks = []
  g.balls = []
  g.powers = []
  g.projectiles = []
  g.boomQueue = []
  g.bossDefeated = false
  g.activeBossKind = kind
  resetMiniboss(g)

  if (kind === "king") {
    g.bossSys.setPhases(variant)
    buildBossLevel(g, variant.hp, variant.minions, 4)
  } else if (kind === "jellyfish") {
    buildJellyfishBossLevel(g, variant)
  } else if (kind === "cryo") {
    buildCryoBossLevel(g, variant)
  } else if (kind === "crab") {
    buildCrabBossLevel(g, variant)
  } else if (kind === "lamprey") {
    buildLampreyBossLevel(g, variant)
  } else if (kind === "chrono") {
    buildChronoBossLevel(g, variant)
  } else if (kind === "kraken") {
    buildKrakenBossLevel(g, variant)
  } else {
    buildOctopusBossLevel(g, variant)
  }

  g.level = index + 1
  g.levelLostBall = false
  g.runSectorStartTime = g.time
  g.levelScoreStart = g.score
  g.levelBlocksStart = g.runBlocksDestroyed ?? 0
}

/** Скорость шара: в узле карты — по раскладке, иначе безопасный фолбэк. */
export function levelSpeed(g: Game) {
  if (g.mode === "boss_rush") return 420 + g.level * 20
  if (g.mode === "endless") return g.waveSpec?.speed ?? 400
  if (g.activeSpec) return g.activeSpec.speed
  return LEVELS[clamp(g.level - 1, 0, LEVELS.length - 1)].speed
}

export function levelDisplayName(g: Game) {
  if (g.mode === "boss_rush") return `БОСС ${g.level}/8`
  if (g.mode === "endless") return g.waveSpec?.name ?? "ВОЛНА"
  if (g.mode === "custom") {
    if (g.customPlaylist) {
      const current = g.customPlaylist.maps[g.customPlaylistIndex]
      return current?.metadata.title ?? g.customPlaylist.metadata.title
    }
    return g.customLevelName ?? (g.customWinCondition ? "ПОЛЬЗОВАТЕЛЬСКАЯ КАРТА" : "КАРТА")
  }
  if (g.onBossNode) return "БОСС"
  if (g.activeSpec) return g.activeSpec.name
  return LEVELS[clamp(g.level - 1, 0, LEVELS.length - 1)].name
}

export function serveBall(g: Game) {
  // базовая скорость повышена на 50%
  const base = clamp(
    Math.min(
      g.h * 0.62,
      (levelSpeed(g) + (g.mode === "endless" ? g.wave * 18 : g.level * 45)) * 1.5
    ),
    540,
    1140
  )
  /* Единый масштаб мира (viewport.ts): скорость одна на всех экранах —
       поле в мировых единицах имеет сопоставимые пропорции. */
  let speed = base
  if (hasModifier(gameModifiers(g), "hyper_speed")) {
    speed *= 1.25
  }
  /* Старт: шар на поверхности ракетки (купол выше грани, чаша — ниже). */
  const bump = Physics.surfaceAt(g.paddle.w / 2, 0, g.paddleShapeKind(), g.paddle.h)
  const r = baseBallRadius(g)
  const ball: Ball = {
    x: g.paddle.x,
    y: g.paddle.y - g.paddle.h / 2 - bump - r - 2,
    vx: 0,
    vy: 0,
    r,
    speed: speed,
    stuck: true,
    stuckOffset: 0,
    trail: [],
    squash: 0,
    sinceHit: 0,
  }
  g.balls = [ball]
  g.spawnTimer = rand(16, 22)
  g.skyDropTimer = rand(18, 27)
  g.focusAlertShown = false
  g.focusPulseTimer = 0
  g.lastClutchTime = -999
  pushHud(g)
}

/* ---------- обновление ---------- */

export function buildOctopusBoss(
  g: Game,
  hp = 50,
  opts?: { tentacles?: number; bombEvery?: number; angryAt?: number; lastStandAt?: number }
): BossState {
  const octoHp = hp
  // Создаём щупальца вокруг тела босса — каждый из нескольких сегментов-шариков,
  // уменьшающихся к концу, как провода. Сегменты начинаются от кольца здоровья
  // босса и извиваются по длине, как змея.
  const tentacleCount = opts?.tentacles ?? 6
  const SEG_COUNT = 4
  const SEG_RADII = [25, 20, 15, 10] // от базы к кончику (+5px)
  const SEG_SPACING = 24 // расстояние между центрами сегментов
  const TENTACLE_LENGTH = SEG_COUNT * SEG_SPACING // ~96px
  const HEALTH_RING_R = 14 // радиус кольца здоровья (r + 14)
  const WAVE_AMP = 22 // синхронизировано с boss.ts (анимация волн)
  const WAVE_SPEED = 1.3
  for (let i = 0; i < tentacleCount; i++) {
    // Направление от центра босса к точке прикрепления щупальца.
    const ang = (i / tentacleCount) * Math.PI * 2
    // Точка на кольце здоровья босса (внешняя окружность r+14)
    const bodyX = g.w / 2
    const bodyY = g.h * 0.28
    const dirX = Math.cos(ang)
    const dirY = Math.sin(ang) * 0.5
    const baseR = 40 + HEALTH_RING_R // r босса + радиус кольца здоровья
    const baseX = bodyX + dirX * baseR
    const baseY = bodyY + dirY * baseR
    for (let seg = 0; seg < SEG_COUNT; seg++) {
      // Прогресс по длине щупальца (0.25 = первый сегмент, 1 = кончик).
      const segT = (seg + 1) / SEG_COUNT
      const along = segT * TENTACLE_LENGTH
      // Волновое отклонение при спавне (используем t=0 для начальной фазы).
      const phase = seg * 0.9
      const wave = Math.sin(0 * WAVE_SPEED + phase) * WAVE_AMP * segT
      const perpX = -dirY
      const perpY = dirX
      const bx = baseX + dirX * along + perpX * wave
      const by = baseY + dirY * along + perpY * wave
      g.blocks.push({
        x: bx,
        y: by,
        rx: SEG_RADII[seg],
        ry: SEG_RADII[seg],
        rot: 0,
        circle: true,
        hp: seg === SEG_COUNT - 1 ? 2 : 4,
        maxHp: seg === SEG_COUNT - 1 ? 2 : 4,
        tier: 2,
        flash: 0,
        seed: Math.random() * 1000 + seg * 100,
        dead: false,
        x0: bx,
        swayAmp: 0,
        swayFreq: 0,
        swayPh: 0,
        bomb: false,
        splits: false,
        minionOrbit: {
          ang,
          rad: 90,
          dir: 1,
          speed: 0.8,
        },
        isTentacle: true,
        tentacleId: i,
        tentacleSeg: seg,
        tentacleOrbit: {
          ang,
          rad: 90,
          dir: 1,
          speed: 0.8,
          seg: seg,
        },
      } as Block & { isTentacle: true; tentacleId: number; tentacleSeg: number })
    }
  }
  return {
    x: g.w / 2,
    y: g.h * 0.28,
    baseY: g.h * 0.28,
    r: 52,
    hp: octoHp,
    maxHp: octoHp,
    t: 0,
    flash: 0,
    dropTimer: 4,
    isOctopus: true,
    totalTentacles: tentacleCount,
    bombEvery: opts?.bombEvery,
    angryAt: opts?.angryAt,
    lastStandAt: opts?.lastStandAt,
  } as BossState & { isOctopus: true }
}

/**
 * Босс-медуза: пульсирующий купол (r как у кракена) и веер нижних отростков
 * длиной с туловище. Отростки — сегменты-блоки (уничтожаемые, тело уязвимо
 * только после них); позиции сегментов каждый кадр считает bossJelly.
 */
export function buildJellyfishBoss(
  g: { w: number; h: number; blocks: Block[]; blockTop?: number },
  hp = 50,
  opts?: {
    tentacles?: number
    angryAt?: number
    lastStandAt?: number
    ownerBossId?: number
    bodyX?: number
    bodyY?: number
    duoOffset?: number
    duoName?: string
    duoColor?: string
    isDuoBoss?: boolean
    duoBossKind?: DuoBossKind
  }
): BossState {
  const tentacleCount = opts?.tentacles ?? JELLY_TENTACLES
  const bodyX = opts?.bodyX ?? g.w / 2
  const bodyY = opts?.bodyY ?? g.h * 0.24
  const bo: BossState = {
    x: bodyX,
    y: bodyY,
    baseY: bodyY,
    r: 68, // крупнее кракена — купол занимает заметную часть верхней трети поля
    hp,
    maxHp: hp,
    t: 0,
    flash: 0,
    dropTimer: 4,
    isJellyfish: true,
    totalTentacles: tentacleCount,
    pulsePhase: 0,
    pulseScale: 1,
    boltTimer: JELLY_BOLT_EVERY,
    chargeTent: null,
    chargeT: 0,
    bombEvery: 0, // вместо бомб — молнии из отростков
    angryAt: opts?.angryAt,
    lastStandAt: opts?.lastStandAt,
    ownerBossId: opts?.ownerBossId,
    duoOffset: opts?.duoOffset,
    duoName: opts?.duoName,
    duoColor: opts?.duoColor,
    isDuoBoss: opts?.isDuoBoss,
    duoBossKind: opts?.duoBossKind,
  }
  for (let i = 0; i < tentacleCount; i++) {
    for (let seg = 0; seg < JELLY_SEG_COUNT; seg++) {
      const isTip = seg === JELLY_SEG_COUNT - 1
      g.blocks.push({
        x: bodyX,
        y: bodyY + 40 + seg * 34,
        rx: JELLY_SEG_RADII[seg],
        ry: JELLY_SEG_RADII[seg],
        rot: 0,
        circle: true,
        hp: isTip ? 2 : 4,
        maxHp: isTip ? 2 : 4,
        tier: 2,
        flash: 0,
        seed: Math.random() * 1000 + seg * 100,
        dead: false,
        x0: bodyX,
        swayAmp: 0,
        swayFreq: 0,
        swayPh: 0,
        bomb: false,
        splits: false,
        isTentacle: true,
        tentacleId: i,
        tentacleSeg: seg,
        ownerBossId: opts?.ownerBossId,
      } as Block & { isTentacle: true; tentacleId: number; tentacleSeg: number })
    }
  }
  // стартовая раскладка отростков (дальше их ведёт stepJellyfish)
  updateJellyTentacles({ w: g.w, h: g.h }, bo, g.blocks)
  return bo
}

/* ---------- жизненный цикл ---------- */
