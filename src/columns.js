import { identify } from './identifiers.js';

export function metric(record, name) {
  if (record?.status !== 'ok') return null;
  return name === 'score' ? record.score : (record.counts[name] ?? null);
}

// Zotero compares custom fields as strings. Keep the sort key separate
// from the visible number, including when a real value is zero.
export function sortKey(record, name) {
  const value = metric(record, name);
  return value === null ? '' : String(value).padStart(16, '0');
}

export function columns(pluginID, ui, metrics) {
  // iconPath suppresses Zotero's sort indicator. Keep a regular column
  // with a custom label so the native arrow tracks every sort change.
  const scoreHeader = `<span xmlns="http://www.w3.org/1999/xhtml" class="zam-score-header"
    role="img" aria-label="Altmetric" title="Altmetric"></span>`;

  // Zotero puts '' first in descending order. A space sorts below even
  // zero. Read the current direction once per synchronous sort pass.
  let blankScore;
  function emptyScoreKey(dataKey) {
    if (blankScore === undefined) {
      const view = Zotero.getMainWindow()?.ZoteroPane?.itemsView;
      blankScore =
        view?.getSortField?.() === dataKey && view.getSortDirection([dataKey]) === -1 ? ' ' : '';
      Promise.resolve().then(() => {
        blankScore = undefined;
      });
    }
    return blankScore;
  }

  function paint(cell, record, name) {
    const n = metric(record, name);
    cell.textContent = n === null ? '' : String(n);
    const label = name === 'score' ? ui.title : ui.source(name)[0];
    cell.title = !record
      ? ui.loading
      : record.status === 'error'
        ? ui.error
        : record.status === 'empty'
          ? ui.empty
          : label + '  ' + (cell.textContent || '—');
  }
  return Object.entries(ui.columns).map(([name, label]) => ({
    pluginID,
    label,
    dataKey: 'zam-' + name,
    // The native resizer adds 16px to the minimum of a regular column.
    ...(name === 'score'
      ? { htmlLabel: scoreHeader, width: '32', minWidth: 26 - 16 }
      : { width: '144', minWidth: 52 }),
    flex: 0,
    staticWidth: true,
    hidden: true,
    showInColumnPicker: true,
    columnPickerSubMenu: name !== 'score',
    sortReverse: true,
    zoteroPersist: ['width', 'hidden', 'sortDirection'],
    dataProvider(item, dataKey) {
      const value = sortKey(metrics.get(identify(item)), name);
      return !value && name === 'score' && dataKey ? emptyScoreKey(dataKey) : value;
    },
    renderCell(index, data, column, first, doc) {
      const cell = doc.createElementNS('http://www.w3.org/1999/xhtml', 'span');
      cell.className = 'cell ' + column.className;
      cell.style.fontVariantNumeric = 'tabular-nums';
      if (name === 'score') {
        cell.style.textAlign = 'center';
        cell.style.paddingInline = '0';
      }
      const item = doc.defaultView.ZoteroPane?.itemsView?.getRow(index)?.ref;
      const ref = identify(item);
      if (ref) {
        paint(cell, metrics.get(ref), name);
        cell.dataset.zamItem = String(item.id);
        metrics.request(ref, () => cell.isConnected, { item: name === 'score' ? item : null });
      } else if (data?.trim()) cell.textContent = String(Number(data));
      return cell;
    },
  }));
}

export function updateRows(keys) {
  for (const win of Zotero.getMainWindows()) {
    const view = win.ZoteroPane?.itemsView;
    if (!view?.tree) continue;
    const ids = new Set();
    for (const cell of win.document.querySelectorAll('[data-zam-item]')) {
      const id = Number(cell.dataset.zamItem);
      if (keys.has(identify(Zotero.Items.get(id))?.key)) ids.add(id);
    }
    if (!ids.size) continue;
    view.invalidateRowCache?.([...ids]);
    for (const id of ids) {
      const index = view.getRowIndexByID(id);
      if (Number.isInteger(index) && index >= 0) view.tree.invalidateRow(index);
    }
  }
}
