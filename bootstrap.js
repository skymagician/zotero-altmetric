function install() {}
function uninstall() {}
async function startup(data) {
  await Zotero.initializationPromise;
  await Altmetric.start(data);
}
function onMainWindowLoad({ window }) {
  Altmetric.localize(window);
}
function onMainWindowUnload() {}
async function shutdown() {
  await Altmetric.stop();
}
