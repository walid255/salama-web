import { isMissingTable } from './schema.js';

export const CONTENT_KEYS = ['siteContent', 'products', 'zones', 'faqs'];
const VERSIONS_TO_KEEP = 20;

// { products: { version, value }, ... }. A null value means "use the built-in defaults".
export async function readContent(db) {
  const content = Object.fromEntries(CONTENT_KEYS.map((key) => [key, { version: 0, value: null }]));
  try {
    const { results } = await db.prepare(`SELECT c.key, c.version, c.value FROM site_content c
      JOIN (SELECT key, MAX(version) AS version FROM site_content GROUP BY key) latest
        ON latest.key = c.key AND latest.version = c.version`).all();
    for (const row of results) {
      if (content[row.key]) {
        content[row.key] = { version: row.version, value: row.value === null ? null : JSON.parse(row.value) };
      }
    }
  } catch (error) {
    if (!isMissingTable(error)) throw error;
  }
  return content;
}

export function invalidReason(key, value) {
  if (key === 'siteContent') {
    return value && typeof value === 'object' && !Array.isArray(value) ? null : 'Page content is not valid.';
  }
  if (!Array.isArray(value)) return `The ${key} list is not valid.`;
  const ids = value.map((item) => item?.id);
  if (ids.some((id) => typeof id !== 'string' || !id)) return `Every entry in ${key} needs an id.`;
  if (new Set(ids).size !== ids.length) return `Two entries in ${key} share the same id.`;
  return null;
}

// changes: [{ key, value, baseVersion }]. All are published together or not at all.
// Returns false when someone else published first.
export async function writeContent(db, changes, userEmail) {
  const now = Date.now();
  try {
    await db.batch(changes.flatMap(({ key, value, baseVersion }) => [
      db.prepare('INSERT INTO site_content (key, version, value, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)')
        .bind(key, baseVersion + 1, value === null ? null : JSON.stringify(value), now, userEmail),
      db.prepare('DELETE FROM site_content WHERE key = ? AND version <= ?')
        .bind(key, baseVersion + 1 - VERSIONS_TO_KEEP)
    ]));
    return true;
  } catch (error) {
    if (/UNIQUE constraint/i.test(String(error?.message || error))) return false;
    throw error;
  }
}
