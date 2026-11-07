import { useState, type ReactNode } from "react"

import { ACHIEVEMENTS } from "../../game/achievements"
import { getDailyQuests, type DailyQuestState } from "../../game/dailyQuests"
import type { HudData } from "../../game/types"
import { UPGRADE_DEFS, UPGRADES_ENABLED } from "../../game/upgrades"
import { SHUTTLE_CLASSES, type ShuttleClassId } from "../../game/campaignClasses"
import { STATION_BLUEPRINTS, type StationBlueprintId } from "../../game/campaignBlueprints"
import {
  IconCoin,
  IconCryo,
  IconJelly,
  IconLamprey,
  IconMusic,
  IconSettings,
  IconSound,
  VolSlider,
} from "../icons"

import { MenuSection } from "./shared"

/** Угловые контролы меню: музыка и звук с ползунками. */
export function MenuCornerControls({
  hud,
  onMute,
  onMusic,
  onMusicVolume,
  onSfxVolume,
  onSettings,
}: {
  hud: HudData
  onMute: () => void
  onMusic: () => void
  onMusicVolume: (v: number) => void
  onSfxVolume: (v: number) => void
  onSettings?: () => void
}) {
  return (
    <>
      {/* Кнопки музыки, звука и настроек с ползунками громкости — в углу меню.
          На смартфоне контролы ужаты до 8 px/32 px и ползунки прячутся
          (их дублирует модалка настроек), чтобы шапка не наезжала на название. */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5 sm:right-5 sm:top-5 sm:gap-3">
        <div className="flex items-center gap-1.5">
          <button
            className="icon-btn pointer-events-auto flex h-8 w-8 items-center justify-center sm:h-10 sm:w-10"
            onClick={onMusic}
            aria-label="Музыка"
          >
            <IconMusic off={hud.musicMuted} />
          </button>
          <VolSlider
            value={hud.musicVolume}
            onChange={onMusicVolume}
            label="Громкость музыки"
            className="hidden sm:block"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            className="icon-btn pointer-events-auto flex h-8 w-8 items-center justify-center sm:h-10 sm:w-10"
            onClick={onMute}
            aria-label="Звук"
          >
            <IconSound off={hud.muted} />
          </button>
          <VolSlider
            value={hud.sfxVolume}
            onChange={onSfxVolume}
            label="Громкость звука"
            className="hidden sm:block"
          />
        </div>
        {onSettings && (
          <button
            className="icon-btn pointer-events-auto flex h-8 w-8 items-center justify-center text-foam hover:text-cyan-neon sm:h-10 sm:w-10"
            onClick={onSettings}
            aria-label="Настройки"
            title="Настройки графики и звука"
          >
            <IconSettings className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        )}
      </div>
    </>
  )
}

/** Секция ангара челноков, чертежей и прокачки (T-081). */
export function MenuUpgrades({
  hud,
  onBuyUpgrade,
  onUnlockClass,
  onSelectClass,
  onUnlockBlueprint,
  asSection = false,
}: {
  hud: HudData
  onBuyUpgrade: (id: string) => void
  onUnlockClass?: (id: ShuttleClassId) => void
  onSelectClass?: (id: ShuttleClassId) => void
  onUnlockBlueprint?: (id: StationBlueprintId) => void
  asSection?: boolean
}) {
  const [activeSubTab, setActiveSubTab] = useState<"classes" | "blueprints" | "tuning">("classes")

  const metaCrystals = hud.metaCrystals ?? 0
  const unlockedClasses = hud.unlockedClasses ?? ["scout"]
  const unlockedBlueprints = hud.unlockedBlueprints ?? []
  const selectedClass = hud.selectedClass ?? "scout"

  const canBuyAnyClass = SHUTTLE_CLASSES.some(
    (c) => !unlockedClasses.includes(c.id) && metaCrystals >= c.unlockCost
  )
  const canBuyAnyBlueprint = STATION_BLUEPRINTS.some(
    (b) => !unlockedBlueprints.includes(b.id) && metaCrystals >= b.cost
  )
  const canBuyAnyClassic = UPGRADE_DEFS.some((u) => {
    const lvl = hud.upgrades[u.id] ?? 0
    return lvl < u.max && hud.coins >= u.cost(lvl)
  })
  const canBuyAny = canBuyAnyClass || canBuyAnyBlueprint || canBuyAnyClassic

  if (!UPGRADES_ENABLED) return null

  const content = (
    <div className="space-y-3">
      {/* Верхняя плашка баланса ресурсов */}
      <div className="flex items-center justify-between px-1 pb-1 text-xs">
        <span className="font-display font-semibold text-dim">Ангар Экспедиций</span>
        <div className="flex items-center gap-3">
          <span
            className="flex items-center gap-1 font-display font-bold text-sky-400"
            title="Несгораемые мета-кристаллы за победу над боссами"
          >
            💠 {metaCrystals.toLocaleString("ru-RU")}
          </span>
          <span className="flex items-center gap-1.5 font-display font-bold text-gold">
            <IconCoin className="h-4 w-4" />
            <span>{hud.coins.toLocaleString("ru-RU")}</span>
          </span>
        </div>
      </div>

      {/* Переключатель разделов: Челноки / Чертежи / Тюнинг */}
      <div className="flex items-center gap-1.5 border-b border-line/40 pb-2">
        <button
          type="button"
          onClick={() => setActiveSubTab("classes")}
          className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-display text-xs transition ${
            activeSubTab === "classes"
              ? "bg-cyan-500/20 text-cyan-200 font-bold ring-1 ring-cyan-400/40"
              : "text-dim hover:text-foam"
          }`}
        >
          <span>🚀 Челноки</span>
          {canBuyAnyClass && (
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("blueprints")}
          className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-display text-xs transition ${
            activeSubTab === "blueprints"
              ? "bg-purple-500/20 text-purple-200 font-bold ring-1 ring-purple-400/40"
              : "text-dim hover:text-foam"
          }`}
        >
          <span>📐 Чертежи</span>
          {canBuyAnyBlueprint && (
            <span className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-pulse" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("tuning")}
          className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-display text-xs transition ${
            activeSubTab === "tuning"
              ? "bg-gold/20 text-gold font-bold ring-1 ring-gold/40"
              : "text-dim hover:text-foam"
          }`}
        >
          <span>🛠 Тюнинг</span>
          {canBuyAnyClassic && <span className="h-1.5 w-1.5 rounded-full bg-gold animate-pulse" />}
        </button>
      </div>

      {/* Вкладка 1: Стартовые классы челноков */}
      {activeSubTab === "classes" && (
        <div className="space-y-2">
          {SHUTTLE_CLASSES.map((c) => {
            const isUnlocked = unlockedClasses.includes(c.id)
            const isSelected = selectedClass === c.id
            const canAfford = metaCrystals >= c.unlockCost

            return (
              <div
                key={c.id}
                className={`flex flex-col gap-2 rounded-lg border p-3 transition ${
                  isSelected
                    ? "border-cyan-400/70 bg-cyan-950/40 shadow-[0_0_14px_rgba(0,240,255,0.15)] ring-1 ring-cyan-400/30"
                    : isUnlocked
                      ? "border-line/60 bg-deep/70 hover:border-cyan-400/40"
                      : "border-line/30 bg-deep/40 opacity-80"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{c.badgeIcon}</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-foam">{c.name}</span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-mono text-dim">
                          {c.subtitle}
                        </span>
                      </div>
                      <div className="text-[11px] leading-tight text-dim/90 mt-0.5">{c.desc}</div>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isSelected ? (
                      <span className="rounded border border-mint/40 bg-mint/15 px-2.5 py-1 font-display text-xs font-bold text-mint shadow-[0_0_8px_rgba(0,255,163,0.3)]">
                        АКТИВЕН ✓
                      </span>
                    ) : isUnlocked ? (
                      <button
                        onClick={() => onSelectClass?.(c.id)}
                        className="cursor-pointer rounded border border-cyan-400/50 bg-cyan-500/20 px-3 py-1 font-display text-xs font-bold text-cyan-200 hover:bg-cyan-500/30 hover:scale-105 active:scale-95 transition"
                      >
                        ВЫБРАТЬ
                      </button>
                    ) : (
                      <button
                        disabled={!canAfford}
                        onClick={() => onUnlockClass?.(c.id)}
                        className={`rounded px-3 py-1 font-display text-xs font-bold transition flex items-center gap-1.5 ${
                          canAfford
                            ? "cursor-pointer bg-sky-400 text-abyss hover:scale-105 active:scale-95 shadow-[0_0_10px_rgba(56,189,248,0.4)]"
                            : "cursor-not-allowed bg-line/20 text-dim/50 border border-line/30"
                        }`}
                      >
                        <span>РАЗБЛОКИРОВАТЬ</span>
                        <span className="font-mono">💠 {c.unlockCost}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Список особенностей челнока */}
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-line/20 text-[11px] text-dim">
                  {c.features.map((feat, i) => (
                    <span
                      key={i}
                      className="rounded bg-black/20 border border-white/5 px-2 py-0.5 text-[10px] text-foam/80"
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Вкладка 2: Чертежи станции */}
      {activeSubTab === "blueprints" && (
        <div className="space-y-2">
          {STATION_BLUEPRINTS.map((b) => {
            const isUnlocked = unlockedBlueprints.includes(b.id)
            const canAfford = metaCrystals >= b.cost

            return (
              <div
                key={b.id}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition ${
                  isUnlocked
                    ? "border-purple-400/50 bg-purple-950/30 shadow-[0_0_10px_rgba(168,85,247,0.1)]"
                    : canAfford
                      ? "border-sky-400/40 bg-deep/80 hover:border-sky-400/70"
                      : "border-line/30 bg-deep/40 opacity-80"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-foam">{b.name}</span>
                    <span className="rounded bg-purple-500/15 border border-purple-400/20 px-1.5 py-0.5 text-[10px] font-mono text-purple-200">
                      {b.subtitle}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] leading-tight text-dim/90">{b.desc}</div>
                  <div className="mt-1 text-[10px] text-mint/90 font-mono">✨ {b.perk}</div>
                </div>

                <div className="shrink-0 flex items-center">
                  {isUnlocked ? (
                    <span className="rounded border border-purple-400/40 bg-purple-500/15 px-2.5 py-1 font-display text-xs font-bold text-purple-200 shadow-[0_0_8px_rgba(168,85,247,0.3)]">
                      ИЗУЧЕНО ✓
                    </span>
                  ) : (
                    <button
                      disabled={!canAfford}
                      onClick={() => onUnlockBlueprint?.(b.id)}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-display text-xs font-bold transition-all ${
                        canAfford
                          ? "cursor-pointer bg-purple-400 text-abyss shadow-[0_0_10px_rgba(168,85,247,0.4)] hover:scale-105 active:scale-95"
                          : "cursor-not-allowed bg-line/20 text-dim/50 border border-line/30"
                      }`}
                    >
                      <span>ИЗУЧИТЬ</span>
                      <span>💠 {b.cost}</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Вкладка 3: Базовый тюнинг за монеты */}
      {activeSubTab === "tuning" && (
        <div className="space-y-1.5">
          {UPGRADE_DEFS.map((u) => {
            const lvl = hud.upgrades[u.id] ?? 0
            const maxed = lvl >= u.max
            const price = maxed ? null : u.cost(lvl)
            const afford = price !== null && hud.coins >= price
            return (
              <div
                key={u.id}
                className={`flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2 transition ${
                  maxed
                    ? "border-mint/20 bg-mint/[0.03]"
                    : afford
                      ? "border-gold/40 bg-deep/80 hover:border-gold/70 shadow-[0_0_10px_rgba(255,201,77,0.08)]"
                      : "border-line/40 bg-deep/50 opacity-80"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs font-bold text-foam sm:text-sm">
                      {u.name}
                    </span>
                    <span className="flex items-center gap-1">
                      {Array.from({ length: u.max }, (_, i) => (
                        <span
                          key={i}
                          className={`h-1.5 w-3.5 rounded-sm transition-all ${
                            i < lvl ? "bg-gold shadow-[0_0_6px_rgba(255,201,77,0.8)]" : "bg-line/60"
                          }`}
                        />
                      ))}
                    </span>
                  </div>
                  <div
                    className="mt-0.5 truncate text-[11px] leading-tight text-dim/90"
                    title={u.desc}
                  >
                    {u.desc}
                  </div>
                </div>

                <div className="shrink-0 flex items-center">
                  {maxed ? (
                    <span className="rounded border border-mint/30 bg-mint/10 px-2 py-0.5 font-display text-[10px] font-bold text-mint sm:text-xs">
                      МАКС
                    </span>
                  ) : (
                    <button
                      disabled={!afford}
                      onClick={() => onBuyUpgrade(u.id)}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-display text-xs font-bold transition-all ${
                        afford
                          ? "cursor-pointer bg-gold text-abyss shadow-[0_0_10px_rgba(255,201,77,0.4)] hover:scale-105 active:scale-95"
                          : "cursor-not-allowed bg-line/20 text-dim/50 border border-line/30"
                      }`}
                    >
                      <IconCoin className="h-3.5 w-3.5" />
                      <span>{price}</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )

  if (asSection) {
    return (
      <MenuSection
        title="🛸 Ангар и Прокачка"
        badge={
          <span className="inline-flex items-center gap-1">
            <span className="text-sky-300">💠 {metaCrystals}</span>
          </span>
        }
        dot={canBuyAny}
      >
        {content}
      </MenuSection>
    )
  }

  return content
}

/** Пункт выбора босса в отладке (icon — SVG вместо эмодзи, когда его нет в шрифте). */
interface BossOption {
  id: string
  label: string
  icon?: ReactNode
}

/** Секция отладки: выбор босса и активируемые эффекты. */
export function MenuDebug({
  debug,
  onToggleDebug,
  debugBoss,
  onSelectDebugBoss,
  isDebugEffectActive,
  onToggleDebugEffect,
  onDebugStartGame,
  asSection = false,
}: {
  debug: boolean
  onToggleDebug: () => void
  debugBoss: string
  onSelectDebugBoss: (boss: string) => void
  isDebugEffectActive: (id: string) => boolean
  onToggleDebugEffect: (id: string) => void
  onDebugStartGame: () => void
  asSection?: boolean
}) {
  const content = (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm text-foam">
        <input
          type="checkbox"
          checked={debug}
          onChange={onToggleDebug}
          className="h-4 w-4 accent-cyan-400"
        />
        Режим отладки
      </label>
      {debug && (
        <>
          {/* Блок 1: выбор босса для тестирования */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-dim">Босс</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "", label: "Нет" },
                  { id: "king", label: "👑 Царь-шар (Акт 1)" },
                  // эмодзи 🪼 есть не во всех шрифтах — используем SVG-иконку
                  {
                    id: "jellyfish",
                    label: "Медуза (Акт 1)",
                    icon: <IconJelly className="h-3.5 w-3.5" />,
                  },
                  // новых альтернативных боссов тоже выводим SVG-иконками:
                  // ❄/🐍 есть не во всех шрифтах, а тело миноги рисуется векторно
                  {
                    id: "cryo",
                    label: "Крио-Дрон (Акт 1)",
                    icon: <IconCryo className="h-3.5 w-3.5" />,
                  },
                  { id: "octopus", label: "🐙 Осьминог (Акт 2)" },
                  { id: "crab", label: "🦀 Меха-Краб (Акт 2)" },
                  {
                    id: "lamprey",
                    label: "Эл. Минога (Акт 2)",
                    icon: <IconLamprey className="h-3.5 w-3.5" />,
                  },
                  { id: "kraken", label: "🦑 Кракен (Акт 3)" },
                  { id: "chrono", label: "⏳ Хронос (Акт 3)" },
                  { id: "minibossFish", label: "🐟 Рыба (мини)" },
                  {
                    id: "minibossJelly",
                    label: "Медуза (мини)",
                    icon: <IconJelly className="h-3.5 w-3.5" />,
                  },
                  // Новые виды минибоссов (T-058). Эмодзи 🦀 уже занят боссом
                  // Акта 2, поэтому «мини» явно указано в подписи.
                  { id: "minibossCrab", label: "🦀 Краб (мини)" },
                  { id: "minibossEel", label: "🐍 Угорь (мини)" },
                  { id: "specialBlocks", label: "Спецблоки (стенд)" },
                ] as BossOption[]
              ).map((b) => (
                <label
                  key={b.id}
                  className={`flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-xs transition ${
                    debugBoss === b.id
                      ? "bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50"
                      : "bg-white/5 text-foam hover:bg-white/10"
                  }`}
                >
                  <input
                    type="radio"
                    name="debugBoss"
                    value={b.id}
                    checked={debugBoss === b.id}
                    onChange={() => onSelectDebugBoss(b.id)}
                    className="sr-only"
                  />
                  {b.icon}
                  {b.label}
                </label>
              ))}
            </div>
          </div>
          {/* Блок 2: активируемые эффекты (галочки) */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-dim">Эффекты</p>
            <div className="flex flex-wrap gap-2">
              {[
                {
                  id: "paddleRotation",
                  label: "↻ Поворот ракетки",
                  hint: "ЛКМ/ПКМ удержание = ±30°, ускорение мяча (взаимоисключает другие режимы формы)",
                },
                {
                  id: "paddleImpulse",
                  label: "⚡ Импульсный удар",
                  hint: "ЛКМ/ПКМ клик = резкий доворот и возврат (взаимоисключает другие режимы формы)",
                },
                {
                  id: "paddleConvex",
                  label: "∩ Выпуклая ракетка",
                  hint: "Купол: мяч отскакивает веером от центра к краям (взаимоисключает другие режимы формы)",
                },
                {
                  id: "paddleConcave",
                  label: "∪ Вогнутая ракетка",
                  hint: "Чаша: мяч отскакивает от краёв к центру (взаимоисключает другие режимы формы)",
                },
                {
                  id: "aimGuide",
                  label: "┄ Прицел запуска",
                  hint: "Колёсико меняет угол; на таче удерживайте первый палец и ведите вторым",
                },
                {
                  id: "bounceGuide",
                  label: "↗ Отскок прицела",
                  hint: "Показывает участок после первого отражения; работает только с прицелом",
                },
              ].map((e) => (
                <label
                  key={e.id}
                  className={`flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-xs transition ${
                    isDebugEffectActive(e.id)
                      ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50"
                      : "bg-white/5 text-foam hover:bg-white/10"
                  }`}
                  title={e.hint}
                >
                  <input
                    type="checkbox"
                    checked={isDebugEffectActive(e.id)}
                    onChange={() => onToggleDebugEffect(e.id)}
                    className="sr-only"
                  />
                  {e.label}
                </label>
              ))}
            </div>
          </div>
          {/* Кнопка запуска уровня */}
          <button className="btn-ghost w-full px-4 py-2 text-sm" onClick={onDebugStartGame}>
            ▶ Запустить уровень
          </button>
        </>
      )}
    </div>
  )

  if (asSection) {
    return (
      <MenuSection title="🐛 Отладка" dot={debug}>
        {content}
      </MenuSection>
    )
  }

  return content
}

/** Сетка достижений с состоянием разблокировки. */
export function MenuAchievements({
  unlocked,
  asSection = false,
}: {
  unlocked: Record<string, number>
  asSection?: boolean
}) {
  const content = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {ACHIEVEMENTS.map((d) => {
        const got = !!unlocked[d.id]
        return (
          <div
            key={d.id}
            className={`rounded-lg border p-2 ${
              got ? "border-gold/50 bg-gold/10" : "border-line/50 bg-deep/40 opacity-70"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center text-lg leading-none">
                {got ? d.icon === "🪙" ? <IconCoin className="h-4 w-4" /> : d.icon : "🔒"}
              </span>
              <div className="min-w-0">
                <div className={`font-display text-sm ${got ? "text-gold" : "text-dim"}`}>
                  {d.name}
                </div>
                <div className="truncate text-[11px] text-dim">{d.desc}</div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )

  if (asSection) {
    return (
      <MenuSection
        title="🏅 Достижения"
        badge={`${Object.keys(unlocked).length}/${ACHIEVEMENTS.length}`}
      >
        {content}
      </MenuSection>
    )
  }

  return content
}

/** Одна карточка задания дня: иконка, прогресс-бар и отметка о выдаче. */
function DailyQuestRow({ quest }: { quest: DailyQuestState }) {
  const { def, progress, claimed } = quest
  const done = progress >= def.target
  const ratio = def.target > 0 ? Math.min(1, progress / def.target) : 0
  return (
    <div
      className={`rounded-lg border p-2 ${
        claimed
          ? "border-line/40 bg-deep/30 opacity-60"
          : done
            ? "border-mint/60 bg-mint/10"
            : "border-line/50 bg-deep/40"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center text-lg leading-none">
          {def.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-display text-sm ${claimed ? "text-dim line-through" : done ? "text-mint" : "text-foam"}`}
            >
              {def.title}
            </span>
            <span className="shrink-0 font-mono text-xs text-dim tabular-nums">
              {Math.min(progress, def.target)} / {def.target}
            </span>
          </div>
          <div className="truncate text-[11px] text-dim">{def.goal}</div>
        </div>
        <span className="shrink-0 font-mono text-xs text-gold">💎 {def.rewardMeta}</span>
      </div>
      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-line/40">
        <div
          className={`h-full rounded-full ${claimed ? "bg-dim/50" : done ? "bg-mint" : "bg-cyan-neon"}`}
          style={{ width: `${Math.round(ratio * 100)}%` }}
        />
      </div>
    </div>
  )
}

/**
 * Блок «Задания дня» (T-059): три задания суток с прогрессом и одной кнопкой
 * на весь набор. Награду можно забрать только за выполненные задания и
 * строго один раз за дату — повторный клик ничего не выдаёт.
 */
export function MenuDailyQuests({
  onClaim,
  asSection = false,
  quests: propQuests,
}: {
  /** Забрать награду за все выполненные задания дня. */
  onClaim: () => void
  asSection?: boolean
  /** Готовый снимок (для тестов); без него читается из хранилища. */
  quests?: DailyQuestState[]
}) {
  const quests = propQuests ?? getDailyQuests()
  const claimable = quests.filter((q) => !q.claimed && q.progress >= q.def.target)
  const pendingReward = claimable.reduce((acc, q) => acc + q.def.rewardMeta, 0)
  const allClaimed = quests.every((q) => q.claimed)

  const content = (
    <div className="flex flex-col gap-1.5">
      {quests.map((q) => (
        <DailyQuestRow key={q.def.kind} quest={q} />
      ))}
      <button
        type="button"
        className={`mt-1 w-full rounded-lg border px-3 py-1.5 font-display text-sm ${
          claimable.length > 0
            ? "border-gold/70 bg-gold/15 text-gold hover:bg-gold/25"
            : "border-line/40 bg-deep/30 text-dim"
        }`}
        onClick={onClaim}
        disabled={claimable.length === 0}
      >
        {allClaimed
          ? "Награды получены — до сброса"
          : claimable.length > 0
            ? `Забрать 💎 ${pendingReward}`
            : "Выполните задание дня"}
      </button>
    </div>
  )

  if (asSection) {
    return (
      <MenuSection
        title="🎯 Задания дня"
        badge={`${quests.filter((q) => q.claimed).length}/${quests.length}`}
      >
        {content}
      </MenuSection>
    )
  }

  return content
}
