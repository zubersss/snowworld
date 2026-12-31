#!/bin/bash
# settings.sh testflight|release : for Codemagic. Writes ios/Config/Machine.xcconfig out of the build's own variables, and refuses a release that would earn nothing or lead nowhere.
set -e; OUT=ios/Config/Machine.xcconfig; url() { echo "${1//\/\//\$(SLASH)\$(SLASH)}"; }
echo "CURRENT_PROJECT_VERSION = ${PROJECT_BUILD_NUMBER:?the build machine gives this}" > $OUT
if [ "$1" = release ]; then
  for V in ADMOB_APP_ID ADMOB_REWARDED_UNIT SUPPORT_PAGE PRIVACY_PAGE; do [ -n "${!V}" ] || { echo "Missing: $V. Add it in Codemagic, in the group magus_release."; exit 1; }; done
  case "$ADMOB_APP_ID$ADMOB_REWARDED_UNIT" in *3940256099942544*) echo "These are Google's test numbers. The App Store build needs the real ones from your AdMob account."; exit 1;; esac
  echo "$ADMOB_APP_ID" | grep -qE '^ca-app-pub-[0-9]{16}~[0-9]{10}$' || { echo "ADMOB_APP_ID should look like ca-app-pub-0000000000000000~0000000000"; exit 1; }
  echo "$ADMOB_REWARDED_UNIT" | grep -qE '^ca-app-pub-[0-9]{16}/[0-9]{10}$' || { echo "ADMOB_REWARDED_UNIT should look like ca-app-pub-0000000000000000/0000000000"; exit 1; }
  printf 'ADMOB_APP_ID = %s\nADMOB_REWARDED_UNIT = %s\n' "$ADMOB_APP_ID" "$ADMOB_REWARDED_UNIT" >> $OUT
fi
[ -n "$SUPPORT_PAGE" ] && echo "SUPPORT_PAGE = $(url "$SUPPORT_PAGE")" >> $OUT; [ -n "$PRIVACY_PAGE" ] && echo "PRIVACY_PAGE = $(url "$PRIVACY_PAGE")" >> $OUT
echo "Build $PROJECT_BUILD_NUMBER, $1"
