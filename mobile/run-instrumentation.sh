#!/usr/bin/env bash
set -euo pipefail
mkdir -p mobile/qa-output
app=com.whesllysowza.financaspremium
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
instrumentation_status=0
adb shell am instrument -w "$app.test/androidx.test.runner.AndroidJUnitRunner" |
  tee mobile/qa-output/instrumentation.txt || instrumentation_status=$?
if result=$(grep -Em1 '^OK \([1-9][0-9]* tests?\)' mobile/qa-output/instrumentation.txt); then
  echo "::notice::Android instrumentation: $result"
else
  echo "::error::Android instrumentation did not complete successfully"
  instrumentation_status=1
fi
if bash mobile/test-keyboard.sh; then
  echo "::notice::Android keyboard smoke test passed"
else
  echo "::error::Android keyboard smoke test failed"
  exit 1
fi
exit "$instrumentation_status"
