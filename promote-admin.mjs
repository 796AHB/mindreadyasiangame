// Promotes a user to ACTIVE admin by email (bootstrap the first administrator).
// Usage: node scripts/promote-admin.mjs someone@gmail.com
// Uses the CLI owner OAuth token (bypasses security rules via IAM path).
import fs from "node:fs"; import os from "node:os"; import path from "node:path";

const PROJECT = "mindready-asiad-2026";
const email = process.argv[2];
if (!email) { console.error("Usage: node scripts/promote-admin.mjs <email>"); process.exit(1); }

const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".config/configstore/firebase-tools.json"), "utf8"));
const CLIENT_ID = "563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com";
const CLIENT_SECRET = "j9iVZfS8kkCEFUPaAeJV0sAi";
async function token() {
  const b = new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: cfg.tokens.refresh_token, grant_type: "refresh_token" });
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: b });
  return (await r.json()).access_token;
}
const tok = await token();
const H = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
const root = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

// find the user doc by email
const q = await fetch(`${root}:runQuery`, { method: "POST", headers: H, body: JSON.stringify({
  structuredQuery: {
    from: [{ collectionId: "users" }],
    where: { fieldFilter: { field: { fieldPath: "email" }, op: "EQUAL", value: { stringValue: email } } },
    limit: 1,
  },
}) });
const rows = await q.json();
const hit = rows.find((r) => r.document);
if (!hit) {
  console.error(`No user found for ${email}. Ask them to sign in once (choose "Staff") first, then re-run this.`);
  process.exit(2);
}
const name = hit.document.name; // relative resource path: projects/.../documents/users/UID
const r = await fetch(`https://firestore.googleapis.com/v1/${name}?updateMask.fieldPaths=role&updateMask.fieldPaths=status`, {
  method: "PATCH", headers: H,
  body: JSON.stringify({ fields: { role: { stringValue: "admin" }, status: { stringValue: "active" } } }),
});
console.log(r.status === 200 ? `✅ ${email} is now an ACTIVE admin.` : `Failed: ${r.status} ${await r.text()}`);
