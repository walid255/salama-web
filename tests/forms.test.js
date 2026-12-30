import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as contact } from '../functions/api/contact.js';
import { onRequestPost as newsletter } from '../functions/api/newsletter.js';
import { SAFETY_INQUIRY_TYPE } from '../src/data/formOptions.js';

const env = {
  CLOUDFLARE_ACCOUNT_ID: 'acc',
  EMAIL_API_TOKEN: 'token',
  MAIL_FROM: 'website@example.com',
  CONTACT_INBOX: 'info@example.com',
  SAFETY_INBOX: 'safety@example.com'
};
const entry = {
  name: 'Asha',
  email: 'asha@example.org',
  phone: '+255700000000',
  facilityName: 'Test Hospital',
  cadre: 'Hospital Procurement Officer',
  zone: 'Mwanza (Lake Zone)',
  inquiryType: 'Hospital Account Opening',
  message: 'First line\nSecond line'
};

const realFetch = globalThis.fetch;
const realError = console.error;
let sent;
let reply;
beforeEach(() => {
  sent = [];
  reply = (mail) => Response.json({ success: true, errors: [], result: { delivered: mail.to, queued: [], permanent_bounces: [] } });
  globalThis.fetch = async (url, options) => {
    const mail = JSON.parse(options.body);
    sent.push({ url, options, mail });
    return reply(mail);
  };
  console.error = () => {};
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
});

const post = async (handler, body, { vars = env, headers = {} } = {}) => {
  const request = new Request('https://site.example/api/form', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
  const response = await handler({ request, env: vars });
  return { status: response.status, body: await response.json() };
};
const assertFailed = (result, status) => {
  assert.equal(result.status, status);
  assert.equal(result.body.ok, false);
  assert.ok(result.body.error);
};

test('a general message goes to the contact inbox with every field', async () => {
  const result = await post(contact, entry);
  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://api.cloudflare.com/client/v4/accounts/acc/email/sending/send');
  assert.equal(sent[0].options.headers.Authorization, 'Bearer token');
  const { mail } = sent[0];
  assert.deepEqual(mail.to, ['info@example.com']);
  assert.equal(mail.reply_to, entry.email);
  for (const value of [...Object.values(entry), result.body.reference]) assert.ok(mail.text.includes(value), value);
});

test('a side-effect report goes to the safety inbox', async () => {
  const result = await post(contact, { ...entry, inquiryType: SAFETY_INQUIRY_TYPE });
  assert.equal(result.status, 200);
  assert.deepEqual(sent[0].mail.to, ['safety@example.com']);
  assert.match(sent[0].mail.subject, /URGENT/);
});

test('a side-effect report fails visibly when no safety inbox is set', async () => {
  const vars = { ...env, SAFETY_INBOX: '' };
  assertFailed(await post(contact, { ...entry, inquiryType: SAFETY_INQUIRY_TYPE }, { vars }), 503);
  assert.equal(sent.length, 0);
});

test('a newsletter sign-up is delivered, and needs consent', async () => {
  assertFailed(await post(newsletter, { email: entry.email }), 400);
  assert.equal(sent.length, 0);
  assert.equal((await post(newsletter, { email: entry.email, consent: true })).status, 200);
  assert.deepEqual(sent[0].mail.to, ['info@example.com']);
  assert.ok(sent[0].mail.text.includes(entry.email));
});

test('a queued email counts as accepted', async () => {
  reply = (mail) => Response.json({ success: true, result: { delivered: [], queued: mail.to, permanent_bounces: [] } });
  assert.equal((await post(contact, entry)).status, 200);
});

test('rejected, bounced, unreadable and unreachable sends are all failures', async () => {
  const failures = [
    () => Response.json({ success: false, errors: [{ code: 10208, message: 'x' }], result: null }, { status: 403 }),
    (mail) => Response.json({ success: true, result: { delivered: [], queued: [], permanent_bounces: mail.to } }),
    () => new Response('<html>', { status: 200 }),
    () => { throw new TypeError('network'); }
  ];
  for (const failure of failures) {
    reply = failure;
    assertFailed(await post(contact, entry), 502);
    assertFailed(await post(newsletter, { email: entry.email, consent: true }), 502);
  }
});

test('invalid, spam and cross-site entries are refused without sending', async () => {
  assertFailed(await post(contact, 'not json'), 400);
  assertFailed(await post(contact, { ...entry, email: 'a@b.c, other@example.com' }), 400);
  assertFailed(await post(contact, { ...entry, message: ' ' }), 400);
  assertFailed(await post(contact, { ...entry, inquiryType: 'Something else' }), 400);
  assertFailed(await post(contact, { ...entry, website: 'spam' }), 400);
  assertFailed(await post(contact, { ...entry, message: 'x'.repeat(30000) }), 413);
  assertFailed(await post(contact, entry, { headers: { Origin: 'https://evil.example' } }), 403);
  assert.equal(sent.length, 0);
});
