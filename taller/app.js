/* Taller El Leones — registro de clientes del taller de reparación.
   Todo se guarda en el mismo celular (IndexedDB), con la foto del equipo.
   No necesita internet ni cuenta. */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WA_DEFECTO = '50588449696';

// ------- iconos -------
const P = {
  mas: 'M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2z',
  lupa: 'M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z',
  atras: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z',
  chat: 'M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z',
  tel: 'M6.62 10.79a15.5 15.5 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24 11.4 11.4 0 0 0 3.57.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2z',
  cam: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2H9z',
  ok: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75z',
  basura: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z',
  menu: 'M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm2 16H8v-2h8zm0-4H8v-2h8zm-3-5V3.5L18.5 9z',
  estrella: 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  listo: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8z'
};
const ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || ''}"/></svg>`;

// ------- util -------
let tT; function toast(t) { const n = $('#toast'); n.textContent = t; n.hidden = false; clearTimeout(tT); tT = setTimeout(() => { n.hidden = true; }, 3200); }
const waNum = (t) => { let d = String(t || '').replace(/\D/g, ''); if (d.length === 8) d = '505' + d; return d.length >= 10 && d.length <= 15 ? d : ''; };
const telV = (t) => { const d = String(t || '').replace(/\D/g, ''); const n = d.length === 11 && d.startsWith('505') ? d.slice(3) : d; return n.length === 8 ? n.slice(0, 4) + ' ' + n.slice(4) : (t || ''); };
const ESTADOS = { recibido: ['Recibido', 'rec'], reparacion: ['En reparación', 'rep'], listo: ['Listo', 'lis'], entregado: ['Entregado', 'ent'] };
async function copiar(t) {
  if (!t) return;
  try { await navigator.clipboard.writeText(t); toast('Copiado'); }
  catch (e) { try { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); toast('Copiado'); } catch (_) { toast('No se pudo copiar'); } }
}
const NAT = window.TallerApp || null;
async function compartir(file) {
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Descargado');
}

// ------- base de datos (IndexedDB) -------
const DB = {
  db: null,
  abrir() {
    return new Promise((ok, no) => {
      const r = indexedDB.open('taller-leones', 1);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('clientes')) d.createObjectStore('clientes', { keyPath: 'id' }); };
      r.onsuccess = () => { this.db = r.result; ok(); };
      r.onerror = () => no(r.error);
    });
  },
  _tx(modo) { return this.db.transaction('clientes', modo).objectStore('clientes'); },
  todos() { return new Promise((ok, no) => { const r = this._tx('readonly').getAll(); r.onsuccess = () => ok(r.result || []); r.onerror = () => no(r.error); }); },
  guardar(c) { return new Promise((ok, no) => { const r = this._tx('readwrite').put(c); r.onsuccess = () => ok(c); r.onerror = () => no(r.error); }); },
  borrar(id) { return new Promise((ok, no) => { const r = this._tx('readwrite').delete(id); r.onsuccess = () => ok(); r.onerror = () => no(r.error); }); }
};

// ------- estado -------
const S = { cli: [], filtro: 'taller', busca: '', ruta: '', promoMsg: '', promoImg: null };
const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const porFecha = (a, b) => String(b.creado || '').localeCompare(String(a.creado || ''));
const enTaller = (c) => c.estado === 'recibido' || c.estado === 'reparacion';

// ------- navegación -------
function ir(h) { S.ruta = h; render(); }
function render() {
  const [pantalla, id] = S.ruta.split('/');
  if (pantalla === 'nuevo') return vForm(null);
  if (pantalla === 'editar') return vForm(S.cli.find((c) => c.id === id));
  if (pantalla === 'cliente') { const c = S.cli.find((x) => x.id === id); if (c) return vFicha(c); }
  if (pantalla === 'difusion') return vDifusion();
  return vInicio();
}
function pinta(titulo, cuerpo, { atras = false, extra = '' } = {}) {
  $('#app').innerHTML = `<header>${atras ? `<button data-atras aria-label="Atrás">${ic('atras')}</button>` : `<span class="lion">🦁</span>`}<h1>${esc(titulo)}</h1>${extra}</header><main>${cuerpo}</main>`;
  const b = $('[data-atras]'); if (b) b.onclick = () => ir(atras === true ? '' : atras);
}

// ------- pantalla inicio -------
function vInicio() {
  const cnt = { taller: S.cli.filter(enTaller).length, listo: S.cli.filter((c) => c.estado === 'listo').length, entregado: S.cli.filter((c) => c.estado === 'entregado').length, todos: S.cli.length };
  pinta('Taller El Leones', `
    <div class="busca">${ic('lupa')}<input type="search" id="q" placeholder="Buscar por nombre, número o falla" value="${esc(S.busca)}"></div>
    <div class="tabs" id="tabs">
      <button data-f="taller"><b>${cnt.taller}</b>En taller</button>
      <button data-f="listo"><b>${cnt.listo}</b>Listos</button>
      <button data-f="entregado"><b>${cnt.entregado}</b>Entregados</button>
      <button data-f="todos"><b>${cnt.todos}</b>Todos</button>
    </div>
    <div id="li"></div>
    <button class="fab" id="nu">${ic('mas')}Cliente</button>
  `, { extra: `<button id="prom" aria-label="Escribir a todos">${ic('chat')}</button><button id="men" aria-label="Menú">${ic('menu')}</button>` });
  const pintarLista = () => {
    const q = S.busca.trim().toLowerCase();
    let base = q ? S.cli : (S.filtro === 'taller' ? S.cli.filter(enTaller) : S.filtro === 'todos' ? S.cli : S.cli.filter((c) => c.estado === S.filtro));
    if (q) base = base.filter((c) => [c.nombre, c.tel1, c.tel2, c.falla, c.equipo].join(' ').toLowerCase().includes(q));
    base = [...base].sort(porFecha);
    $$('#tabs button').forEach((b) => b.classList.toggle('on', !q && b.dataset.f === S.filtro));
    $('#li').innerHTML = base.map(fila).join('') || `<p class="vac">${q ? 'Nadie con «' + esc(S.busca) + '».' : S.filtro === 'taller' ? 'No hay equipos en el taller.' : 'Nada por aquí todavía.'}</p>`;
  };
  const fila = (c) => {
    const e = ESTADOS[c.estado] || ESTADOS.recibido;
    const foto = c.foto ? `<img class="foto" src="${URL.createObjectURL(c.foto)}" alt="">` : `<div class="foto ph">${ic('cam')}</div>`;
    return `<button class="it" data-id="${c.id}">${foto}<span class="txt"><b>${c.especial ? '⭐ ' : ''}${esc(c.nombre || 'Sin nombre')}</b><small>${esc([telV(c.tel1), c.falla].filter(Boolean).join(' · ') || 'Sin datos')}</small></span><span class="et ${e[1]}">${e[0]}</span></button>`;
  };
  pintarLista();
  $('#q').oninput = (ev) => { S.busca = ev.target.value; pintarLista(); };
  $('#tabs').onclick = (ev) => { const b = ev.target.closest('[data-f]'); if (b) { S.filtro = b.dataset.f; S.busca = ''; $('#q').value = ''; pintarLista(); } };
  $('#li').onclick = (ev) => { const b = ev.target.closest('[data-id]'); if (b) ir('cliente/' + b.dataset.id); };
  $('#nu').onclick = () => ir('nuevo');
  $('#prom').onclick = () => ir('difusion');
  $('#men').onclick = menu;
}

function menu() {
  const d = dlg(`<h2>Menú</h2>
    <button class="btn" id="m-num">${ic('doc')}Extraer todos los números</button>
    <button class="btn" id="m-prom" style="margin-top:8px">${ic('chat')}Escribir a todos (ofertas)</button>
    <button class="btn" id="m-exp" style="margin-top:8px">${ic('doc')}Respaldo de clientes (.json)</button>
    <button class="btn" data-x style="margin-top:12px">Cerrar</button>`);
  $('#m-num', d).onclick = () => { d.close(); extraerNumeros(); };
  $('#m-prom', d).onclick = () => { d.close(); ir('difusion'); };
  $('#m-exp', d).onclick = () => { d.close(); respaldo(); };
}

// ------- formulario -------
function vForm(c0) {
  const c = c0 ? { ...c0 } : { nombre: '', tel1: '', tel2: '', equipo: '', falla: '', patron: '', precio: '', estado: 'recibido', especial: false, foto: null };
  let nuevaFoto = c.foto || null;
  pinta(c0 ? 'Editar cliente' : 'Cliente nuevo', `
    <form id="f">
      <div class="card">
        <div id="fotobox"></div>
        <button type="button" class="btn" id="btn-foto">${ic('cam')}Foto del celular</button>
        <input type="file" id="file-foto" accept="image/*" capture="environment" hidden>
      </div>
      <div class="card">
        <label class="c">Nombre completo del cliente<input id="nombre" maxlength="120" autocomplete="off" value="${esc(c.nombre)}" required></label>
        <div class="dos">
          <label class="c">Número 1<input id="tel1" type="tel" maxlength="30" autocomplete="off" value="${esc(c.tel1)}"></label>
          <label class="c">Número 2 (referencia)<input id="tel2" type="tel" maxlength="30" autocomplete="off" value="${esc(c.tel2)}"></label>
        </div>
        <label class="c">Equipo (marca y modelo)<input id="equipo" maxlength="80" autocomplete="off" placeholder="Ej: Samsung A15" value="${esc(c.equipo || '')}"></label>
        <label class="c">Falla del celular<textarea id="falla" rows="2" maxlength="400">${esc(c.falla)}</textarea></label>
      </div>
      <div class="card">
        <label class="c">Patrón o contraseña (opcional)<input id="patron" maxlength="60" autocomplete="off" placeholder="Ej: 1-2-3-6-9  o  clave del equipo" value="${esc(c.patron)}"></label>
        <p class="hint">Si es patrón, escribí los puntos como números del 1 al 9 (arriba-izquierda = 1).</p>
        <div class="dos">
          <label class="c">Precio (opcional)<input id="precio" inputmode="decimal" maxlength="20" value="${esc(c.precio)}"></label>
          <label class="c">Estado<select id="estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${c.estado === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
        </div>
        <label class="chk"><input type="checkbox" id="especial" ${c.especial ? 'checked' : ''}><span>Cliente de carácter especial<br><small class="mut">Se le atiende igual, pero no recibe ofertas.</small></span></label>
      </div>
      <button class="btn p" id="guardar">${ic('ok')}Guardar</button>
      ${c0 ? `<button type="button" class="btn r" id="borrar" style="margin-top:8px">${ic('basura')}Borrar cliente</button>` : ''}
    </form>
  `, { atras: c0 ? 'cliente/' + c0.id : true });

  const pintarFoto = () => {
    const box = $('#fotobox');
    if (nuevaFoto) { box.innerHTML = `<img class="foto-big" src="${URL.createObjectURL(nuevaFoto)}" alt=""><button type="button" class="btn" id="quita-foto" style="margin-bottom:8px">Quitar foto</button>`; $('#quita-foto').onclick = () => { nuevaFoto = null; pintarFoto(); }; }
    else box.innerHTML = '';
  };
  pintarFoto();
  $('#btn-foto').onclick = () => $('#file-foto').click();
  $('#file-foto').onchange = async (ev) => { const f = ev.target.files[0]; if (f) { nuevaFoto = await achicarImagen(f); pintarFoto(); } ev.target.value = ''; };
  $('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const nombre = $('#nombre').value.trim();
    if (!nombre) { toast('Escribí el nombre'); return; }
    const reg = {
      id: c.id || uid(),
      nombre, tel1: $('#tel1').value.trim(), tel2: $('#tel2').value.trim(),
      equipo: $('#equipo').value.trim(), falla: $('#falla').value.trim(),
      patron: $('#patron').value.trim(), precio: $('#precio').value.trim(),
      estado: $('#estado').value, especial: $('#especial').checked,
      foto: nuevaFoto, creado: c.creado || new Date().toISOString(), actualizado: new Date().toISOString()
    };
    try { await DB.guardar(reg); await recargar(); toast('Guardado'); ir('cliente/' + reg.id); }
    catch (e) { toast('No se pudo guardar'); }
  };
  if ($('#borrar')) $('#borrar').onclick = async () => { if (await preguntar('¿Borrar este cliente?', 'No se puede recuperar.', 'Borrar')) { await DB.borrar(c.id); await recargar(); toast('Borrado'); ir(''); } };
}

// ------- ficha del cliente -------
function vFicha(c) {
  const e = ESTADOS[c.estado] || ESTADOS.recibido;
  const w1 = waNum(c.tel1);
  pinta(c.nombre || 'Cliente', `
    ${c.foto ? `<img class="foto-big" src="${URL.createObjectURL(c.foto)}" alt="foto del equipo">` : ''}
    <div class="card">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px"><b style="font-size:19px;flex:1">${c.especial ? '⭐ ' : ''}${esc(c.nombre)}</b><span class="et ${e[1]}">${e[0]}</span></div>
      ${c.equipo ? `<div class="dato"><span class="k">Equipo</span><span class="v">${esc(c.equipo)}</span></div>` : ''}
      <div class="dato"><span class="k">Falla</span><span class="v">${esc(c.falla || '—')}</span></div>
      ${c.precio ? `<div class="dato"><span class="k">Precio</span><span class="v">C$ ${esc(c.precio)}</span></div>` : ''}
      ${c.tel1 ? `<div class="dato"><span class="k">Número 1</span><span class="v">${esc(telV(c.tel1))}</span></div>` : ''}
      ${c.tel2 ? `<div class="dato"><span class="k">Número 2</span><span class="v">${esc(telV(c.tel2))}</span></div>` : ''}
      ${c.especial ? `<div class="dato"><span class="k">Carácter especial</span><span class="v">No recibe ofertas</span></div>` : ''}
    </div>
    ${c.patron ? `<div class="card"><div class="k mut ch" style="margin-bottom:6px">Patrón / contraseña</div>${patronHtml(c.patron)}</div>` : ''}
    <div class="fila" style="margin-bottom:8px">
      ${w1 ? `<a class="btn" href="https://wa.me/${w1}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a><a class="btn" href="tel:+${w1}">${ic('tel')}Llamar</a>` : '<span class="mut ch">Sin número para escribir.</span>'}
    </div>
    ${c.estado !== 'entregado' ? `<button class="btn ok" id="listo">${ic('listo')}${c.estado === 'listo' ? 'Avisar que está listo' : 'Marcar listo y avisar'}</button>` : ''}
    ${c.estado === 'listo' ? `<button class="btn" id="entregar" style="margin-top:8px">${ic('ok')}Marcar entregado</button>` : ''}
    <div class="fila" style="margin-top:8px"><button class="btn" id="editar">${ic('edit')}Editar</button></div>
  `, { atras: true });
  if ($('#listo')) $('#listo').onclick = async () => {
    if (c.estado !== 'listo') { c.estado = 'listo'; c.actualizado = new Date().toISOString(); await DB.guardar(c); await recargar(); }
    if (w1) { const msg = `Hola ${c.nombre.split(' ')[0] || ''} 🦁, le saluda el Taller El Leones. Su ${c.equipo || 'celular'} ya está listo para retirar. ¡Gracias por su confianza!`; window.open(`https://wa.me/${w1}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener'); }
    else toast('Marcado como listo (no hay número para avisar)');
    if (c.estado === 'listo') ir('cliente/' + c.id);
  };
  if ($('#entregar')) $('#entregar').onclick = async () => { c.estado = 'entregado'; c.actualizado = new Date().toISOString(); await DB.guardar(c); await recargar(); toast('Entregado'); ir('cliente/' + c.id); };
  $('#editar').onclick = () => ir('editar/' + c.id);
}
function patronHtml(p) {
  const pts = p.replace(/\D/g, '').split('').map(Number).filter((n) => n >= 1 && n <= 9);
  if (pts.length >= 2 && pts.length <= 9 && new Set(pts).size === pts.length) {
    return `<div class="patron-pts">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => { const i = pts.indexOf(n); return `<div class="pt ${i >= 0 ? 'on' : ''}">${i >= 0 ? i + 1 : ''}</div>`; }).join('')}</div><p class="hint">Orden del patrón: ${pts.join(' → ')}</p>`;
  }
  return `<div class="pill">${esc(p)}</div>`;
}

// ------- escribir a todos (ofertas) -------
function destinatarios() {
  const map = new Map();
  for (const c of [...S.cli].sort(porFecha)) {
    if (c.especial) continue; // carácter especial: no recibe ofertas
    const n1 = waNum(c.tel1), n2 = waNum(c.tel2);
    if (n1 && !map.has(n1)) map.set(n1, c.nombre || 'Cliente');
    if (n2 && !map.has(n2)) map.set(n2, (c.nombre || 'Cliente') + ' · 2º número');
  }
  return [...map.entries()].map(([telefono, nombre]) => ({ telefono, nombre }));
}
function extraerNumeros() {
  const l = destinatarios();
  if (!l.length) return toast('No hay números');
  const d = dlg(`<h2>Números de clientes</h2><p class="mut ch">${l.length} números (sin los de carácter especial).</p>
    <button class="btn" id="cn">${ic('doc')}Copiar números</button>
    <button class="btn" id="vc" style="margin-top:8px">${ic('doc')}Descargar contactos (.vcf)</button>
    <button class="btn" data-x style="margin-top:12px">Cerrar</button>`);
  $('#cn', d).onclick = () => copiar(l.map((x) => '+' + x.telefono).join(', '));
  $('#vc', d).onclick = () => { const v = l.map((x, i) => `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${x.nombre || 'Cliente ' + (i + 1)}\r\nTEL;TYPE=CELL:+${x.telefono}\r\nEND:VCARD`).join('\r\n'); compartir(new File([v], 'Clientes-Taller.vcf', { type: 'text/vcard' })); };
}
function vDifusion() {
  pinta('Escribir a todos', `
    <p class="mut">Mandales una oferta o promoción a tus clientes del taller. <b>No se incluye</b> a los de carácter especial.</p>
    <div class="card">
      <label class="c">Mensaje<textarea id="pm" rows="4" maxlength="1000" placeholder="Hola, en el Taller El Leones tenemos…">${esc(S.promoMsg)}</textarea></label>
      <div id="pimg"></div>
      <button type="button" class="btn" id="pfoto">${ic('cam')}Agregar imagen (opcional)</button>
      <input type="file" id="pfile" accept="image/*" hidden>
    </div>
    <div class="busca" style="justify-content:center"><span class="mut ch" id="pcount"></span></div>
    <button class="btn p" id="penviar">${ic('chat')}Enviar por WhatsApp</button>
    <div class="fila" style="margin-top:8px"><button class="btn" id="pcopia">${ic('doc')}Copiar números</button><button class="btn" id="pvcf">${ic('doc')}Descargar contactos</button></div>
    <p class="hint" style="margin-top:10px">Para mandarlo a todos de una: tocá <b>Copiar números</b> o <b>Descargar contactos</b> y en WhatsApp creá una <b>lista de difusión</b>. Abajo también podés escribirle a cada uno.</p>
    <div id="plist" style="margin-top:8px"></div>
  `, { atras: true });
  const pintarImg = () => { const box = $('#pimg'); if (S.promoImg) { box.innerHTML = `<div class="fila" style="align-items:center;margin:8px 0"><img class="thumb" src="${URL.createObjectURL(S.promoImg)}" alt=""><button type="button" class="btn" id="pquita">Quitar imagen</button></div>`; $('#pquita').onclick = () => { S.promoImg = null; pintarImg(); }; } else box.innerHTML = ''; };
  const refrescar = () => {
    const l = destinatarios();
    $('#pcount').textContent = l.length + (l.length === 1 ? ' destinatario' : ' destinatarios');
    $('#plist').innerHTML = l.map((d) => `<button class="it" data-wa="${d.telefono}"><span class="txt"><b>${esc(d.nombre)}</b><small>${esc(telV(d.telefono))}</small></span>${ic('chat')}</button>`).join('') || '<p class="vac">No hay números guardados.</p>';
  };
  pintarImg(); refrescar();
  $('#pm').oninput = (e) => { S.promoMsg = e.target.value; };
  $('#pfoto').onclick = () => $('#pfile').click();
  $('#pfile').onchange = async (e) => { const f = e.target.files[0]; if (f) { S.promoImg = await achicarImagen(f); pintarImg(); } e.target.value = ''; };
  $('#pcopia').onclick = () => { const l = destinatarios(); if (!l.length) return toast('No hay números'); copiar(l.map((d) => '+' + d.telefono).join(', ')); };
  $('#pvcf').onclick = () => { const l = destinatarios(); if (!l.length) return toast('No hay números'); const v = l.map((x, i) => `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${x.nombre || 'Cliente ' + (i + 1)}\r\nTEL;TYPE=CELL:+${x.telefono}\r\nEND:VCARD`).join('\r\n'); compartir(new File([v], 'Clientes-Taller.vcf', { type: 'text/vcard' })); };
  $('#penviar').onclick = async () => {
    const l = destinatarios(); if (!l.length) return toast('No hay a quién escribir');
    if (S.promoImg) { try { if (S.promoMsg) await copiar(S.promoMsg); await compartir(new File([S.promoImg], 'promo.jpg', { type: S.promoImg.type || 'image/jpeg' })); toast('Elegí WhatsApp y tu lista de difusión; el texto quedó copiado.'); } catch (e) { toast('No se pudo compartir'); } }
    else window.open('https://wa.me/?text=' + encodeURIComponent(S.promoMsg), '_blank', 'noopener');
  };
  $('#plist').onclick = (e) => { const b = e.target.closest('[data-wa]'); if (b) window.open('https://wa.me/' + b.dataset.wa + (S.promoMsg ? '?text=' + encodeURIComponent(S.promoMsg) : ''), '_blank', 'noopener'); };
}

// ------- respaldo -------
async function respaldo() {
  const datos = await Promise.all(S.cli.map(async (c) => ({ ...c, foto: c.foto ? await blobABase64(c.foto) : null })));
  compartir(new File([JSON.stringify({ app: 'taller-leones', fecha: new Date().toISOString(), clientes: datos }, null, 2)], 'Respaldo-Taller.json', { type: 'application/json' }));
}
const blobABase64 = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });

// ------- imágenes: achicar para no llenar el celular -------
function achicarImagen(file, max = 1280, calidad = 0.82) {
  return new Promise((ok) => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(u);
      let { width: w, height: h } = img;
      if (w > max || h > max) { const r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      cv.toBlob((b) => ok(b || file), 'image/jpeg', calidad);
    };
    img.onerror = () => ok(file);
    img.src = u;
  });
}

// ------- diálogos -------
function dlg(html) { const d = document.createElement('dialog'); d.innerHTML = html; document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target.closest('[data-x]') || e.target === d) d.close(); }); d.showModal(); return d; }
const preguntar = (t, p, si = 'Sí', no = 'Cancelar') => new Promise((ok) => { let r = false; const d = dlg(`<h2>${esc(t)}</h2><p class="mut">${esc(p)}</p><div class="fila"><button class="btn" data-x>${esc(no)}</button><button class="btn r" id="si">${esc(si)}</button></div>`); $('#si', d).onclick = () => { r = true; d.close(); }; d.addEventListener('close', () => ok(r)); });

// ------- arranque -------
async function recargar() { S.cli = await DB.todos(); }
(async () => {
  try { await DB.abrir(); await recargar(); }
  catch (e) { $('#app').innerHTML = '<main><p class="vac">No se pudo abrir el almacenamiento del celular. Probá cerrar y abrir la app de nuevo.</p></main>'; return; }
  window.addEventListener('popstate', () => {});
  render();
})();
