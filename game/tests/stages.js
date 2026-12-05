// Player proxy (balanced AI) vs every stage's commander. node test/stages.js [n] [proxySkill]
const S = require('../src/sim.js');
const n = +process.argv[2] || 24, sk = +(process.argv[3] || 0.6);
const t0 = Date.now();
let rows = [];
S.STAGES.forEach((st, i) => {
  let w = 0, R = [], hpLeft = 0, to = 0;
  for (let k = 0; k < n; k++) {
    const B = S.newBattle(i, { seed: 13 + k * 3571, ai: { 0: { skill: sk }, 1: { skill: st.ai, strat: st.strat } } });
    B.events.length = 0;
    while (B.phase !== 'over' && B.t < 9000) { if (B.phase === 'prep') S.startExec(B); S.step(B, 1 / 30); for (const e of B.events) if (e.type === 'execEnd' && e.frozen) to++; B.events.length = 0; }
    if (B.winner === 0) { w++; hpLeft += B.sides[0].hp; }
    R.push(B.round);
  }
  R.sort((a, b) => a - b);
  console.log(`${String(i + 1).padStart(2)} ${st.name.padEnd(19)} ${S.STRATS[st.strat].name.padEnd(17)} player wins ${String(Math.round(100 * w / n)).padStart(3)}%  median rounds ${String(R[n >> 1]).padStart(2)}  p90 ${R[Math.floor(n * .9)]}  freezes/battle ${(to / n).toFixed(1)}`);
});
console.log('time', ((Date.now() - t0) / 1000).toFixed(0) + 's');
