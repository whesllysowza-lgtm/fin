#!/usr/bin/env bash
set -euo pipefail
mkdir -p mobile/qa-output
app=com.whesllysowza.financaspremium
signed_apk=android/app/build/outputs/apk/debug/app-debug.apk

adb install "$RUNNER_TEMP/finance-previous.apk"
first_install=$(adb shell dumpsys package "$app" | sed -n 's/^[[:space:]]*firstInstallTime=//p' | tr -d '\r')
test -n "$first_install"
adb install -r "$signed_apk"
after_upgrade=$(adb shell dumpsys package "$app" | sed -n 's/^[[:space:]]*firstInstallTime=//p' | tr -d '\r')
test "$first_install" = "$after_upgrade"
echo '::notice::Official APK updated the previous signed version in place.'
bash mobile/test-keyboard.sh

# Switch the disposable emulator to the debug build for instrumentation.
adb uninstall "$app"
adb install "$RUNNER_TEMP/finance-debug-qa.apk"
adb install android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w "$app.test/androidx.test.runner.AndroidJUnitRunner" |
  tee mobile/qa-output/instrumentation.txt
result=$(grep -Em1 '^OK \(2 tests\)' mobile/qa-output/instrumentation.txt)
echo "::notice::Android instrumentation: $result"
