# Magus Valley

Survive as long as you can: a valley in winter, the dead, and twelve powers that move the real ground. Made with three.js and WebGPU, wrapped for iPhone in a small Swift app.

| | |
|---|---|
| Play it while working on it | `npm install`, `npm run dev` |
| The files for the iPhone app | `npm run build:ios` (writes `ios/www`) |
| The iPhone app | `ios/` (Swift, iOS 26 and later). `python3 tools/ios/project.py` writes the Xcode project afresh after a Swift file is added |
| Build and test without a Mac | `.github/workflows` (every push: compiles, plays, tests the shop and the ad), `codemagic.yaml` (signed builds for TestFlight and the App Store) |
| From here to the App Store | [docs/release/STEPS.md](docs/release/STEPS.md), [CHECKLIST.md](docs/release/CHECKLIST.md), [ADS.md](docs/release/ADS.md) |
| Texts for the App Store | [docs/store](docs/store) |
| How the game works | [docs/GAME.md](docs/GAME.md), [docs/POWERS.md](docs/POWERS.md) |
| Where everything comes from | [docs/ASSETS.md](docs/ASSETS.md) |

The code and the pictures made for this game belong to its owner. Nothing here gives permission to copy the game.
