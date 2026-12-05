// ===================== GRUNTS & TOWERS TD — BATTLE SIM CORE =====================
// Pure game logic (no rendering). All map coordinates are in a 600 x 620 design space.
const DW = 600, DH = 620;

// ---------------------------------------------------------------- BALANCE TABLE
const BAL = {
  baseHp: 40,            // player's castle (and the enemy's unless the stage sets enemyHp)
  prepTime: 30,          // seconds per Preparation phase
  execTime: 60,          // seconds per Execution phase (leftover grunts freeze & carry over)
  minSpawnGap: 0.35,     // big hoarded waves still march in a column
  spawnGap: 0.7,         // seconds between single-file summons (shrinks when the line is long, min 0.15s)
  income: r => Math.round(100 + 20 * (r - 1) + 2 * (r - 1) ** 2),   // coins given to BOTH sides each round
  fervor: r => 1 + 0.2 * Math.max(0, r - 4) + 0.5 * Math.max(0, r - 30),   // War Fervor: +20% grunt HP/round from round 5; sudden death +50%/round after 30
  speedMult: 0.75,      // global grunt movement speed multiplier (all troops)
  summonBounty: 0.25,   // share of a summon's price paid back to its owner when it marches onto the field
  idlePenalty: r => Math.round(0.6 * BAL.income(r)),   // paid to the OPPONENT if a side summons nothing in a round
  sellRefund: 0.6,
  maxModsPerTower: 2,
  maxRounds: 40,
  reinforceCutoff: 10,  // Execution summons close when this many seconds are left

  towers: {
    archer:   { name: 'Archer Tower', short: 'Archer',   cost: 50, dmg: 9,  rate: 0.6,  range: 150, air: true,  ground: true, splash: 0,  bounce: 0, upMult: 1.0,
                mods: ['multi', 'poison', 'slow'], desc: 'Fast single shots. Hits air & ground.' },
    catapult: { name: 'Catapult',     short: 'Catapult', cost: 75, dmg: 34, rate: 2.0,  range: 190, air: false, ground: true, splash: 60, bounce: 0, upMult: 1.2,
                armorBonus: 1.5, mods: ['area', 'stun', 'poison'],
                desc: 'Siege engine: heavy splash, +50% vs armored (Knight, Cavalry, landed Dragon) and pierces their armor. Ground only.' },
    mage:     { name: 'Mage Tower',   short: 'Mage',     cost: 80, dmg: 15, rate: 1.25, range: 150, air: true,  ground: true, splash: 0,  bounce: 2, upMult: 1.3,
                mods: ['bounce', 'slow', 'stun'], desc: 'Arcane bolt bounces to 2 more foes. Air & ground.' },
    ballista: { name: 'Ballista',     short: 'Ballista', cost: 90, dmg: 40, rate: 2.2,  range: 220, air: true,  ground: true, splash: 0,  bounce: 0, upMult: 1.3,
                pierce: 2, flyBonus: 1.5, mods: ['pierce', 'sunder', 'harpoon'],
                desc: 'Long-range bolt that pierces 2 foes in a line. +50% vs flyers. Air & ground.' },
    bell:     { name: 'War Bell',     short: 'War Bell', cost: 70, dmg: 0,  rate: 1,    range: 130, air: false, ground: false, splash: 0, bounce: 0, upMult: 1.1,
                support: true, aura: 130, reveal: 160, mods: ['rally', 'toll', 'watchman'],
                desc: 'No attack. Towers within 130 fire 15% faster; reveals invisible Rogues within 160.' },
  },
  bellUp: { spdPer: 0.05, radPer: 15 },   // War Bell: its Damage track is Aura power (+5% speed), its Speed track is Aura radius (+15)
  towerUp: { maxLv: 5, cost: [30, 50, 75, 105, 140], dmgPer: 0.30, spdPer: 0.15 },  // cost x tower upMult
  modCost: [45, 80, 120],                                                             // x tower upMult
  mods: {
    poison: { name: 'Poison',    dps: [5, 10, 16], dur: 3,  info: l => `${[5,10,16][l]} dmg/s for 3s` },
    slow:   { name: 'Slow',      amt: [0.25, 0.35, 0.45], dur: 1.5, info: l => `-${[25,35,45][l]}% speed 1.5s` },
    stun:   { name: 'Stun',      chance: [0.08, 0.14, 0.2], dur: 0.7, info: l => `${[8,14,20][l]}% chance, 0.7s` },
    area:   { name: 'Area',      radius: [45, 60, 75], pct: [0.5, 0.6, 0.7], catBonus: [15, 30, 45],
              info: (l, t) => t === 'catapult' ? `+${[15,30,45][l]} splash radius` : `${[50,60,70][l]}% splash, r${[45,60,75][l]}` },
    bounce: { name: 'Bounce',    add: [1, 2, 3], info: l => `+${l + 1} bounce${l ? 's' : ''}` },
    multi:  { name: 'Multishot', add: [1, 2, 3], info: l => `+${l + 1} target${l ? 's' : ''}` },
    pierce:   { name: 'Pierce',   add: [1, 2, 3], info: l => `+${l + 1} pierced foe${l ? 's' : ''}` },
    sunder:   { name: 'Sunder',   amt: [0.08, 0.14, 0.2], dur: 3, info: l => `target takes +${[8,14,20][l]}% dmg 3s` },
    harpoon:  { name: 'Harpoon',  dur: [1, 1.5, 2], info: l => `grounds flyers ${[1,1.5,2][l]}s` },
    rally:    { name: 'Rally',    amt: [0.1, 0.2, 0.3], info: l => `towers nearby +${[10,20,30][l]}% dmg` },
    toll:     { name: 'Toll',     amt: [0.1, 0.15, 0.2], info: l => `grunts nearby -${[10,15,20][l]}% speed` },
    watchman: { name: 'Watchman', add: [15, 30, 45], info: l => `towers nearby +${[15,30,45][l]} range` },
  },

  grunts: {
    knight:   { name: 'Knight',   cost: 20,  hp: 190, armored: true,  spd: 58,  dmg: 1,  reward: 7,  fly: false, count: 1, upMult: 1.0,
                desc: 'Slow but tanky.', sp: 'Shield Wall', spInfo: l => `-${[12,22,32][l]}% dmg taken` },
    rogue:    { name: 'Rogue',    cost: 16,  hp: 55,   spd: 110, dmg: 1,  reward: 6,  fly: false, count: 1, upMult: 0.8,
                desc: 'Fast, fragile. Dodges the first hit & turns invisible 2s.', sp: 'Shadowstep', spInfo: l => `invisible ${[3,4,5][l]}s` + (l === 2 ? ', 2 dodges' : '') },
    cavalry:  { name: 'Cavalry',  cost: 45,  hp: 350, armored: true,  spd: 50,  dmg: 3,  reward: 15, fly: false, count: 1, upMult: 1.3,
                desc: 'Tanky. Steals aggro of nearby towers.', sp: 'War Banner', spInfo: l => `taunt r${[165,190,215][l]}, -${[10,15,20][l]}% dmg` },
    gargoyle: { name: 'Gargoyle', cost: 50,  hp: 175,  spd: 60,  dmg: 2,  reward: 14, fly: true,  count: 1, upMult: 1.2, weakTo: { mage: 1.5 },
                desc: 'Flying and tanky. Takes 1.5x damage from Mage Towers.', sp: 'Stone Regen', spInfo: l => `regen ${[1.5,3,4.5][l]}% HP/s` },
    bats:     { name: 'Bats',     cost: 30,  hp: 44,   spd: 105, dmg: 1,  reward: 3,  fly: true,  count: 3, upMult: 1.0,
                desc: 'Fast, fragile flyers. 3 per summon.', sp: 'Erratic Flight', spInfo: l => `${[12,22,32][l]}% evade` },
    dragon:   { name: 'Dragon',   cost: 300, hp: 650, armored: true, spd: 30,  dmg: 10, reward: 90, fly: true,  count: 1, upMult: 2.0, unlock: 5, roarRange: 140,
                desc: 'Very tanky. Stuns a tower 3s every 8s. Lands at half HP.', sp: 'Tyrant Roar', spInfo: l => `stun ${[3.5,4,4.5][l]}s every ${[7,6,5][l]}s` },
    ram:      { name: 'Battering Ram', cost: 55, hp: 420, armored: true, spd: 40, dmg: 5,  reward: 18, fly: false, count: 1, upMult: 1.3,
                desc: 'Huge, slow siege ram. 5 castle damage. Immune to slow and stun.', sp: 'Reinforced', spInfo: l => `-${[15,25,35][l]}% splash dmg taken` },
    priest:   { name: 'War Priest', cost: 40,  hp: 130,  spd: 64,  dmg: 1,  reward: 12, fly: false, count: 1, upMult: 1.1,
                desc: 'Heals grunts within 90 for 2% of their HP per second.', sp: 'Sanctuary', spInfo: l => `heal ${[3,4,5][l]}%/s` + (l === 2 ? ', 2s shield at low HP' : '') },
    sapper:   { name: 'Sapper',     cost: 30,  hp: 85,   spd: 90,  dmg: 2,  reward: 8,  fly: false, count: 1, upMult: 0.9,
                desc: 'Fast. Disables the first tower it passes (within 70) for 2s.', sp: 'Blast Powder', spInfo: l => `disable ${[2.5,3,3.5][l]}s` + (l === 2 ? ', all towers nearby' : '') },
  },
  gruntUp: {
    hp: { maxLv: 5, cost: [50, 85, 130, 180, 240], per: 0.2 },
    sp: { maxLv: 3, cost: [70, 120, 180] },
    ct: { maxLv: 2, cost: [100, 200], extraCost: 0.6, batsExtraCost: 0.25 },  // each extra unit raises that summon's price
  },
};
const TOW = BAL.towers, GRU = BAL.grunts;
const TOWER_TYPES = Object.keys(TOW), GRUNT_TYPES = Object.keys(GRU), MOD_TYPES = Object.keys(BAL.mods);
const TARGET_MODES = ['first', 'strong', 'weak', 'close'];

// ---------------------------------------------------------------- ENEMY COMMANDERS (one strategy per stage)
// off(r): share of coins for offense · units: preferred grunts (weights) · towers: preferred towers · upg: upgrade order
const STRATS = {
  balanced:   { name: 'Border Warden', desc: 'Balanced towers and a mixed army.', off: () => 0.5 },
  swarm:      { name: 'Swarm Lord', desc: 'Floods the field with cheap Rogues, Bats and Knights and buys extra unit counts.', off: () => 0.5,
                units: { rogue: 2.5, bats: 2.5, knight: 2 }, upg: ['hp', 'ct', 'sp'], towers: { archer: 2, mage: 1.5 } },
  ironclad:   { name: 'Iron Marshal', desc: 'Armored Knights and Cavalry behind Catapults. Slow to react to flyers.', off: () => 0.5,
                units: { knight: 3, cavalry: 3 }, upg: ['hp', 'sp'], towers: { catapult: 2.5, archer: 1 }, noAirSense: true },
  skyborne:   { name: 'Sky Warden', desc: 'Sends Gargoyles and Bats over your walls; defends with Archers and Mages.', off: () => 0.55,
                units: { gargoyle: 3, bats: 2.5 }, upg: ['hp', 'sp'], towers: { archer: 1.5, mage: 2 } },
  dragonlord: { name: 'Dragon Lord', desc: 'Holds the line early, then saves up for Dragons from round 5.', off: r => r < 5 ? 0.35 : 0.6,
                units: { knight: 1.5, dragon: 5 }, saveFor: 'dragon', upg: ['sp', 'hp'], towers: { mage: 2, archer: 1 } },
  raider:     { name: 'Raider Chief', desc: 'Strikes hard and early with Rogues and Cavalry.', off: r => r <= 5 ? 0.75 : 0.5,
                units: { rogue: 2.5, cavalry: 2.5 }, upg: ['sp', 'hp'], towers: { archer: 2, catapult: 1 } },
  siege:      { name: 'Siege Master', desc: 'Builds a fortress and hoards coins, then launches a massive siege every 3rd round.', off: r => r % 3 === 0 ? 0.9 : 0.25,
                pulse: r => r % 3 === 0, units: { knight: 2, cavalry: 2, gargoyle: 1.5, dragon: 1.5 }, upg: ['hp', 'ct'], towers: { catapult: 1.5, mage: 1.5, archer: 1 } },
  warlord:    { name: 'Warlord', desc: 'Alternates armored ground waves and flying waves every round.', off: () => 0.55,
                units: r => r % 2 ? { knight: 2, cavalry: 3 } : { gargoyle: 3, bats: 2 }, upg: ['hp', 'sp'], towers: { archer: 1.5, mage: 1.5, catapult: 1 } },
  beast:      { name: 'Beast Lord', desc: 'Rushes with Bats and Cavalry and buys extra unit counts.', off: r => r <= 6 ? 0.7 : 0.5,
                units: { bats: 2.5, cavalry: 2.5 }, upg: ['ct', 'hp', 'sp'], towers: { archer: 2, catapult: 1 } },
  shadow:     { name: 'Shadow Master', desc: 'Rogue swarms backed by Bats; Archer defense.', off: () => 0.55,
                units: { rogue: 3, bats: 1.5 }, upg: ['sp', 'ct', 'hp'], towers: { archer: 2.5, mage: 1 } },
  stone:      { name: 'Stone Caller', desc: 'Gargoyles and Knights behind Catapults and Mages.', off: () => 0.5,
                units: { gargoyle: 2.5, knight: 2.5 }, upg: ['hp', 'sp'], towers: { catapult: 1.5, mage: 1.5 } },
  wyrm:       { name: 'Wyrm Mother', desc: 'Escorts Dragons with Gargoyles from round 5; Mage defense.', off: r => r < 5 ? 0.4 : 0.6,
                units: { gargoyle: 2, dragon: 3 }, saveFor: 'dragon', upg: ['hp', 'sp'], towers: { mage: 2, archer: 1.5 } },
  strategist: { name: 'Grand Strategist', desc: 'Scouts your defense and sends whatever counters it.', off: () => 0.55, adaptive: true },
  emperor:    { name: 'Dragon Emperor', desc: 'Counters your defense and crowns every push with Dragons.', off: r => r < 5 ? 0.45 : 0.6,
                adaptive: true, units: { dragon: 2.5 }, upg: ['hp', 'sp', 'ct'] },
};

// ---------------------------------------------------------------- CHAPTERS: 5 chapters x 10 stages (stage index = chapter * 10 + k)
// A stage opens after the previous stage is won, so each chapter opens after the previous chapter's stage 10.
// Difficulty is a sawtooth: each chapter opens easier than the last one ended, then climbs higher; commanders get smarter
// chapter to chapter (thinking 0.2-0.5 in chapter 1 ... 0.6-0.9 in chapter 5; every tactic is on from chapter 2).
const CHAPTERS = [
  { name: 'The Borderlands', desc: 'Ten commanders test the border keeps.' },
  { name: 'Frozen North', desc: 'Snow, ice and wolves. Every unit and tactic is now in play.' },
  { name: 'Ashen Frontier', desc: 'Volcanic wastes where siege lords and wyrms gather.' },
  { name: 'Shadow Wilds', desc: 'Dark woods full of stalkers, beasts and three-lane ambushes.' },
  { name: 'Dragon Realm', desc: 'The dragons\u2019 home. The sharpest commanders of all.' },
];
const chapterOf = i => Math.floor(i / 10);
const stageLabel = i => `${chapterOf(i) + 1}-${(i % 10) + 1}`;
const cmdOf = st => { const C = STRATS[st.strat] || STRATS.balanced; return { name: st.cmd || C.name, desc: st.cmdDesc || C.desc }; };

// ---------------------------------------------------------------- STAGES (player map; enemy map is mirrored)
// Enemy grunts and towers use exactly the same stats as the player's, and each stage's enemy arsenal is fixed (enemyUnlocks),
// whatever the player owns. Commanders get smarter as the campaign goes on: "thinking" (ai: 0-1 — coin use, tower placement)
// never drops from one stage to the next, and tactics unlock by stage number (see hasTac): stage 3+ finishes off a low castle
// and turtles when its own is about to fall, stage 5+ upgrades its core army every round, stage 7+ commits to the strongest modifiers.
// Castle HP (enemyHp) is then set by AI-vs-AI runs so an average player's win rate falls from ~90% (stage 1) to ~20-25% (stage 10).
const STAGES = [
  { name: 'Greenvale Crossing', theme: 0, strat: 'swarm', ai: 0.2, enemyHp: 25,
    paths: [[[560, 80], [110, 80], [110, 240], [490, 240], [490, 400], [110, 400], [110, 555], [55, 555]]],
    slots: [[180, 160], [310, 160], [440, 160], [180, 320], [310, 320], [440, 320], [230, 480], [380, 480], [560, 320], [40, 240]] },
  { name: 'Twin Fords', theme: 1, strat: 'balanced', ai: 0.25, enemyHp: 25,
    paths: [[[560, 70], [200, 70], [200, 200], [440, 200], [440, 310], [55, 310]],
            [[560, 550], [200, 550], [200, 420], [440, 420], [440, 310], [55, 310]]],
    slots: [[300, 135], [110, 135], [320, 255], [180, 255], [320, 365], [180, 365], [300, 485], [110, 485], [530, 310], [540, 200], [540, 420]] },
  { name: 'Mirkwood Spiral', theme: 1, strat: 'ironclad', ai: 0.3, enemyHp: 10, nSlots: 12,
    paths: [[[560, 75], [80, 75], [80, 555], [480, 555], [480, 220], [230, 220], [230, 390], [330, 390]]] },
  { name: "Serpent's Coil", theme: 0, strat: 'strategist', ai: 0.3, enemyHp: 40, nSlots: 12,
    paths: [[[545, 75], [545, 560], [400, 560], [400, 75], [255, 75], [255, 560], [110, 560], [110, 330]]] },
  { name: "Dragon's Pass", theme: 2, strat: 'dragonlord', ai: 0.35, enemyHp: 45,
    paths: [[[560, 60], [450, 60], [450, 130], [100, 130], [100, 300], [480, 300], [480, 470], [220, 470], [220, 570], [55, 570]],
            [[560, 200], [450, 200], [450, 130], [100, 130], [100, 300], [480, 300], [480, 470], [220, 470], [220, 570], [55, 570]]],
    slots: [[300, 74], [250, 215], [400, 215], [170, 215], [300, 385], [160, 385], [420, 385], [560, 385], [320, 540], [130, 510], [560, 130], [30, 215], [230, 390]] },
  { name: 'Stone Bridges', theme: 0, strat: 'raider', ai: 0.4, enemyHp: 50, nSlots: 12,
    paths: [[[560, 70], [250, 70], [250, 160], [470, 160], [470, 250], [150, 250], [150, 310], [55, 310]],
            [[560, 550], [250, 550], [250, 460], [470, 460], [470, 370], [150, 370], [150, 310], [55, 310]]] },
  { name: 'Frostmere', theme: 3, strat: 'warlord', ai: 0.45, enemyHp: 30, nSlots: 13,
    paths: [[[560, 75], [400, 75], [400, 310], [260, 310], [260, 130], [110, 130], [110, 480], [55, 480]],
            [[560, 310], [400, 310], [260, 310], [260, 130], [110, 130], [110, 480], [55, 480]],
            [[560, 550], [400, 550], [400, 310], [260, 310], [260, 130], [110, 130], [110, 480], [55, 480]]] },
  { name: 'Ashen Wastes', theme: 2, strat: 'siege', ai: 0.45, enemyHp: 45, nSlots: 13,
    paths: [[[560, 70], [120, 70], [120, 190], [480, 190], [480, 310], [55, 310]],
            [[560, 555], [120, 555], [120, 430], [480, 430], [480, 310], [55, 310]]] },
  { name: "King's Road", theme: 0, strat: 'skyborne', ai: 0.5, enemyHp: 35, nSlots: 14,
    paths: [[[560, 300], [420, 300], [420, 90], [180, 90], [180, 300], [300, 300], [300, 540], [55, 540]]] },
  { name: "Dragon's Throne", theme: 4, strat: 'emperor', ai: 0.5, enemyHp: 15, nSlots: 14,
    paths: [[[560, 75], [330, 75], [330, 185], [100, 185], [100, 420], [480, 420], [480, 560], [55, 560]],
            [[560, 185], [330, 185], [100, 185], [100, 420], [480, 420], [480, 560], [55, 560]],
            [[560, 300], [330, 300], [330, 185], [100, 185], [100, 420], [480, 420], [480, 560], [55, 560]]] },
  // ---- Chapter 2 (ordered easiest to hardest by measured win rate)
  { name: "Rimegate", theme: 3, strat: 'shadow', cmd: "Whiteout Stalker", ai: 0.3, enemyHp: 15, nSlots: 12,
    paths: [[[560,560],[550,560],[550,440],[430,440],[430,320],[550,320],[550,200],[430,200],[430,80],[310,80],[310,320],[190,320],[190,200],[70,200],[70,320],[55,320]]] },
  { name: "Frostfang Pass", theme: 3, strat: 'swarm', cmd: "Snow Goblin King", ai: 0.35, enemyHp: 20, nSlots: 12,
    paths: [[[560,80],[430,80],[430,200],[310,200],[310,320],[550,320],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Whitewater Ford", theme: 3, strat: 'stone', cmd: "Ice Matron", ai: 0.35, enemyHp: 30, nSlots: 14,
    paths: [[[560,560],[310,560],[310,440],[430,440],[430,320],[310,320],[310,200],[190,200],[190,80],[70,80],[70,320],[55,320]],[[560,80],[550,80],[550,200],[430,200],[430,80],[310,80],[310,200],[190,200],[190,80],[70,80],[70,320],[55,320]],[[560,320],[550,320],[550,440],[430,440],[430,320],[310,320],[310,200],[190,200],[190,80],[70,80],[70,320],[55,320]]] },
  { name: "Glacier Steps", theme: 3, strat: 'beast', cmd: "Wolf Rider Khan", ai: 0.4, enemyHp: 30, nSlots: 13,
    paths: [[[560,320],[430,320],[430,200],[310,200],[310,80],[190,80],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]],[[560,560],[550,560],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Icemoor", theme: 3, strat: 'skyborne', cmd: "Blizzard Queen", ai: 0.45, enemyHp: 30, nSlots: 12,
    paths: [[[560,560],[550,560],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,320],[310,320],[310,200],[190,200],[190,80],[70,80],[70,320],[55,320]]] },
  { name: "Snowdrift Hollow", theme: 3, strat: 'ironclad', cmd: "Glacier Marshal", ai: 0.45, enemyHp: 30, nSlots: 12,
    paths: [[[560,80],[430,80],[430,200],[310,200],[310,320],[550,320],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,320],[55,320]]] },
  { name: "Wolfden Ridge", theme: 3, strat: 'strategist', cmd: "Frost Oracle", ai: 0.5, enemyHp: 30, nSlots: 13,
    paths: [[[560,320],[430,320],[430,80],[310,80],[310,200],[190,200],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]],[[560,560],[550,560],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Frozen Falls", theme: 3, strat: 'balanced', cmd: "Frost Warden", ai: 0.55, enemyHp: 30, nSlots: 13,
    paths: [[[560,80],[430,80],[430,200],[550,200],[550,320],[430,320],[430,440],[310,440],[310,200],[190,200],[190,320],[55,320]],[[560,440],[550,440],[550,560],[190,560],[190,440],[310,440],[310,200],[190,200],[190,320],[55,320]]] },
  { name: "Howling Peaks", theme: 3, strat: 'warlord', cmd: "Storm Warlord", ai: 0.55, enemyHp: 30, nSlots: 12,
    paths: [[[560,320],[430,320],[430,200],[550,200],[550,80],[310,80],[310,200],[190,200],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Winterhold Keep", theme: 3, strat: 'emperor', cmd: "Frost Wyrm Emperor", ai: 0.6, enemyHp: 30, nSlots: 13,
    paths: [[[560,80],[550,80],[550,200],[430,200],[430,80],[310,80],[310,200],[190,200],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]],[[560,560],[430,560],[430,440],[550,440],[550,320],[430,320],[430,80],[310,80],[310,200],[190,200],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]]] },
  // ---- Chapter 3 (ordered easiest to hardest by measured win rate)
  { name: "Cinder Road", theme: 2, strat: 'swarm', cmd: "Ember Swarm Lord", ai: 0.4, enemyHp: 45, nSlots: 12,
    paths: [[[560,320],[550,320],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,320],[310,320],[310,200],[190,200],[190,80],[70,80],[70,320],[55,320]]] },
  { name: "Smoke Hollow", theme: 2, strat: 'dragonlord', cmd: "Ash Dragon Lord", ai: 0.45, enemyHp: 30, nSlots: 13,
    paths: [[[560,560],[430,560],[430,440],[310,440],[310,320],[430,320],[430,200],[310,200],[310,80],[190,80],[190,200],[70,200],[70,320],[55,320]],[[560,200],[550,200],[550,80],[430,80],[430,200],[310,200],[310,80],[190,80],[190,200],[70,200],[70,320],[55,320]]] },
  { name: "Charred Bridge", theme: 2, strat: 'wyrm', cmd: "Wyrm Mother", ai: 0.45, enemyHp: 30, nSlots: 14,
    paths: [[[560,80],[430,80],[430,320],[310,320],[310,200],[190,200],[190,440],[310,440],[310,560],[55,560]],[[560,560],[430,560],[430,440],[550,440],[550,320],[310,320],[310,200],[190,200],[190,440],[310,440],[310,560],[55,560]],[[560,320],[550,320],[550,200],[430,200],[430,320],[310,320],[310,200],[190,200],[190,440],[310,440],[310,560],[55,560]]] },
  { name: "Ember Fields", theme: 2, strat: 'emperor', cmd: "Cinder Emperor", ai: 0.5, enemyHp: 30, nSlots: 13,
    paths: [[[560,320],[550,320],[550,200],[430,200],[430,80],[310,80],[310,200],[190,200],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]],[[560,560],[550,560],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Sulfur Springs", theme: 2, strat: 'stone', cmd: "Obsidian Caller", ai: 0.55, enemyHp: 30, nSlots: 14,
    paths: [[[560,80],[430,80],[430,200],[310,200],[310,320],[430,320],[430,560],[310,560],[310,440],[190,440],[190,560],[55,560]],[[560,560],[550,560],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,560],[55,560]],[[560,320],[550,320],[550,200],[310,200],[310,320],[430,320],[430,560],[310,560],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Blackrock Gorge", theme: 2, strat: 'raider', cmd: "Cinder Raider", ai: 0.55, enemyHp: 30, nSlots: 13,
    paths: [[[560,80],[430,80],[430,200],[310,200],[310,320],[430,320],[430,440],[310,440],[310,560],[190,560],[190,440],[55,440]],[[560,440],[550,440],[550,560],[430,560],[430,440],[310,440],[310,560],[190,560],[190,440],[55,440]]] },
  { name: "Ashfall Ruins", theme: 2, strat: 'balanced', cmd: "Ash Warden", ai: 0.6, enemyHp: 30, nSlots: 12,
    paths: [[[560,560],[550,560],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,320],[310,320],[310,80],[190,80],[190,200],[70,200],[70,320],[55,320]]] },
  { name: "Obsidian Steps", theme: 2, strat: 'shadow', cmd: "Smoke Assassin", ai: 0.65, enemyHp: 30, nSlots: 13,
    paths: [[[560,560],[430,560],[430,440],[550,440],[550,320],[430,320],[430,200],[310,200],[310,440],[190,440],[190,320],[55,320]],[[560,200],[550,200],[550,80],[190,80],[190,200],[310,200],[310,440],[190,440],[190,320],[55,320]]] },
  { name: "Molten Ford", theme: 2, strat: 'siege', cmd: "Smoke Siege Master", ai: 0.65, enemyHp: 30, nSlots: 12,
    paths: [[[560,560],[550,560],[550,440],[430,440],[430,560],[310,560],[310,320],[430,320],[430,200],[310,200],[310,80],[190,80],[190,200],[70,200],[70,320],[55,320]]] },
  { name: "Pyre Citadel", theme: 2, strat: 'warlord', cmd: "Magma Warlord", ai: 0.7, enemyHp: 30, nSlots: 12,
    paths: [[[560,440],[430,440],[430,320],[550,320],[550,200],[430,200],[430,80],[310,80],[310,200],[190,200],[190,320],[310,320],[310,440],[55,440]]] },
  // ---- Chapter 4 (ordered easiest to hardest by measured win rate)
  { name: "Thornwood Edge", theme: 1, strat: 'siege', cmd: "Root Siege Master", ai: 0.5, enemyHp: 30, nSlots: 14,
    paths: [[[560,320],[430,320],[430,200],[190,200],[190,320],[310,320],[310,560],[190,560],[190,440],[55,440]],[[560,560],[550,560],[550,440],[430,440],[430,560],[190,560],[190,440],[55,440]],[[560,80],[550,80],[550,200],[190,200],[190,320],[310,320],[310,560],[190,560],[190,440],[55,440]]] },
  { name: "Mistfen", theme: 1, strat: 'wyrm', cmd: "Shadow Wyrm", ai: 0.55, enemyHp: 30, nSlots: 13,
    paths: [[[560,560],[430,560],[430,440],[550,440],[550,320],[430,320],[430,200],[310,200],[310,320],[190,320],[190,200],[70,200],[70,320],[55,320]],[[560,200],[550,200],[550,80],[430,80],[430,200],[310,200],[310,320],[190,320],[190,200],[70,200],[70,320],[55,320]]] },
  { name: "Hollow Oak", theme: 1, strat: 'shadow', cmd: "Night Stalker", ai: 0.55, enemyHp: 30, nSlots: 12,
    paths: [[[560,200],[550,200],[550,80],[430,80],[430,200],[310,200],[310,320],[430,320],[430,560],[310,560],[310,440],[190,440],[190,320],[55,320]]] },
  { name: "Wraithmoor", theme: 1, strat: 'ironclad', cmd: "Thorn Marshal", ai: 0.6, enemyHp: 30, nSlots: 12,
    paths: [[[560,80],[310,80],[310,200],[430,200],[430,320],[550,320],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Briar Maze", theme: 1, strat: 'stone', cmd: "Moss Golem Lord", ai: 0.65, enemyHp: 30, nSlots: 13,
    paths: [[[560,80],[430,80],[430,200],[310,200],[310,80],[190,80],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]],[[560,560],[430,560],[430,440],[550,440],[550,320],[430,320],[430,200],[310,200],[310,80],[190,80],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Moonlit Glade", theme: 1, strat: 'skyborne', cmd: "Owl Sky Warden", ai: 0.65, enemyHp: 30, nSlots: 12,
    paths: [[[560,320],[550,320],[550,560],[430,560],[430,440],[310,440],[310,320],[430,320],[430,200],[310,200],[310,80],[190,80],[190,200],[70,200],[70,320],[55,320]]] },
  { name: "Witchroot", theme: 1, strat: 'swarm', cmd: "Bat Queen", ai: 0.7, enemyHp: 30, nSlots: 13,
    paths: [[[560,80],[430,80],[430,200],[550,200],[550,320],[430,320],[430,560],[310,560],[310,440],[190,440],[190,320],[55,320]],[[560,560],[550,560],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,320],[55,320]]] },
  { name: "Raven Hollow", theme: 1, strat: 'strategist', cmd: "Grove Strategist", ai: 0.75, enemyHp: 30, nSlots: 12,
    paths: [[[560,320],[430,320],[430,200],[310,200],[310,80],[70,80],[70,200],[190,200],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Gloomwater", theme: 1, strat: 'beast', cmd: "Wild Hunt Lord", ai: 0.75, enemyHp: 30, nSlots: 14,
    paths: [[[560,320],[550,320],[550,440],[430,440],[430,320],[310,320],[310,200],[190,200],[190,440],[310,440],[310,560],[55,560]],[[560,80],[550,80],[550,200],[430,200],[430,80],[310,80],[310,200],[190,200],[190,440],[310,440],[310,560],[55,560]],[[560,560],[430,560],[430,320],[310,320],[310,200],[190,200],[190,440],[310,440],[310,560],[55,560]]] },
  { name: "Shadowheart Grove", theme: 1, strat: 'raider', cmd: "Briar Raider", ai: 0.8, enemyHp: 30, nSlots: 13,
    paths: [[[560,80],[430,80],[430,200],[310,200],[310,320],[430,320],[430,440],[310,440],[310,560],[190,560],[190,320],[55,320]],[[560,440],[550,440],[550,560],[430,560],[430,440],[310,440],[310,560],[190,560],[190,320],[55,320]]] },
  // ---- Chapter 5 (ordered easiest to hardest by measured win rate)
  { name: "Scorched Gate", theme: 4, strat: 'wyrm', cmd: "Wyrm Queen", ai: 0.6, enemyHp: 30, nSlots: 13,
    paths: [[[560,80],[430,80],[430,200],[550,200],[550,440],[430,440],[430,320],[310,320],[310,440],[190,440],[190,560],[55,560]],[[560,560],[430,560],[430,320],[310,320],[310,440],[190,440],[190,560],[55,560]]] },
  { name: "Wyrm's Rest", theme: 4, strat: 'dragonlord', cmd: "Drake Lord", ai: 0.65, enemyHp: 30, nSlots: 13,
    paths: [[[560,560],[430,560],[430,440],[310,440],[310,320],[430,320],[430,200],[190,200],[190,80],[70,80],[70,320],[55,320]],[[560,200],[550,200],[550,80],[430,80],[430,200],[190,200],[190,80],[70,80],[70,320],[55,320]]] },
  { name: "Lava Steps", theme: 4, strat: 'warlord', cmd: "Lava Warlord", ai: 0.65, enemyHp: 35, nSlots: 14,
    paths: [[[560,320],[430,320],[430,560],[190,560],[190,440],[310,440],[310,320],[190,320],[190,200],[70,200],[70,320],[55,320]],[[560,80],[550,80],[550,200],[430,200],[430,80],[310,80],[310,200],[70,200],[70,320],[55,320]],[[560,560],[550,560],[550,440],[430,440],[430,560],[190,560],[190,440],[310,440],[310,320],[190,320],[190,200],[70,200],[70,320],[55,320]]] },
  { name: "Dragonbone Field", theme: 4, strat: 'stone', cmd: "Basalt Caller", ai: 0.7, enemyHp: 30, nSlots: 13,
    paths: [[[560,560],[430,560],[430,440],[550,440],[550,320],[430,320],[430,200],[310,200],[310,320],[190,320],[190,440],[55,440]],[[560,80],[190,80],[190,200],[70,200],[70,320],[190,320],[190,440],[55,440]]] },
  { name: "Ember Throne Road", theme: 4, strat: 'shadow', cmd: "Ash Shade", ai: 0.75, enemyHp: 30, nSlots: 13,
    paths: [[[560,80],[430,80],[430,200],[310,200],[310,320],[430,320],[430,560],[310,560],[310,440],[190,440],[190,320],[55,320]],[[560,320],[550,320],[550,200],[310,200],[310,320],[430,320],[430,560],[310,560],[310,440],[190,440],[190,320],[55,320]]] },
  { name: "Magma Falls", theme: 4, strat: 'skyborne', cmd: "Phoenix Warden", ai: 0.75, enemyHp: 30, nSlots: 14,
    paths: [[[560,320],[430,320],[430,440],[190,440],[190,320],[310,320],[310,200],[190,200],[190,80],[70,80],[70,320],[55,320]],[[560,80],[550,80],[550,200],[430,200],[430,80],[310,80],[310,200],[190,200],[190,80],[70,80],[70,320],[55,320]],[[560,560],[550,560],[550,440],[190,440],[190,320],[310,320],[310,200],[190,200],[190,80],[70,80],[70,320],[55,320]]] },
  { name: "Scale Ridge", theme: 4, strat: 'strategist', cmd: "Dragon Sage", ai: 0.8, enemyHp: 30, nSlots: 14,
    paths: [[[560,320],[430,320],[430,440],[310,440],[310,320],[190,320],[190,200],[310,200],[310,80],[70,80],[70,320],[55,320]],[[560,80],[550,80],[550,200],[430,200],[430,80],[70,80],[70,320],[55,320]],[[560,560],[190,560],[190,440],[310,440],[310,320],[190,320],[190,200],[310,200],[310,80],[70,80],[70,320],[55,320]]] },
  { name: "Burning Spire", theme: 4, strat: 'emperor', cmd: "Dragon God-King", ai: 0.85, enemyHp: 30, nSlots: 14,
    paths: [[[560,560],[310,560],[310,440],[430,440],[430,320],[310,320],[310,80],[190,80],[190,200],[70,200],[70,320],[55,320]],[[560,80],[430,80],[430,200],[550,200],[550,320],[310,320],[310,80],[190,80],[190,200],[70,200],[70,320],[55,320]],[[560,320],[550,320],[550,440],[430,440],[430,320],[310,320],[310,80],[190,80],[190,200],[70,200],[70,320],[55,320]]] },
  { name: "Dragonfire Keep", theme: 4, strat: 'beast', cmd: "Hellhound Rider", ai: 0.85, enemyHp: 30, nSlots: 12,
    paths: [[[560,80],[310,80],[310,200],[430,200],[430,320],[550,320],[550,440],[430,440],[430,560],[310,560],[310,440],[190,440],[190,320],[55,320]]] },
  { name: "The Wyrm Throne", theme: 4, strat: 'siege', cmd: "Inferno Siege Master", ai: 0.9, enemyHp: 30, nSlots: 12,
    paths: [[[560,80],[430,80],[430,200],[310,200],[310,80],[70,80],[70,200],[190,200],[190,320],[310,320],[310,440],[190,440],[190,560],[55,560]]] },
];

// ---------------------------------------------------------------- META PROGRESSION (Armory, Gold Ingots)
// Coins exist only inside a battle. Gold Ingots are earned from battles and spent in the Armory between battles.
const META = {
  startIngots: 25,
  starter: ['tower.archer', 'tower.catapult', 'grunt.knight', 'grunt.rogue', 'grunt.bats'],
  // id: 'tower.X' | 'grunt.X' | 'mod.<tower>.<mod>' | 'skill.<grunt>'; req = item that must be owned first
  shop: [
    { id: 'tower.mage', cost: 60 },
    { id: 'grunt.cavalry', cost: 50 }, { id: 'grunt.gargoyle', cost: 60 }, { id: 'grunt.dragon', cost: 150 },
    { id: 'mod.archer.poison', cost: 25 }, { id: 'mod.archer.slow', cost: 25 }, { id: 'mod.archer.multi', cost: 35 },
    { id: 'mod.catapult.area', cost: 25 }, { id: 'mod.catapult.poison', cost: 30 }, { id: 'mod.catapult.stun', cost: 40 },
    { id: 'mod.mage.bounce', cost: 35, req: 'tower.mage' }, { id: 'mod.mage.slow', cost: 30, req: 'tower.mage' }, { id: 'mod.mage.stun', cost: 40, req: 'tower.mage' },
    { id: 'skill.knight', cost: 30 }, { id: 'skill.rogue', cost: 30 }, { id: 'skill.bats', cost: 30 },
    { id: 'skill.cavalry', cost: 40, req: 'grunt.cavalry' }, { id: 'skill.gargoyle', cost: 40, req: 'grunt.gargoyle' }, { id: 'skill.dragon', cost: 60, req: 'grunt.dragon' },
    // new Medieval Camp units (enemies use them from chapter 2)
    { id: 'tower.ballista', cost: 80 }, { id: 'tower.bell', cost: 70 },
    { id: 'grunt.ram', cost: 60 }, { id: 'grunt.priest', cost: 60 }, { id: 'grunt.sapper', cost: 50 },
    { id: 'mod.ballista.pierce', cost: 35, req: 'tower.ballista' }, { id: 'mod.ballista.sunder', cost: 35, req: 'tower.ballista' }, { id: 'mod.ballista.harpoon', cost: 40, req: 'tower.ballista' },
    { id: 'mod.bell.rally', cost: 35, req: 'tower.bell' }, { id: 'mod.bell.toll', cost: 30, req: 'tower.bell' }, { id: 'mod.bell.watchman', cost: 30, req: 'tower.bell' },
    { id: 'skill.ram', cost: 40, req: 'grunt.ram' }, { id: 'skill.priest', cost: 45, req: 'grunt.priest' }, { id: 'skill.sapper', cost: 40, req: 'grunt.sapper' },
  ],
  winReward: st => 15 + 5 * (st % 10 + 1) + 10 * Math.floor(st / 10),   // Gold Ingots for a win (chapter 1: 20..65, +10 per chapter)
  firstClearMult: 2,                        // first win on a stage pays double
  lossReward: st => 4 + st % 10 + 2 * Math.floor(st / 10),   // consolation for a loss
  // what each stage's enemy commander may use (cumulative), roughly the pace a player unlocks things
  enemyUnlocks: [
    [],
    ['mod.archer.poison', 'mod.archer.slow', 'mod.catapult.area', 'skill.knight'],
    ['tower.mage', 'grunt.cavalry', 'mod.mage.bounce', 'skill.rogue', 'skill.bats'],
    ['mod.archer.multi', 'mod.catapult.stun', 'mod.mage.slow', 'skill.cavalry'],
    ['grunt.gargoyle', 'grunt.dragon', 'mod.catapult.poison', 'mod.mage.stun', 'skill.gargoyle', 'skill.dragon'],
  ],
};
const ALL_ITEMS = META.starter.concat(META.shop.map(x => x.id));
const NEW_UNITS = ['ballista', 'bell', 'ram', 'priest', 'sapper'];
const CH2_ITEMS = ALL_ITEMS.filter(id => NEW_UNITS.some(u => id.split('.').includes(u)));   // chapter 1 enemies never use these
function makeArsenal(ids) {
  const A = { towers: new Set(), grunts: new Set(), mods: new Set(), skills: new Set() };
  for (const id of ids) {
    const p = id.split('.');
    if (p[0] === 'tower') A.towers.add(p[1]); else if (p[0] === 'grunt') A.grunts.add(p[1]);
    else if (p[0] === 'mod') A.mods.add(p[1] + '.' + p[2]); else if (p[0] === 'skill') A.skills.add(p[1]);
  }
  return A;
}
const enemyArsenal = stageIdx => makeArsenal(META.starter.concat(...META.enemyUnlocks.slice(0, stageIdx + 1),
  stageIdx >= META.enemyUnlocks.length ? (stageIdx >= 10 ? ALL_ITEMS : ALL_ITEMS.filter(id => !CH2_ITEMS.includes(id))) : []));

// ---------------------------------------------------------------- helpers
function makeRng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function distToSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  const t = L ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function buildMap(st, mirror) {
  const P = ([x, y]) => ({ x: mirror ? DW - x : x, y });
  const lanes = st.paths.map(raw => {
    const pts = raw.map(P), seg = []; let len = 0;
    for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); seg.push(d); len += d; }
    return { pts, seg, len };
  });
  const base = lanes[0].pts[lanes[0].pts.length - 1];
  const fly = lanes;   // flyers follow the same path as ground units
  const slots = st.slots.map(P);
  // how much path each slot covers (used by AI to pick good slots)
  const lenNear = (L, s, r) => { let c = 0;
    for (let i = 1; i < L.pts.length; i++) {
      const a = L.pts[i - 1], b = L.pts[i], n = Math.ceil(L.seg[i - 1] / 10);
      for (let k = 0; k < n; k++) { const t = k / n; if (Math.hypot(a.x + (b.x - a.x) * t - s.x, a.y + (b.y - a.y) * t - s.y) < r) c += 10; }
    } return c; };
  const gCover = slots.map(s => lanes.reduce((a, L) => a + lenNear(L, s, 150), 0));
  const aCover = slots.map(s => fly.reduce((a, L) => a + lenNear(L, s, 145), 0));
  const cover = slots.map((_, i) => gCover[i] + aCover[i] * 1.5);
  return { lanes, fly, base, slots, cover, gCover, aCover, mirror };
}

function lanePos(lane, d) {
  let rem = d;
  for (let i = 0; i < lane.seg.length; i++) {
    if (rem <= lane.seg[i]) { const a = lane.pts[i], b = lane.pts[i + 1], t = lane.seg[i] ? rem / lane.seg[i] : 0; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: b.x - a.x }; }
    rem -= lane.seg[i];
  }
  const e = lane.pts[lane.pts.length - 1]; return { x: e.x, y: e.y, dx: 0 };
}

const spawnGap = n => clamp(BAL.spawnGap * 20 / (n + 20), BAL.minSpawnGap, BAL.spawnGap) / BAL.speedMult;   // keep spacing on the path constant
// automatic tower-slot placement for stages without hand-placed slots:
// off the path (54-110 units), clear of castle and summon circles, spread apart, most path coverage first
function autoSlots(st, n) {
  const P = ([x, y]) => ({ x, y }), segs = [];
  for (const p of st.paths) for (let i = 1; i < p.length; i++) segs.push([P(p[i - 1]), P(p[i])]);
  const base = P(st.paths[0][st.paths[0].length - 1]), circles = st.paths.map(p => P(p[0])), cands = [];
  for (let x = 35; x <= 565; x += 10) for (let y = 75; y <= 595; y += 10) {
    const p = { x, y }; let md = 1e9;
    for (const [a, b] of segs) md = Math.min(md, distToSeg(p, a, b));
    if (md < 54 || md > 110 || dist(p, base) < 90 || circles.some(c => dist(p, c) < 60)) continue;
    let cov = 0;
    for (const [a, b] of segs) { const k = Math.ceil(dist(a, b) / 15); for (let i = 0; i < k; i++) { const t = i / k; if (Math.hypot(a.x + (b.x - a.x) * t - x, a.y + (b.y - a.y) * t - y) < 150) cov++; } }
    cands.push({ x, y, cov });
  }
  cands.sort((a, b) => b.cov - a.cov || a.y - b.y || a.x - b.x);
  const out = [];
  for (const c of cands) { if (out.length >= n) break; if (!out.some(o => dist(o, c) < 82)) out.push(c); }
  return out.map(c => [c.x, c.y]);
}
for (const st of STAGES) if (!st.slots) st.slots = autoSlots(st, st.nSlots || 12);

// ---------------------------------------------------------------- cost / stat queries (used by UI & AI)
const towerUpCost = (tw, kind) => { const lv = tw[kind]; return lv >= BAL.towerUp.maxLv ? null : Math.round(BAL.towerUp.cost[lv] * TOW[tw.type].upMult); };
const modCount = tw => MOD_TYPES.filter(m => tw.mods[m] > 0).length;
const modAllowed = (tw, m) => TOW[tw.type].mods.includes(m);
function modCost(tw, m, S) {
  if (!modAllowed(tw, m) || (S && !S.ars.mods.has(tw.type + '.' + m))) return null;
  const lv = tw.mods[m];
  if (lv >= 3) return null;
  if (lv === 0 && modCount(tw) >= BAL.maxModsPerTower) return null;
  return Math.round(BAL.modCost[lv] * TOW[tw.type].upMult);
}
function gruntUpCost(side, type, kind) {
  if (kind === 'sp' && !side.ars.skills.has(type)) return null;
  const lv = side.up[type][kind], U = BAL.gruntUp[kind];
  const max = (kind === 'ct' && type === 'dragon') ? 1 : U.maxLv;
  if (lv >= max) return null;
  return Math.round(U.cost[lv] * GRU[type].upMult);
}
const NO_AURA = { spd: 0, dmg: 0, rng: 0 };
const isAir = g => g.fly && !(g.groundT > 0);    // a Harpoon-grounded flyer counts as ground
function towerStats(tw) {
  const d = TOW[tw.type], m = tw.mods, a = tw.aura || NO_AURA;
  const auraR = d.support ? d.aura + BAL.bellUp.radPer * tw.spd : 0;
  return {
    dmg: d.dmg * (1 + BAL.towerUp.dmgPer * tw.dmg) * (1 + a.dmg),
    rate: d.rate / ((1 + BAL.towerUp.spdPer * tw.spd) * (1 + a.spd)),
    range: d.support ? auraR : d.range + a.rng,
    splash: d.splash ? d.splash + (m.area ? BAL.mods.area.catBonus[m.area - 1] : 0) : 0,
    bounce: d.bounce + (m.bounce ? BAL.mods.bounce.add[m.bounce - 1] : 0),
    shots: 1 + (m.multi ? BAL.mods.multi.add[m.multi - 1] : 0),
    pierce: (d.pierce || 0) + (m.pierce ? BAL.mods.pierce.add[m.pierce - 1] : 0),
    auraR, auraSpd: d.support ? 0.15 + BAL.bellUp.spdPer * tw.dmg : 0,
  };
}
// War Bells: buff towers in their aura (strongest bell wins, no stacking), reveal stealthed grunts, slow grunts (Toll)
function applyAuras(B) {
  for (let s = 0; s < 2; s++) {
    const towers = B.sides[s].towers.filter(Boolean), bells = towers.filter(t => TOW[t.type].support);
    for (const tw of towers) {
      if (TOW[tw.type].support) { tw.aura = null; continue; }
      if (!bells.length) { tw.aura = null; continue; }
      let a = { spd: 0, dmg: 0, rng: 0 };
      for (const b of bells) { const st = towerStats(b); if (dist(b, tw) > st.auraR) continue;
        a.spd = Math.max(a.spd, st.auraSpd);
        if (b.mods.rally) a.dmg = Math.max(a.dmg, BAL.mods.rally.amt[b.mods.rally - 1]);
        if (b.mods.watchman) a.rng = Math.max(a.rng, BAL.mods.watchman.add[b.mods.watchman - 1]); }
      tw.aura = a;
    }
    for (const g of B.grunts) if (g.map === s) {
      g.revealed = false; g.toll = 0;
      for (const b of bells) { const d = dist(b, g), st = towerStats(b);
        if (d <= TOW.bell.reveal) g.revealed = true;
        if (b.mods.toll && d <= st.auraR && g.type !== 'ram') g.toll = Math.max(g.toll, BAL.mods.toll.amt[b.mods.toll - 1]); }
    }
  }
}
function gruntStats(side, type) {
  const g = GRU[type], u = side.up[type], sp = u.sp;
  const s = { hp: Math.round(g.hp * (1 + BAL.gruntUp.hp.per * u.hp) * BAL.fervor(side.round || 1)), spd: Math.round(g.spd * BAL.speedMult), dmg: g.dmg, count: g.count + u.ct, fly: g.fly,
              dr: 0, regen: 0, evasion: 0, stealth: 0, dodges: 0, taunt: 0, roarEvery: 0, roarDur: 0 };
  if (type === 'knight') s.dr = sp ? [0.12, 0.22, 0.32][sp - 1] : 0;
  if (type === 'rogue') { s.stealth = sp ? [3, 4, 5][sp - 1] : 2; s.dodges = sp >= 3 ? 2 : 1; }
  if (type === 'cavalry') { s.taunt = sp ? [165, 190, 215][sp - 1] : 140; s.dr = sp ? [0.1, 0.15, 0.2][sp - 1] : 0; }
  if (type === 'gargoyle') s.regen = sp ? [0.015, 0.03, 0.045][sp - 1] : 0;
  if (type === 'bats') s.evasion = sp ? [0.12, 0.22, 0.32][sp - 1] : 0;
  if (type === 'dragon') { s.roarEvery = sp ? [7, 6, 5][sp - 1] : 8; s.roarDur = sp ? [3.5, 4, 4.5][sp - 1] : 3; }
  if (type === 'ram') s.splashRed = sp ? [0.15, 0.25, 0.35][sp - 1] : 0;
  if (type === 'priest') { s.heal = sp ? [0.03, 0.04, 0.05][sp - 1] : 0.02; s.sanct = sp >= 3; }
  if (type === 'sapper') { s.blastDur = sp ? [2.5, 3, 3.5][sp - 1] : 2; s.blastAll = sp >= 3; }
  return s;
}
const summonCost = (side, type) => Math.round(GRU[type].cost * (1 + side.up[type].ct * (type === 'bats' ? BAL.gruntUp.ct.batsExtraCost : BAL.gruntUp.ct.extraCost)));
const towerValue = side => side.towers.reduce((a, t) => a + (t ? t.invested : 0), 0);
const gruntLocked = (B, type, s) => (GRU[type].unlock && B.round < GRU[type].unlock) || (s != null && !B.sides[s].ars.grunts.has(type));

// ---------------------------------------------------------------- battle setup
function newSide(id, st, ars) {
  return { id, ars: ars || makeArsenal(ALL_ITEMS), coins: 0, hp: BAL.baseHp, maxHp: BAL.baseHp, towers: st.slots.map(() => null),
           up: Object.fromEntries(GRUNT_TYPES.map(k => [k, { hp: 0, sp: 0, ct: 0 }])),
           line: [],        // single-file spawn line (unit entries) waiting to be summoned
           bought: [],      // types bought this prep (refundable)
           lastArmy: [], kills: 0, leakLast: 0, leakNow: 0, income: 0 };
}

function newBattle(stageIdx, opts = {}) {
  const st = STAGES[stageIdx];
  const B = {
    stageIdx, st, round: 0, phase: 'prep', timer: 0, t: 0,
    maps: [buildMap(st, false), buildMap(st, true)],
    sides: [newSide(0, st, opts.arsenal && opts.arsenal[0]), newSide(1, st, opts.arsenal && opts.arsenal[1])],
    grunts: [], projs: [], fx: [], spawnT: [0, 0], laneRR: [0, 0],
    rng: makeRng(opts.seed || ((Math.random() * 1e9) | 0)),
    ai: opts.ai || { 1: { skill: st.ai, strat: st.strat, spend: st.spend, tac: stageIdx + 1 } }, winner: null, nextId: 1, events: [],
  };
  if (!opts.evenHp && st.enemyHp) B.sides[1].hp = B.sides[1].maxHp = st.enemyHp;   // tougher enemy castles on harder stages
  startPrep(B);
  return B;
}

function startPrep(B) {
  B.round++;
  if (B.round > BAL.maxRounds) { const [a, b] = B.sides; endBattle(B, a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1); return; }
  B.phase = 'prep'; B.timer = BAL.prepTime;
  const inc = BAL.income(B.round);
  for (const s of B.sides) { s.round = B.round; s.coins += inc; s.income = inc; s.bought = []; s.roundSummons = 0; s.execBudget = 0; s.leakLast = s.leakNow; s.leakNow = 0; }
  B.events.push({ type: 'prep', round: B.round });
  // every AI plans from the same snapshot of the opponent's towers (no peeking at this round's builds)
  B.towerSnap = B.sides.map(S => S.towers.map(t => t ? { type: t.type, invested: t.invested, mods: { ...t.mods } } : null));
  for (const k in B.ai) aiPlan(B, +k);
}

function startExec(B) {
  if (B.phase !== 'prep') return;
  B.phase = 'exec'; B.timer = BAL.execTime;
  // Reinforcements: during Execution a side may only spend the coins it held when Execution began
  for (const s of B.sides) { s.lastArmy = s.bought.slice(); s.bought = []; s.execBudget = s.coins; }
  B.spawnT = [0, 0]; B.aiT = 0.5;
  B.events.push({ type: 'exec', round: B.round });
}

function endBattle(B, winner) { B.phase = 'over'; B.winner = winner; B.events.push({ type: 'over', winner }); }

// ---------------------------------------------------------------- player / AI actions (return true on success)
function canPrep(B) { return B.phase === 'prep'; }
function actBuild(B, s, slot, type) {
  const S = B.sides[s], cost = TOW[type].cost;
  if (!canPrep(B) || S.towers[slot] || S.coins < cost || !S.ars.towers.has(type)) return false;
  const p = B.maps[s].slots[slot];
  S.coins -= cost;
  S.towers[slot] = { type, slot, x: p.x, y: p.y, dmg: 0, spd: 0, mods: Object.fromEntries(MOD_TYPES.map(m => [m, 0])),
                     target: 'first', cd: 0.3, stun: 0, invested: cost, aim: 0, flash: 0 };
  return true;
}
// existing towers can also be upgraded during Execution (Damage, Speed, modifiers) — no building or selling then —
// paid only from the coins held when Execution began (shared with Reinforcements)
const canUpgrade = B => B.phase === 'prep' || B.phase === 'exec';
function payUpgrade(B, S, c) {
  if (S.coins < c || (B.phase === 'exec' && S.execBudget < c)) return false;
  S.coins -= c; if (B.phase === 'exec') S.execBudget -= c; return true;
}
function actTowerUp(B, s, slot, kind) {
  const S = B.sides[s], tw = S.towers[slot]; if (!canUpgrade(B) || !tw) return false;
  const c = towerUpCost(tw, kind); if (c == null || !payUpgrade(B, S, c)) return false;
  tw[kind]++; tw.invested += c; return true;
}
function actMod(B, s, slot, m) {
  const S = B.sides[s], tw = S.towers[slot]; if (!canUpgrade(B) || !tw) return false;
  const c = modCost(tw, m, S); if (c == null || !payUpgrade(B, S, c)) return false;
  tw.mods[m]++; tw.invested += c; return true;
}
function actTarget(B, s, slot, mode) { const tw = B.sides[s].towers[slot]; if (!tw) return false; tw.target = mode; return true; }
function actSell(B, s, slot) {
  const S = B.sides[s], tw = S.towers[slot]; if (!canPrep(B) || !tw) return false;
  S.coins += Math.floor(tw.invested * BAL.sellRefund); S.towers[slot] = null; return true;
}
// Reinforcements: summoning is also open during Execution until BAL.reinforceCutoff seconds are left
const canReinforce = B => B.phase === 'exec' && B.timer > BAL.reinforceCutoff;
function actSummon(B, s, type) {
  const S = B.sides[s], cost = summonCost(S, type), ex = B.phase === 'exec';
  if (!(canPrep(B) || canReinforce(B)) || gruntLocked(B, type, s) || S.coins < cost) return false;
  if (ex && S.execBudget < cost) return false;          // coins earned this Execution can't be spent until next round
  S.coins -= cost; if (ex) S.execBudget -= cost;
  const n = gruntStats(S, type).count, order = B.nextId++;
  // joins the back of the waiting line (spawns at once if the line is empty); Execution summons can't be cancelled
  for (let i = 0; i < n; i++) S.line.push({ type, order, fresh: !ex, cost, bounty: i === 0 ? Math.round(cost * BAL.summonBounty) : 0 });
  if (ex) S.lastArmy.push(type); else S.bought.push(type);
  S.roundSummons = (S.roundSummons || 0) + 1;
  return true;
}
// cancel the most recent purchase of a type made this prep (full refund)
function actUnsummon(B, s, order) {
  const S = B.sides[s]; if (!canPrep(B)) return false;
  const units = S.line.filter(u => u.order === order && u.fresh); if (!units.length) return false;
  S.line = S.line.filter(u => u.order !== order);
  S.coins += units[0].cost;
  const i = S.bought.lastIndexOf(units[0].type); if (i >= 0) S.bought.splice(i, 1);
  S.roundSummons = Math.max(0, (S.roundSummons || 0) - 1);
  return true;
}
function actGruntUp(B, s, type, kind) {
  const S = B.sides[s]; if (!canPrep(B)) return false;
  const c = gruntUpCost(S, type, kind); if (c == null || S.coins < c) return false;
  S.coins -= c; S.up[type][kind]++; return true;
}

// ---------------------------------------------------------------- simulation step
function step(B, dt) {
  if (B.phase === 'over') return;
  B.t += dt;
  ageFx(B, dt);
  applyAuras(B);
  if (B.phase === 'prep') { B.timer -= dt; if (B.timer <= 0) startExec(B); return; }

  // ---- EXECUTION ----
  B.timer -= dt;
  B.aiT -= dt;
  if (B.aiT <= 0) { B.aiT = 1; for (const k in B.ai) { aiShoreUp(B, +k); aiReinforce(B, +k); } }
  for (let s = 0; s < 2; s++) spawnTick(B, s, dt);
  for (const g of B.grunts) if (g.alive) gruntTick(B, g, dt);
  if (B.phase === 'over') return;
  for (let s = 0; s < 2; s++) for (const tw of B.sides[s].towers) if (tw) towerTick(B, s, tw, dt);
  projTick(B, dt);
  B.grunts = B.grunts.filter(g => g.alive);

  const fieldClear = !B.grunts.length && !B.projs.length && !B.sides[0].line.length && !B.sides[1].line.length;
  if (fieldClear || B.timer <= 0) {
    // freeze: grunts (with HP, statuses) and unspawned line simply persist untouched into next round
    B.projs = [];
    for (const s of B.sides) for (const u of s.line) u.fresh = false;
    for (let i = 0; i < 2; i++) {    // idle army: no summon all round (Preparation or Execution) pays the enemy a big bounty
      if (B.sides[i].roundSummons) continue;
      const bonus = BAL.idlePenalty(B.round), O = B.sides[1 - i];
      O.coins += bonus; O.idleBonus = (O.idleBonus || 0) + bonus;
      B.events.push({ type: 'idle', side: i, bonus });
    }
    B.events.push({ type: 'execEnd', frozen: B.grunts.length + B.sides[0].line.length + B.sides[1].line.length });
    startPrep(B);
  }
}

function spawnTick(B, s, dt) {
  const S = B.sides[s];
  B.spawnT[s] -= dt;
  if (B.spawnT[s] > 0 || !S.line.length) return;
  const u = S.line.shift();
  const map = B.maps[1 - s], st = gruntStats(S, u.type), lane = B.laneRR[s]++ % map.lanes.length;
  if (u.bounty) { S.coins += u.bounty; S.bountyEarned = (S.bountyEarned || 0) + u.bounty; }
  const g = {
    id: B.nextId++, type: u.type, owner: s, map: 1 - s, lane, fly: st.fly, straight: false, d: 0, x: 0, y: 0, face: -1,
    hp: st.hp, max: st.hp, spd: st.spd, dmg: st.dmg, reward: GRU[u.type].reward, alive: true, prog: 0,
    slowT: 0, slowAmt: 0, stunT: 0, poisonT: 0, poisonDps: 0, stealthT: 0, stealthDur: st.stealth, dodges: st.dodges,
    dr: st.dr, regen: st.regen, evasion: st.evasion, taunt: st.taunt, roarEvery: st.roarEvery, roarDur: st.roarDur,
    roarT: st.roarEvery ? 2.5 : 0, hitFlash: 0, wob: B.rng() * 6.28,
    splashRed: st.splashRed || 0, heal: st.heal || 0, sanct: !!st.sanct, blastDur: st.blastDur || 0, blastAll: !!st.blastAll,
    sunderT: 0, sunderAmt: 0, groundT: 0, shieldT: 0, revealed: false, toll: 0,
  };
  placeGrunt(B, g);
  B.grunts.push(g);
  B.spawnT[s] = spawnGap(S.line.length);
  B.fx.push({ kind: 'spawn', map: g.map, x: g.x, y: g.y, t: 0, life: 0.5 });
  if (u.bounty) B.fx.push({ kind: 'coin', map: g.map, owner: s, x: g.x, y: g.y - 24, text: '+' + u.bounty, t: 0, life: 1 });
}

function gruntLane(B, g) { const m = B.maps[g.map]; return g.straight ? m.fly[g.lane] : m.lanes[g.lane]; }
function placeGrunt(B, g) {
  const L = gruntLane(B, g), p = lanePos(L, g.d);
  g.x = p.x; g.y = p.y; if (p.dx) g.face = Math.sign(p.dx); g.prog = g.d / L.len;
}

function gruntTick(B, g, dt) {
  g.hitFlash = Math.max(0, g.hitFlash - dt);
  if (g.stealthT > 0) g.stealthT -= dt;
  if (g.poisonT > 0) { g.poisonT -= dt; damage(B, g, g.poisonDps * dt, g.map, true); if (!g.alive) return; }
  if (g.regen && g.hp < g.max) g.hp = Math.min(g.max, g.hp + g.max * g.regen * dt);
  if (g.slowT > 0) g.slowT -= dt;
  if (g.sunderT > 0) g.sunderT -= dt;
  if (g.groundT > 0) g.groundT -= dt;
  if (g.shieldT > 0) g.shieldT -= dt;
  if (g.type === 'priest') {          // heals nearby allies; Sanctuary lvl 3 shields an ally that drops under 30%
    for (const o of B.grunts) if (o !== g && o.alive && o.owner === g.owner && o.map === g.map && dist(o, g) <= 90) {
      if (o.hp < o.max) o.hp = Math.min(o.max, o.hp + o.max * g.heal * dt);
      if (g.sanct && !o.shieldUsed && o.hp < o.max * 0.3) { o.shieldUsed = true; o.shieldT = 2; B.fx.push({ kind: 'text', map: g.map, x: o.x, y: o.y - 28, text: 'Shield!', col: '#ffe08a', t: 0, life: 0.9 }); }
    }
    g.healFx = (g.healFx || 0) - dt;
    if (g.healFx <= 0) { g.healFx = 1; B.fx.push({ kind: 'heal', map: g.map, x: g.x, y: g.y, t: 0, life: 0.8 }); }
  }
  if (g.type === 'sapper' && !g.blasted) {   // sabotage the first tower it passes
    const near = B.sides[g.map].towers.filter(tw => tw && dist(tw, g) <= 70).sort((a, b) => dist(a, g) - dist(b, g));
    if (near.length) {
      g.blasted = true;
      for (const tw of g.blastAll ? near : near.slice(0, 1)) tw.stun = Math.max(tw.stun, g.blastDur);
      B.fx.push({ kind: 'boom', map: g.map, x: near[0].x, y: near[0].y, r: g.blastAll ? 70 : 34, t: 0, life: 0.5 });
      B.fx.push({ kind: 'text', map: g.map, x: near[0].x, y: near[0].y - 50, text: 'Sabotage!', col: '#ffb35a', t: 0, life: 1 });
    }
  }
  if (g.type === 'dragon') {
    if (g.fly && g.hp < g.max / 2) { g.fly = false; B.fx.push({ kind: 'text', map: g.map, x: g.x, y: g.y - 30, text: 'Landed!', col: '#ffcf5a', t: 0, life: 1.2 }); }
    g.roarT -= dt;
    if (g.roarT <= 0) {
      let best = null, bd = GRU.dragon.roarRange;
      for (const tw of B.sides[g.map].towers) if (tw && tw.stun <= 0) { const d = dist(tw, g); if (d < bd) { bd = d; best = tw; } }
      if (best) { best.stun = g.roarDur; g.roarT = g.roarEvery; B.fx.push({ kind: 'roar', map: g.map, x: g.x, y: g.y, tx: best.x, ty: best.y, t: 0, life: 0.6 }); }
      else g.roarT = 0.5;
    }
  }
  if (g.stunT > 0) { g.stunT -= dt; return; }
  const sp = g.spd * (g.slowT > 0 ? 1 - g.slowAmt : 1) * (1 - (g.toll || 0));
  g.d += sp * dt;
  const L = gruntLane(B, g);
  if (g.d >= L.len) {
    g.alive = false;
    const D = B.sides[g.map];
    D.hp = Math.max(0, D.hp - g.dmg); D.leakNow += g.dmg;
    B.fx.push({ kind: 'baseHit', map: g.map, x: L.pts[L.pts.length - 1].x, y: L.pts[L.pts.length - 1].y, text: '-' + g.dmg, t: 0, life: 0.9 });
    B.events.push({ type: 'baseHit', side: g.map, dmg: g.dmg });
    if (D.hp <= 0) endBattle(B, 1 - g.map);
    return;
  }
  placeGrunt(B, g);
}

function targetable(tw, g) { return g.alive && (g.stealthT <= 0 || g.revealed) && (isAir(g) ? TOW[tw.type].air : TOW[tw.type].ground); }

function pickTargets(B, s, tw, st) {
  const inR = B.grunts.filter(g => g.map === s && targetable(tw, g) && dist(g, tw) <= st.range);
  if (!inR.length) return [];
  // Cavalry steals aggro: towers within its taunt radius must target it
  const taunters = inR.filter(g => g.taunt && dist(g, tw) <= g.taunt);
  const score = { first: g => g.prog, strong: g => g.hp, weak: g => -g.hp, close: g => -dist(g, tw) }[tw.target];
  const sort = arr => arr.sort((a, b) => score(b) - score(a));
  const out = sort(taunters).concat(sort(inR.filter(g => !taunters.includes(g))));
  return out.slice(0, st.shots);
}

function towerTick(B, s, tw, dt) {
  tw.flash = Math.max(0, tw.flash - dt);
  if (tw.stun > 0) { tw.stun -= dt; return; }
  if (TOW[tw.type].support) return;          // War Bell never fires
  tw.cd -= dt;
  if (tw.cd > 0) return;
  const st = towerStats(tw), tg = pickTargets(B, s, tw, st);
  if (!tg.length) { tw.cd = 0.1; return; }
  tw.cd = st.rate; tw.flash = 0.15;
  tw.aim = Math.atan2(tg[0].y - tw.y, tg[0].x - tw.x);
  if (tw.type === 'ballista') { ballistaShot(B, s, tw, st, tg[0]); return; }
  for (const g of tg) {
    if (tw.type === 'archer') B.projs.push({ kind: 'arrow', map: s, x: tw.x, y: tw.y - 34, tg: g, spd: 620, dmg: st.dmg, tw });
    else if (tw.type === 'mage') B.projs.push({ kind: 'orb', map: s, x: tw.x, y: tw.y - 40, tg: g, spd: 480, dmg: st.dmg, tw });
    else {
      // lead the target a little
      const ahead = { ...g }; const L = gruntLane(B, g); const p = lanePos(L, g.d + g.spd * 0.5 * (g.slowT > 0 ? 1 - g.slowAmt : 1) * (g.stunT > 0 ? 0 : 1));
      B.projs.push({ kind: 'rock', map: s, x0: tw.x, y0: tw.y - 30, tx: p.x, ty: p.y, t: 0, dur: 0.55, x: tw.x, y: tw.y, dmg: st.dmg, tw, primary: g, splash: st.splash });
    }
  }
}

// Ballista: an instant bolt along the line through its target, hitting up to st.pierce grunts (nearest first)
function ballistaShot(B, s, tw, st, tgt) {
  const len = st.range + 30, ang = Math.atan2(tgt.y - tw.y, tgt.x - tw.x);
  const a = { x: tw.x, y: tw.y }, b = { x: tw.x + Math.cos(ang) * len, y: tw.y + Math.sin(ang) * len };
  const hits = B.grunts.filter(g => g.map === s && targetable(tw, g) && distToSeg(g, a, b) <= 22).sort((p, q) => dist(p, tw) - dist(q, tw)).slice(0, st.pierce);
  B.fx.push({ kind: 'bolt', map: s, x: tw.x, y: tw.y - 28, tx: b.x, ty: b.y, t: 0, life: 0.22 });
  for (const g of hits) hit(B, s, tw, g, st.dmg * (isAir(g) ? TOW.ballista.flyBonus : 1), true);
}

function projTick(B, dt) {
  for (const p of B.projs) {
    if (p.done) continue;
    if (p.kind === 'rock') {
      p.t += dt; const k = Math.min(1, p.t / p.dur);
      p.x = p.x0 + (p.tx - p.x0) * k; p.y = p.y0 + (p.ty - p.y0) * k; p.h = Math.sin(k * Math.PI) * 70;
      if (k >= 1) { p.done = true; rockImpact(B, p); }
      continue;
    }
    const g = p.tg;
    if (!g.alive || (g.stealthT > 0 && !g.revealed)) { p.done = true; continue; }
    const dx = g.x - p.x, dy = (g.y - (isAir(g) ? 22 : 6)) - p.y, d = Math.hypot(dx, dy), mv = p.spd * dt;
    p.ang = Math.atan2(dy, dx);
    if (d <= mv + 4) { p.done = true; primaryHit(B, p.map, p.tw, g, p.dmg); }
    else { p.x += dx / d * mv; p.y += dy / d * mv; }
  }
  B.projs = B.projs.filter(p => !p.done);
}

function rockImpact(B, p) {
  B.fx.push({ kind: 'boom', map: p.map, x: p.tx, y: p.ty, r: p.splash, t: 0, life: 0.45 });
  const hitList = B.grunts.filter(g => g.map === p.map && g.alive && !isAir(g) && dist(g, { x: p.tx, y: p.ty }) <= p.splash);
  hitList.sort((a, b) => dist(a, { x: p.tx, y: p.ty }) - dist(b, { x: p.tx, y: p.ty }));
  hitList.forEach((g, i) => hit(B, p.map, p.tw, g, p.dmg, true));
  if (hitList.length) chainBounces(B, p.map, p.tw, hitList[0], p.dmg, new Set(hitList));
}

function primaryHit(B, s, tw, g, dmg) {
  const landed = hit(B, s, tw, g, dmg, true);
  const m = tw.mods;
  if (landed && m.area && tw.type !== 'catapult') {
    const A = BAL.mods.area, r = A.radius[m.area - 1];
    B.fx.push({ kind: 'boom', map: s, x: g.x, y: g.y, r, t: 0, life: 0.35, soft: true });
    for (const o of B.grunts) if (o !== g && o.map === s && targetable(tw, o) && dist(o, g) <= r) hit(B, s, tw, o, dmg * A.pct[m.area - 1], false);
  }
  chainBounces(B, s, tw, g, dmg, new Set([g]));
}

function chainBounces(B, s, tw, from, dmg, used) {
  const n = towerStats(tw).bounce; let last = from, d = dmg;
  for (let k = 0; k < n; k++) {
    let best = null, bd = 130;
    for (const o of B.grunts) if (o.map === s && !used.has(o) && targetable(tw, o)) { const dd = dist(o, last); if (dd < bd) { bd = dd; best = o; } }
    if (!best) break;
    d *= tw.type === 'mage' ? 0.8 : 0.7;
    B.fx.push({ kind: 'zap', map: s, x: last.x, y: last.y - 10, tx: best.x, ty: best.y - 10, col: tw.type === 'mage' ? '#b98cff' : '#ffe08a', t: 0, life: 0.25 });
    used.add(best); hit(B, s, tw, best, d, false); last = best;
  }
}

function hit(B, s, tw, g, dmg, primary) {
  if (!g.alive) return false;
  if (g.dodges > 0) {
    g.dodges--; g.stealthT = g.stealthDur;
    B.fx.push({ kind: 'text', map: s, x: g.x, y: g.y - 26, text: 'Dodge!', col: '#c9f', t: 0, life: 0.8 });
    return false;
  }
  if (g.evasion && B.rng() < g.evasion) { B.fx.push({ kind: 'text', map: s, x: g.x, y: g.y - 26, text: 'miss', col: '#ddd', t: 0, life: 0.6 }); return false; }
  const m = tw.mods, M = BAL.mods;
  if (m.poison) { g.poisonDps = Math.max(g.poisonT > 0 ? g.poisonDps : 0, M.poison.dps[m.poison - 1]); g.poisonT = M.poison.dur; }
  const immune = g.type === 'ram';            // Battering Ram ignores slow and stun
  if (m.slow && !immune) { g.slowAmt = Math.max(g.slowT > 0 ? g.slowAmt : 0, M.slow.amt[m.slow - 1]); g.slowT = M.slow.dur; }
  if (m.stun && !immune && B.rng() < M.stun.chance[m.stun - 1]) g.stunT = Math.max(g.stunT, M.stun.dur * (g.type === 'dragon' ? 0.5 : 1));
  if (m.sunder) { g.sunderAmt = Math.max(g.sunderT > 0 ? g.sunderAmt : 0, M.sunder.amt[m.sunder - 1]); g.sunderT = M.sunder.dur; }
  if (m.harpoon && g.fly) g.groundT = Math.max(g.groundT, M.harpoon.dur[m.harpoon - 1]);
  g.hitFlash = 0.1;
  const weak = GRU[g.type].weakTo && GRU[g.type].weakTo[tw.type];
  if (weak) B.fx.push({ kind: 'weak', map: s, x: g.x, y: g.y - 18, t: 0, life: 0.3 });
  const siege = TOW[tw.type].armorBonus && GRU[g.type].armored && !isAir(g);   // siege vs armor: bonus damage, ignores damage reduction
  const splashCut = g.splashRed && (!primary || tw.type === 'catapult') ? 1 - g.splashRed : 1;   // Ram's Reinforced skill
  damage(B, g, dmg * (weak || 1) * (siege ? TOW[tw.type].armorBonus : 1) * splashCut, s, false, siege);
  return true;
}

function damage(B, g, amt, s, dot, pierce) {
  if (!g.alive || g.shieldT > 0) return;      // Sanctuary shield blocks all damage
  g.hp -= amt * (pierce ? 1 : 1 - g.dr) * (g.sunderT > 0 ? 1 + g.sunderAmt : 1);
  if (g.hp <= 0) {
    g.alive = false;
    const D = B.sides[s]; D.coins += g.reward; D.kills++;
    B.fx.push({ kind: 'coin', map: s, owner: s, x: g.x, y: g.y - 20, text: '+' + g.reward, t: 0, life: 1 });
    B.fx.push({ kind: 'die', map: s, x: g.x, y: g.y, type: g.type, t: 0, life: 0.5 });
  }
}

function ageFx(B, dt) { for (const f of B.fx) f.t += dt; B.fx = B.fx.filter(f => f.t < f.life); }

// ---------------------------------------------------------------- ENEMY AI
// commander tactic n is on when cfg.tac (the stage number) has reached it; cfg.tacOff lists tactics switched off (testing)
const hasTac = (cfg, n) => !!cfg && (cfg.tac || 0) >= n && !(cfg.tacOff && cfg.tacOff.includes(n));
function aiPlan(B, s) {
  const cfg = B.ai[s], skill = cfg.skill, rng = B.rng;
  const me = B.sides[s], op = B.sides[1 - s], r = B.round;
  // what is the opponent sending at us?
  let opVal = 0, opAir = 0;
  for (const t of op.lastArmy) { opVal += GRU[t].cost; if (GRU[t].fly) opAir += GRU[t].cost; }
  const airFrac = opVal ? opAir / opVal : 0.3;
  const myDef = towerValue(me);
  // grunts already standing on our map count as an immediate threat
  const frozenThreat = B.grunts.filter(g => g.map === s).reduce((a, g) => a + GRU[g.type].cost * (g.hp / g.max), 0);

  let share = 0.5;                                 // share of coins for offense
  if (r === 1) share = 0.4 + rng() * 0.2;
  else {
    if (me.leakLast >= 3) share -= 0.12 * skill + 0.05;
    if (opVal + frozenThreat > myDef * 0.9) share -= 0.1;
    if (op.leakLast >= 3) share += 0.1 * skill + 0.05;
    if (me.hp < op.hp - 8) share -= 0.08;
    if (me.hp > op.hp + 8) share += 0.05;
    if (frozenThreat > 60) share -= 0.1;
  }
  const strat = STRATS[cfg.strat || 'balanced'];
  if (cfg.offShare != null) share = cfg.offShare;
  else { share = strat.off(r) + (share - 0.5) * 0.6; share += (rng() - 0.5) * 0.3 * (1.2 - skill); }
  // TACTICS (unlock as the campaign goes on; cfg.tac = stage number for enemy commanders)
  // tactic 3+: go for the kill when the opponent's castle is nearly down; turtle when our own castle is about to fall
  if (hasTac(cfg, 3)) {
    const pressure = B.grunts.filter(g => g.map === 1 - s).reduce((a, g) => a + g.dmg, 0) + me.line.reduce((a, u) => a + GRU[u.type].dmg, 0);
    if (op.hp <= 10 || pressure >= op.hp * 0.6) share = Math.max(share, 0.8);
    else if (me.hp <= 8 && me.hp < op.hp) share = Math.min(share, 0.35);
  }
  share = clamp(share, 0.15, 0.9);

  // weaker AIs hesitate and leave coins unspent
  const startCoins = me.coins * (cfg.spend != null ? cfg.spend : 0.5 + 0.5 * skill);   // sharper commanders put more of their coins to work
  let reserve = me.coins - startCoins, defBudget = startCoins * (1 - share), hoard = false;
  // Siege Master hoards between sieges; Dragon Lord saves up for Dragons
  if (strat.pulse && !strat.pulse(r)) { defBudget = startCoins * 0.4; hoard = true; }
  if (strat.saveFor && !gruntLocked(B, strat.saveFor, s) && me.coins < summonCost(me, strat.saveFor) + 40 && r % 2 === 1) { defBudget = startCoins * 0.3; hoard = true; }
  aiDefend(B, s, cfg.noArmy ? me.coins : Math.min(defBudget, me.coins - 20), airFrac, skill, strat);   // keep enough for at least one summon
  aiAttack(B, s, skill, cfg, reserve, strat, hoard);
}

// tactic 6+: shore up — when your grunts are past 75% of its path, spend up to 20% of its usable coins upgrading the towers that can hit them
function aiShoreUp(B, s) {
  const cfg = B.ai[s], me = B.sides[s];
  if (!hasTac(cfg, 6) || B.phase !== 'exec' || cfg.noArmy) return;
  const strat = STRATS[cfg.strat || 'balanced'];
  if (strat.pulse || strat.saveFor) return;                          // hoarding commanders keep their savings for the big push
  const deep = B.grunts.filter(g => g.map === s && g.alive && g.prog > 0.75);
  if (!deep.length) return;
  const hits = tw => deep.filter(g => (g.fly ? TOW[tw.type].air : TOW[tw.type].ground) && dist(g, tw) <= towerStats(tw).range + 40).length;
  const towers = me.towers.filter(tw => tw && hits(tw)).sort((a, b) => hits(b) - hits(a));
  let spend = me.execBudget * 0.2;
  for (const tw of towers) for (const k of tw.dmg <= tw.spd ? ['dmg', 'spd'] : ['spd', 'dmg']) {
    const c = towerUpCost(tw, k);
    if (c != null && c <= spend && actTowerUp(B, s, tw.slot, k)) spend -= c;
  }
}

// tactic 4+: Reinforcements — when its attack is breaking through, spend up to 30% of its usable coins on its lead grunt type
function aiReinforce(B, s) {
  const cfg = B.ai[s], me = B.sides[s];
  if (!hasTac(cfg, 4) || !canReinforce(B) || cfg.noArmy || cfg.token) return;
  const strat = STRATS[cfg.strat || 'balanced'];
  if (strat.pulse || strat.saveFor) return;                          // hoarding commanders keep their savings for the big push
  const op = B.sides[1 - s], deep = B.grunts.filter(g => g.owner === s && g.map === 1 - s && g.prog > 0.7);
  if (!deep.length || deep.reduce((a, g) => a + g.dmg, 0) * 2 < Math.min(op.hp, 6)) return;   // only press a breakthrough
  const pref = typeof strat.units === 'function' ? strat.units(B.round) : strat.units;
  const ok = t => !gruntLocked(B, t, s);
  let lead = cfg.core && cfg.core.find(ok);
  if (!lead && pref) lead = Object.keys(pref).filter(ok).sort((a, b) => pref[b] - pref[a])[0];
  if (!lead) lead = 'knight';
  let spend = me.execBudget * 0.3;
  for (let g = 0; g < 30; g++) {
    const t = summonCost(me, lead) <= Math.min(spend, me.execBudget) ? lead : GRUNT_TYPES.filter(ok).sort((a, b) => summonCost(me, a) - summonCost(me, b)).find(x => summonCost(me, x) <= Math.min(spend, me.execBudget));
    if (!t) break;
    const c = summonCost(me, t); if (!actSummon(B, s, t)) break; spend -= c;
  }
}

function aiDefend(B, s, budget, airFrac, skill, strat = STRATS.balanced) {
  const me = B.sides[s], map = B.maps[s], rng = B.rng, r = B.round;
  const cfgT = B.ai[s];
  let spent = 0, guard = 60;
  const order = map.slots.map((_, i) => i).sort((a, b) => map.cover[b] - map.cover[a]);
  while (guard-- > 0) {
    const left = Math.min(budget - spent, me.coins);
    const towers = me.towers.filter(Boolean);
    const empty = order.filter(i => !me.towers[i]);
    const support = towers.filter(t => TOW[t.type].support).length;
    const want = Math.min(map.slots.length, 2 + Math.floor(r * 0.8));
    const opts = [];
    if (empty.length && towers.length < want) {
      const aa = towers.filter(t => TOW[t.type].air).length;
      const needAir = !strat.noAirSense && (airFrac > 0.3 || r >= 4);
      const tw8 = strat.towers || { catapult: 1.3, archer: 1, mage: 1, ballista: 0.9, bell: 0.5 };
      const pickT = list0 => { const list = list0.filter(t => me.ars.towers.has(t)); if (!list.length) return 'archer'; const tot = list.reduce((a, t) => a + (tw8[t] || 0.3), 0); let x = rng() * tot; for (const t of list) { x -= tw8[t] || 0.3; if (x <= 0) return t; } return list[0]; };
      let type;
      if (needAir && aa < Math.max(1, Math.ceil(towers.length * (0.4 + airFrac * 0.5)))) type = pickT(['archer', 'mage', 'ballista']);
      else type = pickT(TOWER_TYPES);
      if (skill < 0.5 && rng() < 0.4) type = pickT(TOWER_TYPES.filter(t => !NEW_UNITS.includes(t) || me.ars.towers.has(t)).sort(() => rng() - 0.5).slice(0, 1));
      if (TOW[type].support && (towers.length < 3 || support >= Math.floor(towers.length / 4))) type = 'archer';   // a Bell needs towers around it, and only one per 4 towers
      if (TOW[type].cost > left) type = 'archer';
      const key = TOW[type].support ? (i => me.towers.filter(t => t && !TOW[t.type].support && dist(t, map.slots[i]) <= TOW.bell.aura).length * 1000 + map.cover[i])
        : TOW[type].air ? (i => map.aCover[i] * 2 + map.gCover[i]) : (i => map.gCover[i]);
      const best = empty.slice().sort((a, b) => key(b) - key(a));
      const slot = skill > rng() ? best[0] : empty[(rng() * empty.length) | 0];
      opts.push({ cost: TOW[type].cost, w: 3, run: () => actBuild(B, s, slot, type) });
    }
    for (const tw of towers) {
      const rel = TOW[tw.type].air || TOW[tw.type].support ? 1 : Math.max(0.1, 1 - airFrac * (0.4 + skill));   // don't pour coins into catapults vs flyers
      for (const k of ['dmg', 'spd']) { const c = towerUpCost(tw, k); if (c != null) opts.push({ cost: c, w: rel * 1.2 / (1 + tw[k]), run: () => actTowerUp(B, s, tw.slot, k) }); }
      const pref = { archer: ['multi', 'poison', 'slow'], catapult: ['area', 'stun', 'poison'], mage: ['bounce', 'stun', 'slow'], ballista: ['pierce', 'sunder', 'harpoon'], bell: ['rally', 'watchman', 'toll'] }[tw.type];
      for (const m of MOD_TYPES) {
        const c = modCost(tw, m, me); if (c == null) continue;
        const pi = pref.indexOf(m), w = pi >= 0 ? (hasTac(cfgT, 7) ? [2.6, 1.6, 0.3][pi] : 1.3 - pi * 0.3) * (0.4 + skill) : 0.15;   // tactic 7+: commits to the strongest modifiers
        opts.push({ cost: c, w: rel * w / (1 + tw.mods[m]), run: () => actMod(B, s, tw.slot, m) });
      }
    }
    const ok = opts.filter(o => o.cost <= left);
    if (!ok.length) break;
    let tot = ok.reduce((a, o) => a + o.w, 0), x = rng() * tot, pick = ok[0];
    for (const o of ok) { x -= o.w; if (x <= 0) { pick = o; break; } }
    const before = me.coins;
    if (!pick.run()) break;
    spent += before - me.coins;
  }
}

function aiAttack(B, s, skill, cfg, reserve = 0, strat = STRATS.balanced, hoard = false) {
  const me = B.sides[s], op = B.sides[1 - s], rng = B.rng, r = B.round;
  if (cfg.noArmy) return;                                                   // test: pure turtle, never summons
  if (cfg.token) { if (!actSummon(B, s, 'rogue')) actSummon(B, s, 'knight'); return; }   // test: one cheap unit per round
  let ground = 0, aa = 0, mage = 0, single = 0;
  let towersN = 0, soft = 0;   // soft = coins the opponent has put into slow/stun (Battering Rams ignore them)
  for (const t of (B.towerSnap ? B.towerSnap[1 - s] : op.towers)) if (t) {
    if (TOW[t.type].support) continue;
    const v = t.invested; towersN++; soft += ((t.mods.slow || 0) + (t.mods.stun || 0)) * 60;
    if (TOW[t.type].air) aa += v; else ground += v;
    if (t.type === 'mage' || t.mods.area || t.mods.bounce) mage += v; else single += v;
  }
  const w = { knight: 1, rogue: 0.8, cavalry: r >= 2 ? 0.8 : 0.2, gargoyle: 0.8, bats: 0.8, dragon: 0, ram: r >= 2 ? 0.5 : 0.1, priest: r >= 3 ? 0.4 : 0, sapper: 0.4 };
  const sk = skill;
  if (ground > aa) { w.gargoyle += 1.2 * sk; w.bats += 1 * sk; w.dragon += 0.6 * sk; }
  if (aa > ground * 1.5) { w.knight += 0.6 * sk; w.cavalry += 0.6 * sk; w.rogue += 0.4 * sk; }
  if (mage > single) { w.bats *= 1 - 0.6 * sk; w.rogue *= 1 - 0.5 * sk; w.cavalry += 0.6 * sk; w.knight += 0.4 * sk; }
  else { w.bats += 0.6 * sk; w.rogue += 0.5 * sk; }
  if (r >= GRU.dragon.unlock) w.dragon += 0.25 + (aa < ground ? 0.6 : 0);
  if (soft > 150) w.ram += 0.8 * sk;                     // slow/stun-heavy defence: send Rams
  if (towersN >= 6) w.sapper += 0.6 * sk;                // tower-heavy defence: send Sappers
  if (towersN >= 4) w.priest += 0.3 * sk;
  if (cfg.only) for (const k in w) w[k] = cfg.only.includes(k) ? 1 : 0;
  // commander's preferred army (non-adaptive commanders mostly ignore counters)
  const pref = typeof strat.units === 'function' ? strat.units(r) : strat.units;
  if (pref && !cfg.only) for (const k in w) w[k] = (strat.adaptive ? w[k] : w[k] * 0.15) + (pref[k] || 0);
  for (const t of GRUNT_TYPES) if (gruntLocked(B, t, s)) w[t] = 0;
  const themed = pref && !strat.adaptive;

  // commit to a 2-type core army (kept for several rounds so upgrades compound)
  if (!cfg.only && !themed && (!cfg.core || r - cfg.coreSince >= 8 + Math.round(skill * 4) || (r === GRU.dragon.unlock && w.dragon > 1))) {
    const avail = GRUNT_TYPES.filter(t => !gruntLocked(B, t, s) && w[t] > 0);
    const scored = avail.map(t => [t, w[t] * (1 + rng() * 1.5 * (1.1 - skill))]).sort((a, b) => b[1] - a[1]);
    cfg.core = scored.slice(0, 2).map(x => x[0]); cfg.coreSince = r;
  }
  // waves of one type arrive as a dense push, so each round leans on one core type
  if (cfg.core) { const lead = cfg.core[rng() < 0.6 ? 0 : 1]; for (const t of GRUNT_TYPES) w[t] = t === lead ? w[t] + 3 : cfg.core.includes(t) ? w[t] * 0.3 : w[t] * 0.05; }
  // grunt upgrades from round 3
  if (!hoard && r >= 3 && (hasTac(cfg, 5) || rng() < 0.35 + 0.4 * skill)) {   // tactic 5+: upgrades its core army every round
    const fav = cfg.core ? cfg.core[rng() < 0.7 ? 0 : 1] : Object.keys(w).filter(k => !gruntLocked(B, k, s)).sort((a, b) => w[b] - w[a])[0];
    const kinds = strat.upg ? strat.upg : r >= 7 && me.up[fav].hp >= 2 ? ['ct', 'sp', 'hp'] : ['hp', 'sp'];
    for (const k of kinds) { const c = gruntUpCost(me, fav, k); if (c != null && c <= me.coins * 0.45) { actGruntUp(B, s, fav, k); break; } }
  }

  let guard = 200;
  while (!hoard && guard-- > 0) {
    const ok = GRUNT_TYPES.filter(t => !gruntLocked(B, t, s) && summonCost(me, t) <= me.coins - reserve && w[t] > 0);
    if (!ok.length) break;
    let tot = ok.reduce((a, t) => a + w[t], 0), x = rng() * tot, pick = ok[0];
    for (const t of ok) { x -= w[t]; if (x <= 0) { pick = t; break; } }
    if (!actSummon(B, s, pick)) break;
  }
  // never leave a round without a summon (avoids handing the enemy the idle bounty)
  if (!me.bought.length) { const cheap = GRUNT_TYPES.filter(t => !gruntLocked(B, t, s)).sort((a, b) => summonCost(me, a) - summonCost(me, b))[0]; actSummon(B, s, cheap); }
}

if (typeof module !== 'undefined') module.exports = { CH2_ITEMS, applyAuras, CHAPTERS, cmdOf, stageLabel, canReinforce, canUpgrade, actTowerUp, actMod, META, makeArsenal, enemyArsenal, ALL_ITEMS, STRATS, BAL, STAGES, TOW, GRU, DW, DH, newBattle, step, startExec, buildMap, distToSeg, towerValue, actSummon, actBuild, actMod };
