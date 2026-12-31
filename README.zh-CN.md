# Altmetric for Zotero

[下载最新版 XPI](https://github.com/skymagician/zotero-altmetric/releases/latest/download/zotero-altmetric.xpi) · [版本记录](https://github.com/skymagician/zotero-altmetric/releases) · [反馈问题](https://github.com/skymagician/zotero-altmetric/issues) · [English](README.md)

在 Zotero 文献列表中按 **Altmetric 关注分数** 排序，选中文献即可在右侧面板查看来源明细、读者数和完整报告链接。插件支持简体中文和英文，跟随 Zotero 的浅色或深色外观。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/preview-dark.png">
  <img src="docs/preview-en.png" alt="Zotero 英文界面中的分数列、Altmetric 彩色徽章、来源明细和完整报告链接">
</picture>

## 安装和使用

1. 下载 [zotero-altmetric.xpi](https://github.com/skymagician/zotero-altmetric/releases/latest/download/zotero-altmetric.xpi)。在 Zotero 中打开「工具 → 插件」，将 XPI 拖入插件管理器并确认安装。也可以在齿轮菜单中选择从文件安装插件。
2. 选中一篇文献，点击最右侧竖栏的彩色圆环。Zotero 会定位并展开 **Altmetric** 栏目。选中挂在文献下的附件时，面板使用父条目的标识符。
3. 点击徽章或「查看完整报告」打开 Altmetric。点击有链接的来源行可直接进入对应的来源页。点击标识符可前往文献页面或图书检索页。「刷新」会主动重新加载徽章。
4. 右键单击文献列表的列标题，勾选 **Altmetric**。在「更多列」中可分别添加 **Altmetric 新闻**、**Altmetric 政策**、**Altmetric X 用户**和 **Mendeley 读者**。所有新增列默认隐藏。
5. 分数列的表头是浅灰色细线圆圈，悬停显示 **Altmetric**。第一次单击按分数降序排列（↓），再次单击按升序排列（↑）。箭头显示在圆圈旁边，暂无分数的条目始终排在最后。默认列宽为 32 像素，最窄可调到 26 像素。升级后 Zotero 会保留原来的列宽，拖动表头分隔线即可调整。

## 兼容性与自动更新

插件清单面向 Zotero 10 和 11。实机测试环境是 macOS 上的 Zotero 11.0.1-beta.2。

从 **v0.1.2** 开始，Zotero 可通过 [GitHub Releases 更新清单](https://github.com/skymagician/zotero-altmetric/releases/latest/download/updates.json) 检查新版。保留 Zotero 的插件自动更新设置即可。更新清单包含指向具体版本的下载地址和 XPI 的 SHA-256 校验值。

**从 v0.1.0 或 v0.1.1 升级**需要手动覆盖安装一次新版 XPI。旧版没有配置在线更新地址，插件 ID 保持不变，无需卸载。

## 怎么看数据

- 关注分数来自 Altmetric。新闻、政策和 X 列分别按徽章展示的媒体、政策来源和用户计数。读者与其他来源分开列出。这些数值的单位不同，不能相加得出关注分数。
- 列中只显示数字。加载中、没有数据、请求失败或缺少标识符时留空，0 表示来源明确给出了零值。光标悬停可查看加载和查询提示。彩色圆环和徽章保留在右侧导航栏及条目面板中。
- 请求由可见的面板和已启用列的渲染触发。滚动列表时按需加载，每批最多 5 个不同标识符，相邻批次开始时间至少相隔 2.2 秒，面板优先。排序使用已有缓存，不会批量查询整个文库。新结果加载后可再点列标题重新排序。
- 部分文献在 Altmetric 上没有记录。若网页版或徽章服务无法连接，仍可尝试面板中的报告链接。服务端的缓存可能导致刷新前后数值相同。

## 在 Extra 中保存分数

Altmetric 面板或分数列加载到分数时，插件会在条目的 **Extra（其他）** 中保存关注分数和上次成功查询的本地时间。已有的被引次数、来源和更新日期排在最前，紧接着是 Altmetric 的两行。没有被引数据时，Altmetric 排在最前。其余字段和笔记保持原有相对顺序。

```text
Citation Count: 208
Citation Source: Crossref
Citation Updated: 2026-01-01
Altmetric: 239
Altmetric Updated: 2026-01-04 09:08:07
Citation Key: Example
```

两行数据与面板使用同一份分数和时间。读取缓存时沿用原时间。刷新成功后，即使分数不变也会更新原有时间。查询失败或没有分数时保留上次结果，真实的零分会写为 `0`。

选中附件时，插件写入父条目，跳过只读条目、已删除条目和订阅源。启用分数列后，滚动时会加载分数，停下后再写入 Extra。Zotero 11 中，保存分数时会保留列表的滚动位置。这些字段会随 Zotero 文库同步，插件不会扫描整个文库来回填分数。

## 标识符、缓存和隐私

按 DOI、PMID、arXiv ID、整本图书 ISBN 的顺序选取一个标识符。插件会检查标准字段、Extra 中的标识符行和可识别的网址。章节不会使用整本书的 ISBN。只有短 DOI 的条目应先补充完整 DOI。

插件按 [Altmetric 官方徽章说明](https://docs.altmetric.com/badges/getting-started/) 在独立的 Zotero 内容浏览器中加载在线徽章，无需在插件里填写 API 密钥。徽章服务会收到所选的文献标识符及正常的网络请求信息。插件不会向 Altmetric 发送标题、笔记、附件或整段 Extra。插件从徽章已经显示的内容中读取分数和分项，使用本地控件呈现。若 Altmetric 更改徽章结构或限制网络访问，部分字段可能暂时不可用。

缓存文件为 Zotero 配置目录内的 `zotero-altmetric-v1.json`，记录标识符、分数、来源计数、徽章参数及查询时间。有效数据缓存 24 小时，暂无数据的结果缓存 30 分钟。失败后保留已有结果并提示，2 分钟后可再次自动尝试。每次写盘最多保存 5,000 个条目，排除超过 7 天的旧记录。退出 Zotero 后删除该文件即可清除缓存。

## 构建和测试

需要 Node.js 22 或更高版本、npm、zip 和 unzip。在项目目录执行以下命令。

```sh
npm ci
npm test
npm run build
```

在 macOS 的 /Applications 中安装 Zotero 后，可运行联网集成测试。测试会新建临时配置和空文库，使用三篇公开论文的 DOI 和一条没有标识符的文献验证安装包。它会检查导航、来源链接、可选列、表头提示、列宽调整、数值排序、方向箭头、Extra 字段更新、刷新、切换条目和插件重新启用。临时目录中会留下截图及测试日志。

```sh
ZAM_LOCALE=en-US npm run test:zotero
ZAM_LOCALE=en-US ZAM_DARK=1 npm run test:zotero
ZAM_LOCALE=zh-CN npm run test:zotero
```

运行 `ZAM_SCROLL=1 npm run test:zotero` 可用 180 条模拟文献和本地分数缓存检查列表滚动、搜索结果、延迟保存和修改通知。

### 发布新版

同步修改 `manifest.json`、`package.json` 和 `package-lock.json` 中的版本号。运行 `npm run release:prepare` 后，把 `dist/v<版本号>/` 下的 `zotero-altmetric.xpi`、`updates.json` 和 `SHA256SUMS` 一起附加到对应的 GitHub Release。标签使用 `v<版本号>`，正式版标记为 Latest。请使用同一次构建生成的附件，以便 Zotero 校验下载的文件。

## 许可证与致谢

插件代码采用 [GNU 通用公共许可证第 3 版](LICENSE)（`GPL-3.0-only`）。来源说明见 [NOTICE](NOTICE)。

数据和动态徽章由 [Altmetric](https://www.altmetric.com/) 提供。彩色圆环图标取自 [Altmetric Badge UserScript](https://github.com/skymagician/Altmetric-Badge-UserScript) 的内嵌图标，商标归各自权利人所有。交互设计参考了该脚本及 [Scite Zotero Plugin](https://github.com/scitedotai/scite-zotero-plugin)。面板与列通过 [Zotero 原生插件接口](https://www.zotero.org/support/dev/zotero_7_for_developers) 注册。

本项目与 Altmetric 和 Zotero 官方无隶属关系。第三方商标、图形和数据适用各自的使用条款。在线徽章服务的使用方式见 [Altmetric 徽章使用说明](https://docs.altmetric.com/badges/getting-started/)。
