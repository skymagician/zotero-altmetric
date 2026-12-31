import { BadgeBrowser } from './badge.js';
import { ProfileCache, Metrics } from './metrics.js';
import { labels } from './labels.js';
import { paneController } from './pane.js';
import { columns, updateRows } from './columns.js';
import logo from '../icons/altmetric.png';

let metrics, pane, sectionID, observer;
const keys = [];

export function localize(window) {
  window.MozXULElement.insertFTLIfNeeded('zotero-altmetric.ftl');
}

export async function start({ id, rootURI }) {
  const ui = labels(Zotero.locale);
  for (const win of Zotero.getMainWindows()) localize(win);
  metrics = new Metrics(new BadgeBrowser(), new ProfileCache(), (updated) => {
    pane.update(updated);
    updateRows(updated);
  });
  await metrics.init();
  pane = paneController(ui, metrics);
  try {
    sectionID = Zotero.ItemPaneManager.registerSection(pane.options(id, rootURI));
    if (!sectionID) throw Error('Cannot register Altmetric section');
    observer = Zotero.Notifier.registerObserver(pane, ['item'], 'zotero-altmetric');
    for (const option of columns(id, ui, metrics, logo)) {
      const key = Zotero.ItemTreeManager.registerColumn(option);
      if (!key) throw Error('Cannot register ' + option.label);
      keys.push(key);
    }
  } catch (e) {
    await stop();
    throw e;
  }
}

export async function stop() {
  if (observer) Zotero.Notifier.unregisterObserver(observer);
  if (sectionID) Zotero.ItemPaneManager.unregisterSection(sectionID);
  for (const key of keys.splice(0)) Zotero.ItemTreeManager.unregisterColumn(key);
  pane?.close();
  await metrics?.stop();
  observer = sectionID = null;
}
