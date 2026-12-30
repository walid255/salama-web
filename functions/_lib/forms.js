// Shared helpers for the public form endpoints in functions/api/.
// Email goes out through the Cloudflare Email Sending REST API.

const DEFAULT_API_BASE = 'https://api.cloudflare.com/client/v4';
const SEND_TIMEOUT_MS = 10000;
const MAX_BODY_LENGTH = 20000;
const EMAIL_PATTERN = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\]+$/;

export class FormError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const json = (status, body) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// Wraps an endpoint: reads the JSON body, runs the handler, and turns every failure
// into a JSON error so the page never mistakes it for success.
export async function handleForm({ request, env }, handler) {
  try {
    const origin = request.headers.get('Origin');
    if (origin && origin !== new URL(request.url).origin) {
      throw new FormError(403, 'This form can only be sent from our website.');
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY_LENGTH) {
      throw new FormError(413, 'Your message is too long. Please shorten it and try again.');
    }
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new FormError(400, 'The form could not be read. Please reload the page and try again.');
    }
    // Hidden field that people never see; automated spam tends to fill it in.
    if (data.website) {
      throw new FormError(400, 'The form could not be accepted. Please reload the page and try again.');
    }

    return json(200, { ok: true, ...(await handler(data, env)) });
  } catch (error) {
    if (error instanceof FormError) return json(error.status, { ok: false, error: error.message });
    console.error('Form endpoint failed:', error);
    return json(500, { ok: false, error: 'Nothing was sent because of a problem on our side.' });
  }
}

// Single-line field: trims, removes line breaks, enforces a length.
export function readField(data, key, label, { required = false, max = 200 } = {}) {
  const value = typeof data[key] === 'string' ? data[key].replace(/\s+/g, ' ').trim() : '';
  if (required && !value) throw new FormError(400, `Please fill in: ${label}.`);
  if (value.length > max) throw new FormError(400, `${label} is too long (maximum ${max} characters).`);
  return value;
}

export function readEmail(data) {
  const email = readField(data, 'email', 'Email address', { required: true, max: 254 });
  if (!EMAIL_PATTERN.test(email)) throw new FormError(400, 'Please enter a valid email address.');
  return email;
}

// Resolves only if Cloudflare accepted the message for this inbox.
export async function sendEmail(env, { inbox, replyTo, subject, text }) {
  const missing = ['CLOUDFLARE_ACCOUNT_ID', 'EMAIL_API_TOKEN', 'MAIL_FROM', inbox].filter((key) => !env[key]);
  if (missing.length) {
    console.error('Form email is not configured. Missing:', missing.join(', '));
    throw new FormError(503, 'Nothing was sent because of a problem on our side.');
  }

  const to = env[inbox];
  let status = 0;
  let body = null;
  try {
    const response = await fetch(
      `${env.EMAIL_API_BASE || DEFAULT_API_BASE}/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/email/sending/send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.EMAIL_API_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [to], reply_to: replyTo, subject, text }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS)
      }
    );
    status = response.status;
    body = await response.json();
  } catch (error) {
    console.error('Email request failed:', status, error?.message);
    throw new FormError(502, 'We could not confirm that this was sent.');
  }

  // A 200 can still list the inbox as bounced, so check that it was accepted.
  const accepted = [...(body?.result?.delivered || []), ...(body?.result?.queued || [])];
  if (body?.success !== true || !accepted.length) {
    console.error('Email was not accepted:', status, JSON.stringify(body?.errors || []),
      'bounces:', body?.result?.permanent_bounces?.length || 0);
    throw new FormError(502, 'Nothing was sent because of a problem on our side.');
  }
}
