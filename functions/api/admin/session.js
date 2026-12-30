import { json, fail, readJson } from '../../_lib/http.js';
import { isMissingTable } from '../../_lib/schema.js';
import {
  clearAttempts, endSession, expiredCookie, getUser, normalizeEmail,
  publicUser, startSession, tooManyAttempts, verifyPassword
} from '../../_lib/auth.js';

const NOT_READY = 'The admin database is not connected yet.';

export async function onRequestGet({ env, request }) {
  if (!env.DB) return fail(503, NOT_READY);
  try {
    const user = await getUser(env.DB, request);
    if (user) return json({ user: publicUser(user), needsSetup: false });
    const anyUser = await env.DB.prepare('SELECT 1 FROM admin_users LIMIT 1').first();
    return json({ user: null, needsSetup: !anyUser });
  } catch (error) {
    if (isMissingTable(error)) return json({ user: null, needsSetup: true });
    throw error;
  }
}

export async function onRequestPost({ env, request }) {
  if (!env.DB) return fail(503, NOT_READY);
  const { body, response } = await readJson(request);
  if (response) return response;
  const email = normalizeEmail(body.email).slice(0, 254);
  try {
    if (await tooManyAttempts(env.DB, request, email)) {
      return fail(429, 'Too many sign-in attempts. Please wait 15 minutes and try again.');
    }
    const user = await env.DB.prepare('SELECT * FROM admin_users WHERE email = ?').bind(email).first();
    if (!(await verifyPassword(user, body.passwordKey))) return fail(401, 'Invalid email or password.');
    await clearAttempts(env.DB, request, email);
    return json({ user: publicUser(user) }, 200, { 'Set-Cookie': await startSession(env.DB, user.id) });
  } catch (error) {
    if (isMissingTable(error)) return fail(409, 'The first admin account has not been created yet.');
    throw error;
  }
}

export async function onRequestDelete({ env, request }) {
  if (!env.DB) return fail(503, NOT_READY);
  const { response } = await readJson(request);
  if (response) return response;
  await endSession(env.DB, request);
  return json({ ok: true }, 200, { 'Set-Cookie': expiredCookie() });
}
