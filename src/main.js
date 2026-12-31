import { BadgeBrowser } from './badge.js';
import { ProfileCache, Metrics } from './metrics.js';
import { ExtraWriter } from './extra.js';
import { labels } from './labels.js';
import { paneController } from './pane.js';
import { columns, updateRows } from './columns.js';
import headerCSS from './header.css';

let metrics, pane, sectionID, observer;
const keys = [];
const styleID = 'zotero-altmetric-header-style';

function onHeaderPress(event) {
  if (event.button !== 0 || !event.target.closest?.('.zam-score-header')) return;
  // After a resize Zotero can leave its mouseup guard set. A fresh press
  // on our circle starts a new gesture, so allow the native sort handler.
  const tree = event.currentTarget.defaultView.ZoteroPane?.itemsView?.tree;
  if (tree?.isHeaderMouseUp === false) tree.isHeaderMouseUp = true;
}

export function setupWindow(window) {
  window.MozXULElement.insertFTLIfNeeded('zotero-altmetric.ftl');
  const doc = window.document;
  if (doc.getElementById(styleID)) return;
  const style = doc.createElementNS('http://www.w3.org/1999/xhtml', 'style');
  style.id = styleID;
  style.textContent = headerCSS;
  doc.documentElement.appendChild(style);
  doc.addEventListener('mousedown', onHeaderPress, true);
}

export async function start({ id, rootURI }) {
  const ui = labels(Zotero.locale);
  for (const win of Zotero.getMainWindows()) setupWindow(win);
  metrics = new Metrics(
    new BadgeBrowser(),
    new ProfileCache(),
    (updated) => {
      pane.update(updated);
      updateRows(updated);
    },
    new ExtraWriter(Zotero)
  );
  await metrics.init();
  pane = paneController(ui, metrics);
  try {
    sectionID = Zotero.ItemPaneManager.registerSection(pane.options(id, rootURI));
    if (!sectionID) throw Error('Cannot register Altmetric section');
    observer = Zotero.Notifier.registerObserver(pane, ['item'], 'zotero-altmetric');
    for (const option of columns(id, ui, metrics)) {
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
  for (const win of Zotero.getMainWindows()) {
    win.document.removeEventListener('mousedown', onHeaderPress, true);
    win.document.getElementById(styleID)?.remove();
  }
  pane?.close();
  await metrics?.stop();
  observer = sectionID = null;
}
