import { OBJECTS } from './model';
import type { Role } from './model';

const methods = ['hybrid-v2', 'hybrid-v3', 'ranker', 'cpu-v5', 'sets-v6', 'sets-v6-multi', 'jev'] as const;

export interface Interpretation {
  source: 'semantic' | 'lexical';
  method?: typeof methods[number];
  confidence: 'confident' | 'tentative';
  matches: { key: string; name: string; role: Role; reason: string; supporting: boolean }[];
}

export function validateInterpretation(value: unknown): value is Interpretation {
  if (!value || typeof value !== 'object') return false;
  const v = value as Interpretation;
  return (
    ['semantic', 'lexical'].includes(v.source) &&
    ['confident', 'tentative'].includes(v.confidence) &&
    (v.method === undefined || methods.includes(v.method)) &&
    Array.isArray(v.matches) &&
    v.matches.length <= 6 &&
    v.matches.every(
      (m) =>
        m &&
        OBJECTS.some((o) => o.key === m.key) &&
        typeof m.reason === 'string' &&
        m.reason.length <= 300 &&
        typeof m.name === 'string' &&
        typeof m.supporting === 'boolean' &&
        ['main', 'background'].includes(m.role),
    ) &&
    new Set(v.matches.map((m) => m.key)).size === v.matches.length
  );
}

async function requestInterpretation(
  body: { prompt: string; variants?: true; multipleThemes?: true },
  signal: AbortSignal,
): Promise<unknown> {
  const response = await fetch('/api/interpret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok)
    throw new Error(
      'Смысловой анализ недоступен. Повторите попытку или используйте подбор по знакомым словам.',
    );
  return response.json();
}

export async function interpretIdea(prompt: string, signal: AbortSignal, multipleThemes = false): Promise<Interpretation> {
  const data = await requestInterpretation(multipleThemes ? { prompt, multipleThemes: true } : { prompt }, signal);
  if (!validateInterpretation(data))
    throw new Error('Получен некорректный подбор. Холст сохранён. Попробуйте ещё раз.');
  return data;
}

export async function interpretVariants(
  prompt: string,
  signal: AbortSignal,
  multipleThemes = false,
): Promise<Interpretation[]> {
  const data = await requestInterpretation({ prompt, variants: true, multipleThemes: multipleThemes || undefined }, signal);
  const variants = data && typeof data === 'object' && 'variants' in data ? data.variants : null;
  if (
    !Array.isArray(variants) ||
    variants.length > 2 ||
    !variants.every(
      (option) => validateInterpretation(option) && option.method === (multipleThemes ? 'sets-v6-multi' : 'sets-v6') && option.matches.length > 0,
    )
  )
    throw new Error('Получены некорректные варианты подбора.');
  return variants;
}
