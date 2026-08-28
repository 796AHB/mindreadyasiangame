// Enables required Google Cloud APIs on the project using the Firebase CLI's
// stored OAuth credentials (the user's own login). One-off setup helper.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT = process.argv[2] || 'mindready-asiad-2026';
const CFG = path.join(os.homedir(), '.config/configstore/firebase-tools.json');
const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
const refresh = cfg.tokens && cfg.tokens.refresh_token;
if (!refresh) { console.error('No refresh token in firebase-tools config'); process.exit(1); }

// Public firebase-tools OAuth client (from the open-source firebase-tools repo).
const CLIENT_ID = '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com';
const CLIENT_SECRET = 'j9iVZfS8kkCEFUPaAeJV0sAi';

async function accessToken() {
  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    refresh_token: refresh,
    grant_type: 'refresh_token',
  });
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('token error: ' + JSON.stringify(j));
  return j.access_token;
}

const APIS = [
  'firestore.googleapis.com',
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'identitytoolkit.googleapis.com',
  'firebase.googleapis.com',
  'serviceusage.googleapis.com',
];

const token = await accessToken();
console.log('Got access token for', cfg.user && cfg.user.email);

const r = await fetch(
  `https://serviceusage.googleapis.com/v1/projects/${PROJECT}/services:batchEnable`,
  {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ serviceIds: APIS }),
  }
);
const j = await r.json();
console.log('batchEnable status:', r.status);
console.log(JSON.stringify(j, null, 2).slice(0, 800));
