'use strict';
/* Docs HTML — pagos con comprobante: el cliente sube la foto de su transferencia,
   el servidor la revisa y suma el mes; lo dudoso queda "En revisión" para el dueño. */

P.receipt = 'M18 17H6v-2h12v2zm0-4H6v-2h12v2zm0-4H6V7h12v2zM3 22l1.5-1.5L6 22l1.5-1.5L9 22l1.5-1.5L12 22l1.5-1.5L15 22l1.5-1.5L18 22l1.5-1.5L21 22V2l-1.5 1.5L18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2 4.5 3.5 3 2v20z';
P.search = 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z';
P.send = 'M2.01 21 23 12 2.01 3 2 10l15 2-15 2z';
P.bolt = 'M7 2v11h3v9l7-12h-4l4-8z';
P.camera = 'M12 15.2A3.2 3.2 0 1 0 12 8.8a3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z';

const PAGOS_FN = SB_URL + '/functions/v1/hd-pagos';
const PAGOS_BUCKET = 'hd-pagos';
// ---------------------------------------------------------------- Navidad (página de cobros)
const XMAS_LIGHTS = '<ul class="xp-lights" aria-hidden="true">' + Array.from({ length: 20 }, (_, i) => `<li style="--c:${['#ff3b3b', '#ffd23f', '#3ddc84', '#3fa9ff', '#ff7ad9'][i % 5]};--d:${((i * 0.37) % 1.6).toFixed(2)}s"></li>`).join('') + '</ul>';
const XMAS_HAT = '<svg class="xp-hat" viewBox="0 0 64 52" aria-hidden="true"><path d="M6 40 C14 18 30 4 48 8 C56 10 60 18 58 26 L50 22 C46 34 40 38 34 40 Z" fill="#d32f2f"/><path d="M10 38 C22 30 34 28 34 40 Z" fill="#b71c1c" opacity=".55"/><rect x="2" y="36" width="40" height="11" rx="5.5" fill="#fff"/><circle cx="56" cy="27" r="6.5" fill="#fff"/></svg>';
const XMAS_BANNER = '<div class="xp-banner"><span class="xp-e" aria-hidden="true">🎄</span><div><b>¡Feliz Navidad!</b><span>Renueve su combo y disfrute las fiestas con todas sus plataformas.</span></div><span class="xp-e" aria-hidden="true">🎁</span></div>';
const PAY_ST = { aprobado: ['Aprobado', 'ok'], revision: ['En revisión', 'warn'], rechazado: ['Rechazado', 'bad'] };
const money = (v, cur) => (v == null ? '—' : `${cur === 'USD' ? '$' : 'C$'}${Number(v).toLocaleString('es', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`);
// estado del pago; si está aprobado dice quién lo aprobó (el sistema solo o el vendedor)
const whoOk = (p) => (p && p.status === 'aprobado' ? (p.auto ? 'por el sistema' : 'por el vendedor') : '');
const stChip = (s) => {
  const p = typeof s === 'object' && s ? s : null, st = p ? p.status : s, w = whoOk(p);
  return `<span class="pay-st ${(PAY_ST[st] || ['', ''])[1]} ${w ? (p.auto ? 'by-sys' : 'by-own') : ''}">${esc((PAY_ST[st] || [st])[0])}${w ? `<small>${esc(w)}</small>` : ''}</span>`;
};
const BANKS = { banpro: ['BP', '#00843d'], billetera: ['BP', '#2e9d4f'], bac: ['BAC', '#e4002b'], lafise: ['LF', '#00845a'], paypal: ['PP', '#003087'] };
function bankOf(a) { const k = Object.keys(BANKS).find((x) => String(a.id || '').startsWith(x)) || ''; const b = BANKS[k] || [String(a.bank || '?').slice(0, 3).toUpperCase(), '#5f6368']; return { short: b[0], color: b[1] }; }
function copyVal(v) { try { Native.copyText(v); } catch (e) {} snack('Copiado: ' + v); }

// ---------------------------------------------------------------- lector de comprobantes (en el teléfono)
const OCR = {
  lib: null,
  load() {
    if (!this.lib) {
      this.lib = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
        s.onload = () => (window.Tesseract ? res(window.Tesseract) : rej(new Error('lector no disponible')));
        s.onerror = () => { this.lib = null; rej(new Error('No se pudo cargar el lector.')); };
        document.head.appendChild(s);
      });
    }
    return this.lib;
  },
  async prep(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo abrir la foto.')); i.src = url; });
      const w0 = im.naturalWidth, h0 = im.naturalHeight;
      const sc = w0 < 1100 ? 1100 / w0 : w0 > 2200 ? 2200 / w0 : 1;
      const c = document.createElement('canvas');
      c.width = Math.round(w0 * sc); c.height = Math.round(h0 * sc);
      const x = c.getContext('2d');
      x.filter = 'grayscale(1) contrast(1.25)';
      x.drawImage(im, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  },
  async read(file, onProg) {
    const T = await this.load();
    const img = await this.prep(file);
    const worker = await T.createWorker('spa', 1, { logger: (m) => { if (m.status === 'recognizing text' && onProg) onProg(m.progress || 0); } });
    try { const r = await worker.recognize(img); return (r && r.data && r.data.text) || ''; }
    finally { try { await worker.terminate(); } catch (e) {} }
  },
};

const Pagos = {
  owner: false, badgeOwner: 0, badgeClient: 0, accLabels: {}, combos: [],

  async fn(body, retry = true) {
    const t = await Auth.token();
    let r;
    try { r = await fetch(PAGOS_FN, { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('Sin conexión a Internet.'); }
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && retry) { await Auth.refresh(); return this.fn(body, false); }
    if (!r.ok || d.error) throw new Error(d.error || d.message || ('Error ' + r.status));
    return d;
  },
  upload(path, file, onProgress) {
    return Auth.token().then((t) => new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', `${SB_URL}/storage/v1/object/${PAGOS_BUCKET}/${encPath(path)}`);
      x.setRequestHeader('apikey', SB_KEY);
      x.setRequestHeader('Authorization', 'Bearer ' + t);
      x.setRequestHeader('Content-Type', file.type || 'image/jpeg');
      x.setRequestHeader('x-upsert', 'false');
      x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => { if (x.status >= 200 && x.status < 300) resolve(path); else { let d = null; try { d = JSON.parse(x.responseText); } catch (e) {} reject(new Error(errText(d, x.status))); } };
      x.onerror = () => reject(new Error('Sin conexión a Internet.'));
      x.send(file);
    }));
  },
  async imgUrl(path) {
    const r = await api(`/storage/v1/object/sign/${PAGOS_BUCKET}`, { method: 'POST', body: { expiresIn: 3600, paths: [path] } });
    const s = r && r[0] && r[0].signedURL;
    return s ? SB_URL + '/storage/v1' + (s.startsWith('/') ? '' : '/') + s : '';
  },
  // vendedor: subir la foto de un comprobante para ver si otro cliente ya lo mandó antes
  checkVoucher() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const stop = busy('Revisando el comprobante…');
      let r;
      try {
        const path = `${Auth.uid}/revisar-${Date.now()}.${(f.type || '').includes('png') ? 'png' : 'jpg'}`;
        await this.upload(path, f);
        r = await this.fn({ action: 'check_voucher', image_path: path });
      } catch (e) { stop(); snack(e.message, 4000); return; }
      stop();
      const read = [r.amount != null ? `Monto: ${money(r.amount, r.currency)}` : '', r.pay_date ? `Fecha: ${r.pay_date}` : '', r.ref ? `Referencia: ${r.ref}` : ''].filter(Boolean).join(' · ');
      const matches = r.matches || [];
      const body = el(`<div class="vchk">${matches.length
        ? `<div class="vchk-bad">${ic('block')}<b>Este comprobante ya se usó ${matches.length === 1 ? '1 vez' : matches.length + ' veces'}</b></div>`
        : `<div class="vchk-ok">${ic('check')}<b>No se ha usado antes</b><span>Ningún cliente ha mandado este comprobante.</span></div>`}
        ${read ? `<p class="vchk-read">Leído: ${esc(read)}</p>` : '<p class="vchk-read">No se pudo leer bien el texto de la foto; solo se comparó la imagen.</p>'}
        <div class="vchk-list"></div></div>`);
      const list = $('.vchk-list', body);
      for (const m of matches) {
        const st = m.status === 'aprobado' ? (m.auto ? 'Aprobado por el sistema' : 'Aprobado por el vendedor') : (PAY_ST[m.status] || [m.status])[0];
        const row = el(`<button class="vchk-row"><div><b>${esc(m.client_name || m.email || 'Cliente')}</b><small>${esc([m.phone ? fmtPhone(m.phone) : '', this.docName(m.doc_id), fmtDay(m.created_at)].filter(Boolean).join(' · '))}</small><small>${esc(st)} · ${m.why === 'foto' ? 'misma foto' : 'misma referencia ' + esc(m.ref || '')}</small></div></button>`);
        row.addEventListener('click', () => { L.close(); this.openPayment(m.id, true); });
        list.appendChild(row);
      }
      const L = dialog({ title: 'Revisar comprobante', body, actions: [{ label: 'Revisar otro', onClick: () => { setTimeout(() => this.checkVoucher(), 50); } }, { label: 'Listo', primary: true }] });
    });
    inp.click();
  },
  docName(id) {
    const c = this.combos.find((x) => x.doc_id === id); if (c) return c.name;
    const d = (state.docs || []).find((x) => x.id === id); return d ? d.title : 'Combo';
  },

  // avisos (contadores) para el menú y la lista
  async refresh() {
    try {
      const [cfg, rows] = await Promise.all([
        db.select('hd_pay_config', 'select=owner_id,accounts,prices,holder_name'),
        db.select('hd_payments', 'select=id,owner_id,user_id,status,unread_owner,unread_client&order=created_at.desc&limit=500'),
      ]);
      this.owner = !!(cfg && cfg.length);
      const bv = document.getElementById('btn-voucher'); if (bv) bv.hidden = !this.owner;
      if (this.owner) { this.accounts = cfg[0].accounts || []; this.prices = cfg[0].prices || {}; this.holder = cfg[0].holder_name || ''; for (const a of this.accounts) this.accLabels[a.id] = a.label; this.watch(); }
      this.accLabels.manual = 'Registrado a mano';
      this.badgeOwner = (rows || []).filter((r) => r.owner_id === Auth.uid && (r.status === 'revision' || r.unread_owner > 0)).length;
      this.badgeClient = (rows || []).filter((r) => r.user_id === Auth.uid && r.unread_client > 0).length;
      this.banner();
    } catch (e) { /* sin tablas o sin red: no pasa nada */ }
  },
  banner() {
    let b = $('#pay-banner');
    const n = this.owner ? this.badgeOwner : this.badgeClient;
    if (!n) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.id = 'pay-banner'; b.className = 'req-banner pay-banner';
      const ref = $('#req-banner'); if (ref && ref.parentNode) ref.parentNode.insertBefore(b, ref.nextSibling); else return;
      b.addEventListener('click', () => (this.owner ? this.openAdmin() : this.openMine()));
    }
    b.innerHTML = `${ic('receipt')}<div>${this.owner ? `<b>${n} pago${n === 1 ? '' : 's'}</b> por revisar o con mensajes nuevos` : `<b>Tiene ${n} respuesta${n === 1 ? '' : 's'}</b> sobre sus pagos`}</div>`;
  },

  // ================================================================ CLIENTE: renovar
  async openPay(docId, preview) {
    const node = el(`<div class="full xmas-pay pp"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>${preview ? 'Vista previa · pago' : 'Pagar mi combo'}</h2>${preview ? '' : `<button class="btn-text pay-mine">Mis pagos</button>`}${XMAS_LIGHTS}</div><div class="full-body"><div class="spinner"></div></div></div>`);
    const L = pushLayer(node);
    $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
    const pm = $('.pay-mine', node); if (pm) pm.addEventListener('click', () => this.openMine());
    const body = $('.full-body', node);
    if (preview) { this.combos = this.ownerCombos(docId); }
    else {
      try { this.combos = (await this.fn({ action: 'combos' })).combos || []; }
      catch (e) { body.innerHTML = `<div class="empty"><h3>No se pudo cargar</h3><p>${esc(e.message)}</p></div>`; return; }
    }
    // 180: hay dos cuentas (anterior y nueva). Cada cliente ve solo una.
    const LEG180 = '32af0068-d7e0-40f9-ad5d-c7ac2b14e475', NEW180 = '94f93328-74c7-4ec8-977b-8aee9d25f18b', CUR180 = '9686611a-21b6-4982-886f-462699aabee7';
    const ownsLeg = this.combos.some((c) => c.doc_id === LEG180 && c.owned);
    this.combos = this.combos.filter((c) => c.doc_id === LEG180 ? c.owned : (c.doc_id === NEW180 ? !ownsLeg : true));
    // Renovar fácil: aquí solo el Combo 180 y el Combo 380. Las plataformas sueltas se contratan en la Tienda.
    // (Si el cliente ya tiene una plataforma suelta, la sigue viendo aquí para poder renovarla.)
    const isCombo = (x) => /^combo\s*(180|380)\b/i.test(String(x.name || '').trim());
    const cPrice = (x) => (x.prices && x.prices.NIO) || x.price || 0;
    this.combos = this.combos.filter((x) => isCombo(x) || x.owned || (preview && x.doc_id === docId))
      .sort((a, b) => (isCombo(b) - isCombo(a)) || (cPrice(a) - cPrice(b)));
    // Una sola tarjeta por combo: si el cliente ya tiene uno (p. ej. otra cuenta del 180), ve solo el suyo;
    // si no lo tiene, ve la cuenta más nueva (Combo 180 cuenta 05), que es la que se le da al contratar.
    const dueMs = (x) => (x.expires_at ? new Date(x.expires_at).getTime() : 0);
    const oneOf = (list) => {
      const own = list.filter((x) => x.owned);
      if (own.length) return own.sort((a, b) => ((!!a.expired) - (!!b.expired)) || (dueMs(b) - dueMs(a)))[0];
      return list.find((x) => x.doc_id === CUR180) || list.find((x) => x.doc_id === docId) || list[0];
    };
    const byName = new Map();
    for (const x of this.combos) { const k = isCombo(x) ? String(x.name).trim().toLowerCase() : 'doc:' + x.doc_id; if (!byName.has(k)) byName.set(k, []); byName.get(k).push(x); }
    this.combos = [...byName.values()].map(oneOf);
    if (!this.combos.length) {
      body.innerHTML = `<div class="empty"><h3>Sin combos para pagar aquí</h3><p>Escríbanos por WhatsApp y le ayudamos a renovar.</p><button class="btn-filled wa">${ic('chat')} WhatsApp</button></div>`;
      $('.wa', body).addEventListener('click', () => openWa(PAY_WA, 'Hola, quiero renovar mi servicio.'));
      return;
    }
    const pick = this.combos.find((c) => c.doc_id === docId) || this.combos.find((c) => c.owned && !c.expired) || this.combos.find((c) => c.owned) || this.combos[0];
    const st = { months: 1, combo: pick, acc: '', file: null };
    // Renovación: si ya es cliente (tiene su número guardado) no le pedimos nombre ni celular.
    const yo = this.combos.find((c) => c.owned && c.phone && String(c.phone).replace(/\D/g, '').length >= 8);
    const conocido = !!yo;
    if (conocido) { st.phone = yo.phone; st.name = yo.client_name || ''; }
    const priceOf = (x, cur) => (x.prices && x.prices[cur]) || (cur === 'NIO' ? x.price : null);
    const thumb = (f) => (f ? URL.createObjectURL(f) : '');
    const draw = () => {
      const c = st.combo, m = st.months;
      const renew = c.owned && !c.expired;
      const nio = priceOf(c, 'NIO'), usd = priceOf(c, 'USD');
      const bank = c.bank_image || (this.combos.find((x) => x.bank_image) || {}).bank_image || '';
      let n = 1;
      const step = (t, sub) => `<div class="pp-step"><i>${n++}</i><div><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
      const status = renew
        ? `<div class="pp-status ok">${ic('check')}<span>Su <b>${esc(c.name)}</b> vence el <b>${esc(fmtDay(c.expires_at))}</b></span></div>`
        : c.owned
          ? `<div class="pp-status off">${ic('block')}<span>Su <b>${esc(c.name)}</b> está vencido. Páguelo y se activa al instante.</span></div>`
          : `<div class="pp-status new">${ic('bolt')}<span>Va a cambiarse al <b>${esc(c.name)}</b>.</span></div>`;
      body.innerHTML = `${preview ? `<div class="pp-status new">${ic('eye')}<span><b>Vista previa.</b> Así contrata y paga el cliente. Nada de esto se envía.</span></div>` : ''}${status}
        ${step('Elija su combo', 'Un toque para elegirlo · doble toque o «Ver» para verlo grande')}
        <div class="pp-combos">${this.combos.map((x) => `<button class="pp-combo ${x.doc_id === c.doc_id ? 'on' : ''}" data-doc="${esc(x.doc_id)}">
          ${x.poster_mini ? `<img src="${esc(x.poster_mini)}" alt="${esc(x.name)}" loading="lazy" decoding="async">` : `<div class="pp-noimg">${esc(x.name)}</div>`}
          <span class="pp-check">${ic('check')}</span>
          ${x.poster ? `<span class="pp-zoom" data-img="${esc(x.poster)}" role="button">${ic('eye')}Ver</span>` : ''}
          <span class="pp-cname"><b>${esc(x.name)}</b><small>${money(priceOf(x, 'NIO'), 'NIO')} al mes${x.owned ? ' · Su combo' : ''}</small></span></button>`).join('')}</div>
        <button class="pp-tienda"><em aria-hidden="true">🛒</em><span><b>Tienda</b><small>¿Quiere una plataforma suelta? Contrátela aquí</small></span><i aria-hidden="true">›</i></button>
        ${step('Pague a una de las cuentas')}
        <div class="pp-total"><span>Total a pagar · 1 mes</span><b>${money(nio * m, 'NIO')}</b>${usd ? `<small>ó ${money(usd * m, 'USD')}</small>` : ''}<em>${ic('bolt')}Si paga ahora, su combo vence el <b>${esc(fmtDay(this.newDue(c, m)))}</b></em></div>
        ${bank ? `<button class="pp-bank" data-img="${esc(bank)}"><img src="${esc(bank.replace(/\.jpg$/, '-mini.jpg'))}" alt="Cuentas bancarias" loading="lazy" decoding="async"><span>${ic('search')} Toque para ver grande</span></button>` : ''}
        <details class="pp-nums" ${bank ? '' : 'open'}><summary>${ic('copy')} Copiar un número de cuenta</summary>
          <div class="pp-accs">${(c.accounts || []).map((a) => `<div class="pp-acc" style="--bk:${bankOf(a).color}"><span class="pay-acc-logo">${esc(bankOf(a).short)}</span><div><b>${esc(a.label)}</b><span class="pp-num">${esc(a.number)}</span></div><button class="icon-btn small cp" data-v="${esc(a.number)}" aria-label="Copiar">${ic('copy')}</button></div>`).join('')}</div>
          <p class="pp-holder">A nombre de <b>${esc(c.holder || '')}</b></p></details>
        ${conocido ? '' : `${step('Sus datos')}
        <div class="pay-card"><label class="field"><span>Su número de celular</span><input class="ph" type="tel" inputmode="tel" placeholder="8888 8888" autocomplete="tel"></label>
        <label class="field" style="margin-bottom:0"><span>Su nombre completo</span><input class="nm" type="text" autocomplete="name"></label></div>`}
        ${step('Foto del comprobante', 'Que se vean el monto y la fecha')}
        <label class="pp-tile wide ${st.file ? 'done' : ''}">${st.file ? `<img src="${thumb(st.file)}" alt="">` : ic('upload')}<b>${st.file ? 'Comprobante listo ✓' : 'Subir comprobante'}</b><small>${st.file ? 'Toque para cambiarlo' : 'Captura o foto de la transferencia'}</small><input type="file" accept="image/*" class="vou" hidden></label>
        <p class="pay-safe pp-safe">${ic('bolt')}Se activa al instante. ${ic('lock')}Sus fotos son privadas.</p>
        <div class="pp-help"><button class="btn-tonal pp-wa">${ic('chat')}WhatsApp</button><button class="btn-tonal pp-share">${ic('share')}Compartir</button></div>
        <div class="pp-foot"><p class="form-err"></p>
          <button class="pay-send">${ic('send')}<span>Enviar pago · ${money(nio * m, 'NIO')}</span></button></div>`;
      const ph = $('.ph', body), nm = $('.nm', body);
      if (ph) {
        ph.value = st.phone != null ? st.phone : fmtPhone(normPhone(c.phone)) || '';
        nm.value = st.name != null ? st.name : c.client_name || Auth.name || '';
        ph.addEventListener('input', () => { st.phone = ph.value; });
        nm.addEventListener('input', () => { st.name = nm.value; });
      }
      $$('.pp-combo', body).forEach((b) => b.addEventListener('click', (e) => {
        const z = e.target.closest('.pp-zoom');
        if (z) { this.viewImg(z.dataset.img); return; }
        const x = this.combos.find((k) => k.doc_id === b.dataset.doc);
        const now = Date.now(), dbl = st.lastTap && st.lastTap.doc === b.dataset.doc && now - st.lastTap.t < 380;
        st.lastTap = { doc: b.dataset.doc, t: now };
        if (dbl && x && x.poster) { this.viewImg(x.poster); return; }
        if (b.dataset.doc === st.combo.doc_id) return;
        st.combo = this.combos.find((x) => x.doc_id === b.dataset.doc); draw();
      }));
      const bk = $('.pp-bank', body); if (bk) bk.addEventListener('click', () => this.viewImg(bk.dataset.img));
      $$('.pp-acc .cp', body).forEach((b) => b.addEventListener('click', () => copyVal(b.dataset.v)));
            const onFile = (sel, key) => { const i = $(sel, body); if (i) i.addEventListener('change', () => { if (i.files && i.files[0]) { st[key] = i.files[0]; draw(); } }); };
      onFile('input.vou', 'file');
      $('.pay-send', body).addEventListener('click', () => preview ? snack('Vista previa: aquí el cliente sube su comprobante y se activa. No se envía nada.', 3500) : this.send(st, body, L));
      $('.pp-wa', body).addEventListener('click', () => openWa(PAY_WA, `Hola, quiero contratar el ${c.name}.`));
      $('.pp-tienda', body).addEventListener('click', () => (preview ? snack('Vista previa: aquí el cliente abre la Tienda.') : Native.openExternal(typeof TIENDA_URL !== 'undefined' ? TIENDA_URL : 'https://jjfs892009-byte.github.io/docs-html-web/tienda/')));
      $('.pp-share', body).addEventListener('click', () => Native.shareText(`🎄 *Streaming Nicaragua*\nVea los combos y contrate aquí:\n${typeof CONTRACT_URL !== 'undefined' ? CONTRACT_URL : ''}\n\n💬 WhatsApp: https://wa.me/505${PAY_WA.replace(/^505/, '')}`));
    };
    draw();
  },
  // ver una imagen en grande (combos, cuentas)
  viewImg(src) {
    const node = el(`<div class="pp-viewer"><img src="${esc(src)}" alt=""><button class="icon-btn" aria-label="Cerrar">${ic('close')}</button></div>`);
    const L = pushLayer(node);
    node.addEventListener('click', () => L.close());
  },

  // tarjeta bonita de un combo: nombre, precio y lo que incluye
  comboCard(x, o = {}) {
    const pr = (cur) => (x.prices && x.prices[cur]) || (cur === 'NIO' ? x.price : null);
    const inc = x.includes || [];
    const lim = 8, list = o.more || inc.length <= lim + 1 ? inc : inc.slice(0, lim);
    const th = x.theme || (pr('NIO') >= 300 ? 'gold' : 'purple');
    return `<div class="pay-opt th-${esc(th)} ${o.on ? 'on' : ''} ${o.pick ? 'pick' : ''}" data-doc="${esc(x.doc_id)}" role="button" tabindex="0">
      <div class="po-top"><b>${esc(x.name)}</b>${x.tag ? `<span class="po-tag">${esc(x.tag)}</span>` : ''}${o.pick ? `<span class="po-check">${ic('check')}</span>` : ''}</div>
      <div class="po-price"><b>${money(pr('NIO'), 'NIO')}</b>${pr('USD') ? `<span>ó ${money(pr('USD'), 'USD')}</span>` : ''}<small>al mes</small></div>
      ${inc.length ? `<div class="po-chips">${list.map((n) => `<span>${esc(n)}</span>`).join('')}${list.length < inc.length ? `<span class="po-more">+${inc.length - list.length} más</span>` : o.more && inc.length > lim + 1 ? '<span class="po-more">Ver menos</span>' : ''}</div>` : ''}
      ${x.expires_at !== undefined ? `<div class="po-due ${x.expired ? 'off' : dueCls(x.expires_at)}">${ic(x.expired ? 'block' : 'check')}<span>${esc(x.expired ? 'Vencido' : dueText(x.expires_at))}</span></div>` : ''}
    </div>`;
  },
  // lista de cuentas de pago (agrupadas por moneda, con el precio en esa moneda)
  // fecha en que vencería si paga N meses (sobre lo que le queda, o desde hoy si ya venció)
  newDue(c, n) {
    const now = new Date();
    const cur = c.expires_at && !c.expired ? new Date(c.expires_at) : null;
    const b = cur && cur > now ? cur : now, d = new Date(b);
    d.setMonth(d.getMonth() + n);
    if (d.getDate() !== b.getDate()) d.setDate(0);
    return d.toISOString();
  },
  accList(c, sel, mult = 1) {
    const priceOf = (cur) => { const v = (c.prices && c.prices[cur]) || (cur === 'NIO' ? c.price : null); return v ? v * mult : v; };
    return (c.accounts || []).map((a, i) => {
      const grp = i === 0 || c.accounts[i - 1].currency !== a.currency ? `<div class="pay-grp">${a.currency === 'USD' ? `En dólares${priceOf('USD') ? ' · ' + money(priceOf('USD'), 'USD') : ''}` : `En córdobas · ${money(priceOf('NIO'), 'NIO')}`}</div>` : '';
      const bk = bankOf(a), pr = priceOf(a.currency);
      return `${grp}<div class="pay-acc ${sel === a.id ? 'on' : ''}" data-acc="${esc(a.id)}" style="--bk:${bk.color}">
        <div class="pay-acc-logo">${esc(bk.short)}</div>
        <div class="pay-acc-main">
          <div class="pay-acc-top"><b>${esc(a.label)}</b>${pr ? `<span class="pay-amt">${money(pr, a.currency)}</span>` : ''}</div>
          <div class="pay-acc-num"><span class="${String(a.number).includes('@') ? 'mail' : ''}">${esc(a.number)}</span><button class="icon-btn small cp" aria-label="Copiar">${ic('copy')}</button></div>
          <small>${esc(a.holder || c.holder || '')}</small>
        </div>
        <div class="pay-acc-check">${ic('check')}</div></div>`;
    }).join('');
  },
  // caja de pago en la pantalla de servicio vencido: el mismo pago que «Renovar», con un botón
  payBox(docId, preview) {
    const box = el(`<div class="pay-box xmas-pay pp-box">${XMAS_LIGHTS}<div class="pay-box-body"><div class="spinner" style="margin:20px auto"></div></div></div>`);
    const bodyEl = $('.pay-box-body', box);
    (async () => {
      let combos = [];
      try {
        if (preview) combos = this.ownerCombos(docId);
        else { combos = (await this.fn({ action: 'combos' })).combos || []; this.combos = combos; }
      } catch (e) { combos = []; }
      const c = combos.find((x) => x.doc_id === docId) || combos[0];
      if (!c) { box.remove(); return; }
      const nio = (c.prices && c.prices.NIO) || c.price;
      bodyEl.innerHTML = `<div class="pp-box-head">🎄 <b>Active su combo de nuevo</b></div>
        ${c.poster_mini ? `<button class="pp-box-img" data-img="${esc(c.poster)}"><img src="${esc(c.poster_mini)}" alt="${esc(c.name)}" loading="lazy" decoding="async"></button>` : this.comboCard(c, { on: true })}
        <button class="pay-send pb-go">${ic('money')}<span>Pagar y activar · ${money(nio, 'NIO')} al mes</span></button>
        <p class="pay-safe">${ic('bolt')}Elija los meses, suba su comprobante y se activa al instante.</p>`;
      const im = $('.pp-box-img', bodyEl); if (im) im.addEventListener('click', () => this.viewImg(im.dataset.img));
      $('.pb-go', bodyEl).addEventListener('click', () => (preview ? snack('Así le aparece al cliente vencido.') : this.openPay(c.doc_id)));
    })();
    return box;
  },
  // combos armados con la configuración del dueño (para vistas previas)
  ownerCombos(docId) {
    const out = [];
    const vistos = new Set();
    for (const [id, pr] of Object.entries(this.prices || {})) {
      const nm = pr.name || '';
      if (vistos.has(nm) && id !== docId) continue; // un solo combo por nombre (ej. 180)
      vistos.add(nm);
      const d = (state.docs || []).find((x) => x.id === id);
      out.push({ doc_id: id, title: d ? d.title : '', name: pr.name || (d ? d.title : 'Combo'), tag: pr.tag || '', theme: pr.theme || '', includes: pr.includes || [], price: pr.NIO || null, prices: { NIO: pr.NIO || null, USD: pr.USD || null }, poster: pr.poster || '', poster_mini: pr.poster_mini || pr.poster || '', owned: true, holder: this.holder, accounts: this.accounts || [] });
    }
    return out.sort((a, b) => (a.doc_id === docId ? -1 : b.doc_id === docId ? 1 : 0));
  },
  // texto de las formas de pago para el mensaje de cobro por WhatsApp (dueño)
  payText(docId) {
    const pr = (this.prices || {})[docId];
    if (!pr || !(this.accounts || []).length) return '';
    const lines = this.accounts.map((a) => `• ${a.label}: ${a.number}${a.holder ? ` (${a.holder})` : ''}${pr[a.currency] ? ` — ${money(pr[a.currency], a.currency)}` : ''}`);
    return `💳 *Formas de pago* (${money(pr.NIO, 'NIO')}${pr.USD ? ` ó ${money(pr.USD, 'USD')}` : ''} al mes)\n${lines.join('\n')}${this.holder ? `\nTitular: ${this.holder}` : ''}`;
  },
  // vendedor: notificaciones en el celular cuando llega un pago por revisar
  async watch() {
    const A = window.Android;
    if (this.watching || !this.owner || !A || !A.watchPayments || typeof CFG === 'undefined' || !CFG.token) return;
    this.watching = true;
    try {
      let old = ''; try { old = localStorage.getItem('hd_notify_tok') || ''; } catch (e) {}
      const r = await this.fn({ action: 'notify_token', old });
      if (r.token) { try { localStorage.setItem('hd_notify_tok', r.token); } catch (e) {} A.watchPayments(CFG.token, PAGOS_FN, r.token); }
    } catch (e) { this.watching = false; }
  },

  async send(st, body, L) {
    const err = $('.form-err', body); err.textContent = '';
    const phInput = $('.ph', body);
    const phone = String(st.phone != null ? st.phone : (phInput ? phInput.value : '')).replace(/\D/g, '').replace(/^505(?=\d{8}$)/, '');
        if (phone.length < 8) { err.textContent = 'Escriba su número de celular.'; return; }
    if (!st.file) { err.textContent = 'Elija la foto del comprobante.'; return; }
    if ([st.file].some((f) => f && f.size > 10 * 1024 * 1024)) { err.textContent = 'Una foto pesa demasiado (máximo 10 MB).'; return; }
    const pb = el(`<div><p class="pg-txt">Subiendo foto…</p><div class="progress"><div></div></div></div>`);
    const D = dialog({ title: 'Enviando comprobante', body: pb, dismiss: false, actions: [] });
    const setP = (t, v) => { $('.pg-txt', pb).textContent = t; $('.progress div', pb).style.width = Math.round(v * 100) + '%'; };
    const extOf = (f) => ((f.type || '').split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
    try {
      // comprobante
      const path = `${Auth.uid}/${Date.now()}-${rid().slice(0, 8)}.${extOf(st.file)}`;
      await this.upload(path, st.file, (p) => setP('Subiendo comprobante…', 0.05 + p * 0.25));
      let text = '';
      try {
        setP('Leyendo el comprobante…', 0.3);
        // si el teléfono es lento, no se espera más de 30 s: el servidor vuelve a leer la foto con Google
        text = await Promise.race([
          OCR.read(st.file, (p) => setP('Leyendo el comprobante… (puede tardar hasta 1 minuto)', 0.3 + p * 0.6)),
          new Promise((res) => setTimeout(() => res(''), 30000)),
        ]);
      } catch (e) { text = ''; }
      setP('Verificando el pago…', 0.95);
      const nmInput = $('.nm', body);
      const name = String(st.name != null ? st.name : (nmInput ? nmInput.value : '')).trim();
      const r = await this.fn({ action: 'submit', doc_id: st.combo.doc_id, months: st.months, method: st.acc || '', image_path: path, ocr_text: text, phone, client_name: name });
      D.close();
      const p = r.payment;
      if (p.status === 'aprobado') {
        dialog({ title: '¡Pago aprobado! ✅', text: `Se ${(p.months || 1) > 1 ? `sumaron ${p.months} meses` : 'sumó 1 mes'} a su ${this.docName(p.doc_id)}. Ahora vence el ${fmtDay(p.new_expires)}.`, dismiss: false, actions: [{ label: 'Listo', primary: true, onClick: () => { L.close(); loadHome(); } }] });
      } else {
        dialog({ title: 'Comprobante recibido', text: 'El vendedor lo revisará pronto y le avisaremos aquí, en «Mis pagos». Si hay algún problema puede escribirle desde ahí.', dismiss: false, actions: [{ label: 'Ver mis pagos', onClick: () => { L.close(); this.openMine(); } }, { label: 'Listo', primary: true, onClick: () => L.close() }] });
      }
      this.refresh();
    } catch (e) { D.close(); err.textContent = e.message; }
  },

  // ================================================================ CLIENTE: mis pagos
  async openMine() {
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>Mis pagos</h2><button class="btn-text pay-new">Pagar</button></div><div class="full-body"><div class="spinner"></div></div></div>`);
    const L = pushLayer(node);
    $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
    $('.pay-new', node).addEventListener('click', () => { L.close(); this.openPay(); });
    const body = $('.full-body', node);
    const load = async () => {
      let rows;
      try {
        if (!this.combos.length) { try { this.combos = (await this.fn({ action: 'combos' })).combos || []; } catch (e) {} }
        rows = await db.select('hd_payments', `user_id=eq.${Auth.uid}&select=id,doc_id,method,amount,currency,status,created_at,new_expires,months,review_note,unread_client&order=created_at.desc&limit=100`);
      } catch (e) { body.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; return; }
      if (!rows.length) { body.innerHTML = `<div class="empty"><h3>Aún no ha enviado pagos</h3><p>Toque «Pagar» para subir su comprobante.</p></div>`; return; }
      const labels = {}; for (const c of this.combos) for (const a of c.accounts) labels[a.id] = a.label;
      body.innerHTML = rows.map((p) => `<button class="pay-row" data-id="${p.id}">
        <div class="pay-row-txt"><div>${esc(this.docName(p.doc_id))} · ${money(p.amount, p.currency)}</div>
        <small>${esc(labels[p.method] || p.method)} · ${esc(timeAgo(p.created_at))}${p.status === 'aprobado' && p.new_expires ? ' · vence ' + esc(fmtDay(p.new_expires)) : ''}</small></div>
        ${p.unread_client ? '<span class="pay-dot"></span>' : ''}${stChip(p)}</button>`).join('');
      $$('.pay-row', body).forEach((b) => b.addEventListener('click', () => this.openPayment(+b.dataset.id, false, load)));
    };
    load();
  },

  // ================================================================ DUEÑO: bandeja de pagos
  async openAdmin(phoneFilter, docFilter) {
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>${docFilter ? 'Pagos · ' + esc(this.docName(docFilter)) : 'Pagos de clientes'}</h2><button class="icon-btn rf">${ic('refresh')}</button></div>
      <div class="pay-tools"><div class="searchbar">${ic('search')}<input type="search" placeholder="Buscar teléfono, nombre, correo o referencia"></div>
      <div class="chips"><button class="chip active" data-f="revision">En revisión</button><button class="chip" data-f="todos">Todos</button><button class="chip" data-f="aprobado">Aprobados</button><button class="chip" data-f="rechazado">Rechazados</button><button class="chip" data-f="tel">Por teléfono</button></div></div>
      <div class="full-body"><div class="spinner"></div></div></div>`);
    const L = pushLayer(node);
    $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
    const body = $('.full-body', node), q = $('input', node);
    let rows = [], f = phoneFilter ? 'todos' : 'revision';
    if (phoneFilter) { q.value = phoneFilter; }
    $$('.chip', node).forEach((c) => { c.classList.toggle('active', c.dataset.f === f); c.addEventListener('click', () => { f = c.dataset.f; $$('.chip', node).forEach((x) => x.classList.toggle('active', x === c)); draw(); }); });
    q.addEventListener('input', () => draw());
    const draw = () => {
      const s = q.value.trim().toLowerCase(), sd = s.replace(/\D/g, '');
      let list = rows.filter((p) => (!docFilter || p.doc_id === docFilter) && (!s || (sd.length >= 3 && String(p.phone).includes(sd)) || [p.client_name, p.email, p.ref].some((v) => String(v || '').toLowerCase().includes(s))));
      if (f === 'tel') {
        const g = new Map();
        for (const p of list) { const k = p.phone || '(sin teléfono)'; if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
        body.innerHTML = g.size ? [...g].map(([k, ps]) => `<button class="pay-row" data-ph="${esc(k)}"><div class="pay-row-txt"><div>${esc(k.length === 8 ? fmtPhone('505' + k) : k)} · ${esc(ps[0].client_name || ps[0].email)}</div><small>${ps.length} comprobante${ps.length === 1 ? '' : 's'} · último ${esc(timeAgo(ps[0].created_at))}</small></div>${stChip(ps[0])}</button>`).join('') : '<div class="empty"><p>No hay pagos.</p></div>';
        $$('.pay-row', body).forEach((b) => b.addEventListener('click', () => { q.value = b.dataset.ph; f = 'todos'; $$('.chip', node).forEach((x) => x.classList.toggle('active', x.dataset.f === 'todos')); draw(); }));
        return;
      }
      if (f !== 'todos') list = list.filter((p) => p.status === f);
      body.innerHTML = list.length ? list.map((p) => `<button class="pay-row" data-id="${p.id}">
        <div class="pay-row-txt"><div>${esc(p.client_name || p.email)} · ${money(p.amount, p.currency)}</div>
        <small>${esc(p.phone ? fmtPhone('505' + p.phone) : 'sin teléfono')} · ${esc(this.docName(p.doc_id))} · ${esc(this.accLabels[p.method] || p.method)} · ${esc(timeAgo(p.created_at))}${p.checks && p.checks.manual ? ' · registrado a mano' : ''}</small></div>
        ${p.unread_owner ? '<span class="pay-dot"></span>' : ''}${stChip(p)}</button>`).join('') : `<div class="empty"><p>${f === 'revision' ? 'No hay pagos por revisar. 👍' : 'No hay pagos.'}</p></div>`;
      $$('.pay-row', body).forEach((b) => b.addEventListener('click', () => this.openPayment(+b.dataset.id, true, load)));
    };
    const load = async () => {
      try {
        if (!Object.keys(this.accLabels).length) await this.refresh();
        rows = await db.select('hd_payments', `owner_id=eq.${Auth.uid}&select=id,doc_id,email,phone,client_name,method,amount,currency,status,auto,ref,checks,created_at,unread_owner&order=created_at.desc&limit=1000`);
        draw();
      } catch (e) { body.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; }
    };
    $('.rf', node).addEventListener('click', load);
    load();
  },

  // ================================================================ DUEÑO: registrar un pago a mano (con foto)
  async saveManual({ doc, email = '', phone = '', name = '', file, months = 0, method = 'manual', amount = null, note = '' }) {
    const stop = busy('Guardando foto del pago…');
    try {
      const ext = ((file.type || '').split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
      const path = `${Auth.uid}/manual-${Date.now()}-${rid().slice(0, 6)}.${ext}`;
      await this.upload(path, file);
      const acc = (this.accounts || []).find((a) => a.id === method);
      await db.insert('hd_payments', {
        doc_id: doc.id, owner_id: Auth.uid, user_id: Auth.uid, email: String(email || '').toLowerCase(),
        phone: String(phone || '').replace(/\D/g, '').replace(/^505(?=\d{8}$)/, ''), client_name: name || '',
        method, image_path: path, amount: amount == null || amount === '' ? null : Number(amount), currency: acc ? acc.currency : 'NIO',
        status: 'aprobado', auto: false, months, reasons: [], checks: { manual: true }, review_note: note || '',
        reviewed_at: new Date().toISOString(), unread_owner: 0, unread_client: 0,
      });
      stop(); snack('Foto del pago guardada en «Pagos de clientes».', 3500);
      this.refresh();
      return true;
    } catch (e) { stop(); snack('No se pudo guardar la foto: ' + e.message, 5000); return false; }
  },
  async manualDialog(doc, client, onAdd, noRenew) {
    if (!this.accounts) await this.refresh();
    let file = null;
    const accs = this.accounts || [];
    const body = el(`<div>
      <p class="pay-hint" style="padding:0;margin-top:-6px">${esc(client.client_name || client.email || (client.phone ? fmtPhone(client.phone) : 'Cliente'))} · ${esc(doc.title)}</p>
      <label class="pay-tile m-photo" style="min-height:90px;margin-bottom:12px">${ic('camera')}<b>Foto del comprobante</b><small>Obligatoria</small><input type="file" accept="image/*" hidden></label>
      <label class="field"><span>¿Dónde pagó?</span><select class="m-met">${accs.map((a) => `<option value="${esc(a.id)}">${esc(a.label)}</option>`).join('')}<option value="manual">Efectivo u otro</option></select></label>
      <label class="field"><span>Monto (opcional)</span><input class="m-amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Ej. 380"></label>
      ${noRenew ? '' : `<label class="m-add"><input type="checkbox" checked> Sumar 1 mes a su servicio</label>`}
      <p class="form-err"></p></div>`);
    const t = $('.m-photo', body), fi = $('input', t);
    fi.addEventListener('change', () => { if (fi.files && fi.files[0]) { file = fi.files[0]; t.classList.add('done'); $('b', t).textContent = 'Foto lista'; $('small', t).textContent = 'Toque para cambiarla'; } });
    dialog({ title: 'Registrar pago', body, actions: [{ label: 'Cancelar' }, { label: 'Guardar', primary: true, onClick: async () => {
      if (!file) { $('.form-err', body).textContent = 'Elija la foto del comprobante.'; return false; }
      const add = !noRenew && $('.m-add input', body).checked;
      const ok = await this.saveManual({ doc, email: client.email, phone: client.phone, name: client.client_name, file, months: add ? 1 : 0, method: $('.m-met', body).value, amount: $('.m-amt', body).value });
      if (ok && onAdd) onAdd(add);
      return true;
    } }] });
  },

  // ================================================================ DUEÑO: ver el documento como un cliente
  async clientView(d) {
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>Vista del cliente</h2><button class="btn-text cv-exp">Si vence</button></div>
      <div class="cv-note">${ic('eye')}<span>Así lo ve un cliente: solo lectura, sin copiar ni editar.</span></div>
      <div class="doc-body has-bar has-pay has-time" style="flex:1"><div class="upd-bar"><span class="upd-face" aria-hidden="true">😊</span><span class="upd-txt">Cuenta actualizada ${esc(timeAgo(d.updated_at))}</span></div>
      <div class="add-days-bar"><button class="add-days">${ic('add')}<span>Agregar más días a mi plan</span></button></div><div class="time-slot"></div></div></div>`);
    $('.time-slot', node).replaceWith(timeLeftBar(new Date(Date.now() + 30 * 86400000).toISOString()));
    $('.add-days', node).addEventListener('click', () => this.openPay(d.id, true));
    const L = pushLayer(node);
    $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
    $('.cv-exp', node).addEventListener('click', async () => {
      let h = '';
      try { await PayPage.load(); if (PayPage.has()) h = await PayPage.html(); } catch (e) {}
      expiredPage(null, null, h);
    });
    const box = $('.doc-body', node);
    const spin = el('<div class="spinner" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)"></div>');
    box.appendChild(spin);
    try {
      let content = d.content;
      if (!content || !content.trim()) { try { content = (await loadContent(d)).content || ''; } catch (e) {} }
      if (!content || !content.trim()) throw new Error('No se pudo cargar el documento. Ábralo de nuevo e intente otra vez.');
      const html = await buildViewerHtml(content);
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts allow-forms allow-presentation');
      f.setAttribute('allow', 'fullscreen; autoplay');
      docDark.frame(f);
      f.addEventListener('load', () => spin.remove());
      setTimeout(() => spin.remove(), 4000);
      f.srcdoc = html;
      box.appendChild(f);
      const chip = el(`<div class="ro-chip">${ic('lock')}Solo lectura · protegido</div>`);
      box.appendChild(chip); setTimeout(() => { chip.style.opacity = '0'; }, 2600);
    } catch (e) { spin.remove(); box.innerHTML = `<p style="padding:20px;text-align:center">${esc(e.message)}</p>`; }
  },

  // ================================================================ detalle (cliente o dueño)
  async openPayment(id, asOwner, onChange) {
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>Pago #${id}</h2></div><div class="full-body"><div class="spinner"></div></div>
      <div class="pay-chat-bar"><input class="inp" placeholder="${asOwner ? 'Escribir al cliente…' : 'Escribir al vendedor…'}" maxlength="2000"><button class="icon-btn snd">${ic('send')}</button></div></div>`);
    let timer = 0;
    const L = pushLayer(node, () => { clearInterval(timer); if (onChange) onChange(); this.refresh(); });
    $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
    const body = $('.full-body', node);
    const render = async () => {
      let p, msgs, url = '';
      try {
        [[p], msgs] = await Promise.all([
          db.select('hd_payments', `id=eq.${id}&select=*`),
          db.select('hd_payment_msgs', `payment_id=eq.${id}&select=*&order=created_at.asc`),
        ]);
        if (!p) throw new Error('No encontrado.');
        url = await this.imgUrl(p.image_path).catch(() => '');
        db.rpc('hd_pay_mark_read', { p_id: id }).catch(() => {});
      } catch (e) { body.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; return; }
      const label = this.accLabels[p.method] || ((this.combos.find((c) => c.doc_id === p.doc_id) || { accounts: [] }).accounts.find((a) => a.id === p.method) || {}).label || p.method;
      const stTxt = p.status === 'aprobado' ? `${p.auto ? 'Aprobado por el sistema' : 'Aprobado por el vendedor'}: se ${p.months > 1 ? `sumaron ${p.months} meses` : 'sumó 1 mes'}. Vence el ${fmtDay(p.new_expires)}.`
        : p.status === 'rechazado' ? (p.review_note ? 'Motivo: ' + p.review_note : 'El pago no fue aceptado.') : asOwner ? 'Revisa la foto y decide.' : 'El vendedor revisará su comprobante pronto.';
      const row = (k, v) => (v ? `<div class="info-row"><small>${esc(k)}</small><div>${v}</div></div>` : '');
      body.innerHTML = `
        <div class="pay-head">${stChip(p)}<p>${esc(stTxt)}</p>${p.review_note && p.status === 'aprobado' ? `<p>Nota: ${esc(p.review_note)}</p>` : ''}</div>
        ${url ? `<a class="pay-img" href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="Comprobante"></a>` : ''}
        ${asOwner && p.reasons && p.reasons.length ? `<div class="pay-reasons"><b>Por qué está en revisión:</b><ul>${p.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
        ${asOwner ? `<div class="pay-actions"></div><div class="sec-title">Cédula del cliente</div><div class="pay-ced-view"><p class="pay-hint">Cargando…</p></div>` : ''}
        ${asOwner ? row('Cliente', esc(p.client_name || '—') + '<br><small>' + esc(p.email) + '</small>') : ''}
        ${asOwner ? row('Celular', p.phone ? `${esc(fmtPhone('505' + p.phone))} <button class="btn-text wa-c">${ic('chat')}WhatsApp</button> <button class="btn-text all-c">Ver sus pagos</button>` : '—') : ''}
        ${row('Combo', esc(this.docName(p.doc_id)))}
        ${row('Cuenta donde pagó', esc(label))}
        ${row('Monto leído', esc(money(p.amount, p.currency)))}
        ${row('Fecha del pago', esc(p.pay_date ? fmtDay(p.pay_date + 'T12:00:00') : '—'))}
        ${row('Referencia', esc(p.ref || '—'))}
        ${row('Enviado', esc(fmtFull(p.created_at)))}
        ${asOwner && p.status === 'aprobado' ? row('Vencimiento', `${esc(p.prev_expires ? fmtDay(p.prev_expires) : 'sin fecha')} → <b>${esc(fmtDay(p.new_expires))}</b>`) : ''}
        ${asOwner ? `<details class="pay-ocr"><summary>Texto leído de la foto</summary><pre>${esc(p.ocr_text || '(no se pudo leer)')}</pre></details>` : ''}
        <div class="sec-title">Mensajes</div>
        <div class="pay-msgs">${msgs.length ? msgs.map((m) => `<div class="pay-msg ${(m.sender === 'dueno') === asOwner ? 'me' : ''}"><div>${esc(m.text)}</div><small>${esc(m.sender === 'dueno' ? 'Vendedor' : 'Cliente')} · ${esc(timeAgo(m.created_at))}</small></div>`).join('') : `<p class="pay-hint">${asOwner ? 'Sin mensajes.' : '¿Algún problema con su pago? Escríbale al vendedor aquí abajo.'}</p>`}</div>`;
      if (asOwner) {
        const box = $('.pay-actions', body);
        const btn = (t, cls, fn) => { const b = el(`<button class="${cls}">${t}</button>`); b.addEventListener('click', fn); box.appendChild(b); };
        if (p.status !== 'aprobado') btn(p.status === 'rechazado' ? 'Aprobar de todos modos' : 'Aprobar', 'btn-filled', () => this.approve(p, render));
        if (p.status === 'revision') btn('Rechazar', 'btn-text danger', () => this.reject(p, render, false));
        if (p.status === 'aprobado') btn('Anular (quitar el tiempo dado)', 'btn-text danger', () => this.reject(p, render, true));
        if (p.status !== 'aprobado') btn('Eliminar este pago', 'btn-text danger', () => this.remove(p, L));
        const wa = $('.wa-c', body); if (wa) wa.addEventListener('click', () => openWa('505' + p.phone, `Hola${p.client_name ? ' ' + p.client_name : ''}, le escribo por su pago #${p.id}.`));
        const all = $('.all-c', body); if (all) all.addEventListener('click', () => { L.close(); this.openAdmin(p.phone); });
        const cv = $('.pay-ced-view', body);
        (async () => {
          try {
            const [c] = await db.select('hd_client_ids', `user_id=eq.${p.user_id}&select=*`);
            if (!c) { cv.innerHTML = '<p class="pay-hint">Este cliente no ha subido su cédula.</p>'; return; }
            const urls = await Promise.all([c.front_path, c.back_path].filter(Boolean).map((x) => this.imgUrl(x).catch(() => '')));
            cv.innerHTML = `<div class="pay-ced-imgs">${urls.filter(Boolean).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Cédula"></a>`).join('')}</div>${c.full_name ? `<p class="pay-hint">Nombre que escribió: ${esc(c.full_name)} · subida ${esc(fmtDay(c.updated_at))}</p>` : ''}`;
          } catch (e) { cv.innerHTML = `<p class="pay-hint">${esc(e.message)}</p>`; }
        })();
      }
      const ms = $('.pay-msgs', body); if (ms && msgs.length) setTimeout(() => ms.lastElementChild && ms.lastElementChild.scrollIntoView({ block: 'end' }), 50);
    };
    const inp = $('.pay-chat-bar input', node);
    const send = async () => {
      const t = inp.value.trim(); if (!t) return;
      inp.value = '';
      try { await db.insert('hd_payment_msgs', { payment_id: id, sender: asOwner ? 'dueno' : 'cliente', text: t }); render(); }
      catch (e) { inp.value = t; snack(e.message); }
    };
    $('.snd', node).addEventListener('click', send);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
    await render();
    timer = setInterval(() => { if (document.activeElement !== inp || !inp.value) render(); }, 20000);
  },

  approve(p, done) {
    sheet({
      title: 'Aprobar pago', sub: `${p.client_name || p.email} · ${this.docName(p.doc_id)}`,
      items: [1, 2, 3].map((n) => ({ icon: 'check', label: `Sumar ${n} mes${n === 1 ? '' : 'es'}`, sub: n === 1 ? 'Se suma al tiempo que le quede' : '', onClick: async () => {
        try { await this.fn({ action: 'review', payment_id: p.id, approve: true, months: n }); snack('Pago aprobado.'); done(); } catch (e) { snack(e.message); }
      } })),
    });
  },
  async remove(p, L) {
    if (!(await confirmBox(`¿Eliminar el pago #${p.id}?`, `Se borra de tu lista de pagos${p.status === 'revision' ? ' sin aprobarlo' : ''}. El acceso del cliente no cambia.`, 'Eliminar'))) return;
    try { await db.rpc('hd_payment_delete', { p_id: p.id }); snack(`Pago #${p.id} eliminado.`); L.close(); }
    catch (e) { snack(e.message); }
  },
  async reject(p, done, wasApproved) {
    const note = await promptBox({ title: wasApproved ? 'Anular pago' : 'Rechazar pago', text: wasApproved ? 'Se le quitará el tiempo que se le sumó con este pago.' : 'El cliente verá este motivo.', label: 'Motivo', placeholder: 'Ej.: la referencia no aparece en mi cuenta', ok: wasApproved ? 'Anular' : 'Rechazar' });
    if (note === null) return;
    try { await this.fn({ action: 'review', payment_id: p.id, approve: false, note }); snack(wasApproved ? 'Pago anulado.' : 'Pago rechazado.'); done(); } catch (e) { snack(e.message); }
  },
};

window.hdOpenPagos = () => { try { if (Pagos.owner) Pagos.openAdmin(); else Pagos.openMine(); } catch (e) {} };
