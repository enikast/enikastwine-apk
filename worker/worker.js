const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Device-Id, X-Trial-Code, X-Enikast-Token, Authorization',
};

function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

function parseCodes(env) {
  return String(env.VALID_CODES || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

function isAuthorizedAdmin(request, env) {
  const expected = String(env.ADMIN_PASSWORD || '').trim();
  if (!expected) return false;
  const auth = request.headers.get('Authorization') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const url = new URL(request.url);
  const qp = (url.searchParams.get('pw') || '').trim();
  return bearer === expected || qp === expected;
}

async function getTrialRecord(kv, code) {
  if (!kv) return null;
  const raw = await kv.get(`code:${code}`); if (!raw) return null; try { return JSON.parse(raw); } catch { return null; } }  async function saveTrialRecord(kv, code, rec) { if (!kv) return; await kv.put(`code:${code}`, JSON.stringify(rec));
}

function renderAdminHtml() {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>EnikastWine Admin</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;background:#14171c;color:#f3f4f6;margin:0;padding:20px}
  .card{max-width:760px;margin:0 auto;background:#1f242d;border:1px solid #323946;border-radius:16px;padding:18px}
  input,button{font:inherit;padding:10px 12px;border-radius:10px;border:1px solid #444c5c}
  input{background:#12151a;color:#fff;width:100%;box-sizing:border-box;margin-bottom:10px}
  button{background:#c58855;color:#fff;border:none;font-weight:700;cursor:pointer}
  .row{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
  .row input{flex:1;margin:0}
  table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}
  th,td{padding:8px;border-bottom:1px solid #2e3542;text-align:left}
  .muted{color:#9ca3af;font-size:12px}
</style></head><body><div class="card">
  <h2>EnikastWine — Pannello Codici <span class="muted">v2</span></h2>
  <div id="loginBox">
    <input type="password" id="pw" placeholder="ADMIN_PASSWORD" onkeydown="if(event.key==='Enter')login()">
    <button type="button" onclick="login()">Accedi</button>
  </div>
  <div id="panel" style="display:none">
    <div class="row">
      <input id="newCode" placeholder="Nuovo codice (es. VINO-01)">
      <input id="newDays" type="number" value="15" style="max-width:100px">
      <input id="newNote" placeholder="Nota (opzionale)">
      <button type="button" onclick="createCode()">Crea / Aggiorna</button>
    </div>
    <button type="button" onclick="loadList()">Aggiorna elenco</button>
    <table><thead><tr><th>Codice</th><th>Stato</th><th>Dispositivo</th><th>Scadenza</th><th>Azioni</th></tr></thead><tbody id="tbody"></tbody></table>
  </div>
  <p class="muted" id="msg"></p>
</div>
<script>
let PW = '';
const msg = (t) => { document.getElementById('msg').textContent = t; };

async function api(path, opts = {}) {
  const r = await fetch(path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + PW,
      ...(opts.headers || {})
    }
  });
  const txt = await r.text();
  try {
    return JSON.parse(txt);
  } catch {
    return { ok: false, error: 'HTTP ' + r.status + ': ' + txt.slice(0, 120) };
  }
}

async function login() {
  try {
    PW = document.getElementById('pw').value.trim();
    if (!PW) return msg('Inserisci la password.');
    msg('Accesso in corso...');
    const d = await api('/admin/api/list');
    if (!d.ok) return msg(d
