import { feature } from './contract.mjs';

export function respond(path) {
  if (path !== '/api/features') return new Response(null, { status: 404 });
  return Response.json({ features: [feature('home', 'Home')] });
}
