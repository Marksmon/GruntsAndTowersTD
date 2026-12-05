# Grunts & Towers TD — Battle Sim Rules & Balance (v13, Dec 2026)

Playable build: https://claude.ai/artifact/VYgfEeHkBQiYfbgHg4Pfyg (landscape mobile web prototype). Source: `game/src/` (`sim.js` holds `BAL`, `META`, `STRATS`, `CHAPTERS` and `STAGES`).

Focus: single-player, player vs AI. No PvP for now.

## Two currencies
- **Coins** exist only inside a battle: equal income for both sides each round, reset every stage.
- **Gold Ingots** are earned from battles and spent in the **Armory** (main menu) on permanent unlocks. Saved on the device.

## Main menu
- **Campaign** tab: the 10 stage cards (commander, enemy castle HP, difficulty bar, ingot reward). A stage is playable only after the previous stage has been **won** (a loss or draw doesn't unlock it); locked cards say "Locked · beat stage N first". Enforced in `stagePlayable()` and `startBattle()`.
- **Armory** tab: Gold Ingot shop. Purchases need a second tap to confirm. Includes a "Reset progress" button (also two taps).

## Armory & unlocks
**Starter kit (free):** Archer Tower, Catapult · Knight, Rogue, Bats. Start with **25 Gold Ingots**.

| Unlock | Ingots | Requires |
|---|---|---|
| Mage Tower | 60 | — |
| Cavalry | 50 | — |
| Gargoyle | 60 | — |
| Dragon (still joins battles from round 5) | 150 | — |
| Archer: Poison / Slow / Multishot | 25 / 25 / 35 | — |
| Catapult: Area / Poison / Stun | 25 / 30 / 40 | — |
| Mage: Bounce / Slow / Stun | 35 / 30 / 40 | Mage Tower |
| Skill: Knight / Rogue / Bats | 30 each | — |
| Skill: Cavalry / Gargoyle / Dragon | 40 / 40 / 60 | that grunt |

- Locked modifiers can't be bought on that tower in battle; a tower still carries at most 2 of its 3 modifiers.
- A skill unlock enables that grunt's **Skill** upgrade track in battle. Base abilities (Rogue dodge, Cavalry taunt, Dragon roar) always work. HP and Count upgrades, and tower Damage/Speed upgrades, are always available.
- Everything costs **835 ingots** in total.

**Ingot rewards:** win = 15 + 5 × stage number (stage 1: 20 … stage 10: 65), **×2 on a stage's first clear**; loss = 4 + stage index (4 … 13). First clears of all 10 stages pay **850 ingots**.

## Fairness rule
Enemy grunts and towers use exactly the same stats, costs, upgrades and coin income as the player's. Stage difficulty comes only from:
1. the enemy commander's **strategy**,
2. the **enemy castle HP** (shown on the stage card),
3. how well the commander **thinks** (hidden 0–1 value: how fully it spends its coins and how well it places towers),
4. which **tactics** it has unlocked (by stage number, below).

**Enemy arsenal is static per stage (design decision, v8):** each commander uses a fixed arsenal, whatever the player owns, so every player faces the same stage. If the enemy has Gargoyles and you don't, so be it. Shown in the Scout tab.

| Stage | Enemy may also use |
|---|---|
| 1 | Starter kit only |
| 2 | + Archer Poison/Slow, Catapult Area, Knight skill |
| 3 | + Mage Tower, Cavalry, Mage Bounce, Rogue and Bats skills |
| 4 | + Archer Multishot, Catapult Stun, Mage Slow, Cavalry skill |
| 5+ | Everything (Gargoyle, Dragon, all modifiers and skills) |

## Commanders get smarter as the campaign goes on (v8)
- **Thinking never drops** from one stage to the next: 0.2 → 0.5 across the campaign.
- **Tactics unlock by stage number** (`hasTac(cfg, n)`; enemy `cfg.tac` = stage number):

| From stage | Tactic | Measured effect |
|---|---|---|
| 3 | **Finisher / last stand:** goes ≥ 80% offence when your castle is ≤ 10 HP or its grunts on your field already threaten 60% of your castle; drops to ≤ 35% offence when its own castle is ≤ 8 and behind | Small AI gain on stages 5–6 |
| 4 | **Reinforcements:** when its grunts are past 70% of your path and threaten real castle damage, it spends up to 30% of its usable coins on its lead grunt type (hoarding commanders, Siege Master and Dragon Lord, never do) | Neutral on win rates (a first version that spent 50% on any push made the AI weaker: stage 8 player wins 32% → 70%); about 34 AI Reinforcement summons per battle |
| 5 | **Army discipline:** upgrades its core grunt type every round from round 3 (was a random 35–75% chance) | Largest AI gain: stages 9–10 player win rate −15 to −18 points |
| 6 | **Shore up:** when your grunts pass 75% of its path, spends up to 20% of its usable coins on Damage/Speed upgrades for the towers that can hit them (hoarding commanders never do) | Stages 6–10 player win rate about −2 to −6 points; a 40% version was much stronger (stage 8 32% → 19%) |
| 7 | **Modifier focus:** commits to each tower's strongest modifiers (Archer Multishot → Poison, Catapult Area → Stun, Mage Bounce → Stun) | AI gain on stages 9–10 (−4 to −7 points) |

Tested and rejected (each made the AI weaker in the sim): tanks-first spawn order (grunts don't block each other, so fast units overtake anyway), switching towers to "Strong" targeting against heavy armies, selling Catapults against flyer-heavy armies, building on top of frozen grunts (no effect), "fewer, stronger towers", and letting themed commanders counter-pick more.

## Battle flow
- Each stage has 2 mirrored maps: **your realm** (your castle + towers, enemy grunts attack) and the **enemy realm**.
- Round = **Preparation (30 s)** then **Execution (60 s)**, each with its own countdown. Ready ends Prep early; Execution ends early when the field and both spawn lines are empty. Fast-forward 1×/2×/3× (Execution only).
- Prep screen: right half becomes the command panel (Towers / Barracks / Scout). Execution: right half shows the enemy realm.
- Summons spawn **one at a time, in the order bought**, alternating summon circles. Base gap 0.7 s, shrinking as the line grows (`× 20/(n+20)`, min 0.35 s), all ÷ speed multiplier so spacing on the path stays constant.
- **All grunts, flyers included, follow the path.** Grunts don't block each other. Flying only decides which towers can hit them (Catapults can't).
- When Execution time runs out, grunts on the field **freeze** (HP, position, poison/slow/stun timers all kept) and resume next Execution. Unspawned summons stay in line, ahead of new purchases.
- Your castle HP **40**. Enemy castle HP depends on the stage (10 → 50). A castle reaching 0 ends the battle. Round cap 40 (winner on castle HP).
- Unspent coins carry over within a battle. Sell refunds 60%.

## Reinforcements (summoning during Execution, v9)
- During Execution either side may summon grunts from the **Reinforce bar** (under the enemy realm). No limit per round.
- Reinforcements join the **back of the waiting line**; if the line is empty they march out at once. They can't be cancelled.
- Summoning closes when **10 s** are left on the Execution clock (`BAL.reinforceCutoff`).
- Only coins held **when Execution began** can be spent (`side.execBudget`). Kill rewards and summon bounties earned during Execution are kept but can't be used until the next round. The HUD shows "usable N".
- A Reinforcement counts as summoning for the round, so it cancels the idle army penalty. The idle check now runs at the **end of Execution** (no summon in Preparation or Execution → opponent gets 60% of that round's income).
- Same price and 25% summon bounty as Preparation summons.

## Upgrading towers during Execution (v10)
- During Execution you can **upgrade existing towers** (Damage, Speed and modifier levels): tap your tower and the bar under the enemy realm switches to its upgrades. **No building and no selling** in Execution.
- Paid from the same **usable coins** as Reinforcements (coins held when Execution began). No 10 s cutoff for upgrades.
- Targeting can still be changed at any time.

## Coins & escalation (in battle)
| | Value |
|---|---|
| Income (both sides, same) | 100 + 20(r−1) + 2(r−1)² → R1 100, R5 212, R10 442, R15 772 |
| Kill reward | Paid to the defender for each enemy grunt killed (table below) |
| Summon bounty | 25% of a summon's price paid back to its owner when that grunt marches onto the field |
| Idle army penalty | If a side summons nothing all round (Preparation or Execution), the **opponent** gets 60% of that round's income, paid at the end of Execution |
| War Fervor | Grunt HP +20% per round from round 5; **sudden death** adds +50% per round after round 30 |

## Towers
| Tower | Cost | Dmg | Attack every | Range | Targets | Built-in | Modifiers (pick 2 of 3) |
|---|---|---|---|---|---|---|---|
| Archer | 50 | 9 | 0.6 s | 150 | Air + Ground | — | Multishot, Poison, Slow |
| Catapult | 75 | 34 | 2.0 s | 190 | Ground | Splash 60; **Siege: +50% vs armored and ignores their damage reduction** | Area, Stun, Poison |
| Mage | 80 | 15 | 1.25 s | 150 | Air + Ground | Bounce ×2 (80% per hop) | Bounce, Slow, Stun |

- Armored grunts: Knight, Cavalry, and Dragon once it lands.
- Damage upgrade: +30%/lvl; Attack-speed upgrade: +15% rate/lvl; 5 levels each, cost 30/50/75/105/140 × tower multiplier (Archer 1.0, Catapult 1.2, Mage 1.3).
- Modifier levels 1/2/3 cost 45/80/120 × multiplier.
  - Poison 5/10/16 dmg/s for 3 s · Slow 25/35/45% for 1.5 s · Stun 8/14/20% chance, 0.7 s (half on Dragon)
  - Area: Catapult +15/30/45 splash radius · Bounce +1/2/3 hops · Multishot +1/2/3 targets
- Targeting: First / Strong / Weak / Close.

## Grunts (Medieval Camp)
All troops move at 75% of base speed (`speedMult = 0.75`); in-game speed shown, base in brackets.

| Grunt | Cost | HP | Speed | Castle dmg | Kill reward | Type | Special (upgrade lvl 1/2/3) |
|---|---|---|---|---|---|---|---|
| Knight | 20 | 190 | 44 (58) | 1 | 7 | Ground, armored | Shield Wall −12/22/32% dmg taken |
| Rogue | 16 | 55 | 83 (110) | 1 | 6 | Ground | Dodges 1st hit + invisible 2 s → 3/4/5 s (lvl 3: 2 dodges) |
| Cavalry | 45 | 350 | 38 (50) | 3 | 15 | Ground, armored | Taunt r140 → 165/190/215, −10/15/20% dmg |
| Gargoyle | 50 | 175 | 45 (60) | 2 | 14 | Flying, takes 1.5× from Mage | Regen 1.5/3/4.5% HP/s |
| Bats ×3 | 30 | 44 each | 79 (105) | 1 each | 3 each | Flying | Evade 12/22/32% |
| Dragon | 300 | 650 | 23 (30) | 10 | 90 | Flying → Ground (armored) at half HP; joins from round 5 | Stuns nearest tower within 140 for 3 s every 8 s → 3.5/4/4.5 s every 7/6/5 s |

- Grunt upgrades are permanent for the battle: HP +20%/lvl (5 lvls, 50/85/130/180/240 × unit multiplier), Skill (3 lvls, 70/120/180 ×; needs the Armory skill unlock), Count (2 lvls, 100/200 ×; +1 unit per summon, each extra unit adds 60% of base cost to that summon, Bats +25%).
- Unit multipliers: Knight 1.0, Rogue 0.8, Cavalry 1.3, Gargoyle 1.2, Bats 1.0, Dragon 2.0.

## Stages & enemy commanders (v8 tuning; v9 re-checked)
Win rate = an average-skill AI "player" (thinking 0.5, balanced) vs that stage, both sides limited to that stage's enemy arsenal, 100–120 battles each, fresh seeds (±5–9 points sampling noise). Battle length = median rounds × Prep + median Execution time, in real minutes.

| # | Stage | Commander | Strategy | Thinking | Enemy castle | Player win rate | Median rounds | Minutes at 1× (30 s Prep) | at 3× (30 s Prep) | at 3× (15 s Prep) |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Greenvale Crossing | Swarm Lord | Cheap Rogues, Bats and Knights; buys unit counts | 0.2 | 25 | 96% | 11 | 12 | 8 | 5 |
| 2 | Twin Fords | Border Warden | Balanced towers, mixed army | 0.25 | 25 | 83% | 11 | 10 | 7 | 4 |
| 3 | Mirkwood Spiral | Iron Marshal | Armored Knights/Cavalry behind Catapults; slow to react to flyers | 0.3 | 10 | 73% | 5 | 6 | 4 | 2 |
| 4 | Serpent's Coil | Grand Strategist | Scouts your defense and counters it | 0.3 | 40 | 65% | 34 | 44 | 26 | 17 |
| 5 | Dragon's Pass | Dragon Lord | Defends early, saves for Dragons from round 5 | 0.35 | 45 | 53% | 17 | 19 | 12 | 8 |
| 6 | Stone Bridges | Raider Chief | Heavy Rogue/Cavalry rush in rounds 1–5 | 0.4 | 50 | 44% | 11 | 11 | 7 | 5 |
| 7 | Frostmere (snow) | Warlord | Alternates armored ground waves and flying waves | 0.45 | 30 | 40% | 18 | 18 | 12 | 7 |
| 8 | Ashen Wastes | Siege Master | Fortress + hoarding; massive siege every 3rd round | 0.45 | 45 | 32% | 22 | 25 | 16 | 10 |
| 9 | King's Road | Sky Warden | Gargoyles/Bats; Archer + Mage defense | 0.5 | 35 | 25% | 15 | 15 | 10 | 6 |
| 10 | Dragon's Throne (volcanic) | Dragon Emperor | Counters your defense, crowns pushes with Dragons | 0.5 | 15 | 21% | 24 | 27 | 17 | 11 |

## New Medieval Camp units (v13)
Enemies use these from **chapter 2** (chapter 1 arsenals unchanged). Players can unlock them in the Armory at any time.

| Tower | Cost | Base | Built-in | Modifiers (pick 2 of 3, lvl 1/2/3) | Armory |
|---|---|---|---|---|---|
| **Ballista** | 90 | 40 dmg every 2.2 s, range 220, air + ground | Instant bolt along a line through its target, hits the nearest 2 grunts on that line; +50% vs flyers | **Pierce** +1/2/3 grunts · **Sunder** target takes +8/14/20% damage from everything for 3 s · **Harpoon** grounds a flyer for 1/1.5/2 s (Catapults can then hit it) | 80 (mods 35/35/40) |
| **War Bell** | 70 | No attack | Towers within 130 fire +15% faster (strongest bell only, no stacking); reveals stealthed Rogues within 160. Upgrades: **Aura power** +5% speed per level, **Aura radius** +15 per level | **Rally** towers in aura +10/20/30% damage · **Toll** grunts in aura −10/15/20% speed (not Rams) · **Watchman** towers in aura +15/30/45 range | 70 (mods 35/30/30) |

| Grunt | Cost | HP | Speed | Castle dmg | Kill reward | Ability | Skill (lvl 1/2/3) | Armory |
|---|---|---|---|---|---|---|---|---|
| **Battering Ram** | 55 | 420, armored | 30 (40) | 5 | 18 | Immune to slow, stun and Toll | **Reinforced**: −15/25/35% splash damage taken (Catapult hits, Area/Bounce hits) | 60 (skill 40) |
| **War Priest** | 40 | 130 | 48 (64) | 1 | 12 | Heals allies within 90 for 2% of their max HP per second | **Sanctuary**: 3/4/5% per second; lvl 3: an ally under 30% HP gets a 2 s damage shield (once) | 60 (skill 45) |
| **Sapper** | 30 | 85 | 68 (90) | 2 | 8 | The first time it passes within 70 of a tower, disables the nearest one for 2 s | **Blast Powder**: 2.5/3/3.5 s; lvl 3: every tower within 70 | 50 (skill 40) |

Unit multipliers for upgrades: Ballista 1.3, War Bell 1.1, Ram 1.3, Priest 1.1, Sapper 0.9.

**AI:** Ballista joins the anti-air picks; a War Bell is built only once 3+ towers stand (max one per 4 towers), on the pad covering the most towers. Commanders send Rams against slow/stun-heavy defences, Sappers against 6+ towers, Priests once 4+ towers stand. Modifier priorities: Ballista Pierce → Sunder → Harpoon; Bell Rally → Watchman → Toll.

## Chapters 2–5 (v11)
- **5 chapters × 10 stages.** Chapter 1 *The Borderlands* is the 10 stages above. Then *Frozen North* (snow), *Ashen Frontier* (ash), *Shadow Wilds* (dark forest), *Dragon Realm* (volcanic). Stage labels read `chapter-stage` (e.g. 2-3).
- **Unlocking:** a stage opens when the previous stage is won, so a chapter opens when stage 10 of the previous chapter is won. The Campaign tab has a chapter bar; locked chapters say which stage to win.
- **Same units**, fixed full enemy arsenal (everything) from chapter 2. Every enemy tactic (3 finisher, 4 Reinforcements, 5 army discipline, 6 shore up, 7 modifier focus) is on from chapter 2.
- **Smarter each chapter:** thinking climbs inside each chapter and opens higher each chapter: 0.3→0.6, 0.4→0.7, 0.5→0.8, 0.6→0.9.
- **40 new maps**, generated from seeded grid walks (1–3 lanes, 12–14 tower pads, lane lengths 865–1945), checked for spacing and pads.
- **4 new commander styles** (`STRATS`): Beast Lord (Bats + Cavalry rush, buys unit counts), Shadow Master (Rogue swarms + Bats, Archer defense), Stone Caller (Gargoyles + Knights behind Catapults and Mages), Wyrm Mother (Dragons escorted by Gargoyles). Each stage has its own named commander (`st.cmd`).
- **Ordering:** in testing, difficulty depended mostly on the map + commander pair; thinking moved it little and inconsistently, and castle HP only sometimes. So each chapter's stages were ordered by measured win rate (two 100-battle passes), with castle HP nudging the openers.
- **Ingots:** win = 15 + 5 × stage-in-chapter + 10 × chapter index (×2 first clear); loss = 4 + stage-in-chapter + 2 × chapter index.
- **Result (sawtooth, v13 with the new units):** chapters open at 75 / 75 / 71 / 69% and end at 13 / 16 / 25 / 15%. Within a chapter the curve mostly falls; a few neighbours sit within sampling noise of each other (±9 points at 100 battles).

| Stage | Name | Commander | Style | Thinking | Enemy castle | Player win rate (avg of 2 × 100 battles) | Median rounds | Minutes at 3× |
|---|---|---|---|---|---|---|---|---|
| 2-1 | Rimegate | Whiteout Stalker | Shadow Master | 0.3 | 15 | 75% | 26 | 19 |
| 2-2 | Frostfang Pass | Snow Goblin King | Swarm Lord | 0.35 | 20 | 59% | 19 | 14 |
| 2-3 | Whitewater Ford | Ice Matron | Stone Caller | 0.35 | 30 | 54% | 19 | 14 |
| 2-4 | Glacier Steps | Wolf Rider Khan | Beast Lord | 0.4 | 30 | 53% | 12 | 8 |
| 2-5 | Icemoor | Blizzard Queen | Sky Warden | 0.45 | 30 | 40% | 17 | 12 |
| 2-6 | Snowdrift Hollow | Glacier Marshal | Iron Marshal | 0.45 | 30 | 38% | 33 | 24 |
| 2-7 | Wolfden Ridge | Frost Oracle | Grand Strategist | 0.5 | 30 | 37% | 15 | 10 |
| 2-8 | Frozen Falls | Frost Warden | Border Warden | 0.55 | 30 | 32% | 21 | 15 |
| 2-9 | Howling Peaks | Storm Warlord | Warlord | 0.55 | 30 | 22% | 20 | 14 |
| 2-10 | Winterhold Keep | Frost Wyrm Emperor | Dragon Emperor | 0.6 | 30 | 13% | 23 | 17 |
| 3-1 | Cinder Road | Ember Swarm Lord | Swarm Lord | 0.4 | 45 | 75% | 32 | 24 |
| 3-2 | Smoke Hollow | Ash Dragon Lord | Dragon Lord | 0.45 | 30 | 61% | 17 | 12 |
| 3-3 | Charred Bridge | Wyrm Mother | Wyrm Mother | 0.45 | 30 | 56% | 21 | 15 |
| 3-4 | Ember Fields | Cinder Emperor | Dragon Emperor | 0.5 | 30 | 55% | 18 | 12 |
| 3-5 | Sulfur Springs | Obsidian Caller | Stone Caller | 0.55 | 30 | 48% | 33 | 23 |
| 3-6 | Blackrock Gorge | Cinder Raider | Raider Chief | 0.55 | 30 | 44% | 12 | 8 |
| 3-7 | Ashfall Ruins | Ash Warden | Border Warden | 0.6 | 30 | 36% | 30 | 22 |
| 3-8 | Obsidian Steps | Smoke Assassin | Shadow Master | 0.65 | 30 | 26% | 14 | 9 |
| 3-9 | Molten Ford | Smoke Siege Master | Siege Master | 0.65 | 30 | 25% | 25 | 18 |
| 3-10 | Pyre Citadel | Magma Warlord | Warlord | 0.7 | 30 | 16% | 23 | 16 |
| 4-1 | Thornwood Edge | Root Siege Master | Siege Master | 0.5 | 30 | 71% | 11 | 7 |
| 4-2 | Mistfen | Shadow Wyrm | Wyrm Mother | 0.55 | 30 | 69% | 19 | 13 |
| 4-3 | Hollow Oak | Night Stalker | Shadow Master | 0.55 | 30 | 54% | 14 | 10 |
| 4-4 | Wraithmoor | Thorn Marshal | Iron Marshal | 0.6 | 30 | 50% | 19 | 14 |
| 4-5 | Briar Maze | Moss Golem Lord | Stone Caller | 0.65 | 30 | 48% | 34 | 26 |
| 4-6 | Moonlit Glade | Owl Sky Warden | Sky Warden | 0.65 | 30 | 41% | 18 | 13 |
| 4-7 | Witchroot | Bat Queen | Swarm Lord | 0.7 | 30 | 40% | 17 | 11 |
| 4-8 | Raven Hollow | Grove Strategist | Grand Strategist | 0.75 | 30 | 36% | 31 | 23 |
| 4-9 | Gloomwater | Wild Hunt Lord | Beast Lord | 0.75 | 30 | 26% | 16 | 11 |
| 4-10 | Shadowheart Grove | Briar Raider | Raider Chief | 0.8 | 30 | 25% | 15 | 10 |
| 5-1 | Scorched Gate | Wyrm Queen | Wyrm Mother | 0.6 | 30 | 69% | 21 | 15 |
| 5-2 | Wyrm's Rest | Drake Lord | Dragon Lord | 0.65 | 30 | 68% | 18 | 13 |
| 5-3 | Lava Steps | Lava Warlord | Warlord | 0.65 | 35 | 66% | 13 | 9 |
| 5-4 | Dragonbone Field | Basalt Caller | Stone Caller | 0.7 | 30 | 62% | 17 | 12 |
| 5-5 | Ember Throne Road | Ash Shade | Shadow Master | 0.75 | 30 | 52% | 15 | 10 |
| 5-6 | Magma Falls | Phoenix Warden | Sky Warden | 0.75 | 30 | 44% | 16 | 11 |
| 5-7 | Scale Ridge | Dragon Sage | Grand Strategist | 0.8 | 30 | 41% | 14 | 10 |
| 5-8 | Burning Spire | Dragon God-King | Dragon Emperor | 0.85 | 30 | 35% | 22 | 15 |
| 5-9 | Dragonfire Keep | Hellhound Rider | Beast Lord | 0.85 | 30 | 20% | 20 | 15 |
| 5-10 | The Wyrm Throne | Inferno Siege Master | Siege Master | 0.9 | 30 | 15% | 25 | 18 |

Known issues for chapters: chapter openers aren't strictly harder chapter to chapter; chapter 4 ends easier (25%) than the others; Ironclad on long single-lane maps runs long (2-6 Glacier Marshal ~34 rounds, ~24 min at 3×; 4-6 Moss Golem Lord ~33 rounds).

## Other test findings
- Never summoning, or summoning one cheap Rogue per round: loses 100%.
- Castle HP is a weak lever above ~45 (long battles end in sudden death) and a cliff on Mirkwood Spiral (castle 8 ends in ~2 rounds at ~86% player wins; castle 10 runs ~5 rounds at ~73%).
- With tactics on, the final two commanders are strong at any thinking level (0.2–0.6 barely moves them); castle HP is what holds stage 10 near 20%.
- Dragon: Knight+Dragon beats Knight-only 68% and Knight+Cavalry 85% (Knight-only alone beats Knight+Cavalry 63%). Its edge is mostly against Catapult-heavy defenses; Archers/Mages counter it.

## Change history
- v1: flyers took a straight shortcut, forcing heavy flyer nerfs.
- v2: flyers follow the path; flyer stats restored; War Fervor +15%/round from round 6.
- v3: all troops 25% slower; Execution 45 → 60 s; spawn gap scaled with speed; War Fervor +25%/round from round 5.
- v4: summon bounty and idle army penalty; AI-vs-AI test fix (both AIs plan from a snapshot of last round's towers).
- v5: 10 stages and commanders; Dragon nerfed (300c, 650 HP, unlock round 5, stun reach 140, reward 90); Catapult reworked into an anti-armor siege tower; 3 thematic modifiers per tower; min spawn gap 0.35 s; War Fervor +20%/round with sudden death after round 30; player castle 40.
- v6: fairness rule — removed the hidden enemy stat adjustment; commanders reordered by natural strength; difficulty set by castle HP and thinking level only; Swarm Lord strengthened.
- v7: main menu hub (Campaign + Armory); Gold Ingots; starter kit (Archer, Catapult, Knight, Rogue, Bats) with everything else unlockable; per-stage enemy arsenals; stage settings re-tuned for limited arsenals.
- v13: new units — Ballista, War Bell, Battering Ram, War Priest, Sapper (Armory items, modifiers, skills, art, AI use); enemies use them from chapter 2; chapters 2–5 re-sorted by measured win rate with the new units in play.
- v12 (UI/UX): larger UI on wide phones (logical height 480 when height/width < 0.52, ~15% bigger text and buttons); menu Continue button (next unwon stage), How-to-play guide (menu, pause, battle), stage cards marked Next / Won / Locked with the next stage highlighted; battle tips cut to 3 steps; Repeat last army button (last round's Preparation + Reinforcement summons, in order, as coins allow); Ready warning "Summon or enemy +N"; War Fervor / Sudden death shown in the HUD round line; tighter Barracks cards.
- v11: 5 chapters × 10 stages (40 new maps, 4 new commander styles, 40 named commanders), chapter bar on the Campaign tab, chapter-aware ingot rewards; chapters 2–5 tuned by ordering stages on measured win rate.
- v10 (UI): the HUD no longer shows enemy coins; only the enemy castle HP is visible.
- v10: towers can be upgraded (not built or sold) during Execution with usable coins; enemy tactic 6 (shore up). Re-check, 100–120 battles: stages 6–10 at 42 / 38 / 33 / 36 / 19% (stage 9 within noise of 25–36%). Note: when the test player also used mid-wave upgrades, its own results got worse (coins spent mid-wave are missing from next round's army), so the plain test player remains the baseline.
- v9: Reinforcements — summon during Execution until 10 s are left, with coins held at Execution start only; joins the back of the line; counts against the idle penalty, which now checks at the end of Execution. Enemy tactic 4 uses it. Enemy realm drawn slightly smaller during Execution to make room for the Reinforce bar. Re-check (100 battles, same seeds): stages 4–10 at 66 / 53 / 44 / 43 / 32 / 29 / 21%, within noise of v8.
- v8: stages require winning the previous stage; enemy arsenals confirmed static per stage; commanders get smarter by stage (non-decreasing thinking 0.2 → 0.5, tactics unlocking at stages 3/5/7); castle HP re-tuned (25/25/10/40/45/50/30/45/35/15); battle length measured in real minutes.

## Known open issues
- Stage 4 (Serpent's Coil) runs a median 34 rounds: ~44 min at 1×, ~26 min at 3×. The long serpentine path is the cause.
- Stage 10 is harder than the old 33% target (~21%). Options: castle 10, or remove the stage-7 modifier-focus tactic for the final boss.
- Win rates are measured against an AI stand-in for the player; real playtests should drive the next pass.
- First clears alone pay 850 ingots vs an 835-ingot Armory, so a completionist owns everything by the end.
- Progress is saved per device/browser (no cloud save yet).
