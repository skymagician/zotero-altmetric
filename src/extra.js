import { identify } from './identifiers.js';

// Use the time of the successful badge response, even for a cache hit.
export function updatedAt(time) {
  const date = new Date(time);
  const two = (n) => String(n).padStart(2, '0');
  const day = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-');
  return day + ' ' + [date.getHours(), date.getMinutes(), date.getSeconds()].map(two).join(':');
}

// Only consume score/date fields. A free-form note such as "Altmetric:
// contact the author" is unrelated to our numeric values.
const scoreField = /^\s*Altmetric\s*[:：]\s*\d*\s*$/i;
const updatedField =
  /^\s*Altmetric\s+Updated\s*[:：]\s*(\d{4}-\d\d-\d\d(?: \d\d:\d\d:\d\d)?)?\s*$/i;
// Only group the summary from Citation Counts Plus. Citation Key is unrelated.
const citationField = /^\s*Citation\s+(?:Count|Source|Updated)\s*[:：]/i;

export function mergeExtra(extra, record) {
  if (
    record?.status !== 'ok' ||
    !Number.isSafeInteger(record.score) ||
    record.score < 0 ||
    !Number.isSafeInteger(record.time) ||
    record.time <= 0 ||
    !Number.isFinite(new Date(record.time).getTime())
  )
    return extra;

  const stamp = updatedAt(record.time);
  const eol = extra.includes('\r\n') ? '\r\n' : '\n';
  const citations = [];
  const other = [];
  for (const line of extra ? extra.split(/\r?\n/) : []) {
    const saved = line.match(updatedField);
    if (!saved && !scoreField.test(line)) {
      if (citationField.test(line)) citations.push(line);
      else other.push(line);
      continue;
    }
    // A sync from another computer may already have saved a newer result.
    if (saved?.[1] && saved[1] > stamp) return extra;
  }
  return [...citations, 'Altmetric: ' + record.score, 'Altmetric Updated: ' + stamp, ...other].join(
    eol
  );
}

// Zotero 11 restores the first visible row after a modify notification, losing
// the pixel offset within that row. Only change how the main list handles our
// own Extra write. Sync, the item pane and other observers still get "modify".
function refreshScoreRow(view, id) {
  const provider = view?.rowProvider;
  if (typeof provider?.notify !== 'function') return;
  const notify = provider.notify;
  const own = Object.hasOwn(provider, 'notify');
  function onNotify(action, type, ids, data) {
    if (
      action === 'modify' &&
      type === 'item' &&
      ids.length === 1 &&
      ids[0] === id &&
      data?.[id]?.altmetricExtra
    ) {
      // ItemTree caches the scroll position just before calling the provider.
      // Leave the actual scroll offset alone, even if the user is still moving.
      if ('_cachedScrollPosition' in view) view._cachedScrollPosition = null;
      const rows = view.collectionTreeRows;
      if (
        rows?.length === 1 &&
        typeof rows[0].isSearchMode === 'function' &&
        !rows[0].isSearchMode() &&
        view.getSortFields?.().includes('extra') === false
      ) {
        // A regular list needs only a row repaint. Searches and sorts that
        // depend on Extra still need Zotero's full membership/order update.
        action = 'refresh';
      }
    }
    return notify.call(this, action, type, ids, data);
  }
  provider.notify = onNotify;
  return () => {
    if (provider.notify !== onNotify) return;
    if (own) provider.notify = notify;
    else delete provider.notify;
  };
}

async function saveExtra(zotero, item) {
  const restore = [];
  try {
    for (const win of zotero.getMainWindows()) {
      const reset = refreshScoreRow(win.ZoteroPane?.itemsView, item.id);
      if (reset) restore.push(reset);
    }
    await item.saveTx({
      skipSelect: true,
      skipDateModifiedUpdate: true,
      notifierData: { altmetricExtra: true },
    });
  } finally {
    for (const reset of restore.reverse()) reset();
  }
}

// Save outside Zotero's render/notifier stack. A render can happen many
// times per item, including as a result of saving Extra itself.
export class ExtraWriter {
  pending = new Map();
  stopped = false;

  constructor(zotero) {
    this.zotero = zotero;
  }

  enqueue(item, ref, record) {
    if (this.stopped || !item?.id || record?.status !== 'ok') return;
    // No database access from renderers. Avoid queuing an older request
    // after the same item has already been refreshed.
    const pending = this.pending.get(item.id);
    if (pending?.key === ref.key && pending.record.time >= record.time) return;
    this.pending.set(item.id, { key: ref.key, record });
    this.schedule();
  }

  schedule(delay = 150) {
    if (this.stopped || this.timer || this.running || !this.pending.size) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.running = this.flush().finally(() => {
        this.running = null;
        this.schedule(250);
      });
    }, delay);
  }

  async flush() {
    for (const [id, job] of [...this.pending]) {
      if (this.stopped || this.zotero.DB.inTransaction()) return;
      // The windowed list clears its direction after 150 ms without scrolling.
      // Keep painting scores while scrolling, but let the next flush do the I/O.
      if (
        this.zotero
          .getMainWindows()
          .some((win) => win.ZoteroPane?.itemsView?._treebox?.scrollDirection)
      )
        return;
      if (this.pending.get(id) !== job) continue;
      this.pending.delete(id);
      try {
        const item = this.zotero.Items.get(id);
        if (
          !item ||
          item.deleted ||
          item.isFeedItem ||
          !item.isEditable() ||
          identify(item)?.key !== job.key
        )
          continue;
        // Re-read immediately before saving so a concurrent edit to Extra survives.
        const before = item.getField('extra') || '';
        const after = mergeExtra(before, job.record);
        if (after === before) continue;
        if (item.hasChanged() || this.editing(id)) {
          this.pending.set(id, job);
          continue;
        }
        item.setField('extra', after);
        try {
          await saveExtra(this.zotero, item);
        } catch (error) {
          if (item.getField('extra') === after) item.setField('extra', before);
          throw error;
        }
      } catch (error) {
        this.zotero.logError(error);
      }
    }
  }

  editing(id) {
    return this.zotero.getMainWindows().some(({ document }) => {
      const editor = document.querySelector('item-box [fieldname="extra"]:focus-within');
      return editor?.closest('item-box')?.item?.id === id;
    });
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.pending.clear();
    await this.running;
  }
}
