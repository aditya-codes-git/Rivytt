import { channel } from 'node:diagnostics_channel';

// Only fixed stage names and monotonic times belong on this channel. Never prompts or identities.
export function timing(stage: string) {
  channel('rivytt.timing').publish({ stage, at: performance.now() });
}
