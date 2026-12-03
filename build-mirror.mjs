import { createHash } from 'node:crypto';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import path from 'node:path';

// The publishing backend remains the source of truth. Existing weekly images
// are served from the owner's DeepStorage account; new, unmapped images keep
// the existing Pages fallback until they have been uploaded there as well.
const source = new URL('https://shiguang-publisher-202612.jjboyboy.chatgpt.site/');
const pages = new URL('https://lujunzhang9-lgtm.github.io/shiguang-collection/');
const output = path.resolve(process.env.MIRROR_OUTPUT || '_site');
const files = new Map();
const downloads = new Map();
const cloudImages = new Set();
const maxImageBytes = 20 * 1024 * 1024;
const deepStorageIds = new Map(`
week-01/01.png b48c0299c05660b7a3e4a7b444434de9
week-01/02.jpg a7ed1db5d587c1327c9c69d2f923898e
week-01/03.webp 79ecf38bbbd1fac939f4dcc50c702852
week-01/04.jpg 954ae5ab9055918d7752172ab2b3bb81
week-01/05.jpg 9843b0f7f550e68edfde3e51c9c5a590
week-01/06.jpg 5ab86a8f38d1c68c08affff9203ddb7c
week-01/07.jpg 1c1827de529fcf8ab90033904068a407
week-01/08.jpg e623d23d81a68fdb62c6304be1611c71
week-01/09.jpg d7caa913d5f298e20222f938aa19fc64
week-01/10.jpg 823864663d46bc8d978fb825557b85b8
week-01/11.jpg 68585726b84c896f20e5f843cbde80bc
week-01/12.webp 952b36e0842cec0a0ea408af38ec5fcb
week-01/13.jpg 54ef2bc5bf781df1e21869da6b983e49
week-01/14.jpg 06f2c4ab239c80fb228c5d27a07e5788
week-01/15.jpg 3b1906676787b3ba796966c702fdc3a6
week-01/16.jpg 341cd80aa2a7274f33002921a586ec1b
week-01/17.jpg edfb5589cd61711c4cb1dd0f564015cf
week-01/18.webp d8c78bfdabd384a007b1f14a1f4e1327
imported/2072d67dfecc0a73aaeeb00390e7624a8dd358fe.webp 89ff1e91e0ae745c8c5d5076ffd560a0
imported/8e88d7d1ef913cbbe30cac45aaddc76672745b87.webp d49f9805e6bfce712b65bc08133757ef
imported/c6faf2a093770816d237e1973bdc12030cb41f25.webp ae8a16849e725ec7c9b1ac753efb54a0
imported/31dfe8d3afa51249b383a951ebcadb1282df3298.webp ae5862204b8c8507ca6193cf42ea004e
imported/f661d6b5681e0c428efae485be6fe72b608b2ad7.jpg 702f5ad7d25e3da8955a023416b01782
imported/fe74a3e4dd7603b39d014d29daf8759c6d8e29f3.jpg 1ff6d78f0589d0e5524a74664e34b5a9
imported/f75d32086114e2a42ec18f2683a18824a4e759a4.jpg b0f4bb813a5d5d2e17f42fd0d73123f4
imported/76b098212c3978ccacf1d0821331f91d9a37e6de.jpg e75dbcc8989ef056a5c64c00cd9a2af3
imported/3421bfe8644938493c17ed1856c29762a89ada85.jpg 7b33170d78a18c84cfa13f2ebcf0a805
imported/426b7b4e360d1cf8e3e480e01f7edc068aa16e6d.jpg 81f1edec11efed37d46a70695e33ed0c
imported/bec28dd6439c43b5b609ec45e4dbf7b0dfc88d13.jpg ba0517997334d40a7bdd06ac1f290b95
imported/ed9348ed4aea67e58de1d0357e5155a12c9f7039.jpg 3e3cb4b17b75a3ff3e46900771100fd7
imported/ac0318eced6e7bc4b97563b25a0266ae5e7b9085.jpg 2e9b3a9f9309f9a3157fca09f7916700
imported/aa1030cd34bedb083ac20bf0a13c7615ce97d1f8.jpg 85db57797310f78ba54a30ecc67bb246
imported/0cd2278cd89fd34799acf66bd2057b6bc25ecef5.jpg 4f87b872bd195cf0168170084340c733
imported/a4f7898c93c436c27603227408f2243d6fc4c217.jpg e7c8f77e9a12c370d8b02240157bd08a
imported/bc117512c8897d86452046da0b24a05f85244707.webp 7cf698b05b1bc1fc50426f376470015b
imported/a18c72070784e3a0e87ca9c115e0149cf2d4ef29.webp 895f4115380f80adc60b53b76c431a60
imported/017df68575349d3d888dd47d6529859a972cf88f.webp 6deaa5c3e7959d02b8f0a419decb2ea4
imported/a037196a246d2a279a476ddb8f9c79b8343c748b.webp 51c71578e00d9964164a6180684b844d
imported/d19be2657e3b41cb7ccd1a04a0ab0191da77e717.jpg bdf54e2c994ac5dddff00ef2d84ff3e5
imported/d58cef694c14ce91453c061c3464ce116daef959.jpg 049d15ed1d9ec9ca7bae8f64b8fba8c4
imported/ec4888f88fefee65826d278298745d130c2bafb6.jpg e156178166d424d5e81d626a76273f7a
imported/2ee93d3a54378de7d2455485ea22344ad26a6cdc.jpg 0b097394098971c370a6b39d4ffaf0c8
imported/1d598bcf83550665c153fa8091def1c81d154ee1.jpg 85e4869db5dbf34c054052d56eb46f3e
imported/368e89133d3c02291c57bb2cac392d8ebdf9635a.jpg 59bedf25039193068f6a30e60f023712
imported/f1d3f86cff298c75738b624a53a15b2e9b3351e9.jpg e7f9934d01423546842ee3ef6648a72c
imported/ec43c2d8f10eb3fef4cea80cc21f89050fffc840.jpg 96a90d401e9c2acefcecaf72c0c146e1
`.trim().split('\n').map(line => line.trim().split(' ')));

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
  // Images that the owner has already uploaded to DeepStorage can be used
  // directly when publishing a later issue.
  if (url.origin === 'https://share.deepstorage.dev' && !url.username && !url.password && /^\/[a-f0-9]{32}\//i.test(url.pathname)) {
    url.searchParams.set('disposition', 'inline');
    cloudImages.add(url.href);
    return url.href;
  }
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
  const deepStorageId = deepStorageIds.get(relative.replace(/^assets\//, ''));
  if (deepStorageId) {
    // Preserve the old path in the URL fragment for the site's crop rules.
    // DeepStorage currently returns 404 for these WebP files, so their
    // lossless PNG versions are served while the original files stay there.
    const name = path.basename(relative) + (relative.endsWith('.webp') ? '.png' : '');
    const cloudUrl = `https://share.deepstorage.dev/${deepStorageId}/${encodeURIComponent(name)}?disposition=inline#${relative}`;
    cloudImages.add(cloudUrl);
    return cloudUrl;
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
console.log(JSON.stringify({ changed, issues: weekly.issues.length, items: weekly.items.length, images: downloads.size + cloudImages.size, cloudImages: cloudImages.size, copiedImages: downloads.size, bytes: [...files.values()].reduce((n, file) => n + file.length, 0) }));
