import { json, fail, readJson } from '../../_lib/http.js';
import { publicUser, requireUser } from '../../_lib/auth.js';
import { INITIAL_FAQS, INITIAL_PRODUCTS, INITIAL_ZONES } from '../../../src/data/initialData.js';
import { CONTENT_KEYS, invalidReason, readContent, writeContent } from '../../_lib/content.js';

const BUILT_IN = { products: INITIAL_PRODUCTS, zones: INITIAL_ZONES, faqs: INITIAL_FAQS };
const CONFLICT = 'Someone else published changes while you were editing. Discard your draft to load theirs, then edit again.';

// Publishes edits. Body: { changes: { products: { value, baseVersion }, ... } }
export async function onRequestPut(context) {
  const { user, response: denied } = await requireUser(context, 'edit_content');
  if (denied) return denied;
  const { body, response } = await readJson(context.request);
  if (response) return response;

  const entries = Object.entries(body.changes || {});
  if (!entries.length) return fail(400, 'There is nothing to publish.');

  const canDelete = publicUser(user).permissions.includes('delete_records');
  const current = await readContent(context.env.DB);
  const changes = [];
  for (const [key, change] of entries) {
    if (!CONTENT_KEYS.includes(key)) return fail(400, 'Unknown content type.');
    const { value, baseVersion } = change || {};
    const reason = invalidReason(key, value);
    if (reason) return fail(400, reason);
    if (baseVersion !== current[key].version) return fail(409, CONFLICT);
    if (!canDelete && Array.isArray(value)) {
      const kept = new Set(value.map((item) => item.id));
      const before = (current[key].value || BUILT_IN[key]).map((item) => item.id);
      if (before.some((id) => !kept.has(id))) return fail(403, 'Your role does not allow deleting entries.');
    }
    // This content is public, so never store the API token older versions kept here.
    if (key === 'siteContent') delete value.cloudflare;
    changes.push({ key, value, baseVersion });
  }

  if (!(await writeContent(context.env.DB, changes, user.email))) return fail(409, CONFLICT);
  return json({ content: await readContent(context.env.DB) });
}

// Puts every page back to the built-in defaults.
export async function onRequestDelete(context) {
  const { user, response: denied } = await requireUser(context, 'manage_users');
  if (denied) return denied;
  const { response } = await readJson(context.request);
  if (response) return response;
  const current = await readContent(context.env.DB);
  const changes = CONTENT_KEYS.map((key) => ({ key, value: null, baseVersion: current[key].version }));
  if (!(await writeContent(context.env.DB, changes, user.email))) return fail(409, CONFLICT);
  return json({ content: await readContent(context.env.DB) });
}
