import { json, fail } from '../_lib/http.js';
import { readContent } from '../_lib/content.js';

// Public: what every visitor sees.
export async function onRequestGet({ env }) {
  if (!env.DB) return fail(503, 'The content database is not connected yet.');
  return json({ content: await readContent(env.DB) });
}
