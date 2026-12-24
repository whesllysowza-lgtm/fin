#!/usr/bin/env bash
set -euo pipefail
mkdir -p mobile/qa-output
app=com.whesllysowza.financaspremium
signed_apk=android/app/build/outputs/apk/debug/app-debug.apk

adb install "$RUNNER_TEMP/finance-previous.apk"
first_install=$(adb shell dumpsys package "$app" | sed -n 's/^[[:space:]]*firstInstallTime=//p' | tr -d '\r')
test -n "$first_install"
# Reproduce a retained old alias on the disposable userdebug emulator.
# Production APKs do not let the ordinary shell change their component state.
adb root || true
adb wait-for-device
if [ "$(adb shell id -u | tr -d '\r')" = 0 ]; then
  adb shell pm enable "$app/com.financas.controle.LauncherViolet"
  adb shell pm disable "$app/com.financas.controle.LauncherOriginal"
  adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$app" | grep -F 'LauncherViolet'
  adb unroot
  adb wait-for-device
else
  echo '::notice::Root unavailable on this emulator; signed upgrade tests the default old alias, and instrumentation covers all retained alias states.'
fi
adb install -r "$signed_apk"
# New APK must expose the unique new component before any activity opens, despite persisted state.
adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$app" | grep -F 'LauncherPremiumPetrol'
adb shell cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$app" | tee mobile/qa-output/launcher-after-upgrade.txt
test "$(grep -c 'com.financas.controle.Launcher' mobile/qa-output/launcher-after-upgrade.txt)" -eq 1
adb shell am start -W -n "$app/com.financas.controle.LauncherPremiumPetrol"
after_upgrade=$(adb shell dumpsys package "$app" | sed -n 's/^[[:space:]]*firstInstallTime=//p' | tr -d '\r')
test "$first_install" = "$after_upgrade"
echo '::notice::Official APK updated the previous signed version in place.'
bash mobile/test-keyboard.sh

# Also reproduce an upgrade from the last release with the drawable-based application icon.
baseline="$RUNNER_TEMP/finance-1.95.apk"
curl -fsSL --retry 3 --max-time 90 "https://github.com/whesllysowza-lgtm/fin/releases/download/android-v106/Financas-Premium.apk" -o "$baseline"
echo "146250e6f23fdba97ed1af1543628348dc7ded48b3c8b0b5c86a1e528bd5c7bf  $baseline" | sha256sum -c -
adb uninstall "$app"
adb install "$baseline"
adb shell am start -W -n "$app/com.financas.controle.LauncherPremiumPetrol"
adb shell input keyevent KEYCODE_HOME
adb install -r "$signed_apk"
adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$app" | grep -F 'LauncherPremiumPetrol'
adb shell am start -W -n "$app/com.financas.controle.LauncherPremiumPetrol" | grep -F 'Status: ok'
echo '::notice::Signed upgrade from 1.95 launched successfully.'

# Switch the disposable emulator to the debug build for instrumentation.
adb uninstall "$app"
adb install "$RUNNER_TEMP/finance-debug-qa.apk"
adb install android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w "$app.test/androidx.test.runner.AndroidJUnitRunner" |
  tee mobile/qa-output/instrumentation.txt
result=$(grep -Em1 '^OK \(2 tests\)' mobile/qa-output/instrumentation.txt)
echo "::notice::Android instrumentation: $result"
