import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import type { HudData } from "../../game/types"

import { DiscoveredModuleModal } from "./overlays"
import { MenuUpgrades } from "./menuPanels"

const baseHud: HudData = {
  phase: "menu",
  score: 0,
  best: 0,
  lives: 3,
  level: 1,
  levelCount: 1,
  levelName: "ТЕСТ",
  mode: "campaign",
  wave: 1,
  combo: 0,
  blocksLeft: 0,
  muted: false,
  musicMuted: false,
  musicVolume: 0.8,
  sfxVolume: 0.8,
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
  pierceOn: false,
  explosiveOn: false,
  bigOn: false,
  magnetOn: false,
  coins: 1000,
  crystals: 50,
  metaCrystals: 150,
  upgrades: {},
  tacticalModules: {
    paddleRotation: true,
    paddleImpulse: false,
    aimGuide: true,
    magnetStart: true,
  },
  top: [],
  topEndless: [],
  map: null,
  campaignEvent: null,
  selectedClass: "scout",
  unlockedClasses: ["scout"],
  unlockedBlueprints: [],
}

describe("DiscoveredModuleModal (T-081)", () => {
  it("отображает название модуля, описание, источник и кнопку подтверждения", () => {
    const onContinue = vi.fn()
    const html = renderToStaticMarkup(
      <DiscoveredModuleModal
        data={{
          id: "laser",
          name: "Лазерная турель «Фотон-1»",
          subtitle: "Боевой излучатель",
          desc: "Каждый сектор начинается с заряженным боевым лазером.",
          icon: "laser",
          rarity: "rare",
          source: "ТАЙНИК СТАНЦИИ",
        }}
        onContinue={onContinue}
      />
    )

    expect(html).toContain("Лазерная турель «Фотон-1»")
    expect(html).toContain("Боевой излучатель")
    expect(html).toContain("Каждый сектор начинается с заряженным боевым лазером.")
    expect(html).toContain("ТАЙНИК СТАНЦИИ")
    expect(html).toContain("ПРИНЯТЬ МОДУЛЬ ➔")
    expect(html).toContain("МОДУЛЬ УСПЕШНО ИНТЕГРИРОВАН В СИСТЕМУ ЧЕЛНОКА")
  })
})

describe("MenuUpgrades с челноками и чертежами (T-081)", () => {
  it("рендерит секцию ангара, вкладки и стартовые челноки", () => {
    const html = renderToStaticMarkup(
      <MenuUpgrades
        hud={baseHud}
        onBuyUpgrade={() => {}}
        onUnlockClass={() => {}}
        onSelectClass={() => {}}
        onUnlockBlueprint={() => {}}
      />
    )

    expect(html).toContain("Ангар Экспедиций")
    expect(html).toContain("Челноки")
    expect(html).toContain("Чертежи")
    expect(html).toContain("Тюнинг")
    expect(html).toContain("Челнок «Искатель»")
    expect(html).toContain("Челнок «Бастион»")
    expect(html).toContain("Челнок «Корсар»")
    expect(html).toContain("АКТИВЕН ✓") // Искатель выбран по умолчанию
  })
})
