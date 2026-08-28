// Mind Games — 5 drills ported from ShotMind (breath, stroop, reset, grid, seq).
// Each export: launch(arena, onDone) where onDone({game, score:0-100, ...stats}).
// Scores are normalised to 0-100 so the result-ring, scoreTone and admin
// averaging all keep working.
import { el } from "./ui.js";
import { t } from "./i18n.js";

const clamp = (n) => Math.max(0, Math.min(100, n));

// ---- interpretation tiers (thresholds in code, text via i18n) ----
const TIERS = {
  breath: [100, 75, 50, 25, 0],
  stroop: [85, 70, 55, 40, 0],
  reset:  [85, 70, 55, 40, 0],
  grid:   [85, 70, 55, 40, 0],
  seq:    [85, 70, 55, 40, 0],
};
export function interpret(kind, score) {
  const ts = TIERS[kind];
  let i = ts.findIndex((th) => score >= th);
  if (i < 0) i = 4;
  return [t(`game.${kind}.i${i}.l`), t(`game.${kind}.i${i}.m`)];
}

// small helper: 3-2-1 countdown then start
function countdown(arena, cb) {
  const ov = el("div", { class: "countdown" }, el("div", { class: "num" }, "3"));
  arena.append(ov);
  let n = 3;
  const iv = setInterval(() => {
    if (!arena.isConnected) { clearInterval(iv); return; }
    n--; if (n <= 0) { clearInterval(iv); ov.remove(); cb(); } else ov.firstChild.textContent = n;
  }, 750);
  return () => { clearInterval(iv); ov.remove(); };
}

/* ========================= 1 · BOX BREATHING =========================
   Follow the orb: In · Hold · Out · Hold, 4s each. score = cycles/4 * 100. */
export function breath(arena, onDone) {
  arena.innerHTML = "";
  const stage = el("div", { style: "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:18px" });
  const orb = el("div", { class: "breathorb", style: "width:90px;height:90px" }, "—");
  const msg = el("div", { class: "eyebrow center" }, "");
  stage.append(orb, msg); arena.append(stage);

  const phases = [[t("game.breath.in"), 90, 150], [t("game.breath.hold"), 150, 150], [t("game.breath.out"), 150, 90], [t("game.breath.hold"), 90, 90]];
  let p = 0, cycles = 0; const target = 4;
  function step() {
    if (!arena.isConnected) return;
    const [lbl, from, to] = phases[p];
    orb.textContent = lbl;
    orb.style.transition = "none"; orb.style.width = from + "px"; orb.style.height = from + "px";
    requestAnimationFrame(() => { orb.style.transition = "all 4s ease-in-out"; orb.style.width = to + "px"; orb.style.height = to + "px"; });
    msg.textContent = t("game.cycle", { n: cycles + 1, t: target });
    setTimeout(() => {
      if (!arena.isConnected) return;
      p = (p + 1) % 4;
      if (p === 0) { cycles++; if (cycles >= target) return onDone({ game: "breath", score: clamp(cycles * 25), cycles, target }); }
      step();
    }, 4000);
  }
  return countdown(arena, step);
}

/* ========================= 2 · STROOP MATCH =========================
   Tap the INK colour, not the word. 14 rounds, 70% incongruent. */
const ST_COLS = [["#FF5D6C", "game.color.red"], ["#35D07F", "game.color.green"], ["#4F7BFF", "game.color.blue"], ["#FFC24B", "game.color.yellow"]];
export function stroop(arena, onDone) {
  arena.innerHTML = "";
  const stage = el("div", { style: "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:18px" });
  const word = el("div", { class: "display", style: "font-size:50px;letter-spacing:.04em" });
  const prompt = el("div", { class: "eyebrow" }, t("game.stroop.prompt"));
  const btns = el("div", { class: "stroopbtns" });
  const msg = el("div", { class: "tiny muted center", style: "min-height:16px" });
  ST_COLS.forEach((c, i) => btns.append(el("button", { class: "stroopbtn", style: `background:${c[0]}`, onclick: () => answer(i) })));
  stage.append(prompt, word, btns, msg); arena.append(stage);

  let round = 0, score = 0, inkIdx = 0, shownAt = 0, correct = 0; const total = 14;
  function next() {
    if (!arena.isConnected) return;
    if (round >= total) {
      const s = clamp(Math.round(score / (total * 20) * 100));
      return onDone({ game: "stroop", score: s, correct, total, raw: Math.round(score) });
    }
    round++;
    const wordIdx = Math.floor(Math.random() * 4);
    inkIdx = Math.random() < 0.7 ? (wordIdx + 1 + Math.floor(Math.random() * 3)) % 4 : wordIdx;
    word.textContent = t(ST_COLS[wordIdx][1]).toUpperCase();
    word.style.color = ST_COLS[inkIdx][0];
    msg.textContent = t("game.round", { r: round, t: total });
    shownAt = performance.now();
  }
  function answer(i) {
    if (!arena.isConnected) return;
    const rt = performance.now() - shownAt;
    if (i === inkIdx) { correct++; score += Math.max(6, 26 - rt / 100); stage.animate([{ background: "rgba(53,208,127,.15)" }, { background: "transparent" }], 220); }
    else { score = Math.max(0, score - 8); msg.textContent = t("game.stroop.wrong"); stage.animate([{ background: "rgba(255,93,108,.15)" }, { background: "transparent" }], 260); }
    setTimeout(next, i === inkIdx ? 130 : 420);
  }
  return countdown(arena, next);
}

/* ======================= 3 · REACTION & RESET =======================
   Tap green fast. On a RED "bad shot", DON'T tap — wait it out. 10 rounds. */
export function reset(arena, onDone) {
  arena.innerHTML = "";
  const field = el("div", { style: "position:absolute;inset:0" });
  const msg = el("div", { class: "eyebrow", style: "position:absolute;top:10px;left:12px;z-index:2" });
  arena.append(field, msg);
  let round = 0, score = 0, good = 0, bad = 0, waitBad = false; const total = 10;

  function place() {
    if (!arena.isConnected) return;
    if (round >= total) {
      const s = clamp(Math.round(score / (total * 30) * 100));
      return onDone({ game: "reset", score: s, good, bad, total, raw: Math.round(score) });
    }
    round++; field.innerHTML = "";
    const isBad = Math.random() < 0.3; waitBad = isBad; let settled = false;
    const dot = el("div", { class: "rtDot", style: `background:${isBad ? "var(--bad)" : "var(--good)"};left:${10 + Math.random() * 70}%;top:${14 + Math.random() * 66}%` }, isBad ? "✕" : "●");
    const shownAt = performance.now();
    dot.onclick = () => {
      if (!arena.isConnected || settled) return;
      settled = true;
      if (isBad) { score = Math.max(0, score - 15); bad++; msg.textContent = t("game.reset.bad"); }
      else { good++; score += Math.max(5, 40 - Math.round((performance.now() - shownAt) / 25)); }
      setTimeout(place, 300);
    };
    field.append(dot);
    msg.textContent = t("game.round", { r: round, t: total });
    if (isBad) setTimeout(() => { if (arena.isConnected && !settled) { settled = true; score += 20; good++; setTimeout(place, 200); } }, 1400);
  }
  return countdown(arena, place);
}

/* ====================== 4 · CONCENTRATION GRID ======================
   Find 1 → 25 in order. 60 seconds. */
export function grid(arena, onDone) {
  arena.innerHTML = "";
  const g = el("div", { class: "cgrid" });
  const msg = el("div", { class: "eyebrow center", style: "position:absolute;bottom:12px;left:0;right:0" });
  arena.append(g, msg);
  const nums = [...Array(25).keys()].map((n) => n + 1).sort(() => Math.random() - 0.5);
  nums.forEach((n) => { const c = el("div", { class: "cgcell" }, String(n)); c.onclick = () => tap(n, c); g.append(c); });
  let next = 1, timeLeft = 60, done = false;
  function status() { msg.textContent = t("game.grid.find", { n: next > 25 ? "✓" : next }) + "  ·  " + timeLeft + "s"; }
  function finish() {
    if (done) return; done = true; clearInterval(iv);
    const found = next - 1, complete = next > 25;
    const s = clamp(Math.round(found * 3.2 + (complete ? timeLeft * 0.34 : 0)));
    onDone({ game: "grid", score: s, found, complete, timeLeft });
  }
  function tap(n, cell) {
    if (done || !arena.isConnected) return;
    if (n === next) { cell.classList.add("done"); next++; status(); if (next > 25) finish(); }
    else { cell.classList.add("err"); setTimeout(() => cell.classList.remove("err"), 250); }
  }
  const iv = setInterval(() => {
    if (!arena.isConnected) { clearInterval(iv); return; }
    if (done) return; timeLeft--; status(); if (timeLeft <= 0) finish();
  }, 1000);
  return countdown(arena, status);
}

/* ======================= 5 · SEQUENCE MEMORY =======================
   Simon-style 3x3. Repeat the growing pattern. score = (level-1)*20. */
export function seq(arena, onDone) {
  arena.innerHTML = "";
  const wrap = el("div", { style: "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:18px" });
  const g = el("div", { class: "seqgrid" });
  const msg = el("div", { class: "eyebrow center" }, t("game.seq.watch"));
  const cells = [];
  for (let i = 0; i < 9; i++) { const c = el("div", { class: "seqcell", onclick: () => tap(i, c) }); cells.push(c); g.append(c); }
  wrap.append(g, msg); arena.append(wrap);

  let sequence = [], input = [], accepting = false, level = 0;
  function flash(i, ms = 380) {
    return new Promise((res) => {
      if (!arena.isConnected) return res();
      cells[i].classList.add("lit");
      setTimeout(() => { cells[i].classList.remove("lit"); setTimeout(res, 120); }, ms);
    });
  }
  async function play() {
    accepting = false; msg.textContent = t("game.seq.watch");
    for (const i of sequence) { if (!arena.isConnected) return; await flash(i); }
    if (!arena.isConnected) return;
    accepting = true; input = []; msg.textContent = t("game.seq.your_turn");
  }
  function grow() { level++; sequence.push(Math.floor(Math.random() * 9)); setTimeout(play, 500); }
  function tap(i, c) {
    if (!accepting || !arena.isConnected) return;
    c.classList.add("lit"); setTimeout(() => c.classList.remove("lit"), 150);
    input.push(i); const idx = input.length - 1;
    if (input[idx] !== sequence[idx]) {
      accepting = false;
      return onDone({ game: "seq", score: clamp((level - 1) * 20), level });
    }
    if (input.length === sequence.length) { accepting = false; msg.textContent = "✓"; setTimeout(grow, 600); }
  }
  return countdown(arena, grow);
}

export const GAMES = {
  breath: { key: "breath", get name() { return t("game.breath.name"); }, icon: "🫁", get domain() { return t("game.breath.domain"); }, launch: breath },
  stroop: { key: "stroop", get name() { return t("game.stroop.name"); }, icon: "🎨", get domain() { return t("game.stroop.domain"); }, launch: stroop },
  reset:  { key: "reset",  get name() { return t("game.reset.name"); },  icon: "🔄", get domain() { return t("game.reset.domain"); },  launch: reset },
  grid:   { key: "grid",   get name() { return t("game.grid.name"); },   icon: "🔢", get domain() { return t("game.grid.domain"); },   launch: grid },
  seq:    { key: "seq",    get name() { return t("game.seq.name"); },    icon: "🧠", get domain() { return t("game.seq.domain"); },    launch: seq },
};
