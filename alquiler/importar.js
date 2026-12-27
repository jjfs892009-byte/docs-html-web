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
    const doc = P(await z.file('word/document.xml').async('string')), grupos = []; let g = { lineas: [], fotos: [] };
    const corte = () => { if (g.lineas.length || g.fotos.length) grupos.push(g); g = { lineas: [], fotos: [] }; };
    for (const p of doc.getElementsByTagNameNS('*', 'p')) {
      if (p.namespaceURI.includes('drawingml')) continue;
      let t = '', raya = false;
      for (const n of p.getElementsByTagName('*')) {
        if (n.localName === 't' && !n.namespaceURI.includes('drawingml')) t += n.textContent;
        else if (n.localName === 'br' || n.localName === 'tab') t += n.localName === 'br' ? '\n' : ' ';
        else if (n.localName === 'rect' && [...n.attributes].some((a) => a.localName === 'hr' && a.value === 't')) raya = true;
        else if (n.localName === 'blip' || n.localName === 'imagedata') { const id = [...n.attributes].find((a) => ['embed', 'id'].includes(a.localName) && rel[a.value])?.value; if (id && /\.(jpe?g|png|webp|gif)$/i.test(rel[id])) g.fotos.push('word/' + rel[id].replace(/^\/?(word\/)?/, '')); }
      }
      for (const l of t.split('\n')) { const s = l.trim(); if (/^[\s.…_-]*$/.test(s) && (s.match(/[.…_-]/g) || []).length >= 6 || /^…{3,}/.test(s)) corte(); else if (/…{4,}/.test(s)) { g.lineas.push(s.replace(/…+/g, '')); corte(); } else if (s) g.lineas.push(s); }
      if (raya) corte();
    }
    corte();
    return { zip: z, grupos: grupos.map((x) => ({ ...x, ...this.textos(x.lineas) })).filter((x) => x.fotos.length || x.tel.length) };
  },
  async foto(z, ruta) { const e = ruta.split('.').pop().toLowerCase(); return new File([await z.file(ruta).async('blob')], ruta.split('/').pop(), { type: e === 'png' ? 'image/png' : e === 'webp' ? 'image/webp' : e === 'gif' ? 'image/gif' : 'image/jpeg' }); },
  // Lee las fotos de un grupo y propone los datos del cliente
  async leer(z, g, aviso = () => {}) {
    const r = { nombre: '', cedula: '', direccion: '', municipio: '', telefono: '', refs: [], notas: g.notas.join('. ').slice(0, 1500), pend: [] };
    const lista = g.tel.slice(), pis = []; let caras = 0;
    for (let i = 0; i < g.fotos.length; i++) {
      const f = await this.foto(z, g.fotos[i]); let a = null;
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
  pinta('Importar documento', `<div id="z"><p>Trae tus clientes de un documento de Google con sus fotos.</p><ol class="mut" style="padding-left:20px"><li>Abrí el documento en la computadora.</li><li>Tocá Archivo → Descargar → Microsoft Word (.docx).</li><li>Elegí aquí ese archivo.</li></ol><button class="sub leer" id="el"><span style="display:flex;gap:8px">${ic('doc')}Elegir documento Word</span><small>Te lo muestra cliente por cliente para que lo revisés</small></button><p class="err" role="alert" style="margin-top:10px"></p></div>`);
  const z = $('#z'), hechos = () => LS.get(clave) || [];
  $('#el').onclick = async (e) => {
    if (NAT) return toast('Abrí la página en Chrome o en la computadora para este paso');
    const b = e.currentTarget, [f] = await elegir({ acepta: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document' }); if (!f) return;
    await ocupado(b, 'Abriendo…', async () => { doc = await Importar.abrir(f); clave = `mt_imp_${f.name}_${doc.grupos.length}`; if (!doc.grupos.length) throw new Error('No encontré clientes en ese documento.'); });
    if (doc?.grupos.length) { i = doc.grupos.findIndex((_, k) => !hechos().includes(k)); if (i < 0) i = doc.grupos.length; mostrar(); }
  };
  // Una sola lectura a la vez; la del siguiente se adelanta mientras se revisa el actual
  let cola = Promise.resolve();
  const pedir = (k) => { const x = { k, aviso: '' }; x.p = cola.then(() => (location.hash === '#/importar' ? Importar.leer(doc.zip, doc.grupos[k], (t) => { x.aviso = t; const s = $('#av'); if (s && +s.dataset.k === k) s.textContent = t; }) : null)); cola = x.p.catch(() => {}); return x; };
  const sig = (k) => { do k++; while (k < doc.grupos.length && hechos().includes(k)); return k; };
  const pasar = (listo) => { if (listo) LS.set(clave, [...new Set([...hechos(), i])]); sucio = false; i = sig(i); scrollTo(0, 0); mostrar(); };
  async function mostrar() {
    const tot = doc.grupos.length, v = ++vuelo;
    if (i >= tot) { Lector.cerrar(); const q = tot - hechos().length; z.innerHTML = `<div class="vac"><p><b>Terminaste este documento.</b></p><p>${hechos().length} de ${tot} listos.${q ? ` ${q} quedaron para después: volvé a elegir el archivo para seguir.` : ''}</p><button class="btn p" id="fin">Ver clientes</button></div>`; $('#fin').onclick = () => { filtro = 'cli'; ir('/'); }; return; }
    const g = doc.grupos[i], act = prox?.k === i ? prox : pedir(i);
    z.innerHTML = `<p class="mut">Cliente ${i + 1} de ${tot}</p><div class="card"><p id="av" data-k="${i}">${esc(act.aviso || 'Leyendo las fotos…')}</p><p class="mut ch" style="white-space:pre-line">${esc(g.lineas.slice(0, 14).join('\n'))}</p></div><button class="btn" id="sa">Saltar por ahora</button>`;
    $('#sa').onclick = () => pasar(false);
    let r = null; try { r = await act.p; } catch (e) { r = null; }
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
