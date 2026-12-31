import test from 'node:test';
import assert from 'node:assert/strict';
import { ExtraWriter, mergeExtra, updatedAt } from '../src/extra.js';
import { identify } from '../src/identifiers.js';
import { Metrics } from '../src/metrics.js';

const time = new Date(2026, 0, 4, 9, 8, 7).getTime();
const result = { status: 'ok', score: 0, counts: {}, time };
const pair = 'Altmetric: 0\nAltmetric Updated: 2026-01-04 09:08:07';

test('Extra uses the panel timestamp, keeps zero, and replaces only its two values', () => {
  assert.equal(updatedAt(time), '2026-01-04 09:08:07');
  assert.equal(mergeExtra('', result), pair);
  const before = [
    'Citation Count: 321',
    'altmetric： 7',
    'DOI: 10.1234/a',
    'Altmetric Updated: 2025-03-03',
    'Altmetric: 8',
    'Altmetric URL: example',
    '',
    'Altmetric: ask about coverage',
    'My note',
  ].join('\r\n');
  const expected = [
    'Citation Count: 321',
    ...pair.split('\n'),
    'DOI: 10.1234/a',
    'Altmetric URL: example',
    '',
    'Altmetric: ask about coverage',
    'My note',
  ].join('\r\n');
  assert.equal(mergeExtra(before, result), expected);
  assert.equal(mergeExtra(expected, result), expected);
  assert.equal(mergeExtra(pair, { ...result, score: 6, time: time - 1000 }), pair);
  assert.equal(mergeExtra(pair, { ...result, failedAt: time + 5000 }), pair);
  assert.equal(mergeExtra(pair, { ...result, time: time + 1000 }), pair.replace('08:07', '08:08'));
});

test('group citation counts, then both Altmetric lines, then all other lines in their original order', () => {
  const citations = [
    'Citation Count: 12',
    'citation source： Crossref',
    'Citation Updated: 2025-10-04',
  ];
  const other = [
    'Citation Key: Example',
    'Author: A',
    'Author: B',
    '',
    'Note about Citation Count: 2',
    '',
  ];
  const before = [
    other[0],
    citations[0],
    other[1],
    ...pair.split('\n'),
    ...citations.slice(1),
    ...other.slice(2),
  ].join('\r\n');
  const expected = [...citations, ...pair.split('\n'), ...other].join('\r\n');
  assert.equal(mergeExtra(before, result), expected);
  assert.equal(mergeExtra(expected, result), expected);
  assert.equal(mergeExtra(before, { ...result, time: time - 1000 }), before);
});

test('move an existing pair on a cache hit, with partial or missing citation data', () => {
  const rest = 'Original Date: 1995\nCitation Key: Example\nPersonal note';
  for (const prefix of ['', 'Citation Count: 0\n', 'Citation Count: 8\nCitation Source: CNKI\n']) {
    const expected = prefix + pair + '\n' + rest;
    assert.equal(mergeExtra(prefix + rest, result), expected);
    assert.equal(mergeExtra(prefix + rest + '\n' + pair, result), expected);
    assert.equal(mergeExtra(expected, result), expected);
  }
});

test('missing, failed or invalid data cannot add zeroes or overwrite a good score', () => {
  for (const value of [
    undefined,
    { status: 'error' },
    { status: 'empty' },
    { ...result, score: null },
    { ...result, score: -1 },
    { ...result, time: NaN },
  ]) {
    assert.equal(mergeExtra('Citation Count: 9', value), 'Citation Count: 9');
    assert.equal(mergeExtra(pair, value), pair);
  }
});

function setup(t, windows = []) {
  const saves = [],
    errors = [],
    items = new Map();
  let busy = false;
  const writer = new ExtraWriter({
    Items: items,
    DB: { inTransaction: () => busy },
    getMainWindows: () => windows,
    logError: (e) => errors.push(e),
  });
  writer.schedule = () => {};
  t.after(() => writer.stop());
  const make = (changes = {}) => {
    const fields = { DOI: '10.1234/article', extra: 'Private note' };
    const item = {
      id: items.size + 1,
      isRegularItem: () => true,
      isEditable: () => true,
      hasChanged: () => false,
      getField: (k) => fields[k] || '',
      setField: (k, v) => {
        fields[k] = v;
      },
      saveTx: async (options) => {
        saves.push({ id: item.id, options });
      },
      ...changes,
    };
    items.set(item.id, item);
    return item;
  };
  return {
    make,
    writer,
    errors,
    saves,
    setBusy: (v) => {
      busy = v;
    },
  };
}

test('writes are serialized, idempotent and merge with the most recent user edits', async (t) => {
  const { make, writer, saves, setBusy } = setup(t);
  const item = make();
  const ref = identify(item);
  writer.enqueue(item, ref, result);
  writer.enqueue(item, ref, { ...result, score: 128, time: time + 1000 });
  writer.enqueue(item, ref, result);
  setBusy(true);
  await writer.flush();
  setBusy(false);
  item.hasChanged = () => true;
  await writer.flush();
  assert.equal(saves.length, 0);
  item.setField('extra', 'Private note\nCitation Count: 12');
  item.hasChanged = () => false;
  await writer.flush();
  assert.equal(
    item.getField('extra'),
    'Citation Count: 12\nAltmetric: 128\nAltmetric Updated: 2026-01-04 09:08:08\nPrivate note'
  );
  writer.enqueue(item, ref, { ...result, score: 128, time: time + 1000 });
  await writer.flush();
  assert.deepEqual(saves, [
    {
      id: item.id,
      options: {
        skipSelect: true,
        skipDateModifiedUpdate: true,
        notifierData: { altmetricExtra: true },
      },
    },
  ]);
});

function mainWindow(view) {
  return { ZoteroPane: { itemsView: view }, document: { querySelector: () => null } };
}

test('wait for scrolling to stop and retain all pending writes', async (t) => {
  const box = { scrollDirection: 1 };
  const { make, writer, saves } = setup(t, [mainWindow({ _treebox: box })]);
  for (const item of [make(), make()]) writer.enqueue(item, identify(item), result);
  for (const direction of [1, -1]) {
    box.scrollDirection = direction;
    await writer.flush();
    assert.equal(saves.length, 0);
    assert.equal(writer.pending.size, 2);
  }
  box.scrollDirection = 0;
  await writer.flush();
  assert.equal(saves.length, 2);
});

test('only the matching Extra notification uses a row refresh and all views are restored', async (t) => {
  const events = [];
  const base = {
    notify(action, type, ids, data) {
      events.push([this, action, type, ids, data]);
    },
  };
  const views = ['library', 'search', 'extra'].map((mode) => ({
    rowProvider: Object.create(base),
    collectionTreeRows: [{ isSearchMode: () => mode === 'search' || undefined }],
    getSortFields: () => ['title', mode],
    _cachedScrollPosition: { id: 42 },
  }));
  const { make, writer, errors } = setup(t, views.map(mainWindow));
  const unexpected = [];
  const item = make({
    async saveTx({ notifierData }) {
      for (const view of views) {
        const provider = view.rowProvider;
        const data = { [item.id]: notifierData };
        provider.notify('modify', 'item', [item.id], {});
        provider.notify('modify', 'item', [item.id, 99], data);
        provider.notify('modify', 'item', [99], { 99: notifierData });
        provider.notify('modify', 'collection', [item.id], data);
        unexpected.push(...events.splice(0).filter((entry) => entry[1] !== 'modify'));
        assert.equal(view._cachedScrollPosition.id, 42);
        provider.notify('modify', 'item', [item.id], data);
        const [receiver, action, type, ids, extra] = events.shift();
        assert.equal(receiver, provider);
        assert.equal(action, view === views[0] ? 'refresh' : 'modify');
        assert.equal(type, 'item');
        assert.deepEqual(ids, [item.id]);
        assert.equal(extra, data);
        assert.equal(view._cachedScrollPosition, null);
      }
    },
  });
  writer.enqueue(item, identify(item), result);
  await writer.flush();
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  for (const view of views) assert.equal(Object.hasOwn(view.rowProvider, 'notify'), false);
});

test('failed writes restore the original notification handler', async (t) => {
  const original = () => {};
  const view = { rowProvider: { notify: original } };
  const { make, writer, errors } = setup(t, [mainWindow(view)]);
  const item = make({
    async saveTx() {
      assert.notEqual(view.rowProvider.notify, original);
      throw Error('save failed');
    },
  });
  writer.enqueue(item, identify(item), result);
  await writer.flush();
  assert.equal(errors[0].message, 'save failed');
  assert.equal(view.rowProvider.notify, original);
  assert.equal(item.getField('extra'), 'Private note');
});

test('skip read-only, deleted, feed and changed identifiers, and roll back a failed save', async (t) => {
  const { make, writer, saves, errors } = setup(t);
  const changed = make();
  const failed = make({
    saveTx: async () => {
      throw Error('save failed');
    },
  });
  for (const item of [
    make({ deleted: true }),
    make({ isFeedItem: true }),
    make({ isEditable: () => false }),
    changed,
    failed,
  ]) {
    writer.enqueue(item, identify(item), result);
  }
  changed.setField('DOI', '10.1234/other');
  await writer.flush();
  assert.equal(saves.length, 0);
  assert.equal(errors.length, 1);
  assert.equal(changed.getField('extra'), 'Private note');
  assert.equal(failed.getField('extra'), 'Private note');
});

test('a shared lookup writes both items, cache hits keep time, pure reads do not write', async (t) => {
  const { make, writer, saves } = setup(t);
  const a = make(),
    b = make(),
    c = make(),
    d = make();
  const ref = identify(a);
  let calls = 0;
  const store = new Metrics(
    {
      load: async () => {
        calls++;
        return [calls === 1 ? { status: 'ok', score: 53, counts: {} } : { status: 'error' }];
      },
      close() {},
    },
    { save() {}, flush() {} },
    () => {},
    writer
  );
  store.schedule = () => {};
  t.after(() => store.stop());
  for (const item of [a, a, b]) store.request(ref, () => true, { item });
  await store.run();
  await writer.flush();
  assert.equal(calls, 1);
  assert.equal(saves.length, 2);
  store.request(ref, () => true, { item: c });
  store.get(identify(d));
  store.request(ref, () => true);
  await writer.flush();
  assert.equal(saves.length, 3);
  assert.equal(a.getField('extra'), c.getField('extra'));
  assert.equal(d.getField('extra'), 'Private note');
  store.request(ref, () => true, { item: a, force: true });
  await store.run();
  await writer.flush();
  assert.equal(calls, 2);
  assert.equal(saves.length, 3);
});
