// Tiny DOM + formatting helpers shared across modules.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : document.createTextNode(kid));
  return n;
}

// Top-level screen switcher. Every screen has [data-screen].
export function screen(name) {
  $$("[data-screen]").forEach((s) => s.classList.toggle("hidden", s.dataset.screen !== name));
}
export const show = (sel, on = true) => $(sel)?.classList.toggle("hidden", !on);

let toastT;
export function toast(msg) {
  let t = $("#toast");
  if (!t) { t = el("div", { id: "toast", class: "toast" }); document.body.append(t); }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400);
}

const AV = ["#4F7BFF", "#23D5D5", "#B6FF3C", "#FF6B4A", "#FFC24B", "#9B7BFF", "#35D07F", "#FF5D6C"];
export function initials(name = "") {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] || "") + (p[1]?.[0] || "")).toUpperCase() || "•";
}
export function avatarColor(seed = "") {
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AV[h % AV.length];
}
export function avatarEl(name, size = 36) {
  const n = el("div", { class: "avatar" }, initials(name));
  n.style.width = n.style.height = size + "px";
  n.style.background = avatarColor(name);
  n.style.fontSize = Math.round(size * 0.4) + "px";
  return n;
}

// timestamps: Firestore Timestamp | Date | ms
export function toDate(ts) {
  if (!ts) return new Date();
  if (ts.toDate) return ts.toDate();
  if (ts.seconds) return new Date(ts.seconds * 1000);
  return new Date(ts);
}
export const fmtTime = (ts) => toDate(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const fmtDate = (ts) => toDate(ts).toLocaleDateString([], { day: "numeric", month: "short" });
export const fmtDateTime = (ts) => `${fmtDate(ts)} · ${fmtTime(ts)}`;

// bottom-sheet modal
export function openSheet(...content) {
  closeSheet();
  const scrim = el("div", { class: "modal__scrim", onclick: closeSheet });
  const sheet = el("div", { class: "sheet" }, el("div", { class: "sheet__grab" }), ...content);
  const modal = el("div", { class: "modal", id: "activeModal" }, scrim, sheet);
  $("#modalMount").append(modal);
  document.body.style.overflow = "hidden";
  return modal;
}
export function closeSheet() {
  $("#activeModal")?.remove();
  document.body.style.overflow = "";
}

// score → semantic colour + pill class
export function scoreTone(n) {
  if (n >= 70) return { color: "var(--good)", pill: "pill--good" };
  if (n >= 50) return { color: "var(--warn)", pill: "pill--warn" };
  return { color: "var(--bad)", pill: "pill--bad" };
}
