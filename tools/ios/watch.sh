#!/bin/bash
# watch.sh UDID app seconds : opens the app in a simulator, notes down every few seconds what the game says of itself, and takes a picture whenever it shows something new. For GitHub's build machine.
U=$1; APP=$2; LONG=${3:-240}; ID=com.zubersss.magusvalley; mkdir -p out
xcrun simctl boot $U 2>/dev/null; xcrun simctl bootstatus $U -b > /dev/null; xcrun simctl install $U "$APP"
SIMCTL_CHILD_VALLEY_QUERY="$QUERY" xcrun simctl launch $U $ID; T0=$(date +%s); LAST=''; N=0; SEEN=''; : > out/watch.txt
shot() { xcrun simctl io $U screenshot --type=png out/$1.png > shot.txt 2>&1 || echo "$EL s: no picture: $(tail -1 shot.txt)" >> out/watch.txt; }
while [ $(( $(date +%s) - T0 )) -lt $LONG ]; do
  sleep 2; R="$(xcrun simctl get_app_container $U $ID data)/Documents/report.json"; EL=$(( $(date +%s) - T0 ))
  NOW=$(python3 -c "import json,sys; r=json.load(open(sys.argv[1])); print(r.get('mode'), r.get('step'), r.get('loaded'), 'screen', r.get('screen'), 'fps', r.get('fps'), 'rung', r.get('rung'), 'dead', r.get('dead'), r.get('errors'), 'late', len(r.get('late') or []))" "$R" 2>/dev/null)
  TOUR=$(python3 -c "import json,sys; print(json.load(open(sys.argv[1])).get('tour') or '')" "$R" 2>/dev/null)
  [ "$NOW" != "$LAST" ] && echo "$EL s: $NOW" >> out/watch.txt; LAST="$NOW"
  if [ -n "$TOUR" ] && [ "$TOUR" != "$SEEN" ]; then SEEN="$TOUR"; N=$((N + 1)); shot $(printf 'tour-%02d-%s' $N "$TOUR"); [ "$TOUR" = over ] && break
  elif [ -z "$TOUR" ] && [ $((EL / 60)) -gt $N ]; then N=$((EL / 60)); shot load-$N; fi
  xcrun simctl spawn $U launchctl list 2>/dev/null | grep -q $ID || { echo "$EL s: the app is gone" >> out/watch.txt; break; }
done
ps -axo rss,pcpu,comm | grep -iE 'WebKit|MagusValley' | grep -v grep | awk '{print int($1/1024)" MB "$2"% "$3}' | cut -c1-90 >> out/watch.txt; cp "$R" out/report.json 2>/dev/null
xcrun simctl spawn $U log show --last ${LONG}s --style compact --predicate 'process CONTAINS "WebKit" AND messageType == fault' 2>/dev/null | cut -c1-200 | tail -12 > out/webkit.txt
