// Small fs helpers shared by scripts. OneDrive can hold short-lived locks (EBUSY/EPERM),
// so writes retry with backoff, and unchanged files are not rewritten (no sync churn).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const RETRYABLE = new Set(['EBUSY', 'EPERM', 'EACCES', 'EMFILE']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function readTextIfExists(file) {
  try {
    return await readFile(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/** Write UTF-8 text only when content differs. Returns true if the file was written. */
export async function writeTextIfChanged(file, content, { retries = 4 } = {}) {
  if ((await readTextIfExists(file)) === content) return false;
  await mkdir(path.dirname(file), { recursive: true });
  for (let attempt = 0; ; attempt += 1) {
    try {
      await writeFile(file, content, 'utf8');
      return true;
    } catch (err) {
      if (!RETRYABLE.has(err.code) || attempt >= retries) throw err;
      await sleep(250 * 2 ** attempt);
    }
  }
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

/** Split a Markdown file into { frontmatterText, body }. Throws if no frontmatter block. */
export function splitFrontmatter(source, file = '<input>') {
  const m = FRONTMATTER_RE.exec(source);
  if (!m) throw new Error(`${file}: missing YAML frontmatter block`);
  return { frontmatterText: m[1], body: source.slice(m[0].length) };
}
