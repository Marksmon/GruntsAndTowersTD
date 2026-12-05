# Grunts & Towers TD

A landscape mobile tower-defense / tower-offense game. Each stage puts two mirrored realms side by side: build towers to defend your castle, summon grunts to march on the enemy's, and destroy their castle before yours falls.

- **Play in the browser:** open `dist/index.html` (or the published build: https://claude.ai/artifact/VYgfEeHkBQiYfbgHg4Pfyg)
- **Android:** download the APK from this repo's **Releases** page (tagged versions) or from the latest **Actions → Build Android APK** run (every push)

![icon](docs/icon-512.png)

## How a battle works
- Rounds alternate **Preparation (30 s)** and **Execution (60 s)**. In Preparation you build/upgrade towers and summon grunts with **coins**; in Execution both armies march at once.
- **During Execution** you can still **reinforce** (summon grunts until 0:10 is left; they join the back of the line) and **upgrade existing towers** (no building or selling), using only the coins you held when Execution began.
- Grunts spawn one at a time in the order bought. Grunts still alive when Execution ends **freeze** (HP and status effects kept) and resume next round.
- Summoning pays back 25% of a grunt's price when it marches out; summoning nothing all round (Preparation or Execution) hands the enemy a big bounty.
- 5 towers (Archer, Catapult, Mage, Ballista, War Bell), 9 grunts (Knight, Rogue, Cavalry, Gargoyle, Bats, Dragon, Battering Ram, War Priest, Sapper), 2 of 3 modifiers per tower, grunt HP/Skill/Count upgrades. Enemy commanders use the Ballista, War Bell, Ram, Priest and Sapper from chapter 2.
- **5 chapters × 10 stages** (The Borderlands, Frozen North, Ashen Frontier, Shadow Wilds, Dragon Realm), each stage with its own map and named enemy commander. Win a stage to open the next; win a chapter's stage 10 to open the next chapter.
- Enemies use exactly the same units and stats as you, and each stage's enemy arsenal is fixed. Commanders get smarter as the campaign goes on: their thinking level rises and tactics unlock (finishing blows, Reinforcements, army upgrades, mid-wave tower upgrades, modifier focus). Enemy coins are hidden; only castle HP is shown.

## Progression
- **Gold Ingots** are earned from battles (more on harder stages, ×2 on a first clear) and spent in the **Armory** on permanent unlocks.
- Starter kit: Archer, Catapult, Knight, Rogue, Bats. Everything else (Mage Tower, Ballista, War Bell, Cavalry, Gargoyle, Dragon, Battering Ram, War Priest, Sapper, each tower modifier, each grunt skill) is unlocked with ingots.
- Progress is saved on the device.

## Project layout
| Path | What |
|---|---|
| `game/src/sim.js` | Battle simulation, AI commanders, balance tables (`BAL`, `META`, `STRATS`, `STAGES`) — pure logic, runs in Node too |
| `game/src/ui.js` | Canvas rendering, panels, menus, input |
| `game/src/shell.html` | Page shell and styles |
| `game/build.py` | Bundles everything into `dist/index.html` |
| `game/tests/` | Headless AI-vs-AI balance scripts (`node game/tests/winrates.js 100 0,1,2` — stage indexes 0–49) |
| `android/` | Native Android wrapper (WebView, landscape, full-screen) that ships `dist/index.html` as its asset |
| `.github/workflows/android.yml` | Builds debug + release APKs on GitHub |
| `docs/DESIGN.md` | Rules, balance tables, chapter table and test results |

## Building
```bash
python3 game/build.py                      # -> dist/index.html
cd android && gradle assembleDebug         # needs JDK 17 + Android SDK (API 35); APK in app/build/outputs/apk/
```
Or just push: GitHub Actions builds the APKs. To publish a release: `git tag v0.8.0 && git push origin v0.8.0`.

### Signing (optional)
Without secrets, the release APK is signed with a debug key — fine for installing on your own phones, not for the Play Store. To sign with your own key, add these repository secrets: `KEYSTORE_BASE64` (base64 of your `.jks`), `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`.

## Installing the APK
Download the `.apk` on your phone, open it, and allow installing from that source when Android asks.
