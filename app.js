// Athlete experience — 5 tabs: Check-in, Reflect, Open When, Brain, You.
// Wires against the real store.js / games.js / ui.js signatures.
import {
  saveCheckin, listCheckins, saveJournal, listJournals,
  saveScore, latestScores, listOpenWhen, logOpen, updateOwnProfile,
  listActiveOfficers, createBooking, listMyBookings,
} from "./store.js";
import { GAMES, interpret } from "./games.js";
import {
  $, $$, el, screen, toast, avatarEl, openSheet, closeSheet,
  scoreTone, fmtDateTime, fmtDate, toDate,
} from "./ui.js";
import { t, getLang, setLang, applyStaticI18n } from "./i18n.js";
import { setTheme, getTheme } from "./theme.js";

let ME = null;      // profile
let USER = null;    // firebase user
let BOOTED = false;

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

// BRUMS-derived scores (subscales 0–4). Prefer stored avg/anx, then derive from
// subscales, then fall back to legacy slider fields (old check-in docs).
const BRUMS_NEG = ["tension", "depression", "anger", "fatigue", "confusion"];
const hasBrums = (c) => c && c.vigour !== undefined;
const brumsReadiness = (c) =>
  clamp((((c.vigour ?? 0) + (4 - mean(BRUMS_NEG.map((k) => c[k] ?? 0)))) / 8) * 100);
const brumsAnxiety = (c) => clamp(((c.tension ?? 0) / 4) * 100);
const readinessOf = (c) =>
  c.avg != null ? clamp(c.avg)
  : hasBrums(c) ? brumsReadiness(c)
  : clamp(mean([c.cog ?? 50, c.conc ?? 50, c.conf ?? 50, 100 - (c.som ?? 50), 100 - (c.hr ?? 50)]));
const anxietyOf = (c) =>
  c.anx != null ? clamp(c.anx)
  : hasBrums(c) ? brumsAnxiety(c)
  : clamp(mean([c.som ?? 50, c.hr ?? 50]));

export function initApp(profile, user) {
  ME = profile; USER = user;
  renderMe();
  wireTabs();
  wireSos();
  // render the default (check-in) tab
  showTab("checkin");
  BOOTED = true;
}

/* ------------------------------------------------------------------ */
/* shell: profile button + tab switching                               */
/* ------------------------------------------------------------------ */
function renderMe() {
  const btn = $("#meBtn");
  if (!btn) return;
  btn.innerHTML = "";
  btn.append(avatarEl(ME.name || ME.email, 34));
  btn.onclick = openProfileSheet;
}

const TAB_PAGE = {
  checkin: "#page-checkin", reflect: "#page-reflect",
  boxes: "#page-boxes", brain: "#page-brain",
  support: "#page-support", you: "#page-you",
};
const RENDERERS = {
  checkin: renderCheckin, reflect: renderReflect,
  boxes: renderBoxes, brain: renderBrain,
  support: renderSupport, you: renderYou,
};

function wireTabs() {
  $$("#tabbar .tab").forEach((tab) =>
    tab.addEventListener("click", () => showTab(tab.dataset.tab)));
}
let currentTab = "checkin";
function showTab(name) {
  currentTab = name;
  $$("#tabbar .tab").forEach((tb) => tb.classList.toggle("is-on", tb.dataset.tab === name));
  Object.entries(TAB_PAGE).forEach(([k, sel]) => $(sel)?.classList.toggle("hidden", k !== name));
  window.scrollTo({ top: 0 });
  RENDERERS[name]?.();
}

function pageHead(kicker, title, sub) {
  return el("div", { class: "page-head" },
    el("div", { class: "eyebrow" }, kicker),
    el("h2", {}, title),
    sub ? el("p", { class: "muted tiny", style: "margin-top:4px" }, sub) : null);
}

/* ------------------------------------------------------------------ */
/* TAB 1 — CHECK-IN                                                     */
/* ------------------------------------------------------------------ */
// Ultra-short BRUMS: one mood word per subscale, each rated 0–4.
const BRUMS = [
  { key: "tension" }, { key: "depression" }, { key: "anger" },
  { key: "vigour" }, { key: "fatigue" }, { key: "confusion" },
];

async function renderCheckin() {
  const page = $("#page-checkin");
  page.innerHTML = "";
  const vals = {};
  BRUMS.forEach((b) => { vals[b.key] = 0; });

  page.append(pageHead(t("checkin.kicker"), t("checkin.title"), t("checkin.sub")));

  const live = el("div", { class: "statband", style: "margin-bottom:16px" },
    el("div", {},
      el("div", { class: "eyebrow" }, t("checkin.readiness_now")),
      el("div", { class: "big num", id: "ckLive" }, "—")),
    el("div", { id: "ckPill" }));

  const card = el("div", { class: "card card--edge stack" });
  card.append(el("div", { class: "muted tiny", style: "margin-bottom:2px" }, t("brums.instruction")));
  for (const b of BRUMS) {
    const opts = el("div", { class: "brums-opts" });
    for (let i = 0; i <= 4; i++) {
      const btn = el("button", { class: "brums-opt", type: "button", title: t(`brums.opt.${i}`),
        onclick: () => {
          vals[b.key] = i;
          [...opts.children].forEach((x, xi) => x.classList.toggle("is-on", xi === i));
          refresh();
        } }, String(i));
      opts.append(btn);
    }
    card.append(el("div", { class: "brums-row" },
      el("div", { class: "brums-word" }, t(`brums.${b.key}.word`)),
      opts));
  }

  const note = el("textarea", { class: "input", placeholder: t("checkin.note_ph") });
  const saveBtn = el("button", { class: "btn btn--primary", onclick: doSave }, t("checkin.log_btn"));

  page.append(live, card,
    el("div", { style: "margin-top:16px" }, note),
    el("div", { style: "margin-top:14px" }, saveBtn),
    el("div", { id: "ckRecent", style: "margin-top:22px" }));

  refresh();
  loadRecent();

  function refresh() {
    const r = readinessOf(vals);
    $("#ckLive").textContent = r;
    const a = anxietyOf(vals);
    const tone = a >= 66 ? "pill--bad" : a >= 40 ? "pill--warn" : "pill--good";
    const lbl = a >= 66 ? t("anx.high") : a >= 40 ? t("anx.some") : t("anx.calm");
    $("#ckPill").innerHTML = "";
    $("#ckPill").append(el("span", { class: "pill " + tone }, lbl));
  }
  async function doSave() {
    saveBtn.disabled = true;
    try {
      const avg = readinessOf(vals);
      const payload = {};
      BRUMS.forEach((b) => { payload[b.key] = vals[b.key]; });
      await saveCheckin(USER.uid, { ...payload, avg, anx: anxietyOf(vals), note: note.value.trim() });
      toast(t("checkin.saved"));
      note.value = ""; loadRecent();
    } catch (e) { console.error(e); toast(t("checkin.save_err")); }
    finally { saveBtn.disabled = false; }
  }
  async function loadRecent() {
    const box = $("#ckRecent"); if (!box) return;
    const rows = await listCheckins(USER.uid, 5).catch(() => []);
    box.innerHTML = "";
    if (!rows.length) return;
    box.append(el("div", { class: "eyebrow", style: "margin-bottom:10px" }, t("checkin.recent")));
    rows.forEach((c) => {
      const r = c.avg ?? readinessOf(c);
      const tone = scoreTone(r);
      box.append(el("div", { class: "athlete-row", style: "margin-bottom:8px" },
        el("div", { class: "avatar", style: `background:${tone.color};color:#05122A` }, String(r)),
        el("div", { class: "athlete-row__meta" },
          el("b", {}, c.mood || t("checkin.default_label")),
          el("small", {}, fmtDateTime(c.ts))),
        el("span", { class: "pill " + tone.pill }, `${r}`)));
    });
  }
}

/* ------------------------------------------------------------------ */
/* TAB 2 — REFLECT (private journal)                                    */
/* ------------------------------------------------------------------ */
const PROMPTS = ["prompt.1", "prompt.2", "prompt.3", "prompt.4", "prompt.5", "prompt.6"];

async function renderReflect() {
  const page = $("#page-reflect");
  page.innerHTML = "";
  page.append(pageHead(t("reflect.kicker"), t("reflect.title"), t("reflect.sub")));

  const ta = el("textarea", { class: "input", placeholder: t("reflect.write_ph") });
  const chips = el("div", { class: "row", style: "flex-wrap:wrap;gap:8px;margin-bottom:12px" });
  PROMPTS.forEach((key) => { const p = t(key); chips.append(el("button", { class: "chip", onclick: () => {
    ta.value = ta.value ? ta.value + "\n\n" + p + " " : p + " "; ta.focus();
  } }, p)); });

  const satWrap = el("div", { class: "between", style: "margin-top:12px" });
  const satOut = el("span", { class: "slider-val" }, "5");
  const sat = el("input", { class: "slider", type: "range", min: "1", max: "10", value: "5",
    oninput: () => satOut.textContent = sat.value });
  satWrap.append(el("span", { style: "font-weight:600;font-size:13.5px" }, t("reflect.day_sat")), satOut);

  const saveBtn = el("button", { class: "btn btn--primary", style: "margin-top:14px", onclick: save }, t("reflect.save_btn"));

  page.append(
    el("div", { class: "card stack" },
      el("div", { class: "eyebrow" }, t("reflect.prompts")), chips, ta, satWrap, sat, saveBtn),
    el("div", { id: "jList", style: "margin-top:22px" }));

  loadList();

  async function save() {
    if (!ta.value.trim()) return toast(t("reflect.write_first"));
    saveBtn.disabled = true;
    try {
      await saveJournal(USER.uid, { txt: ta.value.trim(), sat: +sat.value });
      toast(t("reflect.saved")); ta.value = ""; loadList();
    } catch (e) { console.error(e); toast(t("reflect.save_err")); }
    finally { saveBtn.disabled = false; }
  }
  async function loadList() {
    const box = $("#jList"); if (!box) return;
    const rows = await listJournals(USER.uid, 30).catch(() => []);
    box.innerHTML = "";
    if (!rows.length) { box.append(el("p", { class: "muted tiny center" }, t("reflect.no_entries"))); return; }
    box.append(el("div", { class: "eyebrow", style: "margin-bottom:10px" }, t("reflect.your_entries")));
    rows.forEach((j) => box.append(el("div", { class: "card", style: "margin-bottom:10px" },
      el("div", { class: "between", style: "margin-bottom:6px" },
        el("small", { class: "muted" }, fmtDate(j.ts)),
        el("span", { class: "pill pill--good" }, `${j.sat ?? "–"}/10`)),
      el("p", { style: "white-space:pre-wrap;font-size:14px" }, j.txt))));
  }
}

/* ------------------------------------------------------------------ */
/* TAB 3 — OPEN WHEN (mystery boxes)                                    */
/* ------------------------------------------------------------------ */
async function renderBoxes() {
  const page = $("#page-boxes");
  page.innerHTML = "";
  page.append(pageHead(t("boxes.kicker"), t("boxes.title"), t("boxes.sub")));

  const grid = el("div", { class: "ow-grid" });
  page.append(grid, el("div", { id: "owEmpty" }));

  const opened = JSON.parse(localStorage.getItem("ow_opened_" + USER.uid) || "[]");
  let boxes = [];
  try { boxes = await listOpenWhen(); } catch (e) { console.error(e); }
  if (!boxes.length) {
    $("#owEmpty").append(el("p", { class: "muted tiny center", style: "margin-top:20px" },
      t("boxes.none")));
    return;
  }
  // admin-authored content: prefer the Bahasa Malaysia variant when lang=bm, else English
  const loc = (b, field) => (getLang() === "bm" && b[field + "Bm"]) ? b[field + "Bm"] : (b[field] || "");

  boxes.forEach((b) => {
    const isOpen = opened.includes(b.id);
    const tile = el("button", { class: "ow-box" + (isOpen ? " is-opened" : ""),
      onclick: () => reveal(b, tile) },
      el("div", { class: "ow-box__glow" }),
      el("div", { class: "ow-box__seal" }, isOpen ? "✓" : (b.icon || "✉️")),
      el("div", { class: "ow-box__label" }, t("boxes.open_when", { situation: loc(b, "situation") })),
      el("div", { class: "ow-box__hint" }, isOpen ? t("boxes.opened_hint") : t("boxes.tap_open")));
    grid.append(tile);
  });

  function reveal(b, tile) {
    openSheet(
      el("div", { class: "center", style: "font-size:40px;margin-bottom:6px" }, b.icon || "💌"),
      el("div", { class: "eyebrow center" }, t("boxes.open_when", { situation: loc(b, "situation") })),
      el("h2", { class: "center", style: "margin:6px 0 16px" }, loc(b, "title") || t("boxes.default_title")),
      el("div", { class: "letter" }, el("p", {}, loc(b, "message"))),
      el("button", { class: "btn btn--ghost", style: "margin-top:16px", onclick: closeSheet }, t("boxes.close")));
    if (!opened.includes(b.id)) {
      opened.push(b.id);
      localStorage.setItem("ow_opened_" + USER.uid, JSON.stringify(opened));
      tile.classList.add("is-opened");
      tile.querySelector(".ow-box__seal").textContent = "✓";
      tile.querySelector(".ow-box__hint").textContent = t("boxes.opened_hint");
    }
    logOpen(USER.uid, b.id, b.situation).catch(() => {});
  }
}

/* ------------------------------------------------------------------ */
/* TAB — SUPPORT (book a session with a psychology officer)            */
/* ------------------------------------------------------------------ */
const SUP_TOPICS = ["topic.nerves", "topic.focus", "topic.confidence", "topic.team", "topic.sleep", "topic.injury", "topic.other"];
const SUP_TIMES = ["time.morning", "time.afternoon", "time.evening"];
let supportMode = "virtual"; // filter state, persists across re-renders

function locBadge(loc) {
  const onField = /field|asian/i.test(loc || "");
  return el("span", { class: "loc-badge " + (onField ? "is-field" : "is-my") },
    (onField ? "🏟️ " : "🇲🇾 ") + (loc || "—"));
}
function statusPill(s) {
  const map = { requested: ["status.requested", "st-req"], confirmed: ["status.confirmed", "st-ok"],
    declined: ["status.declined", "st-no"], completed: ["status.completed", "st-done"] };
  const [key, cls] = map[s] || map.requested;
  return el("span", { class: "status-pill " + cls }, t(key));
}

async function renderSupport() {
  const page = $("#page-support");
  page.innerHTML = "";
  page.append(pageHead(t("support.kicker"), t("support.title"), t("support.sub")));

  const modeRow = el("div", { class: "chips", style: "margin-bottom:14px" });
  [["virtual", t("support.virtual")], ["in-person", t("support.inperson")]].forEach(([val, label]) => {
    modeRow.append(el("button", { class: "chip" + (supportMode === val ? " is-on" : ""),
      onclick: () => { supportMode = val; renderSupport(); } }, label));
  });
  page.append(modeRow);

  const list = el("div", { class: "officer-list" });
  const mine = el("div", { class: "mybookings" });
  page.append(list, mine);
  list.append(el("p", { class: "muted tiny center", style: "margin-top:16px" }, t("support.loading")));

  let officers = [];
  try { officers = await listActiveOfficers(); } catch (e) { console.error(e); }
  officers = officers.filter((o) => (supportMode === "virtual" ? o.virtual : o.inPerson));
  list.innerHTML = "";
  if (!officers.length) {
    list.append(el("p", { class: "muted tiny center", style: "margin-top:16px" },
      t("support.none_mode")));
  }
  officers.forEach((o) => {
    list.append(el("button", { class: "officer-card", onclick: () => bookSheet(o) },
      el("div", { class: "officer-av" }, (o.name || "?").trim().charAt(0).toUpperCase()),
      el("div", { class: "officer-main" },
        el("div", { class: "officer-name" }, o.name || t("support.officer")),
        o.title ? el("div", { class: "officer-title muted tiny" }, o.title) : null,
        el("div", { class: "officer-tags" },
          locBadge(o.location),
          o.virtual ? el("span", { class: "mode-tag" }, t("support.virtual")) : null,
          o.inPerson ? el("span", { class: "mode-tag" }, t("support.inperson")) : null)),
      el("div", { class: "officer-cta" }, "›")));
  });

  renderMyBookings(mine);
}

function bookSheet(o) {
  let topic = "", time = "";
  const dateInput = el("input", { class: "input", type: "date", min: new Date().toISOString().slice(0, 10) });
  const note = el("textarea", { class: "input", placeholder: "Anything the officer should know (optional)" });

  const topicRow = el("div", { class: "chips" });
  SUP_TOPICS.forEach((key) => { const label = t(key); topicRow.append(el("button", { class: "chip",
    onclick: (e) => { topic = label; [...topicRow.children].forEach((x) => x.classList.toggle("is-on", x === e.currentTarget)); } }, label)); });
  const timeRow = el("div", { class: "chips" });
  SUP_TIMES.forEach((key) => { const label = t(key); timeRow.append(el("button", { class: "chip",
    onclick: (e) => { time = label; [...timeRow.children].forEach((x) => x.classList.toggle("is-on", x === e.currentTarget)); } }, label)); });

  const submit = el("button", { class: "btn btn--primary", style: "margin-top:16px", onclick: doBook },
    t("support.request_btn"));

  openSheet(
    el("div", { class: "eyebrow center" }, supportMode === "virtual" ? t("support.virtual_session") : t("support.inperson_session")),
    el("h2", { class: "center", style: "margin:6px 0 4px" }, o.name || t("support.officer")),
    o.title ? el("p", { class: "muted tiny center", style: "margin-bottom:12px" }, o.title) : null,
    el("div", { class: "field" }, el("span", {}, t("support.about_q")), topicRow),
    el("label", { class: "field" }, el("span", {}, t("support.pref_date")), dateInput),
    el("div", { class: "field" }, el("span", {}, t("support.pref_time")), timeRow),
    el("label", { class: "field" }, el("span", {}, t("support.note")), note),
    submit,
    el("button", { class: "btn btn--ghost", style: "margin-top:8px", onclick: closeSheet }, t("boxes.close")));

  async function doBook() {
    if (!topic) return toast(t("support.pick_topic"));
    if (!dateInput.value) return toast(t("support.pick_date"));
    const num = (o.whatsapp || "").replace(/[^\d]/g, "");
    if (!num) return toast(t("support.no_wa"));
    submit.disabled = true;
    try {
      await createBooking({
        athleteUid: USER.uid, athleteName: ME.name || ME.email, athleteEmail: ME.email || "",
        sport: ME.sport || "", officerId: o.id, officerName: o.name || t("support.officer"),
        mode: supportMode, topic, note: note.value.trim(),
        preferredDate: dateInput.value, preferredTime: time,
      });
    } catch (e) { console.error(e); submit.disabled = false; return toast(t("support.save_err")); }
    const modeWord = supportMode === "virtual" ? t("wa.mode_virtual") : t("wa.mode_inperson");
    const pref = `${dateInput.value}${time ? " · " + time : ""}`;
    const msg = t("wa.greeting", { name: o.name || t("support.default_there"), me: ME.name || ME.email, sport: ME.sport || t("support.athlete_word"), mode: modeWord }) + "\n" +
      t("wa.topic_line", { topic }) + "\n" + t("wa.pref_line", { pref }) +
      (note.value.trim() ? "\n" + t("wa.note_line", { note: note.value.trim() }) : "");
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank");
    toast(t("support.sent"));
    closeSheet();
    renderMyBookings($(".mybookings"));
  }
}

async function renderMyBookings(host) {
  if (!host) return;
  host.innerHTML = "";
  let mine = [];
  try { mine = await listMyBookings(USER.uid); } catch (e) { console.error(e); return; }
  if (!mine.length) return;
  host.append(el("div", { class: "eyebrow", style: "margin:24px 0 10px" }, t("support.your_requests")));
  mine.slice(0, 8).forEach((b) => {
    host.append(el("div", { class: "booking-row" },
      el("div", { class: "booking-main" },
        el("div", { class: "booking-officer" }, b.officerName || t("support.officer")),
        el("div", { class: "muted tiny" },
          `${b.mode === "virtual" ? t("support.virtual") : t("support.inperson")} · ${b.topic || ""} · ${b.preferredDate || ""}${b.preferredTime ? " " + b.preferredTime : ""}`)),
      statusPill(b.status)));
  });
}

/* ------------------------------------------------------------------ */
/* TAB 4 — BRAIN (cognitive games)                                     */
/* ------------------------------------------------------------------ */
async function renderBrain() {
  const page = $("#page-brain");
  page.innerHTML = "";
  page.append(pageHead(t("brain.kicker"), t("brain.title"), t("brain.sub")));

  const list = el("div", { class: "stack" });
  page.append(list);
  let scores = {};
  try { scores = await latestScores(USER.uid); } catch (e) { console.error(e); }

  Object.values(GAMES).forEach((g) => {
    const last = scores[g.key];
    const scoreEl = last
      ? el("div", { class: "game-tile__score", style: `color:${scoreTone(last.score).color}` }, String(last.score))
      : el("span", { class: "chip" }, t("brain.new"));
    list.append(el("button", { class: "game-tile", onclick: () => playGame(g) },
      el("div", { class: "game-tile__ic" }, g.icon),
      el("div", { class: "game-tile__meta" },
        el("b", {}, g.name),
        el("div", { class: "tiny muted" }, g.domain)),
      scoreEl));
  });
}

function playGame(g) {
  const arena = el("div", { class: "arena" });
  const modal = openSheet(
    el("div", { class: "between", style: "margin-bottom:12px" },
      el("div", { class: "eyebrow" }, g.name),
      el("button", { class: "btn btn--ghost btn--sm", onclick: closeSheet }, t("game.quit"))),
    arena);

  const onDone = async (payload) => {
    const [title, blurb] = interpret(g.key, payload.score);
    const tone = scoreTone(payload.score);
    try { await saveScore(USER.uid, payload); } catch (e) { console.error(e); }
    arena.innerHTML = "";
    arena.append(el("div", { style: "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;text-align:center" },
      el("div", { class: "result-ring",
        style: `background:conic-gradient(${tone.color} ${payload.score * 3.6}deg, var(--line) 0)` },
        el("div", { class: "result-ring__inner" },
          el("div", { class: "num", style: `color:${tone.color}` }, String(payload.score)),
          el("div", { class: "tiny muted" }, t("game.of_100")))),
      el("h3", { style: "font-size:18px" }, title),
      el("p", { class: "muted tiny", style: "margin-top:6px;max-width:260px" }, blurb),
      el("div", { class: "row", style: "gap:10px;margin-top:18px" },
        el("button", { class: "btn btn--ghost btn--sm", onclick: () => { closeSheet(); renderBrain(); } }, t("game.done")),
        el("button", { class: "btn btn--primary btn--sm", onclick: () => { arena.innerHTML = ""; start(); } }, t("game.retry")))));
  };

  function start() { g.launch(arena, onDone); }
  start();
  return modal;
}

/* ------------------------------------------------------------------ */
/* TAB 5 — YOU (dashboard)                                             */
/* ------------------------------------------------------------------ */
async function renderYou() {
  const page = $("#page-you");
  page.innerHTML = "";
  page.append(pageHead(t("you.kicker"), ME.name || t("you.you"),
    ME.sport ? ME.sport : t("you.athlete_sub")));

  const [checkins, scores] = await Promise.all([
    listCheckins(USER.uid, 30).catch(() => []),
    latestScores(USER.uid).catch(() => ({})),
  ]);

  // headline readiness
  const latest = checkins[0];
  const r = latest ? (latest.avg ?? readinessOf(latest)) : null;
  const tone = r != null ? scoreTone(r) : { color: "var(--ink-3)", pill: "pill--warn" };
  page.append(el("div", { class: "statband", style: "margin-bottom:16px" },
    el("div", {},
      el("div", { class: "eyebrow" }, t("you.latest_readiness")),
      el("div", { class: "big num", style: `color:${tone.color}` }, r != null ? String(r) : "—")),
    el("span", { class: "pill " + tone.pill },
      r == null ? t("you.no_checkin") : r >= 70 ? t("you.ready") : r >= 50 ? t("you.building") : t("you.recover"))));

  // cognitive domains
  const domainCard = el("div", { class: "card stack", style: "margin-bottom:16px" },
    el("div", { class: "eyebrow" }, t("you.cog_domains")));
  const dg = el("div", { class: "kpi-grid" });
  Object.values(GAMES).forEach((g) => {
    const s = scores[g.key];
    dg.append(el("div", { class: "kpi" },
      el("div", { class: "eyebrow" }, g.domain),
      el("div", { class: "num", style: s ? `color:${scoreTone(s.score).color}` : "" },
        s ? String(s.score) : "—")));
  });
  domainCard.append(dg);
  page.append(domainCard);

  // anxiety trend chart
  if (checkins.length >= 2) {
    const chartCard = el("div", { class: "card", style: "margin-bottom:16px" },
      el("div", { class: "eyebrow", style: "margin-bottom:10px" }, t("you.anx_trend")),
      el("div", { style: "position:relative;height:180px" }, el("canvas", { id: "anxChart" })));
    page.append(chartCard);
    drawTrend(checkins.slice().reverse());
  }

  // settings: theme + language
  page.append(settingsCard());

  // profile + logout
  page.append(el("div", { class: "card stack" },
    el("button", { class: "btn btn--ghost", onclick: openProfileSheet }, t("you.edit_profile")),
    el("button", { class: "btn btn--danger", "data-logout": "" }, t("you.signout"))));
  // logout handled by the delegated listener in auth.js
}

// segmented control: [[value,label],…], current value, onPick(value)
function segControl(options, current, onPick) {
  const seg = el("div", { class: "seg" });
  options.forEach(([val, label]) => {
    seg.append(el("button", { class: "seg__btn" + (current === val ? " is-on" : ""),
      onclick: () => onPick(val) }, label));
  });
  return seg;
}

function settingsCard() {
  return el("div", { class: "card stack", style: "margin-bottom:16px" },
    el("div", { class: "eyebrow" }, t("settings.title")),
    el("div", { class: "settings-row" },
      el("span", {}, t("settings.theme")),
      segControl([["dark", t("settings.dark")], ["light", t("settings.light")]], getTheme(),
        (v) => { setTheme(v); showTab("you"); })),
    el("div", { class: "settings-row" },
      el("span", {}, t("settings.language")),
      segControl([["en", t("settings.en")], ["bm", t("settings.bm")]], getLang(),
        (v) => { setLang(v); applyStaticI18n(); showTab("you"); })));
}

async function drawTrend(rows) {
  try {
    const Chart = await loadChart();
    const ctx = $("#anxChart"); if (!ctx) return;
    new Chart(ctx, {
      type: "line",
      data: {
        labels: rows.map((c) => fmtDate(c.ts)),
        datasets: [{
          data: rows.map((c) => c.anx ?? anxietyOf(c)),
          borderColor: "#FF6B4A", backgroundColor: "rgba(255,107,74,.15)",
          fill: true, tension: .35, pointRadius: 3, pointBackgroundColor: "#FF6B4A", borderWidth: 2,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { min: 0, max: 100, ticks: { color: "#6B7A9E" }, grid: { color: "rgba(34,48,79,.5)" } },
          x: { ticks: { color: "#6B7A9E", maxTicksLimit: 6 }, grid: { display: false } },
        },
      },
    });
  } catch (e) { console.error("chart", e); }
}

let _chart;
async function loadChart() {
  if (window.Chart) return window.Chart;
  if (!_chart) _chart = import("https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js");
  await _chart;
  return window.Chart;
}

/* ------------------------------------------------------------------ */
/* profile sheet                                                       */
/* ------------------------------------------------------------------ */
function openProfileSheet() {
  const name = el("input", { class: "input", value: ME.name || "", placeholder: t("profile.name_ph") });
  const sport = el("input", { class: "input", value: ME.sport || "", placeholder: t("profile.sport_ph") });
  const saveBtn = el("button", { class: "btn btn--primary", style: "margin-top:14px", onclick: save }, t("profile.save"));

  openSheet(
    el("div", { class: "center", style: "margin-bottom:14px" }, avatarEl(ME.name || ME.email, 64)),
    el("div", { class: "eyebrow center" }, ME.email),
    el("div", { class: "stack", style: "margin-top:16px" },
      el("label", { class: "field" }, el("span", {}, t("profile.name")), name),
      el("label", { class: "field" }, el("span", {}, t("profile.sport")), sport),
      saveBtn));

  async function save() {
    saveBtn.disabled = true;
    try {
      await updateOwnProfile(USER.uid, { name: name.value.trim(), sport: sport.value.trim() });
      ME.name = name.value.trim(); ME.sport = sport.value.trim();
      renderMe(); closeSheet(); toast(t("profile.updated"));
    } catch (e) { console.error(e); toast(t("profile.update_err")); saveBtn.disabled = false; }
  }
}

/* ------------------------------------------------------------------ */
/* SOS — grounding fab                                                  */
/* ------------------------------------------------------------------ */
function wireSos() {
  const fab = $("#sosFab");
  if (!fab) return;
  fab.classList.remove("hidden");
  fab.textContent = "SOS";
  fab.style.cssText =
    "position:fixed;right:16px;bottom:calc(var(--nav-h) + 18px + env(safe-area-inset-bottom));z-index:60;" +
    "width:58px;height:58px;border-radius:50%;background:var(--grad-ember);color:#2A0F06;" +
    "font-family:var(--ff-display);font-weight:700;font-size:14px;box-shadow:var(--shadow-glow)";
  fab.onclick = openSos;
}

function openSos() {
  const step = el("div", { class: "center", style: "font-size:15px;min-height:26px;font-weight:600" }, t("sos.breathe_in"));
  const ring = el("div", { class: "result-ring", id: "breathRing",
    style: "background:var(--grad-hero);transition:transform 4s ease-in-out" },
    el("div", { class: "result-ring__inner" }, el("div", { class: "num", id: "breathN" }, "4")));

  openSheet(
    el("div", { class: "eyebrow center" }, t("sos.take_moment")),
    el("h2", { class: "center", style: "margin:6px 0 4px" }, t("sos.youre_okay")),
    el("p", { class: "muted tiny center", style: "margin-bottom:14px" }, t("sos.box_follow")),
    ring, step,
    el("div", { class: "divider" }),
    el("div", { class: "eyebrow", style: "margin-bottom:8px" }, t("sos.grounding_title")),
    el("p", { class: "tiny muted" }, t("sos.grounding_body")),
    el("button", { class: "btn btn--ghost", style: "margin-top:16px", onclick: () => { stop(); closeSheet(); } }, t("sos.im_ready")));

  // box-breathing cycle: in 4 / hold 4 / out 4 / hold 4
  const phases = [[t("sos.breathe_in"), 1.25], [t("sos.hold"), 1.25], [t("sos.breathe_out"), 0.7], [t("sos.hold"), 0.7]];
  let pi = 0, count = 4, timer, active = true;
  const r = () => document.getElementById("breathRing");
  const n = () => document.getElementById("breathN");
  function tick() {
    if (!active || !r()) return;
    const [label, scale] = phases[pi];
    step.textContent = label;
    r().style.transform = `scale(${scale})`;
    count = 4; if (n()) n().textContent = count;
    timer = setInterval(() => {
      count--; if (n()) n().textContent = Math.max(0, count);
      if (count <= 0) { clearInterval(timer); pi = (pi + 1) % phases.length; tick(); }
    }, 1000);
  }
  function stop() { active = false; clearInterval(timer); }
  tick();
  // ensure timers stop when the sheet scrim is dismissed
  $("#activeModal")?.querySelector(".modal__scrim")?.addEventListener("click", stop);
}
