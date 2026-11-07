import { useEffect } from "react"

import { CAMPAIGN_MODIFIERS_MAP, type CampaignModifierId } from "../../game/campaignModifiers"
import { DRAFT_MAX_PICKS } from "../../game/endlessDraft"
import type { WaveDraftData } from "../../game/types"

export interface WaveDraftModalProps {
  data: WaveDraftData
  /** Мутатор выбран; `null` — пропустить выбор. */
  onPick: (id: string | null) => void
}

/**
 * Черновик мутаторов бесконечного режима (T-056, T-076): после каждой боссовой волны
 * или повышения уровня игрок выбирает мутацию/улучшение билда.
 */
export function WaveDraftModal({ data, onPick }: WaveDraftModalProps) {
  // Пропуск по Escape или выбор клавишами 1-3.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onPick(null)
      if (e.key === "1" && data.options[0]) onPick(data.options[0])
      if (e.key === "2" && data.options[1]) onPick(data.options[1])
      if (e.key === "3" && data.options[2]) onPick(data.options[2])
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onPick, data.options])

  const takenTitles = data.taken.map((id) =>
    typeof id === "string" && !CAMPAIGN_MODIFIERS_MAP[id as CampaignModifierId]
      ? id
      : (CAMPAIGN_MODIFIERS_MAP[id as CampaignModifierId]?.title ?? id)
  )

  return (
    <div
      data-testid="wave-draft-modal"
      className="absolute inset-0 z-50 flex items-center justify-center bg-abyss/85 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wave-draft-title"
    >
      <div className="hud-chip flex w-full max-w-2xl flex-col border border-purple-500/50 bg-abyss/95 p-4 shadow-[0_0_40px_rgba(168,85,247,0.25)] sm:p-6">
        <div className="flex items-center justify-between border-b border-purple-500/30 pb-3">
          <div>
            <div className="hud-label text-purple-300">
              {data.level ? "ВЫЖИВАНИЕ В БЕЗДНЕ // СИНТЕЗ" : "СФЕРА-1080 // АДАПТАЦИЯ АРЕНЫ"}
            </div>
            <h2
              id="wave-draft-title"
              className="font-display text-xl tracking-wider text-foam sm:text-2xl"
            >
              {data.title ?? `🧬 МУТАТОР ВОЛНЫ ${data.wave}`}
            </h2>
          </div>
          <span className="rounded border border-purple-500/40 bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-200">
            {data.level ? `УР. ${data.level}` : `${data.taken.length}/${DRAFT_MAX_PICKS}`}
          </span>
        </div>

        <p className="mt-2.5 text-xs text-foam/70 sm:text-sm">
          {data.subtitle ??
            "Арена подстроилась под вас. Возьмите одно изменение правил — оно останется до конца забега. Очки и рекорды бесконечного режима не меняются."}
        </p>

        {takenTitles.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-foam/60">
            <span className="hud-label text-purple-300">
              {data.level ? "АКТИВНЫЙ БИЛД:" : "УЖЕ ВЗЯТО:"}
            </span>
            {takenTitles.map((title) => (
              <span
                key={title}
                className="rounded border border-purple-500/30 bg-purple-500/10 px-1.5 py-0.5 text-purple-200"
              >
                {title}
              </span>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {data.optionCards && data.optionCards.length > 0
            ? data.optionCards.map((card, index) => (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`wave-draft-option-${card.id}`}
                  onClick={() => onPick(card.id)}
                  className={`flex flex-col justify-between rounded-xl p-3 text-left transition-all active:scale-95 ${
                    card.isEvolution
                      ? "border-2 border-amber-400 bg-gradient-to-b from-amber-950/80 via-purple-950/40 to-slate-950 shadow-[0_0_30px_rgba(251,191,36,0.45)] hover:border-amber-300 hover:shadow-[0_0_40px_rgba(251,191,36,0.7)] ring-1 ring-amber-400/50"
                      : "border border-purple-500/30 bg-deep/60 shadow-sm hover:border-cyan-400/70 hover:bg-purple-950/30"
                  }`}
                >
                  <div>
                    {card.isEvolution && (
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="rounded border border-amber-400/80 bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 animate-pulse">
                          👑 СВЕРХ-ЭВОЛЮЦИЯ
                        </span>
                        <span className="font-mono text-[10px] text-amber-400 font-bold">
                          [{index + 1}]
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{card.icon}</span>
                        <div>
                          <div
                            className={`font-display text-sm tracking-wide ${
                              card.isEvolution ? "text-amber-200 font-bold" : "text-foam"
                            }`}
                          >
                            {card.title}
                          </div>
                          <div className="font-mono text-xs tracking-wider text-amber-400">
                            {card.stars ?? "☆☆☆☆☆"}
                          </div>
                        </div>
                      </div>
                      {!card.isEvolution && (
                        <span className="hidden rounded border border-purple-500/30 bg-purple-500/10 px-1.5 py-0.5 font-mono text-[10px] text-purple-300 sm:inline-block">
                          [{index + 1}]
                        </span>
                      )}
                    </div>

                    <div
                      className={`mt-2 rounded px-2 py-1 text-[11px] font-semibold ${
                        card.isEvolution
                          ? "border border-amber-400/50 bg-amber-950/50 text-amber-200"
                          : "border border-cyan-400/30 bg-cyan-950/40 text-cyan-200"
                      }`}
                    >
                      {card.deltaDesc}
                    </div>

                    <p className="mt-1.5 text-xs text-foam/75">{card.desc}</p>
                  </div>

                  <div
                    className={`mt-2 text-right text-[10px] ${
                      card.isEvolution ? "font-bold text-amber-300" : "text-foam/50"
                    }`}
                  >
                    {card.isEvolution
                      ? "👑 УЛЬТИМЕЙТ"
                      : `Уровень: ${card.currentLevel} → ${card.nextLevel}/${card.maxLevel}`}
                  </div>
                </button>
              ))
            : data.options.map((id, index) => {
                const mod = CAMPAIGN_MODIFIERS_MAP[id as CampaignModifierId]
                if (!mod) return null
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`wave-draft-option-${id}`}
                    onClick={() => onPick(id)}
                    className="flex flex-col rounded-xl border border-purple-500/30 bg-deep/60 p-3 text-left shadow-sm transition-all hover:border-purple-400/70 hover:bg-purple-950/30 active:scale-95"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{mod.icon}</span>
                        <span className="font-display text-sm tracking-wide text-foam">
                          {mod.title}
                        </span>
                      </div>
                      <span className="hidden rounded border border-purple-500/30 bg-purple-500/10 px-1.5 py-0.5 font-mono text-[10px] text-purple-300 sm:inline-block">
                        [{index + 1}]
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-foam/75">{mod.desc}</p>
                  </button>
                )
              })}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-purple-500/20 pt-3">
          <span className="text-[11px] text-foam/50">
            {data.level
              ? `Синтез мутаций // Уровень ${data.level}`
              : data.remainingPicks > 0
                ? `Ещё выборов впереди: ${data.remainingPicks}`
                : "Это последний выбор в забеге"}
          </span>
          <button
            type="button"
            className="btn-ghost px-4 py-2 text-xs sm:text-sm"
            onClick={() => onPick(null)}
          >
            Пропустить
          </button>
        </div>
      </div>
    </div>
  )
}
