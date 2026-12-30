import { json, fail, readJson } from '../../_lib/http.js';
import { requireUser } from '../../_lib/auth.js';

// Clears the Cloudflare cache with a token that stays on the server.
export async function onRequestPost(context) {
  const { response: denied } = await requireUser(context, 'purge_cache');
  if (denied) return denied;
  const { body, response } = await readJson(context.request);
  if (response) return response;

  const { CF_ZONE_ID, CF_PURGE_TOKEN } = context.env;
  if (!CF_ZONE_ID || !CF_PURGE_TOKEN) {
    return fail(503, 'Cache purge is not set up. Add the CF_ZONE_ID and CF_PURGE_TOKEN secrets in Cloudflare.');
  }
  const urls = Array.isArray(body.urls) ? body.urls.filter((url) => /^https?:\/\//.test(url)).slice(0, 30) : [];
  if (!body.everything && !urls.length) return fail(400, 'Enter at least one full URL.');

  const result = await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(CF_ZONE_ID)}/purge_cache`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${CF_PURGE_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body.everything ? { purge_everything: true } : { files: urls })
  });
  const data = await result.json().catch(() => ({}));
  return data.success ? json({ ok: true }) : fail(502, data.errors?.[0]?.message || 'Cloudflare refused the request.');
}
