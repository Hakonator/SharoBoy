import { describe, expect, it, vi } from "vitest"

import { makeEnv } from "./campaignFlow.helpers"
import {
  createEndlessXpState,
  gainEndlessXp,
  getBlockDestructionXp,
  getRequiredXpForLevel,
  openLevelUpDraft,
} from "./endlessXp"
import type { Game } from "./game"

function setupEndlessGame(): Game {
  const { g } = makeEnv()
  const game = g as unknown as Game
  game.startEndless()
  game.draftSeed = 42
  return game
}

describe("endlessXp (T-073)", () => {
  describe("getRequiredXpForLevel", () => {
    it("рассчитывает корректную прогрессивную кривую опыта", () => {
      expect(getRequiredXpForLevel(1)).toBe(115) // 60 + 40 + 15
      expect(getRequiredXpForLevel(2)).toBe(180) // 60 + 80 + 39.585 -> 180
      expect(getRequiredXpForLevel(3)).toBe(250) // 60 + 120 + 69.83 -> 250
      expect(getRequiredXpForLevel(5)).toBe(403) // 60 + 200 + 142.78 -> 403
      expect(getRequiredXpForLevel(10)).toBe(837) // 60 + 400 + 376.78 -> 837
    })

    it("монотонно возрастает с каждым уровнем", () => {
      for (let lvl = 1; lvl < 30; lvl++) {
        expect(getRequiredXpForLevel(lvl + 1)).toBeGreaterThan(getRequiredXpForLevel(lvl))
      }
    })

    it("клампит некорректные уровни (<= 0) в уровень 1", () => {
      expect(getRequiredXpForLevel(0)).toBe(getRequiredXpForLevel(1))
      expect(getRequiredXpForLevel(-5)).toBe(getRequiredXpForLevel(1))
    })
  })

  describe("getBlockDestructionXp", () => {
    it("возвращает корректный опыт для тиров 1, 2, 3", () => {
      expect(getBlockDestructionXp(1)).toBe(10)
      expect(getBlockDestructionXp(2)).toBe(15)
      expect(getBlockDestructionXp(3)).toBe(20)
    })

    it("ограничивает тир коридором 1..3", () => {
      expect(getBlockDestructionXp(0)).toBe(10)
      expect(getBlockDestructionXp(5)).toBe(20)
    })
  })

  describe("createEndlessXpState", () => {
    it("создаёт чистое состояние опыта для уровня 1", () => {
      const state = createEndlessXpState()
      expect(state.level).toBe(1)
      expect(state.currentXp).toBe(0)
      expect(state.requiredXp).toBe(115)
      expect(state.totalXp).toBe(0)
    })
  })

  describe("gainEndlessXp", () => {
    it("игнорирует не-бесконечные режимы", () => {
      const game = setupEndlessGame()
      game.mode = "campaign"
      const res = gainEndlessXp(game, 100)
      expect(res.leveledUp).toBe(false)
      expect(game.endlessXp?.currentXp).toBe(0)
    })

    it("игнорирует нулевой или отрицательный опыт", () => {
      const game = setupEndlessGame()
      const res = gainEndlessXp(game, 0)
      expect(res.leveledUp).toBe(false)
      expect(game.endlessXp?.currentXp).toBe(0)

      gainEndlessXp(game, -20)
      expect(game.endlessXp?.currentXp).toBe(0)
    })

    it("накапливает опыт без Level Up при неполной шкале", () => {
      const game = setupEndlessGame()
      const res = gainEndlessXp(game, 50)
      expect(res.leveledUp).toBe(false)
      expect(game.endlessXp?.currentXp).toBe(50)
      expect(game.endlessXp?.totalXp).toBe(50)
      expect(game.endlessXp?.level).toBe(1)
      expect(game.waveDraft).toBeNull()
    })

    it("повышает уровень при заполнении шкалы и переносит остаток опыта", () => {
      const game = setupEndlessGame()
      const powerSfxSpy = vi.spyOn(game.sfx, "power")
      const releaseLockSpy = vi.spyOn(game.input, "releaseLock")

      // Порог уровня 1: 115 XP. Начисляем 130 XP -> Уровень 2, остаток 15 XP
      const res = gainEndlessXp(game, 130)
      expect(res.leveledUp).toBe(true)
      expect(res.newLevel).toBe(2)
      expect(res.levelsGained).toBe(1)
      expect(game.endlessXp?.level).toBe(2)
      expect(game.endlessXp?.currentXp).toBe(15)
      expect(game.endlessXp?.totalXp).toBe(130)
      expect(game.endlessXp?.requiredXp).toBe(getRequiredXpForLevel(2))

      // Проверяем открытие модалки черновика и эффекты
      expect(game.waveDraft).not.toBeNull()
      expect(game.waveDraft?.title).toContain("УРОВЕНЬ 2")
      expect(game.waveDraft?.level).toBe(2)
      expect(powerSfxSpy).toHaveBeenCalled()
      expect(game.paddle.vx).toBe(0)
      expect(game.input.pointerX).toBeNull()
      expect(releaseLockSpy).toHaveBeenCalled()
    })

    it("обрабатывает скачок сразу через несколько уровней", () => {
      const game = setupEndlessGame()
      // Ур 1 req: 115, Ур 2 req: 180, Ур 3 req: 250. Сумма 1..3 = 545.
      // Начисляем 600 XP -> Уровень 4, остаток 55 XP.
      const res = gainEndlessXp(game, 600)
      expect(res.leveledUp).toBe(true)
      expect(res.newLevel).toBe(4)
      expect(res.levelsGained).toBe(3)
      expect(game.endlessXp?.level).toBe(4)
      expect(game.endlessXp?.currentXp).toBe(55)
      // 1 уровень открылся сейчас, 2 остались в очереди
      expect(game.endlessPendingLevelUps).toBe(2)
    })

    it("ставит левелапы в очередь, если черновик уже был открыт", () => {
      const game = setupEndlessGame()
      // Открываем драфт
      openLevelUpDraft(game, 1)
      expect(game.waveDraft).not.toBeNull()

      // Получаем достаточно опыта для ещё одного левелапа
      const res = gainEndlessXp(game, 150)
      expect(res.leveledUp).toBe(true)
      expect(res.newLevel).toBe(2)
      // Не затирает уже открытый draft, а увеличивает очередь
      expect(game.endlessPendingLevelUps).toBe(1)
    })
  })

  describe("openLevelUpDraft", () => {
    it("не открывает выбор вне бесконечного режима", () => {
      const game = setupEndlessGame()
      game.mode = "campaign"
      expect(openLevelUpDraft(game, 2)).toBe(false)
      expect(game.waveDraft).toBeNull()
    })

    it("настраивает тактическую паузу и поля черновика", () => {
      const game = setupEndlessGame()
      const underwaterSpy = vi.spyOn(game.sfx, "setUnderwater")
      const opened = openLevelUpDraft(game, 5)
      expect(opened).toBe(true)
      expect(game.waveDraft).not.toBeNull()
      expect(game.waveDraft?.title).toBe("🧬 СИНТЕЗ МУТАЦИЙ // УРОВЕНЬ 5")
      expect(game.waveDraft?.level).toBe(5)
      expect(game.waveDraft?.options.length).toBeGreaterThan(0)
      expect(underwaterSpy).toHaveBeenCalledWith(true)
      expect(game.paddle.vx).toBe(0)
      expect(game.input.pointerX).toBeNull()
    })
  })

  describe("Чистый лист на старте Endless (T-073)", () => {
    it("сбрасывает покупные мета-апгрейды и начинает с 3 жизнями", () => {
      const { g } = makeEnv()
      const game = g as unknown as Game
      game.upgrades = { life: 3, laser: 2, magnet: 2, wide: 2 }
      game.tacticalModules.magnetStart = true

      game.startEndless()

      expect(game.lives).toBe(3)
      expect(game.shield).toBe(0)
      expect(game.paddleWidthMult).toBe(1)
      expect(game.laserArmed).toBe(false)
      expect(game.magnetUntil).toBe(0)
      expect(game.endlessXp?.level).toBe(1)
      expect(game.endlessPendingLevelUps).toBe(0)
    })
  })

  describe("Интеграция с физикой: урон и уничтожение блоков (T-073)", () => {
    it("начисляет опыт за урон по блоку и бонус за его уничтожение", () => {
      const game = setupEndlessGame()
      const targetBlock = game.blocks[0]
      expect(targetBlock).toBeDefined()
      targetBlock.hp = 2
      targetBlock.tier = 2

      const startXp = game.endlessXp?.currentXp ?? 0

      // Наносим 1 ед. урона без разрушения
      game.physics.damageBlock(targetBlock, 1)
      expect(game.endlessXp?.currentXp).toBe(startXp + 1)

      // Наносим добивающий урон: 1 ед. урона + бонус разрушения тира 2 (5 + 2*5 = 15 XP)
      game.physics.damageBlock(targetBlock, 1)
      expect(game.endlessXp?.currentXp).toBe(startXp + 1 + 1 + 15)
    })

    it("открывает модалку синтеза мутаций при наборе достаточного опыта и позволяет применить выбор", () => {
      const game = setupEndlessGame()
      expect(game.waveDraft).toBeNull()

      // Наносим урон, достаточный для уровня 2 (порог 115 XP)
      gainEndlessXp(game, 120)

      expect(game.endlessXp?.level).toBe(2)
      expect(game.waveDraft).not.toBeNull()
      expect(game.waveDraft?.title).toContain("СИНТЕЗ МУТАЦИЙ // УРОВЕНЬ 2")
      expect(game.waveDraft?.options.length).toBeGreaterThan(0)

      const optionToPick = game.waveDraft?.options[0] ?? null
      expect(optionToPick).not.toBeNull()

      // Игрок выбирает мутацию
      const pickResult = game.pickWaveDraft(optionToPick)
      expect(pickResult).toBe(true)
      expect(game.draftModifiers).toContain(optionToPick)
      expect(game.waveDraft).toBeNull()
    })

    it("поимка xp_coin ракеткой пополняет шкалу опыта на +25 XP (T-074)", () => {
      const game = setupEndlessGame()
      const startXp = game.endlessXp?.currentXp ?? 0

      // Спавним xp_coin прямо над ракеткой
      game.powers.push({
        x: game.paddle.x,
        y: game.paddle.y - 10,
        vy: 130,
        type: "xp_coin",
        t: 0,
      })

      // Шаг обновления бонусов
      game.powersSys.updatePowers(0.016)

      expect(game.endlessXp?.currentXp).toBe(startXp + 25)
      expect(game.powers).toHaveLength(0)
    })
  })
})
