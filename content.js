(() => {
  'use strict';
  if (window.__smtmRecorderLoaded) return;
  window.__smtmRecorderLoaded = true;

  const WRAP_ID = 'smtm-recorder-wrap';
  const STYLE_ID = 'smtm-recorder-style';
  const STORE_KEY = 'smtmRecords';
  const BUTTON_TEXT = 'Record MTM and expiry Profit';
  const LONG_SELECTOR =
    '#app > div > div.sc-GqfZa.uxGsK.sn-page--builder > div > div > div > div.sc-jwbTYE.fvdGbf > div.sc-cZHnwi.hLDrzl.primary-container > div.sc-cxFLnm.bkUgLc > div.sc-cxFLnm.dkdTNw.greeks-table > div.sc-cxFLnm.bfyqGk';
  const ANCHOR_SELECTORS = ['#acr-history', '#acr-open', LONG_SELECTOR];
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

  /* ---------- helpers ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const fmtLocalInput = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const fmtNum = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const fmtExpiry = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  };
  const fmtDT = (ts) => {
    const d = new Date(ts);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  };
  const getSymbol = () => (new URLSearchParams(location.search).get('instrument_symbol') || 'NIFTY').toUpperCase();
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

  /* ---------- storage (chrome.storage.local: not touched by cookie / site-data clearing) ---------- */
  const store = {
    async getAll() {
      const r = await chrome.storage.local.get(STORE_KEY);
      return Array.isArray(r[STORE_KEY]) ? r[STORE_KEY] : [];
    },
    async setAll(arr) {
      await chrome.storage.local.set({ [STORE_KEY]: arr });
    },
  };

  /* ---------- expiry detection from the page ---------- */
  function detectExpiries() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lo = today.getTime() - 864e5;
    const hi = today.getTime() + 400 * 864e5;
    const make = (d, mo, y) => {
      d = +d;
      let year;
      if (y) {
        year = +y;
        if (year < 100) year += 2000;
      } else {
        year = today.getFullYear();
        if (new Date(year, mo, d).getTime() < lo) year++;
      }
      const dt = new Date(year, mo, d);
      if (dt.getMonth() !== mo || dt.getDate() !== d) return null;
      const t = dt.getTime();
      if (t < lo || t > hi) return null;
      return `${year}-${pad(mo + 1)}-${pad(d)}`;
    };
    const scan = (text, out) => {
      const monRe = /\b(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:[\s,'-]*(\d{4}|\d{2})(?![\d:]))?/gi;
      let m;
      while ((m = monRe.exec(text))) {
        const iso = make(m[1], MONTHS[m[2].toLowerCase()], m[3]);
        if (iso) out.push(iso);
      }
      const isoRe = /\b(20\d{2})-(\d{2})-(\d{2})\b/g;
      while ((m = isoRe.exec(text))) {
        const iso = make(m[3], +m[2] - 1, m[1]);
        if (iso) out.push(iso);
      }
    };
    const priority = [];
    try {
      document
        .querySelectorAll('[class*="expiry" i],[id*="expiry" i],[data-testid*="expiry" i],[aria-label*="expiry" i]')
        .forEach((el) => {
          const txt = ((el.value || '') + ' ' + (el.textContent || '')).slice(0, 300);
          scan(txt, priority);
        });
    } catch (e) {}
    const all = [];
    scan(location.href, all);
    try {
      scan((document.body.innerText || '').slice(0, 300000), all);
    } catch (e) {}
    return { priority: [...new Set(priority)], all: [...new Set(all)] };
  }

  /* ---------- styles ---------- */
  const PAGE_CSS = `
#${WRAP_ID}{display:block;width:100%;min-width:0;max-width:100%;contain:inline-size;padding:8px 12px;box-sizing:border-box}
#${WRAP_ID} button{cursor:pointer;font:600 13px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#fff;background:#2563eb;border:0;border-radius:8px;padding:9px 14px}
#${WRAP_ID} button:hover{background:#1d4ed8}
`;
  const MODAL_CSS = `
:host{all:initial}
*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
[hidden]{display:none!important}
.backdrop{position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;z-index:2147483000;padding:16px}
.backdrop.top{z-index:2147483100}
.tablebox{overflow:auto;max-height:220px;border:1px solid #e2e8f0;border-radius:8px}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{padding:6px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid #f1f5f9}
th:first-child,td:first-child{text-align:left}
th{position:sticky;top:0;background:#f8fafc;color:#475569;font-weight:600}
td.pos{color:#15803d}
td.neg{color:#b91c1c}
.del{border:0;background:transparent;color:#b91c1c;cursor:pointer;font-size:16px;line-height:1;padding:0 4px}
.modal{background:#fff;color:#0f172a;border-radius:12px;width:100%;max-width:560px;box-shadow:0 20px 50px rgba(0,0,0,.35);display:flex;flex-direction:column;max-height:calc(100vh - 32px)}
.modal.wide{max-width:920px}
.head{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #e2e8f0;gap:12px}
.head h2{margin:0;font-size:16px;font-weight:600}
.x{border:0;background:transparent;font-size:26px;line-height:1;cursor:pointer;color:#475569;padding:0 4px}
.body{padding:16px 18px;overflow:auto;display:flex;flex-direction:column;gap:12px}
label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;color:#475569}
input,select{font-size:14px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;color:#0f172a;background:#fff;font-weight:400}
input:focus,select:focus{outline:2px solid #2563eb;border-color:#2563eb}
.foot{display:flex;gap:8px;justify-content:flex-end;padding:12px 18px;border-top:1px solid #e2e8f0;flex-wrap:wrap}
.btn{cursor:pointer;font-size:14px;font-weight:600;padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a}
.btn:hover{background:#eef2f7}
.btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.btn.primary:hover{background:#1d4ed8}
.msg{font-size:13px;min-height:18px}
.msg.ok{color:#15803d}
.msg.err{color:#b91c1c}
.info{font-size:13px;color:#475569}
.chartwrap{position:relative}
canvas{width:100%;height:380px;display:block}
.tip{position:absolute;pointer-events:none;background:#0f172a;color:#fff;font-size:12px;line-height:1.5;padding:6px 8px;border-radius:6px;white-space:nowrap;transform:translate(-50%,-110%)}
`;

  /* ---------- modal plumbing ---------- */
  const hosts = { record: null, graph: null };
  function closeRecord() {
    if (hosts.record) { hosts.record.remove(); hosts.record = null; }
  }
  function closeGraph() {
    if (hosts.graph) { hosts.graph._cleanup && hosts.graph._cleanup(); hosts.graph.remove(); hosts.graph = null; }
  }
  function makeHost(id) {
    const host = document.createElement('div');
    host.id = id;
    ['keydown', 'keyup', 'keypress'].forEach((t) =>
      host.addEventListener(t, (e) => {
        if (t === 'keydown' && e.key === 'Escape') {
          if (id.endsWith('graph')) closeGraph(); else closeRecord();
        }
        e.stopPropagation();
      })
    );
    return host;
  }

  /* ---------- records table ---------- */
  function renderTable(wrap, rows, onDelete, opts) {
    opts = opts || {};
    const scope = opts.scope !== undefined ? opts.scope : opts.showExpiry ? '' : ' for this expiry';
    wrap.textContent = '';
    const title = document.createElement('div');
    title.className = 'info';
    title.textContent = rows.length ? `Saved records${scope} (${rows.length})` : `No saved records${scope} yet.`;
    wrap.appendChild(title);
    if (!rows.length) return;
    const box = document.createElement('div');
    box.className = 'tablebox';
    const table = document.createElement('table');
    const thead = table.createTHead().insertRow();
    (opts.showExpiry ? ['Date / time', 'Expiry', 'MTM', 'Expiry profit', 'India VIX', 'NIFTY', ''] : ['Date / time', 'MTM', 'Expiry profit', 'India VIX', 'NIFTY', '']).forEach((h) => {
      const th = document.createElement('th');
      th.textContent = h;
      thead.appendChild(th);
    });
    const tbody = table.createTBody();
    rows.forEach((r) => {
      const tr = tbody.insertRow();
      const cell = (text, cls) => {
        const td = tr.insertCell();
        td.textContent = text;
        if (cls) td.className = cls;
        return td;
      };
      cell(new Date(r.ts).toLocaleString('en-IN'));
      if (opts.showExpiry) cell(fmtExpiry(r.expiry));
      cell(fmtNum(r.mtm), r.mtm >= 0 ? 'pos' : 'neg');
      cell(fmtNum(r.expiryProfit), r.expiryProfit >= 0 ? 'pos' : 'neg');
      cell(Number.isFinite(r.vix) ? fmtNum(r.vix) : '-');
      cell(Number.isFinite(r.nifty) ? fmtNum(r.nifty) : '-');
      const td = tr.insertCell();
      const b = document.createElement('button');
      b.className = 'del';
      b.title = 'Delete record';
      b.setAttribute('aria-label', 'Delete record');
      b.textContent = '\u00d7';
      b.addEventListener('click', () => {
        if (confirm('Delete this record?')) onDelete(r.id);
      });
      td.appendChild(b);
    });
    box.appendChild(table);
    wrap.appendChild(box);
  }

  /* ---------- record modal ---------- */
  async function openRecordModal() {
    closeGraph();
    closeRecord();
    const symbol = getSymbol();
    const host = makeHost('smtm-record-host');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${MODAL_CSS}</style>
<div class="backdrop" id="bd">
  <div class="modal" role="dialog" aria-modal="true" aria-label="${BUTTON_TEXT}">
    <div class="head"><h2>${BUTTON_TEXT} (${symbol})</h2><button class="x" id="x" aria-label="Close">&times;</button></div>
    <div class="body">
      <label>Date &amp; time<input type="datetime-local" step="1" id="dt"></label>
      <label>Expiry date<select id="exp"></select></label>
      <label id="otherWrap" hidden>Other expiry date<input type="date" id="expOther"></label>
      <label>Expiry profit<input type="number" step="any" inputmode="decimal" id="ep" placeholder="e.g. 12500 or -3000"></label>
      <label>MTM<input type="number" step="any" inputmode="decimal" id="mtm" placeholder="e.g. 4200 or -1800"></label>
      <label>India VIX<input type="number" step="any" inputmode="decimal" id="vix" placeholder="e.g. 13.45"></label>
      <label>NIFTY<input type="number" step="any" inputmode="decimal" id="nifty" placeholder="e.g. 25450.35"></label>
      <div class="msg" id="msg" aria-live="polite"></div>
      <div id="tblwrap"></div>
    </div>
    <div class="foot">
      <button class="btn primary" id="save">Save</button>
      <button class="btn" id="graph">Show graph</button>
      <button class="btn" id="close">Close</button>
    </div>
  </div>
</div>`;
    const $ = (id) => root.getElementById(id);
    const dt = $('dt'), exp = $('exp'), otherWrap = $('otherWrap'), expOther = $('expOther');
    const ep = $('ep'), mtm = $('mtm'), vix = $('vix'), nifty = $('nifty'), msg = $('msg');
    const setMsg = (t, cls) => { msg.textContent = t; msg.className = 'msg ' + (cls || ''); };

    dt.value = fmtLocalInput(new Date());
    const fillNifty = () => {
      const v = getPageNifty();
      nifty.value = v === null ? '' : String(v);
    };
    fillNifty();

    let saved = [];
    try { saved = await store.getAll(); } catch (e) {}
    const det = detectExpiries();
    const pageExp = getPageExpiry();
    const savedExp = saved.filter((r) => r.symbol === symbol).map((r) => r.expiry);
    const list = [...new Set([...(pageExp ? [pageExp] : []), ...det.all, ...det.priority, ...savedExp])].sort();
    const todayIso = fmtLocalInput(new Date()).slice(0, 10);
    exp.innerHTML = '';
    list.forEach((iso) => {
      const o = document.createElement('option');
      o.value = iso;
      o.textContent = fmtExpiry(iso);
      exp.appendChild(o);
    });
    const oo = document.createElement('option');
    oo.value = '__other__';
    oo.textContent = 'Other date…';
    exp.appendChild(oo);
    const def = pageExp || det.priority[0] ||list.find((d) => d >= todayIso) || list[list.length - 1] || '__other__';
    exp.value = def;
    const syncOther = () => { otherWrap.hidden = exp.value !== '__other__'; };
    syncOther();

    const resolveExpiry = () => (exp.value === '__other__' ? expOther.value : exp.value);

    const refreshTable = async () => {
      const expiry = resolveExpiry();
      let all = [];
      try { all = await store.getAll(); } catch (e) {}
      const rows = all.filter((r) => r.symbol === symbol && r.expiry === expiry).sort((a, b) => b.ts - a.ts);
      renderTable($('tblwrap'), rows, async (id) => {
        try {
          const cur = await store.getAll();
          await store.setAll(cur.filter((r) => r.id !== id));
        } catch (e) { setMsg('Delete failed: ' + (e && e.message ? e.message : e), 'err'); }
        refreshTable();
      });
    };
    exp.addEventListener('change', () => { syncOther(); refreshTable(); });
    expOther.addEventListener('change', refreshTable);
    refreshTable();

    $('x').addEventListener('click', closeRecord);
    $('close').addEventListener('click', closeRecord);
    $('bd').addEventListener('mousedown', (e) => { if (e.target === $('bd')) closeRecord(); });

    $('save').addEventListener('click', async () => {
      const ts = new Date(dt.value).getTime();
      const expiry = resolveExpiry();
      const vals = [ep.value, mtm.value, vix.value].map((v) => (v.trim() === '' ? NaN : Number(v)));
      if (!Number.isFinite(ts)) return setMsg('Enter a valid date & time.', 'err');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry || '')) return setMsg('Choose an expiry date.', 'err');
      if (!Number.isFinite(vals[0])) return setMsg('Enter expiry profit (a number).', 'err');
      if (!Number.isFinite(vals[1])) return setMsg('Enter MTM (a number).', 'err');
      if (!Number.isFinite(vals[2])) return setMsg('Enter India VIX (a number).', 'err');
      const niftyVal = nifty.value.trim() === '' ? NaN : Number(nifty.value);
      if (!Number.isFinite(niftyVal) || niftyVal <= 0) return setMsg('Enter NIFTY (a number).', 'err');
      try {
        const all = await store.getAll();
        all.push({ id: uid(), ts, symbol, expiry, expiryProfit: vals[0], mtm: vals[1], vix: vals[2], nifty: niftyVal, savedAt: Date.now() });
        await store.setAll(all);
        const n = all.filter((r) => r.symbol === symbol && r.expiry === expiry).length;
        setMsg(`Saved. ${n} record${n === 1 ? '' : 's'} for ${fmtExpiry(expiry)}.`, 'ok');
        ep.value = ''; mtm.value = ''; vix.value = '';
        fillNifty();
        refreshTable();
        dt.value = fmtLocalInput(new Date());
      } catch (e) {
        setMsg('Could not save: ' + (e && e.message ? e.message : e) + ' (reload the page if the extension was just updated).', 'err');
      }
    });

    $('graph').addEventListener('click', () => {
      const expiry = resolveExpiry();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry || '')) return setMsg('Choose an expiry date first.', 'err');
      openGraph(symbol, expiry);
    });

    document.body.appendChild(host);
    hosts.record = host;
    ep.focus();
  }

  /* ---------- graph modal ---------- */
  function niceNum(range, round) {
    const exp = Math.floor(Math.log10(range));
    const f = range / Math.pow(10, exp);
    let nf;
    if (round) nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
    else nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return nf * Math.pow(10, exp);
  }
  function niceTicks(min, max, count) {
    const range = niceNum(max - min, false);
    const step = niceNum(range / (count - 1), true);
    const start = Math.floor(min / step) * step;
    const end = Math.ceil(max / step) * step;
    const out = [];
    for (let v = start; v <= end + step / 2; v += step) out.push(Math.round(v / step) * step);
    return out;
  }

  function drawChart(canvas, tip, pts, hoverIdx, screenOut) {
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = '12px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif';
    screenOut.length = 0;
    if (!pts.length) {
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.fillText('No records saved for this expiry yet.', W / 2, H / 2);
      return;
    }
    const m = { l: 80, r: 24, t: 16, b: 56 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    let xmin = pts[0].ts, xmax = pts[pts.length - 1].ts;
    if (xmin === xmax) { xmin -= 36e5; xmax += 36e5; }
    const ys = pts.map((p) => p.mtm);
    let ymin = Math.min(0, ...ys), ymax = Math.max(0, ...ys);
    if (ymin === ymax) { ymin -= 1; ymax += 1; }
    const yt = niceTicks(ymin, ymax, 6);
    ymin = yt[0]; ymax = yt[yt.length - 1];
    const X = (t) => m.l + ((t - xmin) / (xmax - xmin)) * iw;
    const Y = (v) => m.t + (1 - (v - ymin) / (ymax - ymin)) * ih;

    // grid + y labels
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    yt.forEach((v) => {
      const y = Y(v);
      ctx.strokeStyle = v === 0 ? '#94a3b8' : '#e2e8f0';
      ctx.lineWidth = v === 0 ? 1.5 : 1;
      ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(W - m.r, y); ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.fillText(fmtNum(v), m.l - 8, y);
    });
    // x ticks
    const nx = 5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < nx; i++) {
      const t = xmin + ((xmax - xmin) * i) / (nx - 1);
      const x = X(t);
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, m.t); ctx.lineTo(x, m.t + ih); ctx.stroke();
      const d = new Date(t);
      ctx.fillStyle = '#475569';
      ctx.fillText(d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }), x, m.t + ih + 8);
      ctx.fillText(pad(d.getHours()) + ':' + pad(d.getMinutes()), x, m.t + ih + 22);
    }
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.fillText('Date / time', m.l + iw / 2, H - 16);
    ctx.save();
    ctx.translate(14, m.t + ih / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('MTM', 0, 0);
    ctx.restore();

    // line
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = X(p.ts), y = Y(p.mtm);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      screenOut.push({ x, y, p });
    });
    ctx.stroke();
    // points
    screenOut.forEach((s, i) => {
      ctx.beginPath();
      ctx.arc(s.x, s.y, i === hoverIdx ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = s.p.mtm >= 0 ? '#16a34a' : '#dc2626';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    // tooltip
    if (hoverIdx >= 0 && screenOut[hoverIdx]) {
      const s = screenOut[hoverIdx];
      tip.hidden = false;
      tip.innerHTML = '';
      const lines = [
        new Date(s.p.ts).toLocaleString('en-IN'),
        'MTM: ' + fmtNum(s.p.mtm),
        'Expiry profit: ' + fmtNum(s.p.expiryProfit),
        'India VIX: ' + (Number.isFinite(s.p.vix) ? fmtNum(s.p.vix) : '-'),
        'NIFTY: ' + (Number.isFinite(s.p.nifty) ? fmtNum(s.p.nifty) : '-'),
      ];
      lines.forEach((l, i) => {
        if (i) tip.appendChild(document.createElement('br'));
        tip.appendChild(document.createTextNode(l));
      });
      tip.style.left = Math.min(Math.max(s.x, 90), W - 90) + 'px';
      tip.style.top = s.y + 'px';
    } else {
      tip.hidden = true;
    }
  }

  async function openGraph(symbol, expiry) {
    closeGraph();
    const host = makeHost('smtm-graph-host');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${MODAL_CSS}</style>
<div class="backdrop top" id="bd">
  <div class="modal wide" role="dialog" aria-modal="true" aria-label="MTM graph">
    <div class="head"><h2>MTM vs time - ${symbol} - ${fmtExpiry(expiry)}</h2><button class="x" id="x" aria-label="Close">&times;</button></div>
    <div class="body">
      <div class="info" id="info"></div>
      <div class="chartwrap"><canvas id="cv"></canvas><div class="tip" id="tip" hidden></div></div>
      <div class="msg" id="msg" aria-live="polite"></div>
      <div id="tblwrap"></div>
    </div>
    <div class="foot">
      <button class="btn" id="exp">Export JSON backup</button>
      <button class="btn" id="imp">Import JSON</button>
      <input type="file" id="file" accept="application/json,.json" hidden>
      <button class="btn primary" id="close">Close</button>
    </div>
  </div>
</div>`;
    const $ = (id) => root.getElementById(id);
    const canvas = $('cv'), tip = $('tip'), info = $('info'), msg = $('msg');
    const setMsg = (t, cls) => { msg.textContent = t; msg.className = 'msg ' + (cls || ''); };
    let all = [];
    try { all = await store.getAll(); } catch (e) { setMsg('Could not read saved data: ' + (e && e.message ? e.message : e), 'err'); }
    const getPts = () => all.filter((r) => r.symbol === symbol && r.expiry === expiry).sort((a, b) => a.ts - b.ts);
    const screen = [];
    let hover = -1;
    const redraw = () => {
      const pts = getPts();
      info.textContent = pts.length
        ? `${pts.length} record${pts.length === 1 ? '' : 's'}. Latest MTM: ${fmtNum(pts[pts.length - 1].mtm)}. Hover a point for details.`
        : '';
      drawChart(canvas, tip, pts, hover, screen);
    };

    const refreshTbl = () => {
      renderTable($('tblwrap'), getPts().slice().reverse(), async (id) => {
        try {
          const cur = await store.getAll();
          all = cur.filter((r) => r.id !== id);
          await store.setAll(all);
        } catch (e) { setMsg('Delete failed: ' + (e && e.message ? e.message : e), 'err'); }
        hover = -1;
        redraw();
        refreshTbl();
      });
    };

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      let best = -1, bd = 14 * 14;
      screen.forEach((s, i) => {
        const d = (s.x - mx) ** 2 + (s.y - my) ** 2;
        if (d < bd) { bd = d; best = i; }
      });
      if (best !== hover) { hover = best; redraw(); }
    });
    canvas.addEventListener('mouseleave', () => { hover = -1; redraw(); });

    const onResize = () => redraw();
    window.addEventListener('resize', onResize);
    host._cleanup = () => window.removeEventListener('resize', onResize);

    $('x').addEventListener('click', closeGraph);
    $('close').addEventListener('click', closeGraph);
    $('bd').addEventListener('mousedown', (e) => { if (e.target === $('bd')) closeGraph(); });

    $('exp').addEventListener('click', () => {
      const d = new Date();
      const payload = { app: 'sensibull-mtm-recorder', version: 1, exportedAt: d.toISOString(), records: all };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `sensibull-mtm-records-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      setMsg(`Exported ${all.length} record${all.length === 1 ? '' : 's'}.`, 'ok');
    });

    $('imp').addEventListener('click', () => $('file').click());
    $('file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const arr = Array.isArray(data) ? data : data && Array.isArray(data.records) ? data.records : null;
        if (!arr) throw new Error('No records array found in file.');
        const key = (r) => `${r.symbol}|${r.ts}|${r.expiry}`;
        const cur = await store.getAll();
        const seen = new Map(cur.map((r) => [key(r), r]));
        let added = 0, updated = 0, skipped = 0;
        arr.forEach((r) => {
          const rec = {
            id: typeof r.id === 'string' ? r.id : uid(),
            ts: Number(r.ts),
            symbol: typeof r.symbol === 'string' && r.symbol ? r.symbol.toUpperCase() : 'NIFTY',
            expiry: r.expiry,
            expiryProfit: Number(r.expiryProfit),
            mtm: Number(r.mtm),
            vix: r.vix === null || r.vix === undefined || r.vix === '' ? null : Number(r.vix),
            nifty: Number(r.nifty) > 0 ? Number(r.nifty) : null,
            savedAt: Number(r.savedAt) || Date.now(),
          };
          const valid = Number.isFinite(rec.ts) && /^\d{4}-\d{2}-\d{2}$/.test(rec.expiry || '') &&
            Number.isFinite(rec.expiryProfit) && Number.isFinite(rec.mtm) && (rec.vix === null || Number.isFinite(rec.vix));
          if (!valid) { skipped++; return; }
          const old = seen.get(key(rec));
          if (old) {
            // Existing record: only fill a missing NIFTY, never overwrite anything.
            if (rec.nifty !== null && !(Number(old.nifty) > 0)) { old.nifty = rec.nifty; updated++; }
            else skipped++;
            return;
          }
          seen.set(key(rec), rec);
          cur.push(rec);
          added++;
        });
        await store.setAll(cur);
        all = cur;
        redraw();
        refreshTbl();
        setMsg(`Imported ${added} new record${added === 1 ? '' : 's'}, added NIFTY to ${updated}, skipped ${skipped} (unchanged or invalid).`, 'ok');
      } catch (err) {
        setMsg('Import failed: ' + (err && err.message ? err.message : err), 'err');
      }
    });

    document.body.appendChild(host);
    hosts.graph = host;
    redraw();
    refreshTbl();
    $('close').focus();
  }

  /* ---------- current expiry from the page ----------
     Sensibull's class names are generated and change on every deploy, so nothing
     here depends on them. Order: (1) structural XPath (no classes), (2) stable
     semantic classes (.primary-container / .sn-page--builder) + date-shaped text. */
  const EXPIRY_XPATH = '/html/body/div[1]/div/div[1]/div/div/div/div[2]/div[3]/div[3]/div[1]/div';

  function parseExpiryText(text) {
    if (!text) return null;
    text = String(text).trim().slice(0, 80);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lo = today.getTime() - 864e5;
    const hi = today.getTime() + 400 * 864e5;
    const make = (d, mo, y) => {
      d = +d;
      let year;
      if (y) { year = +y; if (year < 100) year += 2000; }
      else {
        year = today.getFullYear();
        if (new Date(year, mo, d).getTime() < lo) year++;
      }
      const dt = new Date(year, mo, d);
      if (dt.getMonth() !== mo || dt.getDate() !== d) return null;
      const t = dt.getTime();
      if (t < lo || t > hi) return null;
      return `${year}-${pad(mo + 1)}-${pad(d)}`;
    };
    const mons = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
    let m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s-]*(${mons})[a-z]*(?:[\\s,'-]*(\\d{4}|\\d{2})(?![\\d:]))?`, 'i').exec(text);
    if (m) { const r = make(m[1], MONTHS[m[2].toLowerCase()], m[3]); if (r) return r; }
    m = new RegExp(`\\b(${mons})[a-z]*[\\s-]*(\\d{1,2})(?:st|nd|rd|th)?(?:[\\s,'-]+(\\d{4}|\\d{2})(?![\\d:]))?`, 'i').exec(text);
    if (m) { const r = make(m[2], MONTHS[m[1].toLowerCase()], m[3]); if (r) return r; }
    m = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
    if (m) return make(m[3], +m[2] - 1, m[1]);
    return null;
  }

  function getPageExpiry() {
    try {
      const n = document.evaluate(EXPIRY_XPATH, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
      if (n && !n.closest('#' + WRAP_ID)) {
        const r = parseExpiryText(n.textContent);
        if (r) return r;
      }
    } catch (e) {}
    try {
      const roots = [document.querySelector('.primary-container'), document.querySelector('.sn-page--builder')].filter(Boolean);
      for (const root of roots) {
        const els = root.querySelectorAll('p, span, div, button');
        for (const el of els) {
          if (el.children.length) continue;
          if (el.closest('#' + WRAP_ID)) continue;
          const t = (el.textContent || '').trim();
          if (!t || t.length > 30) continue;
          const r = parseExpiryText(t);
          if (r) return r;
        }
      }
    } catch (e) {}
    return null;
  }

  /* ---------- NIFTY spot from the page ----------
     XPath of the NIFTY spot element. If it stops matching, the NIFTY
     field stays blank and is typed by hand (no guessing). */
  const NIFTY_XPATH = '/html/body/div[1]/div/div[1]/div/div/div/div[1]/div[1]/div/div/div/div/div[1]/span[2]';

  function getPageNifty() {
    if (!NIFTY_XPATH || getSymbol() !== 'NIFTY') return null;
    try {
      const n = document.evaluate(NIFTY_XPATH, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
      const m = n && /\d{1,2},?\d{3}(?:\.\d+)?/.exec(n.textContent || '');
      const v = m ? Number(m[0].replace(/,/g, '')) : NaN;
      return v > 10000 && v < 100000 ? v : null;
    } catch (e) {
      return null;
    }
  }

  /* ---------- main-page records table ---------- */
  const currentKey = () => getSymbol() + '|' + (getPageExpiry() || '');
  async function renderPageTable() {
    const wrap = document.getElementById(WRAP_ID);
    if (!wrap) return;
    const host = wrap.querySelector('#smtm-page-table');
    if (!host || !host.shadowRoot) return;
    const symbol = getSymbol();
    const expiry = getPageExpiry();
    wrap.dataset.key = symbol + '|' + (expiry || '');
    let all = [];
    try { all = await store.getAll(); } catch (e) { return; }
    let rows = all.filter((r) => r.symbol === symbol);
    if (expiry) rows = rows.filter((r) => r.expiry === expiry);
    rows.sort((a, b) => b.ts - a.ts);
    const box = host.shadowRoot.getElementById('box');
    renderTable(box, rows, async (id) => {
      try {
        const cur = await store.getAll();
        await store.setAll(cur.filter((r) => r.id !== id));
      } catch (e) {}
      renderPageTable();
    }, expiry
      ? { showExpiry: false, scope: ` for ${fmtExpiry(expiry)}` }
      : { showExpiry: true, scope: ' (current expiry not detected on page, showing all expiries)' });
  }
  try {
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch[STORE_KEY]) renderPageTable();
    });
  } catch (e) {}

  /* ---------- NIFTY / India VIX range lines ----------
     Line start = lowest value seen, line end = highest. Uses only the saved
     records of the expiry currently selected on the page. */
  const RANGE_XPATH = '/html/body/div[1]/div/div[1]/div/div/div/div[2]/div[1]/div[2]';
  const RANGE_ID = 'smtm-range';
  const RANGE_CSS = `
:host{font:12px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
*{box-sizing:border-box}
.row{padding:4px 8px;min-width:0;overflow-wrap:anywhere}
.head,.ends{display:flex;flex-wrap:wrap;gap:2px 10px}
.ends{justify-content:space-between;opacity:.7}
.name{font-weight:700}
.open{color:#d97706;font-weight:600}
.cur{color:#2563eb;font-weight:600}
.plot{position:relative;height:16px;margin:0 6px}
.track{position:absolute;left:0;right:0;top:6px;height:4px;border-radius:2px;background:#94a3b8}
.dot{position:absolute;top:2px;width:12px;height:12px;margin-left:-6px;border-radius:50%}
.dot.open{background:#fff;border:3px solid #d97706}
.dot.cur{background:#2563eb;border:2px solid #fff}
`;

  let rangeRecords = null;
  async function loadRangeRecords() {
    try { rangeRecords = await store.getAll(); } catch (e) { return; }
    renderRange();
  }

  function rangeStats(records, field, live) {
    const pts = records.filter((r) => Number.isFinite(r[field])).sort((a, b) => a.ts - b.ts);
    if (!pts.length) return null;
    const last = pts[pts.length - 1][field];
    const current = live === null ? last : live;
    const values = pts.map((r) => r[field]).concat(current);
    return { min: Math.min(...values), max: Math.max(...values), open: pts[0][field], current, isLive: live !== null };
  }

  function rangeRow(name, st) {
    if (!st) return `<div class="row"><span class="name">${name}</span><span>No saved values for this expiry yet.</span></div>`;
    const pos = (v) => (st.max === st.min ? 50 : ((v - st.min) / (st.max - st.min)) * 100);
    const label = st.isLive ? 'Current' : 'Last';
    const dot = (cls, text, v) => `<span class="dot ${cls}" style="left:${pos(v).toFixed(2)}%" title="${text} ${fmtNum(v)}"></span>`;
    return `<div class="row">
<div class="head"><span class="name">${name}</span><span class="open">\u25CB Open ${fmtNum(st.open)}</span><span class="cur">\u25CF ${label} ${fmtNum(st.current)}</span></div>
<div class="plot"><div class="track"></div>${dot('open', 'Open', st.open)}${dot('cur', label, st.current)}</div>
<div class="ends"><span>Min ${fmtNum(st.min)}</span><span>Max ${fmtNum(st.max)}</span></div></div>`;
  }

  function renderRange() {
    const host = document.getElementById(RANGE_ID);
    if (!host || !host.shadowRoot || !rangeRecords) return;
    const symbol = getSymbol();
    const expiry = getPageExpiry();
    const records = rangeRecords.filter((r) => r.symbol === symbol && r.expiry === expiry);
    const html = expiry
      ? `<div class="row">Expiry: ${fmtExpiry(expiry)}</div>` +
        rangeRow('NIFTY', rangeStats(records, 'nifty', getPageNifty())) +
        rangeRow('India VIX', rangeStats(records, 'vix', null))
      : '<div class="row">Expiry not detected on the page.</div>';
    const box = host.shadowRoot.getElementById('rows');
    if (host._html !== html) { host._html = html; box.innerHTML = html; }
  }

  function ensureRange() {
    let host = document.getElementById(RANGE_ID);
    let target = null;
    if (location.pathname.startsWith('/option-strategy-builder')) {
      try {
        target = document.evaluate(RANGE_XPATH, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
      } catch (e) {}
    }
    if (!target) {
      if (host) host.remove();
      return;
    }
    if (!host) {
      // custom tag: does not shift the div[n] positions used by the XPaths
      host = document.createElement('smtm-range');
      host.id = RANGE_ID;
      // contain:inline-size = our content can never widen the column
      host.style.cssText = 'display:block;width:100%;min-width:0;max-width:100%;contain:inline-size;box-sizing:border-box;align-self:stretch;grid-column:1/-1;overflow:hidden';
      host.attachShadow({ mode: 'open' }).innerHTML = `<style>${RANGE_CSS}</style><div id="rows"></div>`;
    }
    // Page styles are never changed. If the box places children side by side,
    // go after it (or after an ancestor) where elements stack vertically.
    const stacks = (el) => {
      const cs = getComputedStyle(el);
      if (cs.display.includes('flex')) return cs.flexDirection.startsWith('column');
      return !cs.display.includes('grid');
    };
    if (stacks(target)) {
      if (host.parentElement !== target) target.appendChild(host);
    } else {
      let node = target;
      while (node.parentElement && node.parentElement !== document.body && !stacks(node.parentElement)) node = node.parentElement;
      const placed = host.parentElement === node.parentElement && node.compareDocumentPosition(host) & Node.DOCUMENT_POSITION_FOLLOWING;
      if (!placed) node.insertAdjacentElement('afterend', host);
    }
    renderRange();
  }

  try {
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch[STORE_KEY]) loadRangeRecords();
    });
  } catch (e) {}
  loadRangeRecords();

  /* ---------- button injection ---------- */
  function findAnchor() {
    for (const s of ANCHOR_SELECTORS) {
      try {
        const el = document.querySelector(s);
        if (el) return el;
      } catch (e) {}
    }
    return null;
  }

  function ensureButton() {
    ensureRange();
    let wrap = document.getElementById(WRAP_ID);
    if (!location.pathname.startsWith('/option-strategy-builder')) {
      if (wrap) wrap.remove();
      return;
    }
    const anchor = findAnchor();
    if (!anchor) {
      if (wrap) wrap.remove();
      return;
    }
    if (wrap && anchor.nextElementSibling === wrap) {
      if (wrap.dataset.key !== currentKey()) renderPageTable();
      return;
    }
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = PAGE_CSS;
      document.head.appendChild(st);
    }
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = WRAP_ID;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = BUTTON_TEXT;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openRecordModal();
      });
      wrap.appendChild(btn);
      const th = document.createElement('div');
      th.id = 'smtm-page-table';
      th.style.cssText = 'display:block;margin-top:10px';
      const sr = th.attachShadow({ mode: 'open' });
      sr.innerHTML = `<style>${MODAL_CSS}:host{display:block}.tablebox{max-height:300px;background:#fff;color:#0f172a}.info{margin-bottom:6px;color:#475569}</style><div id="box"></div>`;
      wrap.appendChild(th);
      renderPageTable();
    }
    anchor.insertAdjacentElement('afterend', wrap);
    if (wrap.dataset.key !== currentKey()) renderPageTable();
  }

  let timer = null;
  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; ensureButton(); }, 150);
  };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(ensureButton, 1500);
  ensureButton();
})();
