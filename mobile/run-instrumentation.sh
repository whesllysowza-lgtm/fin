#!/usr/bin/env bash
set -euo pipefail
mkdir -p mobile/qa-output
app=com.whesllysowza.financaspremium
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w "$app.test/androidx.test.runner.AndroidJUnitRunner" |
  tee mobile/qa-output/instrumentation.txt
grep -Eq '^OK \([1-9][0-9]* tests?\)' mobile/qa-output/instrumentation.txt
bash mobile/test-keyboard.sh
