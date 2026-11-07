import { clamp, mulberry32 } from "./utils"
import type { CampaignEdge, CampaignMap, CampaignNode } from "./campaignMap"
import type { DuoBossKind } from "./types"
import {
  type CampaignChallenge,
  createCampaignChallenge,
  createQuestChallenge,
  createCacheChallenge,
} from "./campaignChallenges"
import { pickBossVariant } from "./bossVariants"

/** Количество ярусов карты (последний ярус — босс). */
export const MAP_TIERS = 30
/** Нижняя и верхняя границы числа ветвей из одного узла (развилка 2–4). */
export const MIN_BRANCHES = 2
export const MAX_BRANCHES = 4
/** Предельная ширина яруса (число узлов в столбце). */
export const MAX_TIER_WIDTH = 4
/** Доля узлов-событий среди обычных узлов (бой не проводится, телепорт назад). */
export const EVENT_NODE_CHANCE = 0.12
/** Доля узлов-магазинов (торговля за монеты, появляются начиная с 4-го яруса). */
export const SHOP_NODE_CHANCE = 0.1
/** Доля узлов-испытаний (сложный бой с повышенной наградой монет и щитов). */
export const CHALLENGE_NODE_CHANCE = 0.14
/** Событие отбрасывает игрока не дальше чем на это число ярусов («зон») назад. */
export const EVENT_MAX_BACK_TIERS = 3

/**
 * Шаг между столбцами карты в ширинах узла. Узлы рисуются пиктограммами
 * 44 px (мобильные) / 48 px (от `sm`), поэтому расстояние между ярусами
 * одинаково на любом экране: 2 ширины узла — 88 px / 96 px.
 */
export const TIER_STEP_NODE_WIDTHS = 2

/** Имена боевых узлов. */
const NODE_NAMES = [
  "АВАНПОСТ",
  "ПАТРУЛЬ",
  "ЗАСАДА",
  "СТРАЖ",
  "РЕЙД",
  "ОСТРОВ",
  "КЛЮЧ",
  "ПЕРЕХОД",
  "ГНЕЗДО",
  "ФАРВАТЕР",
]

/** Имена сюжетных терминалов станции «СФЕРА-1080» по Актам кампании. */
export const TERMINAL_NAMES = [
  "АРХИВ КРИО-КОНТУРА", // Акт I: загадка затопления биогелем и карантин
  "АРХИВ БИОГЕЛЯ", // Акт II: происхождение Хранителей подсетей
  "КОНСОЛЬ ОПЕРАТОРА", // Акт III: истинная сущность Оператора и миссия
] as const

/**
 * Пороговый ярус появления обязательного сюжетного терминала станции «СФЕРА-1080».
 * Показывается перед боем ближе к концу соответствующего Акта.
 */
export function getActTerminalTier(act: 1 | 2 | 3, totalTiers = MAP_TIERS): number {
  if (totalTiers >= 28) {
    return act === 1 ? 7 : act === 2 ? 17 : 27
  }
  const actEndTier =
    act === 1
      ? Math.floor(totalTiers * (1 / 3)) - 1
      : act === 2
        ? Math.floor(totalTiers * (2 / 3)) - 1
        : totalTiers - 1
  return Math.max(1, actEndTier - 2)
}

/** Имена обычных интерактивных событий глубин. */
export const GENERAL_EVENT_NAMES = [
  "ВОДОВОРОТ",
  "ТЕЧЕНИЕ",
  "ГРОТ",
  "ГЕЙЗЕР",
  "АЛТАРЬ БЕЗДНЫ",
  "ДРЕВНИЙ АЛТАРЬ",
  "СУНДУК КОРСАРОВ",
  "ОСЬМИНОГ-ШУЛЕР",
  "РАЗВИЛКА ТЕЧЕНИЙ",
]

/** Все имена узлов-событий (стихии глубин и сюжетные терминалы станции). */
export const EVENT_NAMES = [...GENERAL_EVENT_NAMES, ...TERMINAL_NAMES]

/** Имена узлов-магазинов: лавка подводного торговца за монеты. */
export const SHOP_NAMES = ["ТОРГОВЕЦ", "ЛАВКА ГЛУБИН", "ПОДВОДНЫЙ БАЗАР", "ТАЙНИК КОНТРАБАНДИСТА"]

/** Имена элитных узлов-испытаний. */
export const CHALLENGE_NAMES = ["ИСПЫТАНИЕ", "АРЕНА БЕЗДНЫ", "ЛОГОВО СТРАЖА", "ЦИХЛИДА-ХИЩНИК"]

/** Имена тайников и схронов станции «СФЕРА-1080» (малые узлы 28x28). */
export const CACHE_NAMES = ["ОТСЕК СХРОНА", "СКЛАДСКОЙ КАРМАН", "СЕКРЕТНЫЙ ШЛЮЗ"]

/** Имена квестов-ответвлений (малые узлы 32x32). */
export const QUEST_NAMES = [
  "ТЕХНИЧЕСКИЙ ШЛЮЗ",
  "ЛАБОРАТОРИЯ",
  "ТУПИКОВЫЙ КОРРИДОР",
  "КАРМАН БЕЗДНЫ",
  "ОТВЕТВЛЕНИЕ",
]

/** Имена древних алтарей станции (малые узлы 36x36). */
export const ALTAR_NAMES = ["АЛТАРЬ БЕЗДНЫ", "ДРЕВНИЙ АЛТАРЬ"]

/** Имена тупиковых боковых карманов и отсеков станции «СФЕРА-1080». */
export const SIDE_POCKET_NAMES = [...CACHE_NAMES, ...QUEST_NAMES]

/**
 * Тексты событий-телепортов (подводная тематика); плейсхолдер {place}
 * заменяется на название локации в кавычках; так имя не нужно склонять.
 */
export const EVENT_TEXTS = [
  "ВОДОВОРОТ ЗАСОСАЛ ТЕБЯ И ВЫБРОСИЛ В ЛОКАЦИЮ «{place}»!",
  "ПОДВОДНОЕ ТЕЧЕНИЕ УНЕСЛО ШАР ПРЯМО В ЛОКАЦИЮ «{place}».",
  "СТАЯ ЛЕТУЧИХ РЫБ ПОДХВАТИЛА И ВЫНЕСЛА ТЕБЯ В ЛОКАЦИЮ «{place}»…",
  "ДРЕВНИЙ ГРОТ ОБВАЛИЛСЯ — ПОТОК ВЫНЕС ТЕБЯ В ЛОКАЦИЮ «{place}».",
  "ГЕЙЗЕР ПОДБРОСИЛ ТЕБЯ К ПОВЕРХНОСТИ, И ВОЛНА ПРИБИЛА К ЛОКАЦИИ «{place}».",
]

export function generateCampaignMap(seedIn: number, tiers = MAP_TIERS): CampaignMap {
  const seed = seedIn | 0 || 1
  const rng = mulberry32(seed)

  /* Ширины ярусов: старт 1, боссы Актов (ярусы 9 и 19 при 30 ярусах) — ширина 1,
     последний ярус — финальный босс (ширина 1). Между ними — развилка 2..4. */
  const widths = [1]
  for (let t = 1; t < tiers - 1; t++) {
    const isActBossTier = tiers >= 28 && (t === 9 || t === 19)
    widths.push(isActBossTier ? 1 : pickWidth(rng, widths[t - 1]))
  }
  widths.push(1)

  const nodes: CampaignNode[] = []
  const perTier: number[][] = []
  const perTierMain: number[][] = []
  const sidePocketEdges: CampaignEdge[] = []
  let id = 0
  let sidePocketCount = 0

  // 1) Генерируем основные узлы и боковые карманы для всех ярусов до предбоссового
  for (let t = 0; t < tiers - 1; t++) {
    const row: number[] = []
    const mainRow: number[] = []
    let tierHasShop = false

    for (let i = 0; i < widths[t]; i++) {
      const isActBoss = tiers >= 28 && (t === 9 || t === 19)
      const bossVariant = isActBoss ? pickBossVariant(seed + id * 7919, t <= 9 ? 0 : 1) : undefined
      const bossKind = bossVariant?.kind

      const isEvent = !isActBoss && t > 1 && rng() < EVENT_NODE_CHANCE
      const canBeShop =
        !isActBoss && !isEvent && t >= 4 && t < tiers - 2 && widths[t] > 1 && !tierHasShop
      const isShop = canBeShop && rng() < SHOP_NODE_CHANCE
      if (isShop) tierHasShop = true

      const isChallenge =
        !isActBoss && !isEvent && !isShop && t >= 3 && rng() < CHALLENGE_NODE_CHANCE
      const challenge = isChallenge ? createCampaignChallenge(seed + id * 7919, t) : undefined

      const name = isActBoss
        ? t === 9
          ? `БОСС: АКТ I (${bossVariant!.name})`
          : `БОСС: АКТ II (${bossVariant!.name})`
        : isEvent
          ? GENERAL_EVENT_NAMES[Math.floor(rng() * GENERAL_EVENT_NAMES.length)]
          : isShop
            ? SHOP_NAMES[Math.floor(rng() * SHOP_NAMES.length)]
            : isChallenge
              ? CHALLENGE_NAMES[Math.floor(rng() * CHALLENGE_NAMES.length)]
              : NODE_NAMES[Math.floor(rng() * NODE_NAMES.length)]

      nodes.push({
        id,
        tier: t,
        x: 0,
        y: 0.5,
        isBoss: isActBoss,
        isEvent,
        isShop,
        isChallenge,
        challenge,
        bossKind,
        name,
      })
      row.push(id)
      mainRow.push(id)
      id++
    }

    // Добавление бокового тупикового кармана для яруса t (ветка от яруса t-1)
    const isActBossTier = tiers >= 28 && (t === 9 || t === 19)
    if (t >= 2 && !isActBossTier && widths[t] <= 3 && perTierMain[t - 1]?.length > 0) {
      const wantPocket = rng() < 0.35 || (t >= 20 && sidePocketCount < 3)
      if (wantPocket) {
        const hostId = perTierMain[t - 1][Math.floor(rng() * perTierMain[t - 1].length)]
        const pocketId = id++
        const roll = rng()
        let isShop = false
        let isChallenge = false
        let isEvent = false
        let isCache = false
        let isQuest = false
        let isAltar = false
        let isDuoBoss = false
        let duoBossKind: DuoBossKind | undefined
        let challenge: CampaignChallenge | undefined
        let name = ""

        if (roll < 0.3 || t < 3) {
          // Схрон / Тайник: 28x28 малый узел (на ранних ярусах всегда схрон)
          isCache = true
          challenge = createCacheChallenge(seed + pocketId * 7919, t)
          name = CACHE_NAMES[Math.floor(rng() * CACHE_NAMES.length)]
        } else if (roll < 0.55) {
          // Квест-ответвление: 32x32 малый узел с особыми условиями боя (с яруса 3)
          isQuest = true
          isChallenge = true
          challenge = createQuestChallenge(seed + pocketId * 7919, t)
          name = QUEST_NAMES[Math.floor(rng() * QUEST_NAMES.length)]
        } else if (t >= 4 && roll < 0.75) {
          // Кульминационный Дуо-Босс квест-ветки (T-082)
          isDuoBoss = true
          if (t < 9) {
            duoBossKind = "cryo_tandem"
            name = "ДУО-БОСС: КРИО-ТАНДЕМ"
          } else if (t < 19) {
            duoBossKind = "reef_hunters"
            name = "ДУО-БОСС: ОХОТНИКИ РИФОВ"
          } else {
            duoBossKind = "electric_council"
            name = "ДУО-БОСС: КОНСИЛИУМ"
          }
        } else if (roll < 0.88) {
          // Древний Алтарь: 36x36 малый узел жертвоприношения
          isAltar = true
          isEvent = true
          name = ALTAR_NAMES[Math.floor(rng() * ALTAR_NAMES.length)]
        } else if (t >= 4) {
          // Магазин контрабандиста
          isShop = true
          name = SHOP_NAMES[Math.floor(rng() * SHOP_NAMES.length)]
        } else {
          isCache = true
          challenge = createCacheChallenge(seed + pocketId * 7919, t)
          name = CACHE_NAMES[Math.floor(rng() * CACHE_NAMES.length)]
        }

        nodes.push({
          id: pocketId,
          tier: t,
          x: 0,
          y: 0.5,
          isBoss: false,
          isEvent,
          isShop,
          isChallenge,
          isSidePocket: true,
          isCache,
          isQuest,
          isAltar,
          isDuoBoss,
          duoBossKind,
          challenge,
          name,
        })
        row.push(pocketId)
        sidePocketEdges.push({ from: hostId, to: pocketId })
        sidePocketCount++
      }
    }

    perTier.push(row)
    perTierMain.push(mainRow)
  }

  // 2) Финальный босс (всегда последний узел в nodes и perTier)
  const finalBossTier = tiers - 1
  const finalBossVariant = pickBossVariant(seed + id * 7919, 2)
  const finalBossId = id++
  nodes.push({
    id: finalBossId,
    tier: finalBossTier,
    x: 0,
    y: 0.5,
    isBoss: true,
    isEvent: false,
    bossKind: finalBossVariant.kind,
    name: `ФИНАЛЬНЫЙ БОСС: ${finalBossVariant.name}`,
  })
  perTier.push([finalBossId])
  perTierMain.push([finalBossId])

  // 3) Связываем магистраль от яруса к ярусу и добавляем рёбра боковых карманов
  const edges = [...linkTiers(rng, perTierMain), ...sidePocketEdges]

  layoutTiers(perTier, nodes)
  assignYs(rng, perTier, edges, nodes)

  // 4) Переназначаем родителей боковых карманов на ближайший узел по Y и добавляем возврат
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const e of sidePocketEdges) {
    const pocket = byId.get(e.to)
    if (!pocket) continue
    const t = pocket.tier
    if (t > 0 && perTierMain[t - 1]?.length > 0) {
      let bestHost = e.from
      let minDy = Math.abs(byId.get(bestHost)!.y - pocket.y)
      for (const cand of perTierMain[t - 1]) {
        const dy = Math.abs(byId.get(cand)!.y - pocket.y)
        if (dy < minDy) {
          minDy = dy
          bestHost = cand
        }
      }
      e.from = bestHost
      if (!edges.some((edge) => edge.from === e.to && edge.to === bestHost)) {
        edges.push({ from: e.to, to: bestHost })
      }
    }
  }

  // 5) Поперечные коридоры и циклы (после назначения Y, чтобы гарантировать близость)
  for (let t = 1; t < tiers - 1; t++) {
    const isActBossTier = tiers >= 28 && (t === 9 || t === 19)
    if (isActBossTier) continue
    const tierNodes = perTier[t]
    if (tierNodes.length >= 2) {
      // Сортируем узлы яруса по Y — соседние в массиве узлы геометрически близки
      const sorted = [...tierNodes].sort((a, b) => byId.get(a)!.y - byId.get(b)!.y)
      if (rng() < 0.45 || t === 2) {
        for (let i = 0; i < sorted.length - 1; i++) {
          const from = sorted[i]
          const to = sorted[i + 1]
          const dy = Math.abs(byId.get(from)!.y - byId.get(to)!.y)
          if (dy <= 0.45) {
            if (
              !edges.some(
                (edge) =>
                  (edge.from === from && edge.to === to) || (edge.from === to && edge.to === from)
              )
            ) {
              edges.push({ from, to })
              break
            }
          }
        }
      }

      // Петлевой коридор возврата на предыдущий ярус (обратная петля станции)
      if (rng() < 0.15 && t >= 3 && perTier[t - 1].length >= 2) {
        const from = sorted[0]
        const parentCandidate = perTier[t - 1].find(
          (p) => Math.abs(byId.get(from)!.y - byId.get(p)!.y) <= 0.45
        )
        if (
          parentCandidate !== undefined &&
          !edges.some((edge) => edge.from === from && edge.to === parentCandidate)
        ) {
          edges.push({ from, to: parentCandidate })
        }
      }
    }
  }

  return {
    seed,
    tiers,
    nodes,
    edges,
    startId: perTier[0][0],
    bossId: finalBossId,
  }
}

/**
 * Раскладка по горизонтали: узлы яруса t стоят в колонке `t` и получают
 * одинаковую x-координату. Координаты нормализованы так, что шаг яруса равен
 * ровно `TIER_STEP_NODE_WIDTHS` ширин узла, а по краям остаётся по половине
 * ширины узла — пиктограмма крайнего яруса не прилипает к краю полотна карты
 * (иначе её рамка и подпись обрезались бы по границе скролла).
 */
function layoutTiers(perTier: number[][], nodes: CampaignNode[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const tierCount = perTier.length
  /* Полотно карты в ширинах узла: (tierCount − 1) шагов по STEP плюс по
     половине узла с каждого края. При STEP = 2 это `2·tierCount − 1`, поэтому
     крайние колонки отстоят от краёв на половину ширины узла, а шаг между
     соседними ярусами всегда равен двум ширинам узла. */
  const canvasWidths = (tierCount - 1) * TIER_STEP_NODE_WIDTHS + 1
  for (let t = 0; t < tierCount; t++) {
    // середина пиктограммы яруса t: полширины узла + t шагов яруса
    const x = (0.5 + t * TIER_STEP_NODE_WIDTHS) / canvasWidths
    for (const id of perTier[t]) byId.get(id)!.x = x
  }
}

/** Ширина следующего яруса: дрейф ±1 в коридоре 2..MAX_TIER_WIDTH — развилка
 *  выбора узлов держится в границах MIN_BRANCHES..MAX_BRANCHES. */
function pickWidth(rng: () => number, prev: number): number {
  const roll = rng()
  const w = roll < 0.45 ? prev : roll < 0.75 ? prev + 1 : prev - 1
  return clamp(w, 2, MAX_TIER_WIDTH)
}

/** Минимальный вертикальный зазор между узлами одного яруса (доля высоты). */
const MIN_NODE_GAP = 0.13
/** Диагональный разброс детей относительно родителя (±половина). */
const CHILD_SPREAD = 0.18

/**
 * Вертикальная раскладка: узлы держатся рядом со своими родителями, а не
 * разбросаны по всей высоте колонки. Рёбра получаются короткими диагоналями
 * вверх и вниз («спираль» вдоль пути), а не горизонтальными линиями через всю
 * карту. После раскладки узлы яруса разводятся на MIN_NODE_GAP, чтобы не
 * слипались на экране.
 */
function assignYs(
  rng: () => number,
  perTier: number[][],
  edges: CampaignEdge[],
  nodes: CampaignNode[]
) {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const parentsOf = new Map<number, number[]>()
  for (const e of edges) {
    const list = parentsOf.get(e.to) ?? []
    list.push(e.from)
    parentsOf.set(e.to, list)
  }
  for (let t = 0; t < perTier.length; t++) {
    if (t === 0) {
      byId.get(perTier[0][0])!.y = 0.5
      continue
    }
    // цель: середина родителей + лёгкий диагональный дрейф вверх/вниз
    const targets = new Map<number, number>()
    for (const id of perTier[t]) {
      const parents = (parentsOf.get(id) ?? []).filter((p) => (byId.get(p)?.tier ?? 0) < t)
      const base = parents.length
        ? parents.reduce((s, p) => s + byId.get(p)!.y, 0) / parents.length
        : 0.5
      let target = base + (rng() - 0.5) * CHILD_SPREAD
      // инвариант коротких рёбер: |y(ребёнка) − y(родителя)| ≤ 0.5 для каждого
      // родителя — цель держим в пересечении их «окон»; пустое пересечение
      // (родители на противоположных концах колонки) — центр между ними
      if (parents.length > 0) {
        const lo = Math.max(...parents.map((p) => byId.get(p)!.y)) - 0.45
        const hi = Math.min(...parents.map((p) => byId.get(p)!.y)) + 0.45
        target = lo > hi ? (lo + hi) / 2 : clamp(target, lo, hi)
      }
      targets.set(id, target)
    }
    // разведение: узлы сортируются по цели и разводятся на MIN_NODE_GAP с
    // минимальным суммарным отклонением от целей — изотоническая регрессия
    // (PAVA) в координатах z_i = target_i − i·gap, где требование зазора
    // превращается в обычную неубываемость. Жадные проекции «вперёд-назад»
    // здесь не годятся: при близких целях они каскадом уносят колонку к краю.
    const order = [...perTier[t]].sort((a, b) => targets.get(a)! - targets.get(b)!)
    const n = order.length
    const blocks: { count: number; sum: number }[] = []
    for (let i = 0; i < n; i++) {
      blocks.push({ count: 1, sum: targets.get(order[i])! - i * MIN_NODE_GAP })
      while (blocks.length > 1) {
        const last = blocks[blocks.length - 1]
        const prev = blocks[blocks.length - 2]
        if (prev.sum / prev.count <= last.sum / last.count) break
        prev.count += last.count
        prev.sum += last.sum
        blocks.pop()
      }
    }
    const zs: number[] = []
    for (const b of blocks) {
      for (let i = 0; i < b.count; i++) zs.push(b.sum / b.count)
    }
    // зажим z в окно колонки монотонен — зазоры и порядок сохраняются
    const zHi = 0.94 - (n - 1) * MIN_NODE_GAP
    order.forEach((id, i) => {
      byId.get(id)!.y = clamp(
        zs[i] + i * MIN_NODE_GAP,
        0.06 + i * MIN_NODE_GAP,
        zHi + i * MIN_NODE_GAP
      )
    })
  }
}

/**
 * Связывает ярусы. Сначала гарантирует каждому узлу следующего яруса хотя бы
 * одного родителя, затем добирает каждый текущий узел до его целевой степени
 * ветвления (2..4, но не больше числа узлов следующего яруса — перед боссом
 * тот единственный). Порядок важен: без первого шага часть узлов оказалась бы
 * недостижимой от старта, без второго — часть узлов была бы тупиками.
 */
function linkTiers(rng: () => number, perTier: number[][]): CampaignEdge[] {
  const edges: CampaignEdge[] = []
  for (let t = 0; t < perTier.length - 1; t++) {
    const cur = perTier[t]
    const nxt = perTier[t + 1]
    const target = new Map<number, number>()
    for (const p of cur) {
      target.set(p, MIN_BRANCHES + Math.floor(rng() * (MAX_BRANCHES - MIN_BRANCHES + 1)))
    }
    const chosen = new Map<number, number[]>()

    /* 1) Гарантия входящих рёбер: каждый узел следующего яруса получает
       родителя. Ребёнок идёт к наименее нагруженному родителю (ничья —
       случайно): сбалансированность списков гарантирует, что на шаге добора
       свободные кандидаты не исчерпаются и каждый узел наберёт свою норму
       ветвления (раньше случайная раздача иногда собирала всех детей у одного
       родителя, оставляя соседям ноль исходящих рёбер). */
    for (const c of shuffle(rng, nxt)) {
      let minLen = Infinity
      const pool: number[] = []
      for (const p of cur) {
        const len = chosen.get(p)?.length ?? 0
        if (len < minLen) {
          minLen = len
          pool.length = 0
          pool.push(p)
        } else if (len === minLen) {
          pool.push(p)
        }
      }
      const p = pool[Math.floor(rng() * pool.length)]
      const list = chosen.get(p) ?? []
      list.push(c)
      chosen.set(p, list)
    }

    /* 2) Добираем каждый узел до целевого числа ветвей (1..3), но не больше,
       чем узлов в следующем ярусе: иначе цикл набора не смог бы завершиться
       (например, перед боссом ярус состоит из единственного узла). */
    for (const p of cur) {
      const want = Math.min(target.get(p) ?? 1, nxt.length)
      const list = chosen.get(p) ?? []
      while (list.length < want) {
        const candidates = nxt.filter((c) => !list.includes(c))
        if (candidates.length === 0) break
        list.push(candidates[Math.floor(rng() * candidates.length)])
      }
      chosen.set(p, list)
    }

    for (const [from, list] of chosen) {
      for (const to of list) edges.push({ from, to })
    }
  }
  return edges
}

/** Детерминированный Фишер-Йетс на переданном ГПСЧ. */
function shuffle<T>(rng: () => number, arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/* ---------- навигация по карте ---------- */
