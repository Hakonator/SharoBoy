/**
 * Общие типы сущностей движка и данных HUD.
 * Модуль без рантайм-зависимостей — импортируется и движком, и UI
 * (импорт view-типа карты — только для типов, в JS он стирается).
 */

import type { CampaignMapView } from "./campaignMap"
import type { BlockSpecial } from "./blockKinds"
import type { PlayerCosmetics } from "./cosmetics"
import type { CampaignModifierId } from "./campaignModifiers"
import type { ActiveChallengeHud } from "./campaignChallenges"
import type { BossVariantKind } from "./bossVariants"
import type { BossDialogData, BossTransmissionData } from "./bossDialogs"
import type { RunScoreBreakdown, ScoreBreakdownItem, SectorRank } from "./scoreBreakdown"
import type { TacticalModulesSettings } from "./tacticalModules"
import type { CampaignRelicId, CampaignRelicsState } from "./campaignRelics"
import type { SynergyId } from "./synergies"
import type { CampaignModuleId, DiscoveredModuleData } from "./campaignModules"
import type { ShuttleClassId } from "./campaignClasses"
import type { StationBlueprintId } from "./campaignBlueprints"

export type {
  CampaignModuleId,
  DiscoveredModuleData,
  ShuttleClassId,
  StationBlueprintId,
  CampaignRelicId,
  CampaignRelicsState,
  RunScoreBreakdown,
  ScoreBreakdownItem,
  SynergyId,
  TacticalModulesSettings,
}

/** Данные промежуточного подсчёта накапливаемых очков после завершения уровня/сектора. */
export interface IntermediateScoreData {
  /** Заголовок окна (например, "УРОВЕНЬ 1 ЗАВЕРШЁН", "СЕКТОР ЗАЧИЩЕН", "БОСС ПОВЕРЖЕН"). */
  readonly title: string
  /** Подзаголовок / название сектора. */
  readonly subtitle?: string
  /** Очки, заработанные на данном уровне. */
  readonly levelScore: number
  /** Накопленный счёт до прохождения уровня. */
  readonly previousScore: number
  /** Итоговый накопленный счёт с учётом данного уровня. */
  readonly totalScore: number
  /** Разрушенные блоки на этом уровне. */
  readonly levelBlocks: number
  /** Всего разрушенных блоков за забег. */
  readonly totalBlocks: number
  /** Максимальная серия комбо. */
  readonly maxCombo: number
  /** Оставшиеся жизни. */
  readonly lives: number
  /** Оставшиеся щиты. */
  readonly shields: number
  /** Чистая игра (без потери шара). */
  readonly isCleanClear: boolean
  /** Скоростная зачистка (< 45 с). */
  readonly isFastClear: boolean
  /** Время прохождения уровня в секундах. */
  readonly timeSeconds: number
  /** Ранг сектора S/A/B (нет на поражении и там, где эталон не задан). */
  readonly sectorRank?: SectorRank | null
  /** Кристаллы, доставшиеся за ранг сектора (S +4, A +2). */
  readonly sectorRankCrystals?: number
  /** Эталонное время сектора, сек (для подсказки в окне разбора). */
  readonly sectorParSeconds?: number
  /** Процент бонуса мутаторов. */
  readonly mutatorBonusPercent: number
  /** Награды кристаллами (если кампания). */
  readonly crystalsEarned?: number
  readonly metaCrystalsEarned?: number
  /** Элементы детального подсчёта очков. */
  readonly items: readonly ScoreBreakdownItem[]
  /** Опциональное описание сюжетного события или последствий боя. */
  readonly eventDescription?: string
}

/** Опция выбора уровневой мутации в черновике бесконечного режима (T-076). */
export interface WaveDraftOption {
  readonly id: string
  readonly title: string
  readonly desc: string
  readonly icon: string
  readonly currentLevel: number
  readonly nextLevel: number
  readonly maxLevel: number
  readonly deltaDesc: string
  readonly badgeColor?: string
  readonly stars?: string
  /** Флаг сверх-эволюции для золотого оформления карточки (T-077). */
  readonly isEvolution?: boolean
}

/** Состояние черновика мутаторов бесконечного режима (T-056, T-073, T-076). */
export interface WaveDraftData {
  /** Номер завершённой боссовой волны, после которой открыт выбор (или текущей волны). */
  readonly wave: number
  /** Идентификаторы предлагаемых мутаторов. */
  readonly options: readonly (CampaignModifierId | string)[]
  /** Расширенные карточки уровневых мутаций с дельтами и звёздами (T-076). */
  readonly optionCards?: readonly WaveDraftOption[]
  /** Уже взятые в этом забеге мутаторы. */
  readonly taken: readonly (CampaignModifierId | string)[]
  /** Сколько выборов останется после этого, если выбрать сейчас. */
  readonly remainingPicks: number
  /** Кастомный заголовок окна (например, "🧬 СИНТЕЗ МУТАЦИЙ // УРОВЕНЬ 2"). */
  readonly title?: string
  /** Подзаголовок / описание выбора. */
  readonly subtitle?: string
  /** Уровень игрока при Level Up черновике. */
  readonly level?: number
}

/** Состояние опыта биогеля в бесконечном режиме («Выживание в Бездне», T-073). */
export interface EndlessXpState {
  /** Текущий уровень биогеля (начинается с 1). */
  level: number
  /** Текущий опыт на данном уровне. */
  currentXp: number
  /** Требуемый опыт для перехода на следующий уровень. */
  requiredXp: number
  /** Суммарный накопленный опыт за весь забег. */
  totalXp: number
}

export type Phase = "menu" | "playing" | "paused" | "over" | "won" | "map"

/** Форма верхней поверхности ракетки. Единая формула поверхности —
 *  Physics.surfaceAt; отскоки, ловля бонусов и пилоны оружия
 *  подхватывают форму автоматически. */
export type PaddleShapeKind = "flat" | "convex" | "concave"

export type GameMode = "campaign" | "endless" | "custom" | "daily" | "boss_rush"

/** Сводка сохранённой незавершённой кампании для отображения в главном меню. */
export interface SavedCampaignSummary {
  nodeName: string
  tier: number
  tiers: number
  lives: number
  score: number
  crystals: number
}

export interface HudData {
  phase: Phase
  score: number
  best: number
  lives: number
  level: number
  levelCount: number
  levelName: string
  mode: GameMode
  wave: number
  combo: number
  blocksLeft: number
  muted: boolean
  /** Фоновая музыка выключена отдельно от эффектов. */
  musicMuted: boolean
  /** Громкость музыки 0..1 (ползунок у иконки ноты). */
  musicVolume: number
  /** Громкость эффектов 0..1 (ползунок у иконки динамика). */
  sfxVolume: number
  /** id достижений, открытых с прошлой отправки HUD (очередь для тостов). */
  newAchievements: string[]
  banner: string | null
  stuck: boolean
  newRecord: boolean
  shield: number
  wideOn: boolean
  slowOn: boolean
  fastOn: boolean
  shrinkOn: boolean
  laserOn: boolean
  laserArmed: boolean
  rocketOn: boolean
  fireOn: boolean
  frostOn: boolean
  sparkOn: boolean
  /** Активен проникающий шар «Кинетический клинок». */
  pierceOn: boolean
  /** Активен взрывной шар «Плазменный заряд». */
  explosiveOn: boolean
  /** Активен увеличенный шар «Гравитационное ядро». */
  bigOn: boolean
  magnetOn: boolean
  coins: number
  /** Кристаллы текущего забега в кампании (валюта забега). */
  crystals: number
  /** Постоянные несгораемые мета-кристаллы профиля. */
  metaCrystals?: number
  /** Разблокированная и экипированная косметика (скины ракетки, шлейфы мяча, темы). */
  cosmetics?: PlayerCosmetics
  upgrades: Record<string, number>
  /** Состояние переключаемых тактических модулей платформы. */
  tacticalModules: TacticalModulesSettings
  top: ScoreEntry[]
  topEndless: ScoreEntry[]
  topDaily?: ScoreEntry[]
  /** Рогаликовая карта кампании (null, когда её экран не активен). */
  map: CampaignMapView | null
  /** Текст активного события на карте (null — события нет / уже закрыто). */
  campaignEvent: string | null
  /** Данные интерактивного события с выбором вариантов. */
  campaignEventData?: CampaignEventData | null
  /** Активный открытый магазин забега на карте (null — закрыт). */
  campaignShop?: CampaignShopState | null
  /** Активные модификаторы (мутаторы) текущего забега кампании. */
  campaignModifiers?: CampaignModifierId[]
  /** Активные реликвии текущего забега кампании. */
  activeRelics?: CampaignRelicId[]
  /** Активные синергии (взаимно усиливающие комбинации эффектов). */
  activeSynergies?: SynergyId[]
  /** Активное испытание узла (если бой идёт на узле-челлендже). */
  activeChallenge?: ActiveChallengeHud | null
  /** Открытый черновик мутаторов после боссовой волны бесконечного режима. */
  waveDraft?: WaveDraftData | null
  /** Мутаторы, взятые в черновике бесконечного режима (в множители не входят). */
  draftModifiers?: readonly CampaignModifierId[]
  /** Состояние опыта биогеля в бесконечном режиме («Выживание в Бездне», T-073). */
  endlessXp?: EndlessXpState | null
  /** Уровневые мутации бесконечного режима (T-076). */
  endlessUpgrades?: Record<string, number>
  /** Разблокированные сверх-эволюции бесконечного режима (T-077). */
  endlessEvolutions?: readonly string[]
  /** Оставшийся кулдаун спасительного барьера Орбитальной Армады (T-077). */
  orbitalArmadaCooldown?: number
  /** Активная входящая трансляция/сообщение босса текущего уровня. */
  bossTransmission?: BossTransmissionData | null
  /** @deprecated Псевдоним для bossTransmission. */
  bossDialog?: BossDialogData | null
  /** Финальный босс, побеждённый в текущем забеге кампании ("kraken" | "chrono"). */
  finalBossDefeated?: BossVariantKind | null
  /** Детальный подсчёт очков забега (Score Breakdown). */
  scoreBreakdown?: RunScoreBreakdown | null
  /** Промежуточный подсчёт накапливаемых очков после завершения уровня/сектора. */
  intermediateScore?: IntermediateScoreData | null
  /** Ожидается ли переход в бой сразу после закрытия события/терминала. */
  campaignPendingBattle?: boolean
  /** Прогресс заряда заряженного отскока платформы (0..1). */
  charge?: number
  /** Топ локальных рекордов режима «Босс-раш». */
  topBossRush?: ScoreEntry[]
  /** Индекс текущего босса в режиме «Босс-раш» (0..7). */
  bossRushIndex?: number
  /** Секунды выживания в бесконечном режиме (T-078). */
  endlessSurvivalSeconds?: number
  /** Адаптивное время угрозы в бесконечном режиме (T-078). */
  endlessThreatTime?: number
  /** Активные боевые модули текущего забега кампании (T-081). */
  campaignModules?: readonly CampaignModuleId[]
  /** Стартовый класс челнока (T-081). */
  selectedClass?: ShuttleClassId
  /** Разблокированные стартовые классы челноков (T-081). */
  unlockedClasses?: readonly ShuttleClassId[]
  /** Разблокированные чертежи станции (T-081). */
  unlockedBlueprints?: readonly StationBlueprintId[]
  /** Модальное окно/попап обнаружения нового модуля челнока (T-081). */
  discoveredModuleModal?: DiscoveredModuleData | null
  /** Сводка сохранённой незавершённой кампании (для продолжения из меню). */
  savedCampaign?: SavedCampaignSummary | null
}

export interface CampaignShopItem {
  id: string
  name: string
  desc: string
  price: number
  category: "life" | "shield" | "perk" | "relic"
  sold: boolean
  icon: "life" | "shield" | "laser" | "magnet" | "wide" | "fire" | "coin" | "crystal"
  relic?: boolean
}

export interface CampaignShopState {
  nodeId: number
  name: string
  items: CampaignShopItem[]
}

export interface CampaignEventChoice {
  id: string
  label: string
  desc: string
  cost?: number
  disabled?: boolean
}

export interface TerminalStoryLog {
  code: string
  author: string
  date: string
  act: 1 | 2 | 3
  header?: string
}

export interface CampaignEventData {
  id: string
  title: string
  text: string
  choices: CampaignEventChoice[]
  resolved?: boolean
  outcomeText?: string
  terminalLog?: TerminalStoryLog
}

export interface ScoreEntry {
  score: number
  nick: string
  /** Время выживания в секундах (для бесконечного режима, T-078). */
  timeSeconds?: number
}

export type BlockShape = "circle" | "ellipse" | "rect" | "round_rect"

export interface Block {
  x: number
  y: number
  rx: number
  ry: number
  /** поворот эллипса/прямоугольника (радианы); 0 — оси выровнены с экраном */
  rot: number
  circle: boolean
  /** Геометрическая форма блока: круг, эллипс, прямоугольник или скруглённый прямоугольник. */
  shape?: BlockShape
  hp: number
  maxHp: number
  tier: 1 | 2 | 3
  flash: number
  seed: number
  dead: boolean
  x0: number
  swayAmp: number
  swayFreq: number
  swayPh: number
  /** Базовая Y для вертикального дрейфа (медуза); undefined/без bobAmp — дрейфа нет. */
  y0?: number
  bobAmp?: number
  bobFreq?: number
  bobPh?: number
  bomb: boolean
  boomQueued?: boolean
  splits: boolean
  /** Механики спецблоков: броня/цепь/фазы/магнит и существующие типы. */
  sp?: BlockSpecial
  /** Подпись стенда спецблоков в диагностическом режиме. */
  debugLabel?: string
  /** Блок уничтожен ударом, но ждёт конца анимации вращения. */
  spinDeathT?: number
  /** ID босса-владельца (для привязки турбин/клешней/сегментов в дуо-боях, T-082). */
  ownerBossId?: number
  /** Заморожен морозным мячом: колется с одного удара, рисуется льдом. */
  frozen?: boolean
  minionOrbit?: { ang: number; rad: number; dir: number; speed: number }
  /** Щупальце босса-осьминога: нужно уничтожить прежде чем наносить урон телу. */
  isTentacle?: boolean
  /** Идентификатор щупальца (0..tentacleCount-1), чтобы группировать сегменты. */
  tentacleId?: number
  /** Номер сегмента вдоль щупальца (0 = база, N = кончик). undefined = не сегмент. */
  tentacleSeg?: number
  /** Параметры орбиты щупальца (вращение вокруг босса). */
  tentacleOrbit?: { ang: number; rad: number; dir: number; speed: number; seg: number }
  /** Скорость бомбы по X (для бомб осьминога). */
  bombVx?: number
  /** Скорость бомбы по Y (для бомб осьминога). */
  bombVy?: number
  /** Молния босса-медузы: летит в ракетку (движение как у бомбы). */
  bolt?: boolean
  /** Бомба бьёт по ракетке (а не по блокам). */
  hitsPaddle?: boolean
  /** Падающий метеорит во время метеоритного шквала (T-078). */
  isMeteor?: boolean
  /** Клешня босса-краба (левая или правая): отбивает мяч с ускорением. */
  isClaw?: boolean
  clawSide?: "left" | "right"
  clawSeg?: number
  /** Тарелка/крепление «Крио-Дрона Утилизатора»: пока целы тарелки, корпус неуязвим. */
  isCryoPart?: boolean
  cryoSide?: "left" | "right"
  cryoSeg?: number
  /** Морозная капсула крио-дрона: летит к точке и раскрывается в ледяной столб. */
  isIceCapsule?: boolean
  /** Единица ледяного столба: колется с одного удара и не входит в цели уровня. */
  isIceColumn?: boolean
  /** Группа льда: единицы одного столба (и капсула, и сегменты). */
  iceId?: number
  iceSeg?: number
  iceTargetX?: number
  iceTargetY?: number
  iceT?: number
  /** Сегмент тела «Глубинной Электрической Миноги» (0 — голова). */
  isLampreySeg?: boolean
  lampreySeg?: number
  /** Плазменный сгусток миноги: снаряд с собственными эффектами попадания. */
  lampreyBolt?: boolean
  /** Квантовый защитный осколок второй ипостаси «Кракена Бездны». */
  isKrakenShard?: boolean
  /** Блок мини-босса кампании: за уничтожение всех — шанс дропа жизни. */
  isMiniboss?: boolean
  /** Номер существа в уровне (минибоссов может быть несколько) — привязка HP. */
  mbGroup?: number
  /** Роль части существа минибосса — для специализированной отрисовки силуэта. */
  mbPart?:
    | "body"
    | "tail"
    | "dorsal"
    | "pectoral"
    | "eye"
    | "dome"
    | "fringe"
    | "tentacle"
    | "crab_body"
    | "shell"
    | "claw"
    | "gap"
    | "eel_head"
    | "eel_seg"
    | "eel_fin"
  /**
   * Направление «лицом» для существ с выраженной передней частью (−1 влево,
   * +1 вправо). Пишет `updateMinibosses` по фактическому движению, читает
   * рендер: силуэт отражается, чтобы существо не «плыло задом».
   */
  mbFacing?: 1 | -1
  /** Текущее смещение покачивания минибосса от `x0` (пишет `stepBlock`). */
  mbSwayOffset?: number
  /** Разрешённый диапазон суммарного смещения минибосса от `x0`. */
  mbSwayMin?: number
  mbSwayMax?: number
  /** Время последнего поражения разрядом грозового ореола (сек). */
  sparkAuraAt?: number
}

/** Вид мини-босса кампании (зеркало `MinibossKind` из `minibosses.ts`). */
export type MinibossKindId = "fish" | "jelly" | "armored_crab" | "slippery_eel"

/** Пузырёк воздуха, выпускаемый рыбой-минибоссом изо рта. */
/** Существо-минибосс в текущем уровне: HP-пул и центр для дропа жизни. */
export interface MinibossCreature {
  kind: MinibossKindId
  group: number
  hp: number
  maxHp: number
  dropX: number
  dropY: number
  /**
   * Остаток брони («Панцирный краб», 0 у остальных видов). Пока броня не снята,
   * урон по корпусу и клешням гасится, а уязвима только щель между клешнями.
   */
  armor?: number
  /** Направление движения силуэта: −1 влево, +1 вправо (см. `Block.mbFacing`). */
  facing?: 1 | -1
  /** Средний X группы в прошлом кадре — снимок для эффектов. */
  lastX?: number
}

export interface MouthBubble {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  t: number
  life: number
  ph: number
}

export interface BossState {
  x: number
  y: number
  baseY: number
  r: number
  hp: number
  maxHp: number
  t: number
  flash: number
  dropTimer: number
  /** Босс-осьминог: тело неуязвимо, пока живы щупальца. */
  isOctopus?: boolean
  /** Таймер бросания бомб для осьминога. */
  bombTimer?: number
  /** Интервал бросания бомб, сек (вариативность боссов; 0/undefined — не бросает). */
  bombEvery?: number
  /** Доля HP, при которой босс «злится» (вариативность; undefined — по умолчанию). */
  angryAt?: number
  /** Доля HP, при которой босс один раз уходит в «последний рубеж». */
  lastStandAt?: number
  /** «Последний рубеж» уже включён — событие одноразовое на бой. */
  lastStand?: boolean
  /** Текущий таймер бомбы уже ускорен множителем последнего рубежа. */
  lastStandBombAccelerated?: boolean
  /** Босс уже перешёл в «злую» фазу — звуковой акцент смены фазы даётся один раз. */
  angryPhase?: boolean
  /** Интегрированная фаза патруля: частота меняется плавно, позиция — без скачков
   *  при переходе в «злую» фазу (см. BossSystem.step). */
  swayPhase?: number
  /** Текущая частота патруля (плавно стремится к целевой в «злой» фазе). */
  swayFreq?: number
  /** Исходное количество щупалец (для расчёта выражения рта). */
  totalTentacles?: number
  /** Босс-медуза: купол пульсирует, нижние отростки бьют молниями. */
  isJellyfish?: boolean
  /** Фаза пульса купола 0..1 (сжатие → релаксация, см. bossJelly.ts). */
  pulsePhase?: number
  /** Текущий масштаб купола: 1 — расправлен, ~0.72 — сжат. */
  pulseScale?: number
  /** Секунды до выстрела молнией (отсчитывается и во время искрения). */
  boltTimer?: number
  /** Индекс отростка, кончик которого сейчас искрит (null — никто). */
  chargeTent?: number | null
  /** Прогресс искрения кончика 0..1 — телеграф выстрела молнии. */
  chargeT?: number
  /** Босс «Меха-Краб»: бронированный панцирь и подвижные защитные клешни. */
  isCrab?: boolean
  clawAngle?: number
  clawSnapTimer?: number
  /** Босс «Крио-Дрон Утилизатор»: две тарелки-турбины и ледяные преграды. */
  isCryo?: boolean
  /** Секунды до следующего сброса ледяной капсулы. */
  cryoIceTimer?: number
  /** Отдача/телеграф турбин: >0 — тарелки качнулись от сброса капсулы. */
  cryoTurbineTimer?: number
  /** Накопленный угол раскрутки пропеллеров турбин. */
  cryoScroll?: number
  /** Босс «Глубинная Электрическая Минога»: сегментированное тело по периметру арены. */
  isLamprey?: boolean
  /** Параметрический угол головы на эллипсе периметра, рад. */
  lampreyAng?: number
  /** Секунды до следующего электрического разряда. */
  lampreyBoltTimer?: number
  /** Прогресс телеграфа разряда 0..1. */
  lampreyCharge?: number
  /** Голова отбита: минога мертва (`stepLamprey` убивает босса в тот же кадр). */
  lampreyHeadDown?: boolean
  /** Босс «Повелитель Времени»: хроносфера со стрелками времени и временными воронками. */
  isChrono?: boolean
  chronoRifts?: ChronoRift[]
  chronoTimer?: number
  /** Босс «Кракен Бездны»: титанический биомеханический колосс с возрождением в Ядро Разлома. */
  isKraken?: boolean
  /** Текущая ипостась/фаза Кракена: 1 — Кракен-Титан со щупальцами, 2 — Ядро Разлома / Сингулярность. */
  krakenPhase?: 1 | 2
  /** Запас здоровья второй фазы (после перерождения). */
  krakenPhase2Hp?: number
  /** Таймер до следующего гравитационного прилива воронки (сек). */
  krakenVortexTimer?: number
  /** Активен ли гравитационный прилив воронки прямо сейчас (стягивание шара). */
  krakenVortexActive?: boolean
  /** Оставшаяся длительность текущего гравитационного прилива (сек). */
  krakenVortexDuration?: number
  /** Таймер импульса энтропии (выброс ударной волны и сгустков тёмной материи). */
  krakenPulseTimer?: number
  /** Угол вращения аккреционного диска ядра сингулярности. */
  krakenRiftAngle?: number
  /** ID босса в паре дуо-сражения (1 или 2, T-082). */
  ownerBossId?: number
  /** Название для полоски здоровья в дуо-режиме (T-082). */
  duoName?: string
  /** Акцентный цвет полоски здоровья (T-082). */
  duoColor?: string
  /** Смещение базовой координаты X при патруле (T-082). */
  duoOffset?: number
  /** Флаг дуо-босса (T-082). */
  isDuoBoss?: boolean
  /** Тип дуо-босса (T-082). */
  duoBossKind?: DuoBossKind
}

/** Составы парных боссов в квест-ветках кампании (T-082). */
export type DuoBossKind = "cryo_tandem" | "reef_hunters" | "electric_council"

/** Временная воронка босса «Повелитель Времени». */
export interface ChronoRift {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  kind: "slow" | "fast"
  life: number
  maxLife: number
}

export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  speed: number
  stuck: boolean
  stuckOffset: number
  trail: { x: number; y: number }[]
  squash: number
  sinceHit: number
  /** шар вылетел за нижнюю границу и должен быть убран в этом же кадре */
  lost?: boolean
  /** Таймер разгона пружинного блока, сек (0/undefined — не активен). */
  springT?: number
  /** Таймер замедления ватного блока, сек (0/undefined — не активен). */
  cottonT?: number
  /** Временный множитель скорости от хроно-воронок (1.0 = норма, < 1 замедление, > 1 ускорение). */
  chronoMult?: number
  /** Заряд критического сэйва (количество следующих ударов с удвоенным уроном). */
  clutchHits?: number
  /** Остаток пробитий клинком в текущем проходе (undefined — проход не начат). */
  pierceLeft?: number
}

export type PowerType =
  | "wide"
  | "multi"
  | "life"
  | "coin"
  | "xp_coin"
  | "magnet"
  | "magneticPaddle"
  | "slow"
  | "shield"
  | "laser"
  | "rocket"
  | "fire"
  | "frost"
  | "spark"
  | "pierce"
  | "explosive"
  | "big"
  | "fast"
  | "shrink"

export interface PowerUp {
  x: number
  y: number
  vy: number
  type: PowerType
  t: number
  /** бонус подобран в этом кадре — убрать при ближайшей фильтрации */
  taken?: boolean
}

export interface PaddleState {
  x: number
  y: number
  w: number
  baseW: number
  h: number
  vx: number
  squash: number
  /** Поворот в радианах (режим отладки: ЛКМ/ПКМ для удара с ускорением). */
  rot?: number
  /** Прогресс заряда заряженного отскока (0..1). */
  charge?: number
  /** Таймер анимации рывка платформы вверх (сек). */
  jerkTimer?: number
  /** Текущее вертикальное смещение рывка (px, отрицательное = вверх). */
  jerkY?: number
}

/** Направление запуска и предсказанные сегменты прицела перед подачей шара. */
export interface AimGuide {
  x: number
  y: number
  dx: number
  dy: number
  hitX: number
  hitY: number
  bounceX: number
  bounceY: number
  bounceDx: number
  bounceDy: number
}

export interface Projectile {
  x: number
  y: number
  vy: number
  kind: "rocket"
  r: number
  dead: boolean
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: string
  grav: number
  /** Форма частицы: точка (по умолчанию) или осколок (треугольник, для льда). */
  shape?: "dot" | "shard"
  /** Угол и скорость вращения осколка. */
  rot?: number
  vr?: number
}

export interface Ring {
  x: number
  y: number
  r: number
  maxR: number
  color: string
  t: number
}

/** Молния цепи искр: отрезок от предыдущего звена к следующему, t — жизнь 0..1. */
export interface Lightning {
  x1: number
  y1: number
  x2: number
  y2: number
  t: number
}

/** Звено цепи искр электрошара: блок-цель, точка предыдущего звена и время удара. */
export interface SparkHit {
  block: Block
  from: { x: number; y: number }
  at: number
}

export interface Popup {
  x: number
  y: number
  text: string
  color: string
  t: number
  size: number
}

export interface Bubble {
  x: number
  y: number
  r: number
  vy: number
  ph: number
}

/** Общий каркас снимков отрисовки (render.ts): момент времени и скрыта ли сцена. */
export interface RenderView {
  /** игровое время в секундах — для анимаций */
  time: number
  /** сцена спрятана (игра в меню) — отрисовка пропускается;
   *  необязательно: у ракетки скрытие обеспечивается условием вызова */
  hidden?: boolean
}
