export interface Env {
  BUCKET: R2Bucket;
}

const SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const LIVE_CACHE_CONTROL = 'public, max-age=300';
const HISTORY_CACHE_CONTROL = 'public, max-age=60';
const SNAPSHOT_CACHE_CONTROL = 'public, max-age=31536000, immutable';

function applySecurityHeaders(headers: Headers, csp: string): void {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Content-Security-Policy', csp);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

async function servePdf(
  bucket: R2Bucket,
  key: string,
  downloadFilename: string,
  cacheControl: string,
  isHead: boolean
): Promise<Response> {
  const object = isHead ? await bucket.head(key) : await bucket.get(key);
  if (!object) {
    return new Response('Not Found', { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('Content-Type', 'application/pdf');
  headers.set('Content-Disposition', `inline; filename="${downloadFilename}"`);
  headers.set('Cache-Control', cacheControl);
  headers.set('ETag', object.httpEtag);
  headers.set('Content-Length', String(object.size));
  applySecurityHeaders(
    headers,
    "default-src 'none'; frame-ancestors 'self' https://example.com https://www.example.com"
  );

  const body = isHead ? null : (object as R2ObjectBody).body;
  return new Response(body, { status: 200, headers });
}

async function listAllSnapshots(bucket: R2Bucket): Promise<R2Object[]> {
  const objects: R2Object[] = [];
  let cursor: string | undefined;

  do {
    const listed = await bucket.list({ prefix: 'snapshots/', cursor });
    for (const obj of listed.objects) {
      if (obj.key.endsWith('.pdf')) {
        objects.push(obj);
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  objects.sort((a, b) => {
    const diff = b.uploaded.getTime() - a.uploaded.getTime();
    return diff !== 0 ? diff : b.key.localeCompare(a.key);
  });

  return objects;
}

async function handleHistory(url: URL, bucket: R2Bucket, isHead: boolean): Promise<Response> {
  const objects = await listAllSnapshots(bucket);
  const items = objects.map((obj) => {
    const slug = obj.key.slice('snapshots/'.length).replace(/\.pdf$/i, '');
    return {
      slug,
      key: obj.key,
      url: `${url.origin}/${slug}`,
      size: obj.size,
      uploaded: obj.uploaded.toISOString(),
    };
  });

  if (url.searchParams.get('format') === 'json') {
    const headers = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': HISTORY_CACHE_CONTROL,
      'X-Robots-Tag': 'noindex, nofollow',
    });
    applySecurityHeaders(headers, "default-src 'none'; frame-ancestors 'none'");
    return new Response(isHead ? null : JSON.stringify(items, null, 2), { status: 200, headers });
  }

  const rows = items
    .map(
      (item) =>
        `<tr><td><a href="/${escapeHtml(item.slug)}">${escapeHtml(item.slug)}</a></td>` +
        `<td>${escapeHtml(item.uploaded)}</td>` +
        `<td>${escapeHtml(formatBytes(item.size))}</td></tr>`
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Papertrail — Snapshot History</title>
  <style>
    body { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; max-width: 52rem; margin: 2.5rem auto; padding: 0 1rem; color: #111; line-height: 1.5; }
    h1 { font-size: 1.15rem; margin-bottom: 0.5rem; }
    p { margin: 0 0 1.5rem; color: #555; font-size: 0.9rem; }
    a { color: #1f4e79; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid #e5e5e5; }
    th { color: #555; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Papertrail — Snapshot History</h1>
  <p>Live aliases: <a href="/">/</a>, <a href="/cv">/cv</a> (CV) · <a href="/resume">/resume</a> · <a href="/history?format=json">JSON</a></p>
  <table>
    <thead><tr><th>Snapshot</th><th>Uploaded (UTC)</th><th>Size</th></tr></thead>
    <tbody>
      ${rows || '<tr><td colspan="3">No snapshots found.</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;

  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': HISTORY_CACHE_CONTROL,
    'X-Robots-Tag': 'noindex, nofollow',
  });
  applySecurityHeaders(headers, "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
  return new Response(isHead ? null : html, { status: 200, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    }

    const isHead = request.method === 'HEAD';
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === '/' || pathname === '/cv') {
      return servePdf(env.BUCKET, 'latest/cv.pdf', 'Jordan_Avery-CV.pdf', LIVE_CACHE_CONTROL, isHead);
    }

    if (pathname === '/resume') {
      return servePdf(env.BUCKET, 'latest/resume.pdf', 'Jordan_Avery-Resume.pdf', LIVE_CACHE_CONTROL, isHead);
    }

    if (pathname === '/robots.txt') {
      return new Response(isHead ? null : 'User-agent: *\nDisallow: /history\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    if (pathname === '/history') {
      return handleHistory(url, env.BUCKET, isHead);
    }

    const trimmed = pathname.slice(1);
    if (!trimmed || trimmed.includes('/')) {
      return new Response('Not Found', { status: 404 });
    }

    const slug = trimmed.replace(/\.pdf$/i, '');
    if (!SLUG_RE.test(slug) || slug.includes('..')) {
      return new Response('Not Found', { status: 404 });
    }

    return servePdf(env.BUCKET, `snapshots/${slug}.pdf`, `${slug}.pdf`, SNAPSHOT_CACHE_CONTROL, isHead);
  },
};
