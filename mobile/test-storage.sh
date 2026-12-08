#!/usr/bin/env bash
set -euo pipefail
mkdir -p mobile/storage-qa-output
adb wait-for-device
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w -e class com.financas.controle.FinanceStorageInstrumentedTest com.whesllysowza.financaspremium.test/androidx.test.runner.AndroidJUnitRunner | tee mobile/storage-qa-output/instrumentation.txt
grep -E 'OK \(1 test\)' mobile/storage-qa-output/instrumentation.txt
