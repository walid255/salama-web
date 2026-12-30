import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { INITIAL_PRODUCTS } from '../src/data/initialData.js';
import * as publicContent from '../functions/api/content.js';
import * as session from '../functions/api/admin/session.js';
import * as setup from '../functions/api/admin/setup.js';
import * as content from '../functions/api/admin/content.js';
import * as users from '../functions/api/admin/users.js';
import * as password from '../functions/api/admin/password.js';

const ORIGIN = 'https://site.test';
const SETUP_KEY = 'a-long-setup-key-for-tests';
const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);

// The part of D1's API the functions use, on Node's built-in SQLite.
function fakeD1() {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql, args = []) => {
    const execute = () => {
      const statement = db.prepare(sql);
      if (/^\s*SELECT/i.test(sql)) return { results: statement.all(...args), meta: {} };
      return { results: [], meta: { changes: Number(statement.run(...args).changes) } };
    };
    return {
      bind: (...values) => prepare(sql, values),
      execute,
      run: async () => execute(),
      all: async () => execute(),
      first: async () => execute().results[0] ?? null
    };
  };
  const batch = async (statements) => {
    db.exec('BEGIN');
    try {
      const results = statements.map((statement) => statement.execute());
      db.exec('COMMIT');
      return results;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  return { prepare, batch };
}

function site(overrides = {}) {
  const env = { DB: fakeD1(), ADMIN_SETUP_KEY: SETUP_KEY, ...overrides };
  return async (module, method, body, { cookie, origin = ORIGIN } = {}) => {
    const headers = { 'Content-Type': 'application/json', Origin: origin };
    if (cookie) headers.Cookie = cookie;
    const request = new Request(`${ORIGIN}/api`, {
      method, headers, body: method === 'GET' ? undefined : JSON.stringify(body || {})
    });
    const handler = module[`onRequest${method[0]}${method.slice(1).toLowerCase()}`];
    const response = await handler({ env, request });
    return {
      status: response.status,
      body: await response.json(),
      setCookie: response.headers.get('Set-Cookie'),
      cookie: response.headers.get('Set-Cookie')?.split(';')[0]
    };
  };
}

const owner = { setupKey: SETUP_KEY, name: 'Owner', email: 'Owner@Example.com', passwordKey: KEY_A };

async function readySite() {
  const call = site();
  const { cookie } = await call(setup, 'POST', owner);
  return { call, cookie };
}

async function addStaff(call, cookie, role) {
  const email = `${role.split(' ')[0].toLowerCase()}@example.com`;
  assert.equal((await call(users, 'POST', { name: role, email, role, passwordKey: KEY_B }, { cookie })).status, 200);
  return (await call(session, 'POST', { email, passwordKey: KEY_B })).cookie;
}

const change = (value, baseVersion = 0) => ({ changes: { products: { value, baseVersion } } });

test('without a database the API says so instead of crashing', async () => {
  const call = site({ DB: undefined });
  assert.equal((await call(publicContent, 'GET')).status, 503);
  assert.equal((await call(session, 'GET')).status, 503);
});

test('first admin needs the setup key and can only be created once', async () => {
  const call = site();
  assert.equal((await call(session, 'GET')).body.needsSetup, true);
  assert.equal((await call(setup, 'POST', { ...owner, setupKey: 'wrong' })).status, 403);
  const created = await call(setup, 'POST', owner);
  assert.equal(created.status, 201);
  assert.match(created.setCookie, /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await call(setup, 'POST', { ...owner, email: 'other@example.com' })).status, 409);
  assert.equal((await call(session, 'GET')).body.needsSetup, false);
});

test('setup is off without a long setup key', async () => {
  const call = site({ ADMIN_SETUP_KEY: 'short' });
  assert.equal((await call(setup, 'POST', { ...owner, setupKey: 'short' })).status, 503);
});

test('sign-in checks the password and sign-out ends the session', async () => {
  const { call } = await readySite();
  assert.equal((await call(session, 'POST', { email: 'owner@example.com', passwordKey: KEY_B })).status, 401);
  assert.equal((await call(session, 'POST', { email: 'nobody@example.com', passwordKey: KEY_A })).status, 401);
  const signedIn = await call(session, 'POST', { email: 'owner@example.com', passwordKey: KEY_A });
  assert.equal(signedIn.status, 200);
  assert.equal(JSON.stringify(signedIn.body).includes('hash'), false);
  const { cookie } = signedIn;
  assert.equal((await call(session, 'GET', null, { cookie })).body.user.email, 'owner@example.com');
  await call(session, 'DELETE', {}, { cookie });
  assert.equal((await call(session, 'GET', null, { cookie })).body.user, null);
});

test('repeated wrong passwords are blocked', async () => {
  const { call } = await readySite();
  let last;
  for (let i = 0; i < 21; i += 1) last = await call(session, 'POST', { email: 'owner@example.com', passwordKey: KEY_B });
  assert.equal(last.status, 429);
});

test('a published edit reaches a visitor who is not signed in', async () => {
  const { call, cookie } = await readySite();
  const edited = INITIAL_PRODUCTS.map((p, i) => (i ? p : { ...p, name: 'Edited' }));
  assert.equal((await call(content, 'PUT', change(edited), { cookie })).status, 200);
  const { body } = await call(publicContent, 'GET');
  assert.equal(body.content.products.value[0].name, 'Edited');
  assert.equal(body.content.faqs.value, null);
});

test('publishing is refused without a session, from another site, or without permission', async () => {
  const { call, cookie } = await readySite();
  assert.equal((await call(content, 'PUT', change(INITIAL_PRODUCTS))).status, 401);
  assert.equal((await call(content, 'PUT', change(INITIAL_PRODUCTS), { cookie, origin: 'https://evil.test' })).status, 403);
  const reviewer = await addStaff(call, cookie, 'Medical Reviewer');
  assert.equal((await call(content, 'PUT', change(INITIAL_PRODUCTS), { cookie: reviewer })).status, 403);
  assert.equal((await call(publicContent, 'GET')).body.content.products.value, null);
});

test('editors can edit but not delete, reset or manage accounts', async () => {
  const { call, cookie } = await readySite();
  const editor = await addStaff(call, cookie, 'Content Editor');
  assert.equal((await call(content, 'PUT', change(INITIAL_PRODUCTS.slice(1)), { cookie: editor })).status, 403);
  assert.equal((await call(content, 'PUT', change(INITIAL_PRODUCTS), { cookie: editor })).status, 200);
  assert.equal((await call(content, 'PUT', change(INITIAL_PRODUCTS.slice(1), 1), { cookie: editor })).status, 403);
  assert.equal((await call(content, 'DELETE', {}, { cookie: editor })).status, 403);
  assert.equal((await call(users, 'GET', null, { cookie: editor })).status, 403);
  assert.equal((await call(content, 'PUT', change(INITIAL_PRODUCTS.slice(1), 1), { cookie })).status, 200);
});

test('publishing over someone else\'s newer version is a conflict', async () => {
  const { call, cookie } = await readySite();
  assert.equal((await call(content, 'PUT', change(INITIAL_PRODUCTS), { cookie })).status, 200);
  assert.equal((await call(content, 'PUT', change([]), { cookie })).status, 409);
  const racing = await Promise.all([1, 2].map(() => call(content, 'PUT', change(INITIAL_PRODUCTS, 1), { cookie })));
  assert.deepEqual(racing.map((r) => r.status).sort(), [200, 409]);
});

test('an API token inside old page content is never stored', async () => {
  const { call, cookie } = await readySite();
  const value = { hero: { headline: 'Hi' }, cloudflare: { apiToken: 'secret-token' } };
  await call(content, 'PUT', { changes: { siteContent: { value, baseVersion: 0 } } }, { cookie });
  assert.equal(JSON.stringify((await call(publicContent, 'GET')).body).includes('secret-token'), false);
});

test('changing a password or removing an account ends its sessions', async () => {
  const { call, cookie } = await readySite();
  const editor = await addStaff(call, cookie, 'Content Editor');
  assert.equal((await call(password, 'POST', { currentKey: KEY_A, newKey: KEY_A }, { cookie: editor })).status, 403);
  const changed = await call(password, 'POST', { currentKey: KEY_B, newKey: KEY_A }, { cookie: editor });
  assert.equal(changed.status, 200);
  assert.equal((await call(session, 'GET', null, { cookie: editor })).body.user, null);

  const me = (await call(session, 'GET', null, { cookie: changed.cookie })).body.user;
  await call(users, 'DELETE', { id: me.id }, { cookie });
  assert.equal((await call(session, 'GET', null, { cookie: changed.cookie })).body.user, null);
  const own = (await call(session, 'GET', null, { cookie })).body.user;
  assert.equal((await call(users, 'DELETE', { id: own.id }, { cookie })).status, 400);
});
