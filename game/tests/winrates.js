// Win rate of an average-skill AI "player" (thinking 0.5, balanced) vs each stage's commander, plus battle length.
// usage: node game/tests/winrates.js [battles=100] [stage indexes, e.g. 0,1,2 or 10-19]
const S = require('../src/sim.js');
const N = +(process.argv[2] || 100);
const arg = process.argv[3] || '0-' + (S.STAGES.length - 1);
const list = arg.includes('-') ? (([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k))(arg.split('-').map(Number)) : arg.split(',').map(Number);
for (const i of list) {
  let w = 0, rs = [], ex = [];
  for (let k = 0; k < N; k++) {
    const B = S.newBattle(i, { seed: 90001 + k * 104729 + i, arsenal: [S.enemyArsenal(i), S.enemyArsenal(i)],
      ai: { 0: { skill: 0.5, strat: 'balanced' }, 1: { skill: S.STAGES[i].ai, strat: S.STAGES[i].strat, tac: i + 1 } } });
    let g = 0, es = 0;
    while (B.phase !== 'over' && g++ < 400000) { if (B.phase === 'prep') S.startExec(B); if (B.phase === 'exec') es += 1 / 30; S.step(B, 1 / 30); }
    if (B.winner === 0) w++; rs.push(B.round); ex.push(es);
  }
  rs.sort((a, b) => a - b); ex.sort((a, b) => a - b);
  const mr = rs[N >> 1], me = ex[N >> 1], min = (prep, sp) => ((mr * prep + me / sp) / 60).toFixed(0);
  const st = S.STAGES[i];
  console.log(`${S.stageLabel(i).padEnd(5)} ${st.name.padEnd(20)} ${S.cmdOf(st).name.padEnd(22)} thinking ${st.ai}  castle ${String(st.enemyHp).padStart(2)}  player wins ${String(Math.round(100 * w / N)).padStart(3)}%  median rounds ${mr}  min@1x ${min(30, 1)}  min@3x ${min(30, 3)}`);
}
