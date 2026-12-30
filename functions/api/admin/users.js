import { json, fail, readJson } from '../../_lib/http.js';
import {
  ROLES, hashPasswordKey, isEmail, isPasswordKey, normalizeEmail, publicUser, requireUser
} from '../../_lib/auth.js';

const list = async (db) => {
  const { results } = await db.prepare('SELECT * FROM admin_users ORDER BY created_at').all();
  return json({ users: results.map(publicUser) });
};

export async function onRequestGet(context) {
  const { response } = await requireUser(context, 'manage_users');
  return response || list(context.env.DB);
}

export async function onRequestPost(context) {
  const { response: denied } = await requireUser(context, 'manage_users');
  if (denied) return denied;
  const { body, response } = await readJson(context.request);
  if (response) return response;

  const email = normalizeEmail(body.email);
  const name = String(body.name || '').trim().slice(0, 100);
  const department = String(body.department || '').trim().slice(0, 100);
  if (!isEmail(email) || !name || !isPasswordKey(body.passwordKey)) return fail(400, 'Name, email and password are required.');
  if (!Object.hasOwn(ROLES, body.role)) return fail(400, 'Unknown role.');

  const { salt, hash } = await hashPasswordKey(body.passwordKey);
  const result = await context.env.DB.prepare(`INSERT INTO admin_users
    (id, email, name, role, department, salt, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (email) DO NOTHING`)
    .bind(crypto.randomUUID(), email, name, body.role, department, salt, hash, Date.now()).run();
  if (!result.meta.changes) return fail(409, 'An account with this email already exists.');
  return list(context.env.DB);
}

// Removes an account and signs it out everywhere.
export async function onRequestDelete(context) {
  const { user, response: denied } = await requireUser(context, 'manage_users');
  if (denied) return denied;
  const { body, response } = await readJson(context.request);
  if (response) return response;
  // This also means one Super Admin always remains.
  if (body.id === user.id) return fail(400, 'You cannot remove your own account.');
  const db = context.env.DB;
  await db.batch([
    db.prepare('DELETE FROM admin_sessions WHERE user_id = ?').bind(String(body.id)),
    db.prepare('DELETE FROM admin_users WHERE id = ?').bind(String(body.id))
  ]);
  return list(db);
}
