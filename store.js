// Data-access layer. All shapes match firestore.rules exactly.
import {
  db, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc,
  collection, collectionGroup, query, where, orderBy, limit,
  getDocs, onSnapshot, serverTimestamp,
} from "./firebase.js";

/* ---------- users / roles ---------- */
export async function getProfile(uid) {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}

// Self-provision on first sign-in. role decides status per rules.
export async function createProfile(user, role) {
  const status = role === "admin" ? "pending" : "active";
  await setDoc(doc(db, "users", user.uid), {
    email: user.email,
    name: user.displayName || user.email.split("@")[0],
    photoURL: user.photoURL || "",
    role,
    status,
    sport: "",
    createdAt: serverTimestamp(),
    lastActive: serverTimestamp(),
  });
  return status;
}

export async function touchProfile(uid, patch = {}) {
  await updateDoc(doc(db, "users", uid), { lastActive: serverTimestamp(), ...patch });
}

export async function updateOwnProfile(uid, patch) {
  // rules block role/status/email edits by self
  await updateDoc(doc(db, "users", uid), patch);
}

/* ---------- admin: roster + approvals ---------- */
export async function listUsers() {
  const snap = await getDocs(query(collection(db, "users"), orderBy("createdAt", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export function setUserStatus(uid, status, approverUid) {
  return updateDoc(doc(db, "users", uid), { status, approvedBy: approverUid || null });
}
export function setUserRole(uid, role) {
  return updateDoc(doc(db, "users", uid), { role });
}

/* ---------- check-ins ---------- */
export function saveCheckin(uid, data) {
  return addDoc(collection(db, "checkins", uid, "entries"), { ...data, ts: serverTimestamp() });
}
export async function listCheckins(uid, n = 60) {
  const snap = await getDocs(query(collection(db, "checkins", uid, "entries"), orderBy("ts", "desc"), limit(n)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ---------- journals (private) ---------- */
export function saveJournal(uid, data) {
  return addDoc(collection(db, "journals", uid, "entries"), { ...data, ts: serverTimestamp() });
}
export async function listJournals(uid, n = 60) {
  const snap = await getDocs(query(collection(db, "journals", uid, "entries"), orderBy("ts", "desc"), limit(n)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ---------- game scores ---------- */
export function saveScore(uid, data) {
  return addDoc(collection(db, "gameScores", uid, "scores"), { ...data, ts: serverTimestamp() });
}
export async function latestScores(uid) {
  const snap = await getDocs(query(collection(db, "gameScores", uid, "scores"), orderBy("ts", "desc"), limit(100)));
  const byGame = {};
  snap.docs.forEach((d) => { const v = d.data(); if (!byGame[v.game]) byGame[v.game] = { id: d.id, ...v }; });
  return byGame;
}

/* ---------- open-when boxes ---------- */
export async function listOpenWhen() {
  const snap = await getDocs(query(collection(db, "openWhen"), orderBy("order", "asc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((b) => b.active !== false);
}
export function saveOpenWhenBox(id, data) {
  return id ? updateDoc(doc(db, "openWhen", id), data)
            : addDoc(collection(db, "openWhen"), data);
}
export function deleteOpenWhenBox(id) { return deleteDoc(doc(db, "openWhen", id)); }
export function logOpen(uid, boxId, situation) {
  return addDoc(collection(db, "openWhenOpens", uid, "opens"), { boxId, situation, ts: serverTimestamp() });
}

/* ---------- psychology officers (admin-managed directory) ---------- */
export async function listOfficers() {
  const snap = await getDocs(query(collection(db, "officers"), orderBy("order", "asc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function listActiveOfficers() {
  return (await listOfficers()).filter((o) => o.active !== false);
}
export function saveOfficer(id, data) {
  const now = serverTimestamp();
  return id ? updateDoc(doc(db, "officers", id), { ...data, updatedAt: now })
            : addDoc(collection(db, "officers"), { ...data, createdAt: now, updatedAt: now });
}
export function deleteOfficer(id) { return deleteDoc(doc(db, "officers", id)); }

/* ---------- session bookings (top-level; owner + admin) ---------- */
export function createBooking(data) {
  return addDoc(collection(db, "bookings"), { ...data, status: "requested", createdAt: serverTimestamp() });
}
export async function listAllBookings() {
  const snap = await getDocs(query(collection(db, "bookings"), orderBy("createdAt", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function listMyBookings(uid) {
  const snap = await getDocs(query(collection(db, "bookings"), where("athleteUid", "==", uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}
export function updateBookingStatus(id, status) {
  return updateDoc(doc(db, "bookings", id), { status, updatedAt: serverTimestamp() });
}

/* ---------- clinical session notes (admin only) ---------- */
export function saveSessionNote(athleteUid, data) {
  return addDoc(collection(db, "sessions", athleteUid, "notes"), { ...data, ts: serverTimestamp() });
}
export async function listSessionNotes(athleteUid) {
  const snap = await getDocs(query(collection(db, "sessions", athleteUid, "notes"), orderBy("ts", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export { serverTimestamp, onSnapshot, collection, query, orderBy, db, doc, getDoc };
