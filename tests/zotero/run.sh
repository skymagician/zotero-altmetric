#!/bin/bash
# Only the test driver sees this new, disposable profile and library.
set -eu
umask 077
cd "$(dirname "$0")/../.."
app="/Applications/Zotero.app/Contents/MacOS/zotero"
test -x "$app"
P=$(mktemp -d /tmp/altmetric-test.XXXXXX)
echo "Test directory $P"
mkdir -p "$P/profile/extensions" "$P/data" "$P/driver"
node --input-type=module - "$P" <<'NODE'
import { readFileSync,writeFileSync,copyFileSync } from 'node:fs';
const p = process.argv[2];
const manifest = JSON.parse(readFileSync('manifest.json','utf8'));
const app = manifest.applications.zotero;
copyFileSync('dist/zotero-altmetric-'+manifest.version+'.xpi',p+'/profile/extensions/'+app.id+'.xpi');
delete manifest.icons;
app.id = 'altmetric-driver@test.local';
manifest.name = 'Altmetric integration test';
writeFileSync(p+'/driver/manifest.json',JSON.stringify(manifest));
let driver = readFileSync('tests/zotero/driver.js','utf8').replace('REPLACE_TMP',p);
if (process.env.ZAM_SCROLL === '1') {
  const time = Date.now();
  const cache = Array.from({length: 180}, (_, i) =>
    ['doi:10.9999/test' + i, {status: 'ok', score: i + 1, time, counts: {}}]);
  writeFileSync(p+'/profile/zotero-altmetric-v1.json',JSON.stringify(cache));
  driver += '\n' + readFileSync('tests/zotero/scroll.js','utf8');
}
writeFileSync(p+'/driver/bootstrap.js',driver);
writeFileSync(p+'/profile/extensions/'+app.id,p+'/driver');
NODE
cat > "$P/profile/user.js" <<EOF
user_pref("extensions.zotero.dataDir", "$P/data");
user_pref("extensions.zotero.useDataDir", true);
user_pref("extensions.zotero.automaticScraperUpdates", false);
user_pref("extensions.zotero.retractions.enabled", false);
user_pref("extensions.zotero.firstRun2", false);
user_pref("extensions.zotero.firstRunGuidance", false);
user_pref("extensions.zotero.sync.autoSync", false);
user_pref("extensions.zotero.sync.reminder.setUp.enabled", false);
user_pref("extensions.zotero.sync.reminder.autoSync.enabled", false);
user_pref("extensions.zotero.httpServer.enabled", false);
user_pref("extensions.zoteroMacWordIntegration.skipInstallation", true);
user_pref("extensions.zoteroOpenOfficeIntegration.skipInstallation", true);
user_pref("extensions.autoDisableScopes", 0);
user_pref("extensions.update.enabled", false);
user_pref("extensions.startupScanScopes", 15);
user_pref("ui.systemUsesDarkTheme", ${ZAM_DARK:-0});
user_pref("intl.locale.requested", "${ZAM_LOCALE:-zh-CN}");
EOF
"$app" -no-remote -profile "$P/profile" -datadir "$P/data" -skip-bundled-files -skip-feed-updates -debug-text > "$P/log" 2>&1 &
pid=$!
for x in $(seq 1 82); do
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  sleep 1
done
if kill -0 "$pid" 2>/dev/null; then
  kill -TERM "$pid"
  echo "Integration test timed out. See $P/log"
  exit 1
fi
wait "$pid"
cat "$P/result.json"
test -f "$P/success"
