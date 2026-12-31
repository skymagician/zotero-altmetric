const hour = 3600000;
const ttl = { ok: 24 * hour, empty: hour / 2, error: hour / 30 };
const maxRecords = 5000;

function valid(record) {
  if (
    !Number.isSafeInteger(record?.time) ||
    record.time > Date.now() ||
    Date.now() - record.time > 7 * 24 * hour
  )
    return false;
  if (record.status === 'empty') return true;
  return (
    record.status === 'ok' &&
    Number.isSafeInteger(record.score) &&
    record.score >= 0 &&
    record.counts &&
    typeof record.counts === 'object' &&
    Object.entries(record.counts).every(
      ([k, v]) => /^[a-z-]{1,40}$/.test(k) && Number.isSafeInteger(v) && v >= 0
    )
  );
}

export class ProfileCache {
  path = PathUtils.join(PathUtils.profileDir, 'zotero-altmetric-v1.json');
  writing = Promise.resolve();

  async read() {
    try {
      if (await IOUtils.exists(this.path)) {
        const data = JSON.parse(await IOUtils.readUTF8(this.path));
        return new Map(
          data.filter(([key, entry]) => typeof key === 'string' && valid(entry)).slice(-maxRecords)
        );
      }
    } catch {
      Zotero.debug('Altmetric: ignoring unreadable cache.');
    }
    return new Map();
  }

  save(records) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(records), 800);
  }

  flush(records) {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
      const payload = JSON.stringify([...records].filter(([, entry]) => valid(entry)));
      this.writing = this.writing
        .then(() => IOUtils.writeUTF8(this.path, payload, { tmpPath: this.path + '.tmp' }))
        .catch(() => Zotero.debug('Altmetric: could not save cache.'));
    }
    return this.writing;
  }
}

// Only renderers schedule work. A sort, a hidden column or a library scan
// can call get() for thousands of items without triggering any requests.
export class Metrics {
  pending = new Map();
  records = new Map();
  next = 0;
  stopped = false;
  busy = false;

  constructor(browser, disk, onUpdate, extra) {
    this.browser = browser;
    this.disk = disk;
    this.onUpdate = onUpdate;
    this.extra = extra;
  }

  async init() {
    this.records = await this.disk.read();
  }

  get(ref) {
    return ref && this.records.get(ref.key);
  }

  needsUpdate(ref) {
    const record = this.get(ref);
    if (!record) return true;
    if (record.failedAt) return Date.now() - record.failedAt > ttl.error;
    return Date.now() - record.time > ttl[record.status];
  }

  request(ref, active, { priority = false, force = false, item } = {}) {
    if (this.stopped) return;
    let job = this.pending.get(ref.key);
    if (!job) {
      if (!force && !this.needsUpdate(ref)) {
        if (item) this.extra?.enqueue(item, ref, this.get(ref));
        return;
      }
      job = { ref, active: [], priority, items: new Set() };
      this.pending.set(ref.key, job);
    }
    // Several displayed items may share one identifier and one request.
    if (item) job.items.add(item);
    job.active.push(active);
    if (priority) job.priority = true;
    this.schedule();
  }

  schedule() {
    if (this.timer || this.busy || this.stopped || !this.pending.size) return;
    this.timer = setTimeout(
      () => {
        this.timer = null;
        this.run().catch((e) => Zotero.logError(e));
      },
      Math.max(180, this.next - Date.now())
    );
  }

  async run() {
    this.busy = true;
    const jobs = [];
    for (const [key, job] of this.pending) {
      if (
        job.active.some((isActive) => {
          // Detached reader windows can leave dead DOM wrappers in a queued job.
          try {
            return isActive();
          } catch {
            return false;
          }
        })
      )
        jobs.push(job);
      else this.pending.delete(key);
    }
    if (!jobs.length) {
      this.busy = false;
      return;
    }
    const batch = jobs.sort((a, b) => Number(b.priority) - Number(a.priority)).slice(0, 5);
    this.next = Date.now() + 2200;
    let results;
    try {
      results = await this.browser.load(batch.map((job) => job.ref));
    } catch {
      results = batch.map(() => ({ status: 'error' }));
    }
    if (this.stopped) return;
    try {
      const time = Date.now();
      for (const [i, { ref, items }] of batch.entries()) {
        this.pending.delete(ref.key);
        const old = this.get(ref);
        const result = results[i];
        this.records.delete(ref.key);
        // Preserve the last good response if a refresh returns a placeholder
        // or the network is unavailable.
        this.records.set(
          ref.key,
          old?.status === 'ok' && result.status !== 'ok'
            ? { ...old, failedAt: time }
            : { ...result, time }
        );
        for (const item of items) this.extra?.enqueue(item, ref, this.get(ref));
      }
      if (results.every((r) => r.status === 'error')) this.next = time + 10000;
      while (this.records.size > maxRecords) this.records.delete(this.records.keys().next().value);
      this.disk.save(this.records);
      this.onUpdate(new Set(batch.map((j) => j.ref.key)));
    } finally {
      this.busy = false;
      this.schedule();
    }
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.browser.close();
    this.pending.clear();
    await Promise.all([this.disk.flush(this.records), this.extra?.stop()]);
  }
}
