import { badgeImage } from './badge.js';
import { identify, detailsLink } from './identifiers.js';
import css from './pane.css';

function workOf(item) {
  if (item?.isRegularItem?.()) return item;
  if (item?.isAttachment?.() && item.parentItemID) {
    const parent = Zotero.Items.get(item.parentItemID);
    if (parent?.isRegularItem?.()) return parent;
  }
  return null;
}

function draw(state, ui, metrics) {
  const { body, doc, ref, setSectionSummary } = state;
  const record = metrics.get(ref);
  const busy = ref && metrics.pending.has(ref.key);
  const ok = record?.status === 'ok';
  setSectionSummary(ok ? String(record.score) : '');
  function append(parent, tag, name, text) {
    const el = doc.createElementNS('http://www.w3.org/1999/xhtml', tag);
    if (name) el.className = 'zam-' + name;
    if (text != null) el.textContent = text;
    parent?.append(el);
    return el;
  }
  function link(parent, name, text, href) {
    const a = append(parent, 'a', name, text);
    a.href = href;
    a.title = href;
    a.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      Zotero.launchURL(href);
    });
    return a;
  }
  const box = append(null, 'div', 'pane');
  box.setAttribute('aria-live', 'polite');
  const style = append(null, 'style', null, css);
  body.replaceChildren(style, box);
  if (!ref) {
    append(box, 'div', 'message', ui.noID);
    return;
  }
  const details = detailsLink(ref, record);
  if (ok) {
    const top = append(box, 'div', 'top');
    const badge = link(top, 'badge', null, details);
    badge.setAttribute('aria-label', ui.title + ' ' + record.score);
    const imageURL = badgeImage(record);
    badge.textContent = String(record.score);
    if (imageURL && state.activated) {
      const img = append(null, 'img');
      img.alt = String(record.score);
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('load', () => badge.replaceChildren(img), { once: true });
      img.src = imageURL;
    }
    const info = append(top, 'div');
    append(info, 'div', 'name', ui.title);
    link(info, 'report', ui.report + ' ↗', details);
    let group, readerGroup;
    for (const [key, count] of Object.entries(record.counts)) {
      const reader = ['mendeley', 'citeulike', 'connotea'].includes(key);
      if (!group || reader !== readerGroup) {
        group = append(box, 'div', 'group');
        readerGroup = reader;
      }
      const [name, color] = ui.source(key);
      const row =
        reader && key !== 'mendeley'
          ? append(group, 'div', 'row')
          : link(group, 'row', null, detailsLink(ref, record, key));
      row.dataset.source = key;
      append(row, 'span', 'dot').style.backgroundColor = color;
      append(row, 'span', null, name);
      append(row, 'span', 'number', count.toLocaleString());
    }
  } else {
    append(
      box,
      'div',
      'message',
      !record || busy ? ui.loading : record.status === 'empty' ? ui.empty : ui.error
    );
    link(box, 'report', ui.lookup + ' ↗', details);
  }
  link(box, 'article', ref.label + '  ' + ref.value + ' ↗', ref.article);
  if (ok && record.failedAt) append(box, 'div', 'message', ui.stale);
  const footer = append(box, 'div', 'footer');
  const stamp = append(footer, 'span');
  if (record && record.status !== 'error') {
    const date = new Date(record.time);
    stamp.textContent =
      ui.updated +
      date.toLocaleString(Zotero.locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    stamp.title = date.toLocaleString(Zotero.locale);
  }
  const refresh = append(
    footer,
    'button',
    'refresh',
    busy ? ui.refreshing : '↻ ' + (ok || !record ? ui.refresh : ui.retry)
  );
  refresh.type = 'button';
  refresh.disabled = !!busy;
  refresh.addEventListener('click', () => state.load(true));
}

export function paneController(ui, metrics) {
  const panes = new Map();
  const listeners = new Map();

  function bind(props) {
    const { body, item, doc, setSectionSummary } = props;
    const work = workOf(item);
    if (!work) {
      panes.delete(body);
      return;
    }
    const state = { body, doc, ref: identify(work), setSectionSummary, work, activated: false };
    state.active = () =>
      panes.get(body) === state && body.isConnected && body.closest('collapsible-section')?.open;
    state.load = (force = false) => {
      const ref = state.ref;
      if (!state.active()) return;
      const first = !state.activated;
      state.activated = true;
      if (!ref) return;
      if (force || metrics.needsUpdate(ref)) {
        metrics.request(ref, () => state.ref === ref && state.active(), { priority: true, force });
      } else if (!first) return;
      draw(state, ui, metrics);
    };
    state.syncIdentifier = () => {
      const ref = identify(work);
      if (state.ref?.key === ref?.key) return;
      state.ref = ref;
      draw(state, ui, metrics);
      if (state.activated) state.load();
    };
    panes.set(body, state);
    draw(state, ui, metrics);
    return state;
  }

  return {
    options(pluginID, rootURI) {
      return {
        pluginID,
        paneID: 'attention',
        header: { l10nID: 'zotero-altmetric-header', icon: rootURI + 'icons/16.svg' },
        sidenav: { l10nID: 'zotero-altmetric-sidenav', icon: rootURI + 'icons/20.svg' },
        onInit({ body, paneID }) {
          // The native button scrolls to a collapsed section without expanding it.
          const nav = body.closest('item-details')?.sidenav;
          if (!nav) return;
          const expand = (event) => {
            if (event.button === 0 && event.target.dataset.pane === paneID) {
              body.closest('collapsible-section').open = true;
            }
          };
          nav.addEventListener('click', expand, true);
          listeners.set(body, () => nav.removeEventListener('click', expand, true));
        },
        onItemChange(props) {
          const work = workOf(props.item);
          props.setEnabled(!!work);
          const existing = panes.get(props.body);
          if (existing && existing.work.id !== work?.id) panes.delete(props.body);
          else existing?.syncIdentifier();
        },
        onRender: (props) => {
          bind(props);
        },
        onAsyncRender: (props) => {
          (panes.get(props.body) || bind(props))?.load();
        },
        onToggle: (props) => {
          panes.get(props.body)?.load();
        },
        onDestroy: ({ body }) => {
          listeners.get(body)?.();
          listeners.delete(body);
          panes.delete(body);
        },
      };
    },
    update(keys) {
      for (const state of panes.values()) {
        if (keys.has(state.ref?.key)) draw(state, ui, metrics);
      }
    },
    notify(event, type, ids) {
      if (event !== 'modify') return;
      for (const state of panes.values()) {
        if (!ids.includes(state.work.id)) continue;
        state.syncIdentifier();
      }
    },
    close() {
      for (const remove of listeners.values()) remove();
      listeners.clear();
      panes.clear();
    },
  };
}
