import type { Game } from "../game"
import type { Ball } from "../types"
import type { BossHost } from "../boss"
import type { PowersWorld } from "../powers"
import type { PhysicsWorld } from "../physics"
import type { WeaponsWorld } from "../weapons"
import { queueSparkChain, sparkChainTargets } from "../physics/spark"
import { hasModifier } from "../campaignModifiers"
import {
  recordChallengeArmor,
  recordChallengeChain,
  recordChallengeCrit,
  recordChallengePower,
  recordChallengeCombo,
  recordChallengeShieldLost,
} from "../campaignChallenges"
import { recordQuestProgress } from "../dailyQuests"
import {
  isAbsoluteBulwarkActive,
  isChainResonanceActive,
  isGravitationalJuggernautActive,
  isKineticSniperActive,
  isSupernovaActive,
  isThermalShockActive,
  isThermalLanceActive,
  isCryoPlasmaActive,
  isThunderBladeActive,
} from "../synergies"
import { triggerHaptic } from "../haptics"
import { gainEndlessXp, getBlockDestructionXp } from "../endlessXp"
import {
  fireGoldenVortexBarrage,
  getBiogelCatalystDropBonus,
  getBiogelMagnetRadius,
  getChronoDamperDamageMultiplier,
  getChronoDamperSpeedMultiplier,
  getKineticImpulseDamageBonus,
} from "../endlessMutations"

import { addCoins } from "./progress"
import { pushHud } from "./hudSync"
import { blockSpawnTop, blockTop } from "./paddleControl"
import { isDebugEffectActive } from "./debug"
import { damageMiniboss } from "./minibossRuntime"
import { addRawScore, addScore, gameModifiers, onBombHitPaddle, onBossKilled } from "./runFlow"

export function makeBossHost(g: Game): BossHost {
  return {
    get w() {
      return g.w
    },
    get h() {
      return g.h
    },
    get blockTop() {
      return blockTop(g)
    },
    get time() {
      return g.time
    },
    get shake() {
      return g.shake
    },
    set shake(v) {
      g.shake = v
    },
    get hitStop() {
      return g.hitStop
    },
    set hitStop(v) {
      g.hitStop = v
    },
    get flash() {
      return g.flash
    },
    set flash(v) {
      g.flash = v
    },
    get blocks() {
      return g.blocks
    },
    set blocks(v) {
      g.blocks = v
    },
    get powers() {
      return g.powers
    },
    get boomQueue() {
      return g.boomQueue
    },
    get bossState() {
      return g.bossSys.boss
    },
    paddle: g.paddle,
    fx: g.fx,
    sfx: g.sfx,
    addRawScore: (n) => addRawScore(g, n),
    onBossKilled: () => onBossKilled(g),
    pushHud: () => pushHud(g),
    killBoss: () => g.bossSys.kill(),
    bossFuryActive: () => hasModifier(gameModifiers(g), "boss_fury"),
    powersDisabled: () => hasModifier(gameModifiers(g), "no_powers"),
  }
}
/** Хост для PowersSystem: таймеры спавна, поля эффектов и последствия. */
export function makePowersHost(g: Game): PowersWorld {
  return {
    get mode() {
      return g.mode
    },
    get w() {
      return g.w
    },
    get h() {
      return g.h
    },
    get time() {
      return g.time
    },
    get blockTop() {
      return blockTop(g)
    },
    get blockSpawnTop() {
      return blockSpawnTop(g)
    },
    paddle: g.paddle,
    get balls() {
      return g.balls
    },
    get blocks() {
      return g.blocks
    },
    get boss() {
      return g.bossSys.boss
    },
    get blocksInitial() {
      return g.blocksInitial
    },
    get powers() {
      return g.powers
    },
    set powers(v) {
      g.powers = v
    },
    get spawnTimer() {
      return g.spawnTimer
    },
    set spawnTimer(v) {
      g.spawnTimer = v
    },
    get skyDropTimer() {
      return g.skyDropTimer
    },
    set skyDropTimer(v) {
      g.skyDropTimer = v
    },
    get wideUntil() {
      return g.wideUntil
    },
    set wideUntil(v) {
      g.wideUntil = v
    },
    get slowUntil() {
      return g.slowUntil
    },
    set slowUntil(v) {
      g.slowUntil = v
    },
    get fastUntil() {
      return g.fastUntil
    },
    set fastUntil(v) {
      g.fastUntil = v
    },
    get shrinkUntil() {
      return g.shrinkUntil
    },
    set shrinkUntil(v) {
      g.shrinkUntil = v
    },
    get rocketUntil() {
      return g.rocketUntil
    },
    set rocketUntil(v) {
      g.rocketUntil = v
    },
    get fireUntil() {
      return g.fireUntil
    },
    set fireUntil(v) {
      g.fireUntil = v
    },
    get frostUntil() {
      return g.frostUntil
    },
    set frostUntil(v) {
      g.frostUntil = v
    },
    get sparkUntil() {
      return g.sparkUntil
    },
    set sparkUntil(v) {
      g.sparkUntil = v
    },
    get pierceUntil() {
      return g.pierceUntil
    },
    set pierceUntil(v) {
      g.pierceUntil = v
    },
    get explosiveUntil() {
      return g.explosiveUntil
    },
    set explosiveUntil(v) {
      g.explosiveUntil = v
    },
    get bigUntil() {
      return g.bigUntil
    },
    set bigUntil(v) {
      g.bigUntil = v
    },
    get magnetUntil() {
      return g.magnetUntil
    },
    set magnetUntil(v) {
      g.magnetUntil = v
    },
    get magneticPaddleUntil() {
      return g.magneticPaddleUntil
    },
    set magneticPaddleUntil(v) {
      g.magneticPaddleUntil = v
    },
    get laserArmed() {
      return g.laserArmed
    },
    set laserArmed(v) {
      g.laserArmed = v
    },
    get laserArmedUntil() {
      return g.laserArmedUntil
    },
    set laserArmedUntil(v) {
      g.laserArmedUntil = v
    },
    paddleShape: () => g.paddleShapeKind(),
    get shield() {
      return g.shield
    },
    set shield(v) {
      g.shield = v
    },
    get lives() {
      return g.lives
    },
    set lives(v) {
      g.lives = v
    },
    get shake() {
      return g.shake
    },
    set shake(v) {
      g.shake = v
    },
    fx: g.fx,
    sfx: g.sfx,
    addCoins: (n) => addCoins(g, n),
    gainXp: (amount) => {
      if (g.mode === "endless" && g.endlessXp) {
        gainEndlessXp(g, amount)
      }
    },
    get endlessThreatTime() {
      return g.endlessThreatTime
    },
    get xpCoinChance() {
      const catalystBonus = getBiogelCatalystDropBonus(g.endlessUpgrades?.biogel_catalyst ?? 0)
      return Math.min(1.0, 0.25 + catalystBonus)
    },
    get biogelMagnetRadius() {
      if (g.endlessEvolutions?.golden_vortex) return 3000
      return getBiogelMagnetRadius(g.endlessUpgrades?.biogel_magnet ?? 0)
    },
    onCatchXpCoin: () => {
      if (g.endlessEvolutions?.golden_vortex) {
        g.endlessVortexCoins = (g.endlessVortexCoins ?? 0) + 1
        if (g.endlessVortexCoins >= 10) {
          g.endlessVortexCoins = 0
          fireGoldenVortexBarrage(g)
        }
      }
    },
    addScore: (n, x, y, color, size) => addScore(g, n, x, y, color, size),
    isIronman: () => hasModifier(gameModifiers(g), "ironman"),
    powersDisabled: () => hasModifier(gameModifiers(g), "no_powers"),
    /** Игрок подобрал бонус: цель «Охотник за бонусами» двигается только на настоящих бонусах. */
    onPowerPicked: (type) => {
      if (type === "coin" || type === "xp_coin") return
      // Задания дня: «Собиратель» считает любые бонусы, кроме монет.
      recordQuestProgress({ powerUps: 1 })
      if (!g.activeChallenge) return
      recordChallengePower(g.activeChallenge, () => {
        g.fx.popups.push({
          x: g.w / 2,
          y: g.h * 0.44,
          text: "ЦЕЛЬ ПО БОНУСАМ ДОСТИГНУТА! 🎁",
          color: "#ffd700",
          t: 0,
          size: 22,
        })
        g.sfx.win()
        pushHud(g)
      })
    },
    pushHud: () => pushHud(g),
    get buffDurationMult() {
      return 1 + 0.25 * (g.upgrades.buffDuration ?? 0)
    },
    get coinMagnetLevel() {
      if (g.campaignModules?.coinMagnet) return 2
      return g.upgrades.coinMagnet ?? 0
    },
  }
}

/** Хост для Physics: кинематика ракетки/шара, предикаты эффектов, колбэки. */
export function makePhysicsHost(g: Game): PhysicsWorld {
  const anchorOriginalSpeed = new WeakMap<Ball, number>()
  return {
    get aimAngle() {
      return g.aimAngle
    },
    get w() {
      return g.w
    },
    get h() {
      return g.h
    },
    get time() {
      return g.time
    },
    get blockTop() {
      return blockTop(g)
    },
    get blockSpawnTop() {
      return blockSpawnTop(g)
    },
    get debugBallDamage() {
      const baseDmg = g.debugBallDamage
      const kineticBonus = getKineticImpulseDamageBonus(g.endlessUpgrades?.kinetic_impulse ?? 0)
      const chronoMult = getChronoDamperDamageMultiplier(g.endlessUpgrades?.chrono_damper ?? 0)
      return Math.round((baseDmg + kineticBonus) * chronoMult)
    },
    get chronoDamperMult() {
      return getChronoDamperSpeedMultiplier(g.endlessUpgrades?.chrono_damper ?? 0)
    },
    paddle: g.paddle,
    get blocksInitial() {
      return g.blocksInitial
    },
    get boss() {
      return g.bossSys.boss
    },
    get bosses() {
      return g.bossSys.bosses
    },
    input: g.input,
    get balls() {
      if (g.campaignRelics?.relicAnchor) {
        const isLastLife = g.lives === 1
        for (const b of g.balls) {
          if (isLastLife && !anchorOriginalSpeed.has(b)) {
            anchorOriginalSpeed.set(b, b.speed)
            b.speed *= 0.85
          } else if (!isLastLife && anchorOriginalSpeed.has(b)) {
            b.speed = anchorOriginalSpeed.get(b)!
            anchorOriginalSpeed.delete(b)
          }
        }
      }
      return g.balls
    },
    get blocks() {
      return g.blocks
    },
    set blocks(v) {
      g.blocks = v
    },
    get powers() {
      return g.powers
    },
    get boomQueue() {
      return g.boomQueue
    },
    get shield() {
      return g.shield
    },
    set shield(v) {
      g.shield = v
    },
    get lives() {
      return g.lives
    },
    get lastClutchTime() {
      return g.lastClutchTime
    },
    set lastClutchTime(v) {
      g.lastClutchTime = v
    },
    get combo() {
      return g.combo
    },
    set combo(v) {
      g.combo = v
      if (v > g.runMaxCombo) g.runMaxCombo = v
      if (g.campaignRelics?.relicKindle && g.combo >= 5) {
        g.fireUntil = Math.max(g.fireUntil, g.time + 3)
      }
    },
    get shake() {
      return g.shake
    },
    set shake(v) {
      g.shake = v
    },
    get hitStop() {
      return g.hitStop
    },
    set hitStop(v) {
      g.hitStop = v
    },
    get flash() {
      return g.flash
    },
    set flash(v) {
      g.flash = v
    },
    fx: g.fx,
    sfx: g.sfx,
    fireActive: () =>
      g.time < g.fireUntil || (Boolean(g.campaignRelics?.relicFire) && g.combo >= 3),
    pierceActive: () => g.time < g.pierceUntil || Boolean(g.endlessEvolutions?.static_railgun),
    explosiveActive: () =>
      g.time < g.explosiveUntil ||
      (g.mode === "endless" && (g.endlessUpgrades?.explosive_payload ?? 0) > 0) ||
      Boolean(g.endlessEvolutions?.void_supernova),
    bigActive: () => g.time < g.bigUntil,
    frostActive: () => g.time < g.frostUntil,
    sparkActive: () =>
      g.time < g.sparkUntil ||
      (g.mode === "endless" && (g.endlessUpgrades?.electric_cascade ?? 0) > 0) ||
      Boolean(g.endlessEvolutions?.static_railgun),
    isVoidSupernovaActive: () => Boolean(g.endlessEvolutions?.void_supernova),
    isStaticRailgunActive: () => Boolean(g.endlessEvolutions?.static_railgun),
    explosivePayloadLevel: () => g.endlessUpgrades?.explosive_payload ?? 0,
    electricCascadeLevel: () => g.endlessUpgrades?.electric_cascade ?? 0,
    get sparkQueue() {
      return g.sparkQueue
    },
    slowActive: () => g.time < g.slowUntil,
    fastActive: () => g.time < g.fastUntil,
    magnetActive: () => g.time < g.magnetUntil,
    magneticPaddleActive: () => g.time < g.magneticPaddleUntil,
    paddleRotatable: () =>
      Boolean(
        ((g.upgrades.paddleRotation ?? 0) > 0 && g.tacticalModules.paddleRotation) ||
        isDebugEffectActive(g, "paddleRotation")
      ),
    aimGuideActive: () => g.isAimGuideActive(),
    bounceGuideActive: () => g.isBounceGuideActive(),
    wideActive: () => g.time < g.wideUntil,
    shrinkActive: () => g.time < g.shrinkUntil,
    paddleShape: () => g.paddleShapeKind(),
    get bossCleanHits() {
      return g.bossCleanHits
    },
    set bossCleanHits(v) {
      g.bossCleanHits = v
    },
    resetBossCleanHits: () => {
      g.bossCleanHits = 0
    },
    get comboMasterLevel() {
      if (g.campaignModules?.comboMaster) return 2
      return g.upgrades.comboMaster ?? 0
    },
    get relicCombo() {
      return Boolean(g.campaignRelics?.relicCombo)
    },
    addScore: (n, x, y, color, size) => addScore(g, n, x, y, color, size),
    dropPower: (x, y) => g.powersSys.dropPower(x, y),
    damageBoss: (dmg, fromWeapon, isCrit, target) => {
      g.bossSys.damage(dmg, fromWeapon, isCrit, target)
      if (g.mode === "endless" && g.endlessXp) {
        gainEndlessXp(g, Math.max(1, Math.round(dmg)))
      }
      if (isCrit) {
        g.runCritHits++
        triggerHaptic("heavy", g.settings?.haptics)
        if (g.activeChallenge) {
          recordChallengeCrit(g.activeChallenge, () => {
            g.fx.popups.push({
              x: g.w / 2,
              y: g.h * 0.45,
              text: "ЦЕЛЬ КРИТОВ ДОСТИГНУТА! 🎯",
              color: "#ffd700",
              t: 0,
              size: 22,
            })
            g.sfx.win()
          })
          pushHud(g)
        }
      }
    },
    damageMiniboss: (dmg, block) => {
      damageMiniboss(g, dmg, block)
      if (g.mode === "endless" && g.endlessXp) {
        gainEndlessXp(g, Math.max(1, Math.round(dmg)))
      }
    },
    onBombHitPaddle: () => onBombHitPaddle(g),
    chargedBounceActive: () =>
      Boolean(
        g.settings.chargedBounce &&
        (g.time < g.chargedImpulseUntil || (g.paddle.charge ?? 0) >= 1.0)
      ),
    consumeChargedBounce: () => {
      g.chargedImpulseUntil = 0
      if (g.paddle.charge) g.paddle.charge = 0
      g.input.clearCharge()
    },
    onShieldBreak: () => {
      triggerHaptic("damage", g.settings?.haptics)
      if (g.activeChallenge) {
        recordChallengeShieldLost(g.activeChallenge, () => {
          g.fx.popups.push({
            x: g.w / 2,
            y: g.h * 0.42,
            text: "ИСПЫТАНИЕ ПРОВАЛЕНО: ЩИТ ПОТЕРЯН!",
            color: "#f87171",
            t: 0,
            size: 20,
          })
          g.sfx.loseLife()
          pushHud(g)
        })
      }
      if (g.campaignRelics?.relicFrost) {
        g.frostUntil = Math.max(g.frostUntil, g.time + 6)
        g.fireUntil = 0
        g.sparkUntil = 0
        g.sfx.power()
        g.fx.popups.push({
          x: g.w / 2,
          y: g.h * 0.42,
          text: "КРИО-РЕЗОНАТОР: МОРОЗ!",
          color: "#7dd3fc",
          t: 0,
          size: 16,
        })
      }
    },
    onPaddleBounce: () => {
      g.bossCleanHits = 0
      if (hasModifier(gameModifiers(g), "hyper_speed")) {
        for (const b of g.balls) {
          b.speed = Math.min(b.speed * 1.025, 1200)
        }
      }
      if (g.campaignRelics?.relicSpark) {
        g.campaignSparkBounceCount = (g.campaignSparkBounceCount ?? 0) + 1
        if (g.campaignSparkBounceCount >= 15) {
          g.campaignSparkBounceCount = 0
          const alive = g.blocks.filter((b) => !b.dead)
          if (alive.length > 0) {
            const sorted = [...alive].sort(
              (a, b) =>
                Math.hypot(a.x - g.paddle.x, a.y - g.paddle.y) -
                Math.hypot(b.x - g.paddle.x, b.y - g.paddle.y)
            )
            const target = sorted[0]
            queueSparkChain(
              g.sparkQueue,
              sparkChainTargets(g.blocks, target, { max: 4, radius: 120 }),
              { x: g.paddle.x, y: g.paddle.y - 10 },
              g.time
            )
            g.sfx.zap()
            g.fx.burst(g.paddle.x, g.paddle.y - 10, "#7cf5ff", 14, 190)
          }
        }
      }
    },
    onClutchSave: () => {
      g.runClutchSaves++
      triggerHaptic("save", g.settings?.haptics)
      // Задания дня: «На волоске» считает те же сэйвы у границы.
      recordQuestProgress({ clutchSaves: 1 })
      if (g.activeChallenge) {
        recordChallengeCrit(g.activeChallenge, () => {
          g.fx.popups.push({
            x: g.w / 2,
            y: g.h * 0.45,
            text: "ЦЕЛЬ КРИТОВ ДОСТИГНУТА! 🎯",
            color: "#ffd700",
            t: 0,
            size: 22,
          })
          g.sfx.win()
        })
        pushHud(g)
      }
    },
    onBlockDamage: (dmg, _block) => {
      if (g.activeChallenge) {
        recordChallengeCombo(g.activeChallenge, g.combo, () => {
          g.fx.popups.push({
            x: g.w / 2,
            y: g.h * 0.44,
            text: "СЕРИЯ КОМБО ДОСТИГНУТА! ⚡",
            color: "#fbbf24",
            t: 0,
            size: 22,
          })
          g.sfx.win()
          pushHud(g)
        })
      }
      if (g.mode === "endless" && g.endlessXp) {
        gainEndlessXp(g, Math.max(1, Math.round(dmg)))
      }
    },
    onBlockDestroyed: (tier = 1) => {
      g.runBlocksDestroyed++
      if (g.activeChallenge) {
        recordChallengeCombo(g.activeChallenge, g.combo, () => {
          g.fx.popups.push({
            x: g.w / 2,
            y: g.h * 0.44,
            text: "СЕРИЯ КОМБО ДОСТИГНУТА! ⚡",
            color: "#fbbf24",
            t: 0,
            size: 22,
          })
          g.sfx.win()
          pushHud(g)
        })
      }
      // Задания дня: счётчик общий с разбитыми блоками (T-059).
      recordQuestProgress({ blocksDestroyed: 1 })
      if (g.campaignModules?.rockets && g.combo >= 6 && g.combo % 3 === 0) {
        g.rocketUntil = Math.max(g.rocketUntil, g.time + 2.5)
      }
      if (g.mode === "endless" && g.endlessXp) {
        gainEndlessXp(g, getBlockDestructionXp(tier))
      }
    },
    /** Цепная мастер: один каскад = один шаг испытания, независимо от числа блоков. */
    onChainDetonation: () => {
      // Задания дня считают каскады независимо от того, идёт ли испытание.
      recordQuestProgress({ chainDetonations: 1 })
      if (!g.activeChallenge) return
      recordChallengeChain(g.activeChallenge, () => {
        g.fx.popups.push({
          x: g.w / 2,
          y: g.h * 0.44,
          text: "ЦЕЛЬ ПО ЦЕПЯМ ДОСТИГНУТА! 💥",
          color: "#ffd700",
          t: 0,
          size: 22,
        })
        g.sfx.win()
        pushHud(g)
      })
    },
    /** Взломщик брони: считаем снятые щиты блоков. */
    onArmorBroken: (units) => {
      if (!g.activeChallenge) return
      recordChallengeArmor(g.activeChallenge, units, () => {
        g.fx.popups.push({
          x: g.w / 2,
          y: g.h * 0.44,
          text: "БРОНЯ ВЗЛОМАНА! 🛡",
          color: "#ffd700",
          t: 0,
          size: 22,
        })
        g.sfx.win()
        pushHud(g)
      })
    },
    onCritHit: () => {
      if (g.activeChallenge) {
        recordChallengeCrit(g.activeChallenge, () => {
          g.fx.popups.push({
            x: g.w / 2,
            y: g.h * 0.45,
            text: "ЦЕЛЬ КРИТОВ ДОСТИГНУТА! 🎯",
            color: "#ffd700",
            t: 0,
            size: 22,
          })
          g.sfx.win()
        })
        pushHud(g)
      }
    },
    heavyGravityActive: () => hasModifier(gameModifiers(g), "heavy_gravity"),
    glassPaddleActive: () => hasModifier(gameModifiers(g), "glass_paddle"),
    invertedControlsActive: () => hasModifier(gameModifiers(g), "inverted_controls"),
    hyperSpeedActive: () => hasModifier(gameModifiers(g), "hyper_speed"),
    lowBounceActive: () => hasModifier(gameModifiers(g), "low_bounce"),
    isSniperActive: () => isKineticSniperActive(g),
    isChainResonanceActive: () => isChainResonanceActive(g),
    isJuggernautActive: () => isGravitationalJuggernautActive(g),
    isThermalShockActive: () => isThermalShockActive(g),
    isSupernovaActive: () => isSupernovaActive(g),
    isAbsoluteBulwarkActive: () => isAbsoluteBulwarkActive(g),
    isThermalLanceActive: () => isThermalLanceActive(g),
    isCryoPlasmaActive: () => isCryoPlasmaActive(g),
    isThunderBladeActive: () => isThunderBladeActive(g),
    haptic: (pattern) => triggerHaptic(pattern, g.settings?.haptics),
    onChargedBounce: () => {
      g.runChargedBounces = (g.runChargedBounces ?? 0) + 1
      triggerHaptic("medium", g.settings?.haptics)
    },
    pushHud: () => pushHud(g),
  }
}
/** Хост для WeaponsSystem: снаряды, поля лазера и урон делегируется системам. */
export function makeWeaponsHost(g: Game): WeaponsWorld {
  return {
    haptic: (pattern) => triggerHaptic(pattern, g.settings?.haptics),
    get time() {
      return g.time
    },
    paddle: g.paddle,
    get blocks() {
      return g.blocks
    },
    get boss() {
      return g.bossSys.boss
    },
    get bosses() {
      return g.bossSys.bosses
    },
    get projectiles() {
      return g.projectiles
    },
    set projectiles(v) {
      g.projectiles = v
    },
    get rocketUntil() {
      return g.rocketUntil
    },
    set rocketUntil(v) {
      g.rocketUntil = v
    },
    get weaponCd() {
      return g.weaponCd
    },
    set weaponCd(v) {
      g.weaponCd = v
    },
    get laserArmed() {
      return g.laserArmed
    },
    set laserArmed(v) {
      g.laserArmed = v
    },
    get laserArmedUntil() {
      return g.laserArmedUntil
    },
    set laserArmedUntil(v) {
      g.laserArmedUntil = v
    },
    get laserUntil() {
      return g.laserUntil
    },
    set laserUntil(v) {
      g.laserUntil = v
    },
    get laserWasOn() {
      return g.laserWasOn
    },
    set laserWasOn(v) {
      g.laserWasOn = v
    },
    // Пилоны оружия (лазер, ракеты) стоят на поверхности формы ракетки
    paddleShape: () => g.paddleShapeKind(),
    get shake() {
      return g.shake
    },
    set shake(v) {
      g.shake = v
    },
    get flash() {
      return g.flash
    },
    set flash(v) {
      g.flash = v
    },
    fx: g.fx,
    sfx: g.sfx,
    damageBlock: (b, dmg) => g.physics.damageBlock(b, dmg),
    damageBoss: (dmg, fromWeapon, target) => {
      g.bossSys.damage(dmg, fromWeapon, false, target)
      if (g.mode === "endless" && g.endlessXp) {
        gainEndlessXp(g, Math.max(1, Math.round(dmg)))
      }
    },
  }
}
