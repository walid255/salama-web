import { json, fail, readJson } from '../../_lib/http.js';
import {
  hashPasswordKey, isPasswordKey, requireUser, startSession, tooManyAttempts, verifyPassword
} from '../../_lib/auth.js';

// Changes your own password and signs out your other devices.
export async function onRequestPost(context) {
  const { user, response: denied } = await requireUser(context);
  if (denied) return denied;
  const { body, response } = await readJson(context.request);
  if (response) return response;
  const db = context.env.DB;
  if (await tooManyAttempts(db, context.request, user.email)) {
    return fail(429, 'Too many attempts. Please wait 15 minutes and try again.');
  }
  if (!(await verifyPassword(user, body.currentKey))) return fail(403, 'Your current password is not correct.');
  if (!isPasswordKey(body.newKey)) return fail(400, 'Enter a new password.');
  const { salt, hash } = await hashPasswordKey(body.newKey);
  await db.batch([
    db.prepare('UPDATE admin_users SET salt = ?, password_hash = ? WHERE id = ?').bind(salt, hash, user.id),
    db.prepare('DELETE FROM admin_sessions WHERE user_id = ?').bind(user.id)
  ]);
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(db, user.id) });
}
