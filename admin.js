// Staff / admin console. Rendered into #adminRoot.
import {
  listUsers, listCheckins, latestScores, setUserStatus, setUserRole,
  listOpenWhen, saveOpenWhenBox, deleteOpenWhenBox,
  saveSessionNote, listSessionNotes,
  listOfficers, saveOfficer, deleteOfficer, listAllBookings, updateBookingStatus,
} from "./store.js";
import { $, el, openSheet, closeSheet, toast, avatarEl, fmtDateTime, fmtDate, scoreTone } from "./ui.js";

let ME = null, USERS = [];

export async function initAdmin(profile, user) {
  ME = { profile, user };
  const root = $("#adminRoot");
  root.innerHTML = "";
  root.append(topbar(), stripEl(), el("main", { class: "wrap", id: "adminMain", style: "padding-top:18px" }));
  wireStrip();
  await refresh();
  goto("overview");
}

function topbar() {
  return el("header", { class: "appbar" },
    el("div", { class: "wrap" },
      el("div", { class: "brand" },
        el("div", { class: "brand__mark" }, "MR"),
        el("div", {},
          el("div", { class: "brand__name" }, "Staff Console"),
          el("div", { class: "brand__sub" }, "Asian Games 2026"))),
      el("div", { class: "row", style: "gap:12px" },
        el("span", { class: "badge-live" }, "Live"),
        el("button", { class: "btn btn--ghost btn--sm", "data-logout": "1" }, "Sign out"))));
}

const SECTIONS = [
  ["overview", "Overview"], ["athletes", "Athletes"],
  ["approvals", "Approvals"], ["officers", "Officers"], ["bookings", "Bookings"],
  ["openwhen", "Open When"], ["reports", "Reports"],
];
function stripEl() {
  return el("div", { class: "wrap", style: "padding-top:14px" },
    el("div", { class: "tab-strip", id: "adminStrip" },
      ...SECTIONS.map(([id, label]) =>
        el("button", { "data-sec": id, class: id === "overview" ? "is-on" : "" }, label))));
}
function wireStrip() {
  $("#adminStrip").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sec]"); if (!b) return;
    goto(b.dataset.sec);
  });
}
function goto(sec) {
  [...$("#adminStrip").children].forEach((b) => b.classList.toggle("is-on", b.dataset.sec === sec));
  const m = $("#adminMain"); m.innerHTML = "";
  ({ overview: viewOverview, athletes: viewAthletes, approvals: viewApprovals,
     officers: viewOfficers, bookings: viewBookings,
     openwhen: viewOpenWhen, reports: viewReports }[sec] || viewOverview)(m);
}

async function refresh() { USERS = await listUsers(); }
const athletes = () => USERS.filter((u) => u.role === "athlete");
const pendingStaff = () => USERS.filter((u) => u.role === "admin" && u.status === "pending");
const activeToday = () => {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return athletes().filter((u) => u.lastActive && (u.lastActive.toDate?.() || new Date(u.lastActive)) >= t).length;
};

/* ---------- OVERVIEW ---------- */
async function viewOverview(m) {
  const scoreCache = await Promise.all(athletes().map((a) => latestScores(a.id).catch(() => ({}))));
  const readinessVals = scoreCache.map((sc) => {
    const v = Object.values(sc).map((s) => s.score); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }).filter((n) => n != null);
  const avgReadiness = readinessVals.length ? Math.round(readinessVals.reduce((a, b) => a + b, 0) / readinessVals.length) : "—";

  m.append(
    el("div", { class: "kpi-grid" },
      kpi("Athletes", athletes().length),
      kpi("Active today", activeToday()),
      kpi("Pending staff", pendingStaff().length, pendingStaff().length ? "warn" : null),
      kpi("Avg readiness", avgReadiness)),
    el("div", { class: "card card--edge", style: "margin-top:16px" },
      el("div", { class: "eyebrow", style: "margin-bottom:8px" }, "This console"),
      el("p", { class: "muted" }, "Approve staff, review athlete readiness, curate the athletes' “Open When” support letters, and export reports — no manual data re-entry.")));
}
function kpi(label, val, tone) {
  const c = el("div", { class: "kpi" }, el("div", { class: "eyebrow" }, label), el("div", { class: "num" }, String(val)));
  if (tone === "warn" && val) c.style.borderColor = "var(--warn)";
  return c;
}

/* ---------- ATHLETES ---------- */
function viewAthletes(m) {
  const list = athletes();
  if (!list.length) return m.append(empty("No athletes yet", "Athletes appear here once they sign in."));
  m.append(el("div", { class: "stack" }, ...list.map((a) =>
    el("button", { class: "athlete-row", onclick: () => openAthlete(a) },
      avatarEl(a.name, 40),
      el("div", { class: "athlete-row__meta" },
        el("b", {}, a.name),
        el("small", {}, (a.sport || "Athlete") + " · " + (a.lastActive ? "seen " + fmtDate(a.lastActive) : "new"))),
      el("span", { class: "chip" }, "View")))));
}

async function openAthlete(a) {
  const body = el("div", { class: "stack" },
    el("div", { class: "row", style: "gap:12px" }, avatarEl(a.name, 46),
      el("div", {}, el("div", { style: "font-family:var(--ff-display);font-weight:700;font-size:18px" }, a.name),
        el("div", { class: "tiny muted" }, a.sport || "Athlete"))),
    el("div", { class: "loader", id: "athLoad", style: "min-height:80px" }, el("div", { class: "spinner" })));
  openSheet(body);

  const [checks, scores, notes] = await Promise.all([
    listCheckins(a.id, 10), latestScores(a.id), listSessionNotes(a.id),
  ]);
  $("#athLoad")?.remove();

  const last = checks[0];
  const readiness = readinessOf(scores);
  body.append(
    el("div", { class: "kpi-grid" },
      kpi("Readiness", readiness ?? "—"),
      kpi("Latest anxiety", last ? (last.anx ?? "—") : "—", last && (last.anx ?? 0) >= 66 ? "warn" : null)),
    scores && Object.keys(scores).length
      ? el("div", { class: "card", style: "margin-top:12px" },
          el("div", { class: "card__title", style: "margin-bottom:10px" }, "Cognitive scores"),
          ...Object.values(scores).map((s) => {
            const t = scoreTone(s.score);
            return el("div", { class: "between", style: "padding:6px 0" },
              el("span", { class: "muted tiny", style: "text-transform:uppercase;letter-spacing:.08em" }, s.game),
              el("span", { class: "num", style: `color:${t.color}` }, String(Math.round(s.score))));
          }))
      : null,
    noteForm(a),
    notes.length ? el("div", { class: "card", style: "margin-top:12px" },
      el("div", { class: "card__title", style: "margin-bottom:10px" }, "Consultation history"),
      ...notes.map(noteRow)) : null,
  );
}
function readinessOf(scores) {
  const v = Object.values(scores || {}).map((s) => s.score); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}
function noteRow(n) {
  return el("div", { style: "padding:10px 0;border-top:1px solid var(--line-soft)" },
    el("div", { class: "tiny muted" }, (n.author || "Staff") + " · " + fmtDateTime(n.ts)),
    n.baseline ? el("p", { class: "tiny", style: "margin-top:4px" }, "Baseline: " + n.baseline) : null,
    n.intervention ? el("p", { class: "tiny", style: "margin-top:4px" }, "Intervention: " + n.intervention) : null,
    n.observation ? el("p", { class: "tiny", style: "margin-top:4px" }, "Observation: " + n.observation) : null);
}
function noteForm(a) {
  const baseline = el("textarea", { class: "input", rows: "2", placeholder: "Baseline findings" });
  const intervention = el("textarea", { class: "input", rows: "2", placeholder: "Intervention" });
  const observation = el("textarea", { class: "input", rows: "2", placeholder: "Session observation" });
  const btn = el("button", { class: "btn btn--primary", onclick: async () => {
    if (!baseline.value && !intervention.value && !observation.value) return toast("Add at least one note");
    btn.disabled = true;
    try {
      await saveSessionNote(a.id, { baseline: baseline.value.trim(), intervention: intervention.value.trim(),
        observation: observation.value.trim(), author: ME.profile.name });
      toast("Consultation logged"); closeSheet();
    } catch (e) { toast("Save failed"); btn.disabled = false; }
  } }, "Log consultation");
  return el("div", { class: "card card--edge", style: "margin-top:12px" },
    el("div", { class: "card__title", style: "margin-bottom:10px" }, "New consultation note"),
    el("div", { class: "stack" }, baseline, intervention, observation, btn));
}

/* ---------- APPROVALS ---------- */
function viewApprovals(m) {
  const pending = pendingStaff();
  const activeStaff = USERS.filter((u) => u.role === "admin" && u.status === "active" && u.id !== ME.user.uid);
  const suspended = USERS.filter((u) => u.status === "suspended");

  m.append(el("div", { class: "eyebrow", style: "margin-bottom:10px" }, "Awaiting approval"));
  m.append(pending.length
    ? el("div", { class: "stack" }, ...pending.map((u) => staffRow(u, [
        act("Approve", "btn--primary", () => changeStatus(u, "active")),
        act("Deny", "btn--ghost", () => changeStatus(u, "suspended", true)),
      ])))
    : empty("All clear", "No staff waiting for approval."));

  if (activeStaff.length) {
    m.append(el("div", { class: "eyebrow", style: "margin:18px 0 10px" }, "Active staff"));
    m.append(el("div", { class: "stack" }, ...activeStaff.map((u) => staffRow(u, [
      act("Suspend", "btn--ghost", () => changeStatus(u, "suspended", true)),
    ]))));
  }
  if (suspended.length) {
    m.append(el("div", { class: "eyebrow", style: "margin:18px 0 10px" }, "Suspended"));
    m.append(el("div", { class: "stack" }, ...suspended.map((u) => staffRow(u, [
      act("Reactivate", "btn--primary", () => changeStatus(u, u.role === "admin" ? "active" : "active")),
    ]))));
  }
}
function staffRow(u, actions) {
  return el("div", { class: "athlete-row" },
    avatarEl(u.name, 40),
    el("div", { class: "athlete-row__meta" }, el("b", {}, u.name), el("small", {}, u.email)),
    el("div", { class: "row", style: "gap:8px" }, ...actions));
}
const act = (label, cls, on) => el("button", { class: `btn ${cls} btn--sm`, onclick: on }, label);
async function changeStatus(u, status, confirmFirst) {
  if (confirmFirst && !confirm(`${status === "suspended" ? "Suspend" : "Update"} ${u.name}?`)) return;
  try { await setUserStatus(u.id, status, ME.user.uid); await refresh(); goto("approvals"); toast("Updated"); }
  catch (e) { toast("Action failed"); }
}

/* ---------- OFFICERS (psychology team directory) ---------- */
const OFFICER_LOCATIONS = ["On-field · Asian Games", "Malaysia"];
async function viewOfficers(m) {
  m.append(el("div", { class: "between", style: "margin-bottom:12px" },
    el("div", { class: "eyebrow" }, "Psychology officers"),
    el("button", { class: "btn btn--primary btn--sm", onclick: () => officerEditor(null) }, "+ New")));
  const load = el("div", { class: "loader", style: "min-height:80px" }, el("div", { class: "spinner" }));
  m.append(load);
  let officers = [];
  try { officers = await listOfficers(); } catch (e) { console.error(e); }
  load.remove();
  if (!officers.length) { m.append(empty("No officers yet", "Add the psychology team so athletes can request sessions.")); return; }
  m.append(el("div", { class: "stack" }, ...officers.map((o) =>
    el("button", { class: "athlete-row" + (o.active === false ? " is-off" : ""), onclick: () => officerEditor(o) },
      el("div", { class: "ow-box__seal", style: "position:static" }, (o.name || "?").trim().charAt(0).toUpperCase()),
      el("div", { class: "athlete-row__meta" },
        el("b", {}, (o.name || "(unnamed)") + (o.active === false ? " · hidden" : "")),
        el("small", {}, [o.location || "—",
          o.virtual ? "Virtual" : null, o.inPerson ? "In-person" : null].filter(Boolean).join(" · "))),
      el("span", { class: "chip" }, "Edit")))));
}
function officerEditor(o) {
  const name = el("input", { class: "input", value: o?.name || "", placeholder: "Dr. Aisha Rahman" });
  const title = el("input", { class: "input", value: o?.title || "", placeholder: "Sport Psychologist" });
  const location = el("select", { class: "input" },
    ...OFFICER_LOCATIONS.map((l) => el("option", { value: l }, l)));
  location.value = o?.location || OFFICER_LOCATIONS[1];
  const whatsapp = el("input", { class: "input", type: "tel", value: o?.whatsapp || "", placeholder: "60123456789 (intl, no +)" });
  const virtual = el("input", { type: "checkbox" }); virtual.checked = o ? !!o.virtual : true;
  const inPerson = el("input", { type: "checkbox" }); inPerson.checked = o ? !!o.inPerson : false;
  const order = el("input", { class: "input", type: "number", value: o?.order ?? 100 });
  const active = el("input", { type: "checkbox" }); active.checked = o?.active !== false;

  const save = el("button", { class: "btn btn--primary", onclick: async () => {
    if (!name.value.trim()) return toast("Name required");
    const num = whatsapp.value.replace(/[^\d]/g, "");
    if (!num) return toast("WhatsApp number required (intl digits, no +)");
    if (!virtual.checked && !inPerson.checked) return toast("Pick at least one session mode");
    save.disabled = true;
    try {
      await saveOfficer(o?.id || null, {
        name: name.value.trim(), title: title.value.trim(), location: location.value,
        whatsapp: num, virtual: virtual.checked, inPerson: inPerson.checked,
        order: Number(order.value) || 100, active: active.checked,
      });
      toast("Saved"); closeSheet(); goto("officers");
    } catch (e) { console.error(e); toast("Save failed"); save.disabled = false; }
  } }, o ? "Save changes" : "Add officer");

  const del = o ? el("button", { class: "btn btn--danger", onclick: async () => {
    if (!confirm("Remove this officer?")) return;
    await deleteOfficer(o.id); toast("Removed"); closeSheet(); goto("officers");
  } }, "Delete") : null;

  openSheet(el("div", { class: "stack" },
    el("div", { class: "card__title" }, o ? "Edit officer" : "New officer"),
    labeled("Name", name), labeled("Title", title), labeled("Location", location),
    labeled("WhatsApp number", whatsapp),
    el("label", { class: "row", style: "gap:8px" }, virtual, el("span", { class: "tiny muted" }, "Offers virtual sessions")),
    el("label", { class: "row", style: "gap:8px" }, inPerson, el("span", { class: "tiny muted" }, "Offers in-person sessions")),
    labeled("Order", order),
    el("label", { class: "row", style: "gap:8px" }, active, el("span", { class: "tiny muted" }, "Visible to athletes")),
    save, del));
}

/* ---------- BOOKINGS (session requests) ---------- */
const BK_STATUS = { requested: ["Requested", "st-req"], confirmed: ["Confirmed", "st-ok"],
  declined: ["Declined", "st-no"], completed: ["Done", "st-done"] };
function bkPill(s) {
  const [label, cls] = BK_STATUS[s] || BK_STATUS.requested;
  return el("span", { class: "status-pill " + cls }, label);
}
async function viewBookings(m) {
  m.append(el("div", { class: "eyebrow", style: "margin-bottom:12px" }, "Session requests"));
  const load = el("div", { class: "loader", style: "min-height:80px" }, el("div", { class: "spinner" }));
  m.append(load);
  let rows = [];
  try { rows = await listAllBookings(); } catch (e) { console.error(e); }
  load.remove();
  if (!rows.length) { m.append(empty("No requests yet", "Athlete session requests will appear here.")); return; }
  m.append(el("div", { class: "stack" }, ...rows.map((b) =>
    el("div", { class: "card", style: "padding:14px" },
      el("div", { class: "between" },
        el("div", {},
          el("b", {}, b.athleteName || "Athlete"),
          el("div", { class: "tiny muted" }, b.sport || "")),
        bkPill(b.status)),
      el("div", { class: "tiny", style: "margin-top:8px" },
        `${b.mode === "virtual" ? "💻 Virtual" : "🤝 In person"} with ${b.officerName || "—"}`),
      el("div", { class: "tiny muted", style: "margin-top:2px" },
        `${b.topic || ""} · ${b.preferredDate || ""}${b.preferredTime ? " " + b.preferredTime : ""}`),
      b.note ? el("p", { class: "tiny", style: "margin-top:6px" }, b.note) : null,
      el("div", { class: "row", style: "gap:8px;margin-top:10px" },
        act("Confirm", "btn--primary", () => setBooking(b, "confirmed")),
        act("Decline", "btn--ghost", () => setBooking(b, "declined")),
        act("Done", "btn--ghost", () => setBooking(b, "completed")))))));
}
async function setBooking(b, status) {
  try { await updateBookingStatus(b.id, status); toast("Updated"); goto("bookings"); }
  catch (e) { console.error(e); toast("Update failed"); }
}

/* ---------- OPEN WHEN editor ---------- */
async function viewOpenWhen(m) {
  m.append(el("div", { class: "between", style: "margin-bottom:12px" },
    el("div", { class: "eyebrow" }, "“Open When…” letters"),
    el("button", { class: "btn btn--primary btn--sm", onclick: () => boxEditor(null) }, "+ New")));
  const load = el("div", { class: "loader", style: "min-height:80px" }, el("div", { class: "spinner" }));
  m.append(load);
  const boxes = await listOpenWhen();
  load.remove();
  if (!boxes.length) { m.append(empty("No letters yet", "Create supportive letters athletes can open in key moments.")); return; }
  m.append(el("div", { class: "stack" }, ...boxes.map((b) =>
    el("button", { class: "athlete-row", onclick: () => boxEditor(b) },
      el("div", { class: "ow-box__seal", style: "position:static" }, "✉️"),
      el("div", { class: "athlete-row__meta" }, el("b", {}, b.title || "(untitled)"),
        el("small", {}, "Open when… " + (b.situation || ""))),
      el("span", { class: "chip" }, "Edit")))));
}
function boxEditor(b) {
  const situation = el("input", { class: "input", value: b?.situation || "", placeholder: "you're nervous before a match" });
  const label = el("input", { class: "input", value: b?.title || "", placeholder: "Before the whistle" });
  const message = el("textarea", { class: "input", rows: "6", placeholder: "The supportive letter the athlete reads…" }, b?.message || "");
  const situationBm = el("input", { class: "input", value: b?.situationBm || "", placeholder: "kau gemuruh sebelum perlawanan" });
  const labelBm = el("input", { class: "input", value: b?.titleBm || "", placeholder: "Sebelum wisel" });
  const messageBm = el("textarea", { class: "input", rows: "6", placeholder: "Surat sokongan dalam Bahasa Malaysia…" }, b?.messageBm || "");
  const order = el("input", { class: "input", type: "number", value: b?.order ?? 100 });
  const active = el("input", { type: "checkbox" }); active.checked = b?.active !== false;

  const save = el("button", { class: "btn btn--primary", onclick: async () => {
    if (!situation.value.trim() || !message.value.trim()) return toast("Situation + message required");
    save.disabled = true;
    try {
      await saveOpenWhenBox(b?.id || null, {
        situation: situation.value.trim(), title: label.value.trim() || situation.value.trim(),
        message: message.value.trim(),
        situationBm: situationBm.value.trim(), titleBm: labelBm.value.trim(), messageBm: messageBm.value.trim(),
        order: Number(order.value) || 100, active: active.checked,
      });
      toast("Saved"); closeSheet(); goto("openwhen");
    } catch (e) { toast("Save failed"); save.disabled = false; }
  } }, b ? "Save changes" : "Create letter");

  const del = b ? el("button", { class: "btn btn--danger", onclick: async () => {
    if (!confirm("Delete this letter?")) return;
    await deleteOpenWhenBox(b.id); toast("Deleted"); closeSheet(); goto("openwhen");
  } }, "Delete") : null;

  openSheet(el("div", { class: "stack" },
    el("div", { class: "card__title" }, b ? "Edit letter" : "New “Open When…” letter"),
    labeled("Open when… (EN)", situation), labeled("Box label (EN)", label),
    labeled("Message (EN)", message),
    labeled("Open when… (BM)", situationBm), labeled("Box label (BM)", labelBm),
    labeled("Message (BM)", messageBm), labeled("Order", order),
    el("label", { class: "row", style: "gap:8px" }, active, el("span", { class: "tiny muted" }, "Visible to athletes")),
    save, del));
}
const labeled = (t, node) => el("label", { class: "field" }, el("span", {}, t), node);

/* ---------- REPORTS ---------- */
async function viewReports(m) {
  m.append(el("div", { class: "between", style: "margin-bottom:12px" },
    el("div", { class: "eyebrow" }, "Athlete summary"),
    el("button", { class: "btn btn--ember btn--sm", id: "csvBtn" }, "Download CSV")));
  const load = el("div", { class: "loader", style: "min-height:80px" }, el("div", { class: "spinner" })); m.append(load);

  const list = athletes();
  const rows = await Promise.all(list.map(async (a) => {
    const [checks, scores] = await Promise.all([listCheckins(a.id, 30), latestScores(a.id)]);
    return { name: a.name, sport: a.sport || "", readiness: readinessOf(scores) ?? "",
      anxiety: checks[0]?.anx ?? "", checkins: checks.length, lastActive: a.lastActive ? fmtDate(a.lastActive) : "" };
  }));
  load.remove();

  const table = el("table", { class: "table" },
    el("thead", {}, el("tr", {}, ...["Athlete", "Sport", "Readiness", "Anxiety", "Check-ins", "Last"].map((h) => el("th", {}, h)))),
    el("tbody", {}, ...rows.map((r) => el("tr", {},
      el("td", {}, r.name), el("td", {}, r.sport),
      el("td", { class: "num" }, String(r.readiness)), el("td", { class: "num" }, String(r.anxiety)),
      el("td", { class: "num" }, String(r.checkins)), el("td", {}, r.lastActive)))));
  m.append(el("div", { class: "card", style: "overflow-x:auto" }, table));

  $("#csvBtn").onclick = () => downloadCSV(rows);
}
function downloadCSV(rows) {
  const head = ["Athlete", "Sport", "Readiness", "Anxiety", "Checkins", "LastActive"];
  const body = rows.map((r) => [r.name, r.sport, r.readiness, r.anxiety, r.checkins, r.lastActive]
    .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  const csv = [head.join(","), ...body].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = el("a", { href: url, download: `mindready-report-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  toast("CSV downloaded");
}

/* ---------- shared ---------- */
function empty(title, sub) {
  return el("div", { class: "card center", style: "padding:34px 18px" },
    el("div", { style: "font-size:34px;margin-bottom:8px" }, "◇"),
    el("div", { style: "font-family:var(--ff-display);font-weight:700" }, title),
    el("p", { class: "tiny muted", style: "margin-top:6px" }, sub));
}
