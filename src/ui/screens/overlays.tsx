import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

import { IconBall, IconPlay, Key } from "../icons"
import type {
  DiscoveredModuleData,
  HudData,
  IntermediateScoreData,
  RunScoreBreakdown,
} from "../../game/types"
import { getFinalEpilogue } from "../../game/bossDialogs"
import { DEFAULT_TACTICAL_MODULES, type TacticalModulesSettings } from "../../game/tacticalModules"
import {
  ENDLESS_EVOLUTIONS,
  type EndlessEvolutionId,
  ENDLESS_MUTATIONS,
  type EndlessMutationId,
} from "../../game/endlessMutations"
import { formatSurvivalTime } from "../../game/endlessEscalation"

/** Прозрачная таблица детализации очков (Score Breakdown). */
export function ScoreBreakdownTable({ breakdown }: { breakdown: RunScoreBreakdown }) {
  if (!breakdown || (!breakdown.items.length && breakdown.endBonusTotal === 0)) {
    return null
  }

  return (
    <div
      data-testid="score-breakdown-table"
      className="mt-4 w-full rounded-xl border border-cyan-500/20 bg-deep/85 p-3.5 text-left font-mono shadow-xl backdrop-blur-md sm:p-4"
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-foam/10 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-sm">📊</span>
          <span className="font-display text-xs font-bold uppercase tracking-wider text-cyan-neon">
            Детализация очков
          </span>
        </div>
        {breakdown.mutatorBonusPercent > 0 && (
          <span className="rounded border border-purple-500/30 bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
            +{breakdown.mutatorBonusPercent}% Мутаторы
          </span>
        )}
      </div>

      <div className="space-y-1.5 text-xs">
        {breakdown.items.map((item) => (
          <div
            key={item.id}
            data-testid={`breakdown-row-${item.id}`}
            className="flex items-center justify-between gap-2 rounded px-2 py-1 transition-colors hover:bg-foam/5"
          >
            <div className="flex min-w-0 items-center gap-2">
              {item.icon && <span className="shrink-0 text-xs">{item.icon}</span>}
              <span className="truncate font-sans text-xs text-foam/90">{item.label}</span>
              <span className="shrink-0 text-[10px] text-dim">({item.detail})</span>
            </div>
            <div className="shrink-0 font-mono text-xs font-bold tabular-nums">
              {item.isMultiplier ? (
                <span className="text-purple-300">×{breakdown.mutatorsMultiplier.toFixed(2)}</span>
              ) : item.points > 0 ? (
                <span className="text-mint">+{item.points.toLocaleString("ru-RU")}</span>
              ) : (
                <span className="text-foam/50">0</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {breakdown.endBonusTotal > 0 && (
        <div className="mt-2.5 flex items-center justify-between border-t border-foam/10 pt-2 text-xs">
          <span className="font-sans text-[11px] uppercase tracking-wider text-foam/70">
            Бонус за завершение:
          </span>
          <span className="font-mono font-bold tabular-nums text-gold">
            +{breakdown.endBonusTotal.toLocaleString("ru-RU")}
          </span>
        </div>
      )}
    </div>
  )
}

/** Панель переключаемых тактических модулей платформы. */
export function TacticalModulesPanel({
  hud,
  onToggleModule,
}: {
  hud: HudData
  onToggleModule?: (key: keyof TacticalModulesSettings) => void
}) {
  const hasRotation = (hud.upgrades?.paddleRotation ?? 0) > 0
  const hasAim = (hud.upgrades?.aimGuide ?? 0) > 0
  const hasMagnet = (hud.upgrades?.magnet ?? 0) > 0
  if (!hasRotation && !hasAim && !hasMagnet) return null

  const modules = hud.tacticalModules ?? DEFAULT_TACTICAL_MODULES

  return (
    <div
      data-testid="tactical-modules-panel"
      className="mt-4 rounded-lg border border-cyan-500/30 bg-abyss/80 p-3.5 text-left shadow-[0_0_12px_rgba(53,224,255,0.1)]"
    >
      <div className="hud-label mb-2.5 text-[10px] tracking-wider text-cyan-neon">
        ТАКТИЧЕСКИЕ МОДУЛИ
      </div>
      <div className="flex flex-col gap-2.5">
        {hasRotation && (
          <div className="flex flex-col gap-1.5 border-b border-line/30 pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-base">🕹️</span>
                <div>
                  <div className="text-xs font-bold text-foam">Штурвал глубин</div>
                  <div className="text-[10px] text-foam/60">Наклон ракетки на ±30°</div>
                </div>
              </div>
              <button
                type="button"
                data-testid="toggle-paddle-rotation"
                className={`rounded px-2.5 py-1 text-xs font-bold transition-all ${
                  modules.paddleRotation
                    ? "bg-cyan-neon text-abyss shadow-[0_0_8px_rgba(53,224,255,0.4)]"
                    : "border border-line/50 bg-deep/50 text-foam/50"
                }`}
                onClick={() => onToggleModule?.("paddleRotation")}
              >
                {modules.paddleRotation ? "ВКЛ" : "ВЫКЛ"}
              </button>
            </div>
            {modules.paddleRotation && (
              <label className="flex cursor-pointer select-none items-center gap-2 pl-7 text-[11px] text-foam/80">
                <input
                  type="checkbox"
                  data-testid="toggle-paddle-impulse"
                  className="h-3.5 w-3.5 rounded accent-cyan-neon"
                  checked={modules.paddleImpulse}
                  onChange={() => onToggleModule?.("paddleImpulse")}
                />
                <span>Импульсный щелчок (вместо плавного)</span>
              </label>
            )}
          </div>
        )}
        {hasAim && (
          <div
            className={`flex items-center justify-between gap-2 ${
              hasMagnet ? "border-b border-line/30 pb-2" : ""
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-base">🎯</span>
              <div>
                <div className="text-xs font-bold text-foam">Траекторный прицел</div>
                <div className="text-[10px] text-foam/60">Линия наведения и отскока</div>
              </div>
            </div>
            <button
              type="button"
              data-testid="toggle-aim-guide"
              className={`rounded px-2.5 py-1 text-xs font-bold transition-all ${
                modules.aimGuide
                  ? "bg-cyan-neon text-abyss shadow-[0_0_8px_rgba(53,224,255,0.4)]"
                  : "border border-line/50 bg-deep/50 text-foam/50"
              }`}
              onClick={() => onToggleModule?.("aimGuide")}
            >
              {modules.aimGuide ? "ВКЛ" : "ВЫКЛ"}
            </button>
          </div>
        )}
        {hasMagnet && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-base">🧲</span>
              <div>
                <div className="text-xs font-bold text-foam">Магнитный старт</div>
                <div className="text-[10px] text-foam/60">Автозахват мяча в начале</div>
              </div>
            </div>
            <button
              type="button"
              data-testid="toggle-magnet-start"
              className={`rounded px-2.5 py-1 text-xs font-bold transition-all ${
                modules.magnetStart
                  ? "bg-cyan-neon text-abyss shadow-[0_0_8px_rgba(53,224,255,0.4)]"
                  : "border border-line/50 bg-deep/50 text-foam/50"
              }`}
              onClick={() => onToggleModule?.("magnetStart")}
            >
              {modules.magnetStart ? "ВКЛ" : "ВЫКЛ"}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Пауза: продолжение, рестарт, выход в меню. */
export function PauseScreen({
  onResume,
  onRestart,
  onMenu,
  onOpenSettings,
  hud,
  onToggleModule,
}: {
  onResume: () => void
  onRestart: () => void
  onMenu: () => void
  onOpenSettings?: () => void
  hud?: HudData
  onToggleModule?: (key: keyof TacticalModulesSettings) => void
}) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-abyss/70 p-6">
      <div className="anim-pop my-auto w-full max-w-sm">
        <div className="hud-chip p-6 sm:p-8">
          <div className="hud-label mb-1">Пауза</div>
          <h2 className="font-display title-glow text-4xl text-foam">СТОП-КАДР</h2>
          {hud && <TacticalModulesPanel hud={hud} onToggleModule={onToggleModule} />}
          {hud?.mode === "endless" && (hud.endlessUpgrades || hud.endlessEvolutions) && (
            <div
              data-testid="pause-endless-build"
              className="mt-3 rounded-lg border border-purple-500/30 bg-purple-950/20 p-2.5 text-left"
            >
              <div className="hud-label mb-1.5 text-[10px] text-purple-300">
                АКТИВНЫЙ БИЛД // ВЫЖИВАНИЕ
              </div>
              {hud.endlessEvolutions && hud.endlessEvolutions.length > 0 && (
                <div className="mb-1.5 flex flex-wrap gap-1">
                  {hud.endlessEvolutions.map((evoId) => {
                    const evo = ENDLESS_EVOLUTIONS[evoId as EndlessEvolutionId]
                    return (
                      <span
                        key={evoId}
                        className="inline-flex items-center gap-1 rounded border border-amber-400/80 bg-amber-500/20 px-1.5 py-0.5 text-xs text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.3)]"
                      >
                        <span>{evo?.icon ?? "👑"}</span>
                        <span className="text-[11px] font-bold">{evo?.title ?? evoId}</span>
                      </span>
                    )
                  })}
                </div>
              )}
              {hud.endlessUpgrades && (
                <div className="flex flex-wrap gap-1">
                  {Object.entries(hud.endlessUpgrades)
                    .filter(([_, lvl]) => lvl > 0)
                    .map(([id, lvl]) => {
                      const def = ENDLESS_MUTATIONS[id as EndlessMutationId]
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1 rounded border border-purple-500/30 bg-purple-900/30 px-1.5 py-0.5 text-xs text-purple-200"
                        >
                          <span>{def?.icon ?? "🧬"}</span>
                          <span>{def?.title ?? id}</span>
                          <span className="font-mono font-bold text-amber-300">★{lvl}</span>
                        </span>
                      )
                    })}
                </div>
              )}
            </div>
          )}
          <div className="mt-6 flex flex-col gap-3">
            <button
              className="btn-arcade flex items-center justify-center gap-2 px-6 py-3.5"
              onClick={onResume}
            >
              <IconPlay /> Продолжить
            </button>
            {onOpenSettings && (
              <button
                className="btn-ghost flex items-center justify-center gap-2 px-6 py-3 text-cyan-neon hover:text-foam"
                onClick={onOpenSettings}
              >
                ⚙ Настройки
              </button>
            )}
            <button className="btn-ghost px-6 py-3" onClick={onRestart}>
              Заново
            </button>
            <button className="btn-ghost px-6 py-3" onClick={onMenu}>
              В меню
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Поражение: счёт, рекорд, форма топа, рестарт. */
export function GameOverScreen({
  hud,
  topSubmit,
  onRestart,
  onMenu,
}: {
  hud: HudData
  topSubmit: ReactNode
  onRestart: () => void
  onMenu: () => void
}) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-abyss/70 p-6">
      <div className="anim-pop my-auto w-full max-w-lg text-center">
        <div className="hud-label mb-2 tracking-[0.35em]">Шары уронили тебя</div>
        <h2
          className="font-display text-5xl text-coral sm:text-6xl"
          style={{ textShadow: "0 0 26px rgba(255,106,92,0.65), 0 4px 0 rgba(4,18,26,0.9)" }}
        >
          ИГРА ОКОНЧЕНА
        </h2>
        {hud.newRecord && (
          <div className="anim-banner mx-auto mt-4 inline-block border border-gold bg-gold/15 px-4 py-1.5 font-display text-sm tracking-widest text-gold">
            НОВЫЙ РЕКОРД!
          </div>
        )}
        {hud.mode === "endless" && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <div className="font-display text-sm tracking-wider text-cyan-neon">
              ДОСТИГНУТА ВОЛНА {hud.wave}
            </div>
            {hud.endlessSurvivalSeconds !== undefined && (
              <div
                data-testid="endless-gameover-time"
                className="rounded border border-cyan-neon/30 bg-cyan-neon/10 px-2.5 py-0.5 font-display text-xs tracking-wider text-cyan-neon"
              >
                ⏱ ВРЕМЯ ВЫЖИВАНИЯ: {formatSurvivalTime(hud.endlessSurvivalSeconds)}
              </div>
            )}
          </div>
        )}
        {hud.mode === "daily" && (
          <div className="mt-4 font-display text-sm tracking-wider text-purple-300">
            📅 ЕЖЕДНЕВНОЕ ИСПЫТАНИЕ · УРОВЕНЬ {hud.level}/{hud.levelCount}
          </div>
        )}
        {hud.mode === "boss_rush" && (
          <div className="mt-4 font-display text-sm tracking-wider text-amber-300">
            ⚡ БОСС-РАШ · ПОВЕРЖЕНО БОССОВ: {Math.max(0, hud.level - 1)}/8
          </div>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <div className="hud-chip px-6 py-3">
            <div className="hud-label">Счёт</div>
            <div className="font-display text-3xl text-foam tabular-nums">
              {hud.score.toLocaleString("ru-RU")}
            </div>
          </div>
          <div className="hud-chip px-6 py-3">
            <div className="hud-label">Рекорд</div>
            <div className="font-display text-3xl text-gold tabular-nums">
              {hud.best.toLocaleString("ru-RU")}
            </div>
          </div>
        </div>
        {hud.scoreBreakdown && <ScoreBreakdownTable breakdown={hud.scoreBreakdown} />}
        {topSubmit}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button className="btn-arcade px-8 py-3.5 text-lg" onClick={onRestart}>
            Ещё раз
          </button>
          <button className="btn-ghost px-6 py-3.5" onClick={onMenu}>
            В меню
          </button>
        </div>
        <div className="mt-4 text-xs text-dim">
          или жми <Key wide>ПРОБЕЛ</Key>
        </div>
      </div>
    </div>
  )
}

function SpaceStationVista({ accentColor }: { accentColor: string }) {
  return (
    <div className="relative my-3 h-36 w-full overflow-hidden rounded-xl border border-cyan-500/30 bg-[#020712] shadow-[0_0_20px_rgba(3,14,28,0.8)] sm:h-44">
      <svg
        viewBox="0 0 600 200"
        className="h-full w-full object-cover"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="sunGlow" cx="75%" cy="30%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="25%" stopColor="#9df2ff" stopOpacity="0.8" />
            <stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.4" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="earthBody" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0c4a6e" />
            <stop offset="40%" stopColor="#082f49" />
            <stop offset="100%" stopColor="#020d1a" />
          </linearGradient>
          <linearGradient id="gelVent" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#35e0ff" stopOpacity="0.8" />
            <stop offset="70%" stopColor="#5dffb0" stopOpacity="0.3" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Звёздное поле */}
        {[
          [35, 25, 1],
          [80, 60, 1.5],
          [140, 30, 0.8],
          [190, 75, 1.2],
          [260, 20, 1],
          [310, 45, 1.5],
          [370, 15, 0.9],
          [420, 50, 1.2],
          [490, 25, 1.6],
          [540, 70, 1],
          [570, 35, 1.3],
          [110, 85, 0.7],
          [220, 95, 1.1],
          [460, 80, 0.9],
          [70, 120, 1.2],
          [520, 110, 1],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#e0f2fe" opacity={0.7} />
        ))}

        {/* Восход солнца над горизонтом Земли */}
        <circle cx="460" cy="120" r="140" fill="url(#sunGlow)" />
        <line x1="460" y1="120" x2="350" y2="40" stroke="#ffffff" strokeWidth="1.5" opacity="0.4" />
        <line x1="460" y1="120" x2="570" y2="190" stroke="#38bdf8" strokeWidth="1" opacity="0.3" />

        {/* Кривизна Земли */}
        <circle cx="300" cy="620" r="490" fill="url(#earthBody)" />
        {/* Атмосферный ореол */}
        <path
          d="M -50 140 Q 300 115 650 140"
          stroke="#38bdf8"
          strokeWidth="6"
          fill="none"
          opacity="0.8"
          filter="url(#glow)"
        />
        <path
          d="M -50 140 Q 300 115 650 140"
          stroke="#ffffff"
          strokeWidth="2"
          fill="none"
          opacity="0.9"
        />

        {/* Выброс отработанного крио-биогеля в вакуум */}
        <path
          d="M 180 85 C 140 70, 90 60, 20 65"
          stroke="url(#gelVent)"
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
          opacity="0.7"
          filter="url(#glow)"
        />
        <path
          d="M 180 95 C 130 100, 70 110, 10 115"
          stroke="url(#gelVent)"
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
          opacity="0.6"
          filter="url(#glow)"
        />

        {/* Станция «СФЕРА-1080» */}
        <g transform="translate(180, 70)">
          {/* Раскрытые радиаторы/панели станции */}
          <rect
            x="-35"
            y="8"
            width="28"
            height="6"
            rx="1"
            fill="#0369a1"
            stroke="#38bdf8"
            strokeWidth="1"
          />
          <rect
            x="27"
            y="8"
            width="28"
            height="6"
            rx="1"
            fill="#0369a1"
            stroke="#38bdf8"
            strokeWidth="1"
          />
          <line x1="-35" y1="11" x2="55" y2="11" stroke="#38bdf8" strokeWidth="0.8" opacity="0.7" />

          {/* Каркас и манипуляторы */}
          <line x1="-5" y1="2" x2="25" y2="2" stroke="#64748b" strokeWidth="2" />
          <line x1="-5" y1="20" x2="25" y2="20" stroke="#64748b" strokeWidth="2" />

          {/* Центральный модуль "СФЕРА" */}
          <circle
            cx="10"
            cy="11"
            r="14"
            fill="#0f172a"
            stroke={accentColor}
            strokeWidth="2"
            filter="url(#glow)"
          />
          {/* Обзорный купол */}
          <circle cx="10" cy="11" r="7" fill="#38bdf8" opacity="0.85" />
          <circle cx="8" cy="9" r="2.5" fill="#ffffff" opacity="0.9" />

          {/* Игровой зонд / манипулятор возвращается в док */}
          <circle cx="34" cy="-2" r="3.5" fill="#35e0ff" filter="url(#glow)" />
          <line
            x1="18"
            y1="6"
            x2="31"
            y2="0"
            stroke="#35e0ff"
            strokeWidth="1"
            strokeDasharray="2,2"
            opacity="0.8"
          />
        </g>

        {/* Кибер-сетка телеметрии */}
        <text x="18" y="24" fill="#38bdf8" fontSize="9" fontFamily="monospace" opacity="0.8">
          СФЕРА-1080 // ОРБИТА: 420 КМ // СБРОС ХЛАДАГЕНТА: ЗАВЕРШЁН
        </text>
        <text x="18" y="185" fill="#94a3b8" fontSize="8" fontFamily="monospace" opacity="0.6">
          ТЕЛЕМЕТРИЯ: ЗЕМЛЯ-1 // СИГНАЛ 100% // ШЛЮЗЫ: ОТКРЫТЫ
        </text>
      </svg>
    </div>
  )
}

/** Победа: космический твист станции «СФЕРА-1080» (кампания) или классический аркадный триумф. */
export function WinScreen({
  hud,
  topSubmit,
  onRestart,
  onMenu,
}: {
  hud: HudData
  topSubmit: ReactNode
  onRestart: () => void
  onMenu: () => void
}) {
  const isCampaign = hud.mode === "campaign" || hud.mode === "daily"
  const epilogue = isCampaign ? getFinalEpilogue(hud.finalBossDefeated) : null

  if (isCampaign && epilogue) {
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto p-4 sm:p-6">
        <div className="anim-pop my-auto w-full max-w-xl text-center">
          {hud.mode === "daily" && (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-950/40 px-3 py-1 text-xs font-display font-bold text-purple-300">
              <span>📅</span>
              <span>ЕЖЕДНЕВНОЕ ИСПЫТАНИЕ</span>
            </div>
          )}
          {/* Статус телеметрии станции */}
          <div className="mb-2 flex items-center justify-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span className="font-mono text-[11px] font-bold tracking-widest text-emerald-300">
              {epilogue.stationStatus}
            </span>
          </div>

          <h2
            className="font-display text-2xl font-black tracking-wide sm:text-4xl"
            style={{
              color: epilogue.accentColor,
              textShadow: `0 0 24px ${epilogue.accentColor}90, 0 2px 0 rgba(0,0,0,0.9)`,
            }}
          >
            {epilogue.title}
          </h2>

          <div className="mt-1 font-mono text-xs tracking-wider text-foam/70">
            {epilogue.subtitle}
          </div>

          {/* Панорама космоса и орбитальной станции */}
          <SpaceStationVista accentColor={epilogue.accentColor} />

          {/* Расшифровка журнала лора */}
          <div className="rounded-xl border border-foam/15 bg-deep/85 p-3.5 text-left font-mono text-xs leading-relaxed text-foam/90 shadow-2xl backdrop-blur-md sm:p-4 sm:text-sm">
            <div className="mb-2 flex items-center gap-2 text-[10px] font-bold tracking-widest text-cyan-neon sm:text-[11px]">
              <span>🛰 ТЕЛЕМЕТРИЯ ЦУП // РАСШИФРОВКА БОРТОВОГО ЖУРНАЛА</span>
              <span className="h-0.5 flex-1 rounded bg-cyan-neon/30" />
            </div>
            <p className="text-foam/95">{epilogue.text}</p>
          </div>

          {/* Награда мета-кристаллами за завершение экспедиции */}
          <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-purple-500/40 bg-purple-950/40 px-4 py-1.5 shadow-[0_0_15px_rgba(168,85,247,0.25)]">
            <span className="font-display text-sm font-bold text-purple-200">
              ЭКСПЕДИЦИЯ ЗАВЕРШЕНА:
            </span>
            <span className="font-display text-base font-black text-purple-300">+150 💠</span>
            <span className="text-[11px] font-mono text-purple-300/80">МЕТА-КРИСТАЛЛОВ</span>
          </div>

          {hud.newRecord && (
            <div className="anim-banner mx-auto mt-3 inline-block border border-gold bg-gold/15 px-4 py-1.5 font-display text-sm tracking-widest text-gold">
              НОВЫЙ РЕКОРД!
            </div>
          )}

          {/* Статистика забега */}
          <div className="mt-3 flex justify-center gap-2 sm:gap-3">
            <div className="hud-chip px-4 py-2 sm:px-6 sm:py-2.5">
              <div className="hud-label">Счёт</div>
              <div className="font-display text-2xl text-foam tabular-nums sm:text-3xl">
                {hud.score.toLocaleString("ru-RU")}
              </div>
            </div>
            <div className="hud-chip px-4 py-2 sm:px-6 sm:py-2.5">
              <div className="hud-label">Рекорд</div>
              <div className="font-display text-2xl text-gold tabular-nums sm:text-3xl">
                {hud.best.toLocaleString("ru-RU")}
              </div>
            </div>
            {hud.coins > 0 && (
              <div className="hud-chip px-4 py-2 sm:px-6 sm:py-2.5">
                <div className="hud-label">Монеты</div>
                <div className="font-display text-2xl text-gold tabular-nums sm:text-3xl">
                  {hud.coins}
                </div>
              </div>
            )}
          </div>

          {hud.scoreBreakdown && <ScoreBreakdownTable breakdown={hud.scoreBreakdown} />}

          {topSubmit}

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button className="btn-arcade px-8 py-3 text-base sm:text-lg" onClick={onRestart}>
              Сыграть снова
            </button>
            <button className="btn-ghost px-6 py-3 text-base" onClick={onMenu}>
              В меню
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto p-6">
      <div className="anim-pop my-auto w-full max-w-lg text-center">
        {hud.mode === "daily" && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-950/40 px-3 py-1 text-xs font-display font-bold text-purple-300">
            <span>📅</span>
            <span>ЕЖЕДНЕВНОЕ ИСПЫТАНИЕ</span>
          </div>
        )}
        {hud.mode === "boss_rush" && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-950/40 px-3 py-1 text-xs font-display font-bold text-amber-300">
            <span>⚡</span>
            <span>БОСС-РАШ ПОЛНОСТЬЮ ПРОЙДЕН! (8/8)</span>
          </div>
        )}
        <div className="hud-label mb-2 tracking-[0.35em]">Все шары лопнули</div>
        <h2
          className="font-display text-6xl text-mint sm:text-7xl"
          style={{ textShadow: "0 0 30px rgba(93,255,176,0.7), 0 4px 0 rgba(4,18,26,0.9)" }}
        >
          ПОБЕДА!
        </h2>
        <div className="mx-auto mt-5 flex justify-center gap-2">
          {["#35e0ff", "#5dffb0", "#ffc94d", "#ff6a5c", "#ff5ca8"].map((c) => (
            <IconBall key={c} color={c} className="anim-bob h-8 w-8" />
          ))}
        </div>
        {hud.newRecord && (
          <div className="anim-banner mx-auto mt-4 inline-block border border-gold bg-gold/15 px-4 py-1.5 font-display text-sm tracking-widest text-gold">
            НОВЫЙ РЕКОРД!
          </div>
        )}
        <div className="mt-6 flex justify-center gap-3">
          <div className="hud-chip px-6 py-3">
            <div className="hud-label">Счёт</div>
            <div className="font-display text-3xl text-foam tabular-nums">
              {hud.score.toLocaleString("ru-RU")}
            </div>
          </div>
          <div className="hud-chip px-6 py-3">
            <div className="hud-label">Рекорд</div>
            <div className="font-display text-3xl text-gold tabular-nums">
              {hud.best.toLocaleString("ru-RU")}
            </div>
          </div>
        </div>
        {hud.scoreBreakdown && <ScoreBreakdownTable breakdown={hud.scoreBreakdown} />}
        {topSubmit}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button className="btn-arcade px-8 py-3.5 text-lg" onClick={onRestart}>
            Сыграть снова
          </button>
          <button className="btn-ghost px-6 py-3.5" onClick={onMenu}>
            В меню
          </button>
        </div>
      </div>
    </div>
  )
}

/** Полупрозрачное окно с подсчётом накапливаемых промежуточных очков после каждого уровня. */
export function IntermediateScoreModal({
  data,
  onContinue,
}: {
  data: IntermediateScoreData
  onContinue: () => void
}) {
  const [progress, setProgress] = useState(0)
  const [isCounting, setIsCounting] = useState(true)
  const animRef = useRef<number | null>(null)
  const startTimeRef = useRef<number | null>(null)
  const duration = 3000 // 3 секунды процесса подсчёта

  const finishCounting = useCallback(() => {
    if (animRef.current !== null) {
      cancelAnimationFrame(animRef.current)
      animRef.current = null
    }
    setProgress(1)
    setIsCounting(false)
  }, [])

  useEffect(() => {
    let active = true

    const frame = (timestamp: number) => {
      if (!active) return
      if (startTimeRef.current === null) {
        startTimeRef.current = timestamp
      }
      const elapsed = timestamp - startTimeRef.current
      const currentProgress = Math.min(1, elapsed / duration)
      setProgress(currentProgress)

      if (currentProgress < 1) {
        animRef.current = requestAnimationFrame(frame)
      } else {
        setIsCounting(false)
        animRef.current = null
      }
    }

    animRef.current = requestAnimationFrame(frame)

    return () => {
      active = false
      if (animRef.current !== null) {
        cancelAnimationFrame(animRef.current)
      }
    }
  }, [duration])

  // Управление с клавиатуры (Space / Enter): во время подсчёта ускоряет его, после — продолжает игру.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault()
        if (isCounting) {
          finishCounting()
        } else {
          onContinue()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [finishCounting, isCounting, onContinue])

  // Плавное кубическое замедление к концу 3 секунд
  const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
  const eased = easeOut(progress)
  const displayedLevelScore = Math.round(data.levelScore * eased)
  const displayedTotalScore = data.previousScore + displayedLevelScore

  return (
    <div
      data-testid="intermediate-score-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-abyss/80 backdrop-blur-md anim-fade-in"
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-cyan-500/40 bg-deep/90 p-5 sm:p-6 shadow-[0_0_50px_rgba(34,211,238,0.25)] text-center font-mono max-h-[92vh] overflow-y-auto arcade-scrollbar">
        {/* Верхний бейдж */}
        <div className="mb-2 flex items-center justify-between border-b border-foam/10 pb-2">
          <div className="flex items-center gap-2">
            <span className="text-sm">⚡</span>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-cyan-neon">
              Промежуточный подсчёт очков
            </span>
          </div>
          {data.mutatorBonusPercent > 0 && (
            <span className="rounded border border-purple-500/30 bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
              +{data.mutatorBonusPercent}% Мутаторы
            </span>
          )}
        </div>

        {/* Заголовок уровня */}
        <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wider text-cyan-neon drop-shadow-[0_0_12px_rgba(34,211,238,0.6)]">
          {data.title}
        </h2>
        {data.sectorRank && (
          <div className="mt-2 flex items-center justify-center gap-2">
            <span
              data-testid="sector-rank-badge"
              className={
                "inline-flex h-11 w-11 items-center justify-center rounded-full border-2 font-display text-xl font-bold " +
                (data.sectorRank === "S"
                  ? "border-amber-400/70 bg-amber-400/20 text-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.55)]"
                  : data.sectorRank === "A"
                    ? "border-mint/60 bg-mint/15 text-mint shadow-[0_0_14px_rgba(93,255,176,0.4)]"
                    : "border-cyan-500/50 bg-cyan-500/10 text-cyan-neon")
              }
              title={`Ранг сектора: ${data.sectorRank}`}
            >
              {data.sectorRank}
            </span>
            <span className="text-left text-[11px] font-sans text-foam/70">
              Ранг сектора
              {data.sectorParSeconds ? (
                <span className="block text-[10px] text-foam/45">
                  эталон {data.sectorParSeconds} с · время {data.timeSeconds} с
                </span>
              ) : null}
            </span>
          </div>
        )}
        {data.subtitle && <p className="mt-0.5 text-xs text-foam/60 font-sans">{data.subtitle}</p>}
        {data.eventDescription && (
          <p className="mt-3 text-sm italic text-foam/80 font-sans border-t border-foam/10 pt-2 px-2">
            «{data.eventDescription}»
          </p>
        )}

        {/* Основные блоки очков */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-mint/30 bg-mint/10 p-3">
            <div className="text-[11px] uppercase tracking-wider text-mint/80 font-sans">
              За уровень
            </div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-mint tabular-nums">
              +{displayedLevelScore.toLocaleString("ru-RU")}
            </div>
          </div>

          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3">
            <div className="text-[11px] uppercase tracking-wider text-cyan-neon/80 font-sans">
              Накоплено всего
            </div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-cyan-neon tabular-nums">
              {displayedTotalScore.toLocaleString("ru-RU")}
            </div>
          </div>
        </div>

        {/* Прогресс-бар процесса подсчёта (3 секунды) */}
        <div className="mt-4 rounded-xl border border-foam/10 bg-black/40 p-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-sans text-[11px] text-foam/80">
              {isCounting ? "⚡ Подсчёт промежуточных очков..." : "✅ Подсчёт завершён"}
            </span>
            <span className="font-mono text-xs font-bold text-cyan-neon tabular-nums">
              {Math.round(progress * 100)}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-foam/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-neon via-purple-500 to-mint shadow-[0_0_10px_rgba(34,211,238,0.7)] transition-all duration-75"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>

        {/* Сводка достижений и бонусов уровня */}
        <div className="mt-4 grid grid-cols-2 gap-2 text-left text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-foam/10 bg-foam/5 px-2.5 py-1.5">
            <span className="text-[10px] text-foam/50 block font-sans">Блоки уровня</span>
            <span className="font-bold text-foam tabular-nums">
              🧱 {data.levelBlocks}{" "}
              <span className="text-[10px] text-foam/40">({data.totalBlocks})</span>
            </span>
          </div>

          <div className="rounded-lg border border-foam/10 bg-foam/5 px-2.5 py-1.5">
            <span className="text-[10px] text-foam/50 block font-sans">Комбо</span>
            <span className="font-bold text-amber-400 tabular-nums">
              🔥 ×{Math.max(1, data.maxCombo)}
            </span>
          </div>

          <div className="rounded-lg border border-foam/10 bg-foam/5 px-2.5 py-1.5">
            <span className="text-[10px] text-foam/50 block font-sans">Жизни / Щиты</span>
            <span className="font-bold text-pink-400 tabular-nums">
              💖 {data.lives} <span className="text-cyan-300">🛡 {data.shields}</span>
            </span>
          </div>

          {data.isCleanClear && (
            <div className="col-span-2 sm:col-span-1 rounded-lg border border-mint/20 bg-mint/5 px-2.5 py-1.5">
              <span className="text-[10px] text-mint/70 block font-sans">Чистая игра</span>
              <span className="font-bold text-mint">+500 очков</span>
            </div>
          )}

          {data.isFastClear && (
            <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/5 px-2.5 py-1.5">
              <span className="text-[10px] text-cyan-300/70 block font-sans">Скорость</span>
              <span className="font-bold text-cyan-300">⏱ {data.timeSeconds} с (&lt;45 с)</span>
            </div>
          )}

          {data.crystalsEarned !== undefined && data.crystalsEarned > 0 && (
            <div className="rounded-lg border border-purple-400/20 bg-purple-400/5 px-2.5 py-1.5">
              <span className="text-[10px] text-purple-300/70 block font-sans">Кристаллы</span>
              <span className="font-bold text-purple-300">💎 +{data.crystalsEarned}</span>
            </div>
          )}

          {data.sectorRankCrystals !== undefined && data.sectorRankCrystals > 0 && (
            <div className="rounded-lg border border-amber-400/25 bg-amber-400/5 px-2.5 py-1.5">
              <span className="text-[10px] text-amber-300/70 block font-sans">
                Ранг {data.sectorRank}
              </span>
              <span className="font-bold text-amber-300">💎 +{data.sectorRankCrystals}</span>
            </div>
          )}

          {data.metaCrystalsEarned !== undefined && data.metaCrystalsEarned > 0 && (
            <div className="rounded-lg border border-sky-400/20 bg-sky-400/5 px-2.5 py-1.5">
              <span className="text-[10px] text-sky-300/70 block font-sans">Мета-кристаллы</span>
              <span className="font-bold text-sky-300">💠 +{data.metaCrystalsEarned}</span>
            </div>
          )}
        </div>

        {/* Детализация очков (если доступна) */}
        {data.items && data.items.length > 0 && (
          <div className="mt-3 text-left">
            <div className="space-y-1 text-xs">
              {data.items.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded px-2 py-0.5 text-[11px] text-foam/70 bg-foam/5"
                >
                  <span className="truncate">
                    {item.icon} {item.label}
                  </span>
                  <span className="font-mono font-bold text-mint tabular-nums shrink-0">
                    {item.points > 0 ? `+${item.points.toLocaleString("ru-RU")}` : item.detail}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Кнопка "Продолжить" */}
        <div className="mt-5">
          {isCounting ? (
            <button
              type="button"
              className="btn-ghost w-full py-3.5 text-xs sm:text-sm uppercase tracking-wider text-foam/70 hover:text-foam active:scale-95 transition-all"
              onClick={finishCounting}
            >
              Завершить подсчёт ⏭
            </button>
          ) : (
            <button
              type="button"
              className="btn-arcade w-full py-3.5 text-base sm:text-lg font-bold uppercase tracking-wider shadow-[0_0_25px_rgba(34,211,238,0.5)] active:scale-95 anim-pulse"
              onClick={onContinue}
              autoFocus
            >
              Продолжить ➔
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Модальное окно обнаружения нового боевого модуля челнока (T-081). */
export function DiscoveredModuleModal({
  data,
  onContinue,
}: {
  data: DiscoveredModuleData
  onContinue: () => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Боевой модуль обнаружен"
      className="fixed inset-0 z-50 flex items-center justify-center bg-abyss/85 p-4 backdrop-blur-md anim-fade-in"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border-2 border-cyan-neon bg-gradient-to-b from-deep/95 via-abyss/90 to-deep/95 p-6 shadow-[0_0_50px_rgba(0,240,255,0.35)] text-center text-foam">
        {/* Фоновые неоновые кольца */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-cyan-neon/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-48 w-48 rounded-full bg-mint/15 blur-3xl" />

        <div className="relative z-10 space-y-4">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-neon/40 bg-cyan-neon/10 px-3 py-1 font-mono text-xs font-bold text-cyan-neon tracking-wider uppercase">
            <span>⚡ {data.source ?? "ТАЙНИК СТАНЦИИ"}</span>
          </div>

          <div className="flex flex-col items-center justify-center">
            <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-cyan-neon/60 bg-cyan-950/50 shadow-[0_0_30px_rgba(0,240,255,0.4)] animate-pulse">
              <span className="text-4xl">
                {data.icon === "laser"
                  ? "🔴"
                  : data.icon === "shield"
                    ? "🛡️"
                    : data.icon === "magnet"
                      ? "🧲"
                      : data.icon === "spark"
                        ? "⚡"
                        : data.icon === "rocket"
                          ? "🚀"
                          : data.icon === "combo"
                            ? "🧠"
                            : data.icon === "aim"
                              ? "🎯"
                              : "💎"}
              </span>
            </div>
            <h2 className="mt-4 font-display text-xl sm:text-2xl font-black text-cyan-neon tracking-wide">
              {data.name}
            </h2>
            {data.subtitle && (
              <div className="text-xs font-mono text-dim mt-0.5 tracking-wider uppercase">
                {data.subtitle}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-line/40 bg-black/40 p-4 text-xs sm:text-sm leading-relaxed text-foam/90">
            {data.desc}
          </div>

          <div className="rounded-lg border border-mint/30 bg-mint/10 py-1.5 text-xs font-display font-bold text-mint shadow-[0_0_12px_rgba(0,255,163,0.2)]">
            МОДУЛЬ УСПЕШНО ИНТЕГРИРОВАН В СИСТЕМУ ЧЕЛНОКА
          </div>

          <button
            type="button"
            onClick={onContinue}
            autoFocus
            className="btn-arcade w-full py-3.5 text-base sm:text-lg font-bold uppercase tracking-wider shadow-[0_0_25px_rgba(0,240,255,0.4)] active:scale-95 anim-pulse cursor-pointer"
          >
            ПРИНЯТЬ МОДУЛЬ ➔
          </button>
        </div>
      </div>
    </div>
  )
}
