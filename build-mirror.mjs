import { createHash } from 'node:crypto';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import path from 'node:path';

// The publishing backend remains the single source of truth. Pages receives
// a read-only copy, including all images, so visitors do not need to reach it.
const source = new URL('https://shiguang-publisher-202612.jjboyboy.chatgpt.site/');
const pages = new URL('https://lujunzhang9-lgtm.github.io/shiguang-collection/');
const output = path.resolve(process.env.MIRROR_OUTPUT || '_site');
const files = new Map();
const downloads = new Map();
const maxImageBytes = 20 * 1024 * 1024;

async function get(url, { optional = false } = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'error' });
      if (optional && response.status === 404) return null;
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
      return response;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}

async function readSource(name) {
  const response = await get(new URL(name, source));
  return Buffer.from(await response.arrayBuffer());
}

function localImage(raw) {
  if (!raw) return raw;
  if (typeof raw !== 'string') throw new Error('Unsupported image value');
  const url = new URL(raw, source);
  if (url.origin !== source.origin || url.search || url.hash) {
    throw new Error(`Unsupported image source: ${url.origin}${url.pathname}`);
  }
  let relative;
  if (/^\/assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:png|jpe?g|webp|gif)$/i.test(url.pathname)) {
    relative = url.pathname.slice(1);
  } else if (/^\/media\/[a-f0-9]{40}\.(?:png|jpg|webp)$/i.test(url.pathname)) {
    relative = `assets/imported/${url.pathname.split('/').at(-1)}`;
  } else {
    throw new Error(`Unsupported image path: ${url.pathname}`);
  }
  downloads.set(relative, url);
  return relative;
}

const staticNames = ['index.html', 'app.js', 'styles.css', 'content.json', 'gallery-gesture.js', 'draft-images.js', 'favicon.svg'];
await Promise.all(staticNames.map(async name => files.set(name, await readSource(name))));
// The source host can add a per-request Cloudflare challenge to HTML. It is
// specific to that host and changes on every request, so it must not be copied.
const html = files.get('index.html').toString('utf8').replace(
  /<script\b[^>]*>[\s\S]*?<\/script>/gi,
  script => script.includes('window.__CF$cv$params=') ? '' : script,
);
files.set('index.html', Buffer.from(html));
const css = files.get('styles.css').toString('utf8')
  .replace(/^@import\s+url\(['"]https:\/\/fonts\.googleapis\.com[^\n]*\n/gm, '');
files.set('styles.css', Buffer.from(css));

const weekly = JSON.parse((await readSource('weekly-data.json')).toString('utf8'));
if (!Array.isArray(weekly.issues) || !Array.isArray(weekly.items)) throw new Error('Invalid weekly data');
for (const item of weekly.items) {
  if (item.image) item.image = localImage(item.image);
  if (Array.isArray(item.images)) {
    item.images = item.images.map(image => {
      if (typeof image === 'string') return localImage(image);
      if (image && typeof image === 'object' && image.url) return { ...image, url: localImage(image.url) };
      throw new Error('Unsupported additional image');
    });
  }
}
for (const issue of weekly.issues) {
  for (const key of ['image', 'cover', 'coverImage']) {
    if (issue[key]) issue[key] = localImage(issue[key]);
  }
}
files.set('weekly-data.json', Buffer.from(JSON.stringify(weekly, null, 2) + '\n'));
files.set('.nojekyll', Buffer.alloc(0));

const queue = [...downloads.entries()];
async function downloadImages() {
  while (queue.length) {
    const [name, url] = queue.shift();
    const response = await get(url);
    if (!/^image\/(png|jpeg|webp|gif)(?:;|$)/i.test(response.headers.get('content-type') || '')) {
      throw new Error(`Invalid image response for ${name}`);
    }
    const body = Buffer.from(await response.arrayBuffer());
    if (!body.length || body.length > maxImageBytes) throw new Error(`Image size is invalid for ${name}`);
    files.set(name, body);
  }
}
await Promise.all(Array.from({ length: Math.min(6, queue.length) }, downloadImages));

const checksum = createHash('sha256');
for (const [name, body] of [...files.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  checksum.update(name).update('\0').update(body).update('\0');
}
const digest = checksum.digest('hex');
let previous = null;
try {
  const statusUrl = new URL('mirror-status.json', pages);
  statusUrl.searchParams.set('check', String(Date.now()));
  const response = await get(statusUrl, { optional: true });
  if (response) previous = await response.json();
} catch {
  // If the existing mirror cannot be checked, publish the verified copy.
}
const changed = previous?.digest !== digest;
files.set('mirror-status.json', Buffer.from(JSON.stringify({ version: 1, digest }) + '\n'));
for (const [name, body] of files) {
  const destination = path.join(output, name);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, body);
}
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
console.log(JSON.stringify({ changed, issues: weekly.issues.length, items: weekly.items.length, images: downloads.size, bytes: [...files.values()].reduce((n, file) => n + file.length, 0) }));
