// Lector de capturas: saca los datos de la cédula nicaragüense y de los contactos de WhatsApp.
// Todo se lee dentro del teléfono; las fotos no pasan por ningún otro servicio.
const Lector = {
  // ---------- Cédula ----------
  LETRAS: 'ABCDEFGHJKLMNPQRSTUVWXY',
  // La última letra se calcula con los 13 números: así se sabe si la cédula está bien escrita
  cedulaOk(c) {
    const m = String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '').match(/^(\d{3})(\d{2})(\d{2})(\d{2})(\d{4})([A-Z])$/);
    if (!m || +m[2] < 1 || +m[2] > 31 || +m[3] < 1 || +m[3] > 12) return false;
    return this.LETRAS[Number(m.slice(1, 6).join('')) % 23] === m[6];
  },
  cedulaFmt(c) {
    const s = String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    return /^\d{13}[A-Z]$/.test(s) ? `${s.slice(0, 3)}-${s.slice(3, 9)}-${s.slice(9)}` : String(c || '').trim().toUpperCase();
  },
  titulo(s) {
    return String(s || '').toLowerCase().replace(/(^|[\s(])([a-záéíóúñü])/g, (_, a, b) => a + b.toUpperCase()).trim();
  },
  // Texto → datos sueltos. Solo se da por buena una cédula cuya letra coincide.
  datos(txt) {
    const r = { cedulas: [], candidatas: [], casi: [], mrzA: [], mrzB: [], nacs: [], nombres: [], apellidos: [], dirs: [], mun: '', nac: '', clase: '', puntos: 0 };
    const T = String(txt || '').toUpperCase().replace(/€/g, 'E');
    const L = T.split('\n').map((x) => x.trim()).filter(Boolean);
    for (const m of T.matchAll(/(\d{3})[\s-]*(\d{6})[\s-]*(\d{4})\s?([A-Z])/g)) {
      const c = m.slice(1).join('');
      if (this.cedulaOk(c)) r.cedulas.push(this.cedulaFmt(c));
      else if (+c.slice(3,5)>=1&&+c.slice(3,5)<=31&&+c.slice(5,7)>=1&&+c.slice(5,7)<=12) r.candidatas.push(this.cedulaFmt(c));
    }
    // Casi completa (falta o se confundió la letra): solo cuenta si la fecha de adentro es la de nacimiento
    const nacs = [...T.matchAll(/(\d{2})\s?-\s?(\d{2})\s?-?\s*(\d{4})/g)].map((m) => m[1] + m[2] + m[3].slice(2));
    r.nacs = nacs.slice(0, 1);
    for (const m of T.matchAll(/(\d{3})\D{0,4}(\d{6})\D{0,4}(\d{4})(?!\d{2})/g)) if (nacs.includes(m[2])) { const c = m[1] + m[2] + m[3]; r.casi.push(this.cedulaFmt(c + this.LETRAS[Number(c) % 23])); }
    // Reverso: tres renglones con «<» (la zona que leen las máquinas)
    const z = T.replace(/[ \t]/g, '');
    const a = z.match(/NIC<?(\d{3})(\d{4})([A-Z])\d?</), b = z.match(/(\d{2})(\d{2})(\d{2})\d[MF]\d{6}/);
    for (const m of z.matchAll(/NIC<?(\d{3})(\d{4})([A-Z])/g)) r.mrzA.push([m[1], m[2], m[3]]);
    for (const m of z.matchAll(/(?:^|\n)\D{0,3}(\d{2})(\d{2})(\d{2})\d[MF]\d{4}/g)) r.mrzB.push(m[3] + m[2] + m[1]);
    if (a && b) {
      const c = a[1] + b[3] + b[2] + b[1] + a[2] + a[3];
      if (this.cedulaOk(c)) r.cedulas.push(this.cedulaFmt(c));
    }
    const n = z.match(/(?:^|\n)[^A-Z\n]*([A-ZÑ]{2,}(?:<[A-ZÑ]{2,})*)<<([A-ZÑ]{2,}(?:<[A-ZÑ]{2,})*)<{2,}/);
    if (n && !/IDNIC/.test(n[1])) { r.apellidos.push(this.titulo(n[1].replace(/</g, ' '))); r.nombres.push(this.titulo(n[2].replace(/</g, ' '))); }
    const rev = (z.match(/</g) || []).length > 12 || /RESIDENCIA|DOMICILIO/.test(T);
    // Frente: renglones en mayúsculas; el primero son los nombres y el segundo los apellidos
    const solo = L.map((x) => x.replace(/^[^A-ZÑÁÉÍÓÚ]+|[^A-ZÑÁÉÍÓÚ]+$/g, '').replace(/^([A-ZÑ]\s+)+|(\s+[A-ZÑ])+$/g, ''));
    const orig = String(txt || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const caps = solo.map((x, i) => ({ x, i })).filter(({ x, i }) => /^[A-ZÑÁÉÍÓÚÜ]{3,}( [A-ZÑÁÉÍÓÚÜ]{2,})*$/.test(x) && x.length >= 4 && !this.municipio(x) && (orig[i].match(/[a-z]/g) || []).length < 2 && !/REP[UÚ]|PUBLICA|NICAR|NOMBRE|APEL[LI1]{1,3}DO|FECHA|LUGAR|SEXO|FIRMA|C[EÉ]DULA|IDENTI|RESIDEN|DOMICI|CONSEJO|SUPREM|ELECTORAL|EMISI|EXPIR|DIRECTOR|GENERAL/.test(x));
    const fechas = [...T.matchAll(/(\d{2})\s?-\s?(\d{2})\s?-\s*(\d{4})/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
    const docId = /C[EÉ]DULA\s+(?:DE\s+)?IDENTIDAD|CONSEJO\s+SUPREMO\s+ELECTORAL|REPUBLICA\s+DE\s+NICARAGUA|IDNIC/.test(T);
    const frente = docId || /PUBLICA|NICARAG/.test(T) || fechas.length > 0;
    if (frente && !rev) {
      const iF = L.findIndex((x) => /\d{2}\s?-\s?\d{2}\s?-\s*\d{4}/.test(x) && !/\d{3}\s?-\s?\d{6}/.test(x));
      const antes = caps.filter((c) => iF < 0 || c.i < iF);
      const dos = antes.filter((c) => c.x.replace(/ /g, '').length >= 4).slice(-2);
      // El diseño viejo trae rótulos: manda lo que está debajo de «Nombres» y «Apellidos»
      const bajo = (re) => { const i = L.findIndex((x) => re.test(x)); return i < 0 ? '' : (caps.find((c) => c.i > i && c.i <= i + 2 && c.x.length >= 5) || {}).x || ''; };
      const enLinea = re => { const m=L.map(x=>x.match(re)).find(Boolean);return m&&/^[A-ZÑÁÉÍÓÚÜ]+(?: [A-ZÑÁÉÍÓÚÜ]+)*$/.test(m[1].trim())?m[1].trim():''; };
      const bn = enLinea(/^NOMBRES?\s*[:.-]\s*(.+)$/)||bajo(/NOMBRES?/), ba = enLinea(/^APELLIDOS?\s*[:.-]\s*(.+)$/)||bajo(/^\W*A?PEL[LIÍ1]{1,3}DO|PELLIDO/);
      if (bn && ba && bn !== ba) { r.nombres.push(this.titulo(bn), this.titulo(bn)); r.apellidos.push(this.titulo(ba), this.titulo(ba)); }
      else if (dos.length === 2) { r.nombres.push(this.titulo(dos[0].x)); r.apellidos.push(this.titulo(dos[1].x)); }
    }
    if (rev) {
      const d = [], iD = docId || /NICARAG|IDENTIDAD/.test(T) ? L.findIndex((x) => /DOMICIL/.test(x)) : -1;
      for (const x of L.slice(iD + 1)) {
        if (/</.test(x) || /^[^A-Z]*[0-9A-F]{7,9}[^A-Z]*$/.test(x)) break;
        if (d.length && /MUNICIP|DEPARTAM/.test(x)) break;
        const y = (orig[L.indexOf(x)] || x).replace(/€/g, 'E').split(/\s+/).filter((w) => !/[a-zñáéíóú]/.test(w)).join(' ').toUpperCase().replace(/^[^A-ZÑÁÉÍÓÚ0-9]+/, '').replace(/[^A-ZÑÁÉÍÓÚ0-9.)]+$/, '');
        if (!/[A-ZÑÁÉÍÓÚ]{4,}/.test(y) || y.length < 6) continue;
        if (/REPUBLICA|NICARAG|IDENTIDAD|SUPREMO|RESIDEN|MUNICIP|DOMICIL|MENSAJE|REENVIAD|AYER|TALLER (?:EL |DE CEL)?LEON|FALTO|MANDO/.test(y)) continue;
        if ((y.match(/[^A-ZÑÁÉÍÓÚ0-9 .,½/()#-]/g) || []).length > 2) continue;
        const o = orig[L.indexOf(x)] || ''; if ((o.match(/[a-z]/g) || []).length > 3) continue;
        const mu = this.municipio(y, true);
        if (mu && d.length) { r.mun = mu; break; }
        d.push(y.replace(/(^|\s)(?:Y|%|V|Z|1\/2|YA|14)\s?C\b/g, '$1½ C').replace(/(\d)%/g, '$1½').replace(/\b[S5][O0]\s?VRS/g, '50 VRS').replace(/\$\.?/g, 'S.').replace(/(VRS\.?\s+(?:AL\s+)?)5\.?$/, '$1S.').replace(/^(?!\d+\s+[CV]\s)([0-9A-Z]\s+)+(?=[A-Z]{2})/, '').replace(/(\s+\d)$/, ''));
      }
      if (d.length) {
        if (d.length) r.dirs.push(d.slice(0, 4).join(' ').replace(/\s+/g, ' '));
      }
      if (!r.mun) for (const x of solo) { const m = this.municipio(x); if (m) r.mun = m; }
    }
    if (/CONTRATO DE|ARRENDATARIO|ALQUILER DE VEH|VEH[IÍ]CULO ALQUILADO|DEL TIEMPO ACORDADO|SELLO DE TALLER/.test(T)) r.clase = 'contrato';
    else if (rev && ((/DOMICIL/.test(T) && /MUNICIP|DEPARTAM/.test(T)) || r.cedulas.length || r.candidatas.length || n || /IDNIC/.test(z) || (z.match(/</g) || []).length > 20)) r.clase = 'cedula_reverso';
    else if (r.cedulas.length || docId || (r.candidatas.length && /NICARAG|C[EÉ]DULA|IDENTIDAD|FECHA|NOMBRES/.test(T)) || (/PUBLICA DE NIC|DE NICARAG/.test(T)) || (fechas.length >= 2 && caps.length >= 2)) r.clase = 'cedula_frente';
    if (r.clase === 'contrato') { r.nombres = []; r.apellidos = []; r.dirs = []; r.mun = ''; }
    r.nac = fechas[0] || '';
    r.puntos = r.cedulas.length * 6 + (r.clase&&r.candidatas.length ? 3:0) + r.nombres.length * 3 + r.dirs.length * 3 + (r.clase ? 4 : 0);
    return r;
  },
  MUN: 'Jinotega,San Rafael del Norte,San Sebastián de Yalí,La Concordia,Santa María de Pantasma,El Cuá,San José de Bocay,Wiwilí,Matagalpa,Sébaco,Ciudad Darío,San Isidro,Terrabona,San Ramón,Esquipulas,Muy Muy,San Dionisio,Matiguás,Río Blanco,Rancho Grande,El Tuma La Dalia,Estelí,Condega,Pueblo Nuevo,La Trinidad,San Nicolás,San Juan de Limay,Managua,Tipitapa,Ciudad Sandino,Ticuantepe,Mateare,El Crucero,San Rafael del Sur,Masaya,Nindirí,Masatepe,Granada,Nandaime,Diriomo,León,La Paz Centro,Nagarote,Telica,El Sauce,Chinandega,El Viejo,Corinto,Chichigalpa,Somotillo,Boaco,Camoapa,Juigalpa,Acoyapa,Santo Tomás,Rivas,San Juan del Sur,Carazo,Jinotepe,Diriamba,San Marcos,Ocotal,Jalapa,Quilalí,Somoto,San Carlos,Bluefields,Nueva Guinea,El Rama,Puerto Cabezas,Siuna'.split(','),
  municipio(x, aprox) {
    const p = (s) => s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z]/g, '');
    const k = p(x); return k.length < 4 ? '' : (this.MUN.find((m) => p(m) === k) || (aprox && k.length >= 6 && this.MUN.find((m) => p(m).endsWith(k) && p(m).length - k.length <= 2)) || '');
  },
  // ---------- Lista de contactos compartida por WhatsApp ----------
  contactos(txt) {
    const L=String(txt||'').split('\n').map(x=>x.trim()).filter(Boolean), out=[];
    let nombre='';
    const limpio=x=>String(x||'').replace(/^[\s:;|,.-]+|[\s:;|,.-]+$/g,'').trim();
    const etiqueta=x=>/informaci[oó]n de (los|contacto)|^contactos?$|^referencias?$|^referencia\s*\d*$|^.{0,2}[oó]vil$|^\W*m[oó]vil$|^\s*tel[eé]fono\s*:?$|^\d{1,2}:\d{2}|mensaje|ver todos|^.{0,4}celular$|^\W*(casa|trabajo)$/i.test(x);
    const nombreValido=x=>{x=limpio(x).replace(/^(?:referencia\s*\d*|tel[eé]fono|celular|m[oó]vil|whatsapp)\s*:?\s*/i,'');return !etiqueta(x)&&(x.match(/[A-Za-zÁÉÍÓÚÑáéíóúñ]/g)||[]).length>=3&&!/\d{2,}/.test(x)?x.slice(0,60):'';};
    for(const x of L){
      // El número debe ser independiente; nunca tomar un fragmento de cédula, ni inventar dígitos.
      const patron=/(?<![\d-])(?:\+?\s*505[\s-]*)?([25786]\d{3})[\s-]?(\d{4})(?![\d-])/g;
      const ms=[...x.matchAll(patron)];
      if(ms.length){
        for(let i=0;i<ms.length;i++){
          const m=ms[i],izq=x.slice(i?ms[i-1].index+ms[i-1][0].length:0,m.index),der=x.slice(m.index+m[0].length,ms[i+1]?.index??x.length);
          if(/\b(?:c[eé]dula|identidad|chasis|motor|placa)\b/i.test(x))continue;
          const nom=nombreValido(izq)||(!i?nombre:'')||(ms.length===1?nombreValido(der):'');
          out.push({nombre:nom,telefono:m[1]+m[2]});
        }
        nombre='';continue;
      }
      if(etiqueta(x))continue;const n=nombreValido(x);if(n)nombre=n;
    }
    const porTel=new Map();for(const c of out){const previo=porTel.get(c.telefono);if(!previo||(!previo.nombre&&c.nombre))porTel.set(c.telefono,c);}
    return [...porTel.values()];
  },
  async leerReferencias(file,aviso=()=>{}){
    const cv=await this.abrir(file);let base=cv;if(this.oscura(cv)){base=this.lienzo(cv.width,cv.height);const x=base.getContext('2d');x.filter='invert(1) grayscale(1)';x.drawImage(cv,0,0);}
    const g=this.girar(base,0,Math.max(1,Math.min(2,2400/Math.max(base.width,base.height))));
    const result=new Map();for(const psm of [11,6,3]){aviso('Leyendo contactos…');for(const c of this.contactos(await this.leer(g,psm))){const prev=result.get(c.telefono);if(!prev||(!prev.nombre&&c.nombre))result.set(c.telefono,c);}}
    return [...result.values()];
  },
  circulacionTexto(t){
    const q=Circulacion.texto(t), d=q.datos;
    return (q.encabezado&&q.puntos>=3&&(d.placa||d.marca||d.chasis))||(d.placa&&(d.marca||d.chasis)&&q.puntos>=7)?q:null;
  },
  async esRetrato(file){
    // FaceDetector local solo distingue una foto con un rostro, no reconoce ni identifica personas.
    // Si el dispositivo no lo admite, la imagen queda sin clasificar para que el usuario elija.
    if(typeof FaceDetector!=='function')return false;
    try{const cv=await this.abrir(file),d=new FaceDetector({maxDetectedFaces:2,fastMode:true}),fs=await d.detect(cv);if(fs.length!==1)return false;const b=fs[0].boundingBox;return b.width>=cv.width*.18&&b.height>=cv.height*.18;}catch{return false;}
  },
  // La circulación verde encima de un contrato u otro papel: manda la tarjeta, no lo que hay detrás
  async circulacionVerde(cv,file,aviso=()=>{}){
    const t=this.tarjeta(cv,'verde');if(!t)return null;
    aviso('Buscando circulación…');
    for(const g of [0,180]){const q=Circulacion.texto(await this.leer(this.girar(this.parejo(this.canal(t,2)),g),11));if(q.puntos>=5||q.encabezado&&q.puntos>=3){const v=await Circulacion.leer(file,aviso);return {clase:'circulacion',datos:v.datos,dudas:v.dudas};}}
    return null;
  },
  async leerVehiculoRapido(file,aviso=()=>{}){
    const cv=await this.abrir(file), escala=Math.max(1,Math.min(2,2200/Math.max(cv.width,cv.height)));
    let q=null;const v0=await this.circulacionVerde(cv,file,aviso);if(v0)return v0;
    for(const g of [0,90,270,180]){aviso('Buscando circulación…');const t=await this.leer(this.girar(cv,g,escala),11);q=this.circulacionTexto(t);if(q)break;}
    if(!q)return null;
    const r=await Circulacion.leer(file,aviso);return {clase:'circulacion',datos:r.datos,dudas:r.dudas};
  },

  // ---------- Imagen ----------
  worker: null,
  cargar() {
    if (!this.worker) {
      this.worker = (async () => {
        if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/tesseract.min.js'; s.onload = ok; s.onerror = () => no(new Error('No se pudo cargar el lector.')); document.head.appendChild(s); });
        const b = new URL('lib/', location.href).href;
        return Tesseract.createWorker('spa', 1, { workerPath: b + 'worker.min.js', corePath: b + 'tesseract-core-simd-lstm.wasm.js', langPath: b, gzip: true, workerBlobURL: false });
      })().catch((e) => { this.worker = null; throw e; });
    }
    return this.worker;
  },
  async leer(cv, psm) {
    const w = await this.cargar();
    await w.setParameters({ tessedit_pageseg_mode: String(psm) });
    return ((await w.recognize(cv)).data || {}).text || '';
  },
  lienzo(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; },
  gris(cv) {
    const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data, g = new Uint8ClampedArray(cv.width * cv.height);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    return g;
  },
  // En una captura de WhatsApp oscuro, encuentra el cuadro de la foto
  recorte(cv) {
    const { width: W, height: H } = cv, g = this.gris(cv), S = 12, cw = Math.floor(W / S), ch = Math.floor(H / S), m = new Uint8Array(cw * ch);
    let luz = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      let s = 0; for (let j = 0; j < S; j += 3) for (let i = 0; i < S; i += 3) s += g[(y * S + j) * W + x * S + i];
      if (s / 16 > 62) { m[y * cw + x] = 1; luz++; }
    }
    if (luz / m.length > 0.6) return null; // no es una captura oscura
    let mejor = null;
    for (let k = 0; k < m.length; k++) if (m[k] === 1) {
      const p = [k]; m[k] = 2; let x0 = cw, x1 = 0, y0 = ch, y1 = 0, n = 0;
      while (p.length) {
        const q = p.pop(), x = q % cw, y = (q / cw) | 0; n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const [i, j] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (i >= 0 && j >= 0 && i < cw && j < ch && m[j * cw + i] === 1) { m[j * cw + i] = 2; p.push(j * cw + i); }
      }
      if (!mejor || n > mejor.n) mejor = { n, x0, x1, y0, y1 };
    }
    if (!mejor || mejor.n < m.length * 0.04) return null;
    const x = mejor.x0 * S, y = mejor.y0 * S, w = (mejor.x1 - mejor.x0 + 1) * S, h = (mejor.y1 - mejor.y0 + 1) * S;
    return w < 200 || h < 200 ? null : { x, y, w: Math.min(w, W - x), h: Math.min(h, H - y) };
  },
  girar(cv, grados, esc = 1) {
    const r = grados * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
    const o = this.lienzo((cv.width * c + cv.height * s) * esc, (cv.width * s + cv.height * c) * esc), x = o.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#ccc'; x.fillRect(0, 0, o.width, o.height);
    x.imageSmoothingQuality = 'high';
    x.translate(o.width / 2, o.height / 2); x.rotate(r); x.scale(esc, esc); x.drawImage(cv, -cv.width / 2, -cv.height / 2);
    return o;
  },
  // Un solo color de la foto: en el azul casi desaparece el sello que tapa letras en la circulación
  canal(cv, n) {
    const o = this.lienzo(cv.width, cv.height), x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0);
    const im = x.getImageData(0, 0, o.width, o.height), d = im.data; for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = d[i + n]; x.putImageData(im, 0, 0); return o;
  },
  // Busca la tarjeta (cédula celeste o circulación verde) dentro de la foto y la devuelve derecha y grande
  tarjeta(cv, color) {
    const E = Math.min(1, 420 / Math.max(cv.width, cv.height)), p = this.lienzo(cv.width * E, cv.height * E), W = p.width, H = p.height, px = p.getContext('2d', { willReadFrequently: true });
    px.drawImage(cv, 0, 0, W, H);
    const d = px.getImageData(0, 0, W, H).data; let m = new Uint8Array(W * H);
    for (let k = 0; k < m.length; k++) {
      const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2];
      m[k] = color === 'verde' ? +(g > r + 22 && g > b + 6 && g > 70) : +(b > r + 22 && g > r + 8 && b + g > 260);
    }
    // Une las letras y los adornos con el fondo de la tarjeta, sin crecer hacia afuera
    const pasar = (o, v, R) => { let s = o; for (const paso of [1, W]) { const q = new Uint8Array(s.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let z = !v; for (let t = -R; t <= R; t++) { const i = paso === 1 ? x + t : x, j = paso === 1 ? y : y + t; if (i >= 0 && j >= 0 && i < W && j < H && !!s[j * W + i] === v) { z = v; break; } } q[y * W + x] = +z; } s = q; } return s; };
    m = pasar(pasar(pasar(pasar(m, true, 4), false, 4), false, 2), true, 2);
    let mejor = null;
    for (let k = 0; k < m.length; k++) if (m[k] === 1) {
      const pila = [k], pts = []; m[k] = 2;
      while (pila.length) { const q = pila.pop(), x = q % W, y = (q / W) | 0; pts.push(q); if (x > 0 && m[q - 1] === 1) { m[q - 1] = 2; pila.push(q - 1); } if (x < W - 1 && m[q + 1] === 1) { m[q + 1] = 2; pila.push(q + 1); } if (y > 0 && m[q - W] === 1) { m[q - W] = 2; pila.push(q - W); } if (y < H - 1 && m[q + W] === 1) { m[q + W] = 2; pila.push(q + W); } }
      if (!mejor || pts.length > mejor.length) mejor = pts;
    }
    if (!mejor || mejor.length < W * H * 0.03) return null;
    // El giro con el que la tarjeta cabe en el cuadro más pequeño
    let caja = null;
    for (let a = -45; a < 45; a++) {
      const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const q of mejor) { const x = q % W, y = (q / W) | 0, u = x * c + y * s, v = y * c - x * s; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (!caja || w * h < caja.w * caja.h) caja = { a, w, h, u: (x0 + x1) / 2, v: (y0 + y1) / 2, c, s };
    }
    const largo = Math.max(caja.w, caja.h), corto = Math.min(caja.w, caja.h);
    if (mejor.length / (caja.w * caja.h) < 0.6 || largo / corto < 1.2 || largo / corto > 2.1) return null;
    const cx = (caja.u * caja.c - caja.v * caja.s) / E, cy = (caja.u * caja.s + caja.v * caja.c) / E, w = caja.w / E * 1.05, h = caja.h / E * 1.05, k = Math.min(3, 1700 / Math.max(w, h));
    let o = this.lienzo(w * k, h * k); const x = o.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.translate(o.width / 2, o.height / 2); x.scale(k, k); x.rotate(-caja.a * Math.PI / 180); x.drawImage(cv, -cx, -cy);
    if (o.height > o.width) o = this.girar(o, 90);
    return o;
  },
  // Quita sombras y brillos: cada punto se compara con la luz que hay a su alrededor
  parejo(cv) {
    const { width: W, height: H } = cv, g = this.gris(cv), F = 8, sw = Math.ceil(W / F), sh = Math.ceil(H / F);
    let s = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      let t = 0, n = 0; for (let j = y * F; j < Math.min(H, y * F + F); j += 2) for (let i = x * F; i < Math.min(W, x * F + F); i += 2) { t += g[j * W + i]; n++; }
      s[y * sw + x] = t / n;
    }
    const R = 5;
    for (let v = 0; v < 2; v++) for (const hor of [1, 0]) {
      const o = new Float32Array(s.length);
      for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
        let t = 0, n = 0;
        for (let k = -R; k <= R; k++) { const i = hor ? x + k : x, j = hor ? y : y + k; if (i >= 0 && j >= 0 && i < sw && j < sh) { t += s[j * sw + i]; n++; } }
        o[y * sw + x] = t / n;
      }
      s = o;
    }
    const o = this.lienzo(W, H), x = o.getContext('2d'), im = x.createImageData(W, H);
    for (let y = 0, k = 0; y < H; y++) for (let i = 0; i < W; i++, k++) {
      const v = g[k] / Math.max(1, s[((y / F) | 0) * sw + ((i / F) | 0)]) * 200, p = k * 4;
      im.data[p] = im.data[p + 1] = im.data[p + 2] = v; im.data[p + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return o;
  },
  oscura(cv) { const g = this.gris(cv); let s = 0, n = 0; for (let i = 0; i < g.length; i += 97) { s += g[i]; n++; } return s / n < 75; },
  datosURL(file) {
    return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error('No se pudo leer el archivo.'));r.onabort=()=>no(new Error('Se canceló la lectura.'));r.readAsDataURL(file);});
  },
  async abrir(file) {
    if(!file||!file.size)throw new Error('El archivo está vacío.');
    const cargar=u=>new Promise((ok,no)=>{const i=new Image(),timer=setTimeout(()=>{i.onload=i.onerror=null;no(new Error('La imagen tardó demasiado en abrir.'));},15000);i.onload=()=>{clearTimeout(timer);ok(i);};i.onerror=()=>{clearTimeout(timer);no(new Error('No se pudo abrir la imagen.'));};i.src=u;});
    let im;
    // Copias en memoria y una segunda vía compatible con WebView de Android.
    const u=URL.createObjectURL(file);
    try{try{im=await cargar(u);}catch{im=await cargar(await this.datosURL(file));}
      if(!im.naturalWidth||!im.naturalHeight)throw new Error('La imagen no tiene dimensiones válidas.');
      const k=Math.min(1,2600/Math.max(im.naturalWidth,im.naturalHeight)),c=this.lienzo(im.naturalWidth*k,im.naturalHeight*k);
      c.getContext('2d',{willReadFrequently:true}).drawImage(im,0,0,c.width,c.height);return c;
    }finally{URL.revokeObjectURL(u);}
  },
  miniaturas: new WeakMap(),
  miniatura(file) {
    if(!this.miniaturas.has(file)){
      const p=this.abrir(file).then(cv=>{const k=Math.min(1,720/Math.max(cv.width,cv.height)),o=this.lienzo(cv.width*k,cv.height*k);o.getContext('2d').drawImage(cv,0,0,o.width,o.height);return o.toDataURL('image/jpeg',.86);}).catch(e=>{this.miniaturas.delete(file);throw e;});
      this.miniaturas.set(file,p);
    }return this.miniaturas.get(file);
  },
  // Junta lo leído en el frente y en el reverso; el número solo sale si cuadra
  unir(ps) {
    const t = (k) => ps.filter(Boolean).flatMap((p) => p[k]), c = this.mejor(t('cedulas')); if (c) return c;
    for (const [x, y, l] of t('mrzA')) for (const f of t('fechas')) if (this.cedulaOk(x + f + y + l)) return this.cedulaFmt(x + f + y + l);
    return ''; // A letter that was not read is not supplied automatically.
  },
  mejor(a) { // el valor que más se repite; si empatan, el más largo
    const n = new Map(); a.filter(Boolean).forEach((x) => n.set(x, (n.get(x) || 0) + 1));
    return [...n].sort((x, y) => y[1] - x[1] || y[0].length - x[0].length)[0]?.[0] || '';
  },
  // Lee una foto o captura y dice qué es y qué datos trae
  async analizar(file,aviso=()=>{},forzada='') {
    const cv=await this.abrir(file), rec=this.recorte(cv);
    let foto=cv;
    if(rec){foto=this.lienzo(rec.w,rec.h);foto.getContext('2d',{willReadFrequently:true}).drawImage(cv,rec.x,rec.y,rec.w,rec.h,0,0,rec.w,rec.h);}
    const fullScale=Math.max(1,Math.min(2,2400/Math.max(cv.width,cv.height)));
    const cropScale=Math.max(1,Math.min(3,2400/Math.max(foto.width,foto.height)));
    const rs=[];
    let mejor=null, dirTarjeta='';
    const registrar=(t,base,ang,esc)=>{
      const r=this.datos(t); const item={r,t,base,ang,esc};
      if(r.clase||forzada)rs.push(item);
      // Documento confirmado gana a una cadena de nombres sueltos. El texto de contrato nunca sirve para una cédula.
      if((r.clase&&r.clase!=='contrato'||forzada)&&(!mejor||r.puntos>mejor.r.puntos))mejor=item;
      return item;
    };
    const lectura=async(base,ang,esc,psm,normalizar=false)=>{
      aviso('Leyendo documento…');const g=this.girar(base,ang,esc),t=await this.leer(normalizar?this.parejo(g):g,psm);return registrar(t,base,ang,esc);
    };
    if(!forzada){const v=await this.circulacionVerde(cv,file,aviso);if(v)return v;}
    // Cédula tomada de lejos o inclinada: se lee la tarjeta ya recortada y derecha
    const tj=this.tarjeta(cv,'azul');
    if(tj){
      for(const g of [0,180]){await lectura(tj,g,1,11);await lectura(tj,g,1,6);if(mejor?.r.puntos>=7)break;}
      if(mejor&&mejor.r.puntos<7){rs.length=0;mejor=null;}
      // Reverso nuevo: la dirección se lee aparte, sin el código QR de al lado
      if(mejor?.r.clase==='cedula_reverso'){
        const b=mejor.ang?this.girar(tj,mejor.ang):tj, z=this.lienzo(b.width*.78,b.height*.43);
        z.getContext('2d',{willReadFrequently:true}).drawImage(b,-b.width*.22,-b.height*.02);
        const votos=[];
        for(const [c,psm] of [[z,6],[z,11],[this.parejo(z),6]]){const t=await this.leer(c,psm),q=this.datos((/DOMICIL/i.test(t)?'':'DOMICILIO\n')+t);if(q.dirs[0]&&q.mun)votos.push(q.dirs[0]);}
        dirTarjeta=this.mejor(votos);
      }
    }
    const primero=mejor?null:await lectura(cv,0,fullScale,11);
    if(primero){
    if(!forzada && primero.r.clase==='contrato')return {clase:'contrato',foto:file};
    if(!forzada && this.circulacionTexto(primero.t)&&!primero.r.cedulas.length){const v=await Circulacion.leer(file,aviso);return {clase:'circulacion',datos:v.datos,dudas:v.dudas};}
    // Priorizar una cédula real frente a números aislados. Se mantiene la lectura a color del original.
    let base=cv;
    if(this.oscura(cv)){base=this.lienzo(cv.width,cv.height);const x=base.getContext('2d');x.filter='invert(1) grayscale(1)';x.drawImage(cv,0,0);}
    const segundo=await lectura(base,0,fullScale,6);
    if(!forzada && ![primero,segundo].some(x=>x.r.clase&&x.r.clase!=='contrato')){
      const tel=[...this.contactos(primero.t),...this.contactos(segundo.t)];
      const map=new Map();for(const c of tel){const prev=map.get(c.telefono);if(!prev||(!prev.nombre&&c.nombre))map.set(c.telefono,c);}
      if(map.size>=2||map.size&&/informaci[oó]n de (los )?contactos|referencias?|contacto compartido/i.test(primero.t+' '+segundo.t)){
        return {clase:'contactos',contactos:[...map.values()]};
      }
      if(segundo.r.clase==='contrato')return {clase:'contrato',foto:file};
    }
    if(!forzada && this.circulacionTexto(segundo.t)&&!segundo.r.cedulas.length&&segundo.r.clase!=='contrato'){const v=await Circulacion.leer(file,aviso);return {clase:'circulacion',datos:v.datos,dudas:v.dudas};}
    if(!forzada&&!mejor&&rec){
      const r=await lectura(foto,0,cropScale,11);
      if(r.r.clase==='contrato')return {clase:'contrato',foto:file};
      if(this.circulacionTexto(r.t)&&!r.r.cedulas.length){const v=await Circulacion.leer(file,aviso);return {clase:'circulacion',datos:v.datos,dudas:v.dudas};}
    }
    if(!mejor||mejor.r.puntos<7||forzada){
      for(const g of [0,-90,90,180]){
        const r=await lectura(foto,g,cropScale,11,true);
        if(!forzada&&r.r.clase==='contrato'&&!mejor)return {clase:'contrato',foto:file};
        if(!forzada&&this.circulacionTexto(r.t)&&!r.r.cedulas.length&&r.r.clase!=='contrato'){const v=await Circulacion.leer(file,aviso);return {clase:'circulacion',datos:v.datos,dudas:v.dudas};}
        if(mejor?.r.puntos>=10)break;
      }
    }
    // If a dark screenshot's crop missed the card, try the complete original at a second orientation.
    if(!mejor && rec){
      for(const g of [-90,90,180]){
        const r=await lectura(cv,g,fullScale,11,true);
        if(!forzada&&r.r.clase==='contrato'&&!mejor)return {clase:'contrato',foto:file};
        if(!forzada&&this.circulacionTexto(r.t)&&!r.r.cedulas.length){const v=await Circulacion.leer(file,aviso);return {clase:'circulacion',datos:v.datos,dudas:v.dudas};}
        if(mejor?.r.puntos>=7)break;
      }
    }
    }
    if(!mejor)return {clase:'',foto:file};
    const clase=forzada||mejor.r.clase;
    // Read further using the strongest view. A card selected manually can still remain unreadable.
    const bb=mejor.base, gg=mejor.ang, ee=mejor.esc;
    for(const [d,psm,contraste] of [[0,3,false],[0,6,true],[4,11,true],[-4,11,true],[0,11,false]]){
      const mismo=rs.filter(x=>x.r.clase===clase), tiene=mismo.some(x=>x.r.cedulas.length), nombre=mismo.some(x=>x.r.nombres.length&&x.r.apellidos.length), dir=mismo.some(x=>x.r.dirs.length);
      if(tiene&&(clase==='cedula_frente'?nombre:dir)&&mismo.length>=2)break;
      await lectura(bb,gg+d,ee,psm,contraste);
    }
    const validos=rs.filter(x=>x.r.clase===clase).map(x=>x.r);
    const todos=k=>validos.flatMap(r=>r[k]||[]);
    const nom=this.mejor(todos('nombres')),ape=this.mejor(todos('apellidos'));
    const cuenta=new Map();
    todos('dirs').forEach(d=>new Set(d.split(/[^A-ZÑÁÉÍÓÚ]+/).filter(w=>w.length>3)).forEach(w=>cuenta.set(w,(cuenta.get(w)||0)+1)));
    const valor=d=>d.split(/[^A-ZÑÁÉÍÓÚ]+/).filter(w=>w.length>3).reduce((s,w)=>s+(cuenta.get(w)>1?2:-1),0)+(/½|BO|BARRIO|BO./.test(d)?1:0);
    const pistas={cedulas:todos('cedulas'),casi:todos('casi'),mrzA:todos('mrzA'),fechas:[...todos('mrzB'),...todos('nacs')]};
    const dir=dirTarjeta||todos('dirs').sort((a,b)=>valor(b)-valor(a)||a.length-b.length)[0]||'';
    const candidatas=[...new Set(todos('candidatas'))], candidato=candidatas.length===1&&todos('candidatas').filter(x=>x===candidatas[0]).length>=2?candidatas[0]:'';
    // Keep the selected image; processing/cropping is just for OCR.
    return {clase,foto:file,cedula:this.unir([pistas]),candidato,pistas,nombre:[nom,ape].filter(Boolean).join(' '),direccion:dir,municipio:this.mejor(todos('mun'))};
  },
  async cerrar() { const w = this.worker; this.worker = null; if (w) try { (await w).terminate(); } catch (e) { /* nada */ } },
};

