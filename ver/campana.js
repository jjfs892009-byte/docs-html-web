// ============================================================================
// Campaña de SMS: el celular del vendedor manda los mensajes con sus propios
// chips (rota entre las 2 SIM), con retardo entre envíos y checker de entrega.
// Solo para el dueño. No lleva imágenes (el SMS es solo texto).
// ============================================================================
const Campana = (() => {
  const AND = () => window.Android;
  const TOK = () => (window.CFG && CFG.token) || '';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc2 = (s) => (window.esc ? esc(s) : String(s == null ? '' : s));

  const DEF_LINK = 'https://jjfs892009-byte.github.io/docs-html-web/tienda/';
  const DEF_WA = 'https://wa.me/50588449696';
  const st = {
    rows: [],        // { mid, full, local, name, status }
    msg: '¡Hola {nombre}! 👋 Streaming Nicaragua tiene nuevas ofertas.\n\nMira los combos y precios aquí:\n{enlace}\n\nEscríbenos directo por WhatsApp 👇\n{whatsapp}',
    enlace: DEF_LINK,
    whatsapp: DEF_WA,
    cc: '505',
    delay: 65,
    sims: [],        // [{id,label,slot}]
    useSims: [],     // ids elegidos
    simIdx: 0,
    running: false, paused: false, stopFlag: false,
    L: null,
  };

  // --- detectar solo los números (descarta letras y texto de más) --------------
  function parse(raw, cc) {
    cc = String(cc || '505').replace(/\D/g, '') || '505';
    const seen = new Set();
    const out = [];
    let re;
    try {
      re = new RegExp('(?<!\\d)(?:\\+?' + cc + '[\\s-]?)?([5-8]\\d{3})[\\s-]?(\\d{4})(?!\\d)', 'g');
    } catch (e) {
      // por si el WebView no soporta lookbehind
      re = new RegExp('(?:\\+?' + cc + '[\\s-]?)?([5-8]\\d{3})[\\s-]?(\\d{4})', 'g');
    }
    let m;
    while ((m = re.exec(raw)) !== null) {
      const local = m[1] + m[2];
      const full = cc + local;
      if (!seen.has(full)) { seen.add(full); out.push({ local, full }); }
    }
    return out;
  }

  function render(tpl, r) {
    return String(tpl || '')
      .replace(/\{nombre\}/gi, (r && r.name) || '')
      .replace(/\{enlace\}/gi, st.enlace || '')
      .replace(/\{whatsapp\}/gi, st.whatsapp || '')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  // --- permisos ----------------------------------------------------------------
  function perms() {
    try { return JSON.parse(AND().smsPerms(TOK())); } catch (e) { return { sms: false, phone: false }; }
  }
  function loadSims() {
    try { st.sims = JSON.parse(AND().smsSims(TOK())) || []; } catch (e) { st.sims = []; }
    st.useSims = st.sims.map((s) => s.id);
  }

  // --- UI ----------------------------------------------------------------------
  function open() {
    if (!window.Android || !AND().sendSmsVia) {
      if (window.snack) snack('Esta función solo trabaja en la app del celular (actualiza a la última versión).', 5000);
      return;
    }
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>Campaña de SMS</h2></div>
      <div class="full-body" style="padding:0 16px 40px">
        <div class="camp-perm" style="display:none;background:#5b1d1d;color:#fff;border-radius:12px;padding:12px;margin:12px 0">
          Android necesita permiso para mandar SMS y leer tus chips.
          <button class="btn-filled camp-ask" style="margin-top:8px">Dar permiso</button>
        </div>

        <p style="color:var(--on-2);font-size:13px;margin:12px 0 4px">El celular manda los SMS con <b>tus propios chips</b>. Es solo texto (sin imágenes). Mantén la app abierta mientras envía.</p>

        <div style="display:flex;gap:8px;align-items:flex-end;margin-top:10px">
          <label style="flex:none">País<br><input class="camp-cc inp" value="505" inputmode="numeric" style="width:70px"></label>
          <div style="flex:1;color:var(--on-2);font-size:12px">Por defecto Nicaragua (505). Detecta números de 8 dígitos y descarta el resto del texto.</div>
        </div>

        <label style="display:block;margin-top:10px">Pega aquí tu lista (con el texto que sea)
          <textarea class="camp-nums inp" rows="5" placeholder="Pega nombres y números, como estén…" style="width:100%;resize:vertical"></textarea>
        </label>
        <button class="btn-tonal camp-detect" style="margin-top:6px">Detectar números</button>
        <div class="camp-count" style="margin:8px 0;font-weight:600"></div>

        <label style="display:block;margin-top:6px">Mensaje <small style="color:var(--on-2)">(puedes usar {nombre})</small>
          <textarea class="camp-msg inp" rows="4" style="width:100%;resize:vertical">${esc2(st.msg)}</textarea>
        </label>
        <div class="camp-chars" style="font-size:12px;color:var(--on-2);margin:4px 0"></div>

        <label style="display:block;margin-top:6px">Enlace de ofertas (tu tienda)
          <input class="camp-link inp" value="${esc2(st.enlace)}" style="width:100%"></label>
        <label style="display:block;margin-top:6px">WhatsApp directo (wa.link o wa.me)
          <input class="camp-wa inp" value="${esc2(st.whatsapp)}" style="width:100%"></label>
        <div style="font-size:12px;color:var(--on-2);margin-top:4px">En el mensaje usa <b>{enlace}</b> para la tienda, <b>{whatsapp}</b> para el WhatsApp y <b>{nombre}</b> para el nombre.</div>

        <div class="camp-sims" style="margin:10px 0"></div>

        <div style="display:flex;gap:8px;align-items:flex-end;margin-top:4px">
          <label style="flex:none">Retardo (seg)<br><input class="camp-delay inp" value="65" inputmode="numeric" style="width:80px"></label>
          <div class="camp-eta" style="flex:1;color:var(--on-2);font-size:12px"></div>
        </div>

        <div style="display:flex;gap:8px;margin-top:14px">
          <button class="btn-filled camp-start" style="flex:1">Iniciar envío</button>
          <button class="btn-tonal camp-pause" style="display:none">Pausar</button>
          <button class="btn-text danger camp-stop" style="display:none">Detener</button>
        </div>

        <div class="camp-prog" style="margin-top:12px;display:none">
          <div class="camp-bar" style="height:8px;border-radius:6px;background:var(--line);overflow:hidden"><div class="camp-fill" style="height:100%;width:0;background:var(--primary);transition:width .2s"></div></div>
          <div class="camp-stats" style="display:flex;gap:12px;flex-wrap:wrap;margin-top:8px;font-size:13px"></div>
          <button class="btn-tonal camp-retry" style="display:none;margin-top:8px">Reintentar los que fallaron</button>
        </div>

        <div class="camp-list" style="margin-top:12px"></div>
      </div></div>`);

    st.L = pushLayer(node);
    const $n = (s) => $(s, node);
    $n('.full-top .icon-btn').addEventListener('click', () => {
      if (st.running) { if (!confirm('Hay una campaña enviando. ¿Salir y detenerla?')) return; stop(); }
      try { AND().keepAwake(TOK(), false); } catch (e) {}
      st.L.close();
    });

    const permBox = $n('.camp-perm');
    const refreshPerms = () => {
      const p = perms();
      permBox.style.display = p.sms ? 'none' : 'block';
      if (p.phone) loadSims();
      drawSims();
    };
    $n('.camp-ask').addEventListener('click', () => { try { AND().smsAskPerms(TOK()); } catch (e) {} });

    const countBox = $n('.camp-count');
    const listBox = $n('.camp-list');
    const detect = () => {
      const cc = $n('.camp-cc').value;
      const raw = $n('.camp-nums').value;
      const nums = parse(raw, cc);
      st.cc = String(cc || '505').replace(/\D/g, '') || '505';
      st.rows = nums.map((x, i) => ({ mid: 'sms' + Date.now() + '_' + i, full: x.full, local: x.local, name: '', status: 'pend' }));
      st.simIdx = 0;
      countBox.textContent = st.rows.length ? `✅ ${st.rows.length} números detectados` : '⚠️ No encontré números válidos';
      drawList();
      updateEta();
    };
    $n('.camp-detect').addEventListener('click', detect);

    const msgBox = $n('.camp-msg');
    const linkBox = $n('.camp-link');
    const waBox = $n('.camp-wa');
    const charsBox = $n('.camp-chars');
    const updChars = () => {
      st.msg = msgBox.value;
      const n = render(msgBox.value, { name: 'Nombre' }).length;
      const parts = n <= 160 ? 1 : Math.ceil(n / 153);
      charsBox.textContent = `≈ ${n} caracteres (ya con el enlace)` + (parts > 1 ? ` · ${parts} SMS por mensaje` : '');
    };
    msgBox.addEventListener('input', updChars);
    linkBox.addEventListener('input', () => { st.enlace = linkBox.value.trim(); updChars(); });
    waBox.addEventListener('input', () => { st.whatsapp = waBox.value.trim(); updChars(); });
    updChars();

    const delayBox = $n('.camp-delay');
    const etaBox = $n('.camp-eta');
    const updateEta = () => {
      const d = Math.max(5, parseInt(delayBox.value, 10) || 65);
      const n = st.rows.length;
      const simN = Math.max(1, st.useSims.length || 1);
      const totalMin = Math.round((n * d) / 60);
      etaBox.innerHTML = n
        ? `≈ ${totalMin} min en total. Con ${simN} chip(s), cada chip manda cada <b>${d * simN}s</b>.`
        : 'Primero detecta los números.';
    };
    delayBox.addEventListener('input', () => { st.delay = Math.max(5, parseInt(delayBox.value, 10) || 65); updateEta(); });

    const simsBox = $n('.camp-sims');
    function drawSims() {
      if (!st.sims.length) { simsBox.innerHTML = `<div style="color:var(--on-2);font-size:12px">Chips: se usará el predeterminado. (Da el permiso para rotar entre los 2 chips.)</div>`; st.useSims = [-1]; updateEta(); return; }
      simsBox.innerHTML = `<div style="font-size:13px;margin-bottom:4px">Chips para rotar:</div>` + st.sims.map((s) =>
        `<label style="display:inline-flex;align-items:center;gap:6px;margin:0 12px 6px 0"><input type="checkbox" class="camp-sim" data-id="${s.id}" ${st.useSims.indexOf(s.id) >= 0 ? 'checked' : ''}> ${esc2(s.label)} (SIM ${s.slot})</label>`
      ).join('');
      $$('.camp-sim', simsBox).forEach((c) => c.addEventListener('change', () => {
        st.useSims = $$('.camp-sim', simsBox).filter((x) => x.checked).map((x) => parseInt(x.dataset.id, 10));
        if (!st.useSims.length) st.useSims = [-1];
        updateEta();
      }));
      updateEta();
    }

    function drawList() {
      listBox.innerHTML = st.rows.map((r) =>
        `<div class="camp-row" id="camp-row-${r.mid}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-bottom:1px solid var(--line);font-size:13px">
          <span>${esc2(st.cc)} ${esc2(r.local)}</span><span class="st">${dot(r.status)}</span></div>`
      ).join('');
    }
    function dot(s) {
      if (s === 'delivered') return '✅ entregado';
      if (s === 'sent') return '📤 enviado';
      if (s === 'sending') return '⏳ enviando…';
      if (s === 'queued') return '📨 en cola';
      if (s === 'error') return '❌ falló';
      return '• pendiente';
    }
    Campana._updateRow = (r) => { const e = $(`#camp-row-${r.mid} .st`, node); if (e) e.innerHTML = dot(r.status); };

    const progBox = $n('.camp-prog');
    const fill = $n('.camp-fill');
    const statsBox = $n('.camp-stats');
    Campana._progress = () => {
      const n = st.rows.length || 1;
      const done = st.rows.filter((r) => r.status !== 'pend' && r.status !== 'sending').length;
      fill.style.width = Math.round((done / n) * 100) + '%';
      const c = (f) => st.rows.filter(f).length;
      statsBox.innerHTML =
        `<span>📨 ${c((r) => r.status === 'sent' || r.status === 'queued' || r.status === 'delivered')} enviados</span>` +
        `<span>✅ ${c((r) => r.status === 'delivered')} entregados</span>` +
        `<span>❌ ${c((r) => r.status === 'error')} fallaron</span>` +
        `<span>• ${c((r) => r.status === 'pend')} pendientes</span>`;
    };

    const startBtn = $n('.camp-start'), pauseBtn = $n('.camp-pause'), stopBtn = $n('.camp-stop'), retryBtn = $n('.camp-retry');
    startBtn.addEventListener('click', async () => {
      if (!st.rows.length) { snack('Primero pega la lista y toca «Detectar números».'); return; }
      const p = perms();
      if (!p.sms) { snack('Da el permiso de SMS para enviar.'); try { AND().smsAskPerms(TOK()); } catch (e) {} return; }
      st.msg = msgBox.value; st.delay = Math.max(5, parseInt(delayBox.value, 10) || 65);
      progBox.style.display = 'block';
      startBtn.style.display = 'none'; pauseBtn.style.display = ''; stopBtn.style.display = '';
      retryBtn.style.display = 'none';
      await runCampaign();
      startBtn.style.display = ''; pauseBtn.style.display = 'none'; stopBtn.style.display = 'none';
      startBtn.textContent = 'Reanudar';
      if (st.rows.some((r) => r.status === 'error')) retryBtn.style.display = '';
    });
    pauseBtn.addEventListener('click', () => {
      st.paused = !st.paused;
      pauseBtn.textContent = st.paused ? 'Seguir' : 'Pausar';
    });
    stopBtn.addEventListener('click', () => { stop(); });
    retryBtn.addEventListener('click', () => {
      st.rows.forEach((r) => { if (r.status === 'error') r.status = 'pend'; });
      drawList(); Campana._progress(); startBtn.click();
    });

    refreshPerms();
    Campana._refreshPerms = refreshPerms;
  }

  async function runCampaign() {
    st.running = true; st.stopFlag = false; st.paused = false;
    try { AND().keepAwake(TOK(), true); } catch (e) {}
    const sims = (st.useSims && st.useSims.length) ? st.useSims : [-1];
    for (let i = 0; i < st.rows.length; i++) {
      if (st.stopFlag) break;
      while (st.paused && !st.stopFlag) await sleep(400);
      if (st.stopFlag) break;
      const r = st.rows[i];
      if (r.status === 'sent' || r.status === 'queued' || r.status === 'delivered') continue;
      const subId = sims[st.simIdx % sims.length]; st.simIdx++;
      const text = render(st.msg, r);
      r.status = 'sending'; if (Campana._updateRow) Campana._updateRow(r);
      let ok = false;
      try { ok = AND().sendSmsVia(TOK(), r.mid, subId, r.full, text); } catch (e) { ok = false; }
      if (!ok) r.status = 'error';
      else if (r.status === 'sending') r.status = 'queued';
      if (Campana._updateRow) Campana._updateRow(r);
      if (Campana._progress) Campana._progress();
      const more = st.rows.slice(i + 1).some((x) => x.status === 'pend');
      if (more && !st.stopFlag) await sleep(st.delay * 1000);
    }
    st.running = false;
    try { AND().keepAwake(TOK(), false); } catch (e) {}
    if (Campana._progress) Campana._progress();
  }

  function stop() { st.stopFlag = true; st.paused = false; }

  // callbacks desde Android
  window.hdSmsResult = (mid, status) => {
    const r = st.rows.find((x) => x.mid === mid);
    if (!r) return;
    if (status === 'delivered') r.status = 'delivered';
    else if (status === 'error') r.status = 'error';
    else if (status === 'sent' && r.status !== 'delivered') r.status = 'sent';
    if (Campana._updateRow) Campana._updateRow(r);
    if (Campana._progress) Campana._progress();
  };
  window.hdSmsPerms = (ok) => {
    if (Campana._refreshPerms) Campana._refreshPerms();
    if (window.snack) snack(ok ? 'Permiso concedido.' : 'Sin permiso no se pueden mandar los SMS.', 3500);
  };

  return { open, _updateRow: null, _progress: null, _refreshPerms: null };
})();
