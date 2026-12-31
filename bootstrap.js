function install() {}
function uninstall() {}
async function startup(data) {
  await Zotero.initializationPromise;
  await Altmetric.start(data);
}
function onMainWindowLoad({ window }) {
  Altmetric.setupWindow(window);
}
function onMainWindowUnload() {}
async function shutdown() {
  await Altmetric.stop();
}
