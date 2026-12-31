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
        this.schedule(500);
      });
    }, delay);
  }

  async flush() {
    for (const [id, job] of [...this.pending]) {
      if (this.stopped || this.zotero.DB.inTransaction()) return;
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
          await item.saveTx({ skipSelect: true, skipDateModifiedUpdate: true });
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
