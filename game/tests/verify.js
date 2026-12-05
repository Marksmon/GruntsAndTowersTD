const S = require('../src/sim.js');
const target = [85, 78, 72, 66, 60, 54, 48, 42, 36, 30], n = 120;
for (const i of process.argv[2].split(',').map(Number)) {
  const st = S.STAGES[i]; let w = 0, R = [], fz = 0;
  for (let k = 0; k < n; k++) { const B = S.newBattle(i, { arsenal: [S.enemyArsenal(i), S.enemyArsenal(i)], seed: 333333 + k * 7919, ai: { 0: { skill: .6 }, 1: { skill: st.ai, strat: st.strat } } }); B.events.length = 0;
    while (B.phase !== 'over' && B.t < 9000) { if (B.phase === 'prep') S.startExec(B); S.step(B, 1 / 30); for (const e of B.events) if (e.type === 'execEnd' && e.frozen) fz++; B.events.length = 0; }
    if (B.winner === 0) w++; R.push(B.round); }
  R.sort((a, b) => a - b);
  console.log(`${String(i + 1).padStart(2)} ${st.name.padEnd(19)} ${S.STRATS[st.strat].name.padEnd(17)} castle ${st.enemyHp}  player wins ${String(Math.round(100 * w / n)).padStart(3)}% (target ${target[i]})  median rounds ${R[n >> 1]}  p90 ${R[Math.floor(n * .9)]}  freezes ${(fz / n).toFixed(1)}`);
}
