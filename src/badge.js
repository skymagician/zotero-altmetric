// Only the isolated content browser loads Altmetric's official embed. The
// add-on never evaluates remote scripts or imports remote nodes into Zotero.
const policy = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  'script-src https://embed.altmetric.com https://api.altmetric.com',
  'img-src https://badges.altmetric.com https://cdn.altmetric.com',
  "style-src 'unsafe-inline' https://embed.altmetric.com",
].join('; ');

export function badgePage(refs) {
  const badges = refs.map(({ type, value }, i) => {
    const attr = { doi: 'doi', pmid: 'pmid', arxiv: 'arxiv-id', isbn: 'isbn' }[type];
    const escaped = value
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;');
    return (
      '<div id="work' +
      i +
      '" class="altmetric-embed" data-badge-type="donut" data-badge-details="right" data-' +
      attr +
      '="' +
      escaped +
      '"></div>'
    );
  });
  return (
    '<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
    '<meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '">' +
    badges.join('') +
    '<script src="https://embed.altmetric.com/assets/embed.js"></script>'
  );
}

function parseCount(text) {
  if (!text) return null;
  const n = Number(text.replaceAll(',', '').trim());
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function readBadge(root) {
  if (!root) throw Error('Missing badge container');
  const image = root.querySelector('img[alt]');
  if (!image) {
    if (root.querySelector('a[aria-label*="not available"]')) return { status: 'empty' };
    throw Error('Badge did not load');
  }
  const src = image.getAttribute('src') || '';
  const alt = image.getAttribute('alt');
  const score = parseCount(
    alt.match(/score (?:of )?([\d,]+)/i)?.[1] || src.match(/[?&]score=(\d+)\b/)?.[1]
  );
  if (score === null) throw Error('Missing score');
  const citation = root
    .querySelector('a[href*="citation_id="]')
    ?.getAttribute('href')
    .match(/[?&]citation_id=(\d+)\b/)?.[1];
  const types = src.match(/[?&]types=([a-zA-Z0-9]{1,24})\b/)?.[1];
  const counts = {};
  for (const link of root.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href');
    const tab = href.endsWith('#mendeley-demographics')
      ? 'mendeley'
      : href.match(/[?&]tab=([a-z-]{1,40})(?=[&#]|$)/)?.[1];
    const count = parseCount(link.querySelector('strong')?.textContent);
    if (tab && count !== null) counts[tab] = count;
  }
  for (const name of ['citeulike', 'connotea']) {
    const value = root.querySelector('.tip_' + name)?.textContent.match(/[\d,]+/)?.[0];
    if (parseCount(value) !== null) counts[name] = parseCount(value);
  }
  return { status: 'ok', score, counts, citation, types };
}

// Rebuild the image address from validated numeric and colour fields. Never
// pass a URL from a remote page or disk cache to the privileged document.
export function badgeImage(record) {
  if (!Number.isSafeInteger(record.score) || !/^[a-zA-Z0-9]{1,24}$/.test(record.types || ''))
    return null;
  return 'https://badges.altmetric.com/?size=128&score=' + record.score + '&types=' + record.types;
}

export class BadgeBrowser {
  async load(refs) {
    const { HiddenBrowser } = ChromeUtils.importESModule(
      'chrome://zotero/content/HiddenBrowser.mjs'
    );
    const cookies = Zotero.HTTP.newCookieContext?.();
    const browser = (this.current = new HiddenBrowser({ userContextId: cookies?.id }));
    try {
      const url = 'data:text/html;charset=utf-8,' + encodeURIComponent(badgePage(refs));
      if (!(await browser.load(url))) throw Error('Cannot open badge document');
      const parser = new (Zotero.getMainWindow().DOMParser)();
      const deadline = Date.now() + 15000;
      while (this.current === browser && Date.now() < deadline) {
        const { documentHTML } = await browser.getPageData(['documentHTML'], { timeout: 12000 });
        const doc = parser.parseFromString(documentHTML, 'text/html');
        // The embed briefly shows a grey placeholder while waiting for data.
        if (
          !doc.querySelector('script[src^="https://api.altmetric.com/"]') &&
          refs.every((_, i) => doc.getElementById('work' + i)?.hasAttribute('data-uuid'))
        ) {
          return refs.map((_, i) => {
            try {
              return readBadge(doc.getElementById('work' + i));
            } catch {
              return { status: 'error' };
            }
          });
        }
        await Zotero.Promise.delay(250);
      }
      throw Error('Badge timed out');
    } finally {
      if (browser === this.current) this.close();
      cookies?.dispose();
    }
  }

  close() {
    this.current?.destroy();
    this.current = null;
  }
}
