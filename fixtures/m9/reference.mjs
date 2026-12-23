export const edits = {
  'quote.mjs': "export function quoteCents(weightGrams, service) {\n  if (!Number.isInteger(weightGrams) || weightGrams < 1 || weightGrams > 5000) throw new RangeError('Invalid weight');\n  if (service !== 'standard' && service !== 'express') throw new RangeError('Unknown service');\n  const base = service === 'standard' ? 500 : 900;\n  return base + 125 * (Math.ceil(weightGrams / 500) - 1);\n}\n",
  'manifest.mjs': "export function summarize(parcels) {\n  const queued = parcels.filter(parcel => parcel.status === 'queued');\n  const dispatched = parcels.filter(parcel => parcel.status === 'dispatched');\n  return { queued: queued.length, dispatched: dispatched.length, next: queued[0]?.id ?? null };\n}\n",
};
