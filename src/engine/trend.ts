import { NINE_SWINGS } from './options.ts';
import type { Hub, HubLevel, HubUpgrade, Mark, TrendType } from './types.ts';

/**
 * Hub expansion (中枢扩展). Consecutive same-level hubs whose fluctuation ranges [DD, GG]
 * overlap by a positive width merge into one higher-level hub. Its band is the running
 * intersection of those ranges; a later hub joins while it still overlaps that band.
 */
export function findUpgrades(hubs: readonly Hub[], level: HubLevel): HubUpgrade[] {
  const upgrades: HubUpgrade[] = [];
  let index = 0;
  while (index + 1 < hubs.length) {
    const first = hubs[index];
    let high = first.gg;
    let low = first.dd;
    let gg = first.gg;
    let dd = first.dd;
    let end = index;
    for (let next = index + 1; next < hubs.length; next += 1) {
      const hub = hubs[next];
      const nextHigh = Math.min(high, hub.gg);
      const nextLow = Math.max(low, hub.dd);
      if (!(nextHigh > nextLow)) break;
      high = nextHigh;
      low = nextLow;
      gg = Math.max(gg, hub.gg);
      dd = Math.min(dd, hub.dd);
      end = next;
    }
    if (end === index) {
      index += 1;
      continue;
    }
    const members = hubs.slice(index, end + 1);
    upgrades.push({
      id: `${level}-upgrade-${upgrades.length + 1}`,
      cause: 'expand',
      level,
      hubIds: members.map((hub) => hub.id),
      startTime: first.startTime,
      endTime: hubs[end].endTime,
      high,
      low,
      gg,
      dd,
    });
    index = end + 1;
  }
  return upgrades;
}

/**
 * Nine-swing upgrade (中枢升级). A hub that extended to nine swings or more and is not already
 * part of an expansion is reported as a higher-level hub with the same band.
 */
export function findNineUpgrades(hubs: readonly Hub[], expansions: readonly HubUpgrade[], level: HubLevel): HubUpgrade[] {
  const taken = new Set(expansions.flatMap((item) => item.hubIds));
  return hubs
    .filter((hub) => hub.memberIds.length >= NINE_SWINGS && !taken.has(hub.id))
    .map((hub, index) => ({
      id: `${level}-nine-${index + 1}`,
      cause: 'nine' as const,
      level,
      hubIds: [hub.id],
      startTime: hub.startTime,
      endTime: hub.endTime,
      high: hub.zg,
      low: hub.zd,
      gg: hub.gg,
      dd: hub.dd,
    }));
}

interface Unit {
  hubIds: string[];
  startTime: number;
  endTime: number;
  gg: number;
  dd: number;
}

function units(hubs: readonly Hub[], upgrades: readonly HubUpgrade[]): Unit[] {
  const owner = new Map<string, HubUpgrade>();
  for (const upgrade of upgrades) for (const id of upgrade.hubIds) owner.set(id, upgrade);
  const out: Unit[] = [];
  const seen = new Set<string>();
  for (const hub of hubs) {
    const upgrade = owner.get(hub.id);
    if (!upgrade) {
      out.push({ hubIds: [hub.id], startTime: hub.startTime, endTime: hub.endTime, gg: hub.gg, dd: hub.dd });
    } else if (!seen.has(upgrade.id)) {
      seen.add(upgrade.id);
      out.push({ hubIds: [...upgrade.hubIds], startTime: upgrade.startTime, endTime: upgrade.endTime, gg: upgrade.gg, dd: upgrade.dd });
    }
  }
  return out;
}

function step(a: Unit, b: Unit): 'up' | 'down' | 'none' {
  if (b.dd > a.gg) return 'up';
  if (b.gg < a.dd) return 'down';
  return 'none';
}

/**
 * Trend types (走势类型) from same-level hubs.
 * Hubs merged by expansion count as one. Two or more in a row, each wholly above the one
 * before (DD above the previous GG), are an uptrend; wholly below, a downtrend. Anything else
 * is a consolidation around one hub. A hub belongs to one trend type only.
 *
 * `state`: `done` when a later trend type follows; `diverged` when the last one already
 * carries a first-class mark against its direction on its final hub; otherwise `open`.
 */
export function findTrends(
  hubs: readonly Hub[],
  upgrades: readonly HubUpgrade[],
  marks: readonly Mark[],
  level: HubLevel,
): TrendType[] {
  const list = units(hubs, upgrades);
  const trends: TrendType[] = [];
  let index = 0;
  while (index < list.length) {
    let end = index;
    let kind: TrendType['kind'] = 'range';
    if (index + 1 < list.length) {
      const direction = step(list[index], list[index + 1]);
      if (direction !== 'none') {
        kind = direction;
        end = index + 1;
        while (end + 1 < list.length && step(list[end], list[end + 1]) === direction) end += 1;
      }
    }
    const members = list.slice(index, end + 1);
    trends.push({
      id: `${level}-trend-${trends.length + 1}`,
      level,
      kind,
      hubIds: members.flatMap((unit) => unit.hubIds),
      hubCount: members.length,
      startTime: members[0].startTime,
      endTime: members[members.length - 1].endTime,
      state: 'done',
    });
    index = end + 1;
  }
  const last = trends[trends.length - 1];
  if (last) {
    const finalHub = last.hubIds[last.hubIds.length - 1];
    const against = marks.some(
      (mark) =>
        mark.hubId === finalHub &&
        ((mark.kind === 'sell1' && last.kind !== 'down') || (mark.kind === 'buy1' && last.kind !== 'up')),
    );
    last.state = against ? 'diverged' : 'open';
  }
  return trends;
}
