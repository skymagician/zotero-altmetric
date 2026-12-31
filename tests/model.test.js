import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { identify, detailsLink } from '../src/identifiers.js';
import { readBadge, badgeImage, badgePage } from '../src/badge.js';
import { columns, metric, sortKey } from '../src/columns.js';
import { labels } from '../src/labels.js';

const work = (fields, itemType = 'journalArticle') => ({
  isRegularItem: () => true,
  itemType,
  getField: (key) => fields[key] || '',
});
const parse = (html) =>
  readBadge(parseHTML('<div id="work">' + html + '</div>').document.getElementById('work'));

test('structured identifiers take priority and URLs keep meaningful DOI punctuation', () => {
  const ref = identify(
    work({
      DOI: 'https://doi.org/10.1234%2FABC(2018)12%3B1?source=private',
      extra: 'PMID: 23019',
    })
  );
  assert.equal(ref.key, 'doi:10.1234/abc(2018)12;1');
  assert.equal(ref.details, 'https://www.altmetric.com/details.php?doi=10.1234%2FABC(2018)12%3B1');
  assert.equal(
    identify(work({ extra: 'private\nDOI: 10.1093/foo.3221\nother' })).value,
    '10.1093/foo.3221'
  );
  assert.equal(
    identify(work({ url: 'https://publisher.example/doi/abs/10.3333/yes?cookie=x' })).value,
    '10.3333/yes'
  );
});

test('handles native PMID, Extra, URLs, repository arXiv and standalone books', () => {
  assert.equal(identify(work({ PMID: '21018' })).key, 'pmid:21018');
  assert.equal(identify(work({ extra: 'PMID: 17926' })).key, 'pmid:17926');
  assert.equal(identify(work({ url: 'https://pubmed.ncbi.nlm.nih.gov/21323/' })).key, 'pmid:21323');
  assert.equal(
    identify(work({ url: 'https://arxiv.org/pdf/hep-th/9901001v2.pdf' })).key,
    'arxiv:hep-th/9901001'
  );
  assert.equal(
    identify(work({ repository: 'arXiv', archiveID: '2203.10233v4' })).key,
    'arxiv:2203.10233'
  );
  assert.equal(identify(work({ extra: 'arXiv: 2312.12041 [cs.LG]' })).key, 'arxiv:2312.12041');
  assert.equal(identify(work({ ISBN: '978-0-387-84858-7' }, 'book')).key, 'isbn:9780387848587');
  assert.equal(identify(work({ ISBN: '9780387848587' }, 'bookSection')), null);
});

test('irrelevant and unsafe values never become network inputs', () => {
  assert.equal(identify({ isRegularItem: () => false }), null);
  for (const DOI of [
    'no DOI',
    '10.1234/../../path',
    '10.1234/foo" onclick="x',
    'https://doi.org/10.9999/%GG',
    '10.1234/foo?<b>',
  ]) {
    assert.equal(identify(work({ DOI, extra: 'Mention of 10.5555/this in my notes' })), null);
  }
  const html = badgePage([
    identify(work({ DOI: '10.1000/a&b', extra: 'secret', title: 'private' })),
    identify(work({ extra: 'arXiv: 2101.12345' })),
  ]);
  assert.ok(!html.includes('secret') && !html.includes('private'));
  assert.match(html, /data-doi="10.1000\/a&amp;b"/);
  assert.match(html, /data-arxiv-id="2101.12345"/);
  assert.match(html, /default-src 'none'/);
  assert.equal((html.match(/<script/g) || []).length, 1);
});

test('parses only displayed figures and rebuilds safe links', () => {
  const record = parse(
    '<a href="https://www.altmetric.com/details.php?domain=&amp;citation_id=115"><img alt="Article has an altmetric score of 1,201" src="https://badges.altmetric.com/?size=128&amp;score=1201&amp;types=mrrr"></a>' +
      '<a href="https://untrusted.invalid/?tab=news">Picked up by <strong>15</strong> outlets</a>' +
      '<a href="?tab=policy-documents"><strong>6</strong></a>' +
      '<a href="?tab=twitter"><strong>0</strong></a>' +
      '<a href="?tab=bad"><strong>bad</strong></a>' +
      '<a href="#mendeley-demographics"><strong>12,345</strong> readers</a>' +
      '<div class="tip_citeulike">2 readers on CiteULike</div>'
  );
  assert.deepEqual(record, {
    status: 'ok',
    score: 1201,
    citation: '115',
    types: 'mrrr',
    counts: { news: 15, 'policy-documents': 6, twitter: 0, mendeley: 12345, citeulike: 2 },
  });
  const ref = identify(work({ DOI: '10.1038/nature12373' }));
  const prefix = 'https://www.altmetric.com/details.php?citation_id=115';
  assert.equal(detailsLink(ref, record, 'news'), prefix + '&tab=news');
  assert.equal(detailsLink(ref, record, 'mendeley'), prefix + '#mendeley-demographics');
  assert.equal(detailsLink(ref, { citation: 'javascript:x' }), ref.details);
  assert.equal(badgeImage(record), 'https://badges.altmetric.com/?size=128&score=1201&types=mrrr');
  assert.equal(badgeImage({ ...record, types: 'a&redirect=x' }), null);
});

test('distinguishes no data, a zero score and malformed output', () => {
  assert.deepEqual(parse('<a aria-label="Altmetric score and sources not available"></a>'), {
    status: 'empty',
  });
  assert.throws(() => parse('<div>Network error</div>'));
  assert.throws(() => parse('<img alt="Article has no score">'));
  const record = parse('<img alt="Article has an altmetric score of 0">');
  assert.equal(metric(record, 'score'), 0);
  assert.equal(metric(record, 'news'), null);
  assert.equal(metric({ status: 'empty' }, 'score'), null);
  assert.equal(sortKey(record, 'score'), '0000000000000000');
  assert.equal(sortKey({ status: 'error' }, 'score'), '');
  assert.ok(
    sortKey({ ...record, score: 98 }, 'score') < sortKey({ ...record, score: 305 }, 'score')
  );
});

test('column registration and sorting do not start requests', () => {
  const options = columns('test', labels('zh-CN'), {
    get: () => null,
    request() {
      assert.fail('network request');
    },
  });
  assert.equal(options.length, 5);
  for (const col of options) {
    assert.equal(col.hidden, true);
    assert.equal(col.dataProvider(work({ DOI: '10.1234/a' })), '');
  }
});

test('the score column is a resizable icon with a hollow logo and a text label', () => {
  const url = 'data:image/png;base64,AA==';
  const [score, ...sources] = columns('test', labels('zh-CN'), {}, url);
  const { document } = parseHTML(score.htmlLabel);
  const img = document.querySelector('img');
  assert.equal(score.label, 'Altmetric');
  assert.equal(score.dataKey, 'zam-score');
  assert.equal(score.iconPath, url);
  assert.equal(score.width, '32');
  assert.equal(score.minWidth, 26);
  assert.ok(!score.fixedWidth);
  assert.equal(img.getAttribute('src'), url);
  assert.equal(img.alt, score.label);
  assert.equal(img.closest('[title]').title, score.label);
  assert.match(img.style.filter, /grayscale\(1\)/);
  assert.match(img.style.maskImage, /radial-gradient/);
  assert.ok(sources.every((source) => !source.htmlLabel && !source.iconPath));
});

test('all library cells display only numbers and leave unknown counts blank', () => {
  const { document } = parseHTML('<html></html>');
  const item = { id: 1, ...work({ DOI: '10.1038/nature12373' }) };
  const doc = {
    defaultView: { ZoteroPane: { itemsView: { getRow: () => ({ ref: item }) } } },
    createElementNS: document.createElementNS.bind(document),
  };
  let record;
  const options = columns('test', labels('zh-CN'), { get: () => record, request() {} });
  const cells = () =>
    options.map((option) => {
      const cell = option.renderCell(0, option.dataProvider(item), {}, false, doc);
      assert.equal(cell.childElementCount, 0);
      return cell.textContent;
    });
  for (record of [undefined, { status: 'empty' }, { status: 'error' }]) {
    assert.deepEqual(cells(), ['', '', '', '', '']);
  }
  record = { status: 'ok', score: 239, counts: { news: 16, twitter: 0, mendeley: 1616 } };
  assert.deepEqual(cells(), ['239', '16', '', '0', '1616']);
  record.score = 0;
  assert.equal(cells()[0], '0');
});
