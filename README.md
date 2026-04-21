# Offline Arcade

Open `index.html` directly in Chrome or Edge to play the arcade offline on desktop or mobile browser.

Included games:
- Snake
- Chess
- Checkers
- Racing
- Block Stacker
- Pong
- Breakout
- Minesweeper
- Connect Four
- Reversi

What is included:
- Fully local play with no package install or internet requirement.
- Profiles, saves, settings, achievements, and records stored in `localStorage` under `offlineArcade.v1`.
- Customizable themes, layout density, board sizing, touch-control layout, and chess visuals.
- Mobile touch controls for the real-time games, mobile utility controls for Chess, and touch flagging for Minesweeper.
- A PWA manifest and service worker for hosted installs.

Verification:
- Open `test.html` to run the built-in self-test page.
- The test page checks the registered game library plus key Chess, Checkers, Minesweeper, Block Stacker, Pong, Breakout, Racing, Connect Four, and Reversi behavior.

Phone and distribution builds:
- Run `.\build-mobile-package.ps1` from the project folder.
- The script creates `dist\arcade-vault-mobile.html`, a single self-contained file you can send to a phone and open in a mobile browser.
- The script also creates `dist\offline-arcade-pwa-package.zip`, which is the hosted package for HTTPS upload and Android PWA installation.
- Run `.\build-apk.ps1` to generate `dist\offline-arcade-debug.apk`, a signed debug APK that you can install directly on an Android phone.

Play Store note:
- This project is prepared for browser, PWA, and direct APK installs now.
- The generated APK is debug-signed for direct device install. A Google Play upload would still need a release signing key and store-ready signing/release steps.
