// ===================== GRUNTS & TOWERS TD — RENDERING, UI & INPUT =====================
{
const $ = id => document.getElementById(id);
const stage = $('stage'), fit = $('fit'), cv = $('cv'), ctx = cv.getContext('2d');
let X = ctx;                       // current drawing context
let LH = 560, LW = 1212, SC = 1, DPR = 1;
const R = [{}, {}];
let B = null, paused = false, speed = 1, tab = 'towers', sel = null, selExec = null, bgCache = [null, null];
let frozenMsg = 0, shake = [0, 0], overShown = false;
const COL = ['#3f86e0', '#e0553f'], COLD = ['#1f4f94', '#8f2618'];
const MODCOL = { poison: '#6fdc4a', slow: '#6fd3ff', stun: '#ffe14a', area: '#ff9a3a', bounce: '#c08cff', multi: '#ffffff', pierce: '#e8dcc0', sunder: '#ff7a6a', harpoon: '#9cc6ff', rally: '#ffb35a', toll: '#a0e0ff', watchman: '#f2e27a' };
const MODCH = { poison: 'P', slow: 'S', stun: 'Z', area: 'A', bounce: 'B', multi: 'M', pierce: 'X', sunder: 'U', harpoon: 'H', rally: 'R', toll: 'T', watchman: 'W' };
const THEMES = [
  { g1: '#7fbc55', g2: '#5f9a3f', tuft: '#4a8231', p1: '#6b4e2c', p2: '#dcbb80', p3: '#c39e62', deco: ['tree', 'tree', 'bush', 'rock', 'flower'] },
  { g1: '#6aae74', g2: '#467f52', tuft: '#3a6d44', p1: '#5b4a33', p2: '#d2b98d', p3: '#b49a6d', deco: ['pine', 'pine', 'rock', 'bush', 'pond'] },
  { g1: '#8d7b5b', g2: '#5e4f37', tuft: '#4e402b', p1: '#33261a', p2: '#b48c5c', p3: '#92704a', deco: ['rock', 'rock', 'dead', 'lava', 'bones'] },
  { g1: '#f1f5f8', g2: '#c5d3df', tuft: '#a3b5c5', p1: '#4f5b66', p2: '#aab6c1', p3: '#8b97a2', deco: ['snowpine', 'snowpine', 'rock', 'ice', 'ice'] },
  { g1: '#5e3024', g2: '#2a140f', tuft: '#74402a', p1: '#140907', p2: '#6e4632', p3: '#4d2f22', deco: ['rock', 'lava', 'lava', 'dead', 'bones', 'ember'] },
];

const freshProg = () => ({ unlocked: 1, wins: {}, ingots: META.startIngots, owned: META.starter.slice() });
let prog = freshProg();
try { const p = JSON.parse(localStorage.getItem('gtd_prog') || 'null'); if (p && p.unlocked) prog = Object.assign(freshProg(), p); } catch (e) {}
for (const id of META.starter) if (!prog.owned.includes(id)) prog.owned.push(id);
const saveProg = () => { try { localStorage.setItem('gtd_prog', JSON.stringify(prog)); } catch (e) {} };
const owns = id => prog.owned.includes(id);
// a stage is playable only after the previous stage has been WON (a draw or loss does not count)
const stagePlayable = i => i === 0 || (i > 0 && i < STAGES.length && (prog.wins[i - 1] || 0) > 0);
let menuTab = 'camp', confirmId = null, confirmT = 0;
// the first playable stage not yet won (or the last stage when everything is won)
const nextStage = () => { for (let i = 0; i < STAGES.length; i++) if (stagePlayable(i) && !prog.wins[i]) return i; return STAGES.length - 1; };
// open on the chapter that holds the furthest playable stage
let menuChapter = (() => { let i = 0; while (i + 1 < STAGES.length && stagePlayable(i + 1)) i++; return chapterOf(i); })();

// ------------------------------------------------------------ layout (landscape, scaled logical stage)
const RBAR_H = 62;
function layout() {
  const vw = fit.clientWidth || innerWidth, vh = fit.clientHeight || innerHeight;
  LH = vh / vw < 0.52 ? 480 : 560;   // wide phones get a shorter logical stage, so text and buttons draw ~15% larger
  LW = Math.round(Math.max(1000, Math.min(1300, LH * vw / vh)));
  SC = Math.min(vw / LW, vh / LH);
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  stage.style.width = LW + 'px'; stage.style.height = LH + 'px';
  stage.style.transform = `translate(-50%,-50%) scale(${SC})`;
  cv.width = Math.round(LW * SC * DPR); cv.height = Math.round(LH * SC * DPR);
  cv.style.width = LW + 'px'; cv.style.height = LH + 'px';
  const top = 58, pad = 8, rw = (LW - pad * 3) / 2, rh = LH - top - pad;
  for (let i = 0; i < 2; i++) {
    const h = i === 1 ? rh - RBAR_H - 6 : rh;   // the enemy realm leaves room under it for the Reinforce bar
    const r = R[i]; r.x = pad + i * (rw + pad); r.y = top; r.w = rw; r.h = h;
    r.s = Math.min(rw / DW, h / DH); r.ox = r.x + (rw - DW * r.s) / 2; r.oy = r.y + (h - DH * r.s) / 2;
  }
  const p = $('panel').style; p.left = R[1].x + 'px'; p.top = R[1].y + 'px'; p.width = R[1].w + 'px'; p.height = rh + 'px';
  const rb = $('rbar').style; rb.left = R[1].x + 'px'; rb.width = R[1].w + 'px'; rb.top = (R[1].y + R[1].h + 6) + 'px'; rb.height = RBAR_H + 'px';
  bgCache = [null, null];
}
addEventListener('resize', layout);

// ------------------------------------------------------------ drawing primitives
const ell = (x, y, rx, ry) => { X.beginPath(); X.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, 6.2832); };
const circ = (x, y, r) => { X.beginPath(); X.arc(x, y, Math.max(0.1, r), 0, 6.2832); };
const fillC = (c, x, y, r) => { X.fillStyle = c; circ(x, y, r); X.fill(); };
function rr(x, y, w, h, r) { X.beginPath(); X.roundRect ? X.roundRect(x, y, w, h, r) : X.rect(x, y, w, h); }
function poly(pts, fill, stroke, lw) { X.beginPath(); X.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) X.lineTo(pts[i], pts[i + 1]); X.closePath(); if (fill) { X.fillStyle = fill; X.fill(); } if (stroke) { X.strokeStyle = stroke; X.lineWidth = lw || 1.5; X.stroke(); } }
function line(x1, y1, x2, y2, c, w) { X.strokeStyle = c; X.lineWidth = w; X.beginPath(); X.moveTo(x1, y1); X.lineTo(x2, y2); X.stroke(); }

// ------------------------------------------------------------ static map background (cached)
function makeBg(st, map, k, seed) {
  const c = document.createElement('canvas'); c.width = Math.ceil(DW * k); c.height = Math.ceil(DH * k);
  const prev = X; X = c.getContext('2d'); X.scale(k, k);
  const T = THEMES[st.theme], rng = makeRng(seed);
  const g = X.createLinearGradient(0, 0, DW * 0.3, DH); g.addColorStop(0, T.g1); g.addColorStop(1, T.g2);
  X.fillStyle = g; X.fillRect(0, 0, DW, DH);
  for (let n = 0; n < 90; n++) { X.fillStyle = rng() < 0.5 ? 'rgba(255,255,230,.05)' : 'rgba(0,0,0,.05)'; ell(rng() * DW, rng() * DH, 20 + rng() * 60, 10 + rng() * 30); X.fill(); }
  const nearPath = (x, y, r) => map.lanes.some(L => L.pts.some((p, i) => i && distToSeg({ x, y }, L.pts[i - 1], p) < r));
  for (let n = 0; n < 260; n++) {
    const x = rng() * DW, y = rng() * DH; if (nearPath(x, y, 26)) continue;
    X.strokeStyle = T.tuft; X.lineWidth = 1.4; X.beginPath(); X.moveTo(x - 3, y); X.lineTo(x - 4, y - 5); X.moveTo(x, y); X.lineTo(x, y - 7); X.moveTo(x + 3, y); X.lineTo(x + 4, y - 5); X.stroke();
  }
  // path
  X.lineJoin = 'round'; X.lineCap = 'round';
  const strokeLanes = (w, c, dy) => { for (const L of map.lanes) { X.beginPath(); L.pts.forEach((p, i) => i ? X.lineTo(p.x, p.y + dy) : X.moveTo(p.x, p.y + dy)); X.strokeStyle = c; X.lineWidth = w; X.stroke(); } };
  strokeLanes(50, 'rgba(0,0,0,.22)', 4); strokeLanes(46, T.p1, 0); strokeLanes(37, T.p2, 0);
  for (const L of map.lanes) for (let d = 6; d < L.len; d += 9) {
    const p = lanePos(L, d); const ox = (rng() - 0.5) * 28, oy = (rng() - 0.5) * 28;
    X.fillStyle = rng() < 0.5 ? T.p3 : 'rgba(255,255,255,.18)'; circ(p.x + ox, p.y + oy, 1 + rng() * 1.8); X.fill();
  }
  // castle clearing
  X.fillStyle = T.p1; circ(map.base.x, map.base.y - 6, 52); X.fill(); X.fillStyle = T.p2; circ(map.base.x, map.base.y - 6, 46); X.fill();
  // decor
  const avoid = (x, y) => nearPath(x, y, 34) || map.slots.some(s => Math.hypot(s.x - x, s.y - y) < 40) || Math.hypot(map.base.x - x, map.base.y - y) < 80 || map.lanes.some(L => Math.hypot(L.pts[0].x - x, L.pts[0].y - y) < 46);
  const items = [];
  for (let n = 0; n < 70; n++) { const x = 10 + rng() * (DW - 20), y = 14 + rng() * (DH - 20); if (!avoid(x, y)) items.push({ x, y, t: T.deco[(rng() * T.deco.length) | 0], s: 0.8 + rng() * 0.5, r: rng() }); }
  items.sort((a, b) => a.y - b.y).forEach(it => deco(it));
  X = prev; return c;
}

function deco({ x, y, t, s, r }) {
  X.save(); X.translate(x, y); X.scale(s, s);
  if (t === 'tree') { X.fillStyle = 'rgba(0,0,0,.25)'; ell(2, 3, 13, 5); X.fill(); X.fillStyle = '#6b4626'; X.fillRect(-2.5, -10, 5, 12); fillC('#2f6b2a', 0, -18, 12); fillC('#3e8a35', -4, -21, 8); fillC('#57a548', 2, -24, 6); }
  else if (t === 'pine') { X.fillStyle = 'rgba(0,0,0,.25)'; ell(2, 3, 11, 4); X.fill(); X.fillStyle = '#5a3c22'; X.fillRect(-2, -6, 4, 8); poly([0, -34, -11, -8, 11, -8], '#2b5d36'); poly([0, -38, -8, -18, 8, -18], '#3b7a46'); }
  else if (t === 'bush') { fillC('rgba(0,0,0,.2)', 1, 2, 9); fillC('#3f7f33', -4, -3, 6); fillC('#4e9640', 3, -4, 7); fillC('#68b356', 1, -7, 4); if (r < 0.4) { fillC('#e04a4a', -3, -6, 1.5); fillC('#e04a4a', 4, -3, 1.5); } }
  else if (t === 'rock') { X.fillStyle = 'rgba(0,0,0,.25)'; ell(1, 2, 10, 4); X.fill(); poly([-9, 2, -7, -6, -1, -10, 7, -7, 9, 1], '#8b8a86', '#5d5b57', 1.2); poly([-6, -5, -1, -9, 3, -7, -1, -4], '#b3b1ab'); }
  else if (t === 'flower') { for (let i = 0; i < 5; i++) fillC(['#fff4a8', '#ff9ec7', '#ffffff'][i % 3], Math.cos(i * 1.3) * 6, Math.sin(i * 1.3) * 4, 2); }
  else if (t === 'pond') { X.fillStyle = '#2f6f8f'; ell(0, 0, 18, 9); X.fill(); X.fillStyle = '#4fa0c4'; ell(-3, -2, 12, 5); X.fill(); }
  else if (t === 'dead') { X.strokeStyle = '#3a2a1c'; X.lineWidth = 3; X.beginPath(); X.moveTo(0, 2); X.lineTo(0, -18); X.moveTo(0, -10); X.lineTo(-8, -18); X.moveTo(0, -14); X.lineTo(7, -22); X.stroke(); }
  else if (t === 'lava') { X.strokeStyle = '#ff7a2a'; X.lineWidth = 2.2; X.beginPath(); X.moveTo(-12, 0); X.lineTo(-4, -3); X.lineTo(2, 2); X.lineTo(12, -2); X.stroke(); X.strokeStyle = '#ffd27a'; X.lineWidth = 0.8; X.stroke(); }
  else if (t === 'snowpine') { X.fillStyle = 'rgba(60,80,100,.2)'; ell(2, 3, 11, 4); X.fill(); X.fillStyle = '#5a3c22'; X.fillRect(-2, -6, 4, 8); poly([0, -34, -11, -8, 11, -8], '#2f5a4a'); poly([0, -38, -8, -18, 8, -18], '#3d6f5c'); poly([0, -38, -5, -26, 5, -26], '#ffffff'); poly([-11, -8, -6, -13, 0, -9, 6, -13, 11, -8], '#eef6ff'); }
  else if (t === 'ice') { X.fillStyle = '#8fc6e8'; ell(0, 0, 16, 7); X.fill(); X.fillStyle = '#c9e8fa'; ell(-3, -1.5, 10, 3.5); X.fill(); line(-8, 1, 6, -2, 'rgba(255,255,255,.8)', 1); }
  else if (t === 'ember') { X.fillStyle = 'rgba(255,120,40,.25)'; circ(0, 0, 9); X.fill(); fillC('#ff9a3a', 0, 0, 3); fillC('#ffe08a', 0, 0, 1.4); }
  else if (t === 'bones') { line(-6, 0, 6, -2, '#e8dcc0', 2.2); fillC('#e8dcc0', -7, 0, 2); fillC('#e8dcc0', 7, -2, 2); }
  X.restore();
}

// ------------------------------------------------------------ castle, slots, summon circles
function drawCastle(x, y, side, ratio, now, sh) {
  X.save(); X.translate(x + (sh > 0 ? Math.sin(now * 80) * 3 * sh / 0.35 : 0), y);
  X.fillStyle = 'rgba(0,0,0,.3)'; ell(0, 6, 46, 12); X.fill();
  const stone = '#c2b49a', dark = '#8d7f66';
  X.fillStyle = stone; X.fillRect(-30, -30, 60, 36); X.fillStyle = dark; X.fillRect(-30, 0, 60, 6);
  for (let i = -30; i < 30; i += 10) { X.fillStyle = stone; X.fillRect(i, -36, 6, 7); }
  for (const sx of [-1, 1]) {
    X.fillStyle = stone; X.fillRect(sx * 34 - 9, -44, 18, 50); X.fillStyle = dark; X.fillRect(sx * 34 - 9, 0, 18, 6);
    poly([sx * 34 - 12, -44, sx * 34 + 12, -44, sx * 34, -64], COL[side], COLD[side], 1.5);
    X.fillStyle = '#2a2018'; X.fillRect(sx * 34 - 2, -34, 4, 8);
  }
  X.fillStyle = '#d4c6aa'; X.fillRect(-13, -54, 26, 26);
  poly([-16, -54, 16, -54, 0, -76], COL[side], COLD[side], 1.5);
  X.fillStyle = '#3a2a1c'; X.beginPath(); X.moveTo(-9, 6); X.lineTo(-9, -8); X.arc(0, -8, 9, Math.PI, 0); X.lineTo(9, 6); X.fill();
  line(0, -76, 0, -96, '#4a3520', 2);
  const wv = Math.sin(now * 5) * 3;
  poly([0, -96, 18, -92 + wv, 0, -86], COL[side]);
  // HP bar
  X.fillStyle = '#120d09'; rr(-34, 14, 68, 9, 4); X.fill();
  X.fillStyle = ratio > 0.5 ? '#6fcf5a' : ratio > 0.25 ? '#f2b544' : '#e0553f'; rr(-33, 15, 66 * Math.max(0, ratio), 7, 3); X.fill();
  X.restore();
}

function drawSlot(p, active) {
  X.fillStyle = 'rgba(0,0,0,.25)'; ell(p.x, p.y + 3, 23, 9); X.fill();
  X.fillStyle = '#8d8371'; ell(p.x, p.y, 22, 11); X.fill(); X.fillStyle = '#a99f8b'; ell(p.x, p.y - 2, 19, 8.5); X.fill();
  if (active) { X.strokeStyle = 'rgba(255,240,190,.75)'; X.setLineDash([4, 4]); X.lineWidth = 1.6; ell(p.x, p.y - 2, 15, 6); X.stroke(); X.setLineDash([]); X.fillStyle = 'rgba(255,240,190,.9)'; X.font = '900 13px Nunito,sans-serif'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillText('+', p.x, p.y - 2); }
}

function drawSummon(p, now, owner) {
  X.save(); X.translate(p.x, p.y);
  X.fillStyle = 'rgba(60,20,90,.45)'; ell(0, 0, 28, 14); X.fill();
  X.scale(1, 0.5); X.rotate(now * 0.9);
  X.strokeStyle = '#c69bff'; X.lineWidth = 2.5; X.setLineDash([10, 6]); circ(0, 0, 26); X.stroke(); X.setLineDash([]);
  X.strokeStyle = 'rgba(214,180,255,.8)'; X.lineWidth = 1.5; X.beginPath();
  for (let i = 0; i <= 5; i++) { const a = i * 4 * Math.PI / 5; X[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 18, Math.sin(a) * 18); } X.stroke();
  X.restore();
  X.fillStyle = COL[owner]; circ(p.x, p.y, 3); X.fill();
}

// ------------------------------------------------------------ towers
function drawTower(tw, side, now, ghost) {
  X.save(); X.translate(tw.x, tw.y);
  if (ghost) X.globalAlpha = 0.9;
  X.fillStyle = 'rgba(0,0,0,.3)'; ell(0, 4, 24, 9); X.fill();
  X.fillStyle = '#8d8371'; ell(0, 0, 22, 11); X.fill();
  const fl = tw.flash > 0 ? tw.flash / 0.15 : 0;
  if (tw.type === 'archer') {
    poly([-14, 4, 14, 4, 11, -26, -11, -26], '#b7a98e', '#7d705a', 1.2);
    for (let yy = -2; yy > -24; yy -= 7) line(-12, yy, 12, yy, 'rgba(90,75,55,.35)', 1);
    X.fillStyle = '#7a5530'; X.fillRect(-16, -31, 32, 6);
    line(-13, -31, -13, -42, '#5a3d22', 2); line(13, -31, 13, -42, '#5a3d22', 2);
    poly([-18, -41, 18, -41, 0, -56], COL[side], COLD[side], 1.2);
    X.save(); X.translate(0, -35); X.rotate(tw.aim || 0);
    X.strokeStyle = '#4a2f18'; X.lineWidth = 2.4; X.beginPath(); X.arc(4, 0, 8, -1.2, 1.2); X.stroke();
    line(4 + Math.cos(-1.2) * 8, Math.sin(-1.2) * 8, 4 + Math.cos(1.2) * 8 - fl * 4, Math.sin(1.2) * 8, '#eee', 0.8);
    X.restore();
  } else if (tw.type === 'catapult') {
    X.fillStyle = '#6e4a28'; X.fillRect(-19, -12, 38, 12); X.fillStyle = COL[side]; X.fillRect(-19, -7, 38, 4);
    fillC('#3e2a17', -13, 2, 6); fillC('#3e2a17', 13, 2, 6); fillC('#8a6a45', -13, 2, 2.5); fillC('#8a6a45', 13, 2, 2.5);
    poly([-6, -12, 6, -12, 2, -24, -2, -24], '#7e5632');
    const faceR = (tw.aim == null ? 0 : Math.cos(tw.aim)) >= 0 ? 1 : -1;
    const ang = (-2.3 + fl * 1.6) * faceR;
    X.save(); X.translate(0, -22); X.rotate(ang + (faceR < 0 ? Math.PI : 0) * 0);
    X.strokeStyle = '#5a3a1e'; X.lineWidth = 4; X.beginPath(); X.moveTo(0, 0); X.lineTo(0, -26); X.stroke();
    fillC('#4a2f18', 0, -27, 5); if (tw.cd > 0.35) fillC('#8f8a80', 0, -28, 3.5);
    X.restore();
  } else if (tw.type === 'ballista') {
    X.fillStyle = '#6e4a28'; X.fillRect(-17, -14, 34, 14); X.fillStyle = COL[side]; X.fillRect(-17, -9, 34, 4);
    fillC('#3e2a17', -11, 2, 5); fillC('#3e2a17', 11, 2, 5); fillC('#8a6a45', -11, 2, 2); fillC('#8a6a45', 11, 2, 2);
    line(0, -14, 0, -26, '#5a3a1e', 4);
    X.save(); X.translate(0, -28); X.rotate(tw.aim || 0);
    X.fillStyle = '#7e5632'; X.fillRect(-8, -3, 28, 6);
    X.strokeStyle = '#4a2f18'; X.lineWidth = 3.2; X.beginPath(); X.arc(6, 0, 13, -1.35, 1.35); X.stroke();
    const sx = 6 - fl * 7;
    line(6 + Math.cos(-1.35) * 13, Math.sin(-1.35) * 13, sx, 0, '#eee', 1); line(6 + Math.cos(1.35) * 13, Math.sin(1.35) * 13, sx, 0, '#eee', 1);
    if (tw.cd > 0.7) { line(sx, 0, 26, 0, '#d8d0c0', 2.2); poly([26, -2.5, 31, 0, 26, 2.5], '#9aa3ad'); }
    X.restore();
  } else if (tw.type === 'bell') {
    poly([-14, 4, 14, 4, 10, -30, -10, -30], '#9a8a6c', '#6e6048', 1.2);
    for (let yy = -4; yy > -28; yy -= 8) line(-11, yy, 11, yy, 'rgba(70,55,35,.35)', 1);
    X.fillStyle = '#5a3d22'; X.fillRect(-15, -34, 30, 5);
    line(-11, -34, -11, -54, '#5a3d22', 3); line(11, -34, 11, -54, '#5a3d22', 3);
    poly([-16, -53, 16, -53, 0, -68], COL[side], COLD[side], 1.2);
    X.save(); X.translate(0, -51); X.rotate(Math.sin(now * 3 + tw.slot) * 0.25);
    poly([-6, 0, 6, 0, 8.5, 13, -8.5, 13], '#e6b84a', '#8a6410', 1.2); fillC('#8a6410', 0, 14.5, 2.2);
    X.restore();
  } else {
    poly([-13, 4, 13, 4, 9, -34, -9, -34], '#8a7fa8', '#5e5478', 1.2);
    for (let yy = -4; yy > -32; yy -= 8) line(-11, yy, 11, yy, 'rgba(50,40,80,.35)', 1);
    X.fillStyle = '#c9a4ff'; X.fillRect(-3, -24, 6, 9);
    poly([-14, -34, 14, -34, 0, -58], COL[side], COLD[side], 1.2);
    const pr = 5 + Math.sin(now * 4 + tw.slot) * 1 + fl * 3;
    X.fillStyle = 'rgba(190,140,255,.35)'; circ(0, -64, pr + 5); X.fill();
    fillC('#e6d2ff', 0, -64, pr); fillC('#ffffff', -1.5, -65.5, pr * 0.4);
  }
  // level pips & modifier badges
  const lv = tw.dmg + tw.spd;
  for (let i = 0; i < lv; i++) fillC(i < tw.dmg ? '#ff8a6a' : '#ffe08a', -((lv - 1) * 3.5) + i * 7, 14, 2.4);
  let mi = 0;
  for (const m of MOD_TYPES) if (tw.mods[m]) {
    const bx = 17, by = -20 + mi * 14; mi++;
    fillC('#1d1610', bx, by, 6.5); fillC(MODCOL[m], bx, by, 5.2);
    X.fillStyle = '#1d1610'; X.font = '900 8px Nunito,sans-serif'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillText(MODCH[m] + tw.mods[m], bx, by + 0.5);
  }
  if (tw.stun > 0) {
    X.fillStyle = 'rgba(40,40,60,.45)'; ell(0, -20, 18, 28); X.fill();
    for (let i = 0; i < 3; i++) { const a = now * 4 + i * 2.1; star(Math.cos(a) * 14, -62 + Math.sin(a) * 4, 4, '#ffe14a'); }
  }
  X.restore();
}
function star(x, y, r, c) { const p = []; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr2 = i % 2 ? r * 0.45 : r; p.push(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } poly(p, c); }

// ------------------------------------------------------------ grunts (sprites face right)
const GSIZE = { knight: 10, rogue: 9, cavalry: 13, gargoyle: 11, bats: 6, dragon: 24, ram: 15, priest: 9, sapper: 8 };
function sprite(type, now, wob, owner, landed) {
  const ph = now * 9 + wob, lg = Math.sin(ph) * 3, flap = Math.sin(now * (type === 'bats' ? 22 : type === 'dragon' ? 5 : 9) + wob);
  const tc = COL[owner];
  if (type === 'knight') {
    line(-3, 0, -3 + lg, 7, '#3d3d46', 3); line(3, 0, 3 - lg, 7, '#3d3d46', 3);
    fillC('#59606b', 0, -4, 9.5); fillC('#c5ccd6', 0, -4, 8.2);
    fillC('#59606b', 1, -14, 7); fillC('#dde2e8', 1, -14, 6); line(1, -15, 7, -15, '#22252b', 2);
    poly([-3, -20, 1, -27, 4, -20], tc);
    line(-6, -2, -9, -16, '#e8ecf2', 2.2); line(-10, -7, -5, -7, '#8a6a45', 2);
    X.fillStyle = tc; ell(7, -3, 4.5, 7); X.fill(); X.strokeStyle = '#1d1610'; X.lineWidth = 1.2; X.stroke(); fillC('#ffe08a', 7, -3, 1.4);
  } else if (type === 'rogue') {
    line(-2, 0, -2 + lg * 1.3, 7, '#1f2a22', 2.6); line(2, 0, 2 - lg * 1.3, 7, '#1f2a22', 2.6);
    poly([-8, 2, 8, 2, 4, -12, -4, -12], '#2f5a3a', '#1a3322', 1.2);
    fillC('#1a3322', 0, -14, 7.2); fillC('#24452d', 0.5, -14, 6.2); fillC('#0b120d', 2.5, -13, 3.6);
    fillC('#ffe14a', 2, -13.5, 1); fillC('#ffe14a', 4.2, -13.5, 1);
    line(6, -4, 13, -8, '#dfe6ee', 1.8); X.fillStyle = tc; X.fillRect(-6, -6, 12, 2.2);
  } else if (type === 'cavalry') {
    for (const [lx, o] of [[-9, lg], [-5, -lg], [7, -lg], [11, lg]]) line(lx, -4, lx + o, 7, '#5e3c20', 2.6);
    X.fillStyle = '#8a5a33'; ell(1, -7, 14, 7); X.fill();
    X.save(); X.translate(13, -12); X.rotate(-0.6); X.fillStyle = '#8a5a33'; ell(4, 0, 7, 3.6); X.fill(); X.restore();
    line(-13, -8, -19, -2 + lg * 0.5, '#3a2414', 2.5); poly([9, -16, 14, -19, 12, -12], '#3a2414');
    X.fillStyle = tc; X.fillRect(-7, -13, 14, 5);
    fillC('#59606b', -1, -19, 6.2); fillC('#c5ccd6', -1, -19, 5.2); fillC('#dde2e8', -1, -27, 4.4); line(-1, -28, 3, -28, '#22252b', 1.5);
    line(0, -20, 24, -26, '#8a6a45', 2); poly([24, -26, 30, -27.5, 24, -24], '#e8ecf2'); poly([16, -24, 22, -22, 16, -19], tc);
  } else if (type === 'gargoyle') {
    const w = flap * 7;
    poly([-2, -10, -18, -22 + w, -14, -6 + w * 0.4], '#5c5f66', '#3c3e44', 1);
    poly([2, -10, 17, -24 + w, 13, -6 + w * 0.4], '#6c6f76', '#3c3e44', 1);
    X.fillStyle = '#7c7f86'; ell(0, -6, 8, 9.5); X.fill(); X.strokeStyle = '#4a4c52'; X.lineWidth = 1.2; X.stroke();
    fillC('#8c8f96', 4, -15, 6); poly([1, -20, 0, -27, 4, -20], '#4a4c52'); poly([6, -20, 9, -26, 9, -18], '#4a4c52');
    fillC('#ff4a3a', 6, -15.5, 1.4); fillC('#ff4a3a', 8.5, -15, 1.2);
    X.fillStyle = tc; X.fillRect(-5, -2, 10, 2.5);
  } else if (type === 'bats') {
    const w = flap * 5;
    poly([0, -2, -11, -6 + w, -7, 1, -4, -1], '#3b2a46'); poly([0, -2, 11, -6 + w, 7, 1, 4, -1], '#4a3657');
    fillC('#2a1d33', 0, -1, 4.4); poly([-3, -4, -2, -9, 0, -5], '#2a1d33'); poly([3, -4, 2, -9, 0, -5], '#2a1d33');
    fillC('#ff4a3a', 1.6, -2, 0.9); fillC('#ff4a3a', -1, -2, 0.9); fillC(tc, 0, 3, 1.4);
  } else if (type === 'dragon') {
    const w = landed ? 2 : flap * 14, body = '#9b2d20', belly = '#e8b04a';
    X.lineCap = 'round';
    X.strokeStyle = body; X.lineWidth = 7; X.beginPath(); X.moveTo(-20, -6); X.quadraticCurveTo(-36, -2 + flap * 2, -40, -14); X.stroke();
    poly([-40, -14, -46, -20, -42, -8], '#6e1d14');
    if (!landed) poly([-4, -16, -30, -44 + w, -6, -36 + w, 10, -18], '#7a2016', '#4a120c', 1.2);
    else poly([-4, -16, -18, -30, 6, -20], '#7a2016', '#4a120c', 1.2);
    X.fillStyle = body; ell(-2, -10, 22, 11); X.fill(); X.fillStyle = belly; ell(0, -4, 15, 4.5); X.fill();
    for (const [lx, o] of [[-12, lg], [8, -lg]]) line(lx, -2, lx + o * 0.6, 8, '#6e1d14', 4);
    X.strokeStyle = body; X.lineWidth = 8; X.beginPath(); X.moveTo(14, -14); X.quadraticCurveTo(22, -24, 28, -24); X.stroke();
    X.fillStyle = body; ell(32, -24, 9, 6); X.fill(); poly([36, -22, 44, -21, 36, -18], '#6e1d14');
    poly([27, -29, 22, -38, 31, -29], '#e8dcc0'); poly([31, -29, 30, -38, 34, -28], '#e8dcc0');
    fillC('#ffe14a', 34, -26, 1.8);
    if (!landed) poly([0, -16, -12, -40 + w, 14, -38 + w, 16, -16], '#b33a2a', '#4a120c', 1.2);
    X.fillStyle = tc; ell(-2, -16, 6, 2.5); X.fill();
  } else if (type === 'ram') {
    fillC('#3e2a17', -10, 3, 5.5); fillC('#3e2a17', 10, 3, 5.5); fillC('#8a6a45', -10, 3, 2.2); fillC('#8a6a45', 10, 3, 2.2);
    X.fillStyle = '#7a5530'; X.fillRect(-17, -10, 34, 10);
    poly([-19, -10, 19, -10, 13, -22, -13, -22], tc, '#1d1610', 1.2);
    for (let i = -10; i <= 10; i += 6) line(i, -10, i + 3, -21, 'rgba(0,0,0,.25)', 1);
    X.fillStyle = '#5a3d22'; X.fillRect(-15, -7, 36, 5);
    poly([21, -9, 29, -4.5, 21, 0], '#9aa3ad', '#59606b', 1);
  } else if (type === 'priest') {
    line(-2, 0, -2 + lg, 7, '#5a4a3a', 2.4); line(2, 0, 2 - lg, 7, '#5a4a3a', 2.4);
    poly([-8, 3, 8, 3, 4, -13, -4, -13], '#f0e6cf', '#9a8a6c', 1.2);
    X.fillStyle = tc; X.fillRect(-1.5, -12, 3, 14);
    fillC('#cdbb98', 0.5, -17, 6); fillC('#f0e6cf', 0.5, -17.5, 5.2); fillC('#e8c8a0', 1.8, -15.5, 3.2);
    line(8, 4, 8, -22, '#8a6a45', 1.8); fillC('rgba(140,255,160,.45)', 8, -24, 4.6); fillC('#c8ffd0', 8, -24, 2.4);
  } else if (type === 'sapper') {
    line(-2, 0, -2 + lg * 1.2, 7, '#3a2c20', 2.4); line(2, 0, 2 - lg * 1.2, 7, '#3a2c20', 2.4);
    poly([-7, 2, 6, 2, 3, -10, -4, -10], '#6b5a3a', '#3a2c20', 1.2);
    X.fillStyle = '#5a3d22'; ell(-7, -6, 5, 6.5); X.fill(); X.strokeStyle = '#2a1d10'; X.lineWidth = 1; X.stroke();
    line(-12, -6, -2, -6, '#2a1d10', 1);
    fillC('#3a2c20', 0.5, -13, 5.2); fillC('#d8b890', 2, -12.5, 3); X.fillStyle = tc; X.fillRect(-4.5, -17.5, 10, 2.5);
    line(-7, -12.5, -9.5, -16.5, '#ccc', 1); fillC(Math.sin(now * 20) > 0 ? '#ffd27a' : '#ff7a2a', -10, -17.5, 1.7);
    X.lineCap = 'butt';
  }
}

function drawGrunt(g, now, frozen) {
  const sz = GSIZE[g.type], lift = isAir(g) ? 26 + Math.sin(now * 3 + g.wob) * 3 : g.fly ? 6 : 0;
  X.save(); X.translate(g.x, g.y);
  X.fillStyle = 'rgba(0,0,0,.28)'; ell(0, 3, sz * (g.fly ? 0.7 : 1), sz * 0.35); X.fill();
  X.strokeStyle = COL[g.owner]; X.lineWidth = 1.6; ell(0, 3, sz * 0.95, sz * 0.38); X.stroke();
  if (g.taunt && !frozen) { X.strokeStyle = 'rgba(255,120,90,.22)'; X.setLineDash([6, 6]); X.lineWidth = 1.5; ell(0, 0, g.taunt * 0.35, g.taunt * 0.14); X.stroke(); X.setLineDash([]); }
  X.translate(0, -lift);
  const a = g.stealthT > 0 ? (g.revealed ? 0.7 : 0.3) : 1;   // a War Bell reveals stealthed grunts
  X.globalAlpha = a;
  X.save(); if (g.face < 0) X.scale(-1, 1);
  sprite(g.type, frozen ? 0 : now, g.wob, g.owner, g.type === 'dragon' && !g.fly);
  X.restore();
  if (g.hitFlash > 0) { X.globalAlpha = 0.6; fillC('#fff', 0, -sz * 0.6, sz); }
  if (g.shieldT > 0) { X.globalAlpha = 0.85; X.strokeStyle = '#ffe08a'; X.lineWidth = 2.5; circ(0, -sz * 0.6, sz * 1.3); X.stroke(); }
  if (g.fly && g.groundT > 0) { X.globalAlpha = 1; line(0, -sz, 0, -sz - 14, '#9cc6ff', 1.5); }
  X.globalAlpha = 1;
  if (g.slowT > 0) { X.strokeStyle = '#6fd3ff'; X.lineWidth = 2; ell(0, 2, sz, sz * 0.4); X.stroke(); }
  if (g.poisonT > 0) for (let i = 0; i < 3; i++) { const k = ((now * 1.5 + i / 3) % 1); X.globalAlpha = 1 - k; fillC('#6fdc4a', (i - 1) * 5, -sz - k * 14, 2); } X.globalAlpha = 1;
  if (g.stunT > 0) for (let i = 0; i < 2; i++) { const an = now * 5 + i * 3.14; star(Math.cos(an) * 8, -sz * 2 - 4 + Math.sin(an) * 2, 3.5, '#ffe14a'); }
  if (frozen) {
    const w = sz * 2.5, h = sz * 3;
    X.fillStyle = 'rgba(150,215,255,.5)'; rr(-w / 2, -h + sz * 0.5, w, h, 5); X.fill();
    X.strokeStyle = 'rgba(235,250,255,.95)'; X.lineWidth = 1.8; X.stroke();
    line(-w / 2 + 4, -h + sz * 0.5 + 5, -w / 2 + 4, -h * 0.35, 'rgba(255,255,255,.8)', 2);
    const fx = w / 2, fy = -h + sz * 0.5;
    for (let i = 0; i < 3; i++) { const an = i * Math.PI / 3; line(fx - Math.cos(an) * 5, fy - Math.sin(an) * 5, fx + Math.cos(an) * 5, fy + Math.sin(an) * 5, '#ffffff', 1.8); }
  }
  if (g.hp < g.max) {
    const w = g.type === 'dragon' ? 50 : g.type === 'bats' ? 14 : 22, y = -sz * 2 - 8;
    X.fillStyle = '#120d09'; X.fillRect(-w / 2 - 1, y - 1, w + 2, 5);
    X.fillStyle = g.owner === 0 ? '#69a8ff' : '#ff6a55'; X.fillRect(-w / 2, y, w * Math.max(0, g.hp / g.max), 3);
  }
  X.restore();
}

// ------------------------------------------------------------ realm render
function drawRealm(i, now, s, ox, oy, bg, opts = {}) {
  const map = B.maps[i], side = B.sides[i], prep = B.phase === 'prep';
  X.save(); X.translate(ox, oy); X.scale(s, s);
  X.save(); rr(0, 0, DW, DH, 14); X.clip();
  X.drawImage(bg, 0, 0, DW, DH);
  const seen = new Set();
  for (const L of map.lanes) { const k = L.pts[0].x + ',' + L.pts[0].y; if (!seen.has(k)) { seen.add(k); drawSummon(L.pts[0], now, 1 - i); } }
  drawCastle(map.base.x, map.base.y, i, side.hp / side.maxHp, now, shake[i]);
  map.slots.forEach((p, j) => { if (!side.towers[j]) drawSlot(p, i === 0 && prep && !opts.thumb); });
  if (opts.sel != null) {
    const p = map.slots[opts.sel], tw = side.towers[opts.sel];
    X.strokeStyle = '#ffd77a'; X.lineWidth = 3; ell(p.x, p.y, 27, 14); X.stroke();
    if (tw) { const r = towerStats(tw).range; X.fillStyle = 'rgba(255,215,122,.10)'; circ(p.x, p.y, r); X.fill(); X.strokeStyle = 'rgba(255,215,122,.7)'; X.lineWidth = 2; X.setLineDash([8, 6]); X.stroke(); X.setLineDash([]); }
  }
  const ents = [];
  for (const tw of side.towers) if (tw && TOW[tw.type].support) { const r = towerStats(tw).auraR; X.fillStyle = 'rgba(242,181,68,.06)'; circ(tw.x, tw.y, r); X.fill(); X.strokeStyle = 'rgba(242,181,68,.28)'; X.lineWidth = 1.5; X.setLineDash([5, 7]); X.stroke(); X.setLineDash([]); }
  for (const tw of side.towers) if (tw) ents.push({ y: tw.y, d: () => drawTower(tw, i, now) });
  const gs = B.grunts.filter(g => g.map === i);
  for (const g of gs) if (!g.fly) ents.push({ y: g.y, d: () => drawGrunt(g, now, prep) });
  ents.sort((a, b) => a.y - b.y).forEach(e => e.d());
  for (const g of gs) if (g.fly) drawGrunt(g, now, prep);
  if (!opts.thumb) { drawProjs(i); drawFx(i, now); }
  X.restore();
  X.restore();
}

function drawProjs(i) {
  for (const p of B.projs) if (p.map === i) {
    if (p.kind === 'arrow') { const a = p.ang || 0; line(p.x - Math.cos(a) * 11, p.y - Math.sin(a) * 11, p.x, p.y, '#5a3a1e', 2); fillC('#f4f4f4', p.x, p.y, 1.6); }
    else if (p.kind === 'orb') { X.fillStyle = 'rgba(190,140,255,.4)'; circ(p.x, p.y, 7); X.fill(); fillC('#efe2ff', p.x, p.y, 3.5); }
    else { const k = Math.min(1, p.t / p.dur); X.fillStyle = 'rgba(0,0,0,.25)'; ell(p.x0 + (p.tx - p.x0) * k, p.y0 + 30 + (p.ty - p.y0 - 30) * k, 5, 2); X.fill(); fillC('#8f8a80', p.x, p.y - (p.h || 0), 5); fillC('#b9b4aa', p.x - 1.5, p.y - (p.h || 0) - 1.5, 2); }
  }
}

function drawFx(i, now) {
  X.textAlign = 'center'; X.textBaseline = 'middle';
  for (const f of B.fx) if (f.map === i) {
    const k = f.t / f.life;
    X.globalAlpha = 1 - k;
    if (f.kind === 'spawn') { X.strokeStyle = '#d6b4ff'; X.lineWidth = 3; ell(f.x, f.y, 10 + k * 22, (10 + k * 22) * 0.45); X.stroke(); }
    else if (f.kind === 'boom') { X.fillStyle = f.soft ? 'rgba(255,170,80,.25)' : 'rgba(255,150,60,.35)'; circ(f.x, f.y, f.r * (0.4 + 0.6 * k)); X.fill(); X.strokeStyle = '#ffb35a'; X.lineWidth = 2; X.stroke(); if (!f.soft) for (let n = 0; n < 5; n++) fillC('#7a6a55', f.x + Math.cos(n * 1.3) * f.r * k * 0.7, f.y + Math.sin(n * 1.3) * f.r * k * 0.4 - 6 * (1 - k), 2.5); }
    else if (f.kind === 'zap' || f.kind === 'roar') {
      X.strokeStyle = f.kind === 'roar' ? '#ff9a3a' : f.col; X.lineWidth = f.kind === 'roar' ? 4 : 2.5; X.beginPath(); X.moveTo(f.x, f.y);
      for (let n = 1; n < 6; n++) { const t = n / 6; X.lineTo(f.x + (f.tx - f.x) * t + Math.sin(n * 7.3 + f.x) * 6, f.y + (f.ty - f.y) * t + Math.cos(n * 5.1 + f.y) * 6); }
      X.lineTo(f.tx, f.ty); X.stroke();
      if (f.kind === 'roar') { X.fillStyle = '#ffd77a'; X.font = '900 16px Cinzel,serif'; X.fillText('ROAR!', f.x, f.y - 52 - k * 10); }
    }
    else if (f.kind === 'coin') { if (f.owner !== 0) continue; fillC('#f2b544', f.x - 12, f.y - k * 26, 5); X.fillStyle = '#ffd77a'; X.font = '900 15px Nunito,sans-serif'; X.strokeStyle = '#3a2408'; X.lineWidth = 3; X.strokeText(f.text, f.x + 5, f.y - k * 26); X.fillText(f.text, f.x + 5, f.y - k * 26); }
    else if (f.kind === 'text') { X.fillStyle = f.col; X.font = '900 13px Nunito,sans-serif'; X.strokeStyle = '#000'; X.lineWidth = 3; X.strokeText(f.text, f.x, f.y - k * 16); X.fillText(f.text, f.x, f.y - k * 16); }
    else if (f.kind === 'baseHit') { X.fillStyle = '#ff6a55'; X.font = '900 26px Cinzel,serif'; X.strokeStyle = '#000'; X.lineWidth = 4; X.strokeText(f.text, f.x, f.y - 90 - k * 30); X.fillText(f.text, f.x, f.y - 90 - k * 30); }
    else if (f.kind === 'die') { for (let n = 0; n < 6; n++) fillC('rgba(230,225,215,.8)', f.x + Math.cos(n) * 14 * k, f.y - 8 + Math.sin(n) * 8 * k - 10 * k, 4 * (1 - k) + 1); }
    else if (f.kind === 'weak') { star(f.x, f.y - k * 8, 5, '#d9b8ff'); }
    else if (f.kind === 'bolt') { line(f.x, f.y, f.tx, f.ty, 'rgba(240,225,190,.9)', 2.5); }
    else if (f.kind === 'heal') { X.strokeStyle = 'rgba(140,255,160,.7)'; X.lineWidth = 2; ell(f.x, f.y, 20 + k * 70, (20 + k * 70) * 0.45); X.stroke(); X.fillStyle = '#9fffb0'; X.font = '900 14px Nunito,sans-serif'; X.fillText('+', f.x, f.y - 26 - k * 12); }
  }
  X.globalAlpha = 1;
}

function banner(text, x, y, col) {
  X.font = '900 14px Cinzel,serif'; const w = X.measureText(text).width + 22;
  X.fillStyle = '#1d1610dd'; rr(x, y, w, 24, 8); X.fill(); X.strokeStyle = col; X.lineWidth = 2; X.stroke();
  X.fillStyle = col; X.textAlign = 'left'; X.textBaseline = 'middle'; X.fillText(text, x + 11, y + 12.5);
  return w;
}

// ------------------------------------------------------------ main draw
function draw(now) {
  X = ctx; ctx.setTransform(SC * DPR, 0, 0, SC * DPR, 0, 0);
  ctx.fillStyle = '#1d1610'; ctx.fillRect(0, 0, LW, LH);
  if (!B) return;
  const showEnemy = B.phase !== 'prep';
  for (let i = 0; i < (showEnemy ? 2 : 1); i++) {
    const r = R[i];
    if (!bgCache[i]) bgCache[i] = makeBg(B.st, B.maps[i], r.s * SC * DPR, B.stageIdx * 31 + i * 17 + 3);
    X.fillStyle = '#120d09'; rr(r.x, r.y, r.w, r.h, 14); X.fill();
    const s = i === 0 ? sel : null, se = selExec && selExec.i === i ? selExec.j : null;
    drawRealm(i, now, r.s, r.ox, r.oy, bgCache[i], { sel: B.phase === 'prep' ? s : se });
    X.strokeStyle = i ? '#7a2a1e' : '#1f4f94'; X.lineWidth = 3; rr(r.ox, r.oy, DW * r.s, DH * r.s, 14 * r.s); X.stroke();
    const bw = banner(i ? 'ENEMY REALM' : 'YOUR REALM', r.ox + 10, r.oy + 10, i ? '#ff8a73' : '#8fc2ff');
    const sLine = B.sides[1 - i].line.length;
    if (sLine && B.phase !== 'prep') banner(`${i ? 'Your' : 'Enemy'} grunts waiting: ${sLine}`, r.ox + 18 + bw, r.oy + 10, '#d6b4ff');
  }
}

// ------------------------------------------------------------ icons (rendered once from the sprites)
const ICON = {};
function makeIcons() {
  const mk = (fn) => { const c = document.createElement('canvas'); c.width = c.height = 96; const prev = X; X = c.getContext('2d'); fn(); X = prev; return c.toDataURL(); };
  for (const t of TOWER_TYPES) ICON[t] = mk(() => { X.translate(48, 76); X.scale(1.25, 1.25); drawTower({ type: t, x: 0, y: 0, dmg: 0, spd: 0, mods: {}, stun: 0, flash: 0, slot: 0, aim: 0, cd: 1 }, 0, 0.5); });
  for (const t of GRUNT_TYPES) ICON[t] = mk(() => {
    const sc = { knight: 2.6, rogue: 2.6, cavalry: 2, gargoyle: 2.3, bats: 3.6, dragon: 1.25, ram: 1.8, priest: 2.6, sapper: 2.8 }[t];
    X.translate(t === 'dragon' ? 52 : 46, t === 'dragon' ? 70 : 72); X.scale(sc, sc); sprite(t, 0.3, 0, 0, false);
  });
}

// ------------------------------------------------------------ HUD
const fmt = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const setT = (id, v) => { const e = $(id); if (e.textContent !== String(v)) e.textContent = v; };
function updateHud() {
  const [P, E] = B.sides;
  setT('coins', P.coins); setT('inc', B.phase === 'prep' ? `+${P.income}/round` : B.phase === 'exec' ? `usable ${Math.min(P.execBudget, P.coins)}` : '');
  setT('hp0t', `${P.hp}/${P.maxHp}`); setT('hp1t', `${E.hp}/${E.maxHp}`);
  $('hp0').style.width = (100 * P.hp / P.maxHp) + '%'; $('hp1').style.width = (100 * E.hp / E.maxHp) + '%';
  const fv = BAL.fervor(B.round);
  setT('rnd', `ROUND ${B.round} · ${stageLabel(B.stageIdx)} ${B.st.name.toUpperCase()}${B.round > 30 ? ' · SUDDEN DEATH' : fv > 1 ? ` · GRUNT HP ×${fv.toFixed(1)}` : ''}`);
  const ph = $('phase'), prep = B.phase === 'prep';
  setT('phase', prep ? 'PREPARATION' : B.phase === 'exec' ? 'EXECUTION' : 'BATTLE OVER');
  ph.className = prep ? 'prep' : 'exec';
  setT('clock', B.phase === 'over' ? '' : fmt(B.timer));
  $('clock').classList.toggle('low', B.timer < 6 && B.phase !== 'over');
  if (prep) {
    const idle = !P.bought.length;
    setT('readyT', idle ? `Summon or enemy +${BAL.idlePenalty(B.round)}` : fmt(B.timer));
    const la = P.lastArmy, lc = la.reduce((a, t) => a + summonCost(P, t), 0);
    $('bRepeat').disabled = !la.length || P.coins < (la.length ? summonCost(P, la[0]) : 1);
    setT('repT', la.length ? `${la.length} grunts · ${lc}` : 'nothing yet');
    $('bReady').classList.toggle('warn', idle);
  }
  setT('bSpeed', speed + 'x');
  renderRbar();
}

// ------------------------------------------------------------ command panel
const coinH = c => `<span class="cost"><i class="ci"></i>${c}</span>`;
const pct = v => Math.round(v * 100);
function renderPanel() {
  const P = $('panel');
  if (!B || B.phase !== 'prep') { P.hidden = true; return; }
  P.hidden = false;
  $('tTowers').classList.toggle('on', tab === 'towers'); $('tArmy').classList.toggle('on', tab === 'army'); $('tScout').classList.toggle('on', tab === 'scout');
  const body = $('pbody'), st = body.scrollTop, S = B.sides[0];
  body.innerHTML = tab === 'towers' ? towersHTML(S) : tab === 'army' ? armyHTML(S) : scoutHTML();
  body.scrollTop = st;
  if (tab === 'scout') drawScout();
  renderLine();
}

function towersHTML(S) {
  if (sel == null) {
    const built = S.towers.map((t, j) => t ? j : -1).filter(j => j >= 0);
    return `<div class="tip"><b>1.</b> Tap a <b>stone pad</b> to build a tower, or a tower to upgrade it.<br><b>2.</b> Tap your <b>castle</b> to summon grunts. Summon every round or the enemy gets +${BAL.idlePenalty(B.round)}.<br><b>3.</b> Press <b>Ready</b>. In Execution you can still reinforce and upgrade towers.</div><button class="btn" data-act="help" style="width:100%;margin:4px 0 6px">How to play</button>` +
      (built.length ? `<div class="sm" style="margin:6px 2px">Your towers</div><div class="grid3">${built.map(j => { const t = S.towers[j]; return `<button class="btn" data-act="sel:${j}"><img src="${ICON[t.type]}" width="40" height="40" alt=""><small>${TOW[t.type].short} · Lv ${t.dmg + t.spd}</small></button>`; }).join('')}</div>` : '');
  }
  const tw = S.towers[sel];
  if (!tw) return `<div class="sm" style="margin:0 2px 8px">Empty pad — choose a tower to build</div><div class="grid3">${TOWER_TYPES.map(t => { const d = TOW[t], lk = !S.ars.towers.has(t); return `
    <div class="card ${lk ? 'lock' : ''}" ${lk ? 'data-lock="Unlock in the Armory"' : ''}><div class="row"><img class="ic" src="${ICON[t]}" alt=""><div><h4>${d.short}</h4><span class="chip ${d.air ? 'air' : 'gnd'}">${d.support ? 'Support' : d.air ? 'Air + Ground' : 'Ground only'}</span></div></div>
    <div class="sm">${d.desc}</div>
    <div class="sm">${d.support ? `Aura ${d.aura} · +15% tower speed · reveal ${d.reveal}` : `DMG ${d.dmg} · ${(1 / d.rate).toFixed(1)} atk/s · Range ${d.range}${d.splash ? ' · Splash ' + d.splash : ''}${d.bounce ? ' · Bounce ' + d.bounce : ''}${d.pierce ? ' · Pierce ' + d.pierce : ''}`}</div>
    <div class="sm">Mods: ${d.mods.map(m => BAL.mods[m].name).join(', ')}</div>
    <button class="btn go" data-act="build:${t}" ${S.coins < d.cost || lk ? 'disabled' : ''}>${coinH(d.cost)}<small>Build</small></button></div>`; }).join('')}</div>`;
  const d = TOW[tw.type], st = towerStats(tw), U = BAL.towerUp;
  const upB = (k, label, info) => { const c = towerUpCost(tw, k); return `<button class="btn" data-act="up:${k}" ${c == null || S.coins < c ? 'disabled' : ''}><span>${label} <span class="lv">Lv ${tw[k]}/${U.maxLv}</span></span><small>${info}</small>${c == null ? '<small>MAX</small>' : coinH(c)}</button>`; };
  const mods = TOW[tw.type].mods.map(m => {
    const M = BAL.mods[m], lv = tw.mods[m], c = modCost(tw, m, S), full = lv === 0 && modCount(tw) >= BAL.maxModsPerTower;
    const info = M.info(Math.min(lv, 2), tw.type);
    if (!S.ars.mods.has(tw.type + '.' + m)) return `<button class="btn" disabled><b>${M.name}</b><small>${M.info(0, tw.type)}</small><small>Locked · Armory</small></button>`;
    return `<button class="btn" data-act="mod:${m}" ${c == null || S.coins < c ? 'disabled' : ''} style="border-color:${lv ? MODCOL[m] : ''}"><b>${M.name} <span class="lv">${lv}/3</span></b><small>${lv >= 3 ? info : (lv ? 'next: ' : '') + M.info(lv, tw.type)}</small>${lv >= 3 ? '<small>MAX</small>' : full ? '<small>2 mods max</small>' : coinH(c)}</button>`;
  }).join('');
  const extra = [d.armorBonus ? `+${pct(d.armorBonus - 1)}% vs armored` : '', d.flyBonus ? `+${pct(d.flyBonus - 1)}% vs flyers` : '', st.splash ? `Splash ${st.splash}` : '', st.bounce ? `Bounce ${st.bounce}` : '', st.shots > 1 ? `${st.shots} targets` : '', st.pierce ? `Pierces ${st.pierce}` : '', tw.aura && (tw.aura.spd || tw.aura.dmg || tw.aura.rng) ? 'Bell aura' : ''].filter(Boolean).join(' · ');
  return `<div class="row" style="margin-bottom:8px"><img class="ic" src="${ICON[tw.type]}" alt=""><div style="flex:1"><h4 style="margin:0;font:900 17px Cinzel,serif;color:var(--gold2)">${d.name}</h4>
    <div class="sm">${d.support ? `Aura radius ${st.auraR} · towers inside +${pct(st.auraSpd)}% speed · reveals Rogues within ${d.reveal}` : `DMG ${st.dmg.toFixed(1)} · ${(1 / st.rate).toFixed(2)} atk/s · Range ${st.range} · ${d.air ? 'Air + Ground' : 'Ground only'}${extra ? ' · ' + extra : ''}`}</div></div>
    <button class="btn" data-act="sell" style="min-width:86px"><small>Sell</small>${coinH('+' + Math.floor(tw.invested * BAL.sellRefund))}</button></div>
  <div class="grid3" style="grid-template-columns:1fr 1fr;margin-bottom:8px">${d.support ? upB('dmg', 'Aura power', `+${pct(BAL.bellUp.spdPer)}% tower speed`) + upB('spd', 'Aura radius', `+${BAL.bellUp.radPer} radius`) : upB('dmg', 'Damage', `+${pct(U.dmgPer)}% damage`) + upB('spd', 'Attack speed', `+${pct(U.spdPer)}% attack rate`)}</div>
  <div class="sm" style="margin:0 2px 4px">Modifiers — pick 2 of these 3</div><div class="mods">${mods}</div>
  ${d.support ? '' : `<div class="sm" style="margin:8px 2px 4px">Targeting</div>`}
  ${d.support ? '' : `<div class="seg">${TARGET_MODES.map(m => `<button class="btn ${tw.target === m ? 'on' : ''}" data-act="tgt:${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>`}`;
}

function armyHTML(S) {
  return `<div class="army">${GRUNT_TYPES.map(t => {
    const g = GRU[t], st = gruntStats(S, t), u = S.up[t], armLock = !S.ars.grunts.has(t), locked = gruntLocked(B, t, 0), cost = summonCost(S, t);
    const bought = S.bought.filter(x => x === t).length;
    const upB = (k, label) => { if (k === 'sp' && !S.ars.skills.has(t)) return `<button class="btn" disabled><span>${label}</span><small>Armory</small></button>`;
      const c = gruntUpCost(S, t, k), max = k === 'ct' && t === 'dragon' ? 1 : BAL.gruntUp[k].maxLv; return `<button class="btn" data-act="gup:${t}:${k}" ${c == null || S.coins < c || locked ? 'disabled' : ''}><span>${label} <span class="lv">${u[k]}/${max}</span></span>${c == null ? '<small>MAX</small>' : coinH(c)}</button>`; };
    const sp = u.sp ? `${g.sp}: ${g.spInfo(u.sp - 1)}` : `${g.sp} Lv1: ${g.spInfo(0)}`;
    return `<div class="card ${locked ? 'lock' : ''}" ${armLock ? 'data-lock="Unlock in the Armory"' : locked ? `data-lock="Unlocks in round ${g.unlock}"` : ''}>
      <div class="row"><img src="${ICON[t]}" width="38" height="38" alt=""><div style="flex:1"><h4>${g.name}${st.count > 1 ? ' ×' + st.count : ''}</h4><div class="sm"><span style="color:${g.fly ? '#8fc2ff' : '#e8c48a'}">${g.fly ? 'Flying' : 'Ground'}</span>${g.armored ? ' · Armor' : ''}</div></div></div>
      <div class="stat">HP ${st.hp} · Spd ${st.spd} · ${g.dmg} dmg${GRU[t].weakTo ? ' · weak to Mage' : ''}<span class="spl" title="${sp}">${sp}</span></div>
      <button class="btn go" data-act="sum:${t}" ${locked || S.coins < cost ? 'disabled' : ''}>${coinH(cost)}<small>Summon${bought ? ` · ${bought} queued` : ` · +${Math.round(cost * BAL.summonBounty)} back`}</small></button>
      <div class="ups">${upB('hp', 'HP')}${upB('sp', 'Skill')}${upB('ct', 'Count')}</div></div>`;
  }).join('')}</div>`;
}

function scoutHTML() {
  const E = B.sides[1], cnt = {}; for (const t of E.lastArmy) cnt[t] = (cnt[t] || 0) + 1;
  const tw = {}; for (const t of E.towers) if (t) tw[t.type] = (tw[t.type] || 0) + 1;
  const mine = B.grunts.filter(g => g.map === 1).length, theirs = B.grunts.filter(g => g.map === 0).length;
  const C = cmdOf(B.st);
  return `<div class="scout"><canvas id="scv"></canvas><div style="flex:1;display:flex;flex-direction:column;gap:8px">
    <div><div class="sm">Enemy commander</div><b style="font:900 17px Cinzel,serif;color:var(--gold2)">${C.name}</b><div class="sm">${C.desc}</div></div>
    <div><div class="sm">Enemy castle</div><b style="font-size:20px;color:#ff8a73">${E.hp}/${E.maxHp}</b></div>
    <div><div class="sm">Their arsenal</div><div class="sm" style="color:var(--parch)">${[...E.ars.towers].map(t => TOW[t].short).join(', ')} · ${[...E.ars.grunts].map(t => GRU[t].name).join(', ')} · ${E.ars.mods.size} modifiers · ${E.ars.skills.size} skills</div></div>
    <div><div class="sm">Enemy towers</div>${TOWER_TYPES.map(t => `<span class="chip">${TOW[t].short} ×${tw[t] || 0}</span>`).join('')}</div>
    <div><div class="sm">Their last army</div>${Object.keys(cnt).length ? Object.entries(cnt).map(([t, n]) => `<span class="chip">${GRU[t].name} ×${n}</span>`).join('') : '<span class="sm">none yet</span>'}</div>
    <div><div class="sm">Frozen on the field</div><span class="chip">Yours on their realm: ${mine}</span><span class="chip">Theirs on your realm: ${theirs}</span></div>
    <div class="sm">Upgrades and the coming army are hidden until Execution.</div></div></div>`;
}

function drawScout() {
  const c = $('scv'), body = $('pbody'); if (!c) return;
  const h = body.clientHeight - 24, w = h * DW / DH, k = SC * DPR;
  c.style.width = w + 'px'; c.style.height = h + 'px'; c.width = Math.round(w * k); c.height = Math.round(h * k);
  const prev = X; X = c.getContext('2d'); X.setTransform(k, 0, 0, k, 0, 0);
  const s = w / DW, bg = makeBg(B.st, B.maps[1], s * k, B.stageIdx * 31 + 17 + 3);
  drawRealm(1, performance.now() / 1000, s, 0, 0, bg, { thumb: true });
  X = prev;
}

function renderLine() {
  const S = B.sides[0], groups = [];
  for (const u of S.line) { const l = groups[groups.length - 1]; if (l && l.order === u.order) l.n++; else groups.push({ order: u.order, type: u.type, n: 1, fresh: u.fresh }); }
  const sl = $('line').scrollLeft;
  $('line').innerHTML = `<div class="lbl">Spawn<br>order</div>` + (groups.length ? groups.slice(0, 80).map(g => `<button class="lu ${g.fresh ? '' : 'old'}" ${g.fresh ? `data-act="cancel:${g.order}" aria-label="Cancel ${GRU[g.type].name}"` : `aria-label="${GRU[g.type].name} carried over"`}><img src="${ICON[g.type]}" alt="">${g.n > 1 ? `<span class="n">×${g.n}</span>` : ''}${g.fresh ? '<span class="x">×</span>' : ''}</button>`).join('') + (groups.length > 80 ? `<div class="lbl">+${groups.length - 80} more</div>` : '')
    : `<div class="lbl">Empty · tap your castle to summon</div>`);
  $('line').scrollLeft = sl;
}

$('panel').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || !B || B.phase !== 'prep') return;
  const [a, p1, p2] = b.dataset.act.split(':');
  if (a === 'help') { $('help').hidden = false; return; }
  if (a === 'tab') tab = p1;
  else if (a === 'sel') { sel = +p1; tab = 'towers'; }
  else if (a === 'build') actBuild(B, 0, sel, p1);
  else if (a === 'up') actTowerUp(B, 0, sel, p1);
  else if (a === 'mod') actMod(B, 0, sel, p1);
  else if (a === 'tgt') actTarget(B, 0, sel, p1);
  else if (a === 'sell') { actSell(B, 0, sel); }
  else if (a === 'sum') actSummon(B, 0, p1);
  else if (a === 'gup') actGruntUp(B, 0, p1, p2);
  else if (a === 'cancel') actUnsummon(B, 0, +p1);
  renderPanel();
  if (a === 'sum') { const l = $('line'); l.scrollLeft = l.scrollWidth; }
});
// repeat last round's army (Preparation + Reinforcements) in the same order, as far as coins allow
$('bRepeat').addEventListener('click', () => {
  if (!B || B.phase !== 'prep') return;
  for (const t of B.sides[0].lastArmy.slice()) if (!actSummon(B, 0, t)) break;
  renderPanel(); const l = $('line'); l.scrollLeft = l.scrollWidth;
});
$('bReady').addEventListener('click', () => { if (B && B.phase === 'prep') { startExec(B); sel = null; } });

// ------------------------------------------------------------ Reinforce bar (summon during Execution)
let rbarKey = '';
function renderRbar() {
  const el = $('rbar');
  if (!B || B.phase !== 'exec') { if (!el.hidden) { el.hidden = true; rbarKey = ''; } return; }
  const S = B.sides[0], open = canReinforce(B), usable = Math.min(S.execBudget, S.coins);
  const tw = selExec && selExec.i === 0 ? S.towers[selExec.j] : null;
  if (tw) {   // tower upgrade mode: tap one of your towers during Execution
    const key = ['T', selExec.j, usable, tw.dmg, tw.spd, ...MOD_TYPES.map(m => tw.mods[m])].join('|');
    el.hidden = false; if (key === rbarKey) return; rbarKey = key;
    const up = (k, label) => { const c = towerUpCost(tw, k);
      return `<button class="rb" data-act="xup:${k}" ${c == null || c > usable ? 'disabled' : ''}><span>${label} <span class="lv">${tw[k]}/${BAL.towerUp.maxLv}</span></span>${c == null ? '<small>MAX</small>' : `<small>${c}</small>`}</button>`; };
    const mods = TOW[tw.type].mods.map(m => { const lv = tw.mods[m], c = modCost(tw, m, S), owned = S.ars.mods.has(tw.type + '.' + m);
      const why = !owned ? 'Locked' : lv >= 3 ? 'MAX' : lv === 0 && modCount(tw) >= BAL.maxModsPerTower ? '2 max' : c;
      return `<button class="rb" data-act="xmod:${m}" ${!owned || c == null || c > usable ? 'disabled' : ''} style="${lv ? `border-color:${MODCOL[m]}` : ''}"><span>${BAL.mods[m].name} <span class="lv">${lv}/3</span></span><small>${why}</small></button>`; }).join('');
    el.innerHTML = `<div class="lbl"><b>${TOW[tw.type].short}</b>Usable <span style="color:var(--gold2)">${usable}</span><br><span style="color:var(--mute)">upgrade only</span></div>` + (TOW[tw.type].support ? up('dmg', 'Aura') + up('spd', 'Radius') : up('dmg', 'Damage') + up('spd', 'Speed')) + mods + `<button class="x" data-act="xclose" aria-label="Close tower upgrades">✕</button>`;
    return;
  }
  const types = GRUNT_TYPES.filter(t => S.ars.grunts.has(t));
  const key = [open, usable, B.round, ...types.map(t => summonCost(S, t) + (gruntLocked(B, t, 0) ? 'L' : ''))].join('|');
  el.hidden = false;
  if (key === rbarKey) return;
  rbarKey = key;
  el.innerHTML = `<div class="lbl ${open ? '' : 'shut'}"><b>${open ? 'Reinforce' : 'Summons closed'}</b>${open ? `Usable <span style="color:var(--gold2)">${usable}</span><br><span style="color:var(--mute)">closes at 0:${String(BAL.reinforceCutoff).padStart(2, '0')}</span>` : 'Tap a tower<br>to upgrade it'}</div>` +
    types.map(t => { const c = summonCost(S, t), lk = gruntLocked(B, t, 0);
      return `<button class="rb row" data-act="xsum:${t}" ${!open || lk || c > usable ? 'disabled' : ''} aria-label="Summon ${GRU[t].name} for ${c} coins"><img src="${ICON[t]}" alt=""><span>${c}</span></button>`; }).join('');
}
$('rbar').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || !B || paused) return;
  const [a, p1] = b.dataset.act.split(':');
  if (a === 'xclose') selExec = null;
  else if (a === 'xsum') actSummon(B, 0, p1);
  else if (selExec && selExec.i === 0 && a === 'xup') actTowerUp(B, 0, selExec.j, p1);
  else if (selExec && selExec.i === 0 && a === 'xmod') actMod(B, 0, selExec.j, p1);
  rbarKey = ''; renderRbar();
});

// ------------------------------------------------------------ map taps
cv.addEventListener('pointerdown', e => {
  if (!B || paused || B.phase === 'over') return;
  const rect = stage.getBoundingClientRect(), lx = (e.clientX - rect.left) / SC, ly = (e.clientY - rect.top) / SC;
  for (let i = 0; i < 2; i++) {
    const r = R[i];
    if (lx < r.x || lx > r.x + r.w || ly < r.y || ly > r.y + r.h) continue;
    if (i === 1 && B.phase === 'prep') return;
    const x = (lx - r.ox) / r.s, y = (ly - r.oy) / r.s, map = B.maps[i];
    let best = -1, bd = 38;
    map.slots.forEach((p, j) => { const d = Math.hypot(p.x - x, p.y - 8 - y); if (d < bd) { bd = d; best = j; } });
    if (B.phase === 'prep') {
      if (best >= 0) { sel = best; tab = 'towers'; }
      else if (Math.hypot(map.base.x - x, map.base.y - 30 - y) < 60) { sel = null; tab = 'army'; }
      else sel = null;
      renderPanel();
    } else selExec = best >= 0 && B.sides[i].towers[best] ? { i, j: best } : null;
    return;
  }
});

// ------------------------------------------------------------ toasts, events, overlays
let toastT;
function toast(a, b) { const t = $('toast'); t.style.left = (B && B.phase === 'prep' ? R[0].x + R[0].w / 2 : LW / 2) + 'px'; t.innerHTML = ''; t.append(a); if (b) { const s = document.createElement('small'); s.textContent = b; t.append(s); } t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2000); }

function handleEvents() {
  for (const ev of B.events) {
    if (ev.type === 'execEnd') frozenMsg = ev.frozen;
    else if (ev.type === 'prep') {
      toast(`Round ${ev.round} · Preparation`, frozenMsg ? `${frozenMsg} grunts frozen — they resume next Execution · +${B.sides[0].income} coins` : `+${B.sides[0].income} coins for both sides`);
      frozenMsg = 0; selExec = null; renderPanel();
    }
    else if (ev.type === 'exec') { toast('Execution!', 'Summon from the bar · tap your towers to upgrade'); renderPanel(); }
    else if (ev.type === 'baseHit') shake[ev.side] = 0.35;
    else if (ev.type === 'idle') toast(ev.side === 0 ? 'No summons this round!' : 'Enemy summoned nothing!', ev.side === 0 ? `Idle army penalty: enemy gains +${ev.bonus} coins` : `Idle army bounty: you gain +${ev.bonus} coins`);
    else if (ev.type === 'over') { renderPanel(); setTimeout(showOver, 1300); }
  }
  B.events.length = 0;
}

function showOver() {
  if (!B || B.phase !== 'over' || overShown) return; overShown = true;
  const win = B.winner === 0, P = B.sides[0], first = win && !prog.wins[B.stageIdx];
  const reward = win ? META.winReward(B.stageIdx) * (first ? META.firstClearMult : 1) : META.lossReward(B.stageIdx);
  prog.ingots += reward;
  if (win) { prog.unlocked = Math.max(prog.unlocked, B.stageIdx + 2); prog.wins[B.stageIdx] = (prog.wins[B.stageIdx] || 0) + 1; }
  saveProg();
  $('overT').textContent = win ? 'Victory!' : B.winner === -1 ? 'Draw' : 'Defeat';
  $('overT').style.color = win ? 'var(--gold2)' : '#ff8a73';
  $('overP').innerHTML = '';
  $('overP').append(`${stageLabel(B.stageIdx)} ${B.st.name} · ${B.round} round${B.round === 1 ? "" : "s"} · Your castle ${P.hp}/${P.maxHp} · Enemy grunts slain ${P.kills}`);
  const rw = document.createElement('b'); rw.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;margin-top:10px;font-size:22px;color:var(--gold2)';
  rw.innerHTML = `<i class="ing"></i>+${reward} Gold Ingots${first ? ' <small style="font-size:13px;color:var(--parch)">(first clear ×2)</small>' : ''}`;
  $('overP').append(rw);
  const next = win && B.stageIdx + 1 < STAGES.length;
  $('overB').innerHTML = (next ? `<button class="btn go" data-act="next">${chapterOf(B.stageIdx + 1) !== chapterOf(B.stageIdx) ? `Chapter ${chapterOf(B.stageIdx + 1) + 1}: ${CHAPTERS[chapterOf(B.stageIdx + 1)].name}` : 'Next stage'}</button>` : '') + `<button class="btn ${next ? '' : 'go'}" data-act="restart">${win ? 'Play again' : 'Retry'}</button><button class="btn" data-act="quit">Stage map</button>`;
  $('over').hidden = false;
}

function startBattle(i) {
  if (!stagePlayable(i)) { showMenu(); return; }
  B = newBattle(i, { arsenal: [makeArsenal(prog.owned), enemyArsenal(i)] }); sel = null; selExec = null; tab = 'towers'; speed = 1; paused = false; overShown = false; bgCache = [null, null]; shake = [0, 0];
  B.events.length = 0;
  for (const id of ['menu', 'over', 'pause']) $(id).hidden = true;
  $('hud').hidden = false;
  const C = cmdOf(B.st); menuChapter = chapterOf(i);
  toast(`Stage ${stageLabel(i)} · vs ${C.name}`, C.desc);
  renderPanel();
}
function goFull() {
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }).catch(() => {});
  } catch (e) {}
}

// ------------------------------------------------------------ Armory (Gold Ingot shop)
function itemInfo(id) {
  const p = id.split('.');
  if (p[0] === 'tower') return { name: TOW[p[1]].name, sub: 'Tower', icon: ICON[p[1]], desc: TOW[p[1]].desc };
  if (p[0] === 'grunt') { const g = GRU[p[1]]; return { name: g.name, sub: `${g.fly ? 'Flying' : 'Ground'} grunt · ${g.cost} coins`, icon: ICON[p[1]], desc: g.desc }; }
  if (p[0] === 'mod') { const M = BAL.mods[p[2]]; return { name: M.name, sub: `${TOW[p[1]].short} modifier`, icon: ICON[p[1]], badge: p[2], desc: `Lv1: ${M.info(0, p[1])} · Lv3: ${M.info(2, p[1])}` }; }
  const g = GRU[p[1]]; return { name: g.sp, sub: `${g.name} skill`, icon: ICON[p[1]], desc: `Unlocks the Skill upgrade in battle. Lv1: ${g.spInfo(0)} · Lv3: ${g.spInfo(2)}` };
}
function itemCard(id, cost, req) {
  const I = itemInfo(id), own = owns(id), needs = req && !owns(req);
  const badge = I.badge ? `<b style="background:${MODCOL[I.badge]}">${MODCH[I.badge]}</b>` : '';
  let foot;
  if (own) foot = `<div class="owned">${cost == null ? 'Starter' : 'Owned'}</div>`;
  else if (needs) foot = `<button class="btn" disabled><small>Needs ${itemInfo(req).name}</small></button>`;
  else { const conf = confirmId === id && performance.now() - confirmT < 3000;
    foot = `<button class="btn ${conf ? 'conf' : 'go'}" data-act="buy" data-id="${id}" ${prog.ingots < cost ? 'disabled' : ''}><span class="cost" style="${conf ? 'color:#2a0a02' : ''}"><i class="ing" style="width:16px;height:10px"></i>${cost}</span><small>${conf ? 'Tap again to confirm' : prog.ingots < cost ? 'Not enough ingots' : 'Unlock'}</small></button>`; }
  return `<div class="item ${own ? 'own' : ''}"><div class="row"><div class="ibadge"><img src="${I.icon}" alt="">${badge}</div><div><h4>${I.name}</h4><div class="sm">${I.sub}</div></div></div><div class="sm">${I.desc}</div>${foot}</div>`;
}
function renderArmory() {
  const shop = Object.fromEntries(META.shop.map(x => [x.id, x]));
  const card = id => shop[id] ? itemCard(id, shop[id].cost, shop[id].req) : itemCard(id, null);
  const group = (title, ids, note) => `<h3>${title}</h3>${note ? `<div class="note">${note}</div>` : ''}<div class="items">${ids.map(card).join('')}</div>`;
  const ownedCount = ALL_ITEMS.filter(owns).length;
  $('mArm').innerHTML = `<div class="arm">
    <div class="note">Spend Gold Ingots on permanent unlocks. Coins are only for use inside a battle and reset every stage. ${ownedCount}/${ALL_ITEMS.length} unlocked.</div>
    ${group('Towers', TOWER_TYPES.map(t => 'tower.' + t))}
    ${group('Grunts', GRUNT_TYPES.map(t => 'grunt.' + t), 'The Dragon still only joins battles from round 5.')}
    ${TOWER_TYPES.map(t => group(`${TOW[t].short} modifiers`, TOW[t].mods.map(m => `mod.${t}.${m}`), t === 'archer' ? 'Each tower can carry 2 of its 3 modifiers in battle.' : '')).join('')}
    ${group('Grunt skills', GRUNT_TYPES.map(t => 'skill.' + t), 'Base abilities (Rogue dodge, Cavalry taunt, Dragon roar) always work; a skill unlock lets you upgrade them in battle.')}
    <h3>Progress</h3><button class="btn ${confirmId === '__reset' ? 'conf' : ''}" data-act="reset" style="min-width:220px">${confirmId === '__reset' ? 'Tap again to erase all progress' : 'Reset progress'}</button>
  </div>`;
}
function buyItem(id) {
  const it = META.shop.find(x => x.id === id); if (!it || owns(id) || (it.req && !owns(it.req)) || prog.ingots < it.cost) return;
  if (confirmId !== id || performance.now() - confirmT > 3000) { confirmId = id; confirmT = performance.now(); renderArmory(); return; }
  prog.ingots -= it.cost; prog.owned.push(id); confirmId = null; saveProg();
  $('ingots').textContent = prog.ingots; renderArmory();
}

function showMenu() {
  B = null; $('rbar').hidden = true; rbarKey = ''; paused = false; $('hud').hidden = true; $('panel').hidden = true; $('over').hidden = true; $('pause').hidden = true; $('menu').hidden = false;
  $('ingots').textContent = prog.ingots;
  $('mtCamp').classList.toggle('on', menuTab === 'camp'); $('mtArm').classList.toggle('on', menuTab === 'arm');
  $('mCamp').hidden = menuTab !== 'camp'; $('mArm').hidden = menuTab !== 'arm';
  if (menuTab === 'arm') { renderArmory(); return; }
  // chapter tabs: a chapter opens when its first stage is playable (stage 10 of the previous chapter won)
  $('chaps').innerHTML = CHAPTERS.map((ch, c) => { const open = stagePlayable(c * 10), won = Array.from({ length: 10 }, (_, k) => prog.wins[c * 10 + k] ? 1 : 0).reduce((a, b) => a + b, 0);
    return `<button class="${c === menuChapter ? 'on' : ''} ${open ? '' : 'locked'}" data-act="chap:${c}"><b>${c + 1}. ${ch.name}</b><small>${open ? `${won}/10 won` : 'Locked'}</small></button>`; }).join('');
  $('chdesc').textContent = stagePlayable(menuChapter * 10) ? CHAPTERS[menuChapter].desc : `Locked · win stage ${menuChapter}-10 to open Chapter ${menuChapter + 1}.`;
  const nextI = nextStage();
  $('bCont').innerHTML = `▶ ${prog.wins[nextI] ? 'Play' : 'Continue'} <small>${stageLabel(nextI)} ${STAGES[nextI].name} · vs ${cmdOf(STAGES[nextI]).name}</small>`;
  $('bCont').dataset.act = 'play:' + nextI;
  const wrap = $('stages'); wrap.innerHTML = '';
  STAGES.forEach((st, i) => {
    if (chapterOf(i) !== menuChapter) return;
    const locked = !stagePlayable(i);
    const b = document.createElement('button'); b.className = 'stg' + (locked ? ' locked' : '') + (i === nextI ? ' next' : ''); if (!locked) b.dataset.act = 'play:' + i;
    const c = document.createElement('canvas'); const k = 0.3 * DPR; c.width = Math.round(DW * k); c.height = Math.round(DH * k);
    const map = buildMap(st, false), bg = makeBg(st, map, k, i * 31 + 3);
    const g = c.getContext('2d'); g.drawImage(bg, 0, 0);
    const prev = X; X = g; g.setTransform(k, 0, 0, k, 0, 0);
    map.slots.forEach(p => drawSlot(p, false)); map.lanes.forEach(L => drawSummon(L.pts[0], 0, 1)); drawCastle(map.base.x, map.base.y, 0, 1, 0, 0);
    X = prev;
    const h = document.createElement('div');
    const dots = Array.from({ length: 10 }, (_, d) => `<i class="${d <= i % 10 ? 'on' : ''}"></i>`).join('');
    const C = cmdOf(st), nc = new Set(map.lanes.map(l => l.pts[0].x + ',' + l.pts[0].y)).size;
    h.innerHTML = `<h3>${stageLabel(i)} ${st.name}</h3><div class="diff" aria-label="Difficulty ${i % 10 + 1} of 10 in this chapter">${dots}</div>
      <div class="sm"><b style="color:#ff8a73">${C.name}</b> · Castle ${st.enemyHp || BAL.baseHp}</div>
      <div class="sm">${map.slots.length} slots · ${nc} circle${nc > 1 ? 's' : ''} · ${locked ? `<span class="st lk">Locked · win ${stageLabel(i - 1)} first</span>` : prog.wins[i] ? `<span class="st won">✓ Won ${prog.wins[i]}×</span>` : `<span class="st nx">▶ Next battle</span>`}</div>
      <div class="sm" style="display:flex;align-items:center;gap:4px;color:var(--gold2)"><i class="ing" style="width:14px;height:9px"></i>Win: ${META.winReward(i) * (prog.wins[i] ? 1 : META.firstClearMult)}${prog.wins[i] ? '' : ' (first clear)'}</div>`;
    b.append(c, h); wrap.append(b);
  });
}

document.addEventListener('click', e => {
  const b = e.target.closest('.ov [data-act]'); if (!b) return;
  const [a, p] = b.dataset.act.split(':');
  if (a === 'play') { goFull(); startBattle(+p); }
  else if (a === 'mtab') { menuTab = p; confirmId = null; showMenu(); }
  else if (a === 'chap') { menuChapter = +p; showMenu(); }
  else if (a === 'help') $('help').hidden = false;
  else if (a === 'helpclose') $('help').hidden = true;
  else if (a === 'buy') buyItem(b.dataset.id);
  else if (a === 'reset') {
    if (confirmId !== '__reset' || performance.now() - confirmT > 3000) { confirmId = '__reset'; confirmT = performance.now(); renderArmory(); return; }
    prog = freshProg(); saveProg(); confirmId = null; showMenu();
  }
  else if (a === 'resume') { paused = false; $('pause').hidden = true; }
  else if (a === 'restart') startBattle(B ? B.stageIdx : 0);
  else if (a === 'next') startBattle(B.stageIdx + 1);
  else if (a === 'quit') showMenu();
});
$('bPause').addEventListener('click', () => { if (!B) return; paused = true; $('pauseInfo').textContent = `${B.st.name} · Round ${B.round} · ${B.phase === 'prep' ? 'Preparation' : 'Execution'}`; $('pause').hidden = false; });
$('bSpeed').addEventListener('click', () => { speed = speed >= 3 ? 1 : speed + 1; });
document.addEventListener('visibilitychange', () => { if (document.hidden && B && B.phase !== 'over' && !paused) $('bPause').click(); });
addEventListener('keydown', e => {
  if (!B) return;
  if (e.code === 'Space' && B.phase === 'prep') { e.preventDefault(); $('bReady').click(); }
  if (e.code === 'Escape') { if (paused) { paused = false; $('pause').hidden = true; } else $('bPause').click(); }
});

// ------------------------------------------------------------ loop
let last = performance.now(), acc = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (nowMs - last) / 1000)); last = nowMs;
  const portrait = innerHeight > innerWidth * 1.05;
  if (B && !paused && !portrait && B.phase !== 'over') {
    acc += dt * (B.phase === 'exec' ? speed : 1);
    let n = 0; while (acc >= 1 / 60 && n < 10) { step(B, 1 / 60); acc -= 1 / 60; n++; }
    if (n === 10) acc = 0;
  }
  shake = shake.map(v => Math.max(0, v - dt));
  if (B) { handleEvents(); updateHud(); }
  draw(nowMs / 1000);
}

layout(); makeIcons(); showMenu();
requestAnimationFrame(frame);
// hooks for the Android app wrapper (back button, app going to background)
window.__gtdPause = () => { if (B && B.phase !== 'over' && !paused) $('bPause').click(); };
window.__gtdBack = () => {
  if (!$('help').hidden) { $('help').hidden = true; return 'handled'; }
  if (!$('pause').hidden) { paused = false; $('pause').hidden = true; return 'handled'; }
  if (B && B.phase !== 'over') { $('bPause').click(); return 'handled'; }
  if (B) { showMenu(); return 'handled'; }
  if (menuTab !== 'camp') { menuTab = 'camp'; showMenu(); return 'handled'; }
  return 'exit';
};
window.__gtd = { get B() { return B; }, startBattle, xy: (i, x, y) => { const r = R[i], rect = stage.getBoundingClientRect(); return { x: rect.left + (r.ox + x * r.s) * SC, y: rect.top + (r.oy + y * r.s) * SC }; }, step: (n = 60) => { for (let i = 0; i < n; i++) step(B, 1 / 60); } };
}
