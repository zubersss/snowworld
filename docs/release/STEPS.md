# From here to the App Store, with an iPhone and no Mac

Everything below is done in a browser or in an app on the iPhone. Costs were read on the companies' own pages on December 31, 2026. Never send anybody (Claude included) a password, a key file or a code: they are typed only into the pages named here.

## What it costs
- **Apple Developer Program:** USD 99 a year. Nothing can reach TestFlight or the App Store without it.
- **Codemagic:** free up to 250 minutes a month on its small Macs with a personal account. One build takes roughly 15 of them. Do not add a card and it can never cost anything.
- **GitHub, AdMob:** free. Apple keeps its share of each Premium sale.

## 1. Join Apple's developer program (once; Apple needs up to a few days)
1. On the iPhone, get the **Apple Developer** app, sign in, **Account**, **Enroll now**. The Apple Account needs two-factor sign-in, and you must be of legal age where you live.
2. As a single person your own legal name stands on the App Store as the seller. A company name needs a registered company.
3. In a browser: appstoreconnect.apple.com, **Business**. Accept the **Paid Apps** agreement and fill in tax and bank details. Premium can't be sold before that says Active.
4. Same place: say whether you are a trader under the EU's Digital Services Act. Without an answer the game is not shown in the EU. If you earn money with it, you most likely are one, and Apple then shows a contact address, phone and mail on the page in the EU. Think about which ones you want shown.

## 2. Tell Apple about the game (about 15 minutes)
1. developer.apple.com, **Certificates, Identifiers & Profiles**, **Identifiers**, **+**, App IDs, App. Bundle ID, explicit: `com.zubersss.magusvalley`. It can never be changed after the first upload, so say now if you want another one. In-App Purchase is already ticked.
2. appstoreconnect.apple.com, **Apps**, **+**, **New app**: iOS, name **Magus Valley**, that bundle ID, SKU `magus-valley-1`.
3. In the app, **Monetization**, **In-App Purchases**, **+**: Non-consumable, product ID `com.zubersss.magusvalley.premium`, price USD 2.99. The texts are in `docs/store/listing.md`.

## 3. Let Codemagic build and sign it (about 20 minutes, once)
1. App Store Connect, **Users and Access**, **Integrations**, **App Store Connect API**, **+**: any name, role **App Manager**. Download the key file. It can be downloaded only once.
2. codemagic.io, sign up with GitHub, personal account, and give it only the repository `snowworld`.
3. **Teams**, Personal account, **Integrations**, **Developer Portal**, **Manage keys**: add the key file with its two numbers. Call it exactly `magus_valley`.
4. **codemagic.yaml settings**, **Code signing identities**: under iOS certificates **Generate certificate** (Apple Distribution). At developer.apple.com, **Profiles**, **+**, App Store Connect, choose the app and that certificate; back in Codemagic, **iOS provisioning profiles**, **Fetch profiles**.
5. Add the application `snowworld`, branch `claude/magus-valley-ios-release-krbepb`, **Start new build**, **1. Test build for your iPhone (TestFlight)**.

## 4. Play it on your iPhone 15
1. App Store Connect, your app, **TestFlight**, **Internal testing**, **+**, add yourself. No review is needed for that.
2. Get Apple's **TestFlight** app on the iPhone and install Magus Valley from it.
3. In the game: **Settings**, **Speed test**. It takes about eight minutes; keep the game open and the phone out of its charger. Send the text it shows. These are the first true numbers for your phone.
4. Work through "Only on your iPhone" in `docs/release/CHECKLIST.md`. Purchases in TestFlight are free, and the ads are Google's test ads.

## 5. The ad that earns money (when the test build is good)
1. admob.google.com, sign up. Tax and bank details again.
2. **Apps**, **Add app**: iOS, not yet listed, Magus Valley. Then **Ad units**, **Rewarded**, name "Rise again", reward 1 rise.
3. **Privacy & messaging**, **European regulations**: make the message for the game and publish it. Without it nobody in Europe gets an ad.
4. **Blocking controls**: highest content rating T (Teen).
5. In Codemagic, the application, **Environment variables**, group `magus_release`: `ADMOB_APP_ID` (with ~), `ADMOB_REWARDED_UNIT` (with /), `SUPPORT_PAGE`, `PRIVACY_PAGE`. The release build refuses to start without them, and refuses the test numbers.
6. Never press your own real ads. AdMob closes accounts for it. The TestFlight build uses test ads for that reason.
7. When the game is in the store: link it in AdMob, and put the line AdMob gives you into a file `app-ads.txt` on the website named on the App Store page.

## 6. Two web pages
Apple asks for a page with help and one with the privacy policy. Drafts: `docs/store/support.md` and `docs/store/privacy.md`. They need your support address and your yes, then they can be put online for free (GitHub Pages, for one).

## 7. Hand it in
1. Codemagic, **2. The build for the App Store**. It uploads and stops there.
2. App Store Connect: the texts from `docs/store/listing.md`, the pictures from `docs/store/screenshots`, the age questions, the answers from `docs/store/app-privacy.md`, the build, and the Premium purchase added to this version.
3. **Add for Review** is yours to press. Choose **Manually release this version**, and it stays hidden until you say so.
