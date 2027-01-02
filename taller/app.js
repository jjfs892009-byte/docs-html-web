/* Taller El Leones — clientes del taller de reparación.
   Trabaja con el servidor: el dueño y sus trabajadores comparten los mismos
   clientes, con el mismo acceso (código) de Alquiler El Leones. */
'use strict';
const CFG = window.HD_CONFIG;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };

const P = {
  mas: 'M12 5v14M5 12h14', lupa: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5', atras: 'M15 5l-7 7 7 7',
  chat: 'M4 20l1.5-4.5A8 8 0 1 1 8.5 18.5z', tel: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z',
  cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', ok: 'M5 12l5 5 9-10',
  edit: 'M4 20h4L19 9l-4-4L4 16z', basura: 'M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3M10 11v6M14 11v6', menu: 'M4 7h16M4 12h16M4 17h16',
  doc: 'M6 3h8l4 4v14H6zM9 12h6M9 16h6', estrella: 'M12 3l2.6 5.9 6.4.6-4.8 4.3 1.4 6.3L12 17.7 6 20.4l1.4-6.3L2.6 9.8l6.4-.6z',
  listo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12l2.5 2.5L16 9', salir: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', sync: 'M20 7v5h-5M20 12a8 8 0 1 0-2.2 5.5M4 17v-5h5', gente: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5'
};
const ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || ''}"/></svg>`;
let tT; function toast(t) { const n = $('#toast'); n.textContent = t; n.hidden = false; clearTimeout(tT); tT = setTimeout(() => { n.hidden = true; }, 3200); }
const waNum = (t) => { let d = String(t || '').replace(/\D/g, ''); if (d.length === 8) d = '505' + d; return d.length >= 10 && d.length <= 15 ? d : ''; };
const telV = (t) => { const d = String(t || '').replace(/\D/g, ''); const n = d.length === 11 && d.startsWith('505') ? d.slice(3) : d; return n.length === 8 ? n.slice(0, 4) + ' ' + n.slice(4) : (t || ''); };
const ESTADOS = { recibido: ['Recibido', ''], reparacion: ['En proceso', 'nar'], listo: ['Listo', 'ver'], entregado: ['Entregado', ''] };
const enTaller = (c) => c.estado === 'recibido' || c.estado === 'reparacion';
const num = (t) => { const n = parseFloat(String(t || '').replace(/[^\d.]/g, '')); return isNaN(n) ? 0 : n; };
const montoV = (n) => 'C$ ' + (Number.isInteger(n) ? n : n.toFixed(2)).toLocaleString('es-NI');
const debeDe = (c) => Math.max(0, num(c.precio) - num(c.adelanto));

async function copiar(t) {
  if (!t) return;
  try { await navigator.clipboard.writeText(t); toast('Copiado'); }
  catch (e) { try { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); toast('Copiado'); } catch (_) { toast('No se pudo copiar'); } }
}
async function compartir(file) {
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Descargado');
}

// ---------- Cuenta (compartida con Alquiler El Leones) ----------
const Auth = {
  s: LS.get('mt_sesion'), ref: null,
  get uid() { return this.s?.user?.id; },
  guardar(d) { this.s = { a: d.access_token, r: d.refresh_token, e: d.expires_at || Date.now() / 1000 + (d.expires_in || 3600), user: { id: (d.user || this.s.user).id } }; LS.set('mt_sesion', this.s); },
  async pedir(q, body) {
    let r; try { r = await fetch(`${CFG.url}/auth/v1/${q}`, { method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { throw new Error('Sin conexión a Internet.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const m = d.msg || d.error_description || d.message || ''; const e = new Error(/invalid login/i.test(m) ? 'Correo o contraseña incorrectos.' : /already|registered/i.test(m) ? 'Ese correo ya tiene cuenta. Destildá «Es mi primera vez».' : /password/i.test(m) ? 'La contraseña es muy corta o muy fácil.' : /rate|many/i.test(m) ? 'Demasiados intentos. Esperá un momento.' : `No se pudo entrar (${r.status}).`); e.status = r.status; throw e; }
    return d;
  },
  async crear(email, password) { const d = await this.pedir('signup', { email, password }); if (d.access_token) this.guardar(d); else await this.entrar(email, password); },
  async entrar(email, password) { this.guardar(await this.pedir('token?grant_type=password', { email, password })); },
  async token(forzar) {
    if (!this.s) throw new Error('Entrá con tu cuenta.');
    if (forzar || this.s.e - 90 < Date.now() / 1000) {
      this.ref ||= this.pedir('token?grant_type=refresh_token', { refresh_token: this.s.r }).then((d) => this.guardar(d)).catch((e) => { if ([400, 401, 403].includes(e.status)) { this.salir(); ver(); } throw e; }).finally(() => { this.ref = null; });
      await this.ref;
    }
    return this.s.a;
  },
  salir() { this.s = null; LS.del('mt_sesion'); D.listo = false; D.dueno = false; D.cli = []; }
};
async function api(ruta, o = {}, otra = true) {
  const h = { apikey: CFG.key, Authorization: 'Bearer ' + await Auth.token(), 'Content-Type': 'application/json' };
  if (o.dev) h.Prefer = 'return=representation';
  let r; try { r = await fetch(CFG.url + ruta, { method: o.m || 'GET', headers: h, cache: 'no-store', body: o.b === undefined ? undefined : JSON.stringify(o.b) }); } catch (e) { throw new Error('Sin conexión a Internet.'); }
  if (r.status === 401 && otra) { await Auth.token(true); return api(ruta, o, false); }
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
  if (!r.ok) throw new Error(/row-level/i.test(d?.message || '') ? 'Esta cuenta no tiene permiso en el taller.' : d?.code === 'P0001' ? d.message : `No se pudo guardar (${r.status}). ${d?.message || ''}`);
  return d;
}
const tb = {
  leer: async (t, q) => { const out = []; for (let i = 0; ; i += 1000) { const r = await api(`/rest/v1/${t}?${q}&limit=1000&offset=${i}`); out.push(...r); if (r.length < 1000) return out; } },
  crear: async (t, b) => (await api(`/rest/v1/${t}`, { m: 'POST', b, dev: 1 }))[0],
  cambiar: async (t, id, b) => { const r = await api(`/rest/v1/${t}?id=eq.${id}`, { m: 'PATCH', b, dev: 1 }); if (!r[0]) throw new Error('Ese registro ya no existe.'); return r[0]; },
  borrar: (t, id) => api(`/rest/v1/${t}?id=eq.${id}`, { m: 'DELETE' })
};

// ---------- Datos ----------
const D = { listo: false, dueno: false, cli: [], ultima: 0 };
const S = { ruta: '', filtro: 'taller', busca: '', promoMsg: '', promoImg: null };
let vuelta = 0;
async function cargar(valido = () => true) {
  const uid = Auth.uid;
  const ac = await api('/rest/v1/rpc/mt_acceso', { m: 'POST', b: {} });
  if (Auth.uid !== uid || !valido()) return false;
  if (!ac || ac.rol === 'policia') { Auth.salir(); throw new Error('Esta cuenta no tiene permiso. Si Javier te dio un código, usalo para entrar.'); }
  const cli = await tb.leer('tl_clientes', 'select=*&order=creado.desc');
  if (Auth.uid !== uid || !valido()) return false;
  Object.assign(D, { dueno: ac.rol === 'dueno', cli, listo: true, ultima: Date.now() });
  return true;
}
async function recargar() { const v = ++vuelta; try { await cargar(() => v === vuelta); } catch (e) { toast(e.message); } }

// ---------- Navegación / vistas ----------
function ir(h) { S.ruta = h; pintarRuta(); }
function pinta(titulo, cuerpo, { atras = false, extra = '' } = {}) {
  $('#app').innerHTML = `<header>${atras ? `<button data-atras aria-label="Atrás">${ic('atras')}</button>` : `<img class="lion" src="leon-foto.jpg" alt="">`}<h1>${esc(titulo)}</h1>${extra}</header><main>${cuerpo}</main>`;
  const b = $('[data-atras]'); if (b) b.onclick = () => ir(atras === true ? '' : atras);
}
function pintarRuta() {
  const [p, id] = S.ruta.split('/');
  if (p === 'nuevo') return vForm(null);
  if (p === 'editar') return vForm(D.cli.find((c) => c.id === id));
  if (p === 'cliente') { const c = D.cli.find((x) => x.id === id); if (c) return vFicha(c); }
  if (p === 'difusion') return vDifusion();
  return vInicio();
}

async function ver() {
  const v = ++vuelta;
  if (!Auth.s) return pEntrar();
  if (!D.listo) {
    pinta('Taller El Leones', '<p class="vac">Cargando…</p>');
    try { if (!await cargar(() => v === vuelta)) return; }
    catch (e) { if (v !== vuelta) return; if (!Auth.s) return pEntrar(e.message); pinta('Taller El Leones', `<div class="vac"><p>${esc(e.message)}</p><button class="btn" id="re" style="max-width:240px;margin:14px auto">Probar otra vez</button></div>`); $('#re').onclick = ver; return; }
    if (v !== vuelta) return;
  }
  pintarRuta();
}

// ---------- Entrar ----------
function pEntrar(err = '') {
  pinta('Taller El Leones', `<form class="ent card" id="f">
    <img src="leon-foto.jpg" alt="León El Leones" style="width:88px;height:88px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 4px;box-shadow:0 3px 10px rgba(0,0,0,.3)">
    <h2 style="text-align:center;margin:4px 0 2px">Taller El Leones</h2>
    <p class="mut ch" style="text-align:center;margin-bottom:14px">Entrá con tu correo y contraseña. Si Javier te dio un código, usalo para vincular tu cuenta.</p>
    <label class="c">Correo<input type="email" id="m" autocomplete="username" required value="${esc(LS.get('mt_correo') || '')}"></label>
    <label class="c">Contraseña<input type="password" id="p" autocomplete="current-password" required></label>
    <div id="tr" hidden>
      <label class="c">Código de Javier<input id="k" autocomplete="off" autocapitalize="characters" maxlength="20"></label>
      <label class="chk"><input type="checkbox" id="nv"><span>Es mi primera vez<br><small class="mut">Se crea tu cuenta con este correo y la contraseña que escribás.</small></span></label>
    </div>
    <p class="mut" style="color:var(--rojo);min-height:18px" id="err">${esc(err)}</p>
    <button class="btn p" id="go">Entrar</button>
    <button type="button" class="btn" id="sk" style="margin-top:8px">Tengo un código de Javier</button>
  </form>`);
  $('#sk').onclick = () => { $('#tr').hidden = !$('#tr').hidden; };
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const b = $('#go'); b.disabled = true; b.textContent = 'Entrando…';
    try {
      const m = $('#m').value.trim().toLowerCase(), k = $('#k').value.trim();
      if (!$('#tr').hidden && !k && $('#nv').checked) throw new Error('Escribí el código que te dio Javier.');
      await ($('#nv').checked && k ? Auth.crear(m, $('#p').value) : Auth.entrar(m, $('#p').value));
      LS.set('mt_correo', m);
      if (k) { let ok = false; try { ok = await api('/rest/v1/rpc/mt_equipo_entrar', { m: 'POST', b: { p_codigo: k } }); } finally { if (!ok) Auth.salir(); } if (!ok) { throw new Error('Ese código no sirve o ya venció. Pedile otro a Javier.'); } }
      ver();
    } catch (x) { $('#err').textContent = x.message; b.disabled = false; b.textContent = 'Entrar'; }
  };
}

// ---------- Inicio ----------
function vInicio() {
  const cnt = { taller: D.cli.filter(enTaller).length, listo: D.cli.filter((c) => c.estado === 'listo').length, entregado: D.cli.filter((c) => c.estado === 'entregado').length, todos: D.cli.length };
  pinta('Taller El Leones', `
    <div class="busca">${ic('lupa')}<input type="search" id="q" placeholder="Buscar por nombre, número o falla" value="${esc(S.busca)}"></div>
    <div class="tabs cuatro" id="tabs">
      <button data-f="taller"><b>${cnt.taller}</b>En taller</button>
      <button data-f="listo"><b>${cnt.listo}</b>Listos</button>
      <button data-f="entregado"><b>${cnt.entregado}</b>Entregados</button>
      <button data-f="todos"><b>${cnt.todos}</b>Todos</button>
    </div>
    ${D.dueno ? '' : '<p class="mut ch" style="margin:-4px 0 8px">Trabajador · podés registrar y marcar listos.</p>'}
    <div id="li"></div>
    <button class="btn p mas" id="nu">${ic('mas')}Cliente</button>
  `, { extra: `<button id="prom" aria-label="Escribir a todos">${ic('chat')}</button><button id="act" aria-label="Actualizar">${ic('sync')}</button><button id="men" aria-label="Menú">${ic('menu')}</button>` });
  const pintarLista = () => {
    const q = S.busca.trim().toLowerCase();
    let base = q ? D.cli : (S.filtro === 'taller' ? D.cli.filter(enTaller) : S.filtro === 'todos' ? D.cli : D.cli.filter((c) => c.estado === S.filtro));
    if (q) base = base.filter((c) => [c.nombre, c.tel1, c.tel2, c.falla, c.equipo, c.tecnico].join(' ').toLowerCase().includes(q));
    $$('#tabs button').forEach((b) => b.classList.toggle('on', !q && b.dataset.f === S.filtro));
    $('#li').innerHTML = base.map(fila).join('') || `<p class="vac">${q ? 'Nadie con «' + esc(S.busca) + '».' : S.filtro === 'taller' ? 'No hay equipos en el taller.' : 'Nada por aquí todavía.'}</p>`;
  };
  const fila = (c) => {
    const e = ESTADOS[c.estado] || ESTADOS.recibido;
    const foto = c.foto_data ? `<img class="foto" src="${esc(c.foto_data)}" alt="">` : `<div class="foto ph">${ic('cam')}</div>`;
    return `<button class="it" data-id="${c.id}">${foto}<span class="txt"><b>${c.especial ? '⭐ ' : ''}${esc(c.nombre || 'Sin nombre')}</b><small>${esc([telV(c.tel1), c.falla].filter(Boolean).join(' · ') || 'Sin datos')}</small></span><span class="et ${e[1]}">${e[0]}</span></button>`;
  };
  pintarLista();
  $('#q').oninput = (ev) => { S.busca = ev.target.value; pintarLista(); };
  $('#tabs').onclick = (ev) => { const b = ev.target.closest('[data-f]'); if (b) { S.filtro = b.dataset.f; S.busca = ''; $('#q').value = ''; pintarLista(); } };
  $('#li').onclick = (ev) => { const b = ev.target.closest('[data-id]'); if (b) ir('cliente/' + b.dataset.id); };
  $('#nu').onclick = () => ir('nuevo');
  $('#prom').onclick = () => ir('difusion');
  $('#men').onclick = menu;
  $('#act').onclick = async () => { $('#act').classList.add('gira'); await recargar(); if (S.ruta === '') pintarRuta(); };
}
function menu() {
  const d = dlg(`<h2>Menú</h2>
    <button class="btn" id="m-num">${ic('doc')}Extraer todos los números</button>
    <button class="btn" id="m-prom" style="margin-top:8px">${ic('chat')}Escribir a todos (ofertas)</button>
    ${D.dueno ? `<button class="btn" id="m-eq" style="margin-top:8px">${ic('gente')}Quién puede entrar (equipo)</button>` : ''}
    <button class="btn" id="m-out" style="margin-top:8px">${ic('salir')}Cerrar sesión</button>
    <button class="btn" data-x style="margin-top:12px">Cerrar</button>`);
  $('#m-num', d).onclick = () => { d.close(); extraerNumeros(); };
  $('#m-prom', d).onclick = () => { d.close(); ir('difusion'); };
  if ($('#m-eq', d)) $('#m-eq', d).onclick = () => { d.close(); toast('El equipo se administra desde Alquiler El Leones (mismo código).'); };
  $('#m-out', d).onclick = async () => { d.close(); if (await preguntar('¿Cerrar sesión?', 'Vas a necesitar tu contraseña para volver a entrar.', 'Cerrar sesión')) { Auth.salir(); ver(); } };
}

// ---------- Formulario ----------
function vForm(c0) {
  const c = c0 ? { ...c0 } : { nombre: '', tel1: '', tel2: '', equipo: '', falla: '', tecnico: LS.get('tl_tecnico') || '', patron: '', precio: '', estado: 'recibido', especial: false, foto_data: null };
  let foto = c.foto_data || null;
  pinta(c0 ? 'Editar cliente' : 'Cliente nuevo', `
    <form id="f">
      <div class="card"><div id="fotobox"></div><button type="button" class="btn" id="btn-foto">${ic('cam')}Foto del celular</button><input type="file" id="file-foto" accept="image/*" capture="environment" hidden></div>
      <div class="card">
        <label class="c">Nombre completo del cliente<input id="nombre" maxlength="120" autocomplete="off" value="${esc(c.nombre)}" required></label>
        <div class="dos"><label class="c">Número 1<input id="tel1" type="tel" maxlength="30" autocomplete="off" value="${esc(c.tel1)}"></label><label class="c">Número 2 (referencia)<input id="tel2" type="tel" maxlength="30" autocomplete="off" value="${esc(c.tel2)}"></label></div>
        <label class="c">Equipo (marca y modelo)<input id="equipo" maxlength="80" autocomplete="off" placeholder="Ej: Samsung A15" value="${esc(c.equipo)}"></label>
        <label class="c">Falla del celular<textarea id="falla" rows="2" maxlength="400">${esc(c.falla)}</textarea></label>
        <label class="c">Técnico que recibió<input id="tecnico" maxlength="60" autocomplete="off" placeholder="Quién recibió el equipo" value="${esc(c.tecnico || '')}"></label>
      </div>
      <div class="card">
        <div class="mut ch" style="margin-bottom:6px">Patrón o contraseña del equipo (opcional)</div>
        <div class="pd-tabs"><button type="button" class="pd-tab" data-pd="dibujo">Dibujar patrón</button><button type="button" class="pd-tab" data-pd="clave">Escribir clave</button></div>
        <div id="pd-dibujo">
          <div class="pd-grid" id="pd-grid">
            <svg class="pd-lineas" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline id="pd-poly" fill="none" stroke="#1c5fbf" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points=""/></svg>
            <div class="pd-dots" id="pd-dots">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((nn) => `<div class="pd-dot" data-n="${nn}">${nn}</div>`).join('')}</div>
          </div>
          <div class="pd-info"><span class="mut ch" id="pd-orden">Deslizá el dedo uniendo los puntos.</span><button type="button" class="btn" id="pd-borrar" style="width:auto;min-height:36px;padding:4px 14px;flex:none">Borrar</button></div>
        </div>
        <div id="pd-clave" hidden><label class="c">Clave o contraseña del equipo<input id="patron-clave" maxlength="60" autocomplete="off" placeholder="Ej: la contraseña del teléfono" value=""></label></div>
        <input type="hidden" id="patron" value="${esc(c.patron)}">
        <div class="dos"><label class="c">Total del trabajo (C$)<input id="precio" inputmode="decimal" maxlength="20" value="${esc(c.precio)}"></label><label class="c">Adelanto (C$)<input id="adelanto" inputmode="decimal" maxlength="20" value="${esc(c.adelanto || '')}"></label></div>
        <div class="ln" style="border-top:0;font-weight:600"><span>Debe (se calcula solo)</span><span id="debe">C$ 0</span></div>
        <label class="c">Estado<select id="estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${c.estado === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
        <label class="c">Observación (opcional)<textarea id="observacion" rows="2" maxlength="500" placeholder="Notas del trabajo, repuestos, detalles…">${esc(c.observacion || '')}</textarea></label>
        <label class="chk"><input type="checkbox" id="especial" ${c.especial ? 'checked' : ''}><span>Cliente de carácter especial<br><small class="mut">Se le atiende igual, pero no recibe ofertas.</small></span></label>
      </div>
      <button class="btn p" id="guardar">${ic('ok')}Guardar</button>
      ${c0 && D.dueno ? `<button type="button" class="btn r" id="borrar" style="margin-top:8px">${ic('basura')}Borrar cliente</button>` : ''}
    </form>
  `, { atras: c0 ? 'cliente/' + c0.id : true });
  const pintarFoto = () => { const box = $('#fotobox'); if (foto) { box.innerHTML = `<img class="foto-big" src="${esc(foto)}" alt=""><button type="button" class="btn" id="quita-foto" style="margin-bottom:8px">Quitar foto</button>`; $('#quita-foto').onclick = () => { foto = null; pintarFoto(); }; } else box.innerHTML = ''; };
  pintarFoto();
  $('#btn-foto').onclick = () => $('#file-foto').click();
  $('#file-foto').onchange = async (ev) => { const f = ev.target.files[0]; if (f) { try { foto = await achicarDataURL(f); pintarFoto(); } catch (e) { toast('No se pudo leer la foto'); } } ev.target.value = ''; };
  const calcDebe = () => { const d = Math.max(0, num($('#precio').value) - num($('#adelanto').value)); const el = $('#debe'); el.textContent = d > 0 ? montoV(d) : 'Pagado'; el.style.color = d > 0 ? 'var(--rojo)' : 'var(--verde)'; };
  $('#precio').oninput = calcDebe; $('#adelanto').oninput = calcDebe; calcDebe();
  montarPatron(c.patron);
  $('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const nombre = $('#nombre').value.trim(); if (!nombre) return toast('Escribí el nombre');
    const b = $('#guardar'); b.disabled = true; b.innerHTML = ic('sync', 'gira') + '<span>Guardando…</span>';
    const reg = { nombre, tel1: $('#tel1').value.trim(), tel2: $('#tel2').value.trim(), equipo: $('#equipo').value.trim(), falla: $('#falla').value.trim(), tecnico: $('#tecnico').value.trim(), patron: $('#patron').value.trim(), precio: $('#precio').value.trim(), adelanto: $('#adelanto').value.trim(), observacion: $('#observacion').value.trim(), estado: $('#estado').value, especial: $('#especial').checked, foto_data: foto, actualizado: new Date().toISOString() };
    try {
      const g = c0 ? await tb.cambiar('tl_clientes', c0.id, reg) : await tb.crear('tl_clientes', reg);
      const i = D.cli.findIndex((x) => x.id === g.id); if (i >= 0) D.cli[i] = g; else D.cli.unshift(g);
      if (reg.tecnico) LS.set('tl_tecnico', reg.tecnico);
      toast('Guardado'); ir('cliente/' + g.id);
    } catch (e) { toast(e.message); b.disabled = false; b.innerHTML = ic('ok') + 'Guardar'; }
  };
  if ($('#borrar')) $('#borrar').onclick = async () => { if (!await preguntar('¿Borrar este cliente?', 'No se puede recuperar.', 'Borrar')) return; try { await tb.borrar('tl_clientes', c0.id); D.cli = D.cli.filter((x) => x.id !== c0.id); toast('Borrado'); ir(''); } catch (e) { toast(e.message); } };
}

// ---------- Ficha ----------
function vFicha(c) {
  const e = ESTADOS[c.estado] || ESTADOS.recibido, w1 = waNum(c.tel1);
  pinta(c.nombre || 'Cliente', `
    ${c.foto_data ? `<img class="foto-big" src="${esc(c.foto_data)}" alt="foto del equipo">` : ''}
    <div class="card">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px"><b style="font-size:19px;flex:1">${c.especial ? '⭐ ' : ''}${esc(c.nombre)}</b><span class="et ${e[1]}">${e[0]}</span></div>
      ${c.equipo ? `<div class="ln"><span>Equipo</span><span>${esc(c.equipo)}</span></div>` : ''}
      <div class="ln"><span>Falla</span><span>${esc(c.falla || '—')}</span></div>
      ${c.tecnico ? `<div class="ln"><span>Recibido por</span><span>${esc(c.tecnico)}</span></div>` : ''}
      ${c.precio ? `<div class="ln"><span>Total del trabajo</span><span>C$ ${esc(c.precio)}</span></div>` : ''}
      ${c.adelanto ? `<div class="ln"><span>Adelanto</span><span>C$ ${esc(c.adelanto)}</span></div>` : ''}
      ${(c.precio || c.adelanto) ? `<div class="ln"><span>Debe</span><span style="color:${debeDe(c) > 0 ? 'var(--rojo)' : 'var(--verde)'}">${debeDe(c) > 0 ? montoV(debeDe(c)) : 'Pagado'}</span></div>` : ''}
      ${c.tel1 ? `<div class="ln"><span>Número 1</span><span>${esc(telV(c.tel1))}</span></div>` : ''}
      ${c.tel2 ? `<div class="ln"><span>Número 2</span><span>${esc(telV(c.tel2))}</span></div>` : ''}
      ${c.observacion ? `<div class="ln"><span>Observación</span><span>${esc(c.observacion)}</span></div>` : ''}
      ${c.especial ? `<div class="ln"><span>Carácter especial</span><span>No recibe ofertas</span></div>` : ''}
    </div>
    ${c.patron ? `<div class="card"><div class="mut ch" style="margin-bottom:6px">Patrón / contraseña</div>${patronHtml(c.patron)}</div>` : ''}
    <div class="fila" style="margin-bottom:8px">${w1 ? `<a class="btn" href="https://wa.me/${w1}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a><a class="btn" href="tel:+${w1}">${ic('tel')}Llamar</a>` : '<span class="mut ch">Sin número para escribir.</span>'}</div>
    ${c.estado !== 'entregado' ? `<button class="btn ok" id="listo">${ic('listo')}${c.estado === 'listo' ? 'Avisar que está listo' : 'Marcar listo y avisar'}</button>` : ''}
    ${c.estado === 'listo' ? `<button class="btn" id="entregar" style="margin-top:8px">${ic('ok')}Marcar entregado</button>` : ''}
    <div class="fila" style="margin-top:8px"><button class="btn" id="editar">${ic('edit')}Editar</button></div>
  `, { atras: true });
  const guardarEstado = async (estado) => { try { const g = await tb.cambiar('tl_clientes', c.id, { estado, actualizado: new Date().toISOString() }); const i = D.cli.findIndex((x) => x.id === c.id); if (i >= 0) D.cli[i] = g; return g; } catch (e) { toast(e.message); return null; } };
  if ($('#listo')) $('#listo').onclick = async () => {
    let cc = c; if (c.estado !== 'listo') { const g = await guardarEstado('listo'); if (!g) return; cc = g; }
    if (w1) { const msg = `Hola ${(cc.nombre || '').split(' ')[0]} 🦁, le saluda el Taller El Leones. Su ${cc.equipo || 'celular'} ya está listo para retirar. ¡Gracias por su confianza!`; window.open(`https://wa.me/${w1}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener'); }
    else toast('Marcado como listo (no hay número para avisar)');
    ir('cliente/' + cc.id);
  };
  if ($('#entregar')) $('#entregar').onclick = async () => { const g = await guardarEstado('entregado'); if (g) { toast('Entregado'); ir('cliente/' + g.id); } };
  $('#editar').onclick = () => ir('editar/' + c.id);
}
// Widget para dibujar el patrón con el dedo (o escribir una clave).
function montarPatron(valor) {
  const hidden = $('#patron'), grid = $('#pd-grid'), poly = $('#pd-poly'), orden = $('#pd-orden');
  const dots = $$('#pd-dots .pd-dot');
  const coord = (n) => ({ x: 16.67 + ((n - 1) % 3) * 33.33, y: 16.67 + Math.floor((n - 1) / 3) * 33.33 });
  let seq = [];
  const pintar = () => {
    dots.forEach((d) => d.classList.toggle('on', seq.includes(+d.dataset.n)));
    poly.setAttribute('points', seq.map((n) => { const c = coord(n); return c.x + ',' + c.y; }).join(' '));
    orden.textContent = seq.length ? 'Patrón: ' + seq.join(' → ') : 'Deslizá el dedo uniendo los puntos.';
    hidden.value = seq.join('-');
  };
  const poner = (valorTexto) => { const p = String(valorTexto || '').replace(/\D/g, '').split('').map(Number).filter((n) => n >= 1 && n <= 9); seq = [...new Set(p)]; pintar(); };
  // hit-test: ¿sobre qué punto está el dedo?
  const puntoEn = (x, y) => {
    for (const d of dots) { const r = d.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (Math.hypot(x - cx, y - cy) < r.width * 0.9) return +d.dataset.n; }
    return 0;
  };
  let dibujando = false;
  const tomar = (x, y) => { const n = puntoEn(x, y); if (n && !seq.includes(n)) { seq.push(n); pintar(); } };
  grid.addEventListener('pointerdown', (e) => { dibujando = true; seq = []; try { grid.setPointerCapture(e.pointerId); } catch (_) {} tomar(e.clientX, e.clientY); e.preventDefault(); });
  grid.addEventListener('pointermove', (e) => { if (dibujando) { tomar(e.clientX, e.clientY); e.preventDefault(); } });
  const fin = () => { dibujando = false; };
  grid.addEventListener('pointerup', fin); grid.addEventListener('pointercancel', fin);
  $('#pd-borrar').onclick = () => { seq = []; pintar(); };
  // cambio de pestaña dibujar / clave
  const clave = $('#patron-clave');
  const modo = (m) => {
    $$('.pd-tab').forEach((b) => b.classList.toggle('on', b.dataset.pd === m));
    $('#pd-dibujo').hidden = m !== 'dibujo';
    $('#pd-clave').hidden = m !== 'clave';
    if (m === 'dibujo') pintar(); else hidden.value = clave.value.trim();
  };
  $$('.pd-tab').forEach((b) => b.onclick = () => modo(b.dataset.pd));
  clave.oninput = () => { hidden.value = clave.value.trim(); };
  // cargar valor existente
  const digitos = String(valor || '').replace(/\D/g, '');
  const esPatron = digitos.length >= 2 && new Set(digitos.split('')).size === digitos.length && !/[^1-9]/.test(digitos) && digitos.length === String(valor || '').replace(/[^0-9]/g, '').length && !/[a-zA-Z]/.test(String(valor || ''));
  if (valor && esPatron) { poner(valor); modo('dibujo'); }
  else if (valor) { clave.value = valor; modo('clave'); }
  else modo('dibujo');
}
function patronHtml(p) {
  const pts = String(p).replace(/\D/g, '').split('').map(Number).filter((n) => n >= 1 && n <= 9);
  if (pts.length >= 2 && pts.length <= 9 && new Set(pts).size === pts.length) {
    return `<div class="patron-pts">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => { const i = pts.indexOf(n); return `<div class="pt ${i >= 0 ? 'on' : ''}">${i >= 0 ? i + 1 : ''}</div>`; }).join('')}</div><p class="hint">Orden del patrón: ${pts.join(' → ')}</p>`;
  }
  return `<div class="pill">${esc(p)}</div>`;
}

// ---------- Escribir a todos ----------
function destinatarios() {
  const map = new Map();
  for (const c of D.cli) {
    if (c.especial) continue;
    const n1 = waNum(c.tel1), n2 = waNum(c.tel2);
    if (n1 && !map.has(n1)) map.set(n1, c.nombre || 'Cliente');
    if (n2 && !map.has(n2)) map.set(n2, (c.nombre || 'Cliente') + ' · 2º número');
  }
  return [...map.entries()].map(([telefono, nombre]) => ({ telefono, nombre }));
}
const vcf = (l) => l.map((x, i) => `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${(x.nombre || 'Cliente ' + (i + 1)).replace(/[\r\n]/g, ' ')}\r\nTEL;TYPE=CELL:+${x.telefono}\r\nEND:VCARD`).join('\r\n');
function extraerNumeros() {
  const l = destinatarios(); if (!l.length) return toast('No hay números');
  const d = dlg(`<h2>Números de clientes</h2><p class="mut ch">${l.length} números (número 1 y referencia de cada cliente; sin los de carácter especial).</p><button class="btn" id="cn">${ic('doc')}Copiar números</button><button class="btn" id="vc" style="margin-top:8px">${ic('doc')}Descargar contactos (.vcf)</button><button class="btn" data-x style="margin-top:12px">Cerrar</button>`);
  $('#cn', d).onclick = () => copiar(l.map((x) => '+' + x.telefono).join(', '));
  $('#vc', d).onclick = () => compartir(new File([vcf(l)], 'Clientes-Taller.vcf', { type: 'text/vcard' }));
}
function vDifusion() {
  pinta('Escribir a todos', `
    <p class="mut">Mandales una oferta a tus clientes del taller. Incluye el <b>número 1 y el de referencia</b> de cada cliente. <b>No se incluye</b> a los de carácter especial.</p>
    <div class="card"><label class="c">Mensaje<textarea id="pm" rows="4" maxlength="1000" placeholder="Hola, en el Taller El Leones tenemos…">${esc(S.promoMsg)}</textarea></label><div id="pimg"></div><button type="button" class="btn" id="pfoto">${ic('cam')}Agregar imagen (opcional)</button><input type="file" id="pfile" accept="image/*" hidden></div>
    <div class="busca" style="justify-content:center"><span class="mut ch" id="pcount"></span></div>
    <button class="btn p" id="penviar">${ic('chat')}Enviar por WhatsApp</button>
    <div class="fila" style="margin-top:8px"><button class="btn" id="pcopia">${ic('doc')}Copiar números</button><button class="btn" id="pvcf">${ic('doc')}Descargar contactos</button></div>
    <p class="hint" style="margin-top:10px">Para mandarlo a todos de una: tocá <b>Copiar números</b> o <b>Descargar contactos</b> y en WhatsApp creá una <b>lista de difusión</b>. Abajo también podés escribirle a cada uno.</p>
    <div id="plist" style="margin-top:8px"></div>
  `, { atras: true });
  const pintarImg = () => { const box = $('#pimg'); if (S.promoImg) { const u = URL.createObjectURL(S.promoImg); box.innerHTML = `<div class="fila" style="align-items:center;margin:8px 0"><img class="thumb" src="${u}" alt=""><button type="button" class="btn" id="pquita">Quitar imagen</button></div>`; $('#pquita').onclick = () => { S.promoImg = null; pintarImg(); }; } else box.innerHTML = ''; };
  const refrescar = () => { const l = destinatarios(); $('#pcount').textContent = l.length + (l.length === 1 ? ' destinatario' : ' destinatarios'); $('#plist').innerHTML = l.map((d) => `<button class="it" data-wa="${d.telefono}"><span class="txt"><b>${esc(d.nombre)}</b><small>${esc(telV(d.telefono))}</small></span>${ic('chat')}</button>`).join('') || '<p class="vac">No hay números guardados.</p>'; };
  pintarImg(); refrescar();
  $('#pm').oninput = (e) => { S.promoMsg = e.target.value; };
  $('#pfoto').onclick = () => $('#pfile').click();
  $('#pfile').onchange = (e) => { const f = e.target.files[0]; if (f) { S.promoImg = f; pintarImg(); } e.target.value = ''; };
  $('#pcopia').onclick = () => { const l = destinatarios(); if (!l.length) return toast('No hay números'); copiar(l.map((d) => '+' + d.telefono).join(', ')); };
  $('#pvcf').onclick = () => { const l = destinatarios(); if (!l.length) return toast('No hay números'); compartir(new File([vcf(l)], 'Clientes-Taller.vcf', { type: 'text/vcard' })); };
  $('#penviar').onclick = async () => { const l = destinatarios(); if (!l.length) return toast('No hay a quién escribir'); if (S.promoImg) { try { if (S.promoMsg) await copiar(S.promoMsg); await compartir(new File([S.promoImg], 'promo.jpg', { type: S.promoImg.type || 'image/jpeg' })); toast('Elegí WhatsApp y tu lista de difusión; el texto quedó copiado.'); } catch (e) { toast('No se pudo compartir'); } } else window.open('https://wa.me/?text=' + encodeURIComponent(S.promoMsg), '_blank', 'noopener'); };
  $('#plist').onclick = (e) => { const b = e.target.closest('[data-wa]'); if (b) window.open('https://wa.me/' + b.dataset.wa + (S.promoMsg ? '?text=' + encodeURIComponent(S.promoMsg) : ''), '_blank', 'noopener'); };
}

// ---------- imágenes ----------
function achicarDataURL(file, max = 1100, calidad = 0.72) {
  return new Promise((ok, no) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(u); let { width: w, height: h } = img; if (w > max || h > max) { const r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); } const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h); ok(cv.toDataURL('image/jpeg', calidad)); };
    img.onerror = () => { URL.revokeObjectURL(u); no(new Error('imagen')); };
    img.src = u;
  });
}

// ---------- diálogos ----------
function dlg(html) { const d = document.createElement('dialog'); d.innerHTML = html; document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target.closest('[data-x]') || e.target === d) d.close(); }); d.showModal(); return d; }
const preguntar = (t, p, si = 'Sí', no = 'Cancelar') => new Promise((ok) => { let r = false; const d = dlg(`<h2>${esc(t)}</h2><p class="mut">${esc(p)}</p><div class="fila"><button class="btn" data-x>${esc(no)}</button><button class="btn r" id="si">${esc(si)}</button></div>`); $('#si', d).onclick = () => { r = true; d.close(); }; d.addEventListener('close', () => ok(r)); });

// ---------- arranque ----------
document.addEventListener('visibilitychange', () => { if (!document.hidden && Auth.s && D.listo && Date.now() - D.ultima > 15000) recargar().then(() => { if (S.ruta === '') pintarRuta(); }); });
ver();
