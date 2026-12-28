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
  const raw = await kv.get(`code:${code}`);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function saveTrialRecord(kv, code, rec) {
  if (!kv) return;
  await kv.put(`code:${code}`, JSON.stringify(rec));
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
    if (!d.ok) return msg(d.error || 'Password errata o KV non collegato.');
    msg('');
    document.getElementById('loginBox').style.display = 'none';
    document.getElementById('panel').style.display = 'block';
    renderRows(d.items || []);
  } catch (e) {
    msg('Errore di rete: ' + (e && e.message ? e.message : e));
  }
}

async function loadList() {
  const d = await api('/admin/api/list');
  if (d.ok) renderRows(d.items || []);
  else msg(d.error || 'Errore nel caricamento.');
}

function renderRows(items) {
  const tb = document.getElementById('tbody');
  tb.innerHTML = '';
  items.forEach((it) => {
    const tr = document.createElement('tr');
    const exp = it.expiresAt ? new Date(it.expiresAt).toLocaleDateString('it-IT') : '-';
    const st = it.revoked ? 'REVOCATO' : (it.expiresAt && Date.now() > it.expiresAt ? 'SCADUTO' : (it.deviceId ? 'ATTIVO' : 'LIBERO'));

    const tdCode = document.createElement('td');
    const b = document.createElement('b');
    b.textContent = it.code || '';
    tdCode.appendChild(b);

    const tdSt = document.createElement('td');
    tdSt.textContent = st;

    const tdDev = document.createElement('td');
    tdDev.textContent = it.deviceId || '-';

    const tdExp = document.createElement('td');
    tdExp.textContent = exp;

    const tdAct = document.createElement('td');
    const btnExt = document.createElement('button');
    btnExt.type = 'button';
    btnExt.textContent = '+15g';
    btnExt.style.marginRight = '6px';
    btnExt.addEventListener('click', () => extendCode(it.code, 15));

    const btnRev = document.createElement('button');
    btnRev.type = 'button';
    btnRev.textContent = it.revoked ? 'Riattiva' : 'Revoca';
    btnRev.addEventListener('click', () => toggleRevoke(it.code, !it.revoked));

    tdAct.appendChild(btnExt);
    tdAct.appendChild(btnRev);

    tr.appendChild(tdCode);
    tr.appendChild(tdSt);
    tr.appendChild(tdDev);
    tr.appendChild(tdExp);
    tr.appendChild(tdAct);
    tb.appendChild(tr);
  });
}

async function createCode() {
  const code = document.getElementById('newCode').value.trim().toUpperCase();
  const days = Number(document.getElementById('newDays').value || 15);
  const note = document.getElementById('newNote').value.trim();
  if (!code) return msg('Inserisci un codice.');
  const d = await api('/admin/api/create', { method: 'POST', body: JSON.stringify({ code, days, note }) });
  msg(d.ok ? 'Salvato ' + code : (d.error || 'Errore'));
  loadList();
}

async function extendCode(code, days) {
  await api('/admin/api/extend', { method: 'POST', body: JSON.stringify({ code, days }) });
  loadList();
}

async function toggleRevoke(code, revoked) {
  await api('/admin/api/revoke', { method: 'POST', body: JSON.stringify({ code, revoked }) });
  loadList();
}
</script></body></html>`;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const kv = env.TRIAL_KV;
    const trialEnabled = String(env.TRIAL_ENABLED ?? 'true').toLowerCase() !== 'false';
    const defaultDays = Math.max(1, Number(env.TRIAL_DAYS || 15) || 15);

    if (path === '/admin' && request.method === 'GET') {
      return new Response(renderAdminHtml(), {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          ...CORS_HEADERS,
        },
      });
    }

    if (path.startsWith('/admin/api/')) {
      if (!isAuthorizedAdmin(request, env)) return jsonRes({ ok: false, error: 'Non autorizzato' }, 401);
      if (!kv) return jsonRes({ ok: false, error: 'TRIAL_KV non collegato' }, 500);

      if (path === '/admin/api/list') {
        const staticCodes = parseCodes(env);
        const listed = await kv.list({ prefix: 'code:' });
        const map = new Map();
        for (const c of staticCodes) map.set(c, { code: c, days: defaultDays, revoked: false });
        for (const k of listed.keys) {
          const raw = await kv.get(k.name);
          if (raw) {
            try {
              const rec = JSON.parse(raw);
              map.set(rec.code, rec);
            } catch {}
          }
        }
        return jsonRes({ ok: true, items: Array.from(map.values()) });
      }

      const body = await request.json().catch(() => ({}));
      const code = String(body.code || '').trim().toUpperCase();
      if (!code) return jsonRes({ ok: false, error: 'Codice mancante' }, 400);

      if (path === '/admin/api/create') {
        const days = Math.max(1, Number(body.days || defaultDays) || defaultDays);
        const existing = (await getTrialRecord(kv, code)) || { code, createdAt: Date.now() };
        const rec = { ...existing, code, days, note: body.note || existing.note || '', revoked: false };
        await saveTrialRecord(kv, code, rec);
        return jsonRes({ ok: true, item: rec });
      }
      if (path === '/admin/api/extend') {
        const days = Math.max(1, Number(body.days || 15) || 15);
        const existing = (await getTrialRecord(kv, code)) || { code, days: defaultDays, revoked: false };
        const base = Math.max(Date.now(), Number(existing.expiresAt || Date.now()));
        const rec = { ...existing, expiresAt: base + days * 86400000, revoked: false };
        await saveTrialRecord(kv, code, rec);
        return jsonRes({ ok: true, item: rec });
      }
      if (path === '/admin/api/revoke') {
        const existing = (await getTrialRecord(kv, code)) || { code, days: defaultDays };
        const rec = { ...existing, revoked: Boolean(body.revoked) };
        await saveTrialRecord(kv, code, rec);
        return jsonRes({ ok: true, item: rec });
      }
    }

    const deviceId = (request.headers.get('X-Device-Id') || '').trim();
    const trialCode = (request.headers.get('X-Trial-Code') || '').trim().toUpperCase();

    if (path === '/trial/activate' || path === '/trial/check') {
      if (!trialEnabled) return jsonRes({ ok: true, active: true, trialDisabled: true });
      if (!trialCode) return jsonRes({ ok: false, error: 'Inserisci un codice valido.' }, 400);

      const staticCodes = parseCodes(env);
      let rec = await getTrialRecord(kv, trialCode);

      if (!rec) {
        if (!staticCodes.includes(trialCode)) {
          return jsonRes({ ok: false, error: 'Codice non valido.' }, 403);
        }
        rec = { code: trialCode, days: defaultDays, revoked: false, createdAt: Date.now() };
      }

      if (rec.revoked) {
        return jsonRes({ ok: false, error: 'Codice revocato dall’amministratore.' }, 403);
      }

      if (path === '/trial/activate') {
        if (rec.deviceId && deviceId && rec.deviceId !== deviceId) {
          return jsonRes({ ok: false, error: 'Codice già associato a un altro dispositivo.' }, 403);
        }
        const now = Date.now();
        const days = Math.max(1, Number(rec.days || defaultDays) || defaultDays);
        if (!rec.activatedAt) {
          rec.activatedAt = now;
          rec.expiresAt = now + days * 86400000;
        }
        if (deviceId) rec.deviceId = deviceId;
        await saveTrialRecord(kv, trialCode, rec);
      }

      if (rec.expiresAt && Date.now() > rec.expiresAt) {
        return jsonRes({ ok: false, error: 'Periodo di prova terminato.' }, 403);
      }

      return jsonRes({
        ok: true,
        active: true,
        code: trialCode,
        expiresAt: rec.expiresAt || null,
        serverTime: Date.now(),
      });
    }

    if (request.method === 'POST') {
      if (trialEnabled) {
        const staticCodes = parseCodes(env);
        const rec = trialCode ? await getTrialRecord(kv, trialCode) : null;
        const allowedStatic = trialCode && staticCodes.includes(trialCode) && (!rec || !rec.revoked);
        const allowedKv = rec && !rec.revoked && (!rec.expiresAt || Date.now() <= rec.expiresAt);
        if (!allowedStatic && !allowedKv) {
          return jsonRes({
            error: { code: 'TRIAL_LOCKED', reason: 'trial_expired_or_invalid', message: 'Codice prova non valido o scaduto.' },
            status: { serverTime: Date.now() },
          }, 403);
        }
      }

      const apiKey = String(env.GEMINI_API_KEY || '').trim();
      if (!apiKey) return jsonRes({ error: { message: 'GEMINI_API_KEY non configurata su Cloudflare.' } }, 500);

      const model = (url.searchParams.get('model') || 'gemini-2.5-flash-lite').trim();
      const payload = await request.text();
      const gUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const gRes = await fetch(gUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      const gText = await gRes.text();
      return new Response(gText, {
        status: gRes.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    return jsonRes({ ok: true, service: 'enikastwine-proxy' });
  },
};
