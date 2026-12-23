export function summarize(parcels) {
  return { queued: parcels.length, dispatched: 0, next: parcels[0]?.id ?? null };
}
