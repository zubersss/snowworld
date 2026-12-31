#!/bin/bash
# watch.sh UDID app seconds : opens the app in a simulator, notes down every few seconds what the game says of itself, and takes pictures. For GitHub's build machine.
U=$1; APP=$2; LONG=${3:-240}; ID=com.zubersss.magusvalley; mkdir -p out
xcrun simctl boot $U 2>/dev/null; xcrun simctl bootstatus $U -b > /dev/null; xcrun simctl install $U "$APP"
SIMCTL_CHILD_VALLEY_QUERY="$QUERY" xcrun simctl launch $U $ID; T0=$(date +%s); LAST=''; N=0; : > out/watch.txt
while [ $(( $(date +%s) - T0 )) -lt $LONG ]; do
  sleep 5; R="$(xcrun simctl get_app_container $U $ID data)/Documents/report.json"; EL=$(( $(date +%s) - T0 ))
  NOW=$(python3 -c "import json,sys; r=json.load(open(sys.argv[1])); print(r.get('mode'), r.get('step'), r.get('loaded'), 'fps', r.get('fps'), 'rung', r.get('rung'), 'mb', r.get('mb'), r.get('errors'), r.get('open'), r.get('answers'))" "$R" 2>/dev/null)
  [ "$NOW" != "$LAST" ] && echo "$EL s: $NOW" >> out/watch.txt; LAST="$NOW"
  if [ $((EL / 30)) -gt $N ] ; then N=$((EL / 30)); xcrun simctl io $U screenshot --type=png out/shot-$N.png > shot.txt 2>&1 || echo "$EL s: no picture: $(tail -1 shot.txt)" >> out/watch.txt; fi
  xcrun simctl spawn $U launchctl list 2>/dev/null | grep -q $ID || { echo "$EL s: the app is gone" >> out/watch.txt; break; }
done
ps -axo rss,pcpu,comm | grep -iE 'WebKit|MagusValley' | grep -v grep | awk '{print int($1/1024)" MB "$2"% "$3}' >> out/watch.txt; cp "$R" out/report.json 2>/dev/null
xcrun simctl spawn $U log show --last ${LONG}s --style compact --predicate 'process CONTAINS "WebKit" AND (messageType == error OR messageType == fault)' 2>/dev/null | cut -c1-260 | sort -k4 | uniq -c -f3 | sort -rn | head -40 > out/webkit.txt
