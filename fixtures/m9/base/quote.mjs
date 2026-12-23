export function quoteCents(weightGrams, service) {
  if (service !== 'standard' && service !== 'express') throw new RangeError('Unknown service');
  return service === 'standard' ? 500 : 900;
}
