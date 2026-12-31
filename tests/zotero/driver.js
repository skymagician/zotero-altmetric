function install() {}
function uninstall() {}
function shutdown() {}

const pause = (ms) => Zotero.Promise.delay(ms);
const dir = 'REPLACE_TMP';
const info = {};

function check(value, msg) {
  if (!value) throw Error(msg);
}

async function screenshot(win) {
  try {
    const img = await win.browsingContext.currentWindowGlobal.drawSnapshot(null, 1.5, 'white');
    const canvas = win.document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((r) => canvas.toBlob(r));
    await IOUtils.write(dir + '/preview.png', new Uint8Array(await blob.arrayBuffer()));
    img.close();
  } catch (e) {
    info.screenshotError = String(e);
  }
}

async function exercise(win) {
  const doc = win.document;
  const view = win.ZoteroPane.itemsView;
  const options = Zotero.ItemTreeManager.getCustomColumns().filter((c) =>
    c.pluginID.startsWith('altmetric@')
  );
  info.version = Zotero.version;
  info.locale = Zotero.locale;
  info.columns = options.map((c) => c.label);
  check(options.length === 5, 'Expected five columns');
  const col = options[0];
  const article = new Zotero.Item('journalArticle');
  article.setField('title', 'Nanometre-scale thermometry in a living cell');
  article.setCreators([{ creatorType: 'author', firstName: 'G.', lastName: 'Kucsko' }]);
  article.setField('DOI', '10.1038/nature12373');
  article.setField('extra', 'Private note');
  await article.saveTx();
  await win.ZoteroPane.selectItem(article.id);
  await pause(600);
  const section = doc.querySelector('item-pane-custom-section[data-pane*="altmetric"]');
  const button = doc.querySelector('item-pane-sidenav [data-pane*="altmetric"]');
  info.nav = button?.outerHTML;
  info.section = section?.querySelector('collapsible-section')?.outerHTML.slice(0, 300);
  check(button && section, 'No button/section');
  const navigate = () =>
    button.dispatchEvent(new win.MouseEvent('click', { bubbles: true, button: 0, detail: 1 }));
  section.open = false;
  await pause(400);
  navigate();
  await pause(950);
  info.open = section.open;
  info.rect = section.getBoundingClientRect().toJSON();
  info.button = button.getBoundingClientRect().toJSON();
  for (let i = 0; i < 68 && !section.querySelector('[data-source]'); i++) await pause(250);
  info.beforeColumn = section.querySelector('.zam-pane')?.textContent;
  const article2 = new Zotero.Item('journalArticle');
  article2.setField(
    'title',
    'Skin Blood Perfusion and Oxygenation Colour Affect Perceived Human Health'
  );
  article2.setField('DOI', '10.1371/journal.pone.0005083');
  article2.setCreators([{ creatorType: 'author', firstName: 'Ian D.', lastName: 'Stephen' }]);
  await article2.saveTx({ skipSelect: true });
  const article3 = new Zotero.Item('journalArticle');
  article3.setField('title', 'Victory for crowdsourced biomolecule design');
  article3.setField('DOI', '10.1038/nature.2012.9872');
  article3.setCreators([{ creatorType: 'author', firstName: 'Jessica', lastName: 'Marshall' }]);
  await article3.saveTx({ skipSelect: true });
  await win.ZoteroPane.selectItem(article.id);
  await pause(300);
  navigate();
  const menu = doc.createXULElement('menupopup');
  view.buildColumnPickerMenu(menu);
  const item = [...menu.querySelectorAll('menuitem')].find(
    (m) => m.getAttribute('label') === 'Altmetric'
  );
  info.picker = item?.outerHTML;
  check(item && !item.hasAttribute('checked'), 'Score column should be optional');
  item.dispatchEvent(new win.Event('command'));
  await pause(500);
  for (let i = 0; i < 80 && !col.dataProvider(article2); i++) await pause(250);
  await pause(1200);
  info.contents = section.querySelector('.zam-pane')?.textContent;
  info.donut = section.querySelector('.zam-badge img')?.naturalWidth;
  info.score = Number(col.dataProvider(article));
  info.cell = doc.querySelector('[data-zam-item]')?.outerHTML;
  await screenshot(win);
  check(info.donut > 0, 'Missing badge in the item pane');
  check(
    [...doc.querySelectorAll('[data-zam-item]')].every(
      (cell) => !cell.childElementCount && /^\d*$/.test(cell.textContent)
    ),
    'Expected plain numeric cells without icons'
  );
  const launch = Zotero.launchURL;
  info.links = [];
  try {
    Zotero.launchURL = (url) => info.links.push(url);
    for (const el of section.querySelectorAll('a')) el.click();
  } finally {
    Zotero.launchURL = launch;
  }
  check(
    info.score > 0 && info.links.some((u) => u.includes('tab=news')),
    'Missing score or source links'
  );
  check(
    info.open && info.button.width > 0 && info.beforeColumn.includes('Mendeley'),
    'Collapsed section / inactive navigation'
  );
  check(Number(col.dataProvider(article2)) > 0, 'Column did not independently load scores');
  check(
    doc.querySelector('[data-zam-item="' + article.id + '"]')?.textContent === String(info.score),
    'Wrong cell'
  );
  check(article.getField('extra') === 'Private note', 'Extra modified');
  check(await IOUtils.exists(dir + '/profile/zotero-altmetric-v1.json'), 'Missing cache');
  const sorted = () =>
    [...doc.querySelectorAll('[data-zam-item]')].map((c) => Number(c.textContent));
  const sort = () =>
    view.toggleSort(view._getColumns().findIndex((c) => c.dataKey === col.dataKey));
  sort();
  await pause(600);
  info.order1 = sorted();
  sort();
  await pause(600);
  info.order2 = sorted();
  check(
    info.order1.length === 3 &&
      (info.order1.every((v, i, a) => !i || a[i - 1] >= v) ||
        info.order1.every((v, i, a) => !i || a[i - 1] <= v)),
    'Not sorted numerically'
  );
  check(String(info.order1) === String(info.order2.slice().reverse()), 'Cannot reverse sort');
  const refresh = section.querySelector('.zam-refresh');
  refresh.click();
  check(section.querySelector('.zam-refresh').disabled, 'Refresh did not start');
  for (let i = 0; i < 88 && section.querySelector('.zam-refresh')?.disabled; i++) await pause(250);
  check(
    !section.querySelector('.zam-refresh').disabled && section.querySelector('[data-source]'),
    'Refresh did not finish'
  );
  const blank = new Zotero.Item('journalArticle');
  blank.setField('title', 'Test without identifier');
  await blank.saveTx();
  await win.ZoteroPane.selectItem(blank.id);
  await pause(600);
  info.missing = section.querySelector('.zam-pane')?.textContent;
  check(info.missing?.includes('DOI') && !section.querySelector('a'), 'Stale data after switching');
  blank.setField('DOI', article.getField('DOI'));
  await blank.saveTx();
  await pause(500);
  check(section.querySelector('[data-source="news"]'), 'Identifier edit was not detected');
  const { AddonManager } = ChromeUtils.importESModule(
    'resource://gre/modules/AddonManager.sys.mjs'
  );
  const plugin = await AddonManager.getAddonByID('altmetric@zotero-tools.local');
  await plugin.disable();
  await pause(500);
  check(
    !doc.querySelector('item-pane-sidenav [data-pane*="altmetric"]') &&
      !Zotero.ItemTreeManager.getCustomColumns().length,
    'Plugin did not clean up'
  );
  await plugin.enable();
  await pause(900);
  const columns = Zotero.ItemTreeManager.getCustomColumns();
  check(
    columns.length === 5 && Number(columns[0].dataProvider(article)) === info.score,
    'Cache did not survive disabling and re-enabling'
  );
}

async function startup() {
  setTimeout(async () => {
    if (
      !Zotero.DataDirectory.dir.endsWith(dir + '/data') ||
      !PathUtils.profileDir.endsWith(dir + '/profile')
    )
      return;
    try {
      await exercise(Zotero.getMainWindow());
      await IOUtils.writeUTF8(dir + '/success', 'ok');
    } catch (e) {
      info.error = String(e) + ' ' + e.stack;
    }
    await IOUtils.writeUTF8(dir + '/result.json', JSON.stringify(info, null, 2));
    Services.startup.quit(Services.startup.eAttemptQuit);
  }, 3600);
}
