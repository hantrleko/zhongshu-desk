import { TIMEFRAMES, type Timeframe } from '../data/resample.ts';
import { DEFAULT_ENGINE_OPTIONS, ENGINE_FLAGS, resolveEngineOptions, type EngineOptions, type ForceMetric } from '../engine/options.ts';
import type { HubLevel } from '../engine/types.ts';
import type { Lang } from '../i18n.ts';

export interface ShareState {
  timeframe: Timeframe;
  level: HubLevel;
  layers: { bi: boolean; seg: boolean; zs: boolean; bsp: boolean };
  ma: boolean;
  higher: boolean;
  options: EngineOptions;
  lang: Lang;
}

const LAYER_KEYS = [
  ['b', 'bi'],
  ['s', 'seg'],
  ['z', 'zs'],
  ['p', 'bsp'],
] as const;

/** Write the view into query parameters. `symbol` and unrelated parameters are left alone. */
export function writeShare(params: URLSearchParams, state: ShareState): URLSearchParams {
  params.set('tf', state.timeframe);
  params.set('level', state.level === 'segment' ? 'seg' : state.level === 'super' ? 'super' : 'bi');
  let layers = LAYER_KEYS.filter(([, key]) => state.layers[key]).map(([letter]) => letter).join('');
  if (state.ma) layers += 'm';
  if (state.higher) layers += 'h';
  params.set('layers', layers || '-');
  const rules: string[] = [];
  if (state.options.biMode !== DEFAULT_ENGINE_OPTIONS.biMode) rules.push('new');
  for (const { key, token } of ENGINE_FLAGS) if (state.options[key]) rules.push(token);
  if (state.options.forceMetric !== DEFAULT_ENGINE_OPTIONS.forceMetric) rules.push(`f-${state.options.forceMetric}`);
  if (rules.length) params.set('rules', rules.join('.'));
  else params.delete('rules');
  params.set('lang', state.lang);
  return params;
}

/** Read only the parts that are present and valid; everything else keeps its current value. */
export function readShare(search: string): Partial<ShareState> {
  const params = new URLSearchParams(search);
  const out: Partial<ShareState> = {};
  const tf = params.get('tf');
  if (tf && (TIMEFRAMES as readonly string[]).includes(tf)) out.timeframe = tf as Timeframe;
  const level = params.get('level');
  if (level === 'bi') out.level = 'bi';
  if (level === 'seg') out.level = 'segment';
  if (level === 'super') out.level = 'super';
  const layers = params.get('layers');
  if (layers !== null && /^(-|[bszpmh]+)$/.test(layers)) {
    out.layers = { bi: layers.includes('b'), seg: layers.includes('s'), zs: layers.includes('z'), bsp: layers.includes('p') };
    out.ma = layers.includes('m');
    out.higher = layers.includes('h');
  }
  const rules = params.get('rules');
  if (rules !== null) {
    const parts = rules.split('.');
    const flags: Partial<EngineOptions> = {};
    for (const { key, token } of ENGINE_FLAGS) flags[key] = parts.includes(token);
    const force = parts.find((part) => part.startsWith('f-'))?.slice(2) as ForceMetric | undefined;
    out.options = resolveEngineOptions({ ...flags, biMode: parts.includes('new') ? 'new' : 'old', forceMetric: force });
  }
  const lang = params.get('lang');
  if (lang === 'zh' || lang === 'en') out.lang = lang;
  return out;
}
