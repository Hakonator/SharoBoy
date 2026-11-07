/**
 * Логика босса: патрулирование, орбита миньонов, дроп бонусов,
 * получение урона и смерть с цепочкой взрывов.
 * Система не знает о фазах игры — всё взаимодействие через BossHost.
 */
import type { Effects } from "./effects"
import type { SFX } from "./audio"
import type { Block, BossState, PaddleState, PowerType, PowerUp } from "./types"
import { clamp, rand } from "./utils"
import { stepJellyfish } from "./bossJelly"
import { stepCrab } from "./bossCrab"
import { stepChrono } from "./bossChrono"
import { clearCryo, cryoTurbinesAlive, stepCryoDrone } from "./bossCryo"
import { clearLamprey, lampreyDamageMult, lampreyHeadExposed, stepLamprey } from "./bossLamprey"
import { clearKraken, rebirthKraken, stepKraken } from "./bossKraken"
import { bossPhases, BOSS_LAST_STAND_AT, type BossPhases } from "./bossVariants"

/**
 * Множитель интервала бомб при мутаторе «Ярость бездны» (`boss_fury`):
 * 0.7 — бомбы летят на 30% чаще на всех стадиях боя.
 */
export const BOSS_FURY_BOMB_MULT = 0.7

/**
 * «Последний рубеж»: во сколько раз чаще босс бросает бомбы после включения.
 * Порог HP — `BOSS_LAST_STAND_AT` (см. bossVariants), событие одноразовое.
 */
export const LAST_STAND_BOMB_MULT = 0.6
/** Сколько миньонов подкрепления появляется на орбите в последнем рубеже. */
export const LAST_STAND_MINIONS = 2
/** Радиус орбиты и скорость подкрепления (как у штатных миньонов арены). */
export const LAST_STAND_ORBIT_RADIUS = 120
export const LAST_STAND_ORBIT_SPEED = 1.05

/** Хост-интерфейс: то, что системе босса нужно от движка. */
export interface BossHost {
  readonly w: number
  readonly h: number
  /** Верхняя граница доступной шару игровой зоны. */
  readonly blockTop: number
  readonly time: number
  shake: number
  hitStop: number
  flash: number
  blocks: Block[]
  readonly powers: PowerUp[]
  readonly boomQueue: { x: number; y: number; at: number }[]
  readonly paddle: PaddleState
  fx: Effects
  sfx: SFX
  /** Состояние босса, которому принадлежит арена (нужно реваншу головы миноги). */
  readonly bossState?: BossState | null
  /** Начисление очков без попапа и проверки рекорда (как в damageBoss/killBoss). */
  addRawScore(n: number): void
  /** Убийство босса засчитано (статистика партии для достижений). */
  onBossKilled(): void
  pushHud(): void
  /**
   * Досрочная смерть босса по правилу его собственной механики (сбитая голова
   * миноги). Обрабатывается штатным `BossSystem.kill()`, чтобы цепочка взрывов,
   * уборка арены и дроп бонусов остались едиными.
   */
  killBoss(target?: BossState): void
  /** Мутатор «Ярость бездны»: босс бросает бомбы заметно чаще. */
  bossFuryActive?(): boolean
  /** Мутатор «Сухой закон»: штатный дроп бонусов из босса отключён. */
  powersDisabled?(): boolean
}

export class BossSystem {
  boss: BossState | null = null
  boss2: BossState | null = null
  /** Информация о павшем партнере для отображения поверженного статуса на полоске здоровья. */
  lastDefeatedPartner?: { name: string; maxHp: number; color: string } | null = null
  /** Фазы текущего боя (углубляются на высоком ярусе/мутаторах, см. bossVariants). */
  phases: BossPhases = bossPhases(null)
  /** Кулдаун урона от оружия (лазер/ракеты), чтобы не сносить босса мгновенно. */
  private weaponHitCd = 0

  constructor(private readonly g: BossHost) {}

  get bosses(): BossState[] {
    return [this.boss, this.boss2].filter((b): b is BossState => Boolean(b && (!b.hp || b.hp > 0)))
  }

  /** Фазы боя по варианту босса: вызывается при спавне арены. */
  setPhases(variant: Parameters<typeof bossPhases>[0]) {
    this.phases = bossPhases(variant)
  }

  spawn(boss: BossState, boss2: BossState | null = null) {
    this.boss = boss
    this.boss2 = boss2
    this.lastDefeatedPartner = null
  }

  clear() {
    this.boss = null
    this.boss2 = null
    this.lastDefeatedPartner = null
  }

  /** Патрулирование, разгон миньонов по орбите, периодический дроп бонусов. */
  step(dt: number) {
    const list = [this.boss, this.boss2].filter((b): b is BossState => Boolean(b && b.hp > 0))
    if (list.length === 0) return

    for (const bo of list) {
      bo.t += dt
      bo.flash = Math.max(0, bo.flash - dt * 4)
      // Порог агрессии: настраивается вариантом босса (angryAt), по умолчанию —
      // осьминог и медуза «злятся» при половине здоровья, остальные — при 40%.
      const angryAt = bo.angryAt ?? (bo.isOctopus || bo.isJellyfish ? 0.5 : 0.4)
      const frac = bo.hp / Math.max(1, bo.maxHp)
      const angry = frac < angryAt || Boolean(bo.lastStand)
      /* Углублённые фазы (высокий ярус Акта, мутаторы): до «злой» фазы бой идёт
         через промежуточную — поведение уже наполовину агрессивное, атаки чаще. */
      const mid = this.phases.count > 1 && frac < this.phases.midAt && !angry
      // rage 0 — спокойная фаза, 0.5 — промежуточная, 1 — «злая»
      const rage = angry ? 1 : mid ? this.phases.midMix : 0
      // Смена фазы — событие боя: у финальных боссов она звучит своим акцентом
      // (Кракен — гул бездны, Хронос — тик-так), у остальных — общим «колоколом».
      if (angry && !bo.angryPhase) {
        bo.angryPhase = true
        this.g.sfx.bossPhase(
          bo.isChrono ? "chrono" : bo.isOctopus || bo.isJellyfish ? "kraken" : "king"
        )
        this.g.sfx.setBattleIntensity?.("angry")
      }
      /* «Последний рубеж»: одноразовое событие внутри «злой» фазы (порог ниже
         любого angryAt). Бомбы летят чаще, на орбите появляется подкрепление,
         играют баннер и кольца. Боссы без бомб и миньонов получают только
         визуальный сигнал — баланс их боя не меняется. */
      const lastStandAt = bo.lastStandAt ?? BOSS_LAST_STAND_AT
      if (!bo.lastStand && frac < lastStandAt) {
        bo.lastStand = true
        this.startLastStand(bo)
      }
      const amp =
        bo.duoOffset !== undefined
          ? clamp(this.g.w * 0.16, 60, 180)
          : clamp(this.g.w * 0.26, 120, 420)
      /* Патруль по горизонтали */
      const calmFreq = bo.isJellyfish ? 0.45 : 0.6
      const angryFreq = bo.isOctopus ? 1.5 : bo.isJellyfish ? 1 : 1.1
      const targetFreq = calmFreq + (angryFreq - calmFreq) * rage
      if (bo.swayFreq === undefined || bo.swayPhase === undefined) {
        bo.swayFreq = 0.6
        bo.swayPhase = 0.6 * bo.t
      }
      bo.swayFreq += (targetFreq - bo.swayFreq) * Math.min(1, dt * 2.5)
      bo.swayPhase += bo.swayFreq * dt
      const center = bo.duoOffset !== undefined ? this.g.w / 2 + bo.duoOffset : this.g.w / 2
      bo.x = center + Math.sin(bo.swayPhase) * amp

      if (bo.isJellyfish) {
        stepJellyfish(this.g, bo, angry, dt)
      } else if (bo.isCrab) {
        bo.y = bo.baseY + Math.sin(bo.t * 1.5) * 16
        stepCrab(this.g, bo, angry, dt)
      } else if (bo.isChrono) {
        bo.y = bo.baseY + Math.sin(bo.t * 1.4) * 18
        stepChrono(this.g, bo, angry, dt)
      } else if (bo.isCryo) {
        bo.y = bo.baseY + Math.sin(bo.t * 1.5) * 18 * rage
        stepCryoDrone(this.g, bo, angry, dt)
      } else if (bo.isLamprey) {
        stepLamprey(this.g, bo, angry, dt)
      } else if (bo.isKraken) {
        bo.y = bo.baseY + Math.sin(bo.t * 1.4) * 20
        stepKraken(this.g, bo, angry, dt)
      } else {
        bo.y = bo.baseY + Math.sin(bo.t * 1.7) * 22
      }

      bo.dropTimer -= dt
      if (bo.dropTimer <= 0) {
        bo.dropTimer = (angry ? 3.6 : 5) * (this.phases.count > 1 ? 0.8 : 1)
        const types: PowerType[] = ["fast", "shrink", "fast", "shrink", "fast"]
        if (!this.g.powersDisabled?.()) {
          this.g.powers.push({
            x: bo.x,
            y: bo.y + bo.r + 10,
            vy: 150,
            type: types[Math.floor(Math.random() * types.length)],
            t: 0,
          })
        }
      }

      const bombEvery = bo.bombEvery ?? (bo.isOctopus ? 5.2 : 0)
      if (bombEvery > 0) {
        const furyMult = this.g.bossFuryActive?.() ? BOSS_FURY_BOMB_MULT : 1
        const lastStandMult = bo.lastStand ? LAST_STAND_BOMB_MULT : 1
        if (bo.bombTimer === undefined) {
          bo.bombTimer = bombEvery * furyMult * lastStandMult - dt
        } else {
          bo.bombTimer -= dt
          if (bo.lastStand && !bo.lastStandBombAccelerated) {
            bo.lastStandBombAccelerated = true
            bo.bombTimer *= LAST_STAND_BOMB_MULT
          }
        }
        if (bo.bombTimer <= 0) {
          const stage = angry ? bombEvery / 2 : mid ? bombEvery * 0.7 : bombEvery
          bo.bombTimer = stage * furyMult * lastStandMult
          const paddle = this.g.paddle
          const dx = paddle.x - bo.x
          const dy = paddle.y - bo.y
          const dist = Math.sqrt(dx * dx + dy * dy) || 1
          const speed = 200
          this.g.blocks.push({
            x: bo.x,
            y: bo.y + bo.r + 5,
            rx: 18,
            ry: 18,
            rot: 0,
            circle: true,
            hp: 1,
            maxHp: 1,
            tier: 1,
            flash: 0,
            seed: Math.random() * 1000,
            dead: false,
            x0: bo.x,
            swayAmp: 0,
            swayFreq: 0,
            swayPh: 0,
            bomb: true,
            splits: false,
            bombVx: (dx / dist) * speed,
            bombVy: (dy / dist) * speed,
            hitsPaddle: true,
          } as Block & { bombVx: number; bombVy: number; hitsPaddle: true })
        }
      }
    }

    const mainBo = this.boss ?? this.boss2
    if (mainBo) {
      for (const b of this.g.blocks) {
        const m = b.minionOrbit
        if (!m) continue
        const owner = b.ownerBossId === 2 ? (this.boss2 ?? mainBo) : (this.boss ?? mainBo)
        m.ang += m.dir * m.speed * dt * (1 + 0.6 * (owner.angryPhase ? 1 : 0))
        b.x = clamp(owner.x + Math.cos(m.ang) * m.rad, b.rx + 4, this.g.w - b.rx - 4)
        b.y = clamp(owner.y + Math.sin(m.ang) * m.rad * 0.55, b.ry + 4, this.g.h * 0.8)
      }
    }
  }

  /**
   * Событие «последнего рубежа»: баннер, кольца, звук, подкрепление на орбите.
   * Вызывается ровно один раз за бой (флаг `boss.lastStand` ставится до вызова).
   */
  private startLastStand(bo: BossState) {
    const g = this.g
    // Подкрепление — обычные миньоны орбиты: их движение и добивание уже
    // обрабатывает штатный цикл (boss.step / damageBlock / kill).
    const orbit = Math.min(LAST_STAND_ORBIT_RADIUS, Math.max(0, (bo.baseY - g.blockTop) / 1.6))
    if (orbit > 0) {
      for (let i = 0; i < LAST_STAND_MINIONS; i++) {
        g.blocks.push({
          x: bo.x,
          y: bo.y,
          rx: 15,
          ry: 15,
          rot: 0,
          circle: true,
          hp: 2,
          maxHp: 2,
          tier: 2,
          flash: 1,
          seed: Math.random() * 1000,
          dead: false,
          x0: bo.x,
          swayAmp: 0,
          swayFreq: 0,
          swayPh: 0,
          bomb: false,
          splits: false,
          minionOrbit: {
            ang: (i * Math.PI * 2) / LAST_STAND_MINIONS,
            rad: orbit,
            dir: i % 2 ? 1 : -1,
            speed: LAST_STAND_ORBIT_SPEED,
          },
        })
      }
    }
    g.fx.popups.push({
      x: bo.x,
      y: bo.y - bo.r - 26,
      text: "ПОСЛЕДНИЙ РУБЕЖ!",
      color: "#ff2a6d",
      t: 0,
      size: 26,
    })
    g.fx.rings.push({ x: bo.x, y: bo.y, r: 12, maxR: 220, color: "rgba(255,42,109,0.9)", t: 0 })
    g.fx.rings.push({ x: bo.x, y: bo.y, r: 6, maxR: 150, color: "rgba(255,201,77,0.8)", t: 0 })
    g.fx.burst(bo.x, bo.y, "#ff2a6d", 28, 340)
    g.shake = Math.min(g.shake + 10, 16)
    g.flash = Math.max(g.flash, 0.5)
    g.sfx.setBattleIntensity?.("last_stand")
    g.sfx.power()
    g.pushHud()
  }

  /** Урон боссу; fromWeapon — от лазера/ракет (с кулдауном), иначе от шара; isCrit — критический урон ×3. */
  damage(dmg: number, fromWeapon: boolean, isCrit = false, target?: BossState) {
    let bo = target
    if (!bo || bo.hp <= 0) {
      if (this.boss && this.boss.hp > 0) {
        bo = this.boss
      } else if (this.boss2 && this.boss2.hp > 0) {
        bo = this.boss2
      } else {
        return
      }
    }
    if (fromWeapon && this.g.time < this.weaponHitCd) return
    this.weaponHitCd = this.g.time + 0.08

    // Боссы со щупальцами: тело неуязвимо, пока живы хотя бы некоторые
    // щупальца/отростки (в каждом несколько сегментов; если все сегменты
    // щупальца уничтожены — щупальце считается мёртвым).
    if (bo.isOctopus || bo.isJellyfish || (bo.isKraken && bo.krakenPhase === 1)) {
      const tentacles = this.g.blocks.filter(
        (b) =>
          b.isTentacle &&
          !b.dead &&
          (bo.ownerBossId === undefined ||
            b.ownerBossId === undefined ||
            b.ownerBossId === bo.ownerBossId)
      ) as (Block & {
        tentacleId: number
      })[]
      // Считаем, сколько щупалец ещё имеют живые сегменты.
      const aliveIds = new Set<number>()
      for (const t of tentacles) aliveIds.add(t.tentacleId)
      if (aliveIds.size > 0) {
        // Есть живые щупальца — урон по телу заблокирован.
        this.g.sfx.brick(1)
        this.g.fx.burst(bo.x, bo.y, bo.isKraken ? "#c084fc" : "#ff5ca8", 5, 110)
        return
      }
    } else if (bo.isCrab) {
      const liveClaws = this.g.blocks.filter(
        (b) =>
          b.isClaw &&
          !b.dead &&
          (bo.ownerBossId === undefined ||
            b.ownerBossId === undefined ||
            b.ownerBossId === bo.ownerBossId)
      )
      // Если обе клешни ещё имеют целые сегменты — прямой урон отражается
      if (liveClaws.length >= 4) {
        this.g.sfx.brick(1)
        this.g.fx.burst(bo.x, bo.y, "#ffaa00", 6, 140)
        return
      }
    } else if (bo.isCryo) {
      /* Турбины-тарелки отклоняют удар: пока ОБА борта целы, корпус неуязвим.
         Снос любого звена борта (крепления или тарелки) открывает корпус —
         симметрично для left/right, как игрок и ожидает. */
      if (cryoTurbinesAlive(this.g.blocks, bo.ownerBossId) >= 2) {
        this.g.sfx.brick(1)
        this.g.fx.burst(bo.x, bo.y, "#a8e2ff", 6, 140)
        return
      }
    } else if (bo.isLamprey) {
      /* Минога: голова — смертельная точка (её снос убивает босса в
         `stepLamprey`), а хвост НЕ блокирует урон, а ослабляет его
         (`lampreyDamageMult`). */
      dmg *= lampreyDamageMult(this.g.blocks)
      if (!lampreyHeadExposed(this.g.blocks)) {
        // бьём по защищённому телу — видно, что удар ослаблен
        this.g.sfx.brick(1)
        this.g.fx.burst(bo.x, bo.y, "#9dff5c", 6, 140)
      }
    }

    const actualDmg = isCrit ? dmg * 3 : dmg
    bo.hp -= actualDmg
    bo.flash = 1
    if (isCrit) {
      this.g.sfx.brick(4)
      this.g.fx.burst(bo.x, bo.y, "#ff2a6d", 24, 320)
      this.g.fx.popups.push({
        x: bo.x,
        y: bo.y - bo.r - 20,
        text: `КРИТ ×3! -${Math.round(actualDmg)} 💥`,
        color: "#ff2a6d",
        t: 0,
        size: 24,
      })
      this.g.shake = Math.min(this.g.shake + 6, 12)
      this.g.hitStop = Math.max(this.g.hitStop, 0.06)
    } else {
      this.g.sfx.brick(3)
      this.g.fx.burst(
        bo.x + rand(-bo.r * 0.5, bo.r * 0.5),
        bo.y + rand(-bo.r * 0.3, bo.r * 0.3),
        bo.duoColor ?? "#ff5ca8",
        8,
        200
      )
    }
    this.g.addRawScore(isCrit ? 25 : 5)
    if (bo.hp <= 0) {
      if (bo.isKraken && bo.krakenPhase === 1) {
        rebirthKraken(this.g, bo)
      } else {
        this.kill(bo)
      }
    } else {
      this.g.pushHud()
    }
  }

  /** Смерть босса: взрыв, цепочка детонации миньонов/бомб, дроп бонусов или ярость партнёра. */
  kill(target?: BossState) {
    const bo = target ?? this.boss ?? this.boss2
    if (!bo) return

    const isPrimary = bo === this.boss
    const partner = isPrimary ? this.boss2 : this.boss
    const hasAlivePartner = Boolean(partner && partner.hp > 0)

    if (hasAlivePartner && partner) {
      this.lastDefeatedPartner = {
        name: bo.duoName ?? (isPrimary ? "БОСС 1" : "БОСС 2"),
        maxHp: bo.maxHp,
        color: bo.duoColor ?? "#ff477e",
      }
      if (isPrimary) {
        this.boss = partner
        this.boss2 = null
      } else {
        this.boss2 = null
      }
      // Переход выжившего партнера в режим ярости!
      partner.lastStand = true
      partner.angryPhase = true
      this.g.sfx.bossPhase?.("kraken")
      this.g.fx.burst(partner.x, partner.y, "#ff2a6d", 28, 340)
      this.g.fx.popups.push({
        x: partner.x,
        y: partner.y - partner.r - 28,
        text: "ЯРОСТЬ ПАРТНЕРА! ⚡",
        color: "#ff2a6d",
        t: 0,
        size: 26,
      })
      this.g.shake = Math.min(this.g.shake + 12, 18)
    } else {
      this.boss = null
      this.boss2 = null
      this.g.onBossKilled()
    }

    if (bo.isLamprey) clearLamprey(this.g.blocks, bo.ownerBossId)
    if (bo.isCryo) clearCryo(this.g.blocks, bo.ownerBossId)
    if (bo.isKraken) clearKraken(this.g.blocks)

    this.g.addRawScore(1500)
    this.g.hitStop = Math.max(this.g.hitStop, 0.5)
    this.g.flash = 1
    this.g.shake = Math.min(this.g.shake + 14, 18)
    this.g.sfx.bossDie()
    this.g.fx.burst(bo.x, bo.y, bo.duoColor ?? "#ff5ca8", 40, 420)
    this.g.fx.burst(bo.x, bo.y, "#ffc94d", 24, 330)
    this.g.fx.rings.push({
      x: bo.x,
      y: bo.y,
      r: 20,
      maxR: 300,
      color: "rgba(255,92,168,0.85)",
      t: 0,
    })
    this.g.fx.popups.push({ x: bo.x, y: bo.y, text: "+1500", color: "#ffc94d", t: 0, size: 30 })

    let i = 0
    for (const b of [...this.g.blocks]) {
      const matchOwner = bo.ownerBossId !== undefined && b.ownerBossId === bo.ownerBossId
      const shouldBoom =
        matchOwner ||
        (!hasAlivePartner &&
          (b.minionOrbit ||
            b.bomb ||
            b.isTentacle ||
            b.isLampreySeg ||
            b.isCryoPart ||
            b.isClaw ||
            b.isKrakenShard))
      if (shouldBoom) {
        this.g.boomQueue.push({ x: b.x, y: b.y, at: this.g.time + 0.12 + i * 0.1 })
        b.hp = 0
        b.dead = true
        i++
      }
    }
    this.g.blocks = this.g.blocks.filter((b) => !b.dead)
    this.g.pushHud()
  }

  killBoss(target?: BossState) {
    this.kill(target)
  }
}
