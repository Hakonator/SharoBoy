import type { Game } from "./game"
import { saveCampaignState } from "./game/campaignSave"
import { addCoins } from "./game/progress"
import { pushHud } from "./game/hudSync"

export type CampaignModuleId =
  "laser" | "shield" | "magnet" | "spark" | "rockets" | "comboMaster" | "aimGuide" | "coinMagnet"

export interface CampaignModuleDef {
  id: CampaignModuleId
  name: string
  subtitle: string
  desc: string
  icon: string
  badgeIcon: string
  rarity: "common" | "rare" | "epic"
}

export interface DiscoveredModuleData {
  id: CampaignModuleId
  name: string
  subtitle?: string
  desc: string
  icon: string
  rarity?: "common" | "rare" | "epic"
  source?: string
}

export const CAMPAIGN_MODULE_DEFS: CampaignModuleDef[] = [
  {
    id: "laser",
    name: "Лазерная турель «Фотон-1»",
    subtitle: "Боевой излучатель",
    desc: "Каждый сектор начинается с полностью заряженным и наведённым боевым лазером.",
    icon: "laser",
    badgeIcon: "🔴",
    rarity: "rare",
  },
  {
    id: "shield",
    name: "Генератор поля «Эгида»",
    subtitle: "Защитная матрица",
    desc: "Автоматически восстанавливает +1 энергощит в начале каждого сектора (до 3 щитов).",
    icon: "shield",
    badgeIcon: "🛡️",
    rarity: "rare",
  },
  {
    id: "magnet",
    name: "Магнитный швартов «Гарпун»",
    subtitle: "Система стыковки",
    desc: "При каждом запуске мяч надёжно фиксируется на ракетке до 4 секунд.",
    icon: "magnet",
    badgeIcon: "🧲",
    rarity: "common",
  },
  {
    id: "spark",
    name: "Грозовой контур «Тесла»",
    subtitle: "Электрический эмиттер",
    desc: "Мяч испускает дуговые молнии во время полёта, нанося урон соседним блокам.",
    icon: "spark",
    badgeIcon: "⚡",
    rarity: "epic",
  },
  {
    id: "rockets",
    name: "Ракетная батарея «Шквал»",
    subtitle: "Тяжёлое вооружение",
    desc: "При серии комбо ракетка автоматически производит залп микроракет по блокам.",
    icon: "rocket",
    badgeIcon: "🚀",
    rarity: "epic",
  },
  {
    id: "comboMaster",
    name: "Нейро-стабилизатор комбо",
    subtitle: "Тактический вычислитель",
    desc: "Сохраняет до 50% накопленной серии комбо при касании платформы.",
    icon: "combo",
    badgeIcon: "🧠",
    rarity: "common",
  },
  {
    id: "aimGuide",
    name: "Визор траектории «Дальномер»",
    subtitle: "Баллистический прицел",
    desc: "Отображает лазерную проекцию направления запуска мяча с прогнозом первого отскока.",
    icon: "aim",
    badgeIcon: "🎯",
    rarity: "common",
  },
  {
    id: "coinMagnet",
    name: "Грави-магнит «Харвестер»",
    subtitle: "Сборщик ресурсов",
    desc: "Создаёт гравитационную воронку, плавно притягивая все падающие ресурсы к платформе.",
    icon: "coin",
    badgeIcon: "💎",
    rarity: "common",
  },
]

export const CAMPAIGN_MODULE_DEFS_MAP: Record<CampaignModuleId, CampaignModuleDef> =
  Object.fromEntries(CAMPAIGN_MODULE_DEFS.map((m) => [m.id, m])) as Record<
    CampaignModuleId,
    CampaignModuleDef
  >

/** Возвращает список активных модулей в текущем забеге кампании. */
export function getActiveModuleIds(
  state?: Partial<Record<CampaignModuleId, boolean>> | null
): CampaignModuleId[] {
  if (!state) return []
  return (Object.keys(state) as CampaignModuleId[]).filter((k) => Boolean(state[k]))
}

/** Выбирает случайный ещё не открытый модуль для экспедиции. */
export function getRandomUndiscoveredModule(
  currentModules?: Partial<Record<CampaignModuleId, boolean>> | null,
  rng: () => number = Math.random
): CampaignModuleDef | null {
  const current = currentModules ?? {}
  const pool = CAMPAIGN_MODULE_DEFS.filter((m) => !current[m.id])
  if (pool.length === 0) return null
  const idx = Math.floor(rng() * pool.length)
  return pool[idx]
}

/** Награждает игрока боевым модулем, триумфальным звуком и визуальным попапом (T-081). */
export function awardCampaignModule(
  g: Game,
  preferredId?: CampaignModuleId,
  source = "ТАЙНИК СТАНЦИИ"
): CampaignModuleDef | null {
  const available = getRandomUndiscoveredModule(g.campaignModules)
  let selected: CampaignModuleDef | null = null

  if (preferredId && !g.campaignModules?.[preferredId]) {
    selected = CAMPAIGN_MODULE_DEFS_MAP[preferredId] ?? null
  }
  if (!selected) {
    selected = available
  }

  if (!selected) {
    // Все модули уже открыты в забеге — конвертируем в солидный запас монет и кристаллов
    addCoins(g, 150)
    g.addCrystals(50)
    g.fx?.popups?.push({
      x: g.w / 2,
      y: g.h * 0.44,
      text: "+150 🪙 +50 💎 (ВСЕ МОДУЛИ СОБРАНЫ)",
      color: "#ffc94d",
      t: 0,
      size: 22,
    })
    g.sfx?.win?.()
    pushHud(g)
    return null
  }

  if (!g.campaignModules) {
    g.campaignModules = {}
  }
  g.campaignModules[selected.id] = true

  // Триумфальный звук
  if (typeof (g.sfx as unknown as { triumph?: () => void }).triumph === "function") {
    ;(g.sfx as unknown as { triumph: () => void }).triumph()
  } else {
    g.sfx?.power?.()
  }

  // Модальное окно обнаружения
  g.discoveredModuleModal = {
    id: selected.id,
    name: selected.name,
    subtitle: selected.subtitle,
    desc: selected.desc,
    icon: selected.icon,
    rarity: selected.rarity,
    source,
  }

  // Всплывающий текст над полем
  g.fx?.popups?.push({
    x: g.w / 2,
    y: g.h * 0.42,
    text: `МОДУЛЬ: ${selected.name}!`,
    color: "#00f0ff",
    t: 0,
    size: 24,
  })

  g.banner = `МОДУЛЬ: ${selected.name.toUpperCase()} УСТАНОВЛЕН!`
  g.bannerTimer = 3.5

  saveCampaignState(g)
  pushHud(g)
  return selected
}
