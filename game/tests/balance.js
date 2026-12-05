// Headless AI-vs-AI balance runs: node test/balance.js
const S = require('../src/sim.js');

// slot placement sanity
S.STAGES.forEach((st, i) => {
  const m = S.buildMap(st, false);
  m.slots.forEach((p, j) => {
    let md = 1e9;
    for (const l of m.lanes) for (let k = 1; k < l.pts.length; k++) md = Math.min(md, S.distToSeg(p, l.pts[k - 1], l.pts[k]));
    if (md < 48) console.log(`stage ${i} slot ${j} too close to path: ${md.toFixed(1)}`);
  });
  console.log(`stage ${i} lane lengths`, m.lanes.map(l => l.len | 0), 'fly', m.fly.map(l => l.len | 0));
});

function run(stage, ai, seed) {
  const B = S.newBattle(stage, { seed, ai });
  let execTimes = [], t0 = 0, timeouts = 0, frozenMax = 0;
  B.events.length = 0;
  while (B.phase !== 'over') {
    if (B.phase === 'prep') S.startExec(B);
    S.step(B, 1 / 30);
    for (const e of B.events) {
      if (e.type === 'execEnd') { if (e.frozen) timeouts++; frozenMax = Math.max(frozenMax, e.frozen); }
    }
    B.events.length = 0;
    if (B.t > 3600) break;
  }
  return { winner: B.winner, rounds: B.round, hp: B.sides.map(s => s.hp), timeouts, frozenMax };
}

function batch(label, stage, ai, n = 40) {
  let w = [0, 0, 0], rounds = 0, to = 0, fm = 0, rr = [];
  for (let i = 0; i < n; i++) {
    const r = run(stage, JSON.parse(JSON.stringify(ai)), 1000 + i * 7919);
    w[r.winner === -1 ? 2 : r.winner]++; rounds += r.rounds; rr.push(r.rounds); to += r.timeouts; fm = Math.max(fm, r.frozenMax);
  }
  rr.sort((a, b) => a - b);
  console.log(`${label.padEnd(34)} side0 ${w[0]}  side1 ${w[1]}  draw ${w[2]} | rounds avg ${(rounds / n).toFixed(1)} median ${rr[n >> 1]} min ${rr[0]} max ${rr[n - 1]} | timeouts/battle ${(to / n).toFixed(1)} maxFrozen ${fm}`);
}

const N = +process.argv[2] || 40;
const mode = process.argv[3] || 'all';
for (let st = 0; st < 3; st++) {
  console.log(`--- stage ${st}`);
  if (mode === 'all' || mode === 'core') {
    batch('mirror skill .6 vs .6', st, { 0: { skill: 0.6 }, 1: { skill: 0.6 } }, N);
    batch('skill .9 vs .3', st, { 0: { skill: 0.9 }, 1: { skill: 0.3 } }, N);
    batch('turtle(.2) vs balanced', st, { 0: { skill: 0.7, offShare: 0.2 }, 1: { skill: 0.7 } }, N);
    batch('rush(.8) vs balanced', st, { 0: { skill: 0.7, offShare: 0.8 }, 1: { skill: 0.7 } }, N);
    batch('NO army (pure turtle) vs balanced', st, { 0: { skill: 0.7, noArmy: true }, 1: { skill: 0.7 } }, N);
    batch('token army (1 rogue/rnd) vs balanced', st, { 0: { skill: 0.7, token: true }, 1: { skill: 0.7 } }, N);
  }
  if (mode === 'all' || mode === 'units') {
    for (const only of [['knight'], ['rogue'], ['cavalry'], ['gargoyle'], ['bats'], ['gargoyle', 'bats', 'dragon'], ['knight', 'cavalry', 'rogue']])
      batch(only.join('+') + ' vs balanced', st, { 0: { skill: 0.7, only }, 1: { skill: 0.7 } }, N);
  }
}
