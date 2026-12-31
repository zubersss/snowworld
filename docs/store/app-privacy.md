# Answers for "App Privacy" in App Store Connect

What the app itself sends anywhere: nothing. What Google's ad software collects once somebody watches the ad has to be declared by us. Read from Google's page "Prepare for Apple's App Store data disclosure requirements" (developers.google.com/admob/ios/privacy/data-disclosure) on December 31, 2026, with what this game has switched off.

**Do you or your partners collect data from this app?** Yes.

| Kind of data | Used for | Linked to the user? | Used to track? |
|---|---|---|---|
| Identifiers: Device ID | Third-party advertising | No | No |
| Usage data: Product interaction | Third-party advertising | No | No |
| Usage data: Advertising data | Third-party advertising | No | No |
| Diagnostics: Crash data | Third-party advertising | No | No |
| Diagnostics: Performance data | Third-party advertising | No | No |

Not declared, because it is switched off in `Ads.swift` or never asked for: the advertising identifier (no tracking question is asked), approximate place (`coarseLocationCollectionEnabled = false`).

Apple's rule is to declare it even though only players who choose the ad are touched by it. If anything in `Ads.swift` changes, this page, `privacy.md` and the privacy text in `src/app/texts.js` have to change with it.

Privacy manifest of the app: `ios/MagusValley/PrivacyInfo.xcprivacy` (no tracking; UserDefaults, reason CA92.1). Google's packages bring their own.
