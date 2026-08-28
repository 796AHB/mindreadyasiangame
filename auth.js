// Auth + role routing. Decides which experience a signed-in user gets.
import { auth, google, signInWithPopup, signOut, onAuthStateChanged } from "./firebase.js";
import { getProfile, createProfile, touchProfile, updateOwnProfile } from "./store.js";
import { initApp } from "./app.js";
import { initAdmin } from "./admin.js";
import { $, show, screen, toast } from "./ui.js";
import { t, getLang, setLang, applyStaticI18n } from "./i18n.js";
import { setTheme, getTheme } from "./theme.js";

let pendingRole = "athlete"; // captured from the splash role toggle

export function wireAuth() {
  $("#roleAthlete")?.addEventListener("click", () => selectRole("athlete"));
  $("#roleAdmin")?.addEventListener("click", () => selectRole("admin"));
  $("#googleBtn")?.addEventListener("click", doSignIn);
  wireSplashToggles();
  selectRole(pendingRole); // sync google label with saved language
  // Delegated: covers logout buttons rendered later (admin topbar, You page).
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-logout]")) { e.preventDefault(); doLogout(); }
  });

  onAuthStateChanged(auth, route);
}

function selectRole(role) {
  pendingRole = role;
  $("#roleAthlete").classList.toggle("is-on", role === "athlete");
  $("#roleAdmin").classList.toggle("is-on", role === "admin");
  $("#googleBtnLabel").textContent =
    role === "admin" ? t("splash.google_admin") : t("splash.google_athlete");
}

function wireSplashToggles() {
  const host = $("#splashToggles");
  if (!host) return;
  const build = () => {
    host.innerHTML = "";
    const seg = (opts, cur, pick) => {
      const s = document.createElement("div");
      s.className = "seg";
      opts.forEach(([val, label]) => {
        const b = document.createElement("button");
        b.textContent = label;
        if (cur === val) b.classList.add("is-on");
        b.onclick = () => pick(val);
        s.append(b);
      });
      return s;
    };
    host.append(
      seg([["dark", t("settings.dark")], ["light", t("settings.light")]], getTheme(),
        (v) => { setTheme(v); build(); }),
      seg([["en", t("settings.en")], ["bm", t("settings.bm")]], getLang(),
        (v) => { setLang(v); applyStaticI18n(); selectRole(pendingRole); build(); }));
  };
  build();
}

async function doSignIn() {
  try {
    $("#googleBtn").disabled = true;
    await signInWithPopup(auth, google);
    // route() fires via onAuthStateChanged
  } catch (e) {
    $("#googleBtn").disabled = false;
    if (e.code === "auth/popup-closed-by-user") return;
    if (e.code === "auth/operation-not-allowed") {
      toast("Google sign-in isn't enabled yet on this project.");
      return;
    }
    toast("Sign-in failed. Try again.");
    console.error(e);
  }
}

async function doLogout() {
  await signOut(auth);
  location.reload();
}

async function route(user) {
  screen("loader");
  if (!user) { screen("splash"); $("#googleBtn").disabled = false; return; }

  let profile = await getProfile(user.uid);
  if (!profile) {
    // first sign-in -> provision with the intent chosen on splash
    const status = await createProfile(user, pendingRole);
    profile = await getProfile(user.uid);
    if (pendingRole === "admin" && status === "pending") return screen("gate");
  }

  if (profile.status === "suspended") return screen("suspended");
  if (profile.role === "admin" && profile.status === "pending") return screen("gate");

  touchProfile(user.uid).catch(() => {});

  if (profile.role === "admin" && profile.status === "active") {
    screen("admin");
    return initAdmin(profile, user);
  }
  // athlete — first-time PIN gate before the app
  if (!profile.pinVerified) return pinGate(profile, user);
  screen("app");
  initApp(profile, user);
}

const ATHLETE_PIN = "1957";
function pinGate(profile, user) {
  screen("pin");
  applyStaticI18n();
  const input = $("#pinInput"), btn = $("#pinBtn"), err = $("#pinErr");
  input.value = ""; err.classList.add("hidden");
  setTimeout(() => input.focus(), 60);
  const submit = () => {
    if (input.value.trim() !== ATHLETE_PIN) {
      err.classList.remove("hidden"); input.value = ""; input.focus(); return;
    }
    btn.disabled = true;
    updateOwnProfile(user.uid, { pinVerified: true }).catch(() => {});
    screen("app");
    initApp({ ...profile, pinVerified: true }, user);
  };
  btn.onclick = submit;
  input.onkeydown = (e) => { if (e.key === "Enter") submit(); };
}
