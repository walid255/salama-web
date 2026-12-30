import { json, fail, readJson } from '../../_lib/http.js';
import { createSchema } from '../../_lib/schema.js';
import {
  hashPasswordKey, isEmail, isPasswordKey, normalizeEmail, publicUser,
  safeEqual, startSession, tooManyAttempts
} from '../../_lib/auth.js';

// Creates the tables and the first Super Admin. Works once, and only for someone who
// knows the ADMIN_SETUP_KEY secret set in the Cloudflare dashboard.
export async function onRequestPost({ env, request }) {
  if (!env.DB) return fail(503, 'The admin database is not connected yet.');
  if (!env.ADMIN_SETUP_KEY || env.ADMIN_SETUP_KEY.length < 20) {
    return fail(503, 'Set the ADMIN_SETUP_KEY secret (at least 20 characters) in Cloudflare first.');
  }
  const { body, response } = await readJson(request);
  if (response) return response;

  await createSchema(env.DB);
  if (await tooManyAttempts(env.DB, request, '(setup)')) {
    return fail(429, 'Too many attempts. Please wait 15 minutes and try again.');
  }
  if (!(await safeEqual(body.setupKey || '', env.ADMIN_SETUP_KEY))) return fail(403, 'The setup key is not correct.');

  const email = normalizeEmail(body.email);
  const name = String(body.name || '').trim().slice(0, 100);
  if (!isEmail(email) || !name || !isPasswordKey(body.passwordKey)) return fail(400, 'Name, email and password are required.');

  const { salt, hash } = await hashPasswordKey(body.passwordKey);
  const user = { id: crypto.randomUUID(), email, name, role: 'Super Admin', department: '' };
  const result = await env.DB.prepare(`INSERT INTO admin_users (id, email, name, role, department, salt, password_hash, created_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM admin_users)`)
    .bind(user.id, email, name, user.role, user.department, salt, hash, Date.now()).run();
  if (!result.meta.changes) return fail(409, 'Setup is already complete. Please sign in.');

  return json({ user: publicUser(user) }, 201, { 'Set-Cookie': await startSession(env.DB, user.id) });
}
