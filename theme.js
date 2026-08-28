// Device-level dark/light theme. Persisted in localStorage (pre-auth, no rules).
export function getTheme() { return localStorage.getItem("mr_theme") || "dark"; }
export function applyTheme(t) { document.documentElement.setAttribute("data-theme", t === "light" ? "light" : "dark"); }
export function setTheme(t) {
  const v = t === "light" ? "light" : "dark";
  localStorage.setItem("mr_theme", v);
  applyTheme(v);
}
