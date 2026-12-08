#!/usr/bin/env bash
set -euo pipefail
mkdir -p mobile/qa-output
trap 'adb exec-out screencap -p > mobile/qa-output/final.png || true; adb logcat -d -s AndroidRuntime Capacitor/Console Capacitor chromium > mobile/qa-output/logcat.txt || true; adb logcat -b crash -d > mobile/qa-output/crash.txt || true; adb shell dumpsys activity activities > mobile/qa-output/activities.txt || true; adb logcat -d -s ActivityTaskManager ActivityManager > mobile/qa-output/activity-log.txt || true; cp /tmp/finance-qa.xml mobile/qa-output/ui.xml 2>/dev/null || true' EXIT
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell wm size 1080x2400
adb shell wm density 420
adb shell settings put secure show_ime_with_hard_keyboard 1
sleep 5
adb logcat -b crash -c
adb shell am start -W -n com.whesllysowza.financaspremium/com.financas.controle.MainActivity
sleep 5
launcher_retries=0
dump(){ adb shell uiautomator dump /sdcard/finance-qa.xml >/dev/null; adb pull /sdcard/finance-qa.xml /tmp/finance-qa.xml >/dev/null; }
focus_field(){ python3 - "$1" <<'PY'
import sys,re,xml.etree.ElementTree as ET,subprocess
nodes=ET.parse('/tmp/finance-qa.xml').iter('node')
fields=[n for n in nodes if n.get('class')=='android.widget.EditText']
i=int(sys.argv[1])
assert len(fields)>i, 'Login fields not visible'
x1,y1,x2,y2=map(int,re.findall(r'\d+',fields[i].get('bounds')))
assert x2>x1 and y2>y1
subprocess.run(['adb','shell','input','tap',str((x1+x2)//2),str((y1+y2)//2)],check=True)
PY
}
for attempt in $(seq 1 25); do
  dump || true
  # Recover only from the emulator launcher ANR, never dismiss an ANR in the tested app.
  if grep -q "Pixel Launcher isn't responding" /tmp/finance-qa.xml; then
    python3 - <<'PY'
import re,subprocess,xml.etree.ElementTree as ET
for n in ET.parse('/tmp/finance-qa.xml').iter('node'):
    if n.get('resource-id')=='android:id/aerr_close':
        x1,y1,x2,y2=map(int,re.findall(r'\d+',n.get('bounds')))
        subprocess.run(['adb','shell','input','tap',str((x1+x2)//2),str((y1+y2)//2)],check=True)
        break
PY
    adb shell am start -W -n com.whesllysowza.financaspremium/com.financas.controle.MainActivity
    sleep 3
    continue
  fi
  # A launcher in front of our app is not the login screen. Retry foreground
  # launch only when the launcher owns the UI, and never ignore an app crash.
  if grep -q 'package="com.google.android.apps.nexuslauncher"' /tmp/finance-qa.xml && ! grep -q 'package="com.whesllysowza.financaspremium"' /tmp/finance-qa.xml; then
    if adb logcat -b crash -d | grep -Fq 'com.whesllysowza.financaspremium'; then
      echo "App crash detected during launch"; exit 1
    fi
    if [ "$launcher_retries" -lt 2 ]; then
      launcher_retries=$((launcher_retries+1))
      echo "Launcher owns foreground; reopening app ($launcher_retries/2)"
      adb shell am start -W -n com.whesllysowza.financaspremium/com.financas.controle.MainActivity
      sleep 5
      continue
    fi
  fi
  if grep -q 'android.widget.EditText' /tmp/finance-qa.xml && grep -q 'package="com.whesllysowza.financaspremium"' /tmp/finance-qa.xml; then break; fi
  sleep 3
done
adb exec-out screencap -p > mobile/qa-output/login.png
focus_field 0
sleep 2
adb shell input text qa-test@example.invalid
sleep 2
dump
grep -q 'qa-test@example.invalid' /tmp/finance-qa.xml
adb exec-out screencap -p > mobile/qa-output/email-keyboard.png
adb shell input keyevent 4
sleep 2
dump
focus_field 1
sleep 2
adb shell input text TestOnly123
sleep 2
dump
python3 - <<'PY'
import xml.etree.ElementTree as ET
nodes=list(ET.parse('/tmp/finance-qa.xml').iter('node'))
assert any(n.get('class')=='android.widget.EditText' and n.get('password')=='true' and n.get('focused')=='true' for n in nodes), 'Password field lost during keyboard input'
PY
adb exec-out screencap -p > mobile/qa-output/password-keyboard.png
adb shell input keyevent 4
echo 'Keyboard smoke test passed; no real credentials used.'
