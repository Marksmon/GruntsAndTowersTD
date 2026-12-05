# Design & balance notes

All tunable numbers live at the top of `game/src/sim.js`:

- `BAL` — round timers, coin income, spawn timing, War Fervor escalation, towers, modifiers, grunts and upgrade costs.
- `META` — Gold Ingot rewards, Armory prices, starter kit, and which items each stage's enemy may use.
- `STRATS` — the ten enemy commanders (strategy, preferred units/towers, upgrade order, timing).
- `STAGES` — maps (paths, tower slots), theme, commander, enemy castle HP and commander "thinking" level.

## Core rules
- Both sides get the same coin income each round: `100 + 20(r−1) + 2(r−1)²`. Extra coins come only from kill rewards and the 25% summon bounty.
- If a side summons nothing in a Preparation phase, the opponent gets 60% of that round's income.
- War Fervor: grunt HP +20% per round from round 5, +50% per round after round 30 (sudden death).
- Flyers follow the path; flying only decides which towers can hit them (Catapults can't).
- Catapult is the anti-armor siege tower: +50% damage vs armored grunts (Knight, Cavalry, landed Dragon), ignoring their damage reduction.
- Each tower has 3 thematic modifiers and can carry 2: Archer (Multishot, Poison, Slow), Catapult (Area, Stun, Poison), Mage (Bounce, Slow, Stun).

## Fairness
Enemy grunts and towers use exactly the player's stats. Stage difficulty comes from the commander's strategy, the enemy castle HP and a hidden 0–1 thinking level (coin use, tower placement, upgrades, counters). Each stage's enemy is limited to roughly what a player would have unlocked by then (`META.enemyUnlocks`).

## Testing balance
The sim runs headless in Node. `node game/tests/verify.js 0,1,2,3,4,5,6,7,8,9` plays 120 AI-vs-AI battles per stage with an average-skill AI standing in for the player and prints win rates (target curve: ~85% on stage 1 down to ~30% on stage 10).
