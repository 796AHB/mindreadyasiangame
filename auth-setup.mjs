// Enables Google sign-in provider on Firebase Auth using stored CLI creds.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT = process.argv[2] || 'mindready-asiad-2026';
const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/configstore/firebase-tools.json'), 'utf8'));
const refresh = cfg.tokens.refresh_token;
const CLIENT_ID = '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com';
const CLIENT_SECRET = 'j9iVZfS8kkCEFUPaAeJV0sAi';

async function accessToken() {
  const body = new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: refresh, grant_type: 'refresh_token' });
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const j = await r.json();
  if (!j.access_token) throw new Error('token error: ' + JSON.stringify(j));
  return j.access_token;
}
const token = await accessToken();
const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
const base = `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}`;

// 1) Ensure email/password + config initialized (also allows anonymous off).
let r = await fetch(`${base}/config?updateMask=signIn.email.enabled,signIn.email.passwordRequired`, {
  method: 'PATCH', headers: H,
  body: JSON.stringify({ signIn: { email: { enabled: false, passwordRequired: true } } }),
});
console.log('config init status:', r.status);

// 2) Enable Google as a default supported IdP.
r = await fetch(`${base}/defaultSupportedIdpConfigs?idpId=google.com`, {
  method: 'POST', headers: H,
  body: JSON.stringify({ enabled: true }),
});
let j = await r.json();
console.log('enable google (create) status:', r.status);
if (r.status !== 200) {
  // Already exists -> patch to enabled.
  r = await fetch(`${base}/defaultSupportedIdpConfigs/google.com?updateMask=enabled`, {
    method: 'PATCH', headers: H, body: JSON.stringify({ enabled: true }),
  });
  j = await r.json();
  console.log('enable google (patch) status:', r.status);
}
console.log(JSON.stringify(j, null, 2).slice(0, 600));
