import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { HudData } from "../../game/types"

import { HudOverlay } from "./hud"

const makeHud = (phase: HudData["phase"]): HudData =>
  ({
    phase,
    score: 0,
    best: 0,
    lives: 3,
    level: 1,
    levelCount: 4,
    levelName: "ТЕСТ",
    mode: "campaign",
    wave: 1,
    combo: 0,
    blocksLeft: 1,
    muted: false,
    musicMuted: false,
    musicVolume: 1,
    sfxVolume: 1,
    newAchievements: [],
    banner: null,
    stuck: false,
    newRecord: false,
    shield: 0,
    wideOn: false,
    slowOn: false,
    fastOn: false,
    shrinkOn: false,
    laserOn: false,
    laserArmed: false,
    rocketOn: false,
    fireOn: false,
    frostOn: false,
    sparkOn: false,
    magnetOn: false,
    coins: 0,
    crystals: 0,
    upgrades: {},
    top: [],
    topEndless: [],
    map: null,
    campaignEvent: null,
  }) as unknown as HudData

function renderHud(phase: HudData["phase"], debug: boolean) {
  return renderToStaticMarkup(
    <HudOverlay
      hud={makeHud(phase)}
      inGame={phase === "playing" || phase === "paused"}
      portrait
      onPause={() => {}}
      onMute={() => {}}
      onMusic={() => {}}
      onMusicVolume={() => {}}
      onSfxVolume={() => {}}
      debug={debug}
      onDebugSkipLevel={() => {}}
      onExitCustomMap={() => {}}
    />
  )
}

describe("HudOverlay: кнопка быстрого пропуска уровня в режиме отладки", () => {
  it("показывает кнопку быстрого завершения только в активном режиме отладки", () => {
    expect(renderHud("playing", true)).toContain("Быстро завершить уровень (Отладка)")
    expect(renderHud("playing", false)).not.toContain("Быстро завершить уровень (Отладка)")
  })

  it("не показывает кнопку на паузе или вне игры", () => {
    expect(renderHud("paused", true)).not.toContain("Быстро завершить уровень (Отладка)")
    expect(renderHud("menu", true)).not.toContain("Быстро завершить уровень (Отладка)")
  })

  it("кнопка видима и доступна для комфортного нажатия на сенсорных устройствах", () => {
    const html = renderHud("playing", true)
    expect(html).toContain("pointer-events-auto")
    expect(html).toContain("⏭")
    expect(html).not.toContain("Удерживайте, чтобы завершить уровень")
  })

  it("рендерит входящую трансляцию босса при наличии bossTransmission во время боя", () => {
    const hud = makeHud("playing")
    hud.bossTransmission = {
      kind: "chrono",
      name: "ПОВЕЛИТЕЛЬ ВРЕМЕНИ",
      protocol: "СИНГУЛЯРНОСТЬ: ХРАНИТЕЛЬ ЦИКЛА",
      introLine: "ТИК-ТАК. ТЫ ОПОЗДАЛ.",
      defeatLine: "РАССИНХРОН...",
      accentColor: "#38bdf8",
      callsign: "ХРОНОС",
    }
    const html = renderToStaticMarkup(
      <HudOverlay
        hud={hud}
        inGame
        portrait
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(html).toContain("ПОВЕЛИТЕЛЬ ВРЕМЕНИ")
    expect(html).toContain("СИНГУЛЯРНОСТЬ: ХРАНИТЕЛЬ ЦИКЛА")
    expect(html).toContain("ТИК-ТАК. ТЫ ОПОЗДАЛ.")
    expect(html).toContain("ХРОНОС")
    expect(html).toContain("В ЭФИРЕ")
    expect(html).toContain("АВТО-ЗАКРЫТИЕ")
    expect(html).not.toContain("Закрыть диалог")
    // Проверка позиционирования над ракеткой и компактности на мобильных экранах
    expect(html).toContain("bottom-20")
    expect(html).toContain("pointer-coarse:bottom-[136px]")
    expect(html).not.toContain("top-14")
    expect(html).not.toContain("sm:top-20")
    expect(html).toContain("max-w-sm")
    expect(html).toContain("sm:max-w-xl")
    expect(html).toContain("sm:bottom-3")
  })

  it("отображает бейджи активных реликвий с иконками и подсказками в HUD кампании", () => {
    const hud = makeHud("playing")
    hud.mode = "campaign"
    hud.activeRelics = ["relic_frost", "relic_bulwark", "relic_kindle", "relic_anchor"]

    const html = renderToStaticMarkup(
      <HudOverlay
        hud={hud}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )

    expect(html).toContain("Реликвии")
    expect(html).toContain("❄️")
    expect(html).toContain("🏰")
    expect(html).toContain("🧨")
    expect(html).toContain("⚓")
    expect(html).toContain("Крио-резонатор:")
    expect(html).toContain("Броневой бастион:")
    expect(html).toContain("Тлеющий фитиль:")
    expect(html).toContain("Глубинный якорь:")
  })

  it("отображает бейджи активных синергий с иконками, названиями и подсказками", () => {
    const hud = makeHud("playing")
    hud.activeSynergies = [
      "kinetic_sniper",
      "chain_resonance",
      "gravitational_juggernaut",
      "thermal_shock",
      "supernova",
      "absolute_bulwark",
      "thermal_lance",
    ]

    const html = renderToStaticMarkup(
      <HudOverlay
        hud={hud}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )

    expect(html).toContain("Синергии")
    expect(html).toContain("🎯")
    expect(html).toContain("⚡")
    expect(html).toContain("💥")
    expect(html).toContain("🌡️")
    expect(html).toContain("☀️")
    expect(html).toContain("🛡️")
    expect(html).toContain("🔱")
    expect(html).toContain("СНАЙПЕР")
    expect(html).toContain("РЕЗОНАНС")
    expect(html).toContain("ДЖАГГЕРНАУТ")
    expect(html).toContain("ТЕРМОШОК")
    expect(html).toContain("СВЕРХНОВАЯ")
    expect(html).toContain("БАСТИОН")
    expect(html).toContain("ТЕРМОКОПЬЁ")
    expect(html).toContain("Кинетический Снайпер")
    expect(html).toContain("Цепной Резонанс")
    expect(html).toContain("Гравитационный Джаггернаут")
    expect(html).toContain("Термический Шок")
    expect(html).toContain("Сверхновая")
    expect(html).toContain("Абсолютный Бастион")
    expect(html).toContain("Термокопьё")
  })

  it("отображает бейдж ежедневного испытания в HUD при mode === daily", () => {
    const hud = makeHud("playing")
    hud.mode = "daily"
    hud.level = 2
    hud.levelCount = 4
    hud.crystals = 10

    const htmlPortrait = renderToStaticMarkup(
      <HudOverlay
        hud={hud}
        inGame
        portrait
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(htmlPortrait).toContain("📅 УР. 2/4")
    expect(htmlPortrait).toContain("Кристаллы")

    const htmlLandscape = renderToStaticMarkup(
      <HudOverlay
        hud={hud}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(htmlLandscape).toContain("📅 День · Уровень 2/4")
  })

  it("рендерит бейдж активного билда мутаций в бесконечном режиме (T-076)", () => {
    const hud = makeHud("playing")
    hud.mode = "endless"
    hud.endlessXp = { level: 3, currentXp: 50, requiredXp: 200, totalXp: 250 }
    hud.endlessUpgrades = { kinetic_impulse: 2, chrono_damper: 1 }
    const html = renderToStaticMarkup(
      <HudOverlay
        hud={hud}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(html).toContain("endless-mutations-badge")
    expect(html).toContain("Билд")
    expect(html).toContain("💥")
    expect(html).toContain("★2")
    expect(html).toContain("⏳")
    expect(html).toContain("★1")
  })

  it("отображает бейдж активных сверх-эволюций в HUD бесконечного режима (T-077)", () => {
    const hud = makeHud("playing")
    hud.mode = "endless"
    hud.endlessEvolutions = ["void_supernova", "golden_vortex"]
    hud.endlessUpgrades = { kinetic_impulse: 5 }
    const html = renderToStaticMarkup(
      <HudOverlay
        hud={hud}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(html).toContain("endless-mutations-badge")
    expect(html).toContain("endless-evolution-void_supernova")
    expect(html).toContain("endless-evolution-golden_vortex")
    expect(html).toContain("EVO")
    expect(html).toContain("🌌")
    expect(html).toContain("🌀")
    expect(html).toContain("★5")
  })

  it("отображает секундомер времени выживания в HUD бесконечного режима (T-078)", () => {
    const hud = makeHud("playing")
    hud.mode = "endless"
    hud.endlessSurvivalSeconds = 270 // 4:30
    hud.endlessXp = { level: 3, currentXp: 40, requiredXp: 180, totalXp: 40 }
    const html = renderToStaticMarkup(
      <HudOverlay
        hud={hud}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(html).toContain("endless-stopwatch")
    expect(html).toContain("⏱ 4:30")
    expect(html).toContain("⏱ 4:30 · Волна 1 · ∞")
  })

  it("отображает подсказку заряженного отскока при charge >= 1.0 и прогресс при 0 < charge < 1.0 (T-060)", () => {
    const hudFull = makeHud("playing")
    hudFull.charge = 1.0
    const htmlFull = renderToStaticMarkup(
      <HudOverlay
        hud={hudFull}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(htmlFull).toContain("ЗАРЯЖЕНО! ОТПУСТИТЕ ДЛЯ ИМПУЛЬСА (+18%)")

    const hudCharging = makeHud("playing")
    hudCharging.charge = 0.5
    const htmlCharging = renderToStaticMarkup(
      <HudOverlay
        hud={hudCharging}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(htmlCharging).toContain("ЗАРЯДКА...")

    const hudZero = makeHud("playing")
    hudZero.charge = 0
    const htmlZero = renderToStaticMarkup(
      <HudOverlay
        hud={hudZero}
        inGame
        portrait={false}
        onPause={() => {}}
        onMute={() => {}}
        onMusic={() => {}}
        onMusicVolume={() => {}}
        onSfxVolume={() => {}}
        debug={false}
        onDebugSkipLevel={() => {}}
        onExitCustomMap={() => {}}
      />
    )
    expect(htmlZero).not.toContain("ЗАРЯЖЕНО")
    expect(htmlZero).not.toContain("ЗАРЯДКА")
  })

  describe("Шкала биогеля бесконечного режима (T-073)", () => {
    it("рендерит шкалу опыта, уровень и прогресс при hud.mode === 'endless' и активном endlessXp", () => {
      const hud = makeHud("playing")
      hud.mode = "endless"
      hud.endlessXp = {
        level: 3,
        currentXp: 125,
        requiredXp: 250,
        totalXp: 420,
      }

      const html = renderToStaticMarkup(
        <HudOverlay
          hud={hud}
          inGame
          portrait={false}
          onPause={() => {}}
          onMute={() => {}}
          onMusic={() => {}}
          onMusicVolume={() => {}}
          onSfxVolume={() => {}}
          debug={false}
          onDebugSkipLevel={() => {}}
          onExitCustomMap={() => {}}
        />
      )

      expect(html).toContain('data-testid="endless-xp-bar"')
      expect(html).toContain('data-testid="endless-xp-level"')
      expect(html).toContain("🧬 УР. 3")
      expect(html).toContain('data-testid="endless-xp-text"')
      expect(html).toContain("125 / 250 XP")
      expect(html).toContain("width:50%")
    })

    it("не рендерит шкалу опыта в кампании или вне игры", () => {
      const hud = makeHud("playing")
      hud.mode = "campaign"
      hud.endlessXp = null

      const html = renderToStaticMarkup(
        <HudOverlay
          hud={hud}
          inGame
          portrait={false}
          onPause={() => {}}
          onMute={() => {}}
          onMusic={() => {}}
          onMusicVolume={() => {}}
          onSfxVolume={() => {}}
          debug={false}
          onDebugSkipLevel={() => {}}
          onExitCustomMap={() => {}}
        />
      )

      expect(html).not.toContain('data-testid="endless-xp-bar"')
    })
  })
})
