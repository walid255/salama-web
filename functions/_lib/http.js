export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }
  });
}

export const fail = (status, error) => json({ error }, status);

const MAX_BODY_BYTES = 1_000_000;

// Reads a JSON object from a same-origin request. Returns { body } or { response }.
export async function readJson(request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return { response: fail(403, 'Request must come from this website.') };
  }
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) {
    return { response: fail(415, 'Expected JSON.') };
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return { response: fail(413, 'That is too much content to save at once (limit 1 MB).') };
  }
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return { body };
  } catch {
    // handled below
  }
  return { response: fail(400, 'Invalid JSON.') };
}
