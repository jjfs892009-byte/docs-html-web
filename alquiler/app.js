'use strict';
// Alquiler El Leones. Aquí no hay datos de clientes: todo está en el servidor y solo lo abre la cuenta del dueño.
const CFG = window.HD_CONFIG, B = 'mt-fotos';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = {
  sync: 'M20 7v5h-5M20 12a8 8 0 1 0-2.2 5.5M4 17v-5h5', bloqueo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12',
  atras: 'M15 5l-7 7 7 7', mas: 'M12 5v14M5 12h14', lupa: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5', tel: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z',
  gente: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500a6.500 6.500 0 0 1 3.500 5.500', escudo: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z',
  chat: 'M4 20l1.5-4.5A8 8 0 1 1 8.500 18.500z', mapa: 'M12 21s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12zM12 11.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z', edit: 'M4 20h4L19 9l-4-4L4 16z', salir: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', doc: 'M6 3h8l4 4v14H6zM9 12h6M9 16h6', reloj: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2', ok: 'M5 12l5 5 9-10',
};
const ic = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const LS = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } } };
let tT; function toast(t) { let n = $('#toast'); if (!n) { n = document.createElement('div'); n.id = 'toast'; n.setAttribute('role', 'status'); } ($('dialog[open]') || document.body).append(n); n.textContent = t; n.hidden = false; clearTimeout(tT); tT = setTimeout(() => { n.hidden = true; }, 3200); }
const TIPOS = { rostro: 'Rostro', rostro_cedula: 'Retrato de la cédula', rostro_cedula_elegido: 'Retrato de la cédula (perfil)', circulacion: 'Circulación', cedula_frente: 'Cédula (frente)', cedula_reverso: 'Cédula (reverso)', contrato: 'Contrato', vehiculo_antes: 'Antes de entregar', vehiculo_despues: 'Al devolver', casco: 'Casco', otra: 'Otra' };
const INC = { no_devolvio: 'No devolvió el vehículo', choque: 'Choque o accidente', dano: 'Daños al vehículo', no_pago: 'No pagó', multa: 'Multa de tránsito', otro: 'Otro' };

// ---------- Cuenta ----------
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
  salir() { this.s = null; LS.del('mt_sesion'); D.listo = false; D.negocio = ''; D.dueno = false; D.oficial = false; D.lista = []; D.obs = []; D.cli = []; D.alq = []; D.inc = []; D.caras = {}; D.cedulas = {}; D.recortes = {}; D.ultimaCarga = 0; firmas.clear(); perfilesFirmados.clear(); posicionLista = null; salidaDesdeLista = false; filtro = 'calle'; busca = ''; tipoFiltro = 'todos'; tipoNuevo='moto'; cascoNuevo=null; traspasoAlquiler=null; },
};
async function api(ruta, o = {}, otra = true) {
  const h = { apikey: CFG.key, Authorization: 'Bearer ' + await Auth.token(), 'Content-Type': 'application/json' };
  if (o.dev) h.Prefer = 'return=representation';
  let r; try { r = await fetch(CFG.url + ruta, { method: o.m || 'GET', headers: h, cache: 'no-store', body: o.b === undefined ? undefined : JSON.stringify(o.b) }); } catch (e) { throw new Error('Sin conexión a Internet.'); }
  if (r.status === 401 && otra) { await Auth.token(true); return api(ruta, o, false); }
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
  if (!r.ok) throw new Error(d?.code === '23505' ? 'Ya hay un cliente con esa cédula. Buscalo en la lista.' : /row-level/i.test(d?.message || '') ? 'Esta cuenta no tiene permiso para el alquiler.' : d?.code === 'P0001' ? d.message : `No se pudo guardar (${r.status}). ${d?.message || ''}`);
  return d;
}
const tb = {
  leer: async (t, q) => { const out = []; for (let i = 0; ; i += 1000) { const r = await api(`/rest/v1/${t}?${q}&limit=1000&offset=${i}`); out.push(...r); if (r.length < 1000) return out; } },
  crear: async (t, b) => (await api(`/rest/v1/${t}`, { m: 'POST', b, dev: 1 }))[0],
  cambiar: async (t, id, b) => { const r = await api(`/rest/v1/${t}?id=eq.${id}`, { m: 'PATCH', b, dev: 1 }); if (!r[0]) throw new Error('Ese registro ya no existe.'); return r[0]; },
  borrar: (t, id) => api(`/rest/v1/${t}?id=eq.${id}`, { m: 'DELETE' }),
};

// ---------- Datos ----------
const D = { listo: false, negocio: '', dueno: false, oficial: false, lista: [], obs: [], cli: [], alq: [], inc: [], caras: {}, cedulas: {}, recortes: {}, ultimaCarga: 0 };
async function cargar(aplicar = () => true) {
  const uid = Auth.uid;
  const valido = () => Auth.uid === uid && !!uid && aplicar();
  const ac = await api('/rest/v1/rpc/mt_acceso', { m: 'POST', b: {} });
  if (!valido()) return false;
  if (!ac) { Auth.salir(); throw new Error('Esta cuenta no tiene permiso. Si Javier te dio un código, usalo para entrar.'); }
  if (ac.rol === 'policia') {
    const l = await api('/rest/v1/rpc/mt_oficial_lista', { m: 'POST', b: {} });
    if (!valido()) return false;
    Object.assign(D, { oficial: true, lista: l, listo: true, ultimaCarga: Date.now() });
    return true;
  }
  const [c, a, i, f, o] = await Promise.all([tb.leer('mt_clientes', 'order=numero_cliente.asc,id'), tb.leer('mt_alquileres', 'order=salida.desc,id'), tb.leer('mt_incidentes', 'order=creado.desc,id'), tb.leer('mt_fotos', 'tipo=in.(rostro,cedula_frente)&order=creado,id&select=id,cliente_id,ruta,tipo'), tb.leer('mt_observaciones', 'order=creado.desc,id')]);
  if (!valido()) return false;
  Object.assign(D, { oficial: false, negocio: ac.negocio, dueno: ac.dueno, cli: c, alq: a, inc: i, obs: o,
    caras: fotosPersonales(f),
    cedulas: Object.fromEntries(f.filter(x => x.tipo === 'cedula_frente' && !esVideo(x.ruta)).map(x => [x.cliente_id, x.ruta])),
    recortes: Object.fromEntries(f.filter(esRecorteCedula).map(x => [x.cliente_id, x.ruta])),
    listo: true, ultimaCarga: Date.now() });
  return true;
}
const firmas = new Map(), perfilesFirmados = new Map();
const dbFotoId = (ruta) => /^db-foto\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$/i.exec(ruta || '')?.[1] || '';
async function firmar(rutas, soloMini = false) {
  const falta = [...new Set(rutas)].filter(Boolean).filter((p) => { const f = firmas.get(p); return !(f?.x > Date.now() && (soloMini || !f.mini)); });
  const almacen = falta.filter((p) => !dbFotoId(p)), importadas = falta.filter((p) => dbFotoId(p));
  const sesion = Auth.uid;
  for (let i = 0; i < almacen.length; i += 200) {
    const r = await api(`/storage/v1/object/sign/${B}`, { m: 'POST', b: { expiresIn: 3600, paths: almacen.slice(i, i + 200) } });
    if (Auth.uid !== sesion) return;
    for (const s of r || []) if (s.signedURL) firmas.set(s.path, { u: `${CFG.url}/storage/v1${s.signedURL}`, x: Date.now() + 3e6 });
  }
  // Photos imported through the business's private database; ordinary Storage photos remain unchanged.
  const campo = soloMini ? 'mini' : 'jpeg';
  for (let i = 0; i < importadas.length; i += soloMini ? 32 : 8) {
    const lote = importadas.slice(i, i + (soloMini ? 32 : 8));
    const ids = lote.map(dbFotoId).join(',');
    const r = await api(`/rest/v1/mt_fotos_importadas?select=foto_id,${campo}&foto_id=in.(${ids})`);
    if (Auth.uid !== sesion) return;
    const rutasPorId = new Map(lote.map((p) => [dbFotoId(p), p]));
    for (const f of r || []) {
      const p = rutasPorId.get(f.foto_id), contenido = f[campo];
      if (!p || typeof contenido !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(contenido)) continue;
      if (soloMini && firmas.get(p)?.x > Date.now() && !firmas.get(p).mini) continue;
      firmas.set(p, { u: 'data:image/jpeg;base64,' + contenido, x: Date.now() + 3e6, mini: soloMini });
    }
  }
}
const urlDe = (p) => firmas.get(p)?.u || '';
const perfilDe = (p) => perfilesFirmados.get(p)?.u || '';
async function cargarPerfiles(rutas) {
  const falta = [...new Set(rutas)].filter(p => dbFotoId(p) && !(perfilesFirmados.get(p)?.x > Date.now()));
  const uid = Auth.uid;
  for (let i = 0; i < falta.length; i += 24) {
    const lote = falta.slice(i, i + 24), porId = new Map(lote.map(p => [dbFotoId(p), p]));
    const r = await api('/rest/v1/mt_fotos_importadas?select=foto_id,perfil&foto_id=in.(' + [...porId.keys()].join(',') + ')');
    if (uid !== Auth.uid) return;
    for (const p of lote) perfilesFirmados.set(p, { u: '', x: Date.now() + 60000 });
    for (const f of r || []) {
      const p = porId.get(f.foto_id);
      if (p && typeof f.perfil === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(f.perfil)) perfilesFirmados.set(p, { u: 'data:image/jpeg;base64,' + f.perfil, x: Date.now() + 3e6 });
    }
  }
}
const esVideo = (p) => /\.(mp4|webm|mov|3gp)$/i.test(p);
 // El retrato derivado se guarda como rostro con una ruta que conserva su procedencia.
 // No reemplaza el original ni cuenta como una fotografía personal.
const esRecorteCedula = f => f?.tipo === 'rostro' && /-perfil-cedula(?:-elegido)?\.jpg$/i.test(f.ruta || '');
const esRecorteElegido = f => esRecorteCedula(f) && /-perfil-cedula-elegido\.jpg$/i.test(f.ruta);
function fotosPersonales(fs) {
  // Una foto personal siempre prevalece sobre cualquier retrato de la cédula.
  const caras = {};
  for (const f of fs) {
    if (f.tipo === 'rostro' && !esRecorteCedula(f) && !esVideo(f.ruta)) caras[f.cliente_id] = f.ruta;
  }
  return caras;
}
const tipoFoto = f => esRecorteCedula(f) ? TIPOS.rostro_cedula : (TIPOS[f.tipo] || 'Foto');
const avatarCedula = c => urlDe(D.recortes[c.id]) || perfilDe(D.cedulas[c.id]);

async function achicar(f) {
  if (f.type.startsWith('video/')) return f;
  const cv = await Lector.abrir(f), k = Math.min(1, 1600 / Math.max(cv.width, cv.height)), o = Lector.lienzo(cv.width * k, cv.height * k);
  o.getContext('2d').drawImage(cv, 0, 0, o.width, o.height);
  return new Promise((ok, no) => o.toBlob((b) => (b ? ok(b) : no(new Error('No se pudo preparar la foto.'))), 'image/jpeg', 0.84));
}
async function subir(file, tipo, cliente, alquiler, prog) {
  const b = await achicar(file), v = b.type.startsWith('video/');
  if (v && b.size > 50 * 1048576) throw new Error('El video pasa de 50 MB. Grabalo más corto (unos 30 segundos).');
  const ext = v ? ({ 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/3gpp': '3gp' }[b.type] || 'mp4') : 'jpg';
  const derivada = tipo === 'rostro_cedula' || tipo === 'rostro_cedula_elegido';
  if ((derivada || tipo === 'circulacion') && v) throw new Error('El documento debe ser una foto.');
  const ruta = `${D.negocio}/${cliente}/${crypto.randomUUID()}${derivada ? '-perfil-cedula' + (tipo === 'rostro_cedula_elegido' ? '-elegido' : '') : ''}.${ext}`, t = await Auth.token();
  await new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open('POST', `${CFG.url}/storage/v1/object/${B}/${ruta}`);
    x.setRequestHeader('apikey', CFG.key); x.setRequestHeader('Authorization', 'Bearer ' + t); x.setRequestHeader('Content-Type', v ? b.type.split(';')[0] : 'image/jpeg');
    x.upload.onprogress = (e) => prog && e.total && prog(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? ok() : no(new Error(`No se pudo subir ${v ? 'el video' : 'la foto'} (${x.status}).`))); x.onerror = () => no(new Error('Se cortó Internet al subir.'));
    x.send(b);
  });
  try { return await tb.crear('mt_fotos', { cliente_id: cliente, alquiler_id: alquiler || null, tipo: derivada ? 'rostro' : tipo, ruta }); }
  catch (e) { borrarArchivos([ruta]).catch(() => {}); throw e; }
}
const borrarArchivos = (r) => { const objetos = r.filter((p) => !dbFotoId(p)); for (const p of r) { firmas.delete(p); perfilesFirmados.delete(p); } return objetos.length ? api(`/storage/v1/object/${B}`, { m: 'DELETE', b: { prefixes: objetos } }) : null; };

// ---------- Ayudas ----------
const cli = (id) => D.cli.find((c) => c.id === id), alq = (id) => D.alq.find((a) => a.id === id);
const poner = (l, x) => { const i = l.findIndex((y) => y.id === x.id); if (i < 0) l.unshift(x); else l[i] = x; };
const F = (d) => new Date(d).toLocaleString('es-NI', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const FA = (d) => new Date(d).toLocaleString('es-NI', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const C$ = (n) => 'C$' + Number(n || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 });
const num = (v) => { const n = Number(String(v).replace(/,/g, '')); return n >= 0 ? n : 0; };
const tel = (t) => { let d = String(t || '').replace(/\D/g, ''); if (d.length === 8) d = '505' + d; return d; };
const telV = (t) => { const d = tel(t); return /^505\d{8}$/.test(d) ? `${d.slice(3, 7)} ${d.slice(7)}` : t; };
const tarde = (a) => !a.devuelto && new Date(a.regreso) < Date.now();
function falta(a) {
  if (a.devuelto) return ['Devuelta ' + F(a.devuelto), 'ver'];
  const m = Math.round((new Date(a.regreso) - Date.now()) / 60000), x = Math.abs(m), t = x >= 1440 ? `${Math.floor(x / 1440)} d ${Math.floor(x % 1440 / 60)} h` : x >= 60 ? `${Math.floor(x / 60)} h ${x % 60} min` : `${x} min`;
  return m < 0 ? [`Atrasada ${t}`, 'rojo'] : [`Faltan ${t}`, m < 180 ? 'nar' : ''];
}
const local = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
const llano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const mapaTexto = (d, m) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([d, m, 'Nicaragua'].filter(Boolean).join(', '))}`;
const tienePunto = c => c.lat != null && c.lng != null && Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng));
const mapa = c => tienePunto(c) ? `https://www.google.com/maps/dir/?api=1&destination=${Number(c.lat)},${Number(c.lng)}` : mapaTexto(c.domicilio_cedula || c.direccion, c.domicilio_cedula ? c.municipio_cedula : c.municipio);
function ubicacionFicha(c) {
  const oficial = [c.domicilio_cedula, c.municipio_cedula].filter(Boolean).join(', ');
  const otra = [c.direccion, c.municipio].filter(Boolean).join(', ');
  const normal = v => llano(v).replace(/[^a-z0-9]/g, '');
  const dif = otra && normal(otra) !== normal(oficial);
  const punto = tienePunto(c);
  return `<div class="card" id="domicilio"><h2>Dirección y ubicación</h2>
    <b>Domicilio según cédula</b>${oficial ? `<p style="margin:5px 0 10px">${esc(oficial)}${c.domicilio_cedula_parcial ? ' <span class="et">Lectura parcial</span>' : ''}</p>` : '<p class="mut" style="margin:5px 0 10px">Pendiente de verificar en el reverso.</p>'}
    ${dif ? `<b>Dirección registrada</b><p style="margin:5px 0 10px">${esc(otra)}</p>` : ''}
    ${oficial || otra ? `<a class="btn p" href="${esc(mapaTexto(c.domicilio_cedula || c.direccion, c.domicilio_cedula ? c.municipio_cedula : c.municipio))}" target="_blank" rel="noopener noreferrer">${ic('mapa')}Ubicación en Google Maps</a><p class="mut ch" style="margin:8px 0 12px">Búsqueda de la dirección escrita. No confirma la ubicación actual ni el punto exacto.</p>` : ''}
    ${punto ? `<a class="btn" href="${esc(mapa(c))}" target="_blank" rel="noopener noreferrer">${ic('mapa')}Ver punto guardado</a><p class="mut ch">Punto registrado manualmente.</p>` : '<p class="mut ch">Sin punto confirmado por GPS.</p>'}
    <button type="button" class="btn" id="editar-ubicacion">${ic('edit')}${punto ? 'Editar dirección o ubicación' : 'Guardar dirección o ubicación'}</button></div>`;
}
function punto(t) {
  t = decodeURIComponent(String(t || '').replace(/%(?![0-9a-f]{2})/gi, ''));
  const m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/[?&](?:q|query|destination|ll)=(?:loc:)?(-?\d+\.\d+),\s*\+?(-?\d+\.\d+)/) || t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || t.match(/^\s*(-?\d+\.\d+)[,\s]+(-?\d+\.\d+)\s*$/);
  return m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180 ? { lat: +m[1], lng: +m[2] } : null;
}
const cara = (c, g = '') => { const personal = urlDe(D.caras[c.id]), cedula = !D.caras[c.id] && avatarCedula(c), u = personal || cedula; return u ? `<img class="av ${g}" src="${esc(u)}" alt="${cedula ? 'Rostro recortado de la cédula' : 'Foto personal'}" ${cedula ? 'title="Foto de cédula"' : ''}>` : `<span class="av ${g}" aria-hidden="true">${esc(c.nombre.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase())}</span>`; };
const dlg = (html, cls = '') => { const d = document.createElement('dialog'); d.className = cls; d.innerHTML = html; document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) d.close(); }); d.showModal(); return d; };
const preguntar = (t, p, si = 'Sí', no = 'Cancelar') => new Promise((ok) => { let r = false; const d = dlg(`<h2>${esc(t)}</h2><p>${esc(p)}</p><div class="fila"><button class="btn" data-x>${esc(no)}</button><button class="btn p" id="si">${esc(si)}</button></div>`); $('#si', d).onclick = () => { r = true; d.close(); }; d.addEventListener('close', () => ok(r)); });
async function ocupado(btn, txt, fn) { const h = btn.innerHTML; btn.disabled = true; btn.innerHTML = ic('reloj', 'gira') + `<span>${esc(txt)}</span>`; try { return await fn((t) => { const s = $('span', btn); if (s) s.textContent = t; }); } catch (e) { toast(e.message); return null; } finally { btn.disabled = false; btn.innerHTML = h; } }
const leerBytes=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error('No se pudo copiar el archivo seleccionado.'));r.onabort=()=>no(new Error('Se canceló la lectura del archivo.'));r.readAsArrayBuffer(f);});
// iPhone y varios Android guardan HEIC con cualquier nombre: se reconoce por dentro
const esHeic=bytes=>{const t=String.fromCharCode(...new Uint8Array(bytes,0,Math.min(32,bytes.byteLength)));return t.slice(4,8)==='ftyp'&&/^(hei|hev|mif1|msf1)/.test(t.slice(8,12));};
function heicAJpeg(bytes){
  return new Promise((ok,no)=>{
    const w=new Worker('heic-worker.js?v=1'),fin=(f,x)=>{clearTimeout(t);w.terminate();f(x);},t=setTimeout(()=>fin(no,new Error('La foto HEIC tardó demasiado.')),60000);
    w.onerror=()=>fin(no,new Error('No se pudo convertir la foto HEIC.'));
    w.onmessage=e=>{const r=e.data;if(r.error)return fin(no,new Error('No se pudo convertir la foto HEIC.'));
      const c=Lector.lienzo(r.w,r.h);c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.d),r.w,r.h),0,0);
      c.toBlob(b=>b?fin(ok,b):fin(no,new Error('No se pudo convertir la foto HEIC.')),'image/jpeg',.92);};
    w.postMessage({bytes,max:2600});
  });
}
function tipoBytes(bytes,tipo,nombre=''){
  const a=new Uint8Array(bytes,0,Math.min(16,bytes.byteLength));
  if(a[0]===255&&a[1]===216&&a[2]===255)return 'image/jpeg';
  if(a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71)return 'image/png';
  if(a[0]===82&&a[1]===73&&a[2]===70&&a[3]===70&&a[8]===87&&a[9]===69&&a[10]===66&&a[11]===80)return 'image/webp';
  if(esHeic(bytes))return 'image/heic';
  return tipo||(/\.jpe?g$/i.test(nombre)?'image/jpeg':/\.png$/i.test(nombre)?'image/png':/\.webp$/i.test(nombre)?'image/webp':/\.heic$/i.test(nombre)?'image/heic':/\.mp4$/i.test(nombre)?'video/mp4':'application/octet-stream');
}
async function copiarSeleccion(f){
  if(f.type.startsWith('video/')&&f.size>50*1048576)throw new Error('El video pasa de 50 MB.');
  let bytes;
  try{bytes=await leerBytes(f);}catch(e){if(typeof f.arrayBuffer!=='function')throw e;bytes=await f.arrayBuffer();}
  if(!bytes?.byteLength)throw new Error('El archivo está vacío.');
  if(esHeic(bytes)){
    const nombre=(f.name||'foto').replace(/\.[^.]*$/,'')+'.jpg',op={type:'image/jpeg',lastModified:f.lastModified||Date.now()};
    try{const img=new File([bytes],nombre,{type:'image/heic'});return new File([await new Promise(async(ok,no)=>{try{(await Lector.abrir(img)).toBlob(b=>b?ok(b):no(new Error('vacía')),'image/jpeg',.92);}catch(e){no(e);}})],nombre,op);}
    catch{return new File([await heicAJpeg(bytes)],nombre,op);}
  }
  return new File([bytes],f.name||'foto.jpg',{type:tipoBytes(bytes,f.type,f.name),lastModified:f.lastModified||Date.now()});
}
const elegirUna = (op = {}) => new Promise((ok) => {
  const i=document.createElement('input');i.type='file';i.accept=op.acepta||'image/*';i.multiple=!!op.varias;if(op.camara)i.capture='environment';i.hidden=true;document.body.append(i);
  let enCurso=false;
  i.onchange=async()=>{
    if(enCurso)return;enCurso=true;const l=[...i.files],archivos=[];let fallas=0,motivo='';
    for(const f of l){try{archivos.push(await copiarSeleccion(f));}catch(e){fallas++;motivo=e.message;}}
    i.remove();if(fallas)toast(fallas+' foto(s) no se pudieron abrir: '+motivo+' Probá con una captura de pantalla de esa foto.');ok(archivos);
  };
  i.oncancel=()=>{if(!enCurso){i.remove();ok([]);}};i.click();
});
// La cámara de Android entrega una sola foto cada vez: se deja seguir tomando hasta tocar «Listo»
async function elegir(op = {}) {
  const fs = await elegirUna(op); if (!op.varias || fs.length !== 1) return fs;
  return new Promise((ok) => {
    const d = dlg(`<h2 id="va-t"></h2><div class="fotos" id="va-f"></div><p class="mut ch">Podés seguir tomando fotos antes de terminar.</p><button class="btn p" id="va-otra">Tomar o agregar otra</button><button class="btn" id="va-ok" style="margin-top:8px">Listo</button>`);
    let puestas = 0, urls = [];
    const pintar = () => {
      $('#va-t', d).textContent = fs.length + (fs.length === 1 ? ' foto lista' : ' fotos listas'); $('#va-ok', d).textContent = fs.length === 1 ? 'Listo, solo esta' : `Listo, usar las ${fs.length}`;
      for (; puestas < fs.length; puestas++) {
        const f = fs[puestas], c = document.createElement('div'); c.className = 'fo'; $('#va-f', d).append(c);
        if (f.type.startsWith('video/')) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'metadata'; urls.push(v.src = URL.createObjectURL(f)); c.append(v); }
        else Lector.miniatura(f).then((u) => { const im = document.createElement('img'); im.alt = 'Foto'; im.src = u; c.append(im); }).catch(() => { c.textContent = 'Foto'; });
      }
    };
    $('#va-otra', d).onclick = async (e) => { const b = e.currentTarget; b.disabled = $('#va-ok', d).disabled = true; try { fs.push(...await elegirUna(op)); } finally { b.disabled = $('#va-ok', d).disabled = false; } pintar(); };
    $('#va-ok', d).onclick = () => d.close();
    d.addEventListener('close', () => { urls.forEach((u) => URL.revokeObjectURL(u)); ok(fs); });
    pintar();
  });
}

// ---------- Pantallas ----------
const esInicio = h => /^#?\/?$/.test(h || '');
let posicionLista = null, salidaDesdeLista = false;
function estadoLista(fila) {
  if (!$('#q') || !$('#li')) return null;
  const header = $('header')?.getBoundingClientRect().bottom || 0;
  const ancla = fila?.matches?.('.it[data-ir]') ? fila : $$('#li .it[data-ir]').find(el => el.getBoundingClientRect().bottom > header);
  return { y: scrollY, ruta: ancla?.dataset.ir || '', top: ancla?.getBoundingClientRect().top ?? 0, filtro, busca, tipoFiltro };
}
function reponerLista(p) {
  if (!p || !$('#li') || p.filtro !== filtro || p.busca !== busca || p.tipoFiltro !== tipoFiltro) return;
  const ancla = p.ruta && $$('#li .it[data-ir]').find(el => el.dataset.ir === p.ruta);
  const y = ancla ? scrollY + ancla.getBoundingClientRect().top - p.top : p.y;
  scrollTo(0, Math.max(0, y));
}
const ir = (h, fila) => { if (esInicio(location.hash) && !esInicio(h)) { posicionLista = estadoLista(fila); salidaDesdeLista = !!posicionLista; } location.hash = h; };
if (typeof history !== 'undefined' && 'scrollRestoration' in history) history.scrollRestoration = 'manual';
let vuelta = 0;
const pinta = (titulo, html, atras = true, extra = '') => { $('#app').innerHTML = `<header>${atras ? `<button data-atras aria-label="Atrás">${ic('atras')}</button>` : ''}<h1>${esc(titulo)}</h1>${extra}</header><main>${html}</main>`; $('[data-atras]')?.addEventListener('click', () => { const p = location.hash.split('/'); if (sucio && !confirm('Hay datos sin guardar. ¿Salir sin guardar?')) return; sucio = false; if (p[1] === 'a') return ir('/c/' + (alq(p[2])?.cliente_id || '')); if (p[3]) return ir('/c/' + p[2]); ir('/'); }); };
let sucio = false, desdeWa = '', sincronizando = false;
const puedeSincronizar = () => D.listo && !!Auth.s && !sucio && !$('dialog[open]') && (D.oficial || esInicio(location.hash) || /^#\/c\/[^/]+$/.test(location.hash));
async function sincronizar(manual = false) {
  if (sincronizando || !puedeSincronizar()) return;
  if (!manual && (document.visibilityState !== 'visible' || Date.now() - D.ultimaCarga < 30000 || document.activeElement?.id === 'q')) return;
  sincronizando = true;
  const uid = Auth.uid, hash = location.hash, v = vuelta, btn = $('#act');
  if (btn) { btn.disabled = true; btn.classList.add('cargando'); }
  try {
    if (!await cargar(() => puedeSincronizar() && Auth.uid === uid && hash === location.hash && v === vuelta)) return;
    if (hash === location.hash && v === vuelta) { if (D.oficial) { const q = $('#q')?.value || '', y = scrollY; pOficial(q); scrollTo(0, y); } else if (esInicio(hash)) { const p = estadoLista(); pInicio(v); reponerLista(p); } else { const y = scrollY; await ver(); scrollTo(0, y); } }
    if (manual) toast('Actualizado: ' + (D.oficial ? D.lista.length + ' clientes autorizados' : D.cli.length + ' clientes'));
  } catch (e) { if (!Auth.s) { ver(); return; } if (manual) toast('No se pudo actualizar: ' + e.message); }
  finally { sincronizando = false; if (btn?.isConnected) { btn.disabled = false; btn.classList.remove('cargando'); } }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
window.addEventListener('focus', () => sincronizar());
window.addEventListener('online', () => sincronizar(true));
window.addEventListener('beforeunload', (e) => { if (sucio) e.preventDefault(); });
async function ver() {
  const v = ++vuelta; sucio = false; scrollTo(0, 0);
  const wa = location.hash.match(/^#nuevo-tel-(\d{8,15})$/);
  if (wa) { desdeWa = wa[1]; history.replaceState(null, '', location.pathname + '#/nuevo'); antes = '#/nuevo'; }
  if (!Auth.s) return pEntrar();
  if (!D.listo) {
    pinta('Alquiler El Leones', '<p class="vac">Cargando…</p>', false);
    try { await cargar(); } catch (e) { if (v !== vuelta) return; if (!Auth.s) return pEntrar(e.message); pinta('Alquiler El Leones', `<div class="vac"><p>${esc(e.message)}</p><button class="btn" id="re">Probar otra vez</button></div>`, false); $('#re').onclick = ver; return; }
    if (v !== vuelta) return;
  }
  if (D.oficial) return pOficial();
  const [, a, id, x] = location.hash.split('/');
  if (a === 'nuevo') {
    if (desdeWa) { const t = desdeWa; const y = D.cli.find((c) => tel(c.telefono) === tel(t)); if (y) { desdeWa = ''; return ir('/c/' + y.id); } }
    return pCliente(null);
  }
  if (a === 'contratos') return pContratos();
  if (a === 'importar') return pImportar();
  if (a === 'difusion') return pDifusion();
  if (a === 'c' && cli(id)) return x === 'editar' ? pCliente(cli(id)) : x === 'alquilar' ? pAlquilar(cli(id), null) : pFicha(cli(id), v);
  if (a === 'a' && alq(id)) return x === 'editar' ? pAlquilar(cli(alq(id).cliente_id), alq(id)) : pAlquiler(alq(id), v);
  pInicio(v, true);
}
let antes = location.hash;
window.addEventListener('hashchange', () => { // el botón Atrás del celular no debe borrar lo que se está llenando
  if (sucio && !confirm('Hay datos sin guardar. ¿Salir sin guardar?')) { history.pushState(null, '', antes || '#/'); return; }
  if (esInicio(antes) && !esInicio(location.hash) && !salidaDesdeLista) posicionLista = estadoLista();
  salidaDesdeLista = false; antes = location.hash; ver();
});

const APK_NOMBRE = 'Alquiler-El-Leones.apk';
const descargaApp = () => NAT ? '' : `<a class="btn" style="margin-top:10px;margin-bottom:10px" href="${APK_NOMBRE}" download="${APK_NOMBRE}">${ic('doc')}Descargar aplicación Android</a>`;
const enlaceApk = () => new URL(APK_NOMBRE, location.origin + location.pathname).href;
function pEntrar(err = '') {
  pinta('Alquiler El Leones', `<form class="ent card"><img src="icono.svg" alt=""><h2>Entrar</h2><p class="mut" style="text-align:center">Entrá con tu correo y contraseña. Si Javier te dio un código, usalo para vincular tu cuenta.</p><label class="c">Correo<input type="email" id="m" autocomplete="username" required value="${esc(LS.get('mt_correo') || '')}"></label><label class="c">Contraseña<input type="password" id="p" autocomplete="current-password" required></label><div id="tr" hidden><label class="c">Código de Javier<input id="k" autocomplete="off" autocapitalize="characters" maxlength="20"></label><label class="chk"><input type="checkbox" id="nv"><span>Es mi primera vez<small>Se crea tu cuenta con este correo y la contraseña que escribás.</small></span></label></div><p class="err" role="alert">${esc(err)}</p><button class="btn p">Entrar</button><button type="button" class="btn" id="sk" style="margin-top:8px">Tengo un código de Javier</button>${descargaApp()}</form>`, false);
  $('#sk').onclick = () => { $('#tr').hidden = false; $('#sk').hidden = true; $('.ent .mut').textContent = 'Usá tu propio correo, no el de Javier.'; $('#k').focus(); };
  $('form').onsubmit = async (e) => { e.preventDefault(); const b = $('form .btn'); b.disabled = true; b.textContent = 'Entrando…'; try { const m = $('#m').value.trim().toLowerCase(); const k = $('#k').value.trim(); if (!$('#tr').hidden && !k) throw new Error('Escribí el código.'); await ($('#nv').checked && k ? Auth.crear(m, $('#p').value) : Auth.entrar(m, $('#p').value)); LS.set('mt_correo', m); if (k) { let ok = false; try { ok = await api('/rest/v1/rpc/mt_equipo_entrar', { m: 'POST', b: { p_codigo: k } }); } finally { if (!ok) Auth.salir(); } if (!ok) { $('#nv').checked = false; throw new Error('Ese código no sirve o ya venció. Pedile otro a Javier.'); } } ver(); } catch (x) { $('.err').textContent = x.message; b.disabled = false; b.textContent = 'Entrar'; } };
}

const nombreTipo = (a) => a.tipo === 'auto' ? 'Auto' : 'Moto';
let filtro = 'calle', busca = '', tipoFiltro = 'todos', tipoNuevo = 'moto', cascoNuevo = null, traspasoAlquiler = null;
const cascoValor = v => v === 'si' ? true : v === 'no' ? false : null;
const cascoTexto = a => a.casco === true ? 'Con casco' : a.casco === false ? 'Sin casco' : 'Casco pendiente';
const cascoClase = a => a.casco === true ? 'ver' : a.casco === false ? 'nar' : '';
const estadoCirculando = a => alquilerActivo(a) ? `<span class="et ver circulando">${a.tipo === 'moto' ? 'Moto circulando' : 'Auto circulando'}</span> ${a.tipo === 'moto' ? `<span class="et ${cascoClase(a)}">${cascoTexto(a)}</span>` : ''}` : '';
const circulacionCliente = c => [...new Map(D.alq.filter(a => a.cliente_id === c.id && alquilerActivo(a)).map(a => [a.tipo + ':' + (a.tipo === 'moto' ? String(a.casco) : ''), a])).values()].map(estadoCirculando).join(' ');
const numeroCliente = c => Number.isSafeInteger(Number(c.numero_cliente)) && Number(c.numero_cliente) > 0 ? Number(c.numero_cliente) : null;
const ordenarClientes = cs => [...cs].sort((a,b) => (numeroCliente(a) ?? Number.MAX_SAFE_INTEGER) - (numeroCliente(b) ?? Number.MAX_SAFE_INTEGER) || String(a.creado || '').localeCompare(String(b.creado || '')) || String(a.id).localeCompare(String(b.id)));
const numeroEtiqueta = c => numeroCliente(c) != null ? 'N.º ' + numeroCliente(c) : '';
function pInicio(v, volver = false) {
  const act = D.alq.filter((a) => !a.devuelto).sort((a, b) => new Date(a.regreso) - new Date(b.regreso)), at = act.filter(tarde);
  pinta('Alquiler El Leones', `<div class="busca">${ic('lupa')}<input type="search" id="q" placeholder="N.º, nombre, cédula, teléfono, placa…" aria-label="Buscar" value="${esc(busca)}"></div>
    <div class="tabs estado" id="estado-tabs"><button data-f="calle"><b>${act.length}</b>En la calle</button><button data-f="tarde" class="${at.length ? 'mal' : ''}"><b>${at.length}</b>Atrasadas</button><button data-f="cli"><b>${D.cli.length}</b>Clientes</button><button class="no-alquilar-tab" data-f="bloqueados"><b>${D.cli.filter(c => riesgoDe(c).riesgo === 'no_alquilar').length}</b>No alquilar</button></div><div class="syncbar"><span class="mut ch">Actualizado ${new Date(D.ultimaCarga).toLocaleTimeString('es-NI', {hour:'numeric',minute:'2-digit'})}</span><button type="button" id="act" class="btn sync-btn">${ic('sync')}Actualizar</button></div>${D.dueno ? '' : '<p class="mut ch" style="margin:0 0 8px">Trabajador · podés registrar y editar clientes, documentos y alquileres.</p>'}${descargaApp()}${D.dueno ? `<button class="btn" id="sol-pol" style="margin-bottom:10px">${ic('doc')}Solicitudes policiales</button>` : ''}<div class="tabs" id="veh-tabs" aria-label="Tipo de vehículo">${[["todos","Todos"],["moto","Motos"],["auto","Autos"]].map(([k, l]) => `<button type="button" data-tipo="${k}"><b></b>${l}</button>`).join("")}</div><div id="li"></div><button class="btn p mas" id="nu">${ic('mas')}Cliente</button>`, false, `<button id="prom" aria-label="Escribir a todos">${ic('chat')}</button>${D.dueno ? `<button id="eq" aria-label="Quién puede entrar">${ic('gente')}</button>` : ''}<button id="sal" aria-label="Cerrar sesión">${ic('salir')}</button>`);
  if ($('#prom')) $('#prom').onclick = () => ir('/difusion');
  if ($('#eq')) $('#eq').onclick = equipo;
  if ($('#sol-pol')) $('#sol-pol').onclick = () => expPanel(true);
  $('#act').onclick = () => sincronizar(true);
  const clientes = ordenarClientes(D.cli);
  const fila = (c, a, n) => { const f = a && falta(a), malos = D.inc.filter((i) => i.cliente_id === c.id && !i.resuelto).length; return `<button class="it" data-ir="${n || '/c/' + c.id}">${cara(c)}<span><b>${numeroEtiqueta(c) ? `<span class="num-cliente">${esc(numeroEtiqueta(c))}</span> ` : ''}${esc(c.nombre)}</b><small>${esc(a ? [nombreTipo(a), a.vehiculo, a.placa].filter(Boolean).join(' · ') : [c.cedula, telV(c.telefono)].filter(Boolean).join(' · ') || 'Sin datos')}</small>${a ? estadoCirculando(a) : circulacionCliente(c)}${malos ? '<span class="et rojo">Con incidentes</span> ' : ''}${etR(c)}</span>${f ? `<span class="et ${f[1]}">${f[0]}</span>` : ''}</button>`; };
  const lista = () => {
    $$('#estado-tabs button').forEach((b) => { const on = !busca && b.dataset.f === filtro; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const q = llano(busca).trim(), qn = q.replace(/[\s-]/g, '');
    const base = filtro === 'tarde' ? at : act;
    const porTipo = (k) => k === 'todos' ? base : base.filter((a) => a.tipo === k);
    $('#veh-tabs').hidden = Boolean(q) || ['cli','bloqueados'].includes(filtro);
    $$('#veh-tabs button').forEach((b) => { const on = b.dataset.tipo === tipoFiltro; $('b', b).textContent = porTipo(b.dataset.tipo).length; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    let h;
    if (q) {
      const r = clientes.filter((c) => { if (filtro === 'bloqueados' && riesgoDe(c).riesgo !== 'no_alquilar') return false; if (/^#\d+$/.test(q)) return numeroCliente(c) === Number(q.slice(1)); const as = D.alq.filter((a) => a.cliente_id === c.id); const t = llano([numeroEtiqueta(c), numeroCliente(c), c.nombre, c.cedula, c.telefono, c.direccion, c.municipio, c.domicilio_cedula, c.municipio_cedula, c.notas, ...(c.referencias || []).flatMap((x) => [x.nombre, x.telefono]), ...as.flatMap((a) => [nombreTipo(a), a.vehiculo, a.placa])].join(' | ')); return q.split(/\s+/).every((w) => t.includes(w)) || t.replace(/[\s-]/g, '').includes(qn); });
      h = r.map((c) => fila(c, D.alq.find((a) => a.cliente_id === c.id && !a.devuelto))).join('') || `<p class="vac">Nadie registrado con «${esc(busca)}».</p>`;
    } else if (filtro === 'bloqueados') h = clientes.filter(c => riesgoDe(c).riesgo === 'no_alquilar').map(c => fila(c)).join('') || '<p class="vac">No hay clientes marcados como No alquilar.</p>';
    else if (filtro === 'cli') h = `<div class="fila"><button class="btn" data-ir="/contratos">${ic('doc')}Repartir contratos</button><button class="btn" data-ir="/importar">${ic('doc')}Importar documento</button></div>` + (clientes.map((c) => fila(c)).join('') || '<p class="vac">Todavía no hay clientes.</p>');
    else h = porTipo(tipoFiltro).map((a) => fila(cli(a.cliente_id), a, '/a/' + a.id)).join('') || `<p class="vac">${filtro === 'tarde' ? 'No hay alquileres atrasados en esta categoría.' : tipoFiltro === 'moto' ? 'No hay motos alquiladas ahora.' : tipoFiltro === 'auto' ? 'No hay autos alquilados ahora.' : 'No hay vehículos alquilados ahora.'}</p>`;
    $('#li').innerHTML = h;
  };
  lista();
  if (volver) reponerLista(posicionLista);
  $('#q').oninput = (e) => { busca = e.target.value; lista(); };
  $('#estado-tabs').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { filtro = b.dataset.f; busca = ''; $('#q').value = ''; lista(); } };
  $('#veh-tabs').onclick = (e) => { const b = e.target.closest('[data-tipo]'); if (b) { tipoFiltro = b.dataset.tipo; lista(); } };
  $('#li').onclick = (e) => { const b = e.target.closest('[data-ir]'); if (b) ir(b.dataset.ir, b); };
  $('#nu').onclick = () => ir('/nuevo');
  $('#sal').onclick = async () => { if (await preguntar('¿Cerrar sesión?', 'Para volver a entrar vas a necesitar tu contraseña.', 'Cerrar sesión')) { Auth.salir(); ver(); } };
  Promise.allSettled([firmar([...Object.values(D.caras), ...Object.values(D.recortes)], true), cargarPerfiles(Object.entries(D.cedulas).filter(([id]) => !D.caras[id] && !D.recortes[id]).map(([, p]) => p))]).then(() => { if (v === vuelta && $('#li')) { const p = estadoLista(); lista(); reponerLista(p); } });
}

// ---------- Escribir a todos / promociones ----------
let promoMsg = '', promoImg = null, promoRefs = true;
const waNum = (t) => { const d = tel(t); return d.length >= 10 && d.length <= 15 ? d : ''; };
function destinatarios(incluirRefs) {
  const map = new Map();
  for (const c of ordenarClientes(D.cli)) {
    if (riesgoDe(c).riesgo === 'no_alquilar') continue; // los "No alquilar" no reciben ofertas
    const t = waNum(c.telefono);
    if (t && !map.has(t)) map.set(t, c.nombre || 'Cliente');
    if (incluirRefs) for (const r of (c.referencias || [])) {
      const rt = waNum(r.telefono);
      if (rt && !map.has(rt)) map.set(rt, (r.nombre || 'Referencia') + (c.nombre ? ' · ref. de ' + c.nombre : ''));
    }
  }
  return [...map.entries()].map(([telefono, nombre]) => ({ telefono, nombre }));
}
async function copiar(t) {
  if (!t) return;
  try { await navigator.clipboard.writeText(t); toast('Copiado'); }
  catch (e) { try { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); toast('Copiado'); } catch (_) { toast('No se pudo copiar'); } }
}
const vcardEsc = (s) => String(s || '').replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n');
function vcfDestinatarios(lista) {
  return lista.map((d, i) => `BEGIN:VCARD\r\nVERSION:3.0\r\nN:;${vcardEsc(d.nombre)};;;\r\nFN:${vcardEsc(d.nombre || 'Cliente ' + (i + 1))}\r\nTEL;TYPE=CELL:+${d.telefono}\r\nEND:VCARD`).join('\r\n');
}
function pDifusion() {
  pinta('Escribir a todos', `
    <p class="mut">Mandales una promoción u oferta a tus clientes del alquiler. Escribí el mensaje, y si querés agregá una imagen. <b>No se incluye</b> a los marcados «No alquilar», ni sus números de referencia.</p>
    <div class="card">
      <label class="c">Mensaje<textarea id="pm" rows="4" maxlength="1000" placeholder="Hola, en El Leones tenemos estas ofertas…">${esc(promoMsg)}</textarea></label>
      <label class="chk"><input type="checkbox" id="pr" ${promoRefs ? 'checked' : ''}><span>Incluir también los números de referencia</span></label>
      <div id="pimg"></div>
      <button type="button" class="btn" id="pfoto">${ic('cam')}Agregar imagen (opcional)</button>
      <input type="file" id="pfile" accept="image/*" hidden>
    </div>
    <div class="syncbar"><span class="mut ch" id="pcount"></span></div>
    <button class="btn p" id="penviar">${ic('chat')}Enviar por WhatsApp</button>
    <div class="fila" style="margin-top:8px"><button class="btn" id="pcopia">${ic('doc')}Copiar números</button><button class="btn" id="pvcf">${ic('doc')}Descargar contactos</button></div>
    <p class="mut ch" style="margin-top:10px">Para mandarlo a todos de una: tocá <b>Copiar números</b> o <b>Descargar contactos</b>, y en WhatsApp creá una <b>lista de difusión</b> con ellos. Abajo también podés escribirle a cada uno por separado.</p>
    <div id="plist" style="margin-top:8px"></div>
  `);
  const pintarImg = () => {
    const box = $('#pimg');
    if (promoImg) { const u = URL.createObjectURL(promoImg); box.innerHTML = `<div class="fila" style="align-items:center;margin:8px 0"><img src="${u}" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:8px"><button type="button" class="btn" id="pquita">Quitar imagen</button></div>`; $('#pquita').onclick = () => { promoImg = null; pintarImg(); }; }
    else box.innerHTML = '';
  };
  const refrescar = () => {
    const l = destinatarios(promoRefs);
    $('#pcount').textContent = l.length + (l.length === 1 ? ' destinatario' : ' destinatarios');
    $('#plist').innerHTML = l.map((d) => `<button class="it" data-wa="${d.telefono}"><span><b>${esc(d.nombre)}</b><small>${esc(telV(d.telefono))}</small></span>${ic('chat')}</button>`).join('') || '<p class="vac">No hay números guardados todavía.</p>';
  };
  pintarImg(); refrescar();
  $('#pm').oninput = (e) => { promoMsg = e.target.value; };
  $('#pr').onchange = (e) => { promoRefs = e.target.checked; refrescar(); };
  $('#pfoto').onclick = () => $('#pfile').click();
  $('#pfile').onchange = (e) => { const f = e.target.files[0]; if (f) { promoImg = f; pintarImg(); } e.target.value = ''; };
  $('#pcopia').onclick = () => { const l = destinatarios(promoRefs); if (!l.length) return toast('No hay números'); copiar(l.map((d) => '+' + d.telefono).join(', ')); };
  $('#pvcf').onclick = () => { const l = destinatarios(promoRefs); if (!l.length) return toast('No hay números'); const blob = new Blob([vcfDestinatarios(l)], { type: 'text/vcard' }); const file = new File([blob], 'Clientes-Alquiler.vcf', { type: 'text/vcard' }); compartir(file); };
  $('#penviar').onclick = async (ev) => {
    const l = destinatarios(promoRefs);
    if (!l.length) return toast('No hay números a quién escribir');
    if (promoImg) {
      try { const f = new File([promoImg], 'promo-' + Date.now() + (promoImg.name.match(/\.\w+$/)?.[0] || '.jpg'), { type: promoImg.type || 'image/jpeg' }); if (promoMsg) await copiar(promoMsg); await compartir(f); toast('Elegí WhatsApp y tu lista de difusión. El texto quedó copiado para pegarlo.'); }
      catch (e) { toast(e.message || 'No se pudo compartir'); }
    } else {
      window.open('https://wa.me/?text=' + encodeURIComponent(promoMsg), '_blank', 'noopener');
    }
  };
  $('#plist').onclick = (e) => { const b = e.target.closest('[data-wa]'); if (b) window.open('https://wa.me/' + b.dataset.wa + (promoMsg ? '?text=' + encodeURIComponent(promoMsg) : ''), '_blank', 'noopener'); };
}

// ---------- Accesos (solo el dueño) ----------
function equipo() {
  const d = dlg('<h2>Quién puede entrar</h2><div id="el">Cargando…</div><button class="btn" data-x style="margin-top:14px">Cerrar</button>');
  const rpc = (f, b) => api('/rest/v1/rpc/' + f, { m: 'POST', b });
  const GR = [['mt_equipo_lista', 'mt_equipo_invitar', 2, 'Trabajadores', 'Pueden registrar, consultar y editar todos los clientes, documentos y alquileres del negocio, igual que vos. Solo vos administrás accesos, autorizás expedientes y borrás registros.', 'Nombre del trabajador'], ['mt_oficiales_lista', 'mt_oficial_invitar', 5, 'Policía', '', 'Nombre y cargo del oficial']];
  const dib = async () => {
    let l; try { l = await Promise.all(GR.map((g) => rpc(g[0], {}))); } catch (e) { $('#el', d).textContent = e.message; return; }
    const si = D.cli.filter((c) => c.autoriza_datos).length;
    GR[1][4] = `Pueden consultar los datos básicos de clientes que aceptaron la verificación (${si} de ${D.cli.length}) y dejar observaciones. Para ver documentos de un expediente deben enviar una solicitud individual.`;
    $('#el', d).innerHTML = GR.map((g, k) => `<h2 style="margin-top:${k ? 22 : 0}px">${g[3]}</h2><p class="mut ch">${g[4]}</p>${l[k].map((x) => `<div class="ref"><div><b>${esc(x.nombre)}</b><br><span class="mut ch">${x.activo ? esc(x.correo) + (x.entrada ? '<br>Última entrada ' + F(x.entrada) : '') : new Date(x.vence) > Date.now() ? 'Código sin usar, vence ' + F(x.vence) : 'Código vencido'}</span></div><button class="btn r" style="width:auto" data-q="${x.id}">Quitar</button></div>`).join('')}${l[k].length < g[2] ? `<label class="c" style="margin-top:10px">${g[5]}<input data-en="${k}" maxlength="60" autocomplete="off"></label><button class="btn p" data-ei="${k}">Crear código</button>` : ''}`).join('');
    $$('[data-q]', d).forEach((b) => { b.onclick = async () => { if (await preguntar('¿Quitarle el acceso?', 'Deja de entrar de inmediato.', 'Quitar')) await ocupado(b, '…', async () => { await rpc('mt_equipo_quitar', { p_id: b.dataset.q }); await dib(); }); }; });
    $$('[data-ei]', d).forEach((b) => { b.onclick = () => ocupado(b, 'Creando…', async () => {
      const g = GR[b.dataset.ei], n = $(`[data-en="${b.dataset.ei}"]`, d).value.trim(); if (!n) throw new Error('Escribí el nombre');
      const k = (await rpc(g[1], { p_nombre: n })).replace(/(.{4})(?=.)/g, '$1-');
      await dib();
      const t = `Entrá a ${location.origin + location.pathname}, tocá «Tengo un código de Javier» y usá este código: ${k}. Vence en 2 días y sirve una sola vez.\n\nDescargar la aplicación Android: ${enlaceApk()}`;
      const q = dlg(`<h2>Código para ${esc(n)}</h2><p style="font-size:24px;font-weight:700;text-align:center;letter-spacing:1px">${k}</p><p class="mut">Mandáselo solo a esa persona. No se vuelve a mostrar, vence en 2 días y sirve una vez.</p><div class="fila"><button class="btn" data-x>Cerrar</button><button class="btn p" id="cm">Compartir</button></div>`);
      $('#cm', q).onclick = () => mandarTexto(t);
    }); });
  };
  dib();
}
// ---------- Solicitudes de expedientes individuales ----------
const EXP_SCOPES = { identidad:'Identidad, cédula y fotos', domicilio:'Domicilio registrado', contratos:'Contratos e historial de alquileres' };
const EXP_STATES = { pendiente:['Pendiente','nar'], autorizado:['Autorizado','ver'], rechazado:['Rechazado','rojo'], revocado:['Revocado','rojo'], vencido:['Vencido',''] };
const expRpc = (nombre,b={}) => api('/rest/v1/rpc/mt_expediente_'+nombre,{m:'POST',b});
const expFecha = v => v ? new Date(v).toLocaleString('es-NI',{dateStyle:'short',timeStyle:'short'}) : '—';
const expAlcance = s => (s || []).map(k=>EXP_SCOPES[k]).filter(Boolean).join(' · ');
const expChecks = s => s.filter(k=>Object.hasOwn(EXP_SCOPES,k)).map(k=>`<label class="chk"><input type="checkbox" name="alcance" value="${k}"><span>${esc(EXP_SCOPES[k])}</span></label>`).join('');
const expElegidos = d => $$('input[name="alcance"]:checked',d).map(b=>b.value);
const alquilerActivo = a => !!a && !a.devuelto && Number.isFinite(Date.parse(a.salida)) && Date.parse(a.salida)<=Date.now();
const etiquetaActivo = '<span class="et ver">Alquiler activo</span> ';
function expSolicitud(identificador='') {
  const d=dlg(`<h2>Solicitar expediente</h2><p class="mut">Ingresá el identificador que ya conocés y la referencia del caso. El dueño deberá autorizar los datos necesarios.</p><form id="exp-form"><label class="c">Nombre, cédula o número de registro<input id="exp-ident" maxlength="120" required value="${esc(identificador)}"></label><label class="c">Referencia del caso u oficio<input id="exp-ref" minlength="3" maxlength="120" required></label><label class="c">Motivo concreto de la consulta<textarea id="exp-mot" rows="3" minlength="8" maxlength="500" required></textarea></label><b>Documentos necesarios</b>${expChecks(Object.keys(EXP_SCOPES))}<div class="fila"><button type="button" class="btn" data-x>Cancelar</button><button class="btn p" id="exp-enviar">Enviar solicitud</button></div></form>`);
  $('#exp-form',d).onsubmit=e=>{e.preventDefault(); ocupado($('#exp-enviar',d),'Enviando…',async()=>{const pedido=expElegidos(d); if(!pedido.length) throw new Error('Seleccioná los datos necesarios.'); await expRpc('solicitar',{p_identificador:$('#exp-ident',d).value.trim(),p_referencia:$('#exp-ref',d).value.trim(),p_motivo:$('#exp-mot',d).value.trim(),p_pedido:pedido}); d.close(); expPanel(false); toast('Solicitud enviada');});};
}
function expPanel(dueno=D.dueno) {
  const d=dlg(`<h2>${dueno?'Solicitudes policiales':'Mis solicitudes'}</h2><p class="mut">${dueno?'Revisá cada solicitud y autorizá solo su alcance necesario. Podés retirar el acceso en cualquier momento.':'El acceso a documentos es individual, de solo lectura y vence automáticamente.'}</p><div class="fila"><button class="btn" id="exp-actualizar">${ic('sync')}Actualizar</button>${dueno?'':'<button class="btn p" id="exp-nueva">'+ic('mas')+'Solicitar expediente</button>'}</div><div id="exp-lista" style="margin-top:12px">Cargando…</div><button class="btn" data-x style="margin-top:12px">Cerrar</button>`);
  let rev=0;
  const dib=async()=>{const turno=++rev, caja=$('#exp-lista',d); try{const l=await expRpc('lista'); if(!d.open||turno!==rev)return; caja.innerHTML=(l||[]).map(r=>{const st=EXP_STATES[r.estado]||['Sin estado',''];return `<section class="card" style="margin-bottom:10px"><div class="fila"><b>${esc(r.referencia)}</b><span class="et ${st[1]}">${st[0]}</span></div><p><b>Identificador solicitado:</b> ${esc(r.identificador)}<br><b>Oficial:</b> ${esc(r.oficial)}<br><b>Motivo:</b> ${esc(r.motivo)}</p><p class="mut ch">Solicitado: ${esc(expAlcance(r.pedido))}<br>${esc(expFecha(r.creado))}</p>${r.alcance?.length?`<p class="mut ch">Autorizado: ${esc(expAlcance(r.alcance))}<br>Vence: ${esc(expFecha(r.vence))}</p>`:''}${dueno&&r.fundamento?`<p class="mut ch">Fundamento: ${esc(r.fundamento)}</p>`:''}${dueno?`<p class="mut ch">Consultas y documentos: ${Number(r.consultas)||0}${r.ultima_consulta?' · '+esc(expFecha(r.ultima_consulta)):''}</p>${r.estado==='pendiente'?`<div class="fila"><button class="btn" data-rechazar="${esc(r.id)}">Rechazar</button><button class="btn p" data-autorizar="${esc(r.id)}">Revisar y autorizar</button></div>`:''}${r.estado==='autorizado'?`<button class="btn r" data-revocar="${esc(r.id)}">Revocar acceso</button>`:''}<button class="btn" style="margin-top:8px" data-historial="${esc(r.id)}">${ic('reloj')}Historial</button>`:r.estado==='autorizado'?`<button class="btn p" data-ver="${esc(r.id)}">${ic('doc')}Ver expediente autorizado</button>`:''}</section>`;}).join('')||'<p class="vac">Todavía no hay solicitudes.</p>';
      const buscar=id=>l.find(r=>r.id===id);
      $$('[data-autorizar]',d).forEach(b=>b.onclick=()=>expAutorizar(buscar(b.dataset.autorizar),dib));
      for(const [atributo,decision,titulo] of [['rechazar','rechazado','Rechazar solicitud'],['revocar','revocado','Revocar acceso']]) $$(`[data-${atributo}]`,d).forEach(b=>b.onclick=async()=>{if(!await preguntar(titulo,decision==='revocado'?'Se bloquearán las nuevas consultas del expediente.':'No se concederá acceso al expediente.',titulo))return; await ocupado(b,'Guardando…',async()=>{await expRpc('resolver',{p_id:b.dataset[atributo],p_decision:decision,p_cliente:null,p_alcance:[],p_fundamento:null});await dib();toast(decision==='revocado'?'Acceso revocado':'Solicitud rechazada');});});
      $$('[data-historial]',d).forEach(b=>b.onclick=()=>ocupado(b,'Consultando…',()=>expHistorial(buscar(b.dataset.historial))));
      $$('[data-ver]',d).forEach(b=>b.onclick=()=>ocupado(b,'Consultando…',()=>expVer(buscar(b.dataset.ver))));
    }catch(e){if(d.open&&turno===rev)caja.textContent=e.message;}};
  $('#exp-actualizar',d).onclick=()=>ocupado($('#exp-actualizar',d),'Actualizando…',dib);
  if(!dueno)$('#exp-nueva',d).onclick=()=>{d.close();expSolicitud();};
  dib();
}
function expAutorizar(r,actualizar) {
  const opciones=ordenarClientes(D.cli).map(c=>`<option value="${esc(c.id)}">${esc(numeroEtiqueta(c)+' · '+c.nombre+(c.cedula?' · cédula termina en '+c.cedula.slice(-4):''))}</option>`).join('');
  const d=dlg(`<h2>Autorizar expediente individual</h2><p><b>${esc(r.oficial)}</b> · ${esc(r.referencia)}<br>Solicita: ${esc(r.identificador)}<br>Motivo: ${esc(r.motivo)}</p><form id="exp-aprobar"><label class="c">Seleccioná el cliente que corresponde<select id="exp-cliente" required><option value="">Elegí un registro (sin selección automática)</option>${opciones}</select></label><div id="exp-confirmacliente" class="mut ch"></div><b>Alcance que vas a autorizar</b>${expChecks(r.pedido||[])}<label class="c">Fundamento de la autorización (oficio o base documentada)<textarea id="exp-base" rows="3" minlength="8" maxlength="500" required></textarea></label><label class="chk"><input type="checkbox" id="exp-confirmar" required><span>Verifiqué la identidad del oficial, el cliente, el fundamento y los documentos necesarios.</span></label><p class="mut ch">Acceso de solo lectura durante 48 horas. Podés revocarlo antes. No autoriza otros clientes.</p><div class="fila"><button type="button" class="btn" data-x>Cancelar</button><button class="btn p" id="exp-ok">Autorizar 48 horas</button></div></form>`);
  $('#exp-cliente',d).onchange=()=>{const c=D.cli.find(c=>c.id===$('#exp-cliente',d).value);$('#exp-confirmacliente',d).textContent=c?`${numeroEtiqueta(c)} · ${c.nombre} · ${c.cedula||'Sin cédula'}`:'';};
  $('#exp-aprobar',d).onsubmit=e=>{e.preventDefault();ocupado($('#exp-ok',d),'Autorizando…',async()=>{const alcance=expElegidos(d);if(!alcance.length)throw new Error('Elegí los datos necesarios para el caso.');if(!$('#exp-confirmar',d).checked)throw new Error('Verificá la solicitud antes de autorizar.');await expRpc('resolver',{p_id:r.id,p_decision:'autorizado',p_cliente:$('#exp-cliente',d).value,p_alcance:alcance,p_fundamento:$('#exp-base',d).value.trim()});d.close();await actualizar();toast('Expediente autorizado durante 48 horas');});};
}
async function expHistorial(r) {
  const l=await expRpc('historial',{p_id:r.id});const acciones={solicitado:'Solicitud enviada',autorizado:'Autorización',rechazado:'Rechazo',revocado:'Revocación',consultado:'Expediente consultado',documento:'Documento consultado'};
  dlg(`<h2>Historial · ${esc(r.referencia)}</h2>${(l||[]).map(a=>`<div class="ref"><div><b>${esc(acciones[a.accion]||a.accion)}</b><br><span class="mut ch">${esc(a.actor)} · ${esc(expFecha(a.creado))}</span></div></div>`).join('')||'<p class="vac">No hay actividad.</p>'}<button class="btn" data-x style="margin-top:12px">Cerrar</button>`);
}
function expCerrarAlVencer(d,vence){const ms=Date.parse(vence)-Date.now();if(!Number.isFinite(ms)||ms<=0){d.close();return;}const t=setTimeout(()=>{if(d.open){d.close();toast('El acceso al expediente venció.');}},Math.min(ms,2147483647));d.addEventListener('close',()=>clearTimeout(t),{once:true});}
async function expVer(r) {
  const c=await expRpc('ver',{p_id:r.id});const a=c.alcance||[];
  const d=dlg(`<h2>${esc(c.nombre)}</h2><p class="mut">${c.numero?'N.º '+esc(c.numero)+' · ':''}Solo lectura · vence ${esc(expFecha(c.vence))}</p>${a.includes('identidad')?`<div class="card"><b>Cédula</b><p>${esc(c.cedula||'No registrada')}</p></div>`:''}${a.includes('domicilio')?`<div class="card"><b>Domicilio de cédula</b><p>${esc([c.domicilio_cedula,c.municipio_cedula].filter(Boolean).join(', ')||'No registrado')}${c.domicilio_parcial?' (registro parcial)':''}</p><b>Dirección registrada</b><p>${esc([c.direccion_registrada,c.municipio_registrado].filter(Boolean).join(', ')||'No registrada')}</p></div>`:''}${a.includes('contratos')?`<div class="card"><b>Historial de alquileres</b>${(c.alquileres||[]).map(x=>`<div class="ref"><div><b>${esc([nombreTipo(x),x.vehiculo,x.placa].filter(Boolean).join(' · '))}</b><br><small>${esc(expFecha(x.salida))} – ${esc(expFecha(x.regreso))}</small></div>${alquilerActivo(x)?etiquetaActivo:x.devuelto?'<span class="et">Devuelto</span>':''}</div>`).join('')||'<p class="mut">No hay alquileres registrados.</p>'}</div>`:''}<div class="card"><b>Documentos autorizados</b>${(c.documentos||[]).map(f=>`<button class="btn" style="margin-top:8px" data-exp-doc="${esc(f.id)}">${ic('doc')}${esc(TIPOS[f.tipo]||'Documento')}</button>`).join('')||'<p class="mut">No hay documentos disponibles en este alcance.</p>'}</div><button class="btn" data-x>Cerrar</button>`);
  expCerrarAlVencer(d,c.vence);
  $$('[data-exp-doc]',d).forEach(b=>b.onclick=()=>ocupado(b,'Abriendo…',async()=>{const f=await expRpc('foto',{p_id:r.id,p_foto:b.dataset.expDoc}); if(!d.open)return; let u='';if(typeof f.jpeg==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(f.jpeg))u='data:image/jpeg;base64,'+f.jpeg;else if(f.ruta&&f.ttl>0){const s=await api(`/storage/v1/object/sign/${B}`,{m:'POST',b:{expiresIn:Math.min(60,f.ttl),paths:[f.ruta]}});if(s?.[0]?.signedURL?.startsWith('/object/sign/'))u=CFG.url+'/storage/v1'+s[0].signedURL;}if(!u)throw new Error('No se pudo abrir este documento.');if(!d.open)return;const q=dlg(`<h2>${esc(TIPOS[f.tipo]||'Documento')}</h2>${f.ruta&&esVideo(f.ruta)?`<video src="${esc(u)}" controls playsinline style="width:100%"></video>`:f.ruta&&/\.pdf$/i.test(f.ruta)?`<a class="btn" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Abrir PDF</a>`:`<img src="${esc(u)}" alt="${esc(TIPOS[f.tipo]||'Documento')}" style="max-width:100%;max-height:68vh;object-fit:contain;display:block;margin:auto">`}<button class="btn" data-x style="margin-top:12px">Cerrar</button>`);expCerrarAlVencer(q,c.vence);d.addEventListener('close',()=>{if(q.open)q.close();},{once:true});}));
}

// ---------- Pantalla del oficial ----------
const WA_JAVIER = '50588449696'; // a este WhatsApp le escriben los oficiales
const waAviso = (nombre) => `https://wa.me/${WA_JAVIER}?text=${encodeURIComponent(nombre ? `Hola Javier, le aviso sobre el cliente ${nombre}: ` : 'Hola Javier, le escribo por un cliente del alquiler: ')}`;
const MARCA_PRIORITARIA = 'ALERTA PRIORITARIA: ';
const esPrioritaria = o => o?.riesgo === 'precaucion' && String(o?.nota || '').startsWith(MARCA_PRIORITARIA);
const motivoObservacion = o => esPrioritaria(o) ? String(o.nota).slice(MARCA_PRIORITARIA.length) : String(o?.nota || '');
function datosObservacion(tipo, texto) {
  const n = String(texto || '').trim();
  if (tipo === 'prioritaria') {
    if (!n) throw new Error('Escribí el motivo verificable de la alerta.');
    if (n.length + MARCA_PRIORITARIA.length > 300) throw new Error('El motivo debe tener como máximo ' + (300 - MARCA_PRIORITARIA.length) + ' caracteres.');
    return { riesgo: 'precaucion', nota: MARCA_PRIORITARIA + n };
  }
  return { riesgo: tipo, nota: n };
}
function pOficial(busqueda = '') {
  pinta('Verificación de clientes', `<p class="mut">Consultá los clientes que aceptaron la verificación o solicitá documentos de un expediente individual.</p>${descargaApp()}<a class="btn" style="margin-bottom:12px" href="${waAviso()}" target="_blank" rel="noopener">${ic('chat')}Escribirle a Javier</a><div class="busca">${ic('lupa')}<input type="search" id="q" placeholder="Nombre, cédula o placa" aria-label="Buscar" value="${esc(busqueda)}"></div><div class="syncbar"><span class="mut ch">${D.lista.length} clientes autorizados · actualizado ${new Date(D.ultimaCarga).toLocaleTimeString('es-NI', {hour:'numeric',minute:'2-digit'})}</span><button type="button" id="act" class="btn sync-btn">${ic('sync')}Actualizar</button></div><div class="fila" style="margin-bottom:12px"><button class="btn p" id="sol-nueva">${ic('mas')}Solicitar expediente</button><button class="btn" id="sol-mis">${ic('doc')}Mis solicitudes</button></div><div id="li"></div>`, false, `<button id="sal" aria-label="Cerrar sesión">${ic('salir')}</button>`);
  const lista = () => { const q = llano($('#q').value).trim(), l = [...D.lista].sort((a,b) => new Date(b.registrado || 0) - new Date(a.registrado || 0)).filter((c) => !q || q.split(/\s+/).every((w) => llano([c.nombre, c.cedula, c.vehiculo, c.placa].join(' ')).includes(w)) || llano([c.cedula, c.placa].join('|')).replace(/[\s-]/g, '').includes(q.replace(/[\s-]/g, ''))); $('#li').innerHTML = l.map((c) => `<button class="it" data-c="${c.id}"><span class="av">${ic('escudo')}</span><span><b>${esc(c.nombre)}</b><small>${esc(c.cedula || 'Sin cédula')}${c.vehiculo ? `<br><b style="color:var(--ink)">Tiene: ${esc([c.vehiculo, c.placa].filter(Boolean).join(' · '))}</b>` : ''}${c.registrado ? '<br>Ingreso: ' + esc(F(c.registrado)) : ''}${c.nota ? '<br>' + esc(motivoObservacion(c)) : ''}</small>${c.vehiculo?etiquetaActivo:''}</span><span class="et ${esPrioritaria(c) ? 'rojo' : RIE[c.riesgo || 'sin_consultar'][1]}">${esPrioritaria(c) ? 'Alerta prioritaria' : c.riesgo ? RIE[c.riesgo][0] : 'Sin revisar'}</span></button>`).join('') || '<p class="vac">No hay clientes para mostrar.</p>'; };
  lista(); $('#q').oninput = lista; $('#act').onclick = () => sincronizar(true);
  $('#sol-nueva').onclick=()=>expSolicitud(); $('#sol-mis').onclick=()=>expPanel(false);
  $('#sal').onclick = async () => { if (await preguntar('¿Cerrar sesión?', 'Para volver a entrar vas a necesitar tu contraseña.', 'Cerrar sesión')) { Auth.salir(); ver(); } };
  $('#li').onclick = (e) => {
    const b = e.target.closest('[data-c]'); if (!b) return; const c = D.lista.find((x) => x.id === b.dataset.c);
    const d = dlg(`<h2>${esc(c.nombre)}</h2><p class="mut">${esc(c.cedula)}${c.vehiculo ? `<br>Tiene ahora: ${esc([c.vehiculo, c.placa].filter(Boolean).join(' · '))}, desde ${F(c.salida)}` : ''}</p><label class="c">Recomendación<select id="ri"><option value="sin_alerta">Sin alerta</option><option value="precaucion">Precaución</option><option value="no_alquilar">Recomendar no alquilar</option><option value="prioritaria">Alerta de alta prioridad · revisar</option></select></label><label class="c">Observación o motivo verificable<textarea id="rn" rows="3" maxlength="300">${esc(motivoObservacion(c))}</textarea></label><p class="mut ch">La alerta prioritaria requiere un motivo verificable. Es una solicitud de revisión, no una declaración de culpabilidad. El taller verá tu nombre y la fecha.</p><a class="btn" style="margin-bottom:8px" href="${esc(waAviso(c.nombre))}" target="_blank" rel="noopener">${ic('chat')}Avisar a Javier por WhatsApp</a><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Guardar</button></div>`);
    if (esPrioritaria(c)) $('#ri', d).value = 'prioritaria'; else if (c.riesgo) $('#ri', d).value = c.riesgo;
    $('#ok', d).onclick = (z) => ocupado(z.currentTarget, 'Guardando…', async () => { const datos = datosObservacion($('#ri', d).value, $('#rn', d).value); await api('/rest/v1/rpc/mt_oficial_observar', { m: 'POST', b: { p_cliente: c.id, p_riesgo: datos.riesgo, p_nota: datos.nota } }); Object.assign(c, datos); d.close(); lista(); toast('Observación guardada'); });
  };
}
async function mandarTexto(t) {
  if (NAT) { NAT.compartirTexto(t); return true; }
  if (navigator.share) { try { await navigator.share({ text: t }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  try { await navigator.clipboard.writeText(t); toast('Copiado: pegalo en WhatsApp'); return true; } catch (e) { toast('No se pudo copiar'); return false; }
}

// ---------- Consulta a la policía: un cliente a la vez y con su autorización ----------
const RIE = { sin_consultar: ['Sin consultar', ''], sin_alerta: ['Sin alerta', 'ver'], precaucion: ['Precaución', 'nar'], no_alquilar: ['No alquilar', 'rojo'] };
// Cuenta la última observación de cada oficial; manda la más seria, sea tuya o de ellos
function obsDe(c) { const v = new Set(); return D.obs.filter((o) => o.cliente_id === c.id && !v.has(o.oficial_id) && v.add(o.oficial_id)); }
function riesgoDe(c) { const n = ['sin_consultar', 'sin_alerta', 'precaucion', 'no_alquilar'], l = [{ riesgo: c.riesgo, nota: c.riesgo_nota, creado: c.riesgo_fecha }, ...obsDe(c).map((o) => ({ ...o, nota: `${o.oficial}: ${o.nota || 'sin comentario'}` }))]; return l.sort((a, b) => n.indexOf(b.riesgo) - n.indexOf(a.riesgo))[0]; }
const alertasPrioritarias = c => obsDe(c).filter(esPrioritaria);
const etR = (c) => { const x = riesgoDe(c).riesgo; const alerta = alertasPrioritarias(c).length > 0; return (x === 'no_alquilar' ? '<span class="et rojo">No alquilar</span>' : x === 'precaucion' && !alerta ? '<span class="et nar">Precaución</span>' : '') + (alerta ? ' <span class="et rojo">Alerta prioritaria</span>' : ''); };
function riesgo(c) {
  const d = dlg(`<h2>Nivel de riesgo</h2><label class="c">Después de consultar<select id="ri">${Object.entries(RIE).map(([k, x]) => `<option value="${k}">${x[0]}</option>`).join('')}</select></label><label class="c">Nota corta<input id="rn" maxlength="200" placeholder="Consultado el lunes, no entregar" value="${esc(c.riesgo_nota)}"><small class="mut">Sin escribir delitos: alcanza con saber si se le alquila o no.</small></label><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Guardar</button></div>`);
  $('#ri', d).value = c.riesgo;
  $('#ok', d).onclick = (e) => ocupado(e.currentTarget, 'Guardando…', async () => { const v = $('#ri', d).value; poner(D.cli, await tb.cambiar('mt_clientes', c.id, { riesgo: v, riesgo_nota: $('#rn', d).value.trim(), riesgo_fecha: v === 'sin_consultar' ? null : new Date().toISOString() })); d.close(); ver(); });
}
async function marcarNoAlquilar(c, btn) {
  const quitar = c.riesgo === 'no_alquilar';
  if (!await preguntar(quitar ? '¿Quitar marca de No alquilar?' : '¿Marcar como No alquilar?', quitar ? 'Se quitará solamente la marca interna del negocio.' : 'Quedará marcado en rojo en su registro y en la lista de No alquilar. No se enviará ningún mensaje.', quitar ? 'Quitar marca' : 'No alquilar')) return;
  await ocupado(btn, 'Guardando…', async () => {
    poner(D.cli, await tb.cambiar('mt_clientes', c.id, { riesgo: quitar ? 'sin_consultar' : 'no_alquilar', riesgo_nota: quitar ? '' : 'Decisión administrativa del negocio.', riesgo_fecha: quitar ? null : new Date().toISOString() }));
    await ver(); toast(quitar ? 'Marca retirada' : 'Marcado como No alquilar');
  });
}
async function consultar(c) {
  if (!c.autoriza_datos) return toast('Primero confirmá abajo que ya aceptó');
  if (!c.cedula) return toast('Falta la cédula. Agregala en Editar');
  if (!await preguntar('Consultar a la policía', `Se comparte solo el nombre y la cédula de ${c.nombre}. Vos elegís a qué oficial mandarlo.`, 'Elegir oficial')) return;
  if (!await mandarTexto(`Buenas, le saluda Taller El Leones. Este cliente quiere alquilar un vehículo y aceptó que se verifiquen sus datos.\n\nNombre: ${c.nombre}\nCédula: ${c.cedula}\n\n¿Me recomienda precaución con esta persona? Con un sí o un no me basta.`)) return;
  try { poner(D.cli, await tb.cambiar('mt_clientes', c.id, { consulta_fecha: new Date().toISOString() })); ver(); } catch (e) { toast(e.message); }
}

// ---------- Fotos que esperan a guardarse ----------
function bandeja(caja, tipos, pend, alCambiar = () => {}) {
  const urls=[];
  let vueltaMini=0;
  const dib=()=>{
    const v=++vueltaMini;urls.splice(0).forEach(u=>URL.revokeObjectURL(u));
    caja.innerHTML=pend.length?'<div class="fotos">'+pend.map((p,i)=>{
      const video=p.file.type.startsWith('video/');let u='';if(video){u=URL.createObjectURL(p.file);urls.push(u);}
      return '<button type="button" class="fo" data-i="'+i+'" aria-label="'+esc(TIPOS[p.tipo])+', ver, cambiar o quitar">'+(video?'<video src="'+u+'#t=0.1" muted playsinline preload="metadata"></video><i class="play">▶</i>':'<img data-mini="'+i+'" hidden alt="'+esc(TIPOS[p.tipo])+'"><i data-cargando="'+i+'" class="foto-cargando">Cargando foto…</i>')+'<span>'+esc(TIPOS[p.tipo])+'</span></button>';
    }).join('')+'</div>':'';
    let cola=Promise.resolve();pend.forEach((p,i)=>{if(p.file.type.startsWith('video/'))return;cola=cola.then(()=>v===vueltaMini?Lector.miniatura(p.file):null).then(u=>{
      if(!u||v!==vueltaMini||!caja.isConnected)return;const im=$('[data-mini="'+i+'"]',caja),c=$('[data-cargando="'+i+'"]',caja);if(!im||!c)return;
      im.onload=()=>{im.hidden=false;c.hidden=true;};im.onerror=()=>{im.hidden=true;c.hidden=false;c.textContent='No se pudo mostrar. Tocá para revisar.';};im.src=u;
    }).catch(()=>{if(v===vueltaMini){const c=$('[data-cargando="'+i+'"]',caja);if(c)c.textContent='No se pudo abrir. Tocá para revisar.';}});});
  };
  caja.onclick=e=>{
    const b=e.target.closest('[data-i]');if(!b)return;const i=+b.dataset.i,p=pend[i];if(!p)return;
    const d=dlg('<h2>Ver y clasificar foto</h2><div id="vista-pendiente" class="circulacion-preview"><p class="mut ch">Cargando imagen…</p></div><p class="mut ch">Elegí el tipo correcto. Al marcar una cédula se intenta leer otra vez.</p>'+([...tipos,...(p.tipo==='rostro_cedula_elegido'?['rostro_cedula_elegido']:[])]).filter(t=>(!t.startsWith('rostro_cedula')||p.tipo===t)&&(t!=='circulacion'||!p.file.type.startsWith('video/'))).map(t=>'<button class="btn" style="margin-bottom:8px" data-t="'+t+'">'+TIPOS[t]+(p.tipo===t?' ✓':'')+'</button>').join('')+'<button class="btn r" data-t="">Quitar</button><button class="btn" style="margin-top:8px" data-x>Cerrar</button>');
    const vista=$('#vista-pendiente',d);if(p.file.type.startsWith('video/'))vista.textContent='Video seleccionado.';else Lector.miniatura(p.file).then(u=>{if(d.open){vista.innerHTML='<img alt="Imagen seleccionada">';$('img',vista).src=u;}}).catch(()=>{if(d.open)vista.textContent='No se pudo abrir esta imagen. Quitala y volvé a seleccionarla.';});
    d.addEventListener('click',z=>{const t=z.target.closest('[data-t]');if(!t)return;const anterior=p.tipo;if(t.dataset.t)p.tipo=t.dataset.t;else pend.splice(i,1);d.close();dib();alCambiar(t.dataset.t?p:null,anterior);});
  };
  dib();return dib;
}
async function subirPend(pend, cid, aid, di) {
  let n = 0; const tot = pend.length;
  while (pend.length) { n++; di(`Subiendo ${n} de ${tot}…`); const f = await subir(pend[0].file, pend[0].tipo, cid, aid, (x) => di(`Subiendo ${n} de ${tot}… ${Math.round(x * 100)}%`)); pend.shift(); if (esRecorteCedula(f)) { D.recortes[cid] = f.ruta; } else if (f.tipo === 'rostro' && !esVideo(f.ruta)) D.caras[cid] = f.ruta; else if (f.tipo === 'cedula_frente') D.cedulas[cid] = f.ruta; }
}

// ---------- Retrato del documento, sin modificar el original ----------
async function recortarRetrato(fuente) {
  let original = await Lector.abrir(fuente); const tarj = Lector.tarjeta(original, 'azul'); if (tarj) original = tarj;
  return new Promise((resolver) => {
    let resultado = null, cx = tarj ? .19 : .28, cy = tarj ? .45 : .54, zoom = tarj ? .5 : .44, color = 115, luz = 105, contraste = 105;
    const d = dlg(`<h2>Ajustar foto con la cédula</h2><p class="mut ch">Tocá o arrastrá el cuadro hasta el rostro. Ajustá tamaño, color y luz. Si el original está en blanco y negro, no se inventan colores.</p><div class="recorte-doc"><canvas id="rec-doc" aria-label="Tocá el rostro de la cédula"></canvas></div><label class="c">Tamaño del cuadro<input type="range" id="rec-tam" min="5" max="95" value="${tarj ? 50 : 44}" aria-label="Tamaño del recorte"></label><div class="dos"><label class="c">Color<input type="range" id="rec-color" min="0" max="200" value="115"></label><label class="c">Luz<input type="range" id="rec-luz" min="70" max="145" value="105"></label></div><label class="c">Contraste<input type="range" id="rec-contraste" min="80" max="140" value="105"></label><div class="recorte-prev"><canvas id="rec-prev" width="160" height="160" aria-label="Vista previa del retrato"></canvas><button type="button" class="btn" id="rec-girar">Girar foto 90°</button></div><div class="fila"><button class="btn" data-x>Omitir</button><button class="btn circulando" id="rec-ok">Guardar foto de perfil</button></div>`);
    const cv = $('#rec-doc', d), prev = $('#rec-prev', d);
    function area() {
      const lado = Math.min(original.width, original.height) * zoom;
      return [Math.max(0, Math.min(original.width-lado, cx*original.width-lado/2)), Math.max(0, Math.min(original.height-lado, cy*original.height-lado/2)), lado];
    }
    function pintarRecorte(o) {
      const [x,y,lado]=area(), ctx=o.getContext('2d',{willReadFrequently:true});
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(original,x,y,lado,lado,0,0,o.width,o.height);
      // Ajuste de los colores que ya existen en la foto, no generación de un rostro.
      const im=ctx.getImageData(0,0,o.width,o.height), data=im.data;
      for(let i=0;i<data.length;i+=4){
        const gris=(data[i]*.299+data[i+1]*.587+data[i+2]*.114);
        for(let k=0;k<3;k++) data[i+k]=((gris+(data[i+k]-gris)*color/100)*luz/100-128)*contraste/100+128;
      }
      ctx.putImageData(im,0,0);
    }
    function dibujar() {
      const k = Math.min(1, 720 / Math.max(original.width, original.height)); cv.width = Math.max(1,Math.round(original.width*k)); cv.height = Math.max(1,Math.round(original.height*k));
      const ctx = cv.getContext('2d'), [x,y,lado] = area(), sx = cv.width/original.width, sy = cv.height/original.height;
      ctx.drawImage(original,0,0,cv.width,cv.height); ctx.strokeStyle='#22c55e'; ctx.lineWidth=3; ctx.strokeRect(x*sx,y*sy,lado*sx,lado*sy);
      pintarRecorte(prev);
    }
    const mover = e => { const r=cv.getBoundingClientRect(); cx=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)); cy=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)); dibujar(); };
    cv.addEventListener('pointerdown',e=>{try{cv.setPointerCapture(e.pointerId);}catch{} mover(e);});
    cv.addEventListener('pointermove',e=>{if(cv.hasPointerCapture(e.pointerId))mover(e);});
    $('#rec-color',d).oninput=e=>{color=+e.target.value;dibujar();};
    $('#rec-luz',d).oninput=e=>{luz=+e.target.value;dibujar();};
    $('#rec-contraste',d).oninput=e=>{contraste=+e.target.value;dibujar();};
    $('#rec-tam',d).oninput = e => { zoom=Number(e.target.value)/100; dibujar(); };
    $('#rec-girar',d).onclick=()=>{original=Lector.girar(original,90,1);cx=.5;cy=.5;dibujar();};
    $('#rec-ok',d).onclick=()=>ocupado($('#rec-ok',d),'Preparando…',async()=>{const o=Lector.lienzo(384,384);pintarRecorte(o);const b=await new Promise(ok=>o.toBlob(ok,'image/jpeg',.92));if(!b)throw new Error('No se pudo preparar el retrato.');resultado=new File([b],'retrato-de-cedula.jpg',{type:'image/jpeg'});d.close();});
    d.addEventListener('close',()=>resolver(resultado)); dibujar();
  });
}

// ---------- Registrar o editar cliente ----------
function pCliente(c0) {
  const c = c0 || { nombre: '', cedula: '', telefono: desdeWa ? desdeWa.replace(/^505(?=\d{8}$)/, '') : '', direccion: '', municipio: '', domicilio_cedula: '', municipio_cedula: '', domicilio_cedula_parcial: false, referencias: [], notas: '', lat: null, lng: null };
  desdeWa = '';
  const pend = [], refs = Array.from({length:Math.max(4,(c.referencias||[]).length)},(_,i)=>({nombre:'',telefono:'',...(c.referencias||[])[i]}));
  const tiposVehiculo=['circulacion','vehiculo_antes','casco'];
  let datosMoto={}, dudasMoto=[];
  const filaRef=(r,i)=>`<div class="dos"><label class="c">Nombre ${i+1}<input data-rn="${i}" maxlength="60" autocomplete="off" value="${esc(r.nombre)}"></label><label class="c">Teléfono<input data-rt="${i}" type="tel" maxlength="40" autocomplete="off" value="${esc(r.telefono)}"></label></div>`;
  let pt = tienePunto(c) ? { lat: c.lat, lng: c.lng } : null, creado = c0;
  pinta(c0 ? 'Editar cliente' : 'Cliente nuevo', `<button type="button" class="sub leer" id="cap"><span style="display:flex;gap:8px">${ic('cam')}Cargar capturas</span><small>Cédula, contactos, rostro, contrato y circulación, juntos</small></button><div class="fila" style="margin-top:8px"><button type="button" class="btn" id="foto-frente-pend">${ic('cam')}Cédula frente</button><button type="button" class="btn" id="foto-reverso-pend">${ic('cam')}Cédula reverso</button></div><button type="button" class="btn" id="foto-personal-pend" style="margin-top:8px">${ic('cam')}Agregar foto personal</button><div id="res" aria-live="polite" style="margin:10px 0"></div><div id="ban"></div><button type="button" class="btn" id="rec-pend" hidden style="margin-bottom:12px">${ic('cam')}Ajustar foto con la cédula</button>
  <form><div class="card"><h2>Datos</h2><label class="c">Nombre completo<input id="n" required maxlength="120" autocomplete="off" value="${esc(c.nombre)}"></label><label class="c">Cédula<input id="ce" maxlength="30" autocapitalize="characters" autocomplete="off" placeholder="000-000000-0000A" value="${esc(c.cedula)}"><small id="cx"></small></label><label class="c">Teléfono<input id="t" type="tel" maxlength="40" autocomplete="off" value="${esc(c.telefono)}"></label></div>
  ${!c0 ? `<div class="card" id="entrega-cliente"><h2>Entrega de vehículo</h2><label class="circulando-selector"><input id="moto-circulando" type="checkbox"><span>Moto circulando</span></label><p class="mut ch" style="margin:7px 0 0">Marcá esta opción si vas a entregarle una moto ahora.</p><fieldset id="casco-cliente" class="casco-opciones" hidden><legend>¿Lleva casco?</legend><div class="fila"><label><input type="radio" name="casco-cliente" value="si"> Sí lleva casco</label><label><input type="radio" name="casco-cliente" value="no"> No lleva casco</label></div><label><input type="radio" name="casco-cliente" value="pendiente" checked> Pendiente de confirmar</label></fieldset><div id="moto-lectura" class="mut ch" hidden></div></div>` : ''}
  <div class="card" id="editar-domicilio"><h2>Dirección y ubicación</h2><label class="c">Domicilio según cédula<textarea id="dc" rows="3" maxlength="400" placeholder="Copiá el domicilio del reverso">${esc(c.domicilio_cedula || '')}</textarea></label><label class="c">Municipio según cédula<input id="mc" maxlength="80" value="${esc(c.municipio_cedula || '')}"></label><label class="chk"><input type="checkbox" id="dp" ${c.domicilio_cedula_parcial ? 'checked' : ''}><span>Lectura parcial: falta verificar parte del domicilio</span></label><label class="c">Otra dirección (si es distinta)<textarea id="d" rows="2" maxlength="400">${esc(c.direccion)}</textarea></label><label class="c">Municipio de la otra dirección<input id="mu" maxlength="80" value="${esc(c.municipio)}"></label><p class="ch" id="px"></p><button type="button" class="btn" id="buscar-ubicacion">${ic('mapa')}Buscar dirección en Google Maps</button><div class="fila" style="margin-top:10px"><button type="button" class="btn" id="aq">${ic('mapa')}Estoy en el lugar</button><button type="button" class="btn" id="pe">Pegar ubicación</button></div><button type="button" class="btn r" id="quitar-ubicacion" hidden>Quitar punto guardado</button></div>
  <div class="card"><h2>Referencias</h2><button type="button" class="sub leer" id="leer-refs"><span>${ic('cam')}Leer fotos de contactos</span><small>Uno o varios números de referencia</small></button><div id="ref-status" class="mut ch" role="status"></div><div id="ref-lista">${refs.map(filaRef).join('')}</div><button type="button" class="btn" id="mas-ref">${ic('mas')}Agregar referencia</button></div>
  <div class="card"><label class="c">Notas<textarea id="no" rows="2" maxlength="2000">${esc(c.notas)}</textarea></label><label class="chk"><input type="checkbox" id="au" ${c.autoriza_datos ? 'checked' : ''}><span>Sabe y acepta que la policía lo verifique<small>Acepta que guardés sus datos y fotos, que la policía vea su nombre, su cédula y qué vehículo tiene alquilado, y que le entregués el expediente si hay un problema.</small></span></label></div>

  <div class="fijo"><button class="btn p" id="gu">Guardar cliente</button></div></form>`);
  const V = (s) => $(s), dibFotos = bandeja($('#ban'), ['rostro', 'rostro_cedula', 'cedula_frente', 'cedula_reverso', 'contrato', 'otra', ...(!c0?tiposVehiculo:[])], pend, (p,anterior) => {sucio=true;revisarRecorte();revisarMoto();if(p&&['cedula_frente','cedula_reverso'].includes(p.tipo))releerCedulaPend(p).catch(e=>toast(e.message));else if(p?.tipo==='circulacion'&&!c0)releerCirculacionPend(p).catch(e=>toast(e.message));});
  const revisarRecorte = () => { $('#rec-pend').hidden = !pend.some(p=>p.tipo==='cedula_frente' && p.file.type.startsWith('image/')) && !D.cedulas[creado?.id]; };
  const revisarMoto=()=>{if(c0)return;const hay=pend.some(p=>tiposVehiculo.includes(p.tipo));if(hay){$('#moto-circulando').checked=true;cambiarEntrega();} $('#moto-lectura').hidden=!hay;$('#moto-lectura').textContent=hay? 'Fotos del vehículo listas. '+[datosMoto.placa,datosMoto.marca,datosMoto.modelo].filter(Boolean).join(' ')+' · Se revisan al guardar el cliente.':'';};
  const dib = () => { dibFotos(); revisarRecorte(); revisarMoto(); }; 
  $('#foto-personal-pend').onclick=async()=>{const [file]=await elegir();if(file){pend.push({file,tipo:'rostro'});sucio=true;dib();}};
  function agregarRef(r={nombre:'',telefono:''}){const i=$$('[data-rt]').length;$('#ref-lista').insertAdjacentHTML('beforeend',filaRef(r,i));sucio=true;return i;}
  function guardarRefs(contactos){
    let n=0;for(const x of contactos||[]){
      if(!x.telefono)continue;
      const T=$$('[data-rt]'), repetido=T.find(i=>tel(i.value)===tel(x.telefono));
      if(repetido){const nom=$('[data-rn="'+repetido.dataset.rt+'"]');if(!nom.value.trim()&&x.nombre)nom.value=x.nombre;continue;}
      const libre=T.find(i=>!i.value.trim()&&x.nombre&&llano($('[data-rn="'+i.dataset.rt+'"]').value.trim())===llano(x.nombre.trim()))||T.find(i=>!i.value.trim()&&!$('[data-rn="'+i.dataset.rt+'"]').value.trim());
      if(libre){libre.value=x.telefono;$('[data-rn="'+libre.dataset.rt+'"]').value=x.nombre||'';}else agregarRef(x);n++;
    }if(n)sucio=true;return n;
  }
  $('#mas-ref').onclick=()=>agregarRef();
  $('#leer-refs').onclick=async e=>{const btn=e.currentTarget,fs=await elegir({varias:true});if(!fs.length)return;$('#gu').disabled=true;try{await ocupado(btn,'Leyendo…',async di=>{let n=0;for(const f of fs){try{n+=guardarRefs(await Lector.leerReferencias(f,di));}catch{}}await Lector.cerrar();$('#ref-status').textContent=n? n+' referencias agregadas. Revisá y guardá el cliente.':'No encontré números nuevos legibles. Podés escribirlos manualmente.';});}finally{$('#gu').disabled=false;}};

  const recortarPend = async (elegido=false) => {
    const f=pend.filter(p=>p.tipo==='cedula_frente' && p.file.type.startsWith('image/')).at(-1), ruta=D.cedulas[creado?.id];
    if(!f&&!ruta)return;
    const archivo=await recortarRetrato(f?f.file:await blobFoto(ruta));
    if(archivo){for(let i=pend.length-1;i>=0;i--)if(['rostro_cedula','rostro_cedula_elegido'].includes(pend[i].tipo))pend.splice(i,1);pend.push({file:archivo,tipo:elegido?'rostro_cedula_elegido':'rostro_cedula'});sucio=true;dib();}
  };
  $('#rec-pend').onclick=()=>ocupado($('#rec-pend'),'Preparando…',()=>recortarPend(true));
  const cambiarEntrega = () => { const si=$('#moto-circulando').checked; $('#casco-cliente').hidden=!si; $('#gu').textContent=si?'Guardar y registrar moto':'Guardar cliente'; $('#gu').classList.toggle('circulando',si); };
  if ($('#moto-circulando')) {
    $('#moto-circulando').onchange=cambiarEntrega; cambiarEntrega();
  }
  revisarRecorte();
  const revC = () => { const x = $('#ce').value.trim(), e = $('#cx'); const ok = Lector.cedulaOk(x); e.textContent = !x ? '' : ok ? '✓ Número válido' : 'La letra no coincide con los números: revisala'; e.className = x && !ok ? 'err' : 'mut'; const rep = ok && D.cli.find((y) => y.cedula === Lector.cedulaFmt(x) && y.id !== creado?.id); if (rep) { e.textContent = `Ya está registrada: ${rep.nombre}`; e.className = 'err'; } };
  const revP = () => { $('#px').innerHTML = pt ? '<span class="et ver">Punto registrado manualmente</span>' : '<span class="mut">Sin punto confirmado. Guardá un punto únicamente cuando se haya verificado en el lugar.</span>'; $('#quitar-ubicacion').hidden = !pt; };
  revC(); revP(); $('form').oninput = () => { sucio = true; }; $('#ce').addEventListener('input', revC);
  $('#buscar-ubicacion').onclick = () => { const d = V('#dc').value.trim() || V('#d').value.trim(), m = V('#dc').value.trim() ? V('#mc').value.trim() : V('#mu').value.trim(); if (!d) return toast('Primero escribí una dirección.'); window.open(mapaTexto(d, m), '_blank', 'noopener,noreferrer'); };
  $('#quitar-ubicacion').onclick = async () => { if (!await preguntar('¿Quitar punto guardado?', 'La dirección escrita se conserva.', 'Quitar')) return; pt = null; sucio = true; revP(); };
  $('#aq').onclick = async (e) => { const b = e.currentTarget; if (!await preguntar('¿Estás en el lugar correcto?', 'Guardá tu ubicación solo si estás físicamente en el domicilio que vas a registrar y el cliente ha confirmado el lugar.', 'Sí, guardar punto')) return; return ocupado(b, 'Buscando…', () => new Promise((ok, no) => navigator.geolocation.getCurrentPosition((p) => { pt = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }; sucio = true; revP(); toast(`Punto listo (precisión de ${Math.round(p.coords.accuracy)} m). Tocá Guardar cliente.`); ok(); }, () => no(new Error('No se pudo leer tu ubicación. Activá el GPS y dale permiso.')), { enableHighAccuracy: true, timeout: 20000 }))); };
  $('#pe').onclick = () => { const d = dlg(`<h2>Pegar ubicación confirmada</h2><p class="mut">Pegá las coordenadas o el enlace largo del punto que el cliente haya confirmado. La búsqueda de una dirección por sí sola no confirma ese punto.</p><label class="c">Ubicación<input id="pu" placeholder="Latitud, longitud"></label><label class="chk"><input type="checkbox" id="confirmar-punto"><span>Confirmé que corresponde al domicilio.</span></label><p class="err" role="alert"></p><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Guardar</button></div>`); $('#ok', d).onclick = () => { const p = punto($('#pu', d).value); if (!p) { $('.err', d).textContent = 'Ese texto no trae las coordenadas. Copiá los números.'; return; } if (!$('#confirmar-punto', d).checked) { $('.err', d).textContent = 'Confirmá el lugar antes de guardar.'; return; } pt = p; sucio = true; revP(); d.close(); }; };
  // Llena solo lo que está vacío; si algo no coincide con lo escrito, avisa
  const choque = [], pistasCedula=[]; let nombreReverso='';
  const llenar = (s, v, n) => { const i = V(s); if (!v) return; if (!i.value.trim()) i.value = v; else if (llano(i.value).replace(/[^a-z0-9]/g, '') !== llano(v).replace(/[^a-z0-9]/g, '')) choque.push(`${n}: la captura dice «${v}»`); };
  function aplicarCedula(r){
    // En el reverso el dedo suele tapar parte del apellido: el nombre del frente manda
    if(r.clase==='cedula_reverso'){if(!V('#n').value.trim()&&r.nombre){V('#n').value=nombreReverso=r.nombre;}}
    else{if(r.nombre&&nombreReverso&&V('#n').value===nombreReverso)V('#n').value='';llenar('#n',r.nombre,'Nombre');}
    llenar('#ce',r.cedula,'Cédula');
    if(r.clase==='cedula_reverso'){llenar('#dc',r.direccion,'Domicilio de cédula');llenar('#mc',r.municipio,'Municipio de cédula');}
    if(r.pistas)pistasCedula.push(r.pistas);
    if(!V('#ce').value.trim())llenar('#ce',Lector.unir(pistasCedula),'Cédula');
    if(r.candidato&&!r.cedula&&!V('#ce').value.trim())choque.push('Número de cédula leído sin verificar: «'+r.candidato+'». Revisalo con la foto.');
    revC();
  }
  let leyendoCedula=false;
  async function releerCedulaPend(p){
    if(leyendoCedula)return;leyendoCedula=true;const gu=$('#gu');gu.disabled=true;const res=$('#res');choque.length=0;res.innerHTML='<div class="aviso" role="status">Leyendo la cédula seleccionada…</div>';
    try{
      const r=await Lector.analizar(p.file,t=>{if(res.isConnected)res.textContent=t;},p.tipo);
      if(!res.isConnected)return;aplicarCedula(r);
      const hay=!!(r.nombre||r.cedula||r.direccion||r.municipio);
      res.innerHTML='<div class="aviso '+(hay&&!choque.length?'ver':'')+'">'+(hay?'Datos de cédula encontrados. Revisalos antes de guardar.':'La foto está lista, pero no pude confirmar el texto. Podés guardarla y completar los campos a mano.')+choque.map(x=>'<br>'+esc(x)).join('')+'</div>';
      dib();
      if(p.tipo==='cedula_frente'&&!D.caras[creado?.id]&&!pend.some(x=>['rostro','rostro_cedula','rostro_cedula_elegido'].includes(x.tipo)))await recortarPend();
    }catch(e){if(res.isConnected)res.textContent='La imagen está seleccionada, pero la lectura falló: '+e.message;}
    finally{await Lector.cerrar();leyendoCedula=false;if(gu.isConnected)gu.disabled=false;}
  }
  const avisoCirc=d=>'<div class="aviso ver"><b>Datos de la moto: '+esc([d.placa,d.marca,d.modelo].filter(Boolean).join(' '))+'</b><br>'+esc(resumenCirculacion(d))+'<br>Se ponen solos en el alquiler al guardar el cliente. Revisalos con la foto.</div>';
  async function releerCirculacionPend(p){
    if(leyendoCedula)return;leyendoCedula=true;const gu=$('#gu'),res=$('#res');gu.disabled=true;
    try{const r=await Circulacion.leer(p.file,t=>res.textContent=t),d=r.datos,anterior=normalPlaca(datosMoto.placa),nueva=normalPlaca(d.placa);
      if(anterior&&nueva&&anterior!==nueva){p.tipo='otra';res.textContent='La placa es distinta. Revisá que la circulación corresponda a esta moto.';}
      else{datosMoto={...datosMoto,...d};dudasMoto.push(...r.dudas);res.innerHTML=Object.keys(d).length?avisoCirc(datosMoto):'Foto de circulación lista. Podés completar los datos manualmente.';}
      dib();
    }catch(e){res.textContent='La circulación está seleccionada; no pude leerla. Podés completar los datos después.';}
    finally{await Lector.cerrar();leyendoCedula=false;if(gu.isConnected)gu.disabled=false;}
  }
  async function elegirCedula(tipo){
    if(leyendoCedula)return;const [file]=await elegir();if(!file)return;
    const p={file,tipo};pend.push(p);sucio=true;dib();await releerCedulaPend(p);
  }
  $('#foto-frente-pend').onclick=()=>elegirCedula('cedula_frente');
  $('#foto-reverso-pend').onclick=()=>elegirCedula('cedula_reverso');
  $('#cap').onclick = async (ev) => {
    if(leyendoCedula)return;const btn=ev.currentTarget,fs=await elegir({varias:true});if(!fs.length)return;
    leyendoCedula=true;sucio=true;$('#gu').disabled=true;
    await ocupado(btn, 'Leyendo…', async (di) => {
      const hay=[];choque.length=0;let mal=0,sinClasificar=0,motivoMal='';
      for (let k = 0; k < fs.length; k++) {
        let r = null;
        try { r = await Lector.analizar(fs[k], (t) => di(`Captura ${k + 1} de ${fs.length}: ${t}`)); } catch (e) { mal++; motivoMal = e.message; }
        if (!$('#ce')) return;
        if (r?.clase === 'contactos') {
          const nn=guardarRefs(r.contactos);hay.push(`${nn} referencias nuevas`); continue;
        }
        if(r?.clase==='circulacion'){
          if(c0){pend.push({file:fs[k],tipo:'otra'});hay.push('circulación: registrala en un alquiler');continue;}
          const {datos,dudas}=r; const anterior=normalPlaca(datosMoto.placa), nueva=normalPlaca(datos.placa);
          if(anterior&&nueva&&anterior!==nueva){pend.push({file:fs[k],tipo:'otra'});choque.push('Hay circulaciones de placas diferentes; revisá la segunda imagen.');continue;}
          datosMoto={...datosMoto,...datos};dudasMoto.push(...(dudas||[]));pend.push({file:fs[k],tipo:'circulacion'});hay.push('circulación del vehículo');continue;
        }
        const t = r?.clase || (r && !pend.some(p=>p.tipo==='rostro') && !D.caras[creado?.id] && await Lector.esRetrato(fs[k]) ? 'rostro' : 'otra');
        pend.push({file:fs[k],tipo:t});if(t==='otra')sinClasificar++;
        if(r?.clase==='cedula_frente'||r?.clase==='cedula_reverso'){aplicarCedula(r);hay.push(TIPOS[r.clase].toLowerCase());}
        else if (t === 'contrato') hay.push('contrato (la letra a mano se escribe a mano)');
        else if(t==='rostro')hay.push('foto personal');
      }
      await Lector.cerrar(); revC(); dib();
      // Una sola foto sin letras junto a la cédula suele ser la del cliente: se pregunta en vez de dejarla como «Otra»
      const sueltas=pend.filter(p=>p.tipo==='otra'&&fs.includes(p.file));
      if(sueltas.length===1&&pend.some(p=>/^cedula/.test(p.tipo))&&!D.caras[creado?.id]&&!pend.some(p=>p.tipo==='rostro')&&await preguntar('¿Es la foto del cliente?','Hay una foto sin texto junto a la cédula. ¿La pongo como foto personal?','Sí, es el cliente','No')){sueltas[0].tipo='rostro';sinClasificar--;hay.push('foto personal');dib();}
      if (!$('#rec-pend').hidden && !D.caras[creado?.id] && !pend.some(p=>['rostro','rostro_cedula','rostro_cedula_elegido'].includes(p.tipo)) && pend.some(p=>p.tipo==='cedula_frente')) await recortarPend();
      $('#res').innerHTML='<div class="aviso '+(choque.length||mal||sinClasificar?'':'ver')+'">'+(hay.length?'<b>Encontré: '+esc([...new Set(hay)].join(', '))+'.</b> Revisá los datos antes de guardar.':'Las fotos están seleccionadas; no pude identificar datos automáticamente.')+(sinClasificar?'<br>'+sinClasificar+' foto(s) sin clasificar. Tocá cada imagen y seleccioná cédula frente, reverso, rostro, moto o casco.':'')+(!V('#n').value.trim()||!V('#ce').value.trim()?'<br>Falta nombre o cédula: usá el botón correspondiente para intentar leerla.':'')+choque.map(x=>'<br>'+esc(x)).join('')+(Object.keys(datosMoto).length?'<br>Moto: '+esc([datosMoto.placa,datosMoto.marca,datosMoto.modelo,resumenCirculacion(datosMoto)].filter(Boolean).join(' · ')):'')+(mal?'<br>'+mal+' lectura(s) fallaron: '+esc(motivoMal):'')+'</div>';
    });
    await Lector.cerrar();leyendoCedula=false;if($('#gu'))$('#gu').disabled=false;
  };
  $('form').onsubmit = async (e) => {
    e.preventDefault();
    const entrega = !!$('#moto-circulando')?.checked, cascoEntrega = $('input[name="casco-cliente"]:checked')?.value;
    if(!entrega && pend.some(p=>tiposVehiculo.includes(p.tipo))) return toast('Marcá Moto circulando para guardar las fotos del vehículo en su alquiler.');
    const b = { nombre: V('#n').value.trim(), cedula: Lector.cedulaFmt(V('#ce').value), telefono: V('#t').value.trim(), direccion: V('#d').value.trim() || V('#dc').value.trim(), municipio: V('#mu').value.trim() || V('#mc').value.trim(), domicilio_cedula: V('#dc').value.trim(), municipio_cedula: V('#mc').value.trim(), domicilio_cedula_parcial: !!V('#dc').value.trim() && V('#dp').checked, notas: V('#no').value.trim(), autoriza_datos: V('#au').checked, lat: pt?.lat ?? null, lng: pt?.lng ?? null, referencias: $$('[data-rt]').map(i=>({nombre:$('[data-rn="'+i.dataset.rt+'"]').value.trim(),telefono:i.value.trim()})).filter(r=>r.nombre||r.telefono), actualizado: new Date().toISOString() };
    if (!b.nombre) return toast('Falta el nombre');
    if (!b.autoriza_datos && !creado && await preguntar('¿Ya aceptó la verificación?', `Si ${b.nombre} sabe y acepta que la policía vea su nombre, cédula y qué vehículo tiene, los oficiales lo van a ver de una vez.`, 'Sí, aceptó', 'Todavía no')) { b.autoriza_datos = true; $('#au').checked = true; }
    await ocupado($('#gu'), 'Guardando…', async (di) => {
      creado = creado ? await tb.cambiar('mt_clientes', creado.id, b) : await tb.crear('mt_clientes', b);
      poner(D.cli, creado);
      try { const personales=pend.filter(p=>!tiposVehiculo.includes(p.tipo)); try{await subirPend(personales, creado.id, null, di);}finally{const restantes=new Set(personales);for(let i=pend.length-1;i>=0;i--)if(!tiposVehiculo.includes(pend[i].tipo)&&!restantes.has(pend[i]))pend.splice(i,1);} } catch (x) { dib(); throw new Error(`Los datos quedaron guardados, pero faltan fotos: ${x.message} Tocá Guardar otra vez.`); }
      sucio = false; toast('Cliente guardado');
      if(entrega){tipoNuevo='moto';cascoNuevo=cascoValor(cascoEntrega);traspasoAlquiler={cid:creado.id,pend:pend.filter(p=>tiposVehiculo.includes(p.tipo)),datos:pend.some(p=>p.tipo==='circulacion')?datosMoto:{},dudas:dudasMoto};ir('/c/'+creado.id+'/alquilar');}else ir('/c/' + creado.id);
    });
  };
}

// ---------- Repartir contratos: muchas fotos de una vez, cada una a su cliente ----------
function pContratos() {
  const l = [], urls = [];
  pinta('Repartir contratos', `<p class="mut">Elegí todas las fotos de los contratos y decí de quién es cada una. Si el cliente no está, escribí su nombre y se crea.</p><button class="sub" id="el">${ic('cam')}Elegir fotos</button><div id="li" style="margin-top:12px"></div><div class="fijo" id="fi" hidden><button class="btn p" id="gu">Guardar</button></div>`);
  const dib = () => {
    urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    const cs = [...D.cli].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    $('#li').innerHTML = l.map((x, i) => { const u = URL.createObjectURL(x.file); urls.push(u); return `<div class="card" data-i="${i}"><button class="fo" data-v style="width:100%;aspect-ratio:16/9;margin-bottom:10px" aria-label="Ver grande"><img src="${u}" alt="" style="object-fit:contain"></button><label class="c">¿De quién es?<select data-s><option value="">Elegir…</option><option value="+"${x.id === '+' ? ' selected' : ''}>Cliente nuevo</option>${cs.map((c) => `<option value="${c.id}"${x.id === c.id ? ' selected' : ''}>${esc(c.nombre)}${c.cedula ? ' · ' + esc(c.cedula) : ''}</option>`).join('')}</select></label><label class="c" data-nl ${x.id === '+' ? '' : 'hidden'}>Nombre completo<input data-n maxlength="120" autocomplete="off" value="${esc(x.nombre)}"></label><button class="btn r" data-q>Quitar foto</button></div>`; }).join('');
    $('#fi').hidden = !l.length; $('#gu').textContent = `Guardar ${l.length} ${l.length === 1 ? 'contrato' : 'contratos'}`; sucio = l.length > 0;
  };
  $('#el').onclick = async () => { const f = await elegir({ varias: true }); f.forEach((file) => l.push({ file, id: '', nombre: '' })); if (f.length && $('#li')) dib(); };
  const it = (e) => l[+e.target.closest('[data-i]').dataset.i];
  $('#li').onchange = (e) => { if (e.target.matches('[data-s]')) { const x = it(e); x.id = e.target.value; $('[data-nl]', e.target.closest('[data-i]')).hidden = x.id !== '+'; } };
  $('#li').oninput = (e) => { if (e.target.matches('[data-n]')) it(e).nombre = e.target.value; };
  $('#li').onclick = (e) => { if (e.target.closest('[data-q]')) { l.splice(l.indexOf(it(e)), 1); dib(); } else if (e.target.closest('[data-v]')) { const u = URL.createObjectURL(it(e).file), d = dlg(`<div class="med"><img src="${u}" alt="Contrato"></div><div class="fila" style="grid-template-columns:1fr"><button class="btn" data-x>Cerrar</button></div>`, 'visor'); d.addEventListener('close', () => URL.revokeObjectURL(u)); } };
  $('#gu').onclick = async (e) => {
    const m = l.findIndex((x) => !x.id || (x.id === '+' && !x.nombre.trim())); if (m >= 0) { $$('#li [data-i]')[m].scrollIntoView({ block: 'center' }); return toast('Falta decir de quién es este contrato'); }
    let n = 0; const tot = l.length;
    await ocupado(e.currentTarget, 'Guardando…', async (di) => {
      try {
        while (l.length) {
          const x = l[0]; di(`Guardando ${n + 1} de ${tot}…`);
          if (x.id === '+') { // dos fotos con el mismo nombre nuevo van al mismo cliente
            const nom = x.nombre.trim(), c = await tb.crear('mt_clientes', { nombre: nom }); poner(D.cli, c);
            l.forEach((y) => { if (y.id === '+' && llano(y.nombre).trim() === llano(nom)) y.id = c.id; });
          }
          await subir(x.file, 'contrato', x.id, null); l.shift(); n++;
        }
      } catch (z) { dib(); throw new Error(`Se guardaron ${n}. ${z.message} Tocá Guardar otra vez.`); }
      sucio = false; filtro = 'cli'; toast(`${tot} ${tot === 1 ? 'contrato guardado' : 'contratos guardados'}`); ir('/');
    });
  };
}

// ---------- Ver fotos y videos ----------
const galeria = (fs) => (fs.length ? `<div class="fotos">${fs.map((f) => `<button class="fo" data-foto="${f.id}" aria-label="Ver ${esc(tipoFoto(f))}">${esVideo(f.ruta) ? `<video src="${esc(urlDe(f.ruta))}#t=0.1" muted playsinline preload="metadata"></video><i class="play">▶</i>` : `<img src="${esc(urlDe(f.ruta))}" alt="" loading="lazy">`}<span>${esc(tipoFoto(f))}</span></button>`).join('')}</div>` : '');
function visor(f) {
  const u = urlDe(f.ruta), v = esVideo(f.ruta), d = dlg(`<div class="med">${v ? `<video src="${esc(u)}" controls autoplay playsinline></video>` : `<img src="${esc(u)}" alt="${esc(tipoFoto(f))}">`}</div><div class="fila"><button class="btn" data-x>Cerrar</button><button class="btn" id="sh">Compartir</button><button class="btn" id="ft">Cambiar tipo</button>${D.dueno ? '<button class="btn" id="bo">Borrar</button>' : ''}</div>`, 'visor');
  $('#sh', d).onclick = (e) => ocupado(e.currentTarget, '…', async () => { const b = await (await fetch(u)).blob(); await compartir(new File([b], `${f.tipo}.${f.ruta.split('.').pop()}`, { type: b.type })); });
  $('#ft', d).onclick = () => { const tipos = f.alquiler_id ? ['vehiculo_antes','vehiculo_despues',...(!esVideo(f.ruta)?['circulacion']:[]),'casco','contrato','otra'] : ['rostro','cedula_frente','cedula_reverso','contrato','otra']; if(!tipos.includes(f.tipo)) tipos.push(f.tipo); const q=dlg(`<h2>Corregir tipo de documento</h2><p class="mut">Comprobá que corresponde a la imagen guardada. No se borra el archivo.</p><label class="c">Tipo<select id="ft-tipo">${tipos.map(k=>`<option value="${esc(k)}"${k===f.tipo?' selected':''}>${esc(TIPOS[k]||k)}</option>`).join('')}</select></label><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ft-ok">Guardar</button></div>`); $('#ft-ok',q).onclick=e=>ocupado(e.currentTarget,'Guardando…',async()=>{const tipo=$('#ft-tipo',q).value; if(!tipos.includes(tipo))throw new Error('Tipo no válido.'); if(tipo!==f.tipo)await tb.cambiar('mt_fotos', f.id,{tipo});q.close();d.close();await ver();toast('Tipo de documento actualizado');}); };
  if ($('#bo', d)) $('#bo', d).onclick = async () => { if (!await preguntar('¿Borrar?', 'No se puede recuperar.', 'Borrar')) return; try { await borrarArchivos([f.ruta]); await tb.borrar('mt_fotos', f.id); if (D.caras[f.cliente_id] === f.ruta) delete D.caras[f.cliente_id]; if (D.cedulas[f.cliente_id] === f.ruta) delete D.cedulas[f.cliente_id]; if (D.recortes[f.cliente_id] === f.ruta) delete D.recortes[f.cliente_id]; d.close(); ver(); } catch (e) { toast(e.message); } };
}
// Dentro del APK se comparte con el menú de Android (el visor web no trae navigator.share)
const NAT = window.AlquilerApp;
async function compartir(file) {
  if (NAT) {
    NAT.archivoInicio(file.name, file.type);
    for (let i = 0; i < file.size; i += 768 * 1024) {
      const b64 = await new Promise((ok, no) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = () => no(new Error('No se pudo leer el archivo.')); l.readAsDataURL(file.slice(i, i + 768 * 1024)); });
      if (!NAT.archivoParte(b64)) throw new Error('No hay espacio en el celular.');
    }
    NAT.archivoListo(); return;
  }
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Guardado en Descargas');
}
const engancharFotos = (r, fs) => r.addEventListener('click', (e) => { const b = e.target.closest('[data-foto]'); if (b) visor(fs.find((f) => f.id === b.dataset.foto)); });

// ---------- Ficha ----------
async function pFicha(c, v) {
  let fs = [], fe = ''; try {
    fs = await tb.leer('mt_fotos', `cliente_id=eq.${c.id}&order=creado,id`);
    if (v !== vuelta) return;
    const personal = fotosPersonales(fs)[c.id], frente = fs.filter(f => f.tipo === 'cedula_frente' && !esVideo(f.ruta)).at(-1), recorte = fs.filter(esRecorteCedula).at(-1);
    if (personal) D.caras[c.id] = personal; else delete D.caras[c.id];
    if (frente) D.cedulas[c.id] = frente.ruta; else delete D.cedulas[c.id];
    if (recorte) D.recortes[c.id] = recorte.ruta; else delete D.recortes[c.id];
    await Promise.all([firmar(fs.map(f => f.ruta)), personal || recorte || !frente ? Promise.resolve() : cargarPerfiles([frente.ruta]).catch(() => {})]);
  } catch (e) { fe = e.message; }
  if (v !== vuelta) return;
  const rg = riesgoDe(c), ap = alertasPrioritarias(c), ob = D.obs.filter((o) => o.cliente_id === c.id), as = D.alq.filter((a) => a.cliente_id === c.id), is = D.inc.filter((i) => i.cliente_id === c.id), t = tel(c.telefono), per = fs.filter((f) => !f.alquiler_id);
  pinta(c.nombre, `<div class="card" style="display:flex;gap:14px;align-items:center">${cara(c, 'g')}<div style="min-width:0"><b style="font-size:19px">${esc(c.nombre)}</b>${numeroEtiqueta(c) ? `<div class="mut ch">Registro ${esc(numeroEtiqueta(c))}</div>` : ''}<div>${esc(c.cedula || 'Sin cédula')}</div><div class="mut">${esc(telV(c.telefono) || 'Sin teléfono')}</div>${!D.caras[c.id] && avatarCedula(c) ? '<div class="mut ch">Foto de cédula</div>' : ''}<div class="estado-circulacion">${circulacionCliente(c)}</div></div></div>
  <button type="button" id="personal-ficha" class="btn" style="margin-bottom:8px">${ic('cam')}Agregar o cambiar foto personal</button><button type="button" id="rec-ficha" class="btn" style="margin-bottom:12px">${ic('edit')}Ajustar retrato de la cédula (alternativo)</button>
  ${ap.length ? `<div class="aviso rojo"><b>Alerta de revisión prioritaria.</b>${ap.map(o => `<p style="margin:6px 0 0">${esc(o.oficial)} · ${esc(F(o.creado))}: ${esc(motivoObservacion(o))}</p>`).join('')}<p class="ch" style="margin:8px 0 0">Revisá la observación antes de decidir.</p></div>` : ''}${rg.riesgo === 'no_alquilar' ? `<div class="aviso rojo"><b>No alquilar.</b> ${esc(rg.nota)}</div>` : rg.riesgo === 'precaucion' && !ap.length ? `<div class="aviso"><b>Precaución.</b> ${esc(rg.nota)}</div>` : ''}${is.some((i) => !i.resuelto) ? '<div class="aviso rojo"><b>Tiene incidentes sin resolver.</b> Revisalos antes de volver a alquilarle.</div>' : ''}${fe ? `<div class="aviso">No se cargaron las fotos: ${esc(fe)}</div>` : ''}
  ${t ? `<div class="fila"><a class="btn" href="tel:+${t}">${ic('tel')}Llamar</a><a class="btn" href="https://wa.me/${t}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a></div>` : ''}
  <button type="button" id="editar-datos-cliente" class="btn" style="margin-bottom:10px">${ic('edit')}Editar datos del cliente</button>
  <button type="button" id="no-alquilar" class="btn ${c.riesgo === 'no_alquilar' ? 'no-renta-quitar' : 'no-renta'}" style="margin-bottom:12px">${ic('bloqueo')}${c.riesgo === 'no_alquilar' ? 'Quitar marca de No alquilar' : 'No alquilar'}</button>
  <div class="fila" style="margin-bottom:12px"><button class="btn circulando" id="al" data-tipo="moto">${ic('mas')}Registrar moto circulando</button><button class="btn p" id="al-auto" data-tipo="auto">${ic('mas')}Alquilar auto</button></div>
  <div class="card"><h2>Riesgo</h2><p><span class="et ${RIE[rg.riesgo][1]}">${RIE[rg.riesgo][0]}</span> <span class="mut ch">${rg.creado ? F(rg.creado) : c.consulta_fecha ? 'Consulta enviada ' + F(c.consulta_fecha) : ''}</span></p><div class="fila" style="margin:0"><button class="btn" id="cp">${ic('escudo')}Consultar</button><button class="btn" id="rg">Anotar respuesta</button></div>${c.autoriza_datos ? '' : '<p class="mut ch" style="margin:10px 0 8px">Los oficiales todavía no lo ven.</p><button class="btn" id="ac">Ya aceptó: mostrarlo a la policía</button>'}${ob.map((o) => `<div class="ref"><div><b>${esc(o.oficial)}</b> <span class="et ${esPrioritaria(o) ? 'rojo' : RIE[o.riesgo][1]}">${esPrioritaria(o) ? 'Alerta prioritaria' : RIE[o.riesgo][0]}</span><br>${esc(motivoObservacion(o))}<br><span class="mut ch">${F(o.creado)}</span></div>${D.dueno ? `<button class="btn r" style="width:auto" data-ob="${o.id}">Quitar</button>` : ''}</div>`).join('')}</div>
  ${ubicacionFicha(c)}
  <div class="card"><h2>Referencias</h2>${(c.referencias || []).map((r) => `<div class="ref"><div><b>${esc(r.nombre || 'Sin nombre')}</b><br><span class="mut">${esc(telV(r.telefono))}</span></div>${tel(r.telefono) ? `<a href="tel:+${tel(r.telefono)}" aria-label="Llamar">${ic('tel')}</a><a href="https://wa.me/${tel(r.telefono)}" target="_blank" rel="noopener" aria-label="WhatsApp">${ic('chat')}</a>` : ''}</div>`).join('') || '<p class="mut">Sin referencias.</p>'}</div>
  <h2>Fotos y documentos</h2>${galeria(per)}<button class="sub" id="fo">${ic('cam')}Agregar foto o video</button>
  <h2>Alquileres</h2>${as.map((a) => { const f = falta(a); return `<button class="it" data-ir="/a/${a.id}"><span class="av">${ic('reloj')}</span><span><b>${esc([a.vehiculo, a.placa].filter(Boolean).join(' · ') || 'Vehículo')}</b><small>${nombreTipo(a)} · Salió ${F(a.salida)}</small></span><span class="et ${f[1]}">${f[0]}</span></button>`; }).join('') || '<p class="mut">Todavía no ha alquilado.</p>'}
  <h2>Incidentes con tus vehículos</h2>${is.map((i) => `<div class="card"><b>${INC[i.tipo]}</b> <span class="et ${i.resuelto ? 'ver' : 'rojo'}">${i.resuelto ? 'Resuelto' : 'Pendiente'}</span><p style="margin-top:6px">${esc(i.detalle)}</p><p class="mut ch">${F(i.creado)}${i.denuncia ? ` · Denuncia ${esc(i.denuncia)}` : ''}</p><button class="btn" data-re="${i.id}">${i.resuelto ? 'Marcar pendiente' : 'Marcar resuelto'}</button></div>`).join('') || '<p class="mut">Ninguno.</p>'}<button class="btn" id="in">Anotar incidente</button>
  ${c.notas ? `<h2>Notas</h2><div class="card">${esc(c.notas)}</div>` : ''}
  <h2>Policía</h2><button class="btn" id="po">${ic('doc')}Preparar expediente en PDF</button>${c.autoriza_datos ? '' : '<p class="mut ch" style="margin-top:8px">Este cliente todavía no tiene marcado que aceptó la verificación.</p>'}
  ${D.dueno ? '<button class="btn r" id="bo" style="margin-top:28px">Borrar cliente</button>' : ''}`, true, `<button id="ed" aria-label="Editar">${ic('edit')}</button>`);
  const m = $('main'); engancharFotos(m, per);
  m.addEventListener('click', async (e) => { const b = e.target.closest('[data-ir]'); if (b) return ir(b.dataset.ir); const q = e.target.closest('[data-ob]'); if (q) { if (await preguntar('¿Quitar esta observación?', 'No se puede recuperar.', 'Quitar')) await ocupado(q, '…', async () => { await tb.borrar('mt_observaciones', q.dataset.ob); D.obs = D.obs.filter((o) => o.id !== q.dataset.ob); ver(); }); return; } const r = e.target.closest('[data-re]'); if (r) { const i = D.inc.find((x) => x.id === r.dataset.re); await ocupado(r, 'Guardando…', async () => { poner(D.inc, await tb.cambiar('mt_incidentes', i.id, { resuelto: !i.resuelto })); ver(); }); } });
  $('#editar-ubicacion').onclick = () => { ir(`/c/${c.id}/editar`); setTimeout(() => $('#editar-domicilio')?.scrollIntoView({block:'start',behavior:'smooth'}), 150); };
  $('#ed').onclick = () => ir(`/c/${c.id}/editar`); $('#editar-datos-cliente').onclick = $('#ed').onclick; if ($('#ac')) $('#ac').onclick = async (e) => { const b = e.currentTarget; if (await preguntar('¿Mostrarlo a la policía?', `Los oficiales van a ver el nombre, la cédula y el vehículo alquilado de ${c.nombre}. Confirmá que él o ella lo sabe y lo acepta.`, 'Sí, aceptó')) await ocupado(b, 'Guardando…', async () => { poner(D.cli, await tb.cambiar('mt_clientes', c.id, { autoriza_datos: true })); ver(); }); };
  $('#cp').onclick = () => consultar(c); $('#rg').onclick = () => riesgo(c);
  $('#no-alquilar').onclick = e => marcarNoAlquilar(c, e.currentTarget);
  const nuevoAlquiler = async (e) => { const tipo = e.currentTarget.dataset.tipo; if (c.riesgo === 'no_alquilar') return toast('Quitá la marca interna de No alquilar para registrar un nuevo alquiler.'); if (rg.riesgo === 'no_alquilar' && !await preguntar('Marcado como «No alquilar»', rg.nota || 'Hay una alerta con esta persona.', 'Alquilar igual')) return; tipoNuevo = tipo; cascoNuevo = null; ir(`/c/${c.id}/alquilar`); };
  $('#al').onclick = nuevoAlquiler; $('#al-auto').onclick = nuevoAlquiler;
  $('#personal-ficha').onclick=e=>agregarPersonal(c,e.currentTarget);
  $('#rec-ficha').onclick = e => ajustarPerfilCedula(c,e.currentTarget);
  $('#fo').onclick = () => agregar(c.id, null, ['rostro', 'cedula_frente', 'cedula_reverso', 'contrato', 'otra']);
  $('#in').onclick = () => incidente(c, as); $('#po').onclick = () => expediente(c, as, fs, is);
  if ($('#bo')) $('#bo').onclick = async (e) => { const b = e.currentTarget; if (!await preguntar('¿Borrar a ' + c.nombre + '?', 'Se borran sus datos, alquileres, incidentes, fotos y videos. No se puede recuperar.', 'Borrar todo')) return; await ocupado(b, 'Borrando…', async () => { const f = await tb.leer('mt_fotos', `cliente_id=eq.${c.id}&order=id`); await borrarArchivos(f.map((x) => x.ruta)); await tb.borrar('mt_clientes', c.id); D.cli = D.cli.filter((x) => x.id !== c.id); D.alq = D.alq.filter((x) => x.cliente_id !== c.id); D.inc = D.inc.filter((x) => x.cliente_id !== c.id); delete D.caras[c.id]; delete D.cedulas[c.id]; delete D.recortes[c.id]; ir('/'); }); };
}
async function blobFoto(ruta) {
  if(!ruta)throw new Error('No hay foto guardada.');
  await firmar([ruta]);
  const u=urlDe(ruta);if(!u)throw new Error('No se cargó la imagen original.');
  const r=await fetch(u);if(!r.ok)throw new Error('No se pudo abrir la imagen.');
  return r.blob();
}
function fuenteRetrato(c,frente) {
  return new Promise(resolver=>{
    let ruta='',archivo=null,terminado=false,corregir=false;
    const d=dlg(`<h2>Elegir foto de la cédula</h2><p class="mut ch">Elegí el frente donde se ve el rostro, no el reverso.</p>${frente?`<button class="btn" id="usar-frente" style="margin-bottom:8px">Usar el frente de cédula guardado</button>`:''}${D.caras[c.id]?`<button class="btn" id="usar-actual" style="margin-bottom:8px">Usar la foto actual si es la cédula</button>`:''}<button class="btn p" id="elegir-cedula">${ic('cam')}Elegir o tomar foto de cédula</button><button class="btn" data-x style="margin-top:8px">Cancelar</button>`);
    const acabar=()=>{if(!terminado){terminado=true;resolver({ruta,archivo,corregir});d.close();}};
    if($('#usar-frente',d))$('#usar-frente',d).onclick=()=>{ruta=frente;acabar();};
    if($('#usar-actual',d))$('#usar-actual',d).onclick=()=>{ruta=D.caras[c.id];corregir=true;acabar();};
    $('#elegir-cedula',d).onclick=async()=>{const [f]=await elegir();if(f&&/^image\//.test(f.type)){archivo=f;acabar();}};
    d.addEventListener('close',()=>{if(!terminado){terminado=true;resolver(null);}});
  });
}
async function agregarPersonal(c,btn){
  const [file]=await elegir();if(!file)return;
  await ocupado(btn,'Guardando foto…',async di=>{await subirPend([{file,tipo:'rostro'}],c.id,null,di);await firmar([D.caras[c.id]]);await ver();toast('Foto personal guardada');});
}
async function ajustarPerfilCedula(c,btn) {
  await ocupado(btn,'Preparando…',async(di)=>{
    const ruta=D.cedulas[c.id];
    const fuente=ruta&&!D.caras[c.id]?{ruta}:await fuenteRetrato(c,ruta);
    if(!fuente||(!fuente.ruta&&!fuente.archivo))return;
    const original=fuente.archivo||await blobFoto(fuente.ruta), foto=await recortarRetrato(original);
    if(!foto)return;
    if(fuente.corregir){
      const fs=await tb.leer('mt_fotos',`cliente_id=eq.${c.id}&order=creado,id`);
      const f=fs.find(x=>x.ruta===fuente.ruta&&x.tipo==='rostro'&&!esRecorteCedula(x));
      if(f){await tb.cambiar('mt_fotos',f.id,{tipo:'cedula_frente'});f.tipo='cedula_frente';D.cedulas[c.id]=f.ruta;const personal=fotosPersonales(fs)[c.id];if(personal)D.caras[c.id]=personal;else delete D.caras[c.id];}
    }
    const pend=[...(!fuente.corregir&&(!ruta||fuente.archivo)?[{file:fuente.archivo||original,tipo:'cedula_frente'}]:[]),{file:foto,tipo:'rostro_cedula_elegido'}];
    await subirPend(pend,c.id,null,di);
    await firmar([D.caras[c.id],D.recortes[c.id]]);
    ver();toast(D.caras[c.id]?'Retrato alternativo guardado. Se conserva la foto personal.':'Foto de perfil ajustada');
  });
}
function agregar(cid, aid, tipos) {
  const d = dlg(`<h2>¿Qué vas a agregar?</h2>${tipos.map((t) => `<button class="btn" style="margin-bottom:8px" data-t="${t}">${TIPOS[t]}</button>`).join('')}<button class="btn" data-x>Cancelar</button>`);
  d.addEventListener('click', async (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const fs = await elegir({ varias: true, acepta: 'image/*,video/*' }); if (!fs.length) return; const p = fs.map((file) => ({ file, tipo: b.dataset.t })); await ocupado(b, 'Subiendo…', (di) => subirPend(p, cid, aid, di)); if (!p.length) { d.close(); ver(); } });
}
function incidente(c, as) {
  const d = dlg(`<h2>Anotar incidente</h2><p class="mut">Solo lo que pasó con tus vehículos.</p><label class="c">Qué pasó<select id="ti">${Object.entries(INC).map(([k, x]) => `<option value="${k}">${x}</option>`).join('')}</select></label><label class="c">Alquiler<select id="aa"><option value="">Ninguno</option>${as.map((a) => `<option value="${a.id}">${esc(a.vehiculo)} ${esc(a.placa)} · ${F(a.salida)}</option>`).join('')}</select></label><label class="c">Detalle<textarea id="de" rows="3" maxlength="2000"></textarea></label><label class="c">Número de denuncia (si hay)<input id="nd" maxlength="80"></label><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Guardar</button></div>`);
  if (as[0]) $('#aa', d).value = as[0].id;
  $('#ok', d).onclick = (e) => ocupado(e.currentTarget, 'Guardando…', async () => { poner(D.inc, await tb.crear('mt_incidentes', { cliente_id: c.id, alquiler_id: $('#aa', d).value || null, tipo: $('#ti', d).value, detalle: $('#de', d).value.trim(), denuncia: $('#nd', d).value.trim() })); d.close(); ver(); });
}

// ---------- Circulación: OCR dentro del dispositivo, y revisión antes de guardar ----------
const normalPlaca=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const resumenCirculacion=d=>Object.entries(Circulacion.campos).filter(([k])=>d?.[k]).map(([k,et])=>et+': '+d[k]).join(' · ');
function dialogoCirculacion(file,a,guardar,accion='Guardar circulación') {
  return new Promise(resolver=>{
    let u='',ocupada=false,leido=!file;
    const d=dlg(`<h2>${file?'Foto de la circulación':'Datos de la circulación'}</h2>${file?`<div class="circulacion-preview"><img id="ci-foto" hidden alt="Foto de la circulación"><p id="ci-preview-status" class="mut ch">Cargando foto…</p></div>`: ''}<div id="ci-estado" class="aviso" role="status">${file?'Preparando lectura…':'Guardá los datos que tengás. No hace falta adjuntar la foto todavía.'}</div><form id="ci-form"><div class="dos"><label class="c">Placa<input id="ci-placa" maxlength="30" autocapitalize="characters" value="${esc(a.placa)}"></label><label class="c">Marca y modelo<input id="ci-vehiculo" maxlength="120" value="${esc(a.vehiculo)}"></label></div><div class="dos">${Object.entries(Circulacion.campos).map(([k,et])=>`<label class="c">${esc(et)}<input data-ci="${k}" maxlength="80" value="${esc(a.circulacion?.[k])}"></label>`).join('')}</div><div class="fila"><button type="button" class="btn" id="ci-releer" ${file?'':'hidden'}>Leer de nuevo</button><button type="button" class="btn" data-x>Cancelar</button></div><button type="submit" class="btn circulando" id="ci-ok">${ic('ok')}${esc(accion)}</button></form>`);
    const st=$('#ci-estado',d),btn=$('#ci-ok',d),re=$('#ci-releer',d),form=$('#ci-form',d);
    if(file)Lector.miniatura(file).then(v=>{if(d.open){const im=$('#ci-foto',d);im.onload=()=>{im.hidden=false;$('#ci-preview-status',d).hidden=true;};im.src=v;}}).catch(()=>{if(d.open)$('#ci-preview-status',d).textContent='No se pudo mostrar esta foto.';});
    async function leer(){
      if(ocupada)return;ocupada=true;btn.disabled=true;re.disabled=true;$$('[data-x]',d).forEach(b=>b.disabled=true);$$('input',form).forEach(i=>i.disabled=true);
      st.className='aviso';st.textContent='Leyendo la circulación…';
      try{
        const {datos,dudas}=await Circulacion.leer(file,t=>st.textContent=t);
        if(!d.open)return;
        const placa=datos.placa;let ve=[datos.marca,datos.modelo].filter(Boolean).join(' ');
        const anterior=normalPlaca(a.placa),distinta=!!(placa&&anterior&&normalPlaca(placa)!==anterior);
        if(placa)$('#ci-placa',d).value=placa;
        if(!distinta&&ve&&(!datos.marca||!datos.modelo)&&llano(a.vehiculo||'').includes(llano(ve)))ve=a.vehiculo;
        if(ve)$('#ci-vehiculo',d).value=ve;
        if(distinta){if(!ve)$('#ci-vehiculo',d).value='';$$('[data-ci]',d).forEach(i=>i.value='');}
        for(const i of $$('[data-ci]',d)) if(datos[i.dataset.ci]) i.value=datos[i.dataset.ci];
        const n=Object.keys(datos).length;
        st.className='aviso '+(n&&!distinta&&!dudas.length?'ver':'');
        st.textContent=n?('Leí '+n+' datos. Revisá los campos y guardá.'+(distinta?' La placa de la imagen es distinta de la anterior.':'')+(dudas.length?' Hay datos con lecturas distintas; comprobá esos campos.':'')):'No pude leer los datos con claridad. La foto se puede guardar igual; completá lo que se vea.';
      }catch(e){if(d.open)st.textContent='No pude leer la imagen. Podés guardar la foto y completar los datos manualmente.';}
      finally{ocupada=false;leido=true;btn.disabled=false;re.disabled=false;$$('[data-x]',d).forEach(b=>b.disabled=false);$$('input',form).forEach(i=>i.disabled=false);}
    }
    re.onclick=leer;
    d.addEventListener('cancel',e=>{if(ocupada){e.preventDefault();}});
    form.onsubmit=async e=>{
      e.preventDefault();if(ocupada||!leido)return;
      const placa=$('#ci-placa',d).value.trim().toUpperCase(),vehiculo=$('#ci-vehiculo',d).value.trim(),datos=Object.fromEntries($$('[data-ci]',d).map(i=>[i.dataset.ci,i.value.trim()]).filter(([,v])=>v));
      ocupado(btn,'Guardando…',async(di)=>{ocupada=true;re.disabled=true;$$('[data-x]',d).forEach(b=>b.disabled=true);try{await guardar({placa,vehiculo,datos},di);d.close();}finally{ocupada=false;re.disabled=false;$$('[data-x]',d).forEach(b=>b.disabled=false);}});
    };
    d.addEventListener('close',()=>{if(u)URL.revokeObjectURL(u);resolver();});if(file)leer();
  });
}
async function editarCirculacion(a,btn,foto=null) {
  const [file]=foto?[await blobFoto(foto.ruta)]:await elegir();
  if(!file)return;
  let fotoGuardada=!!foto;
  await ocupado(btn,'Preparando…',()=>dialogoCirculacion(file,a,async(r,di)=>{
    const pl=r.placa,oc=pl&&D.alq.find(x=>!x.devuelto&&normalPlaca(x.placa)===normalPlaca(pl)&&x.id!==a.id);
    if(oc&&!await preguntar('Esa placa está en la calle','Hay otro alquiler con esta placa sin devolver. ¿Guardar igual?', 'Guardar igual'))throw new Error('No se cambió el alquiler.');
    if(!fotoGuardada){di('Guardando foto…');await subir(file,'circulacion',a.cliente_id,a.id);fotoGuardada=true;}
    di('Guardando datos…');
    const b={placa:pl,vehiculo:r.vehiculo||a.vehiculo,circulacion:r.datos};
    poner(D.alq,await tb.cambiar('mt_alquileres',a.id,b));await ver();toast('Circulación guardada');
  }));
}
// ---------- Alquiler ----------
function pAlquilar(c, a0) {
  if (!a0 && c.riesgo === 'no_alquilar') { toast('El cliente está marcado como No alquilar.'); return ir('/c/' + c.id); }
  const traslado=!a0&&traspasoAlquiler?.cid===c.id?traspasoAlquiler:null; if(traslado)traspasoAlquiler=null;
  const dMoto=traslado?.datos||{}, datosExtra=Object.fromEntries(Object.entries(dMoto).filter(([k])=>k in Circulacion.campos));
  const pend = traslado?.pend||[], a = a0 || { tipo: tipoNuevo, vehiculo: [dMoto.marca,dMoto.modelo].filter(Boolean).join(' '), placa: dMoto.placa||'', circulacion: datosExtra, salida: new Date(), regreso: Date.now() + 864e5, precio: '', pagado: '', casco: tipoNuevo === 'moto' ? cascoNuevo : null, cascos_nota: '', kilometraje: '', combustible: '', notas: '' };
  let creado = a0, datosCirculacion = a.circulacion || {}, placaCirculacion = a.placa || '';
  const veh = [...new Map(D.alq.filter((x) => x.placa).map((x) => [x.placa, x])).values()];
  pinta(a0 ? 'Editar alquiler' : 'Nuevo alquiler', `<p class="mut">Cliente: <b>${esc(c.nombre)}</b></p><form><div class="card"><h2>Vehículo</h2><button type="button" class="sub leer" id="foto-circulacion"><span>${ic('cam')}Foto de la circulación</span><small>Completa placa y datos del vehículo desde la imagen</small></button><button type="button" class="btn" id="datos-manual" style="margin-top:8px">${ic('edit')}Ingresar datos sin foto</button><button type="button" class="sub" id="lote-moto" style="margin-top:8px">${ic('cam')}Cargar varias fotos del vehículo</button><p class="mut ch">Podés guardar aunque falte documentación, fotos o datos del vehículo.</p><div id="res-circulacion" aria-live="polite" style="margin:8px 0"></div><div class="dos"><label class="c">Tipo<select id="ti"><option value="moto">Moto</option><option value="auto">Auto</option></select></label><label class="c">Placa<input id="pl" list="pls" maxlength="30" autocapitalize="characters" autocomplete="off" value="${esc(a.placa)}"></label></div><datalist id="pls">${veh.map((x) => `<option value="${esc(x.placa)}">${esc(x.vehiculo)}</option>`).join('')}</datalist><label class="c">Marca y modelo<input id="ve" maxlength="120" value="${esc(a.vehiculo)}"></label><div class="dos"><label class="c">Kilometraje<input id="km" inputmode="numeric" maxlength="40" value="${esc(a.kilometraje)}"></label><label class="c">Combustible<input id="co" maxlength="40" placeholder="Medio tanque" value="${esc(a.combustible)}"></label></div></div>
  <div class="card" id="casco-card"><h2>Casco</h2><fieldset class="casco-opciones"><legend>¿Lleva casco?</legend><div class="fila"><label><input type="radio" id="ca-si" name="casco" value="si" ${a.casco === true ? 'checked' : ''}> Sí lleva casco</label><label><input type="radio" id="ca-no" name="casco" value="no" ${a.casco === false ? 'checked' : ''}> No lleva casco</label></div><label><input type="radio" id="ca-pend" name="casco" value="pendiente" ${a.casco == null ? 'checked' : ''}> Pendiente de confirmar</label></fieldset><label class="c" id="cn">Cuántos y cómo están<input id="cd" maxlength="300" placeholder="1 casco negro, sin rayones" value="${esc(a.cascos_nota)}"></label><button type="button" class="sub" data-ft="casco">${ic('cam')}Agregar foto del casco</button><p class="mut ch">Opcional; podés agregarla después.</p></div>
  <div class="card"><h2>Tiempo y pago</h2><label class="c">Sale<input type="datetime-local" id="sa" required value="${local(a.salida)}"></label>${a0 ? '' : '<div class="fila tres"><button type="button" class="btn" data-h="24">24 horas</button><button type="button" class="btn" data-h="48">48 horas</button><button type="button" class="btn" data-h="168">1 semana</button></div>'}<label class="c">Tiene que volver<input type="datetime-local" id="rg" required value="${local(a.regreso)}"></label><div class="dos"><label class="c">Precio total C$<input id="pr" inputmode="decimal" value="${esc(a.precio)}"></label><label class="c">Ya pagó C$<input id="pa" inputmode="decimal" value="${esc(a.pagado)}"></label></div></div>
  <div class="card"><h2>Fotos y videos antes de entregar</h2><p class="mut ch" id="veh-fotos-nota"></p><div id="ban"></div><button type="button" class="sub" data-ft="vehiculo_antes">${ic('cam')}Vehículo</button><div class="fila" style="margin-top:8px"><button type="button" class="sub" data-ft="contrato">Contrato</button></div></div>
  <div class="card"><label class="c">Notas<textarea id="no" rows="2" maxlength="2000">${esc(a.notas)}</textarea></label></div><div class="fijo"><button class="btn p" id="gu">Guardar alquiler</button></div></form>`);
  $('#ti').value = a.tipo;
  const tiposFoto = ['vehiculo_antes', 'circulacion', 'contrato', 'otra'];
  const dib = bandeja($('#ban'),tiposFoto,pend,p=>{sucio=true;estadoDoc();if(p?.tipo==='circulacion')llenarCirc(p.file).catch(e=>toast(e.message));});
  const revisarCirc=(file,usar,accion)=>{
      const actual={placa:$('#pl').value,vehiculo:$('#ve').value,circulacion:datosCirculacion};
      dialogoCirculacion(file,actual,async r=>{$('#pl').value=r.placa;$('#ve').value=r.vehiculo;datosCirculacion=r.datos;placaCirculacion=r.placa;sucio=true;usar();estadoDoc();},accion);
  };
  // Lee la foto y pone todo en su lugar; solo pregunta si la placa no coincide o no se pudo leer
  async function llenarCirc(file,usar=()=>{},accion='Usar datos de esta foto'){
    const st=$('#res-circulacion'),gu=$('#gu');gu.disabled=true;let r;
    try{r=await Circulacion.leer(file,t=>{if(st.isConnected)st.innerHTML='<div class="aviso" role="status">'+esc(t)+'</div>';});}finally{if(gu.isConnected)gu.disabled=false;}
    if(!st.isConnected)return;
    const d=r.datos,prev=normalPlaca($('#pl').value);
    if(!d.placa||(prev&&prev!==normalPlaca(d.placa))){estadoDoc();return revisarCirc(file,usar,accion);}
    $('#pl').value=d.placa;const ve=[d.marca,d.modelo].filter(Boolean).join(' ');if(ve)$('#ve').value=ve;
    if(d.clase)$('#ti').value=/^(MOTO|CUADRI)/.test(d.clase)?'moto':'auto';
    datosCirculacion={...datosCirculacion,...Object.fromEntries(Object.entries(d).filter(([k])=>k in Circulacion.campos))};placaCirculacion=d.placa;sucio=true;usar();cs();estadoDoc();
    toast(r.dudas.length?'Datos puestos. Revisá: '+r.dudas.map(k=>Circulacion.campos[k]||k).join(', '):'Datos de la circulación puestos. Revisalos con la foto.');
  }
  const cs = () => {
    const moto = $('#ti').value === 'moto';
    $('#casco-card').hidden = !moto; $('#cn').hidden = !moto;
    $('[data-ft="casco"]').hidden = !moto;
    $('#gu').classList.toggle('circulando',moto && !a0); $('#gu').textContent = a0 ? 'Guardar alquiler' : moto ? (new Date($('#sa').value).getTime()<=Date.now()?'Guardar moto circulando':'Guardar alquiler de moto') : 'Guardar alquiler de auto';
    tiposFoto.splice(0, tiposFoto.length, 'vehiculo_antes', 'circulacion', ...(moto ? ['casco'] : []), 'contrato', 'otra');
    $('#veh-fotos-nota').textContent = moto ? 'Los cuatro lados, los rayones, el tablero y el casco. Un video corto también sirve (hasta 50 MB).' : 'Los cuatro lados, el interior, el tablero, el combustible, el kilometraje y los daños previos. Un video corto también sirve (hasta 50 MB).';
    $('#pls').innerHTML = veh.filter((x) => x.tipo === $('#ti').value).map((x) => `<option value="${esc(x.placa)}">${esc(x.vehiculo)}</option>`).join('');
  };
  cs(); $('#sa').onchange=cs; $$('input[name="casco"]').forEach(r=>r.onchange=cs); $('#ti').onchange = () => { cs(); sucio = true; };
  $('form').oninput = () => { sucio = true; };
  const estadoDoc = () => {
    const n=Object.values(datosCirculacion).filter(Boolean).length;
    $('#res-circulacion').innerHTML=n||pend.some(p=>p.tipo==='circulacion')?`<div class="aviso ver"><b>${pend.some(p=>p.tipo==='circulacion')?'Foto lista para guardar':'Datos de circulación listos'}</b>${n?'<br>'+esc(resumenCirculacion(datosCirculacion)):''}</div>`:'';
  };
  estadoDoc();
  if(traslado){sucio=true;if(traslado.dudas.length)toast('Revisá los datos leídos de la circulación.');}
  $('#datos-manual').onclick=()=>dialogoCirculacion(null,{placa:$('#pl').value,vehiculo:$('#ve').value,circulacion:datosCirculacion},async r=>{$('#pl').value=r.placa;$('#ve').value=r.vehiculo;datosCirculacion=r.datos;placaCirculacion=r.placa;sucio=true;estadoDoc();},'Usar datos');
  $('#lote-moto').onclick=async e=>{const btn=e.currentTarget,fs=await elegir({varias:true});if(!fs.length)return;$('#gu').disabled=true;try{await ocupado(btn,'Leyendo…',async di=>{let docs=0;for(const file of fs){let r=null;try{r=await Lector.leerVehiculoRapido(file,di);}catch{}if(r?.clase==='circulacion'){
    const d=r.datos,prev=normalPlaca($('#pl').value),next=normalPlaca(d.placa);
    if(prev&&next&&prev!==next){pend.push({file,tipo:'otra'});toast('La placa de una foto no coincide. Se guardará como otra foto hasta que la revisés.');continue;}
    if(!$('#pl').value)$('#pl').value=d.placa||'';if(!$('#ve').value)$('#ve').value=[d.marca,d.modelo].filter(Boolean).join(' ');for(const k of Object.keys(Circulacion.campos))if(d[k]&&!datosCirculacion[k])datosCirculacion={...datosCirculacion,[k]:d[k]};placaCirculacion=$('#pl').value;pend.push({file,tipo:'circulacion'});docs++;
    }else pend.push({file,tipo:'vehiculo_antes'});}
    await Lector.cerrar();sucio=true;dib();estadoDoc();toast(docs?docs+' circulación(es) leída(s). Revisá los datos y tipos de fotos.':'Fotos listas. Tocá cada foto para indicar si es casco, circulación u otra.');});}finally{$('#gu').disabled=false;}};
  $('#foto-circulacion').onclick=async e=>{
    const btn=e.currentTarget,[file]=await elegir();if(!file)return;
    await ocupado(btn,'Leyendo…',()=>llenarCirc(file,()=>{
      for(let i=pend.length-1;i>=0;i--)if(pend[i].tipo==='circulacion')pend.splice(i,1);
      pend.push({file,tipo:'circulacion'});dib();
    },'Usar datos y foto'));
  };
  $('#pl').onchange = (e) => { const x = veh.find((y) => y.tipo === $('#ti').value && y.placa === e.target.value); if (x && !$('#ve').value) $('#ve').value = x.vehiculo; };
  $('form').onclick = async (e) => { const h = e.target.closest('[data-h]'); if (h) { $('#rg').value = local(new Date($('#sa').value).getTime() + h.dataset.h * 36e5); return; } const f = e.target.closest('[data-ft]'); if (f) { const l = await elegir({ varias: true, acepta: f.dataset.ft==='casco'?'image/*':'image/*,video/*' }); l.forEach((file) => pend.push({ file, tipo: f.dataset.ft })); if (l.length) { sucio = true; dib(); } } };
  $('form').onsubmit = async (e) => {
    e.preventDefault(); const sa = new Date($('#sa').value), rg = new Date($('#rg').value); if (!(rg > sa)) return toast('La hora de volver tiene que ser después de la salida');
    const pl = $('#pl').value.trim().toUpperCase();
    if((pend.some(p=>p.tipo==='circulacion')||Object.keys(datosCirculacion).length)&&normalPlaca(placaCirculacion)&&normalPlaca(pl)!==normalPlaca(placaCirculacion)){
      if(!await preguntar('Revisar placa de la circulación','La placa cambió después de leer el documento. ¿Confirmás que la foto corresponde a esta placa?', 'Sí, corresponde'))return;
      placaCirculacion=pl;
    }
    const oc = pl && D.alq.find((x) => !x.devuelto && x.placa === pl && x.id !== creado?.id); if (oc && !await preguntar('Esa placa está en la calle', `La tiene ${cli(oc.cliente_id).nombre} y no está marcada como devuelta. ¿Guardar igual?`, 'Guardar igual')) return;
    await ocupado($('#gu'), 'Guardando…', async (di) => {
      const b = { cliente_id: c.id, tipo: $('#ti').value, vehiculo: $('#ve').value.trim(), placa: pl, circulacion: datosCirculacion, salida: sa.toISOString(), regreso: rg.toISOString(), precio: num($('#pr').value), pagado: num($('#pa').value), casco: $('#ti').value === 'moto' ? cascoValor($('input[name="casco"]:checked')?.value) : false, cascos_nota: $('#ti').value === 'moto' ? $('#cd').value.trim() : '', kilometraje: $('#km').value.trim(), combustible: $('#co').value.trim(), notas: $('#no').value.trim() };
      creado = creado ? await tb.cambiar('mt_alquileres', creado.id, b) : await tb.crear('mt_alquileres', b); poner(D.alq, creado);
      try { await subirPend(pend, c.id, creado.id, di); } catch (x) { dib(); throw new Error(`El alquiler quedó guardado, pero faltan fotos: ${x.message} Tocá Guardar otra vez.`); }
      sucio = false; cascoNuevo=null; ir('/a/' + creado.id);
    });
  };
}
async function pAlquiler(a, v) {
  const c = cli(a.cliente_id); let fs = [], fe = ''; try { fs = await tb.leer('mt_fotos', `alquiler_id=eq.${a.id}&order=creado,id`); await Promise.all([firmar([...fs.map(f=>f.ruta),D.caras[c.id],D.recortes[c.id]]),!D.caras[c.id]&&!D.recortes[c.id]&&D.cedulas[c.id]?cargarPerfiles([D.cedulas[c.id]]).catch(()=>{}):Promise.resolve()]); } catch (e) { fe = e.message; }
  if (v !== vuelta) return;
  const docs=fs.filter(x=>x.tipo==='circulacion'), cascos=fs.filter(x=>x.tipo==='casco'), otrasFotos=fs.filter(x=>x.tipo!=='circulacion'&&(a.tipo!=='moto'||x.tipo!=='casco'));
  const f = falta(a), debe = Math.max(0, a.precio - a.pagado), t = tel(c.telefono), ln = (k, x) => (x ? `<div class="ln"><span>${k}</span><span>${esc(x)}</span></div>` : '');
  const msj = tarde(a) ? `Hola ${c.nombre.split(' ')[0]}, el alquiler de ${a.vehiculo || 'el vehículo'} venció el ${F(a.regreso)}. ¿A qué hora lo trae? Si necesita más tiempo, avíseme para extenderlo.` : `Hola ${c.nombre.split(' ')[0]}, le recuerdo que ${a.vehiculo || 'el vehículo'} se entrega el ${F(a.regreso)}.${debe ? ` Queda pendiente ${C$(debe)}.` : ''}`;
  pinta([a.vehiculo, a.placa].filter(Boolean).join(' · ') || 'Alquiler', `<button class="it" data-ir="/c/${c.id}">${cara(c)}<span><b>${esc(c.nombre)}</b><small>${esc(telV(c.telefono))}</small></span><span class="et ${f[1]}">${f[0]}</span></button>
  <button type="button" id="personal-alq" class="btn" style="margin-bottom:8px">${ic('cam')}Agregar o cambiar foto personal</button><button type="button" id="rec-alq" class="btn" style="margin-bottom:12px">${ic('edit')}Ajustar retrato de la cédula (alternativo)</button>
  ${alquilerActivo(a) ? `<div class="estado-circulacion" style="margin:0 0 12px">${estadoCirculando(a)}</div>` : ''}
  ${a.devuelto ? '' : `<div class="fila"><button class="btn" id="ex">${ic('reloj')}Dar más tiempo</button>${t ? `<a class="btn" href="https://wa.me/${t}?text=${encodeURIComponent(msj)}" target="_blank" rel="noopener">${ic('chat')}Recordarle</a>` : ''}</div><button class="btn p" id="de" style="margin-bottom:12px">${ic('ok')}Ya la devolvió</button>`}
  <div class="card">${ln('Tipo de vehículo', nombreTipo(a))}${ln('Salió', F(a.salida))}${ln('Tiene que volver', F(a.regreso))}${ln('Devuelta', a.devuelto && F(a.devuelto))}${ln('Precio', C$(a.precio))}${ln('Pagó', C$(a.pagado))}${ln('Debe', debe ? C$(debe) : 'Nada')}${a.tipo === 'moto' ? ln('Casco', a.casco === true ? `Sí${a.cascos_nota ? ': ' + a.cascos_nota : ''}` : a.casco===false?'No lleva':'Pendiente') : ''}${ln('Kilometraje', a.kilometraje)}${ln('Combustible', a.combustible)}${ln('Notas', a.notas)}${(a.extensiones || []).map((x) => ln('Más tiempo', `${x.horas} h · ${C$(x.cobro)} · ${F(x.fecha)}`)).join('')}</div>
  ${debe ? '<button class="btn" id="pg">Registrar pago</button>' : ''}${a.tipo==='moto'?`<div class="card"><h2>Casco</h2><div class="estado-circulacion"><span class="et ${cascoClase(a)}">${cascoTexto(a)}</span></div>${galeria(cascos)}<button class="btn" id="estado-casco" style="margin:8px 0">${ic('edit')}Marcar si lleva casco</button><button class="sub" id="foto-casco">${ic('cam')}Agregar foto del casco</button></div>`:''}<div class="card"><h2>Circulación del vehículo</h2>${ln('Placa',a.placa)}${ln('Marca y modelo',a.vehiculo)}${Object.entries(Circulacion.campos).map(([k,et])=>ln(et,a.circulacion?.[k])).join('')}${galeria(docs)}${!docs.length?'<p class="mut ch">Foto de circulación pendiente.</p>':''}<button class="sub leer" id="doc-circulacion" style="margin-top:8px"><span>${ic('cam')}Guardar foto de circulación</span><small>Leer datos automáticamente</small></button><button class="btn" id="manual-detalle" style="margin-top:8px">${ic('edit')}Agregar o editar datos sin foto</button>${docs.length?`<button class="btn" id="leer-circulacion" style="margin-top:8px">${ic('edit')}Leer o corregir datos de la circulación</button>`:''}</div><h2>Fotos y videos</h2>${fe ? `<div class="aviso">${esc(fe)}</div>` : ''}${galeria(otrasFotos)}<button class="sub" id="fo">${ic('cam')}Agregar foto o video</button>`, true, `<button id="ed" aria-label="Editar">${ic('edit')}</button>`);
  engancharFotos($('main'), fs); $('[data-ir]').onclick = () => ir('/c/' + c.id); $('#ed').onclick = () => ir(`/a/${a.id}/editar`);
  $('#personal-alq').onclick=e=>agregarPersonal(c,e.currentTarget);
  $('#rec-alq').onclick=e=>ajustarPerfilCedula(c,e.currentTarget);
  if($('#estado-casco'))$('#estado-casco').onclick=()=>{const d=dlg(`<h2>¿Lleva casco?</h2><label class="c">Estado<select id="casco-estado"><option value="si">Sí lleva casco</option><option value="no">No lleva casco</option><option value="pendiente">Pendiente de confirmar</option></select></label><label class="c">Cantidad y estado<input id="casco-nota" maxlength="300" value="${esc(a.cascos_nota)}"></label><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="casco-guardar">Guardar</button></div>`);$('#casco-estado',d).value=a.casco===true?'si':a.casco===false?'no':'pendiente';$('#casco-guardar',d).onclick=e=>ocupado(e.currentTarget,'Guardando…',async()=>{poner(D.alq,await tb.cambiar('mt_alquileres',a.id,{casco:cascoValor($('#casco-estado',d).value),cascos_nota:$('#casco-nota',d).value.trim()}));d.close();await ver();});};
  if($('#foto-casco'))$('#foto-casco').onclick=async e=>{const btn=e.currentTarget,files=await elegir({varias:true});if(!files.length)return;await ocupado(btn,'Guardando…',async di=>{await subirPend(files.map(file=>({file,tipo:'casco'})),c.id,a.id,di);await ver();toast('Foto del casco guardada');});};
  $('#manual-detalle').onclick=()=>dialogoCirculacion(null,a,async(r,di)=>{const pl=r.placa,oc=pl&&D.alq.find(x=>!x.devuelto&&normalPlaca(x.placa)===normalPlaca(pl)&&x.id!==a.id);if(oc&&!await preguntar('Esa placa está en la calle','Hay otro alquiler con esa placa. ¿Guardar igual?','Guardar igual'))throw new Error('No se cambió el alquiler.');di('Guardando…');poner(D.alq,await tb.cambiar('mt_alquileres',a.id,{placa:pl,vehiculo:r.vehiculo,circulacion:r.datos}));await ver();toast('Datos guardados');});
  $('#doc-circulacion').onclick=e=>editarCirculacion(a,e.currentTarget).catch(x=>toast(x.message));
  if($('#leer-circulacion'))$('#leer-circulacion').onclick=e=>editarCirculacion(a,e.currentTarget,docs.at(-1)).catch(x=>toast(x.message));
  $('#fo').onclick = () => agregar(c.id, a.id, ['vehiculo_antes', 'vehiculo_despues', ...(a.tipo === 'moto' ? ['casco'] : []), 'contrato', 'otra']);
  const cambio = (b, d) => async () => { poner(D.alq, await tb.cambiar('mt_alquileres', a.id, b())); d.close(); ver(); };
  if ($('#ex')) $('#ex').onclick = () => { const d = dlg(`<h2>Dar más tiempo</h2><div class="dos"><label class="c">Horas<input id="h" inputmode="numeric" value="24"></label><label class="c">Se le cobra C$<input id="p" inputmode="decimal"></label></div><p class="mut" id="nv"></p><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Guardar</button></div>`), n = () => new Date(new Date(a.regreso).getTime() + num($('#h', d).value) * 36e5), m = () => { $('#nv', d).textContent = `Tiene que volver: ${F(n())}`; }; m(); $('#h', d).oninput = m; $('#ok', d).onclick = (e) => { if (!num($('#h', d).value)) return toast('Poné las horas'); ocupado(e.currentTarget, 'Guardando…', cambio(() => ({ regreso: n().toISOString(), precio: Number(a.precio) + num($('#p', d).value), extensiones: [...(a.extensiones || []), { horas: num($('#h', d).value), cobro: num($('#p', d).value), fecha: new Date().toISOString() }] }), d)); }; };
  if ($('#pg')) $('#pg').onclick = () => { const d = dlg(`<h2>Registrar pago</h2><label class="c">Pagó C$<input id="p" inputmode="decimal" value="${debe}"></label><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Guardar</button></div>`); $('#ok', d).onclick = (e) => ocupado(e.currentTarget, 'Guardando…', cambio(() => ({ pagado: Number(a.pagado) + num($('#p', d).value) }), d)); };
  if ($('#de')) $('#de').onclick = () => { const d = dlg(`<h2>Recibir el vehículo</h2>${debe ? `<div class="aviso">Debe ${C$(debe)}</div>` : ''}<p>Revisá golpes, combustible${a.tipo === 'moto' && a.casco ? ' y el casco' : a.tipo === 'auto' ? ' e interior' : ''} antes de marcarlo. Las fotos de la devolución se agregan después.</p>${debe ? '<label class="chk"><input type="checkbox" id="to"><span>Pagó todo lo que debía</span></label>' : ''}<div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Marcar devuelta</button></div>`); $('#ok', d).onclick = (e) => ocupado(e.currentTarget, 'Guardando…', cambio(() => ({ devuelto: new Date().toISOString(), ...($('#to', d)?.checked ? { pagado: a.precio } : {}) }), d)); };
}

// ---------- Expediente para la policía: un cliente y un caso ----------
function expediente(c, as, fs, is) {
  if (!as.length) return toast('Primero registrá el alquiler del caso');
  const d = dlg(`<h2>Expediente para la policía</h2><p class="mut">Lleva solo a este cliente y este alquiler.</p><label class="c">Alquiler<select id="aa">${as.map((a) => `<option value="${a.id}">${esc(a.vehiculo)} ${esc(a.placa)} · ${F(a.salida)}</option>`).join('')}</select></label><label class="c">Qué pasó<textarea id="mo" rows="3" maxlength="1500">${esc(is.find((i) => !i.resuelto)?.detalle || '')}</textarea></label><label class="chk"><input type="checkbox" id="fc" checked><span>Fotos: rostro, cédula, contrato y vehículo</span></label><label class="chk"><input type="checkbox" id="rf"><span>Teléfonos de las referencias<small>Son de otras personas: marcalo solo si la policía los pide.</small></span></label><p class="err" role="alert"></p><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Crear PDF</button></div>`);
  let pdf = null;
  $('#ok', d).onclick = async (e) => {
    if (pdf) return compartir(pdf).catch((x) => toast(x.message)); const b = e.currentTarget;
    if (!$('#mo', d).value.trim()) { $('.err', d).textContent = 'Escribí qué pasó.'; return; }
    const r = await ocupado(b, 'Creando…', () => hacerPdf(c, alq($('#aa', d).value), $('#mo', d).value.trim(), $('#rf', d).checked, $('#fc', d).checked ? fs : []));
    if (r) { pdf = r; b.textContent = 'Compartir PDF'; $$('input,select,textarea', d).forEach((x) => { x.disabled = true; }); }
  };
}
async function hacerPdf(c, a, motivo, conRefs, fs) {
  if (!window.jspdf) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js'; s.onload = ok; s.onerror = () => no(new Error('No se pudo cargar el creador de PDF.')); document.head.append(s); });
  const p = new jspdf.jsPDF({ unit: 'mm', format: 'letter' }), M = 18, A = 180; let y = 20;
  const sitio = (h) => { if (y + h > 262) { p.addPage(); y = 20; } };
  const tx = (t, n = 11, b = false) => { p.setFont('helvetica', b ? 'bold' : 'normal'); p.setFontSize(n); for (const l of p.splitTextToSize(String(t), A)) { sitio(6); p.text(l, M, y); y += n * 0.46; } };
  const sec = (t) => { y += 4; sitio(16); tx(t, 13, true); p.setDrawColor(28, 95, 191); p.line(M, y - 2.5, M + A, y - 2.5); y += 3; };
  const dt = (k, v) => { if (v) tx(`${k}: ${v}`); };
  tx('Expediente de alquiler de vehículo', 18, true); y += 1; tx('Taller El Leones, Jinotega, Nicaragua'); tx(`Preparado el ${new Date().toLocaleString('es-NI', { dateStyle: 'long', timeStyle: 'short' })}`);
  sec('Qué pasó, según el propietario del negocio'); tx(motivo);
  sec('Cliente'); dt('Nombre', c.nombre); dt('Cédula', c.cedula); dt('Teléfono', telV(c.telefono)); dt('Dirección', [c.direccion, c.municipio].filter(Boolean).join(', ')); if (c.lat != null) dt('Punto en el mapa', `${c.lat}, ${c.lng}`);
  sec('Vehículo y alquiler'); dt('Tipo', nombreTipo(a)); dt('Vehículo', a.vehiculo); dt('Placa', a.placa); Object.entries(Circulacion.campos).forEach(([k,et])=>dt(et,a.circulacion?.[k])); dt('Salió', FA(a.salida)); dt('Debía volver', FA(a.regreso)); dt('Devuelto', a.devuelto ? FA(a.devuelto) : 'No consta la devolución'); if (a.tipo === 'moto') dt('Casco', a.casco === true ? a.cascos_nota || 'Sí' : a.casco === false ? 'No' : 'Pendiente'); dt('Kilometraje', a.kilometraje); dt('Notas', a.notas);
  if (conRefs && c.referencias?.length) { sec('Referencias dadas por el cliente'); c.referencias.forEach((r) => tx(`${r.nombre || 'Sin nombre'}: ${telV(r.telefono)}`)); }
  const us = fs.filter((f) => f.tipo !== 'otra' && (!f.alquiler_id || f.alquiler_id === a.id)), im = us.filter((f) => !esVideo(f.ruta)), vi = us.length - im.length;
  if (vi) { y += 3; tx(`Hay ${vi} video(s) del vehículo que se entregan aparte.`); }
  if (im.length) {
    p.addPage(); y = 20; tx('Fotografías', 13, true); y += 3; let col = 0, alto = 0;
    for (const f of im) {
      const cv = await Lector.abrir(await (await fetch(urlDe(f.ruta))).blob()), k = Math.min(86 / cv.width, 96 / cv.height), w = cv.width * k, h = cv.height * k;
      if (!col && y + 106 > 268) { p.addPage(); y = 20; }
      const x = M + col * 94; p.setFontSize(10); p.setFont('helvetica', 'normal'); p.text(`${TIPOS[f.tipo]} (${FA(f.creado)})`, x, y); p.addImage(cv.toDataURL('image/jpeg', 0.8), 'JPEG', x, y + 2, w, h);
      alto = Math.max(alto, h); if (col) { y += alto + 12; alto = 0; } col = 1 - col;
    }
  }
  const n = p.getNumberOfPages(); for (let i = 1; i <= n; i++) { p.setPage(i); p.setFontSize(9); p.text(`Página ${i} de ${n}`, M, 272); }
  return new File([p.output('blob')], `Expediente ${c.nombre.replace(/[^\wáéíóúñÁÉÍÓÚÑ ]/g, '')}.pdf`, { type: 'application/pdf' });
}
setInterval(() => sincronizar(), 45000);
ver();

