# The one ad, and Premium: how they work

**The rule.** One rewarded ad, offered on the screen after a first fall, once in a run, never anywhere else. Premium never touches the ad service.

| Where | What |
|---|---|
| `src/main.js` (`ended`, `rise`, `stand`) | who may rise, and that it is written down before he stands |
| `src/app/shop.js` | the game's side: asks once, listens once |
| `ios/MagusValley/Ads.swift` | Google Mobile Ads and Google's consent form; started only on that screen |
| `ios/MagusValley/Shop.swift` | StoreKit 2: price, buying, waiting for approval, restoring, refunds |
| `ios/UnitTests` | tests against Xcode's play store and Google's test ad |

**A rise is given only for Google's "reward earned" event.** The run's own token travels with it, so an answer for another run, a second answer or a late one does nothing. If the phone closes the game right after the reward, the app has kept the token and the same screen offers the rise.

**Numbers.** The repository holds only Google's public test numbers. The real ones are typed into Codemagic (group `magus_release`) and written into `ios/Config/Machine.xcconfig` during the build; `tools/ios/settings.sh` refuses a release with missing or test numbers.

**Private by default.** No tracking question, no advertising identifier, personalized ads off, approximate place off, first-party identifier off, content rating Teen.

**Trying Europe's consent form.** Run the debug app with the environment value `VALLEY_EEA=1`.
