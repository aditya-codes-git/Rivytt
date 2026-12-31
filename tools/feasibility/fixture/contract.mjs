export function feature(id, label) {
  return { id, label };
}

export function readFeatures(body) {
  if (!Array.isArray(body.features) || body.features.some(
    ({ id, label }) => typeof id !== 'string' || typeof label !== 'string',
  )) throw new Error('Feature API contract violated');
  return body.features;
}
