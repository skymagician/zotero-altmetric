function install() {}
function uninstall() {}
function shutdown() {}

const pause = (ms) => Zotero.Promise.delay(ms);
const dir = 'REPLACE_TMP';
const info = {};

function check(value, msg) {
  if (!value) throw Error(msg);
}

async function screenshot(win, name = 'preview') {
  try {
    const img = await win.browsingContext.currentWindowGlobal.drawSnapshot(null, 1.5, 'white');
    const canvas = win.document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((r) => canvas.toBlob(r));
    await IOUtils.write(dir + '/' + name + '.png', new Uint8Array(await blob.arrayBuffer()));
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
  const paneFields = {
    prefix: 'Citation Count: 208\nCitation Source: Crossref\nCitation Updated: 2026-01-01\n',
    suffix: '\nCitation Key: Example\nPrivate note',
    fromPane: true,
  };
  article.setField('extra', paneFields.prefix + 'Citation Key: Example\nPrivate note');
  await article.saveTx();
  const modified = article.getField('dateModified');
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
  const checkExtra = async (work, { prefix = '', suffix = '', fromPane = false } = {}) => {
    for (let i = 0; i < 40; i++) {
      const extra = work.getField('extra');
      const score = String(Number(col.dataProvider(work)));
      const stamp = extra.match(/^Altmetric Updated: (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)$/m)?.[1];
      if (
        stamp &&
        extra === prefix + 'Altmetric: ' + score + '\nAltmetric Updated: ' + stamp + suffix &&
        (!fromPane ||
          (section.querySelector('.zam-updated')?.textContent.endsWith(stamp) &&
            section
              .querySelector('.zam-badge')
              ?.getAttribute('aria-label')
              ?.endsWith(' ' + score)))
      ) {
        return extra;
      }
      await pause(100);
    }
    throw Error('Inconsistent Extra for test item ' + work.id + ': ' + work.getField('extra'));
  };
  info.paneExtra = await checkExtra(article, paneFields);
  const article2 = new Zotero.Item('journalArticle');
  article2.setField(
    'title',
    'Skin Blood Perfusion and Oxygenation Colour Affect Perceived Human Health'
  );
  article2.setField('DOI', '10.1371/journal.pone.0005083');
  article2.setField('extra', 'Private note\nAltmetric: 0\nAltmetric Updated: 2024-10-01');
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
  const header = () =>
    doc.querySelector('.virtualized-table-header .cell.' + win.CSS.escape(col.dataKey));
  const mouse = (type, x, y, buttons = 0) =>
    win.synthesizeMouseEvent(type, x, y, {
      button: 0,
      buttons,
      inputSource: win.MouseEvent.MOZ_SOURCE_MOUSE,
      clickCount: 1,
    });
  const logo = header()?.querySelector('.zam-score-header');
  if (logo) {
    const ring = win.getComputedStyle(logo, '::before');
    const rect = logo.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    const target = doc.elementFromPoint(x, y);
    const tooltip = doc.getElementById(target.closest('[tooltip]').getAttribute('tooltip'));
    // The background test window doesn't start macOS's hover timer. Pass
    // the actual hit event to Zotero's own tooltip and check its label.
    target.addEventListener(
      'mousemove',
      (event) => {
        tooltip.openPopup(target, 'after_start', 0, 0, false, false, event);
      },
      { once: true }
    );
    mouse('mousemove', x, y);
    await pause(200);
    info.header = {
      width: header().getBoundingClientRect().width,
      size: ring.width,
      radius: ring.borderTopLeftRadius,
      stroke: ring.borderTopWidth,
      title: target.closest('[title]')?.title,
      tooltip: tooltip?.getAttribute('label'),
      text: header().textContent.trim(),
    };
    tooltip.hidePopup();
    mouse('mousemove', 5, 5);
  }
  await screenshot(win);
  check(
    info.header?.size === '14px' &&
      info.header.width === 32 &&
      info.header.radius === '50%' &&
      info.header.stroke === '1px' &&
      info.header.text === '' &&
      !header().querySelector('.sort-indicator') &&
      info.header.title === 'Altmetric' &&
      info.header.tooltip === 'Altmetric',
    'Expected a thin circle and an Altmetric tooltip'
  );
  // Drag the left handle beyond the minimum, then widen it again.
  const drag = async (delta) => {
    const rect = header().querySelector('.resizer').getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    mouse('mousemove', x, y);
    mouse('mousedown', x, y, 1);
    await pause(100);
    mouse('mousemove', x + delta / 2, y, 1);
    await pause(60);
    mouse('mousemove', x + delta, y, 1);
    mouse('mouseup', x + delta, y);
    await pause(100);
    return header().getBoundingClientRect().width;
  };
  info.narrow = await drag(12);
  const cell = doc.querySelector('[data-zam-item]');
  check(
    info.narrow === 26 &&
      cell.getBoundingClientRect().width === info.narrow &&
      cell.scrollWidth <= cell.clientWidth,
    'Three digits should fit at the minimum column width'
  );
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
  info.columnExtra = await checkExtra(article2, { suffix: '\nPrivate note' });
  await checkExtra(article3);
  check(article.getField('extra') === info.paneExtra, 'Cache hit changed the update time');
  check(article.getField('dateModified') === modified, 'Sync changed the item modification date');
  check(await IOUtils.exists(dir + '/profile/zotero-altmetric-v1.json'), 'Missing cache');
  const blank = new Zotero.Item('journalArticle');
  blank.setField('title', 'Test without identifier');
  await blank.saveTx({ skipSelect: true });
  await pause(300);
  const clickHeader = async (el) => {
    const rect = el.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    mouse('mousemove', x, y);
    mouse('mousedown', x, y, 1);
    mouse('mouseup', x, y);
    mouse('mousemove', 5, 5);
    await pause(600);
  };
  const sort = async (direction) => {
    await clickHeader(header().querySelector('.zam-score-header'));
    const arrow = header().querySelector('.sort-indicator');
    const box = header().getBoundingClientRect();
    const rect = arrow?.getBoundingClientRect();
    const circle = header().querySelector('.zam-score-header');
    const values = [...doc.querySelectorAll('.row > .cell.' + win.CSS.escape(col.dataKey))].map(
      (c) => (c.textContent === '' ? null : Number(c.textContent))
    );
    info[direction] = { values, arrow: arrow?.className, width: box.width, arrowSize: rect?.width };
    await screenshot(win, direction);
    check(arrow?.classList.contains(direction), 'Missing native ' + direction + ' arrow');
    check(
      rect.width > 0 &&
        rect.left >= box.left &&
        rect.right <= box.right &&
        circle.getBoundingClientRect().width >= 14,
      'Sort arrow or circle clipped'
    );
    check(circle.title === 'Altmetric', 'Lost tooltip after sorting');
    check(values.length === 4 && values[3] === null, 'Unscored items should sort last');
    return values.filter((v) => v !== null);
  };
  info.order1 = await sort('descending');
  info.order2 = await sort('ascending');
  check(
    info.order1.length === 3 && info.order1.every((v, i, a) => !i || a[i - 1] >= v),
    'Not sorted numerically'
  );
  check(String(info.order1) === String(info.order2.slice().reverse()), 'Cannot reverse sort');
  await clickHeader(doc.querySelector('.virtualized-table-header .cell.title'));
  check(!header().querySelector('.sort-indicator'), 'Stale score sort arrow');
  info.widened = await drag(-14);
  check(info.widened > info.narrow, 'Could not widen the score column');
  const refresh = section.querySelector('.zam-refresh');
  refresh.click();
  check(section.querySelector('.zam-refresh').disabled, 'Refresh did not start');
  for (let i = 0; i < 88 && section.querySelector('.zam-refresh')?.disabled; i++) await pause(250);
  check(
    !section.querySelector('.zam-refresh').disabled && section.querySelector('[data-source]'),
    'Refresh did not finish'
  );
  info.refreshedExtra = await checkExtra(article, paneFields);
  check(info.refreshedExtra !== info.paneExtra, 'Refresh did not update the stored timestamp');
  await win.ZoteroPane.selectItem(blank.id);
  await pause(600);
  info.missing = section.querySelector('.zam-pane')?.textContent;
  check(info.missing?.includes('DOI') && !section.querySelector('a'), 'Stale data after switching');
  check(!blank.getField('extra'), 'Wrote fields for a missing identifier');
  blank.setField('DOI', article.getField('DOI'));
  await blank.saveTx();
  await pause(500);
  check(section.querySelector('[data-source="news"]'), 'Identifier edit was not detected');
  info.cacheExtra = await checkExtra(blank, { fromPane: true });
  check(
    info.refreshedExtra === paneFields.prefix + info.cacheExtra + paneFields.suffix,
    'Identical DOIs should share one result'
  );
  const { AddonManager } = ChromeUtils.importESModule(
    'resource://gre/modules/AddonManager.sys.mjs'
  );
  const plugin = await AddonManager.getAddonByID('altmetric@zotero-tools.local');
  await plugin.disable();
  await pause(500);
  check(
    !doc.getElementById('zotero-altmetric-header-style') &&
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
      const run = typeof exerciseScroll === 'function' ? exerciseScroll : exercise;
      await run(Zotero.getMainWindow());
      await IOUtils.writeUTF8(dir + '/success', 'ok');
    } catch (e) {
      info.error = String(e) + ' ' + e.stack;
    }
    await IOUtils.writeUTF8(dir + '/result.json', JSON.stringify(info, null, 2));
    Services.startup.quit(Services.startup.eAttemptQuit);
  }, 3600);
}
