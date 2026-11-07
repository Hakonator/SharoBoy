/**
 * Парные и групповые боссы в квест-ветках кампании (T-082).
 *
 * Три уникальных дуо-состава:
 * 1. «Крио-Тандем» (cryo_tandem): Два синхронных Крио-Дрона с тарелками-турбинами
 *    и перекрывающими ледяными капсулами.
 * 2. «Охотники рифов» (reef_hunters): Панцирный Краб в средней линии + скоростной
 *    Штормовой Дрон сверху со сбросом электрических мин.
 * 3. «Электрический консилиум» (electric_council): Грозовая Медуза в центре арены
 *    + Бездна-Минога, патрулирующая периметр.
 *
 * При гибели одного из партнеров второй мгновенно переходит в режим ярости
 * (lastStand = true, ускорение атак, баннер «ЯРОСТЬ ПАРТНЕРА!»).
 */

import type { Block, BossState, DuoBossKind } from "./types"
import { buildCryoDrone } from "./bossCryo"
import { buildCrabBoss } from "./bossCrab"
import { buildLamprey } from "./bossLamprey"
import { buildJellyfishBoss } from "./game/levelBuild"

export type { DuoBossKind }

export interface DuoBossArena {
  kind: DuoBossKind
  title: string
  boss1: BossState
  boss2: BossState
  blocks: Block[]
}

export function getDuoBossTitle(kind: DuoBossKind): string {
  switch (kind) {
    case "cryo_tandem":
      return "ДУО-БОСС: КРИО-ТАНДЕМ"
    case "reef_hunters":
      return "ДУО-БОСС: ОХОТНИКИ РИФОВ"
    case "electric_council":
      return "ДУО-БОСС: КОНСИЛИУМ"
  }
}

/** 1. «Крио-Тандем»: два Крио-Дрона Альфа и Бета */
export function buildCryoTandem(w: number, h: number, hp = 45): DuoBossArena {
  const alphaOffset = -Math.round(w * 0.18)
  const betaOffset = Math.round(w * 0.18)

  const alpha = buildCryoDrone(w, h, hp, {
    bodyX: w / 2 + alphaOffset,
    bodyY: h * 0.22,
    ownerBossId: 1,
    duoOffset: alphaOffset,
    duoName: "КРИО-ДРОН АЛЬФА",
    duoColor: "#38bdf8",
    isDuoBoss: true,
    duoBossKind: "cryo_tandem",
    angryAt: 0.5,
  })

  const beta = buildCryoDrone(w, h, hp, {
    bodyX: w / 2 + betaOffset,
    bodyY: h * 0.22,
    ownerBossId: 2,
    duoOffset: betaOffset,
    duoName: "КРИО-ДРОН БЕТА",
    duoColor: "#a78bfa",
    isDuoBoss: true,
    duoBossKind: "cryo_tandem",
    angryAt: 0.5,
  })
  beta.boss.swayPhase = Math.PI

  return {
    kind: "cryo_tandem",
    title: getDuoBossTitle("cryo_tandem"),
    boss1: alpha.boss,
    boss2: beta.boss,
    blocks: [...alpha.blocks, ...beta.blocks],
  }
}

/** 2. «Охотники рифов»: Панцирный Краб внизу + Штормовой Дрон сверху */
export function buildReefHunters(w: number, h: number, hp = 55): DuoBossArena {
  const crab = buildCrabBoss(w, h, hp, {
    bodyX: w / 2,
    bodyY: h * 0.33,
    ownerBossId: 1,
    duoName: "ПАНЦИРНЫЙ КРАБ",
    duoColor: "#f59e0b",
    isDuoBoss: true,
    duoBossKind: "reef_hunters",
    bombEvery: 5.0,
    angryAt: 0.45,
  })

  const droneHp = Math.round(hp * 0.75)
  const droneY = h * 0.16
  const drone: BossState = {
    x: w / 2,
    y: droneY,
    baseY: droneY,
    r: 44,
    hp: droneHp,
    maxHp: droneHp,
    t: 0,
    flash: 0,
    dropTimer: 4.5,
    ownerBossId: 2,
    duoName: "ШТОРМОВОЙ ДРОН",
    duoColor: "#06b6d4",
    isDuoBoss: true,
    duoBossKind: "reef_hunters",
    bombEvery: 3.2,
    swayFreq: 1.15,
    swayPhase: 0,
    angryAt: 0.5,
  }

  return {
    kind: "reef_hunters",
    title: getDuoBossTitle("reef_hunters"),
    boss1: crab.boss,
    boss2: drone,
    blocks: crab.blocks,
  }
}

/** 3. «Электрический консилиум»: Грозовая Медуза в центре + Бездна-Минога по периметру */
export function buildElectricCouncil(w: number, h: number, top = 40, hp = 50): DuoBossArena {
  const jellyBlocks: Block[] = []
  const jelly = buildJellyfishBoss({ w, h, blocks: jellyBlocks, blockTop: top }, hp, {
    tentacles: 4,
    bodyX: w / 2,
    bodyY: h * 0.25,
    ownerBossId: 1,
    duoName: "ГРОЗОВАЯ МЕДУЗА",
    duoColor: "#c084fc",
    isDuoBoss: true,
    duoBossKind: "electric_council",
    angryAt: 0.5,
  })

  const lampreyHp = Math.round(hp * 0.9)
  const lamprey = buildLamprey(w, h, top, lampreyHp, {
    ownerBossId: 2,
    duoName: "БЕЗДНА-МИНОГА",
    duoColor: "#10b981",
    isDuoBoss: true,
    duoBossKind: "electric_council",
    startAng: Math.PI / 2,
    angryAt: 0.5,
  })

  return {
    kind: "electric_council",
    title: getDuoBossTitle("electric_council"),
    boss1: jelly,
    boss2: lamprey.boss,
    blocks: [...jellyBlocks, ...lamprey.blocks],
  }
}

/** Создание арены любого из трёх вариантов дуо-босса */
export function buildDuoBossArena(
  w: number,
  h: number,
  top: number,
  kind: DuoBossKind,
  hp?: number
): DuoBossArena {
  switch (kind) {
    case "cryo_tandem":
      return buildCryoTandem(w, h, hp)
    case "reef_hunters":
      return buildReefHunters(w, h, hp)
    case "electric_council":
      return buildElectricCouncil(w, h, top, hp)
  }
}
