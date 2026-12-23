import { readFeatures } from './contract.mjs';

export function render(body) {
  return readFeatures(body).map(({ label }) => label).join(' | ');
}
