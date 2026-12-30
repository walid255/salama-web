import { fail } from './http.js';
import { isMissingTable } from './schema.js';

export const ROLES = {
  'Super Admin': ['manage_users', 'purge_cache', 'edit_content', 'delete_records'],
  'Content Editor': ['edit_content'],
  'Medical Reviewer': []
};

const COOKIE = '__Host-salama_admin';
const SESSION_SECONDS = 12 * 60 * 60;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_IP = 20;
const MAX_ATTEMPTS_PER_EMAIL = 50;

const toHex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text) => toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const randomHex = (bytes) => toHex(crypto.getRandomValues(new Uint8Array(bytes)));

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
export const isEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// The browser sends a PBKDF2 key (600,000 rounds, see src/utils/adminApi.js), never
// the password. Workers' free plan allows 10 ms of CPU per request, too little for a
// slow hash here, so the slow part runs in the browser and the server salts and hashes
// the result. A leaked database still costs 600,000 rounds per password guess.
export const isPasswordKey = (key) => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key);

export async function hashPasswordKey(passwordKey, salt = randomHex(16)) {
  return { salt, hash: await sha256(`${salt}:${passwordKey}`) };
}

export async function safeEqual(a, b) {
  const [x, y] = await Promise.all([sha256(String(a)), sha256(String(b))]);
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(user, passwordKey) {
  if (!user || !isPasswordKey(passwordKey)) return false;
  const { hash } = await hashPasswordKey(passwordKey, user.salt);
  return safeEqual(hash, user.password_hash);
}

export const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  department: user.department,
  permissions: ROLES[user.role] || []
});

// Records the attempt before the password is checked, so parallel guesses all count.
export async function tooManyAttempts(db, request, email) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  const since = now - ATTEMPT_WINDOW_MS;
  const [, , counts] = await db.batch([
    db.prepare('DELETE FROM admin_login_attempts WHERE at < ?').bind(since),
    db.prepare('INSERT INTO admin_login_attempts (ip, email, at) VALUES (?, ?, ?)').bind(ip, email, now),
    db.prepare(`SELECT COALESCE(SUM(ip = ?), 0) AS by_ip, COALESCE(SUM(email = ?), 0) AS by_email
      FROM admin_login_attempts`).bind(ip, email)
  ]);
  const { by_ip: byIp, by_email: byEmail } = counts.results[0];
  return byIp > MAX_ATTEMPTS_PER_IP || byEmail > MAX_ATTEMPTS_PER_EMAIL;
}

export const clearAttempts = (db, request, email) =>
  db.prepare('DELETE FROM admin_login_attempts WHERE ip = ? AND email = ?')
    .bind(request.headers.get('CF-Connecting-IP') || 'unknown', email).run();

const cookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

export const expiredCookie = () => cookie('', 0);

function readToken(request) {
  const match = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`));
  return match ? match[1] : null;
}

export async function startSession(db, userId) {
  const token = randomHex(32);
  await db.batch([
    db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').bind(Date.now()),
    db.prepare('INSERT INTO admin_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .bind(await sha256(token), userId, Date.now() + SESSION_SECONDS * 1000)
  ]);
  return cookie(token, SESSION_SECONDS);
}

export async function endSession(db, request) {
  const token = readToken(request);
  if (token) await db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(await sha256(token)).run();
}

export async function getUser(db, request) {
  const token = readToken(request);
  if (!token) return null;
  return db.prepare(`SELECT u.* FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).bind(await sha256(token), Date.now()).first();
}

// Returns { user } or { response } when the caller is not allowed.
export async function requireUser({ env, request }, permission) {
  if (!env.DB) return { response: fail(503, 'The admin database is not connected yet.') };
  let user = null;
  try {
    user = await getUser(env.DB, request);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
  }
  if (!user) return { response: fail(401, 'Your session has ended. Please sign in again.') };
  if (permission && !publicUser(user).permissions.includes(permission)) {
    return { response: fail(403, 'Your role does not allow this.') };
  }
  return { user };
}
