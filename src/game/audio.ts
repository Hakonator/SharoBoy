import { clamp, lsGet, lsSet } from "./utils"
import { type GameSettings, loadSettings, subscribeSettings } from "./settings"
import { FileMusicPlayer, MUSIC_FILES, MUSIC_VOLUME } from "./audio/fileMusic"
import { GAME_BASS, GAME_LEAD } from "./audio/tracks/game"
import { GAME_THEME } from "./audio/tracks/gameTheme"
import { MAP_BASS, MAP_LEAD } from "./audio/tracks/map"
import { MENU_BASS, MENU_LEAD } from "./audio/tracks/menu"
import type { BossVariantKind } from "./bossVariants"

/** Базовая громкость эффектов (мастер-гейн) и файловой музыки. */
const MASTER_VOLUME = 0.42

/**
 * «Голос» босса в эфире: базовая частота гетеродина входящей трансляции (Гц).
 * Чем ниже, тем тяжелее и глубже звучит протокол — у Кракена бездна, у
 * Хроноса холодная сингулярность.
 */
const TRANSMISSION_PITCH: Record<BossVariantKind, number> = {
  king: 1180,
  jellyfish: 1460,
  // крио-контур: свист хладагента выше остальных голосов
  cryo: 1580,
  octopus: 900,
  crab: 1060,
  // резонирующий хищник: гул на границе слышимости сервомоторов
  lamprey: 690,
  kraken: 760,
  chrono: 1320,
}

/** Длительность плавного перехода между треками (мс) — см. audio/fileMusic.ts. */
/** Ключи сохранения ползунков громкости (0..1). */
const VOL_MUSIC_KEY = "sharoboy-vol-music"
const VOL_SFX_KEY = "sharoboy-vol-sfx"

/** Ограничить громкость диапазоном 0..1. */
function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

/** Прочитать сохранённую громкость; мусор в хранилище → значение по умолчанию. */
function loadVolume(key: string, def: number): number {
  const raw = lsGet(key)
  if (raw === null) return def
  const n = Number(raw)
  return Number.isFinite(n) ? clamp01(n) : def
}

export type MusicKind = "menu" | "game" | "map"
export type BattleIntensity = "calm" | "angry" | "last_stand"
/** Крошечный WebAudio-синтезатор: короткие блипы на каждое действие +
 *  8-битная фоновая музыка (встроенный трекер, без внешних файлов). */
export class SFX {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  /** Отдельный тракт музыки: ползунок музыки не влияет на эффекты. */
  private musicGain: GainNode | null = null
  /** Низкочастотный фильтр: muffled-эффект при паузе. */
  private filter: BiquadFilterNode | null = null
  private isUnderwater = false
  private noiseBuf: AudioBuffer | null = null
  /** Настройки графики и звука. */
  private settings: GameSettings
  private unsubSettings?: () => void
  /** Выключить звуковые эффекты (не влияет на музыку). */
  muted = false
  /** Выключить фоновую музыку (не влияет на эффекты). */
  musicMuted = false
  /** Громкость музыки 0..1 (ползунок у иконки ноты), сохраняется в localStorage. */
  musicVolume: number
  /** Громкость эффектов 0..1 (ползунок у иконки динамика), сохраняется. */
  sfxVolume: number
  private musicOn = false
  private musicTimer: number | null = null
  private nextBeat = 0
  private musicStep = 0
  /** Активный трек. */
  private track: MusicKind = "menu"
  /** Динамическая интенсивность музыки боя (ускорение и акценты при злой фазе и последнем рубеже). */
  private battleIntensity: BattleIntensity = "calm"
  /** MP3-режим: играет файл из общего набора (вместо встроенного секвенсора). */
  private fileMode = MUSIC_FILES.length > 0
  /** Плеер файловой музыки: выбор трека, кроссфейд, пауза/возобновление. */
  private readonly filePlayer = new FileMusicPlayer(
    () => this.fileVolume(),
    () => this.musicOn && !this.musicMuted
  )
  /** Слушатели первого ввода уже навешены (разблокировка автозвука). */
  private unlockBound = false
  private readonly onUnlockInput = () => {
    this.ensure()
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume()
  }
  constructor() {
    this.musicVolume = loadVolume(VOL_MUSIC_KEY, 1)
    this.sfxVolume = loadVolume(VOL_SFX_KEY, 1)
    this.settings = loadSettings()
    this.unsubSettings = subscribeSettings((s) => {
      this.settings = s
      this.applyUnderwaterFilter()
    })
  }

  /** MIDI-нота → частота Гц (С4 = 60). */
  private static midi(m: number): number {
    return 440 * Math.pow(2, (m - 69) / 12)
  }

  /** Размер шага (восьмая нота) для трека с учётом динамической интенсивности боя.
   *  Меню — медленно и «душевно», карта кампании — неторопливо и загадочно.
   *  В бою: calm (144 BPM) → angry (166 BPM) → last_stand (184 BPM). */
  private static stepFor(track: MusicKind, intensity: BattleIntensity = "calm"): number {
    if (track === "menu") return 60 / 76 / 2
    if (track === "map") return 60 / 48 / 2
    const bpm = intensity === "last_stand" ? 184 : intensity === "angry" ? 166 : 144
    return 60 / bpm / 2
  }

  /** Установить боевую напряжённость музыки (спокойный темп, злая фаза или последний рубеж). */
  setBattleIntensity(intensity: BattleIntensity) {
    if (this.battleIntensity === intensity) return
    this.battleIntensity = intensity
    if (this.fileMode) {
      const rate = intensity === "last_stand" ? 1.14 : intensity === "angry" ? 1.07 : 1.0
      this.filePlayer.setPlaybackRate(rate)
    }
  }

  /** Получить текущую боевую интенсивность саундтрека. */
  getBattleIntensity(): BattleIntensity {
    return this.battleIntensity
  }

  /** Вкл/выкл музыку во время игры: файл — пауза/продолжение с места,
   *  секвенсор — продолжение с актуального ритм-курсора. */
  setMusicMuted(v: boolean) {
    this.musicMuted = v
    if (v) {
      this.filePlayer.pause()
      return
    }
    if (this.filePlayer.active) {
      this.filePlayer.resume()
    } else if (this.musicOn) {
      // Трек был пропущен из-за mute — запускаем его при включении музыки
      if (this.fileMode) this.playFileMusic()
      else if (this.musicTimer === null) this.scheduleMusic()
    }
  }

  /** Переключить файловую композицию; встроенный секвенсор начинает новый трек. */
  nextTrack() {
    if (this.musicMuted || !this.musicOn) return
    if (this.fileMode) {
      this.filePlayer.nextTrack()
      return
    }
    this.musicStep = 0
    this.nextBeat = this.ctx ? this.ctx.currentTime + 0.05 : 0
    this.stopMusicTimer()
    this.scheduleMusic()
  }

  /** Громкость MP3-трека с учётом ползунка музыки. */
  private fileVolume(): number {
    return MUSIC_VOLUME * this.musicVolume
  }

  /** Ползунок громкости музыки (0..1): файл — сразу, синтез — через musicGain. */
  setMusicVolume(v: number) {
    this.musicVolume = clamp01(v)
    lsSet(VOL_MUSIC_KEY, String(this.musicVolume))
    if (this.musicGain) this.musicGain.gain.value = MASTER_VOLUME * this.musicVolume
    this.filePlayer.setVolume(this.fileVolume())
  }

  /** Ползунок громкости эффектов (0..1): мастер-гейн WebAudio. */
  setSfxVolume(v: number) {
    this.sfxVolume = clamp01(v)
    lsSet(VOL_SFX_KEY, String(this.sfxVolume))
    if (this.master) this.master.gain.value = MASTER_VOLUME * this.sfxVolume
  }

  /** Запустить музыку сразу при открытии игры, не дожидаясь жеста. Браузеры
   *  блокируют автозвук до первого ввода: пробуем немедленно, а если не
   *  вышло — повторяем при первом клике/тапе/клавише. */
  autostart() {
    this.ensure()
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume()
  }

  /** Первый ввод пользователя — легальная разблокировка звука. */
  private armGestureUnlock() {
    if (this.unlockBound) return
    if (typeof window === "undefined") return
    this.unlockBound = true
    window.addEventListener("pointerdown", this.onUnlockInput)
    window.addEventListener("keydown", this.onUnlockInput)
    window.addEventListener("touchstart", this.onUnlockInput, { passive: true })
  }

  /** Переключение фоновой музыки. Каждый вызов (старт уровня, переход на
   *  следующий уровень, выход в меню) запускает НОВЫЙ случайный MP3-трек из
   *  набора с плавным переходом; для карты кампании MP3 не тратится — там
   *  играет собственный тихий синт-трек; без файлов — встроенный трекер. */
  setTrack(track: MusicKind) {
    this.track = track
    this.battleIntensity = "calm"
    this.filePlayer.setPlaybackRate(1.0)
    this.musicStep = 0
    this.fileMode = track !== "map" && MUSIC_FILES.length > 0
    // Файловая музыка работает и без WebAudio; секвенсору нужен контекст.
    if (!this.ctx && !this.fileMode) return // ensure ещё не был — дождётся жеста
    this.nextBeat = this.ctx ? this.ctx.currentTime + 0.05 : 0
    this.stopMusicTimer()
    if (!this.musicOn) {
      this.filePlayer.stop()
      return
    }
    if (this.fileMode) {
      this.stopMusicTimer()
      if (!this.musicMuted) this.playFileMusic()
    } else {
      this.filePlayer.stop()
      if (!this.musicMuted) this.scheduleMusic()
    }
  }
  /** Случайный MP3-трек с плавным кроссфейдом (делегирует файловому плееру). */
  private playFileMusic() {
    this.filePlayer.play()
  }

  /** Запускает зацикленную 8-битную тему (idempotent). */
  startMusic() {
    if (this.musicOn) {
      // Страховка: если что-то остановилось — возобновляем (файл — с места,
      // секвенсор — перезапуском), иначе музыка «умирает» до перезагрузки.
      if (!this.musicMuted) {
        if (this.fileMode) {
          this.stopMusicTimer()
          if (this.filePlayer.active) this.filePlayer.resume()
          else this.playFileMusic()
        } else {
          this.filePlayer.stop()
          if (this.musicTimer === null) this.scheduleMusic()
        }
      }
      return
    }
    // MP3-режим не зависит от WebAudio — играет даже без контекста.
    if (!this.fileMode && (!this.ctx || !this.master)) return
    this.musicOn = true
    this.nextBeat = this.ctx ? this.ctx.currentTime + 0.06 : 0
    this.musicStep = 0
    if (this.fileMode) {
      this.stopMusicTimer()
      if (!this.musicMuted) this.playFileMusic()
    } else {
      this.filePlayer.stop()
      if (!this.musicMuted) this.scheduleMusic()
    }
  }

  private stopMusicTimer() {
    if (this.musicTimer === null) return
    window.clearTimeout(this.musicTimer)
    this.musicTimer = null
  }

  stopMusic() {
    this.musicOn = false
    this.battleIntensity = "calm"
    this.filePlayer.stop()
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer)
      this.musicTimer = null
    }
  }

  /** Lookahead-секвенсор: планирует ноты заранее, чтобы луп не «спотыкался». */
  private scheduleMusic = () => {
    if (!this.musicOn || !this.ctx || this.fileMode) return // mp3 управляет собой
    if (this.musicMuted) {
      // Музыка выключена: держим ритм-курсор актуальным и продолжаем тикать,
      // чтобы при включении трек продолжился с текущего места без скачка.
      this.nextBeat = this.ctx.currentTime + 0.06
      this.musicStep = Math.floor(this.nextBeat / SFX.stepFor(this.track, this.battleIntensity))
      this.musicTimer = window.setTimeout(this.scheduleMusic, 100)
      return
    }
    const step = SFX.stepFor(this.track, this.battleIntensity)
    const isMap = this.track === "map"
    const lead = this.track === "menu" ? MENU_LEAD : isMap ? MAP_LEAD : GAME_LEAD
    const bass = this.track === "menu" ? MENU_BASS : isMap ? MAP_BASS : GAME_BASS
    const theme = this.track === "game" ? GAME_THEME : null
    const L = lead.length
    while (this.nextBeat < this.ctx.currentTime + 0.5) {
      const i = this.musicStep % L
      const t0 = this.ctx.currentTime
      const delay = this.nextBeat - t0
      const m = lead[i]
      const b = bass[i]
      const th = theme?.[i]
      const isMenu = this.track === "menu"
      if (m > 0)
        this.tone(
          SFX.midi(m),
          // карта: ноты долгие и «тающие» — эффект подводной загадки
          isMap ? step * 4 : step * 0.8,
          isMenu || isMap ? "triangle" : "square",
          isMap ? 0.07 : isMenu ? 0.05 : 0.06,
          undefined,
          delay,
          this.musicGain
        )
      if (b > 0)
        this.tone(
          SFX.midi(b),
          // карта: бас — почти органный пунктик, тянется через такт
          isMap ? step * 7 : step,
          "triangle",
          isMap ? 0.09 : 0.07,
          undefined,
          delay,
          this.musicGain
        )
      if (th !== undefined && th > 0)
        this.tone(SFX.midi(th), step * 0.7, "triangle", 0.045, undefined, delay, this.musicGain)

      // Динамические слои боя (акценты в злой фазе и тревожный пульс на последнем рубеже)
      if (this.track === "game" && this.battleIntensity !== "calm") {
        if (b > 0) {
          // Утяжелённый суб-бас на октаву ниже
          this.tone(
            SFX.midi(b - 12),
            step * 0.6,
            "sawtooth",
            this.battleIntensity === "last_stand" ? 0.045 : 0.035,
            undefined,
            delay,
            this.musicGain
          )
        }
        if (this.battleIntensity === "last_stand" && i % 2 === 1) {
          // Тревожная пульсация высокого тона
          this.tone(SFX.midi(79), step * 0.35, "square", 0.035, undefined, delay, this.musicGain)
        }
      }
      this.musicStep++
      this.nextBeat += step
    }
    this.musicTimer = window.setTimeout(this.scheduleMusic, 50)
  }

  ensure() {
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        // Без WebAudio MP3-музыка всё равно возможна — контекст не обязателен.
        if (AC) {
          this.ctx = new AC()
          this.filter = this.ctx.createBiquadFilter ? this.ctx.createBiquadFilter() : null
          if (this.filter) {
            this.filter.type = "lowpass"
            this.filter.frequency.setValueAtTime(
              this.isUnderwater && this.settings.underwaterFilter ? 380 : 22000,
              this.ctx.currentTime
            )
            this.filter.Q.setValueAtTime(1.5, this.ctx.currentTime)
            this.filter.connect(this.ctx.destination)
          }

          const outTarget: AudioNode = this.filter ?? this.ctx.destination
          this.master = this.ctx.createGain()
          this.master.gain.value = MASTER_VOLUME * this.sfxVolume
          this.master.connect(outTarget)
          // Музыкальный тракт отдельный: ползунок звука не влияет на музыку.
          this.musicGain = this.ctx.createGain()
          this.musicGain.gain.value = MASTER_VOLUME * this.musicVolume
          this.musicGain.connect(outTarget)
          const len = Math.floor(this.ctx.sampleRate * 0.4)
          this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
          const data = this.noiseBuf.getChannelData(0)
          for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
        }
      }
      if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume()
    } catch {
      /* нет доступа к WebAudio — игра работает без звука */
      this.ctx = null
      this.master = null
      this.musicGain = null
      this.filter = null
    }
    this.armGestureUnlock()
    // Запуск вне try: MP3-музыка играет даже там, где WebAudio недоступен.
    this.startMusic()
  }

  /** Включить/выключить низкочастотный фильтр (эффект приглушения под водой в паузе). */
  setUnderwater(active: boolean) {
    this.isUnderwater = active
    this.applyUnderwaterFilter()
  }

  private applyUnderwaterFilter() {
    const active = this.isUnderwater && this.settings.underwaterFilter
    if (this.ctx && this.filter) {
      const t = this.ctx.currentTime
      const target = active ? 380 : 22000
      this.filter.frequency.cancelScheduledValues(t)
      this.filter.frequency.setTargetAtTime(target, t, 0.08)
    }
    this.filePlayer.setUnderwater(active)
  }
  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    slideTo?: number,
    delay = 0,
    /** Адресат звука: null — эффекты (мастер-гейн), musicGain — музыка. */
    bus: GainNode | null = null,
    pan?: number
  ) {
    if (!this.ctx || !this.master) return
    const t = this.ctx.currentTime + delay
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(1, freq), t)
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur)
    }
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g)

    const dest = bus ?? this.master
    if (
      this.settings.stereoPanning &&
      pan !== undefined &&
      typeof this.ctx.createStereoPanner === "function"
    ) {
      const panner = this.ctx.createStereoPanner()
      panner.pan.setValueAtTime(clamp(pan, -0.85, 0.85), t)
      g.connect(panner)
      panner.connect(dest)
    } else {
      g.connect(dest)
    }

    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  private blip(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    slideTo?: number,
    delay = 0,
    pan?: number
  ) {
    if (this.muted) return
    this.tone(freq, dur, type, vol, slideTo, delay, null, pan)
  }

  private noise(dur: number, vol: number, delay = 0, pan?: number) {
    if (!this.ctx || !this.master || this.muted || !this.noiseBuf) return
    const t = this.ctx.currentTime + delay
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(g)

    if (
      this.settings.stereoPanning &&
      pan !== undefined &&
      typeof this.ctx.createStereoPanner === "function"
    ) {
      const panner = this.ctx.createStereoPanner()
      panner.pan.setValueAtTime(clamp(pan, -0.85, 0.85), t)
      src.connect(g)
      g.connect(panner)
      panner.connect(this.master)
    } else {
      g.connect(this.master)
    }

    src.start(t)
    src.stop(t + dur + 0.02)
  }

  paddle(intensity: number, pan?: number) {
    this.blip(240 + intensity * 140, 0.06, "square", 0.22, 340, 0, pan)
  }
  wall(pan?: number) {
    this.blip(190, 0.04, "triangle", 0.14, 150, 0, pan)
  }
  brick(hp: number, pan?: number, combo = 0) {
    const pitchMult =
      this.settings.comboPitch && combo > 1 ? 1 + Math.min((combo - 1) * 0.045, 0.75) : 1
    this.blip((420 + hp * 90) * pitchMult, 0.07, "square", 0.2, (300 + hp * 60) * pitchMult, 0, pan)
    this.noise(0.05, 0.1, 0, pan)
  }
  destroy(): void
  destroy(tier: number, pan?: number, combo?: number): void
  destroy(tier?: number, pan?: number, combo = 0) {
    if (tier === undefined) {
      this.stopMusic()
      this.unsubSettings?.()
      if (!this.unlockBound || typeof window === "undefined") return
      window.removeEventListener("pointerdown", this.onUnlockInput)
      window.removeEventListener("keydown", this.onUnlockInput)
      window.removeEventListener("touchstart", this.onUnlockInput)
      this.unlockBound = false
      return
    }
    const pitchMult =
      this.settings.comboPitch && combo > 1 ? 1 + Math.min((combo - 1) * 0.045, 0.75) : 1
    this.blip(
      (660 + tier * 120) * pitchMult,
      0.09,
      "square",
      0.22,
      (990 + tier * 140) * pitchMult,
      0,
      pan
    )
    this.blip(330 * pitchMult, 0.12, "triangle", 0.14, 220 * pitchMult, 0.02, pan)
    this.noise(0.09, 0.14, 0, pan)
  }
  launch() {
    this.blip(300, 0.12, "sawtooth", 0.16, 640)
  }
  loseLife() {
    this.blip(320, 0.14, "sawtooth", 0.22, 180)
    this.blip(220, 0.18, "sawtooth", 0.2, 90, 0.1)
    this.noise(0.2, 0.16, 0.05)
  }
  power() {
    this.blip(520, 0.08, "square", 0.2, 780)
    this.blip(780, 0.1, "square", 0.18, 1040, 0.07)
  }
  powerBad() {
    this.blip(300, 0.12, "square", 0.2, 110)
    this.blip(220, 0.14, "square", 0.16, 80, 0.08)
  }
  laser() {
    this.blip(1350, 0.07, "sawtooth", 0.13, 320)
  }
  rocket() {
    this.blip(160, 0.16, "sawtooth", 0.2, 920)
    this.noise(0.1, 0.08, 0.02)
  }
  explosion() {
    this.noise(0.32, 0.26)
    this.blip(120, 0.28, "square", 0.2, 40)
  }
  shieldHit(pan?: number) {
    this.blip(520, 0.12, "sine", 0.24, 880, 0, pan)
    this.blip(880, 0.1, "sine", 0.16, 440, 0.05, pan)
  }
  burn(pan?: number) {
    this.blip(980, 0.09, "sawtooth", 0.13, 240, 0, pan)
    this.noise(0.06, 0.06, 0, pan)
  }
  freeze(pan?: number) {
    // заморозка: стеклянный перелив вниз
    this.blip(1720, 0.09, "triangle", 0.16, 1180, 0, pan)
    this.blip(2300, 0.07, "sine", 0.1, 1560, 0.03, pan)
  }
  iceShatter(pan?: number) {
    // раскалывание льда: хрустящий шум + россыпь высоких «звонов»
    this.noise(0.16, 0.2, 0, pan)
    for (let i = 0; i < 5; i++) {
      this.blip(1400 + i * 260, 0.06, "triangle", 0.09, undefined, i * 0.025, pan)
    }
    this.blip(520, 0.1, "square", 0.08, 180, 0.02, pan)
  }
  zap(pan?: number) {
    // электрический разряд: резкий писк вниз + треск
    this.blip(1600, 0.05, "sawtooth", 0.12, 320, 0, pan)
    this.noise(0.07, 0.12, 0, pan)
  }
  spring() {
    // пружинный блок: «бо-инг» вверх
    this.blip(200, 0.14, "square", 0.18, 700)
    this.blip(400, 0.1, "triangle", 0.1, 950, 0.05)
  }
  thud() {
    // ватный блок: глухой мягкий шлепок
    this.blip(110, 0.18, "sine", 0.3, 60)
    this.noise(0.09, 0.07)
  }
  warp() {
    // телепорт: «воронка» — свип вниз и обратно
    this.blip(980, 0.16, "sine", 0.13, 160)
    this.blip(160, 0.2, "triangle", 0.11, 880, 0.08)
    this.noise(0.12, 0.05)
  }
  bossDie() {
    ;[520, 392, 311, 233, 155].forEach((f, i) =>
      this.blip(f, 0.2, "sawtooth", 0.2, undefined, i * 0.09)
    )
    this.noise(0.5, 0.2, 0.1)
  }
  coin() {
    this.blip(1320, 0.07, "triangle", 0.2, 1980)
    this.blip(1980, 0.09, "triangle", 0.16, 2640, 0.05)
  }
  achievement() {
    ;[523, 784, 1047, 1568].forEach((f, i) =>
      this.blip(f, 0.14, "square", 0.18, undefined, i * 0.08)
    )
    this.blip(2093, 0.2, "triangle", 0.14, undefined, 0.34)
  }
  gameOver() {
    ;[392, 311, 233, 155].forEach((f, i) =>
      this.blip(f, 0.22, "sawtooth", 0.2, undefined, i * 0.12)
    )
  }
  win() {
    ;[523, 659, 784, 1047, 1319, 1568].forEach((f, i) =>
      this.blip(f, 0.16, "square", 0.2, undefined, i * 0.1)
    )
  }
  /** Триумфальный фанфарный перелив при нахождении редкого боевого модуля (T-081). */
  triumph() {
    ;[523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) =>
      this.blip(f, 0.15, "triangle", 0.22, undefined, i * 0.07)
    )
    this.blip(2093, 0.35, "sine", 0.18, undefined, 0.45)
  }
  levelClear() {
    ;[523, 659, 784, 1047].forEach((f, i) => this.blip(f, 0.14, "square", 0.2, undefined, i * 0.09))
  }
  ui() {
    this.blip(880, 0.05, "square", 0.12, 660)
  }

  /* ---------- сюжет станции «СФЕРА-1080» (roadmap 1.1) ---------- */

  /**
   * Входящая трансляция босса: щелчок подключения, всплеск радиопомех и
   * затухающий гетеродин. Высота тона зависит от акцента босса — у каждого
   * свой «голос» в эфире, но узнаваемый протокол связи остаётся общим.
   */
  transmission(kind: BossVariantKind) {
    const base = TRANSMISSION_PITCH[kind] ?? 1240
    // Щелчок реле и наплыв статики — звук «поймали частоту».
    this.blip(1760, 0.03, "square", 0.14, 980)
    this.noise(0.34, 0.16, 0.02)
    // Гетеродин: два близких тона дают биения — характерный вой рации.
    this.blip(base, 0.22, "sine", 0.1, base * 0.72, 0.05)
    this.blip(base * 1.013, 0.26, "triangle", 0.07, base * 0.69, 0.05)
    // Финальный хвост помех, когда протокол «распознан».
    this.noise(0.16, 0.09, 0.3)
  }

  /**
   * Раскрытие бронестворок станции: низкий гул сервоприводов, металлический
   * скрип и нарастающий гул разгерметизации.
   */
  stationHatch() {
    // Сервоприводы: тяжёлый сабвуферный разгон.
    this.blip(58, 0.9, "sawtooth", 0.2, 96)
    this.blip(87, 0.8, "triangle", 0.12, 140, 0.08)
    // Металлический скрип створок — короткие высокие «зубья».
    for (let i = 0; i < 4; i++) {
      this.blip(1180 - i * 130, 0.07, "square", 0.06, 900 - i * 90, 0.16 + i * 0.13)
    }
    this.noise(0.7, 0.11, 0.1)
  }

  /**
   * Стравливание давления крио-биогеля в вакуум: длинный выдох белого шума с
   * падающим шипением и ледяными «звонами» остывающего геля.
   */
  gelVent() {
    this.noise(1.5, 0.2, 0)
    this.noise(0.9, 0.12, 0.35)
    // Шипение сопла: свист вниз, как уходящий воздух.
    this.blip(2400, 0.9, "sine", 0.07, 420, 0.05)
    // Кристаллизующиеся капли геля.
    for (let i = 0; i < 5; i++) {
      this.blip(1520 + i * 210, 0.12, "triangle", 0.05, 980 + i * 140, 0.5 + i * 0.14)
    }
  }

  /**
   * Акцент фазовой атаки финальных боссов: «колокол» на весь мир. Высота и
   * характер зависят от босса (Кракен — бездна/вниз, Хронос — тик времени).
   */
  bossPhase(kind: BossVariantKind) {
    if (kind === "chrono") {
      // Тик-так: два металлических удара и восходящий шлейф.
      this.blip(1320, 0.06, "square", 0.16, 1320)
      this.blip(990, 0.07, "square", 0.14, 990, 0.16)
      this.blip(660, 0.5, "sine", 0.1, 1480, 0.24)
    } else {
      // Реверс-свелл: гул из глубины и удар вниз.
      this.blip(70, 0.7, "sawtooth", 0.22, 180)
      this.blip(1120, 0.5, "triangle", 0.1, 60, 0.3)
      this.noise(0.5, 0.14, 0.05)
    }
  }

  /**
   * Гиперпрыжок через пространственную аномалию: короткий разгон и хлопок
   * выхода в новую точку карты.
   */
  anomalyJump() {
    this.blip(180, 0.35, "sawtooth", 0.16, 1400)
    this.noise(0.3, 0.1, 0.1)
    this.blip(1400, 0.2, "triangle", 0.1, 320, 0.33)
    this.blip(90, 0.3, "sine", 0.18, 55, 0.36)
  }

  /**
   * Открытие сюжетного терминала / бортового журнала станции «СФЕРА-1080»:
   * цифровой handshake — два быстрых технологичных бипа, щелчок реле и мягкий
   * дата-шум приёма телеметрии.
   */
  terminalLog() {
    this.blip(1480, 0.04, "sine", 0.12, 1960)
    this.blip(2200, 0.06, "triangle", 0.09, 2940, 0.04)
    this.blip(880, 0.08, "square", 0.05, 1100, 0.09)
    this.noise(0.2, 0.08, 0.05)
  }
}
