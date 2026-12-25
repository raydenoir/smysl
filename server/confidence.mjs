import policy from './calibration.json' with { type: 'json' };

// Confidence is for a whole, non-empty proposal, including its layer roles.
export function attributes(text, parsed, selected, ranking) {
  const count = parsed.included.length + selected.length;
  const weakest = field => selected.length ? Math.min(...selected.map(m => m[field])) : 0;
  const used = new Set([...parsed.included, ...selected.map(m => m.key)]);
  return {
    literalShare: count ? parsed.included.length / count : 0,
    unresolved: Number(Boolean(ranking && !selected.length)),
    cueShare: count ? selected.filter(m => m.cue).length / count : 0,
    words: Math.log1p(text.split(/\s+/).length),
    count, bans: Math.min(parsed.excluded.size, 2), background: Number(!!parsed.background.size),
    score: weakest('score'), nearest: weakest('nearest'), margin: weakest('margin'),
    competitor: ranking?.find(r => !used.has(r.key) && r.key !== 'none')?.score ?? 0,
  };
}

export function probability(features, model = policy) {
  let logit = model.bias;
  for (const [field, weight] of Object.entries(model.weights)) logit += features[field] * weight;
  if (!Number.isFinite(logit)) throw Error('Incompatible confidence features');
  return 1 / (1 + Math.exp(-logit));
}

export function decision(features) {
  const p = probability(features);
  return { p, automatic: !features.unresolved && p >= policy.threshold };
}
