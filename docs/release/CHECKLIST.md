# Release checklist, as of December 31, 2026

Four kinds of lines. **Checked** says how it was checked. **Built, not proven** needs a real iPhone or a real account. Nothing here is a promise about speed on a phone: no number was measured on one yet.

## Checked

| What | How |
|---|---|
| The app builds for a real iPhone | Xcode 26.6 on GitHub's Mac, Release, unsigned, on every push |
| The game loads out of the app itself, with no internet address in it | iPhone 17 simulator, iOS 26.2; `tools/ios/pack.mjs` stops a build that names an outside address |
| Every screen, a run, a pause, a fall and the page after it work in Apple's own web view, with no error | the same simulator walks through them by itself and is photographed. That Mac has no graphics chip strong enough, so the valley's picture was left out there; the picture itself was drawn and looked at on another machine |
| Price, buying, buying twice, restoring, nothing to restore, refund, waiting for a parent, failed payment, no App Store | 9 tests against Apple's StoreKit test store, on GitHub's Mac |
| Google's test ad arrives over the real network; Premium never asks for one | 2 tests, same place |
| The whole way with an ad: fall, press Watch ad, watch Google's real test ad to "Reward granted", close it, and stand up in the same run | done by a test with a thumb on the glass of the simulated iPhone, in the app itself |
| Revive: once in a run, not by a double tap, a late or a foreign answer, a reload or a closed app; 60 % health; five seconds of shelter; hour, crowd and danger unchanged; every kind of ad failure leaves a way on; second fall ends the run | 32 checks in the running game |
| All 36 casts and all ten encounters run without an error | played by script |
| 36 minutes of fighting without a pause: no error, memory as high at the end as at the start | played by script, all powers, up to 34 bodies |
| The game's own thinking takes about 5 thousandths of a second for each picture with a full crowd (99 of 100 under 15) | measured on a cloud computer, not on a phone |
| How hard it is | a practice player that never misses lived 30 minutes and came down to a third of its health twice. People will fall earlier |
| After the loading screen the chip has nothing new to learn, day or night (that is where hitches in a first fight come from) | counted in every cast, 0 found |
| Sounds, scans, fonts and movements may be used in a sold game | `docs/ASSETS.md`: public domain, CC0, OFL, and CMU's motion data with its credit; full licenses are in the app |
| No keys, no real ad numbers in the repository | `git log -p` searched; the release build refuses test numbers |

## Built, not proven

| What | What is missing |
|---|---|
| 60 pictures a second in Smooth, 30 in Cinematic | the speed test on your iPhone 15 |
| Warm phone and Low Power Mode give a simpler picture and a smaller crowd | 20 minutes of play on the phone |
| Haptics, ring switch, notch and Dynamic Island, thumbs on the edges | your hands |
| Europe's consent form | your AdMob account, then the debug switch in `ADS.md` |
| `codemagic.yaml` | your Codemagic and Apple accounts. Its settings step was tried here, the signing could not be |
| Purchase and ad inside TestFlight | your accounts |

## Only on your iPhone
1. Speed test (Settings), send its text.
2. Ten minutes of play in Smooth, ten in Cinematic. Does it stutter, does the phone get hot?
3. Fall, watch the test ad to the end: you stand. Fall again: the run ends.
4. Fall, close the ad early: you stay down and can try again.
5. Airplane mode, fall: a line says an ad needs the internet, and a new run starts.
6. In the ad, swipe the app away. Open it again: the choice is still there.
7. Premium: buy (free in TestFlight), delete the app, install again, Restore purchases.
8. A call or an alarm while you fight: the game stands still and waits.
9. Ring switch off: no sound. Your own music goes on.

## Known flaws
- The store pictures were put together: the valley as this game drew it on another machine at full detail, with the buttons photographed on the simulated iPhone. Apple wants pictures that match the app, so compare them with your own iPhone before you hand them in, and take new ones there if it looks simpler.
- Bushes right in front of the camera show their leaves as flat pieces.
- He can walk through the trunk of a tree that lies on the ground.
- Apple's simulator on GitHub cannot draw the valley, so the real picture inside the app was never seen on Apple hardware by anyone. The first TestFlight build is the first true look.
- The chip cost of four of the twelve powers beside each other (time, space, light, cut) was not measured. The speed test on the phone covers them.

## Needs you
| What | Where it is described |
|---|---|
| Apple's developer program, USD 99 a year, agreements, tax and bank | `STEPS.md` 1 |
| Codemagic account and Apple's upload key, typed in by you | `STEPS.md` 3 |
| AdMob account, the real ad numbers, the message for Europe | `STEPS.md` 5 |
| Your yes to the privacy policy and the support page, and a support address, before they go online | `STEPS.md` 6 |
| Whether the repository stays public. It is public now: anybody can read and copy the code and the pictures | GitHub, the repository's Settings, at the bottom |
| Pressing Add for Review, and later Release | `STEPS.md` 7 |
