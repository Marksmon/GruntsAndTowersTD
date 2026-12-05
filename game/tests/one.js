const S = require('../src/sim.js');
const [i, skill, hp, n] = process.argv.slice(2).map(Number);
const st = S.STAGES[i]; st.enemyHp = hp; let w = 0;
for (let k = 0; k < n; k++) { const B = S.newBattle(i, { arsenal: [S.enemyArsenal(i), S.enemyArsenal(i)], seed: 77777 + k * 7919, ai: { 0: { skill: .6 }, 1: { skill, strat: st.strat } } });
  while (B.phase !== 'over' && B.t < 9000) { if (B.phase === 'prep') S.startExec(B); S.step(B, 1 / 30); } if (B.winner === 0) w++; }
console.log(`stage ${i + 1} skill ${skill} castle ${hp}: player wins ${Math.round(100 * w / n)}%`);
