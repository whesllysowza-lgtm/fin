#!/usr/bin/env bash
set -euo pipefail
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -W -n com.financas.controle/.MainActivity
sleep 12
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
dump
focus_field 0
sleep 2
adb shell input text qa-test@example.invalid
sleep 2
dump
grep -q 'qa-test@example.invalid' /tmp/finance-qa.xml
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
adb shell input keyevent 4
echo 'Keyboard smoke test passed; no real credentials used.'
