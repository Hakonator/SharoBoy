import { useCallback, useEffect, useRef, useState } from "react"

import { Game, type HudData } from "./game/game"
import {
  BootErrorScreen,
  AchToasts,
  HudOverlay,
  MapScreen,
  MenuScreen,
  PauseScreen,
  GameOverScreen,
  WinScreen,
  IntermediateScoreModal,
  DiscoveredModuleModal,
  TopSubmit,
  SettingsModal,
  DailyRunModal,
  WaveDraftModal,
} from "./ui/screens"
import { CommunityMaps } from "./ui/screens/communityMaps"
import { AdminPanel } from "./ui/screens/AdminPanel"
import { CampaignModifiersModal } from "./ui/screens/CampaignModifiersModal"
import { useAchToasts } from "./ui/useAchToasts"
import { useDebugControls } from "./ui/useDebugControls"
import { useLeaderboard } from "./ui/useLeaderboard"
import { usePlayerStats } from "./ui/usePlayerStats"
import { usePortrait } from "./ui/usePortrait"
import { useTouchDevice } from "./ui/useTouchDevice"
import { MapTesterView } from "./ui/MapTesterView"
import type { MapPlaylistSpec, PlayerMapSpec } from "./game/mapSpec"
import { clearAccountStorage } from "./game/account"
import { DEFAULT_TACTICAL_MODULES } from "./game/tacticalModules"
import { EditorView } from "./ui/editor"

const INITIAL_HUD: HudData = {
  phase: "menu",
  score: 0,
  best: 0,
  lives: 3,
  level: 1,
  levelCount: 4,
  levelName: "СТРЕЛА",
  mode: "campaign",
  wave: 0,
  combo: 0,
  blocksLeft: 0,
  muted: false,
  musicMuted: false,
  musicVolume: 1,
  sfxVolume: 1,
  newAchievements: [],
  banner: null,
  stuck: true,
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
  coins: 0,
  crystals: 0,
  upgrades: {},
  tacticalModules: { ...DEFAULT_TACTICAL_MODULES },
  top: [],
  topEndless: [],
  map: null,
  campaignEvent: null,
}

/* ---------- app ---------- */
export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<Game | null>(null)
  const [hud, setHud] = useState<HudData>(INITIAL_HUD)
  const [bootError, setBootError] = useState<string | null>(null)
  const [showMapTester, setShowMapTester] = useState(false)
  const [showEditor, setShowEditor] = useState(false)
  const [editorMap, setEditorMap] = useState<PlayerMapSpec | null>(null)
  const [mapTesterJson, setMapTesterJson] = useState<string | undefined>()
  const [showCommunityMaps, setShowCommunityMaps] = useState(false)
  const [showAdminPanel, setShowAdminPanel] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showModifiersModal, setShowModifiersModal] = useState(false)
  const [showDailyModal, setShowDailyModal] = useState(false)

  const onHud = useCallback((h: HudData) => setHud(h), [])

  /* Ник редактируется в меню и в форме топа: сразу пишем в localStorage,
     движок синхронизируется эффектом по [nick] ниже (game.setNick). */
  const [nick, setNick] = useState<string>(() => {
    try {
      return localStorage.getItem("sharoboy-nick") ?? ""
    } catch {
      return ""
    }
  })
  const handleNickChange = useCallback((v: string) => {
    setNick(v)
    try {
      localStorage.setItem("sharoboy-nick", v)
    } catch {
      /* приватный режим — ник просто не сохранится */
    }
  }, [])

  const { unlocked, achToasts, resetUnlocked } = useAchToasts(hud)
  const { stats, resetStats } = usePlayerStats(hud)
  const debug = useDebugControls(gameRef)
  const leaderboard = useLeaderboard(hud, nick, handleNickChange)
  /** Вертикальный экран: HUD живёт в зарезервированной неигровой зоне сверху. */
  const portrait = usePortrait()
  const isTouch = useTouchDevice()

  const handleResetAccount = useCallback(() => {
    clearAccountStorage()
    gameRef.current?.resetAccountData()
    resetUnlocked()
    resetStats()
    handleNickChange("")
  }, [handleNickChange, resetUnlocked, resetStats])

  /**
   * Награда за задания дня (T-059). Начисление идёт через движок, чтобы
   * мета-кристаллы сохранились вместе с остальным прогрессом; повторный клик
   * ничего не выдаёт (выдача строго один раз — проверка в `dailyQuests`).
   */
  const [questClaims, setQuestClaims] = useState(0)
  const handleClaimDailyQuests = useCallback(() => {
    const result = gameRef.current?.claimDailyQuests()
    if (result?.ok) setQuestClaims((n) => n + 1)
  }, [])
  // Счётчик заставляет меню и модалку перечитать задания из хранилища после выдачи.
  void questClaims

  /* Инициализация движка: без этого gameRef.current остаётся null,
     и кнопки меню (Кампания / Бесконечный) не запускают игру. */
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    try {
      const game = new Game(canvas, onHud, nick)
      gameRef.current = game
      game.attach()
      return () => game.destroy()
    } catch (e) {
      setBootError(e instanceof Error ? e.message : String(e))
    }
    // nick синхронизируется отдельно через gameRef.current.setNick, чтобы ввод текста не перезапускал Game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onHud])

  /* Синхронизация ника с движком при изменении без пересоздания Game. */
  useEffect(() => {
    if (gameRef.current) {
      gameRef.current.setNick(nick)
    }
  }, [nick])

  const g = () => gameRef.current
  const inGame = hud.phase === "playing" || hud.phase === "paused"
  const startMapTest = (spec: PlayerMapSpec) => {
    setMapTesterJson(JSON.stringify(spec, null, 2))
    setShowMapTester(false)
    g()?.startCustomMap(spec, () => setShowMapTester(true))
  }

  const startEditorTest = (spec: PlayerMapSpec) => {
    setEditorMap(spec)
    setShowEditor(false)
    g()?.startCustomMap(spec, () => setShowEditor(true))
  }

  const startCommunityMap = (spec: PlayerMapSpec) => {
    setShowCommunityMaps(false)
    g()?.startCustomMap(spec, () => setShowCommunityMaps(true))
  }

  const startCommunityPlaylist = (playlist: MapPlaylistSpec) => {
    setShowCommunityMaps(false)
    g()?.startCustomPlaylist(playlist, () => setShowCommunityMaps(true))
  }

  const startAdminMap = (spec: PlayerMapSpec) => {
    setShowAdminPanel(false)
    g()?.startCustomMap(spec, () => setShowAdminPanel(true))
  }

  const topSubmit = (
    <TopSubmit
      show={
        leaderboard.submitState !== "done" &&
        hud.score > 0 &&
        (hud.phase === "over" || hud.phase === "won" || leaderboard.pendingMenuEndlessSubmit)
      }
      state={leaderboard.submitState}
      error={leaderboard.submitError}
      nick={nick}
      onNickChange={handleNickChange}
      onSubmit={() => void leaderboard.handleTopSubmit()}
    />
  )

  return (
    <div className="relative h-full w-full overflow-hidden font-body">
      {bootError && <BootErrorScreen error={bootError} onReload={() => window.location.reload()} />}

      {/* h-full/w-full обязательны: canvas — replaced-элемент, absolute inset-0 его
          не растягивает, и при devicePixelRatio > 1 он вылезал за пределы экрана */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      <AchToasts toasts={achToasts} />

      <HudOverlay
        hud={hud}
        inGame={inGame}
        portrait={portrait}
        onPause={() => g()?.togglePause()}
        onMute={() => g()?.toggleMute()}
        onMusic={() => g()?.toggleMusic()}
        onMusicVolume={(v) => g()?.setMusicVolume(v)}
        onSfxVolume={(v) => g()?.setSfxVolume(v)}
        debug={debug.debug}
        onDebugSkipLevel={() => g()?.debugSkipLevel()}
        onExitCustomMap={() => g()?.stopCustomMap()}
        onDismissBossDialog={() => g()?.dismissBossDialog()}
      />

      {hud.phase === "map" && (
        <MapScreen
          hud={hud}
          onMapNode={(id) => g()?.enterMapNode(id)}
          onEventDismiss={() => g()?.dismissCampaignEvent()}
          onEventChoice={(idx) => g()?.chooseCampaignEventOption(idx)}
          onBuyShopItem={(id) => g()?.buyCampaignShopItem(id)}
          onCloseShop={() => g()?.closeCampaignShop()}
          onMenu={() => g()?.toMenu()}
        />
      )}

      {hud.phase === "menu" && (
        <>
          <MenuScreen
            hud={hud}
            stats={stats}
            nick={nick}
            period={leaderboard.period}
            screen={leaderboard.screen}
            globalTop={leaderboard.globalTop}
            globalTopEndless={leaderboard.globalTopEndless}
            globalTopDaily={leaderboard.globalTopDaily}
            unlocked={unlocked}
            topSubmit={topSubmit}
            onNickChange={handleNickChange}
            onPeriod={leaderboard.setPeriod}
            onScreen={leaderboard.setScreen}
            onCampaign={() => {
              if (hud.savedCampaign && g()?.resumeCampaign()) return
              setShowModifiersModal(true)
            }}
            onNewCampaign={() => setShowModifiersModal(true)}
            onDaily={() => setShowDailyModal(true)}
            onEndless={() => g()?.startEndless()}
            onBossRush={() => g()?.startBossRush()}
            onCommunityMaps={() => setShowCommunityMaps(true)}
            onAdmin={() => setShowAdminPanel(true)}
            onBuyUpgrade={(id) => g()?.buyUpgrade(id)}
            onUnlockClass={(id) => g()?.unlockShuttleClass(id)}
            onSelectClass={(id) => g()?.selectShuttleClass(id)}
            onUnlockBlueprint={(id) => g()?.unlockBlueprint(id)}
            onClaimDailyQuests={handleClaimDailyQuests}
            onBuyCosmetic={(category, id) => g()?.buyCosmeticItem(category, id)}
            onEquipCosmetic={(category, id) => g()?.equipCosmeticItem(category, id)}
            debug={debug.debug}
            onToggleDebug={debug.handleToggleDebug}
            debugBoss={debug.debugBoss}
            onSelectDebugBoss={debug.handleSelectDebugBoss}
            isDebugEffectActive={debug.handleIsDebugEffectActive}
            onToggleDebugEffect={debug.handleToggleDebugEffect}
            onDebugStartGame={debug.handleDebugStartGame}
            onMute={() => g()?.toggleMute()}
            onMusic={() => g()?.toggleMusic()}
            onMusicVolume={(v) => g()?.setMusicVolume(v)}
            onSfxVolume={(v) => g()?.setSfxVolume(v)}
            onOpenSettings={() => setShowSettings(true)}
          />
          {/* Инструменты автора: на смартфоне это две компактные кнопки под
              заголовком, от `sm` — прежние кнопки в левом верхнем углу. */}
          <div className="absolute left-3 top-3 z-50 flex items-center gap-2 sm:left-6 sm:top-6 sm:flex-col sm:items-stretch sm:gap-3">
            <button
              className="rounded-lg border border-cyan-neon/50 bg-deep/90 px-2 py-1.5 text-[11px] text-cyan-neon shadow-lg hover:bg-cyan-neon/10 sm:px-3 sm:py-2 sm:text-sm"
              onClick={() => setShowMapTester(true)}
              type="button"
            >
              Тестер карт
            </button>
            <button
              className="rounded-lg border border-mint/50 bg-deep/90 px-2 py-1.5 text-[11px] text-mint shadow-lg hover:bg-mint/10 sm:px-3 sm:py-2 sm:text-sm"
              onClick={() => {
                if (isTouch) {
                  alert("Для редактирования карт используйте десктоп или планшет.")
                } else {
                  setShowEditor(true)
                }
              }}
              type="button"
            >
              Редактор карт
            </button>
          </div>
          {showModifiersModal && (
            <CampaignModifiersModal
              onStart={(modifiers) => {
                setShowModifiersModal(false)
                g()?.startGame(modifiers)
              }}
              onClose={() => setShowModifiersModal(false)}
            />
          )}
          {showDailyModal && (
            <DailyRunModal
              onStart={() => {
                setShowDailyModal(false)
                g()?.startDaily()
              }}
              onClose={() => setShowDailyModal(false)}
              onClaimQuests={handleClaimDailyQuests}
            />
          )}
        </>
      )}

      {showCommunityMaps && hud.phase === "menu" && (
        <CommunityMaps
          onBack={() => setShowCommunityMaps(false)}
          onEditCopy={(copiedSpec) => {
            if (isTouch) {
              alert("Для редактирования карт используйте десктоп или планшет.")
            } else {
              setEditorMap(copiedSpec)
              setShowCommunityMaps(false)
              setShowEditor(true)
            }
          }}
          onPlay={startCommunityMap}
          onPlayPlaylist={startCommunityPlaylist}
        />
      )}

      {showAdminPanel && hud.phase === "menu" && (
        <AdminPanel onBack={() => setShowAdminPanel(false)} onTestRun={startAdminMap} />
      )}

      {showMapTester && hud.phase === "menu" && (
        <MapTesterView
          initialJson={mapTesterJson}
          onClose={() => setShowMapTester(false)}
          onPlay={startMapTest}
        />
      )}

      {showEditor && hud.phase === "menu" && (
        <EditorView
          initialMap={editorMap}
          key={editorMap?.id}
          musicMuted={hud.musicMuted}
          onClose={() => {
            setShowEditor(false)
            setEditorMap(null)
          }}
          onNextMusicTrack={() => g()?.nextMusicTrack()}
          onTestRun={startEditorTest}
          onToggleMusic={() => g()?.toggleMusic()}
          playerNick={nick}
        />
      )}

      {editorMap && (hud.phase === "won" || hud.phase === "over") && showEditor && (
        <EditorView
          initialMap={editorMap}
          key={editorMap.id}
          onClose={() => {
            setShowEditor(false)
            setEditorMap(null)
          }}
          onTestRun={startEditorTest}
          musicMuted={hud.musicMuted}
          onToggleMusic={() => g()?.toggleMusic()}
          onNextMusicTrack={() => g()?.nextMusicTrack()}
          playerNick={nick}
        />
      )}

      {hud.phase === "paused" && (
        <PauseScreen
          hud={hud}
          onResume={() => g()?.togglePause()}
          onRestart={() =>
            hud.mode === "boss_rush"
              ? g()?.startBossRush()
              : hud.mode === "endless"
                ? g()?.startEndless()
                : hud.mode === "daily"
                  ? g()?.startDaily()
                  : g()?.startGame()
          }
          onMenu={() => g()?.toMenu()}
          onOpenSettings={() => setShowSettings(true)}
          onToggleModule={(key) => g()?.toggleTacticalModule(key)}
        />
      )}

      {showSettings && (
        <SettingsModal
          hud={hud}
          onClose={() => setShowSettings(false)}
          onMusicVolume={(v) => g()?.setMusicVolume(v)}
          onSfxVolume={(v) => g()?.setSfxVolume(v)}
          onToggleMusic={() => g()?.toggleMusic()}
          onToggleMute={() => g()?.toggleMute()}
          onResetAccount={handleResetAccount}
          onToggleModule={(key) => g()?.toggleTacticalModule(key)}
        />
      )}

      {hud.phase === "over" && (
        <GameOverScreen
          hud={hud}
          topSubmit={topSubmit}
          onRestart={() =>
            hud.mode === "boss_rush"
              ? g()?.startBossRush()
              : hud.mode === "endless"
                ? g()?.startEndless()
                : hud.mode === "daily"
                  ? g()?.startDaily()
                  : g()?.startGame()
          }
          onMenu={() => g()?.toMenu()}
        />
      )}

      {hud.phase === "won" && (
        <WinScreen
          hud={hud}
          topSubmit={topSubmit}
          onRestart={() =>
            hud.mode === "boss_rush"
              ? g()?.startBossRush()
              : hud.mode === "daily"
                ? g()?.startDaily()
                : g()?.startGame()
          }
          onMenu={() => g()?.toMenu()}
        />
      )}

      {hud.intermediateScore && (
        <IntermediateScoreModal
          data={hud.intermediateScore}
          onContinue={() => g()?.continueFromIntermediateScore()}
        />
      )}

      {hud.discoveredModuleModal && (
        <DiscoveredModuleModal
          data={hud.discoveredModuleModal}
          onContinue={() => g()?.dismissDiscoveredModuleModal()}
        />
      )}

      {hud.waveDraft && (
        <WaveDraftModal data={hud.waveDraft} onPick={(id) => g()?.pickWaveDraft(id)} />
      )}
    </div>
  )
}
