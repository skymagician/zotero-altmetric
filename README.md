# Altmetric for Zotero

[Download the latest XPI](https://github.com/skymagician/zotero-altmetric/releases/latest/download/zotero-altmetric.xpi) · [Releases](https://github.com/skymagician/zotero-altmetric/releases) · [Report an issue](https://github.com/skymagician/zotero-altmetric/issues) · [简体中文](README.zh-CN.md)

See the **Altmetric Attention Score** for a paper in your Zotero library. Sort papers by score, then open the item pane to see where a paper was mentioned and follow links to the full report.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/preview-dark.png">
  <img src="docs/preview-en.png" alt="Zotero showing a numeric score column, the Altmetric badge, source counts and a link to the full report">
</picture>

## Install and update

The plugin supports Zotero 10 and 11, with English and Simplified Chinese interfaces and light and dark themes. Tested on macOS with Zotero 11.0.1-beta.2.

1. Download [zotero-altmetric.xpi](https://github.com/skymagician/zotero-altmetric/releases/latest/download/zotero-altmetric.xpi).
2. In Zotero, open **Tools → Plugins**. Drag the XPI into the Plugins Manager, or use the gear menu and choose **Install Plugin From File…**.
3. Select a paper and click the **colored ring** on the far right. Zotero opens the Altmetric section. If you select an attachment, the plugin looks up its parent item.

Starting with v0.1.2, Zotero can check the [update feed](https://github.com/skymagician/zotero-altmetric/releases/latest/download/updates.json) and install new versions according to your plugin update settings. The feed links to a specific release and includes the XPI's SHA-256 checksum. If you have v0.1.0 or v0.1.1, install the latest XPI over your existing copy once to enable updates.

## Use the library columns

Right-click a column header and select **Altmetric**. Under **More Columns**, you can also enable **Altmetric news**, **Altmetric policy**, **Altmetric X users** and **Mendeley readers**. All five columns are optional.

- **Find the score column.** Look for a thin gray circle. Hover over it to see **Altmetric**. The column starts at 32 px and can shrink to 26 px. Zotero remembers your previous width when you upgrade.
- **Sort by score.** Click the circle once for highest first (↓) and again for lowest first (↑). The arrow appears beside the circle while the column is sorted. Items without a score stay at the bottom in both directions.
- **Read the numbers.** A blank cell means the score is loading or unavailable. Hover for details. A zero means the source reported zero. Sorting uses the scores already loaded. Click the header again to re-sort after more scores arrive.

## Explore a paper's attention

Click the badge or **View full report** in the item pane to open Altmetric. Linked source rows take you to the relevant part of the report. The identifier opens the paper or its catalog entry. **Refresh** requests the badge again, though Altmetric may still return cached data.

The score comes from Altmetric. News outlets, policy sources, X users and Mendeley readers count different things. Adding these counts together will not reproduce the score.

## Scores in Extra

When the Altmetric pane or the score column loads a score, the plugin saves the score and the local time of the last successful lookup in **Extra**. Existing citation counts, sources and dates come first, followed by the two Altmetric lines. If there are no citation statistics, Altmetric comes first. All other fields and notes keep their relative order.

```text
Citation Count: 208
Citation Source: Crossref
Citation Updated: 2026-01-01
Altmetric: 239
Altmetric Updated: 2026-01-04 09:08:07
Citation Key: Example
```

The pane displays the same score and timestamp. A cache hit reuses the original time. A successful refresh updates the existing lines even when the score stays the same. A failed lookup or missing score leaves the last saved values in place. An actual zero is saved as `0`.

For attachments, the plugin writes to the parent item. It skips read-only items, deleted items and feeds. With the score column visible, scores load as you scroll and Extra updates after scrolling stops. On Zotero 11 these saves preserve the scroll position. These changes sync with your Zotero library. The plugin does not scan the entire library to populate Extra.

## Data and privacy

The plugin looks for a DOI, PMID, arXiv ID or whole-book ISBN, in that order. It checks item fields, identifier lines in Extra and supported URLs. Use a full DOI for items with a short DOI. Book chapters skip ISBN lookup to avoid showing the score of the entire book.

The plugin loads the [Altmetric badge](https://docs.altmetric.com/badges/getting-started/) in an isolated Zotero browser and reads the figures it displays. No API key is required. Altmetric receives the selected identifier and standard web request information. The plugin does not send titles, notes, attachments or the full contents of Extra to Altmetric. Availability depends on Altmetric's coverage and badge service.

Visible columns and the open item pane trigger lookups on demand. The pane takes priority. Each batch contains up to five identifiers, with at least 2.2 seconds between batch starts. Sorting does not trigger a library-wide lookup.

The local cache lives in `zotero-altmetric-v1.json` in your Zotero profile. It stores identifiers, scores, counts, badge parameters and lookup times. Results stay fresh for 24 hours and missing records for 30 minutes. After a failed refresh the plugin keeps the last good result and can retry after two minutes. The disk cache holds up to 5,000 records from the last seven days. To clear it, quit Zotero and remove the cache file.

## Build and test

Use Node.js 22 or later, npm, zip and unzip. From the project directory, run

```sh
npm ci
npm test
npm run build
```

The XPI appears in `dist/`. For an end-to-end test on macOS, install Zotero in `/Applications` and run

```sh
ZAM_LOCALE=en-US npm run test:zotero
ZAM_LOCALE=en-US ZAM_DARK=1 npm run test:zotero
ZAM_LOCALE=zh-CN npm run test:zotero
```

The tests use a temporary profile and library, three public DOIs and an item without an identifier. They check navigation, source links, resizing, tooltips, numeric sorting, direction arrows, Extra field updates, refresh and plugin reload. The test directory contains screenshots and logs.

Run `ZAM_SCROLL=1 npm run test:zotero` to check scroll position, search results, deferred saves and item notifications with 180 synthetic items and a local score cache.

### Publish a release

Set the same version in `manifest.json`, `package.json` and `package-lock.json`. Run `npm run release:prepare` and attach `zotero-altmetric.xpi`, `updates.json` and `SHA256SUMS` from the same `dist/v<version>/` directory to the matching GitHub release. Use the tag `v<version>` and mark the stable release as **Latest**.

## License and credits

The plugin code is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`). See [NOTICE](NOTICE) for attribution.

[Altmetric](https://www.altmetric.com/) provides the data and online badges. The color icon comes from [Altmetric Badge UserScript](https://github.com/skymagician/Altmetric-Badge-UserScript). That project and the [Scite Zotero Plugin](https://github.com/scitedotai/scite-zotero-plugin) inspired the interface. The plugin registers its pane and columns through [Zotero's plugin APIs](https://www.zotero.org/support/dev/zotero_7_for_developers).

This independent project is unaffiliated with Altmetric and Zotero. Third-party marks, artwork and data remain subject to their respective terms. Consult [Altmetric's badge documentation](https://docs.altmetric.com/badges/getting-started/) for information about using the service.
