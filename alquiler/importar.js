'use strict';
// Lee un documento Word (el que se descarga de Google Docs) y lo separa en clientes con sus fotos y teléfonos.
const Importar = {
  TEL: /(?:\+?\s*505\s*\+?[\s-]*)?([25786]\d{3})[\s-]?(\d{4})(?!\d)/g,
  nombre(s) {
    const n = String(s || '').replace(/\[\d+\/\d+,[^\]]*\]/g, ' ').replace(/\b(m[oó]vil|celular|casa|n[uú]mero( de)?|tel[eé]fono|propietario|referencia)\b/gi, ' ').replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ() ]+/g, ' ').replace(/\(\s*\)/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+/g, ' ').trim();
    return (n.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) || []).length >= 3 && n.length <= 60 ? Lector.titulo(n) : '';
  },
  // Renglones → teléfonos con su nombre y el resto como nota
  textos(lineas) {
    const tel = [], notas = []; let suelto = '';
    for (const l0 of lineas) {
      const l = l0.replace(/\u00a0/g, ' ').replace(/^\[\d+\/\d+,[^\]]*\]\s*\+?[\d ]+:\s*/, '').trim(); if (!l) continue;
      const m = [...l.matchAll(this.TEL)], resto = this.nombre(l.replace(this.TEL, ' '));
      if (m.length) {
        m.forEach((x, i) => { const t = x[1] + x[2]; const ya = tel.find((y) => y.telefono === t); const n = i ? '' : [suelto, resto].filter(Boolean).join(' ').slice(0, 60); if (ya) { ya.nombre ||= n; } else tel.push({ nombre: n, telefono: t }); });
        suelto = '';
      } else if (this.nombre(l) && l.length <= 40 && !/\d|\b(barrio|frente|cuadra|calle|vive|trabaja|alquil|noviembre|diciembre|octubre|septiembre|horas)\b/i.test(l)) { if (suelto) notas.push(suelto); suelto = this.nombre(l); }
      else if (/[A-Za-z0-9]{3}/.test(l)) notas.push(l);
    }
    if (suelto) { const u = tel[tel.length - 1]; if (u && !u.nombre) u.nombre = suelto; else notas.push(suelto); }
    return { tel, notas };
  },
  async abrir(file) {
    if (!window.JSZip) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/jszip.min.js'; s.onload = ok; s.onerror = () => no(new Error('No se pudo cargar el lector de Word.')); document.head.append(s); });
    let z; try { z = await JSZip.loadAsync(file); } catch (e) { throw new Error('Ese archivo no es un documento Word (.docx).'); }
    if (!z.file('word/document.xml')) throw new Error('Ese archivo no es un documento Word (.docx).');
    const P = (t) => new DOMParser().parseFromString(t, 'application/xml'), rel = {};
    for (const r of P(await z.file('word/_rels/document.xml.rels').async('string')).getElementsByTagName('Relationship')) rel[r.getAttribute('Id')] = r.getAttribute('Target');
    const doc = P(await z.file('word/document.xml').async('string')), partes = [];
    for (const p of doc.getElementsByTagNameNS('*', 'p')) {
      if (p.namespaceURI.includes('drawingml')) continue;
      partes.push(['t', '\n']);
      for (const n of p.getElementsByTagName('*')) {
        if (n.localName === 't' && !n.namespaceURI.includes('drawingml')) partes.push(['t', n.textContent]);
        else if (n.localName === 'br' || n.localName === 'tab') partes.push(['t', n.localName === 'br' ? '\n' : ' ']);
        else if (n.localName === 'rect' && [...n.attributes].some((a) => a.localName === 'hr' && a.value === 't')) partes.push(['s']);
        else if (n.localName === 'blip' || n.localName === 'imagedata') { const id = [...n.attributes].find((a) => ['embed', 'id'].includes(a.localName) && rel[a.value])?.value; if (id && /\.(jpe?g|png|webp|gif)$/i.test(rel[id])) partes.push(['f', 'word/' + rel[id].replace(/^\/?(word\/)?/, '')]); }
      }
    }
    return { grupos: this.agrupar(partes), clave: file.name, foto: (r) => this.foto(z, r) };
  },
  // Partes en orden → un grupo por cliente
  agrupar(partes) {
    const grupos = []; let g = [], t = '';
    const texto = () => { for (const l0 of t.split(/[\n\v]/)) { const l = l0.trim(); if ((/^[\s.…_-]*$/.test(l) && (l.match(/[.…_-]/g) || []).length >= 6) || /^…{3,}/.test(l)) corte(); else if (/…{4,}/.test(l)) { g.push(['l', l.replace(/…+/g, '')]); corte(); } else if (l) g.push(['l', l]); } t = ''; };
    const corte = () => { if (g.length) grupos.push(g); g = []; };
    for (const [k, v] of partes) { if (k === 't') t += v; else { texto(); if (k === 's') corte(); else g.push(['f', v]); } }
    texto(); corte();
    const tel = (x) => x[0] === 'l' && x[1].match(this.TEL), sale = [];
    for (const x of grupos) {
      // Un bloque con muchas fotos trae varios clientes sin raya: se corta donde vuelven a empezar los teléfonos
      let a = [], nf = 0, nt = 0; const largo = x.filter((y) => y[0] === 'f').length > 6;
      for (let k = 0; k < x.length; k++) {
        if (largo && nf >= 2 && nt && tel(x[k]) && x[k - 1][0] === 'f') { sale.push(a); a = []; nf = nt = 0; }
        a.push(x[k]); if (x[k][0] === 'f') nf++; else if (tel(x[k])) nt++;
      }
      sale.push(a);
    }
    return sale.map((x) => { const lineas = x.filter((y) => y[0] === 'l').map((y) => y[1]); return { lineas, fotos: x.filter((y) => y[0] === 'f').map((y) => y[1]), ...this.textos(lineas) }; }).filter((x) => x.fotos.length || x.tel.length);
  },
  // ---------- Por enlace: el conector que Javier instaló en su propia cuenta de Google ----------
  async conector(datos) {
    let t; try { const r = await fetch(LS.get('mt_conector'), { method: 'POST', body: JSON.stringify({ ...datos, token: await Auth.token() }) }); t = await r.text(); } catch (e) { throw new Error('No se pudo hablar con el conector. Revisá el Internet y que el conector esté publicado para «Cualquier usuario».'); }
    let d; try { d = JSON.parse(t); } catch (e) { throw new Error('El conector no respondió bien. Revisá que esté publicado para «Cualquier usuario».'); }
    if (d.error) throw new Error(/permission|permiso|not found|no se encontr|access/i.test(d.error) ? 'El conector no puede abrir ese documento. Tiene que ser de la misma cuenta de Google.' : d.error);
    return d;
  },
  async enlace(url) {
    const id = (String(url).match(/\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,})/) || [])[1]; if (!id) throw new Error('Pegá el enlace completo del documento de Google.');
    const d = await this.conector({ doc: id }), lote = new Map();
    // Las fotos de un cliente se piden juntas, en grupos de 4
    const foto = (n, todas) => { if (!lote.has(n)) { const k = todas.indexOf(n), g = todas.slice(k, k + 4), p = this.conector({ doc: id, fotos: g }); g.forEach((m, q) => lote.set(m, p.then((x) => { const f = x.fotos[q]; if (!f) return null; const b = Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)); return new File([b], `foto${m}`, { type: f.tipo || 'image/jpeg' }); }))); } const p = lote.get(n); lote.delete(n); return p; };
    return { titulo: d.titulo, grupos: this.agrupar(d.partes), clave: id, foto };
  },
  async foto(z, ruta) { const e = ruta.split('.').pop().toLowerCase(); return new File([await z.file(ruta).async('blob')], ruta.split('/').pop(), { type: e === 'png' ? 'image/png' : e === 'webp' ? 'image/webp' : e === 'gif' ? 'image/gif' : 'image/jpeg' }); },
  // Lee las fotos de un grupo y propone los datos del cliente
  async leer(doc, g, aviso = () => {}) {
    const r = { nombre: '', cedula: '', direccion: '', municipio: '', telefono: '', refs: [], notas: g.notas.join('. ').slice(0, 1500), pend: [] };
    const lista = g.tel.slice(), pis = []; let caras = 0;
    for (let i = 0; i < g.fotos.length; i++) {
      aviso(`Trayendo la foto ${i + 1} de ${g.fotos.length}…`); const f = await doc.foto(g.fotos[i], g.fotos); let a = null;
      if (!f) { r.notas = `${r.notas} (Google no entregó una foto)`.trim(); continue; }
      try { a = await Lector.analizar(f, (t) => aviso(`Foto ${i + 1} de ${g.fotos.length}: ${t}`)); } catch (e) { a = null; }
      if (a?.clase === 'contactos') { a.contactos.forEach((c) => { const ya = lista.find((x) => x.telefono === c.telefono); if (ya) ya.nombre ||= c.nombre; else lista.push(c); }); r.pend.push({ file: f, tipo: 'otra' }); continue; }
      if (a?.pistas) pis.push(a.pistas);
      if (a?.clase === 'cedula_frente') { if (a.nombre) r.nombre = a.nombre; r.cedula ||= a.cedula; } else if (a?.clase === 'cedula_reverso') { r.nombre ||= a.nombre; r.cedula ||= a.cedula; r.direccion ||= a.direccion; r.municipio ||= a.municipio; }
      const t = a?.clase || (a && !caras++ ? 'rostro' : 'otra');
      r.pend.push({ file: a?.foto || f, tipo: t });
    }
    r.cedula ||= Lector.unir(pis);
    // El teléfono del cliente: el que lleva su nombre; si no, el primero escrito
    const ped = llano(r.nombre).split(' ').filter((w) => w.length > 3), k = ped.length ? g.tel.findIndex((x) => ped.some((w) => llano(x.nombre).split(' ').includes(w))) : -1, suyo = g.tel[k >= 0 ? k : 0];
    if (suyo) { r.telefono = suyo.telefono; r.nombre ||= suyo.nombre; }
    r.refs = lista.filter((x) => x.telefono !== r.telefono);
    return r;
  },
};

function pImportar() {
  let doc = null, i = 0, clave = '', prox = null, acepta = false, vuelo = 0;
  pinta('Importar documento', `<div id="z"><div class="card"><h2>Con el enlace</h2><label class="c">Enlace del documento de Google<input id="ur" type="url" autocomplete="off" placeholder="https://docs.google.com/document/d/…"></label><button class="btn p" id="tr">Traer clientes</button><p class="err" role="alert" style="margin-top:8px"></p><button class="btn" id="co" style="margin-top:4px">${LS.get('mt_conector') ? 'Conector listo ✓ · Cambiar' : 'Conectar mi Google (una sola vez)'}</button></div>${NAT ? '' : `<button class="sub" id="el">${ic('doc')}O elegir un archivo Word</button>`}</div>`);
  const z = $('#z'), hechos = () => LS.get(clave) || [];
  const empezar = () => { clave = `mt_imp_${doc.clave}_${doc.grupos.length}`; if (!doc.grupos.length) { doc = null; throw new Error('No encontré clientes en ese documento.'); } i = doc.grupos.findIndex((_, k) => !hechos().includes(k)); if (i < 0) i = doc.grupos.length; mostrar(); };
  if ($('#el')) $('#el').onclick = async (e) => { const b = e.currentTarget, [f] = await elegir({ acepta: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document' }); if (f) await ocupado(b, 'Abriendo…', async () => { doc = await Importar.abrir(f); }); if (doc) try { empezar(); } catch (x) { toast(x.message); } };
  const conectar = () => {
    const d = dlg(`<h2>Conectar mi Google</h2><p class="mut">Se hace una sola vez, mejor en la computadora, con la cuenta dueña de los documentos.</p><ol style="padding-left:20px;margin:0 0 10px"><li>Tocá <b>Copiar código</b>.</li><li>Abrí <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a>, borrá lo que haya y pegalo. Guardá.</li><li>Arriba elegí <b>autorizar</b>, tocá <b>Ejecutar</b> y aceptá los permisos.</li><li>Tocá <b>Implementar → Nueva implementación → Aplicación web</b>. Ejecutar como: <b>Yo</b>. Acceso: <b>Cualquier usuario</b>.</li><li>Copiá el enlace que termina en <b>/exec</b> y pegalo aquí.</li></ol><button class="btn" id="cc">Copiar código</button><label class="c" style="margin-top:12px">Enlace que termina en /exec<input id="cu" type="url" autocomplete="off" value="${esc(LS.get('mt_conector') || '')}"></label><p class="err" role="alert"></p><div class="fila"><button class="btn" data-x>Cancelar</button><button class="btn p" id="ok">Guardar</button></div>`);
    $('#cc', d).onclick = async () => { try { const t = await (await fetch('conector-docs.txt')).text(); await navigator.clipboard.writeText(t); toast('Código copiado'); } catch (e) { toast('No se pudo copiar'); } };
    $('#ok', d).onclick = () => { const u = $('#cu', d).value.trim(); if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u)) { $('.err', d).textContent = 'Ese no es: tiene que empezar con https://script.google.com y terminar en /exec'; return; } LS.set('mt_conector', u); $('#co').textContent = 'Conector listo ✓ · Cambiar'; d.close(); };
  };
  $('#co').onclick = conectar;
  $('#tr').onclick = async (e) => {
    const er = $('#z .err'); er.textContent = ''; if (!LS.get('mt_conector')) return conectar();
    const u = $('#ur').value; let ok = false;
    await ocupado(e.currentTarget, 'Abriendo el documento…', async () => { try { doc = await Importar.enlace(u); ok = true; } catch (x) { er.textContent = x.message; } });
    if (ok) try { empezar(); } catch (x) { er.textContent = x.message; }
  };
  // Una sola lectura a la vez; la del siguiente se adelanta mientras se revisa el actual
  let cola = Promise.resolve();
  const pedir = (k) => { const x = { k, aviso: '' }; x.p = cola.then(() => (location.hash === '#/importar' ? Importar.leer(doc, doc.grupos[k], (t) => { x.aviso = t; const s = $('#av'); if (s && +s.dataset.k === k) s.textContent = t; }) : null)); cola = x.p.catch(() => {}); return x; };
  const sig = (k) => { do k++; while (k < doc.grupos.length && hechos().includes(k)); return k; };
  const pasar = (listo) => { if (listo) LS.set(clave, [...new Set([...hechos(), i])]); sucio = false; i = sig(i); scrollTo(0, 0); mostrar(); };
  async function mostrar() {
    const tot = doc.grupos.length, v = ++vuelo;
    if (i >= tot) { Lector.cerrar(); const q = tot - hechos().length; z.innerHTML = `<div class="vac"><p><b>Terminaste este documento.</b></p><p>${hechos().length} de ${tot} listos.${q ? ` ${q} quedaron para después: volvé a elegir el archivo para seguir.` : ''}</p><button class="btn p" id="fin">Ver clientes</button></div>`; $('#fin').onclick = () => { filtro = 'cli'; ir('/'); }; return; }
    const g = doc.grupos[i], act = prox?.k === i ? prox : pedir(i);
    z.innerHTML = `<p class="mut">Cliente ${i + 1} de ${tot}</p><div class="card"><p id="av" data-k="${i}">${esc(act.aviso || 'Leyendo las fotos…')}</p><p class="mut ch" style="white-space:pre-line">${esc(g.lineas.slice(0, 14).join('\n'))}</p></div><button class="btn" id="sa">Saltar por ahora</button>`;
    $('#sa').onclick = () => pasar(false);
    let r = null, mal = ''; try { r = await act.p; } catch (e) { mal = e.message; }
    if (mal && v === vuelo && $('#av')) { prox = null; $('#av').innerHTML = `<span class="err">${esc(mal)}</span>`; const b = document.createElement('button'); b.className = 'btn p'; b.textContent = 'Probar otra vez'; b.style.marginBottom = '8px'; b.onclick = mostrar; $('#sa').before(b); return; }
    if (v !== vuelo || !r || location.hash !== '#/importar') return;
    const n = sig(i); prox = n < tot ? pedir(n) : null;
    const pend = r.pend, dig = (t) => String(t || '').replace(/\D/g, '').slice(-8);
    z.innerHTML = `<p class="mut">Cliente ${i + 1} de ${tot} · ${hechos().length} listos</p><div id="ya"></div><div id="ban"></div><form><div class="card"><label class="c">Nombre completo<input id="n" required maxlength="120" autocomplete="off" value="${esc(r.nombre)}"></label><label class="c">Cédula<input id="ce" maxlength="30" autocomplete="off" value="${esc(r.cedula)}"><small id="cx"></small></label><label class="c">Teléfono del cliente<input id="t" type="tel" maxlength="40" autocomplete="off" value="${esc(r.telefono)}"></label><label class="c">Dirección<textarea id="d" rows="2" maxlength="400">${esc(r.direccion)}</textarea></label><label class="c">Municipio<input id="mu" maxlength="80" value="${esc(r.municipio)}"></label><label class="c">Referencias, una por renglón<textarea id="rf" rows="${Math.min(8, Math.max(3, r.refs.length))}">${esc(r.refs.map((x) => `${x.telefono} ${x.nombre}`.trim()).join('\n'))}</textarea></label><label class="c">Notas<textarea id="no" rows="2" maxlength="2000">${esc(r.notas)}</textarea></label><label class="chk"><input type="checkbox" id="au" ${acepta ? 'checked' : ''}><span>Sabe y acepta que la policía lo verifique</span></label></div><button class="btn p" id="gu">Guardar y seguir</button><div class="fila" style="margin-top:8px"><button type="button" class="btn" id="sa">Saltar por ahora</button><button type="button" class="btn r" id="nc">No es un cliente</button></div></form>`;
    sucio = true; const dib = bandeja($('#ban'), ['rostro', 'cedula_frente', 'cedula_reverso', 'contrato', 'otra'], pend);
    // Si ya existe por cédula o teléfono, se completa esa ficha en vez de repetirla
    const existe = () => { const c = Lector.cedulaFmt($('#ce').value), t = dig($('#t').value); return (c && D.cli.find((x) => x.cedula === c)) || (t.length === 8 && D.cli.find((x) => dig(x.telefono) === t && !(c && x.cedula && x.cedula !== c))) || null; };
    const rev = () => { const c = $('#ce').value.trim(), ok = Lector.cedulaOk(c), y = existe(); $('#cx').textContent = !c ? 'No se pudo leer: miralo en la foto' : ok ? '✓ Número válido' : 'La letra no coincide con los números: revisala'; $('#cx').className = c && !ok ? 'err' : 'mut'; $('#ya').innerHTML = y ? `<div class="aviso">Ya está registrado como <b>${esc(y.nombre)}</b>. Se le agregan las fotos y lo que falte.</div>` : ''; };
    rev(); $('form').oninput = rev;
    $('#sa').onclick = () => pasar(false); $('#nc').onclick = async () => { if (await preguntar('¿No es un cliente?', 'No se guarda y no vuelve a salir.', 'No guardar')) pasar(true); };
    let hecho = null;
    $('form').onsubmit = (e) => {
      e.preventDefault(); const nom = $('#n').value.trim(); if (!nom) return toast('Falta el nombre');
      acepta = $('#au').checked;
      ocupado($('#gu'), 'Guardando…', async (di) => {
        const refs = $('#rf').value.split('\n').map((l) => { const m = l.match(/([25786]\d{3})[\s-]?(\d{4})/); return { telefono: m ? m[1] + m[2] : '', nombre: l.replace(m ? m[0] : '', '').replace(/^[\s·:,.+-]*(505)?[\s·:,.-]*/, '').trim().slice(0, 60) }; }).filter((x) => x.telefono || x.nombre);
        const b = { nombre: nom, cedula: Lector.cedulaFmt($('#ce').value), telefono: $('#t').value.trim(), direccion: $('#d').value.trim(), municipio: $('#mu').value.trim(), notas: $('#no').value.trim() }, y = hecho || existe();
        if (y && !hecho) {
          const m = {}; for (const k of ['cedula', 'telefono', 'direccion', 'municipio']) if (!y[k] && b[k]) m[k] = b[k];
          if (b.notas && !y.notas.includes(b.notas)) m.notas = [y.notas, b.notas].filter(Boolean).join('\n').slice(0, 2000);
          const rr = [...(y.referencias || [])]; refs.forEach((x) => { if (!rr.some((q) => dig(q.telefono) === dig(x.telefono)) && dig(x.telefono) !== dig(y.telefono)) rr.push(x); }); m.referencias = rr;
          if (acepta) m.autoriza_datos = true;
          hecho = await tb.cambiar('mt_clientes', y.id, m);
        } else if (!hecho) hecho = await tb.crear('mt_clientes', { ...b, referencias: refs, autoriza_datos: acepta });
        poner(D.cli, hecho);
        try { await subirPend(pend, hecho.id, null, di); } catch (x) { dib(); throw new Error(`Faltan fotos: ${x.message} Tocá Guardar otra vez.`); }
        toast(`${hecho.nombre} guardado`); pasar(true);
      });
    };
  }
}
