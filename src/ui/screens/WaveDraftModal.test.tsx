import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { WaveDraftData } from "../../game/types"

import { WaveDraftModal } from "./WaveDraftModal"

const draftData: WaveDraftData = {
  wave: 5,
  options: ["no_powers", "boss_fury", "dense_armor"],
  taken: [],
  remainingPicks: 2,
}

describe("WaveDraftModal (T-056)", () => {
  it("рендерит заголовок волны, три карточки мутаторов и счётчик выборов", () => {
    const html = renderToStaticMarkup(<WaveDraftModal data={draftData} onPick={() => {}} />)

    expect(html).toContain("wave-draft-modal")
    expect(html).toContain("МУТАТОР ВОЛНЫ 5")
    expect(html).toContain("0/3")
    expect(html).toContain("wave-draft-option-no_powers")
    expect(html).toContain("wave-draft-option-boss_fury")
    expect(html).toContain("wave-draft-option-dense_armor")
    // Названия мутаторов из CAMPAIGN_MODIFIERS_MAP
    expect(html).toContain("Сухой закон")
    expect(html).toContain("Ярость бездны")
    expect(html).toContain("Титановые ряды")
    expect(html).toContain("Ещё выборов впереди: 2")
    expect(html).toContain("Пропустить")
  })

  it("показывает уже взятые мутаторы и последний выбор", () => {
    const html = renderToStaticMarkup(
      <WaveDraftModal
        data={{
          wave: 15,
          options: ["low_bounce", "heavy_gravity", "hyper_speed"],
          taken: ["no_powers", "boss_fury"],
          remainingPicks: 0,
        }}
        onPick={() => {}}
      />
    )

    expect(html).toContain("УЖЕ ВЗЯТО:")
    expect(html).toContain("Сухой закон")
    expect(html).toContain("Ярость бездны")
    expect(html).toContain("2/3")
    expect(html).toContain("Это последний выбор в забеге")
  })

  it("сообщает игроку, что очки и рекорды не меняются", () => {
    const html = renderToStaticMarkup(<WaveDraftModal data={draftData} onPick={() => {}} />)
    expect(html).toContain("Очки и рекорды бесконечного режима не меняются")
  })

  it("рендерит Level Up заголовок и бейдж уровня в режиме синтеза (T-073)", () => {
    const html = renderToStaticMarkup(
      <WaveDraftModal
        data={{
          wave: 3,
          options: ["dense_armor", "boss_fury", "hyper_speed"],
          taken: ["no_powers"],
          remainingPicks: 999,
          title: "🧬 СИНТЕЗ МУТАЦИЙ // УРОВЕНЬ 4",
          level: 4,
        }}
        onPick={() => {}}
      />
    )

    expect(html).toContain("ВЫЖИВАНИЕ В БЕЗДНЕ // СИНТЕЗ")
    expect(html).toContain("🧬 СИНТЕЗ МУТАЦИЙ // УРОВЕНЬ 4")
    expect(html).toContain("УР. 4")
    expect(html).toContain("Синтез мутаций // Уровень 4")
  })

  it("рендерит карточки уровневых мутаций со звёздами и дельтами (T-076)", () => {
    const html = renderToStaticMarkup(
      <WaveDraftModal
        data={{
          wave: 1,
          options: ["kinetic_impulse", "chrono_damper"],
          optionCards: [
            {
              id: "kinetic_impulse",
              title: "Кинетический импульс",
              desc: "Увеличивает базовый урон шара по блокам и боссам.",
              icon: "💥",
              currentLevel: 1,
              nextLevel: 2,
              maxLevel: 5,
              deltaDesc: "Урон шара: 2 → 3 (+1)",
              badgeColor: "#f97316",
              stars: "★☆☆☆☆",
            },
            {
              id: "chrono_damper",
              title: "Хроно-демпфер",
              desc: "Замедляет шар, конвертируя энергию в урон.",
              icon: "⏳",
              currentLevel: 0,
              nextLevel: 1,
              maxLevel: 4,
              deltaDesc: "Скорость -8%, урон +25%",
              badgeColor: "#06b6d4",
              stars: "☆☆☆☆",
            },
          ],
          taken: ["Кинетический импульс ★1"],
          remainingPicks: 999,
          level: 2,
        }}
        onPick={() => {}}
      />
    )

    expect(html).toContain("wave-draft-option-kinetic_impulse")
    expect(html).toContain("wave-draft-option-chrono_damper")
    expect(html).toContain("Кинетический импульс")
    expect(html).toContain("Хроно-демпфер")
    expect(html).toContain("★☆☆☆☆")
    expect(html).toContain("☆☆☆☆")
    expect(html).toContain("Урон шара: 2 → 3 (+1)")
    expect(html).toContain("Скорость -8%, урон +25%")
    expect(html).toContain("Уровень: 1 → 2/5")
    expect(html).toContain("АКТИВНЫЙ БИЛД:")
    expect(html).toContain("Кинетический импульс ★1")
  })

  it("рендерит карточку сверх-эволюции в золотом оформлении с бейджем СВЕРХ-ЭВОЛЮЦИЯ (T-077)", () => {
    const html = renderToStaticMarkup(
      <WaveDraftModal
        data={{
          wave: 10,
          options: ["void_supernova"],
          optionCards: [
            {
              id: "void_supernova",
              title: "Сверхновая Бездны",
              desc: "Каждый удар детонирует весь смежный кластер блоков с колоссальным уроном ×3.",
              icon: "🌌",
              currentLevel: 1,
              nextLevel: 1,
              maxLevel: 1,
              deltaDesc:
                "👑 РЕЦЕПТ ВЫПОЛНЕН: Кинетический импульс (ур. 5) + Разрывной заряд (ур. 4)",
              badgeColor: "#fbbf24",
              stars: "👑 УЛЬТИМЕЙТ",
              isEvolution: true,
            },
          ],
          taken: ["Кинетический импульс ★5", "Разрывной заряд ★4"],
          remainingPicks: 999,
          level: 15,
        }}
        onPick={() => {}}
      />
    )

    expect(html).toContain("wave-draft-option-void_supernova")
    expect(html).toContain("СВЕРХ-ЭВОЛЮЦИЯ")
    expect(html).toContain("Сверхновая Бездны")
    expect(html).toContain("👑 УЛЬТИМЕЙТ")
    expect(html).toContain("РЕЦЕПТ ВЫПОЛНЕН")
    expect(html).toContain("border-amber-400")
  })
})
