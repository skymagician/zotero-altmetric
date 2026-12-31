// Loaded by run.sh with ZAM_SCROLL=1 and a synthetic score cache in a fresh profile.
async function exerciseScroll(win) {
  const view = win.ZoteroPane.itemsView;
  const doc = win.document;
  const items = [];
  info.version = Zotero.version;
  await Zotero.DB.executeTransaction(async () => {
    for (let i = 0; i < 180; i++) {
      const item = new Zotero.Item('journalArticle');
      item.setField('title', 'Scrolling ' + String(i).padStart(3, '0'));
      item.setField('DOI', '10.9999/test' + i);
      await item.save({ skipSelect: true });
      items.push(item);
    }
  });
  await pause(700);
  const menu = doc.createXULElement('menupopup');
  view.buildColumnPickerMenu(menu);
  const picker = [...menu.querySelectorAll('menuitem')].find(
    (entry) => entry.getAttribute('label') === 'Altmetric'
  );
  check(picker && !picker.hasAttribute('checked'), 'Expected a hidden score column');
  const saved = () => items.filter((item) => item.getField('extra')).length;
  const box = () => view._treebox.targetElement;
  const height = (info.rowHeight = view._treebox.itemHeight);
  const start = 12 * height;
  const steps = (info.steps = []);
  const original = view.rowProvider.notify;
  let changes = 0;
  const observer = Zotero.Notifier.registerObserver(
    {
      notify(action, type, ids) {
        if (action === 'modify') changes += ids.length;
      },
    },
    ['item'],
    'scrollTest'
  );

  async function move(name, target, expectWrites = true) {
    const before = saved();
    const previous = changes;
    const observed = [];
    const element = box();
    const record = () => observed.push(element.scrollTop);
    element.addEventListener('scroll', record);
    element.scrollTop = target;
    await pause(1000);
    element.removeEventListener('scroll', record);
    const writes = saved() - before;
    steps.push({ name, target, observed, final: element.scrollTop, writes });
    check(element.scrollTop === target && observed.every((y) => y === target), name + ' jumped');
    check(expectWrites ? writes > 0 : writes === 0, name + ' unexpected writes');
    check(changes - previous === writes, name + ' lost modify notifications');
    check(view.rowProvider.notify === original, name + ' left handler installed');
  }

  await move('hidden', start + 2 * height + 11, false);
  box().scrollTop = start;
  await pause(300);
  picker.dispatchEvent(new win.Event('command'));
  await pause(1600);
  check(saved() > 0 && doc.querySelector('[data-zam-item]'), 'Missing scores');
  for (let i = 1; i <= 3; i++) await move('down ' + i, start + i * 2 * height + 11);
  await move('cached', start + 2 * height + 11, false);
  await move('up', start - 7 * height + 5);

  const before = saved();
  for (let i = 0; i < 20; i++) {
    const target = height * (45 + i) + 7;
    box().scrollTop = target;
    await pause(35);
    check(box().scrollTop === target, 'Jumped during continuous scrolling');
  }
  check(saved() === before, 'Wrote during continuous scrolling');
  await pause(1800);
  info.burstWrites = saved() - before;
  check(info.burstWrites > 0 && box().scrollTop === 64 * height + 7, 'Incorrect final offset');

  await view.setFilter('search', 'Scrolling');
  await pause(1000);
  check(view.rowCount === 180 && view.collectionTreeRows[0].isSearchMode(), 'Missing filter');
  await move('search', 108 * height + 9);
  info.saved = saved();
  check(changes === info.saved, 'Wrong number of item changes');
  Zotero.Notifier.unregisterObserver(observer);
}
