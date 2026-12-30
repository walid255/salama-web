async function request(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body || {})
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  // Without the backend (for example under `npm run dev`) /api returns the HTML page.
  const data = await response.json().catch(() => null);
  if (!data) throw new Error('The admin server is not available on this address.');
  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export const MIN_PASSWORD_LENGTH = 12;

// Turns a password into the key the server checks. The slow hashing runs here because
// Cloudflare's free plan allows only 10 ms of CPU per request. Changing the salt or the
// number of rounds makes every existing password stop working.
export async function derivePasswordKey(email, password) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey('raw', encoder.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    hash: 'SHA-256',
    salt: encoder.encode(`salama-cms:${email.trim().toLowerCase()}`),
    iterations: 600000
  }, material, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const api = {
  getContent: () => request('content'),
  getSession: () => request('admin/session'),
  signIn: async (email, password) =>
    request('admin/session', { method: 'POST', body: { email, passwordKey: await derivePasswordKey(email, password) } }),
  signOut: () => request('admin/session', { method: 'DELETE' }),
  setUp: async ({ setupKey, name, email, password }) =>
    request('admin/setup', { method: 'POST', body: { setupKey, name, email, passwordKey: await derivePasswordKey(email, password) } }),
  publish: (changes) => request('admin/content', { method: 'PUT', body: { changes } }),
  resetContent: () => request('admin/content', { method: 'DELETE' }),
  purgeCache: (body) => request('admin/purge', { method: 'POST', body }),
  listUsers: () => request('admin/users'),
  addUser: async ({ name, email, role, department, password }) =>
    request('admin/users', { method: 'POST', body: { name, email, role, department, passwordKey: await derivePasswordKey(email, password) } }),
  removeUser: (id) => request('admin/users', { method: 'DELETE', body: { id } }),
  changePassword: async (email, currentPassword, newPassword) =>
    request('admin/password', {
      method: 'POST',
      body: {
        currentKey: await derivePasswordKey(email, currentPassword),
        newKey: await derivePasswordKey(email, newPassword)
      }
    })
};
