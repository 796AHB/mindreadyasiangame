// Seeds the psychology-officer directory via Firestore REST using the CLI's
// owner OAuth token (bypasses security rules — server-side IAM path).
// Usage: node scripts/seed-officers.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path";

const PROJECT = "mindready-asiad-2026";
const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".config/configstore/firebase-tools.json"), "utf8"));
const CLIENT_ID = "563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com";
const CLIENT_SECRET = "j9iVZfS8kkCEFUPaAeJV0sAi";
async function token() {
  const b = new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: cfg.tokens.refresh_token, grant_type: "refresh_token" });
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: b });
  return (await r.json()).access_token;
}
const val = (v) =>
  typeof v === "boolean" ? { booleanValue: v } :
  typeof v === "number" ? { integerValue: String(v) } :
  { stringValue: String(v) };
const toFields = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)])) });

const FIELD = "On-field · Asian Games";
const MY = "Malaysia";
const OFFICERS = [
  { name: "Sarvinna",  title: "Sport Psychologist", location: FIELD, whatsapp: "60162253161",  virtual: true, inPerson: true,  order: 1, active: true },
  { name: "Hisham",    title: "Sport Psychologist", location: MY,    whatsapp: "601112033848", virtual: true, inPerson: false, order: 2, active: true },
  { name: "Bruce",     title: "Sport Psychologist", location: MY,    whatsapp: "601110505649", virtual: true, inPerson: false, order: 3, active: true },
  { name: "Jin Xuan",  title: "Sport Psychologist", location: MY,    whatsapp: "60102009418",  virtual: true, inPerson: false, order: 4, active: true },
  { name: "Peck Ngor", title: "Sport Psychologist", location: MY,    whatsapp: "60162637830",  virtual: true, inPerson: false, order: 5, active: true },
  { name: "Syahmirah", title: "Sport Psychologist", location: MY,    whatsapp: "601112388163", virtual: true, inPerson: false, order: 6, active: true },
  { name: "Shelina",   title: "Sport Psychologist", location: MY,    whatsapp: "60196486171",  virtual: true, inPerson: false, order: 7, active: true },
  { name: "San Ying",  title: "Sport Psychologist", location: MY,    whatsapp: "601125532340", virtual: true, inPerson: false, order: 8, active: true },
];

const tok = await token();
const H = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/officers`;
let ok = 0;
for (const o of OFFICERS) {
  const r = await fetch(`${base}?documentId=of_${o.order}`, { method: "POST", headers: H, body: JSON.stringify(toFields(o)) });
  if (r.status === 200) ok++; else console.log("officer", o.name, r.status, (await r.text()).slice(0, 160));
}
console.log(`Seeded ${ok}/${OFFICERS.length} officers.`);
