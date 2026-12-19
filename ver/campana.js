// ============================================================================
// Campaña de SMS (servidor): la campaña vive en el servidor, así sobrevive a
// las actualizaciones y VARIOS celulares pueden ayudar (cada uno toma su parte
// sin duplicar). El dueño autoriza qué celulares participan. Botones: borrar,
// parar y continuar (por defecto sigue enviando). Solo texto, con checker.
// ============================================================================
const Campana = (() => {
  const AND = () => window.Android;
  const TOK = () => (typeof CFG !== 'undefined' && CFG.token) || '';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc2 = (s) => (typeof esc !== 'undefined' ? esc(s) : String(s == null ? '' : s));
  const DEF_LINK = 'https://jjfs892009-byte.github.io/docs-html-web/tienda/';
  const DEF_WA = 'https://wa.me/50588449696';
  const MAX_NUMS = 10000;        // máximo de números por campaña
  const KEY_LISTA = 'hd_sms_lista';   // lista pegada (se guarda en el celular)
  const KEY_CONF = 'hd_sms_conf';     // mensaje, enlace, WhatsApp, retardo

  function devId() {
    let d = '';
    try { d = store.get('hd_sms_dev', ''); } catch (e) {}
    if (!d) { d = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36); try { store.set('hd_sms_dev', d); } catch (e) {} }
    return d;
  }
  function devLabel() {
    try { var m = navigator.userAgent.match(/Android[^;]*;\s*([^)]+?)(?:\sBuild|\))/); return (m && m[1]) ? m[1].trim().slice(0, 40) : 'Celular'; } catch (e) { return 'Celular'; }
  }

  const st = {
    campaign: null, targets: [], sims: [], useSims: [], simIdx: 0,
    devices: [], running: false, pollT: 0,
    msg: '¡Hola {nombre}! 👋 Streaming Nicaragua tiene nuevas ofertas.\n\nMira los combos y precios aquí:\n{enlace}\n\nEscríbenos por WhatsApp 👇\n{whatsapp}',
    enlace: DEF_LINK, whatsapp: DEF_WA, cc: '505', delay: 65, L: null,
    raw: '', parsed: [], view: '', creating: false,
    exclActive: true, cooldown: 1, exclSet: null, sentRows: null,
  };
  const last8 = (s) => String(s || '').replace(/\D/g, '').slice(-8);
  function saveLista() { try { store.set(KEY_LISTA, { raw: String(st.raw || '').slice(0, 400000), cc: st.cc }); } catch (e) {} }
  function loadLista() { try { const v = store.get(KEY_LISTA, null); if (v && typeof v.raw === 'string') { st.raw = v.raw; if (v.cc) st.cc = v.cc; } } catch (e) {} }
  function saveConf() { try { store.set(KEY_CONF, { msg: st.msg, enlace: st.enlace, whatsapp: st.whatsapp, delay: st.delay, cc: st.cc, exclActive: st.exclActive, cooldown: st.cooldown }); } catch (e) {} }
  function loadConf() {
    try { const v = store.get(KEY_CONF, null); if (!v) return;
      if (v.msg) st.msg = v.msg; if (v.enlace) st.enlace = v.enlace; if (v.whatsapp) st.whatsapp = v.whatsapp;
      if (v.delay) st.delay = v.delay; if (v.cc) st.cc = v.cc;
      if (typeof v.exclActive === 'boolean') st.exclActive = v.exclActive;
      if (typeof v.cooldown === 'number') st.cooldown = v.cooldown; } catch (e) {}
  }
  // Carga los teléfonos de clientes activos y los números ya enviados (para los filtros)
  async function loadFilters() {
    try {
      const sh = await db.select('hd_shares', 'select=phone,expires_at,revoked_at&limit=100000') || [];
      const now = Date.now(); const set = new Set();
      for (const s of sh) {
        if (!s.phone || s.revoked_at) continue;
        if (s.expires_at && Date.parse(s.expires_at) <= now) continue;
        const n = last8(s.phone); if (n.length === 8) set.add(n);
      }
      st.exclSet = set;
    } catch (e) { st.exclSet = st.exclSet || new Set(); }
    try {
      const tg = await db.select('hd_sms_targets', 'select=number,created_at&status=in.(sent,delivered)&order=created_at.desc&limit=50000') || [];
      st.sentRows = tg.map((r) => ({ n: last8(r.number), t: Date.parse(r.created_at) || 0 })).filter((r) => r.n.length === 8);
    } catch (e) { st.sentRows = st.sentRows || []; }
  }
  // Aplica los filtros a una lista de números; devuelve los que quedan y cuántos se quitaron
  function applyFilters(nums) {
    const act = (st.exclActive && st.exclSet) ? st.exclSet : null;
    let sent = null;
    if (st.cooldown > 0 && st.sentRows) {
      const cut = Date.now() - st.cooldown * 30 * 864e5; sent = new Set();
      for (const r of st.sentRows) if (r.t > cut) sent.add(r.n);
    }
    const keep = []; let nClient = 0, nRepeat = 0;
    for (const full of nums) {
      const n = last8(full);
      if (act && act.has(n)) { nClient++; continue; }
      if (sent && sent.has(n)) { nRepeat++; continue; }
      keep.push(full);
    }
    return { keep, nClient, nRepeat };
  }

  function parse(raw, cc) {
    cc = String(cc || '505').replace(/\D/g, '') || '505';
    const seen = new Set(); const out = []; let re;
    try { re = new RegExp('(?<!\\d)(?:\\+?' + cc + '[\\s-]?)?([5-8]\\d{3})[\\s-]?(\\d{4})(?!\\d)', 'g'); }
    catch (e) { re = new RegExp('(?:\\+?' + cc + '[\\s-]?)?([5-8]\\d{3})[\\s-]?(\\d{4})', 'g'); }
    let m;
    while ((m = re.exec(raw)) !== null) { const full = cc + m[1] + m[2]; if (!seen.has(full)) { seen.add(full); out.push(full); } }
    return out;
  }
  function render(tpl, name) {
    return String(tpl || '')
      .replace(/\{nombre\}/gi, name || '')
      .replace(/\{enlace\}/gi, st.enlace || '')
      .replace(/\{whatsapp\}/gi, st.whatsapp || '')
      .replace(/[ \t]{2,}/g, ' ').replace(/ +([!,.?¡¿])/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
  }
  function perms() { try { return JSON.parse(AND().smsPerms(TOK())); } catch (e) { return { sms: false, phone: false }; } }
  function loadSims() { try { st.sims = JSON.parse(AND().smsSims(TOK())) || []; } catch (e) { st.sims = []; } st.useSims = st.sims.map((s) => s.id); }

  async function register() { try { st.devices = await db.rpc('hd_sms_register', { p_device: devId(), p_label: devLabel() }) || []; } catch (e) { st.devices = []; } }
  async function loadCampaign() {
    try { const r = await db.select('hd_sms_campaigns', 'select=*&order=created_at.desc&limit=1'); st.campaign = (r && r[0]) || null; }
    catch (e) { st.campaign = null; }
    if (st.campaign) { st.msg = st.campaign.message || st.msg; st.enlace = st.campaign.enlace || st.enlace; st.whatsapp = st.campaign.whatsapp || st.whatsapp; st.cc = st.campaign.cc || st.cc; st.delay = st.campaign.delay || st.delay; }
    loadConf();
  }
  async function reloadCampaign() {
    if (!st.campaign) return null;
    try { const r = await db.select('hd_sms_campaigns', `id=eq.${st.campaign.id}&select=*`); st.campaign = (r && r[0]) || st.campaign; } catch (e) {}
    return st.campaign;
  }
  async function loadTargets() {
    if (!st.campaign) { st.targets = []; return; }
    const all = []; const PAGE = 1000;
    try {
      for (let off = 0; off < MAX_NUMS + PAGE; off += PAGE) {
        const r = await db.select('hd_sms_targets', `campaign_id=eq.${st.campaign.id}&select=id,number,name,status&order=created_at,id&limit=${PAGE}&offset=${off}`) || [];
        all.push(...r);
        if (r.length < PAGE) break;
      }
      st.targets = all;
    } catch (e) { if (!st.targets.length) st.targets = all; }
  }
  const count = (f) => st.targets.filter(f).length;
  const nPend = () => count((t) => t.status === 'pend');

  // -------------------------------------------------------------- envío
  async function sendOne(t, subId) {
    const text = render(st.msg, t.name);
    let ok = false;
    try { ok = AND().sendSmsVia(TOK(), String(t.id), subId, t.number, text); } catch (e) { ok = false; }
    const s = ok ? 'sent' : 'error';
    try { await db.update('hd_sms_targets', `id=eq.${t.id}`, { status: s }); } catch (e) {}
    const lt = st.targets.find((x) => String(x.id) === String(t.id)); if (lt) lt.status = s;
    refreshUI();
  }
  function thisDevToken() { const d = devId(); const v = st.devices.find((x) => x.device_id === d); return v ? (v.token || '') : ''; }
  // El envío real lo hace el servicio en segundo plano (sigue aunque se cierre la app).
  function startSending() {
    const tk = thisDevToken();
    const me = st.devices.find((x) => x.device_id === devId());
    if (me && !me.authorized) return;
    try { if (AND().startSmsWorker && tk) AND().startSmsWorker(TOK(), devId(), tk); } catch (e) {}
  }
  function stopWorker() { try { if (AND().stopSmsWorker) AND().stopSmsWorker(TOK()); } catch (e) {} }

  // -------------------------------------------------------------- UI
  let refreshUI = () => {};
  function open() {
    if (!window.Android || !AND().sendSmsVia || typeof db === 'undefined') { if (window.snack) snack('Actualiza la app para usar la campaña de SMS.', 4500); return; }
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>Campaña de SMS</h2></div>
      <div class="full-body" style="padding:0 16px 40px"><div class="camp-root"><div class="spinner" style="margin-top:40px"></div></div></div></div>`);
    st.L = pushLayer(node, () => {
      clearInterval(st.pollT); try { AND().keepAwake(TOK(), false); } catch (e) {} window.hdSmsResult = null;
      st.L = null;
      // Atrás: vuelve al menú, en «Campaña de SMS». El envío sigue en 2º plano.
      if (st.campaign && st.campaign.status === 'activa' && window.snack) snack('La campaña sigue enviando en segundo plano.', 3500);
      if (typeof closingAllLayers === 'undefined' || !closingAllLayers) {
        setTimeout(() => { try { if (typeof openDrawer === 'function' && !layers.length) openDrawer('campsms'); } catch (e) {} }, 0);
      }
    });
    $('.full-top .icon-btn', node).addEventListener('click', () => st.L.close());
    const root = $('.camp-root', node);

    const wantCampaign = () => !!(st.campaign && (st.campaign.status === 'activa' || st.campaign.status === 'pausada' || (st.campaign.status === 'terminada' && st.targets.length)));
    const draw = () => {
      if (wantCampaign()) { st.view = 'camp'; drawCampaign(root); }
      else if (st.view === 'create' && $('.camp-create', root)) { refreshDevices(root); }   // solo actualiza la lista de celulares
      else { st.view = 'create'; drawCreate(root); }
    };
    refreshUI = draw;

    let tick = 0;
    const poll = async () => {
      if (st.creating) return;
      tick++;
      await reloadCampaign();
      // con listas grandes, la lista completa se baja cada 30 s y no cada 6 s
      if (wantCampaign() && (st.targets.length <= 2000 || tick % 5 === 0)) await loadTargets();
      await register();
      if (!st.L || !node.isConnected) return;
      draw();
    };
    const boot = async () => {
      if (perms().phone) loadSims();
      loadLista();
      await register(); await loadCampaign(); await loadTargets();
      draw();
      loadFilters().then(() => { if (st.L && st.view === 'create') draw(); });
      clearInterval(st.pollT); st.pollT = setInterval(poll, 6000);
      // reanudar solo si hay campaña activa y este celular está autorizado
      if (st.campaign && st.campaign.status === 'activa') startSending();
    };

    window.hdSmsResult = async (mid, status) => {
      const s = status === 'delivered' ? 'delivered' : status === 'error' ? 'error' : status === 'sent' ? 'sent' : '';
      if (!s) return;
      try {
        if (s === 'sent') await db.update('hd_sms_targets', `id=eq.${mid}&status=neq.delivered`, { status: 'sent' });
        else await db.update('hd_sms_targets', `id=eq.${mid}`, { status: s });
      } catch (e) {}
      const t = st.targets.find((x) => String(x.id) === String(mid)); if (t && !(t.status === 'delivered' && s === 'sent')) t.status = s;
      refreshUI();
    };

    boot();
  }

  function devicesHtml() {
    const d = devId();
    if (!st.devices.length) return '';
    return `<div class="card" style="background:rgba(255,255,255,.03);border:1px solid var(--line);border-radius:14px;padding:12px;margin:12px 0">
      <b style="font-size:14px">Celulares que ayudan</b>
      <div style="color:var(--on-2);font-size:12px;margin:2px 0 8px">Autoriza cuáles celulares envían. Cada uno manda una parte, sin repetir.</div>
      ${st.devices.map((v) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-top:1px solid var(--line)">
        <span style="font-size:13px">${esc2(v.label || 'Celular')}${v.device_id === d ? ' <small style="color:var(--on-2)">(este celular)</small>' : ''}</span>
        <button class="btn-text camp-dev" data-id="${esc2(v.device_id)}" style="color:${v.authorized ? 'var(--on-2)' : 'var(--primary)'}">${v.authorized ? 'Quitar' : 'Autorizar'}</button>
      </div>`).join('')}
      <div style="color:var(--on-2);font-size:12px;margin-top:10px;border-top:1px solid var(--line);padding-top:8px">➕ <b>Para agregar otro celular:</b> instala la app en ese celular, entra con tu misma cuenta y abre «Campaña de SMS». Aparecerá aquí en la lista y lo tocas en <b>Autorizar</b>.</div>
    </div>`;
  }
  function refreshDevices(root) {
    const box = $('.camp-devs', root); if (!box) return;
    const html = devicesHtml();
    if (box.dataset.h === html) return;
    box.dataset.h = html; box.innerHTML = html; wireDevices(box);
  }
  function wireDevices(node) {
    $$('.camp-dev', node).forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.id; const v = st.devices.find((x) => x.device_id === id); if (!v) return;
      try { await db.update('hd_sms_devices', `device_id=eq.${encodeURIComponent(id)}`, { authorized: !v.authorized }); v.authorized = !v.authorized; } catch (e) { snack('No se pudo cambiar.'); }
      refreshUI();
      if (v.authorized && v.device_id === devId() && st.campaign && st.campaign.status === 'activa') startSending();
    }));
  }

  function drawCampaign(root) {
    const c = st.campaign;
    const done = count((t) => t.status !== 'pend' && t.status !== 'sending');
    const pct = st.targets.length ? Math.round((done / st.targets.length) * 100) : 0;
    const stTxt = c.status === 'activa' ? '📨 Enviando…' : c.status === 'pausada' ? '⏸️ En pausa' : '✅ Terminada';
    root.innerHTML = `
      <div class="camp-stats" style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;align-items:center"><b>${stTxt}</b><small style="color:var(--on-2)">${c.status === 'activa' ? 'en 2º plano · puedes cerrar la app' : ''}</small></div>
        <div style="height:8px;border-radius:6px;background:var(--line);overflow:hidden;margin:8px 0"><div style="height:100%;width:${pct}%;background:var(--primary);transition:width .3s"></div></div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px">
          <span>📨 ${count((t) => ['sent', 'queued', 'delivered'].indexOf(t.status) >= 0)} enviados</span>
          <span>✅ ${count((t) => t.status === 'delivered')} entregados</span>
          <span>❌ ${count((t) => t.status === 'error')} fallaron</span>
          <span>• ${nPend()} pendientes</span>
          <span style="color:var(--on-2)">de ${st.targets.length}</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
        ${c.status === 'activa'
          ? `<button class="btn-tonal camp-pausar">Parar</button>`
          : (nPend() > 0 ? `<button class="btn-filled camp-seguir">Continuar</button>` : '')}
        ${count((t) => t.status === 'error') ? `<button class="btn-tonal camp-retry">Reintentar fallados</button>` : ''}
        <button class="btn-text danger camp-borrar">Borrar campaña</button>
      </div>
      ${devicesHtml()}
      <div style="margin-top:12px">${st.targets.slice(0, 400).map((t) => `<div style="display:flex;justify-content:space-between;padding:5px 6px;border-bottom:1px solid var(--line);font-size:13px"><span>${esc2(st.cc)} ${esc2(t.number.slice(-8))}</span><span>${dot(t.status)}</span></div>`).join('')}
      ${st.targets.length > 400 ? `<div style="text-align:center;color:var(--on-2);font-size:12px;padding:8px">…y ${st.targets.length - 400} más</div>` : ''}</div>`;

    const pz = $('.camp-pausar', root); if (pz) pz.addEventListener('click', async () => { stopWorker(); try { await db.update('hd_sms_campaigns', `id=eq.${c.id}`, { status: 'pausada' }); c.status = 'pausada'; } catch (e) {} refreshUI(); });
    const sg = $('.camp-seguir', root); if (sg) sg.addEventListener('click', async () => { try { await db.update('hd_sms_campaigns', `id=eq.${c.id}`, { status: 'activa' }); c.status = 'activa'; } catch (e) {} refreshUI(); startSending(); });
    const rt = $('.camp-retry', root); if (rt) rt.addEventListener('click', async () => { try { await db.update('hd_sms_targets', `campaign_id=eq.${c.id}&status=eq.error`, { status: 'pend', claimed_by: null }); await db.update('hd_sms_campaigns', `id=eq.${c.id}`, { status: 'activa' }); c.status = 'activa'; } catch (e) {} await loadTargets(); refreshUI(); startSending(); });
    const br = $('.camp-borrar', root); if (br) br.addEventListener('click', async () => {
      if (!confirm('¿Borrar esta campaña y su lista? No se puede deshacer.')) return;
      stopWorker();
      try { await db.remove('hd_sms_campaigns', `id=eq.${c.id}`); } catch (e) {}
      st.campaign = null; st.targets = []; st.view = ''; refreshUI();
    });
    wireDevices(root);
  }
  function dot(s) { return s === 'delivered' ? '✅ entregado' : s === 'sent' || s === 'queued' ? '📤 enviado' : s === 'sending' ? '⏳ enviando' : s === 'error' ? '❌ falló' : '• pendiente'; }

  function drawCreate(root) {
    root.innerHTML = `<div class="camp-create">
      <div class="camp-perm" style="display:none;background:#5b1d1d;color:#fff;border-radius:12px;padding:12px;margin:12px 0">Android necesita permiso para mandar SMS y leer tus chips.
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn-filled camp-ask">Dar permiso</button><button class="btn-tonal camp-settings">Abrir ajustes</button></div>
        <div style="font-size:12px;margin-top:8px;opacity:.92">Si no aparece el permiso (apps por APK lo traen bloqueado): toca <b>«Abrir ajustes»</b> → Permisos → SMS y Teléfono → <b>Permitir</b>. Si sale gris/bloqueado, arriba a la derecha toca los <b>3 puntos (⋮)</b> → <b>«Permitir ajustes restringidos»</b> y vuelve a intentar.</div>
      </div>
      <p style="color:var(--on-2);font-size:13px;margin:12px 0 4px">La campaña se guarda en el servidor: si actualizas la app, <b>sigue donde quedó</b>, y puedes poner <b>otro celular a ayudar</b>. Solo texto. Mantén la app abierta mientras envía.</p>
      <div style="display:flex;gap:8px;align-items:flex-end;margin-top:8px"><label style="flex:none">País<br><input class="camp-cc inp" value="${esc2(st.cc)}" inputmode="numeric" style="width:70px"></label><div style="flex:1;color:var(--on-2);font-size:12px">Por defecto Nicaragua (505). Detecta números de 8 dígitos y descarta el resto.</div></div>
      <label style="display:block;margin-top:10px">Pega tu lista (con el texto que sea) <small style="color:var(--on-2)">· hasta ${MAX_NUMS.toLocaleString('es')} números, se guarda sola</small><textarea class="camp-nums inp" rows="12" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" style="width:100%"></textarea></label>
      <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap"><button class="btn-tonal camp-detect">Detectar números</button><button class="btn-text camp-clear">Borrar lista</button></div>
      <div class="camp-count" style="margin:8px 0;font-weight:600"></div>
      <div class="camp-filtros" style="background:var(--surface-2);border-radius:12px;padding:12px;margin:10px 0">
        <div style="font-weight:600;margin-bottom:8px">🎯 Filtros · ¿a quién le llega?</div>
        <label style="display:flex;align-items:flex-start;gap:8px;margin-bottom:10px;cursor:pointer"><input type="checkbox" class="camp-excl" style="margin-top:3px" ${st.exclActive ? 'checked' : ''}><span>No enviar a <b>clientes activos</b> (los que ya tienen el servicio). Solo le llega a quien <b>no</b> lo tiene.</span></label>
        <label style="display:block;font-size:14px">No repetir a quien ya recibió la campaña:
          <select class="camp-cool inp" style="width:100%;margin-top:4px">
            <option value="0"${st.cooldown === 0 ? ' selected' : ''}>Sin límite (puede repetir)</option>
            <option value="1"${st.cooldown === 1 ? ' selected' : ''}>En el último mes</option>
            <option value="2"${st.cooldown === 2 ? ' selected' : ''}>En los últimos 2 meses</option>
          </select>
        </label>
        <div class="camp-filt-info" style="font-size:12px;color:var(--on-2);margin-top:8px"></div>
      </div>
      <label style="display:block;margin-top:6px">Mensaje <small style="color:var(--on-2)">({nombre}, {enlace}, {whatsapp})</small><textarea class="camp-msg inp" rows="5" style="width:100%;resize:vertical">${esc2(st.msg)}</textarea></label>
      <div style="font-size:12px;color:var(--on-2);margin-top:4px">💡 Para mandar mensajes <b>distintos</b> a cada quien, escribí varias versiones separadas por una línea con <b>---</b> (tres guiones). A cada número le toca una al azar. Tip: para SMS evitá los enlaces http (Claro los bloquea); dejá el WhatsApp como texto.</div>
      <label style="display:block;margin-top:6px">Enlace de ofertas<input class="camp-link inp" value="${esc2(st.enlace)}" style="width:100%"></label>
      <label style="display:block;margin-top:6px">WhatsApp directo<input class="camp-wa inp" value="${esc2(st.whatsapp)}" style="width:100%"></label>
      <div class="camp-sims" style="margin:10px 0"></div>
      <div style="display:flex;gap:8px;align-items:flex-end;margin-top:4px"><label style="flex:none">Retardo (seg)<br><input class="camp-delay inp" value="${st.delay}" inputmode="numeric" style="width:80px"></label><div class="camp-eta" style="flex:1;color:var(--on-2);font-size:12px"></div></div>
      <button class="btn-filled camp-start" style="width:100%;margin-top:14px">Crear y enviar</button>
      <div class="camp-devs"></div>
    </div>`;
    const $n = (s) => $(s, root);
    let parsed = st.parsed || [];
    const permBox = $n('.camp-perm');
    const refreshPerms = () => { const p = perms(); permBox.style.display = p.sms ? 'none' : 'block'; if (p.phone) loadSims(); drawSims(); };
    $n('.camp-ask').addEventListener('click', () => { try { AND().smsAskPerms(TOK()); } catch (e) {} });
    const csBtn = $n('.camp-settings'); if (csBtn) csBtn.addEventListener('click', () => { try { if (AND().openAppSettings) AND().openAppSettings(TOK()); } catch (e) {} });

    const countBox = $n('.camp-count');
    const infoBox = $n('.camp-filt-info');
    const showFilterInfo = () => {
      if (!infoBox) return;
      if (!parsed.length) { infoBox.textContent = ''; return; }
      if (!st.exclSet && !st.sentRows) { infoBox.textContent = 'Revisando clientes y envíos previos…'; return; }
      const f = applyFilters(parsed); const parts = [];
      if (st.exclActive) parts.push(`${f.nClient.toLocaleString('es')} ya clientes`);
      if (st.cooldown > 0) parts.push(`${f.nRepeat.toLocaleString('es')} ya recibieron`);
      infoBox.innerHTML = `✅ Le llegará a <b>${f.keep.length.toLocaleString('es')}</b> número(s).` + (parts.length ? ` Quité ${parts.join(' y ')}.` : '');
    };
    const numsBox = $n('.camp-nums'), ccBox = $n('.camp-cc');
    numsBox.value = st.raw || '';
    const detect = (quiet) => {
      st.cc = String(ccBox.value || '505').replace(/\D/g, '') || '505';
      st.raw = numsBox.value;
      let all = [];
      try { all = parse(st.raw, st.cc); } catch (e) { all = []; }
      parsed = all.slice(0, MAX_NUMS); st.parsed = parsed;
      saveLista();
      if (!st.raw.trim()) countBox.textContent = quiet ? '' : '⚠️ Pega tu lista primero';
      else if (!parsed.length) countBox.textContent = '⚠️ No encontré números válidos';
      else countBox.textContent = all.length > MAX_NUMS
        ? `✅ ${parsed.length.toLocaleString('es')} números listos (encontré ${all.length.toLocaleString('es')}; el máximo por campaña es ${MAX_NUMS.toLocaleString('es')})`
        : `✅ ${parsed.length.toLocaleString('es')} números detectados`;
      updateEta();
      showFilterInfo();
    };
    let detT = 0;
    const detectLater = () => { clearTimeout(detT); detT = setTimeout(() => detect(true), 500); };
    $n('.camp-detect').addEventListener('click', () => { clearTimeout(detT); detect(false); });
    numsBox.addEventListener('input', detectLater);
    ccBox.addEventListener('input', detectLater);
    $n('.camp-clear').addEventListener('click', () => {
      if (numsBox.value && !confirm('¿Borrar la lista pegada?')) return;
      numsBox.value = ''; st.raw = ''; parsed = []; st.parsed = []; saveLista(); countBox.textContent = ''; updateEta(); showFilterInfo();
    });
    const exclBox = $n('.camp-excl'), coolBox = $n('.camp-cool');
    if (exclBox) exclBox.addEventListener('change', () => { st.exclActive = exclBox.checked; saveConf(); showFilterInfo(); });
    if (coolBox) coolBox.addEventListener('change', () => { st.cooldown = parseInt(coolBox.value, 10) || 0; saveConf(); showFilterInfo(); });

    const msgBox = $n('.camp-msg'), linkBox = $n('.camp-link'), waBox = $n('.camp-wa'), delayBox = $n('.camp-delay'), etaBox = $n('.camp-eta');
    const updateEta = () => {
      const d = Math.max(5, parseInt(delayBox.value, 10) || 65); const simN = Math.max(1, st.useSims.length || 1);
      const min = Math.round((parsed.length * d) / 60);
      const t = min >= 1440 ? `${(min / 1440).toFixed(1)} días` : min >= 120 ? `${(min / 60).toFixed(1)} horas` : `${min} min`;
      etaBox.innerHTML = parsed.length ? `≈ ${t} con este celular. Con ${simN} chip(s), cada chip manda cada <b>${d * simN}s</b>.` : 'Primero detecta los números.';
    };
    msgBox.addEventListener('input', () => { st.msg = msgBox.value; saveConf(); });
    linkBox.addEventListener('input', () => { st.enlace = linkBox.value.trim(); saveConf(); });
    waBox.addEventListener('input', () => { st.whatsapp = waBox.value.trim(); saveConf(); });
    delayBox.addEventListener('input', () => { st.delay = Math.max(5, parseInt(delayBox.value, 10) || 65); saveConf(); updateEta(); });

    const simsBox = $n('.camp-sims');
    function drawSims() {
      if (!st.sims.length) { simsBox.innerHTML = `<div style="color:var(--on-2);font-size:12px">Chips: se usará el predeterminado. (Da el permiso para rotar entre los 2 chips.)</div>`; st.useSims = [-1]; updateEta(); return; }
      simsBox.innerHTML = `<div style="font-size:13px;margin-bottom:4px">Chips para rotar:</div>` + st.sims.map((s) => `<label style="display:inline-flex;align-items:center;gap:6px;margin:0 12px 6px 0"><input type="checkbox" class="camp-sim" data-id="${s.id}" ${st.useSims.indexOf(s.id) >= 0 ? 'checked' : ''}> ${esc2(s.label)} (SIM ${s.slot})</label>`).join('');
      $$('.camp-sim', simsBox).forEach((c) => c.addEventListener('change', () => { st.useSims = $$('.camp-sim', simsBox).filter((x) => x.checked).map((x) => parseInt(x.dataset.id, 10)); if (!st.useSims.length) st.useSims = [-1]; updateEta(); }));
      updateEta();
    }

    const startBtn = $n('.camp-start');
    startBtn.addEventListener('click', async () => {
      if (st.creating) return;
      if (!parsed.length && numsBox.value.trim()) detect(false);
      if (!parsed.length) { snack('Pega la lista y toca «Detectar números».'); return; }
      if (!perms().sms) { try { AND().smsAskPerms(TOK()); } catch (e) {} snack('Da el permiso de SMS.'); return; }
      st.msg = msgBox.value; st.enlace = linkBox.value.trim(); st.whatsapp = waBox.value.trim(); st.delay = Math.max(5, parseInt(delayBox.value, 10) || 65);
      st.creating = true; startBtn.disabled = true; startBtn.textContent = 'Revisando filtros…';
      const done = () => { st.creating = false; startBtn.disabled = false; startBtn.textContent = 'Crear y enviar'; };
      if ((st.exclActive || st.cooldown > 0) && (!st.exclSet || !st.sentRows)) { try { await loadFilters(); } catch (e) {} }
      const flt = applyFilters(parsed);
      if (!flt.keep.length) { done(); snack('Con esos filtros no queda ningún número para enviar. Ajústalos arriba.', 5000); return; }
      const envList = flt.keep;
      startBtn.textContent = 'Creando campaña…';
      let camp;
      try { const r = await db.insert('hd_sms_campaigns', { message: st.msg, enlace: st.enlace, whatsapp: st.whatsapp, cc: st.cc, delay: st.delay, status: 'activa', total: envList.length }); camp = r && r[0]; }
      catch (e) { done(); snack('No se pudo crear: ' + (e.message || e)); return; }
      if (!camp) { done(); snack('No se pudo crear la campaña.'); return; }
      const rows = envList.map((n) => ({ campaign_id: camp.id, number: n, status: 'pend' }));
      let fallos = 0;
      for (let i = 0; i < rows.length; i += 500) {
        startBtn.textContent = `Guardando ${Math.min(i + 500, rows.length).toLocaleString('es')} de ${rows.length.toLocaleString('es')}…`;
        let ok = false;
        for (let k = 0; k < 3 && !ok; k++) {
          try { await db.insert('hd_sms_targets', rows.slice(i, i + 500)); ok = true; } catch (e) { if (k === 2) { fallos += rows.slice(i, i + 500).length; snack('Error guardando: ' + (e.message || e)); } else await sleep(1500); }
        }
      }
      if (fallos) snack(`No se guardaron ${fallos} números. Revisa tu Internet.`, 5000);
      const quit = flt.nClient + flt.nRepeat;
      if (quit) snack(`Quité ${quit.toLocaleString('es')} (${flt.nClient} ya clientes, ${flt.nRepeat} repetidos). Enviando a ${envList.length.toLocaleString('es')}.`, 5500);
      st.raw = ''; st.parsed = []; saveLista(); saveConf();
      st.campaign = camp; await loadTargets(); done(); refreshUI(); startSending();
    });

    refreshDevices(root);
    refreshPerms();
    if (st.raw) detect(true);
  }

  return { open };
})();
