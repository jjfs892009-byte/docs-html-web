// Lectura local de tarjetas de circulación. No se envían al lector datos de terceros.
const Circulacion = (() => {
  const campos = {
    color: 'Color', anio: 'Año', chasis: 'Chasis / VIN', motor: 'Número de motor',
    cilindraje: 'Cilindraje', clase: 'Clase de vehículo', numero: 'Número de circulación'
  };
  const limpiar = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[|]/g, ' ').replace(/\r/g, '');
  // Rótulos impresos. El texto de propietario, cédula y domicilio nunca se toma como dato del vehículo.
  const etiquetas = [
    ['placa', 'PLACA(?:S)?(?:[ \\t]+(?:N[Oº°.]|NUMERO|NRO)\\.?)?'],
    ['marca', 'MARCA'], ['modelo', 'MODELO(?:[ \\t]+DE[ \\t]+VEHICULO)?'],
    ['color', 'COLOR(?:ES)?'], ['anio', 'A(?:N|Ñ)O(?:[ \\t]+(?:DE[ \\t]+)?(?:FABRICACION|MODELO))?'],
    ['chasis', '(?:NUMERO[ \\t]+(?:DE[ \\t]+)?|NO\\.?[ \\t]+(?:DE[ \\t]+)?|NRO\\.?[ \\t]+)?(?:CHASI[SZ]|VIN|SERIE[ \\t]+DE[ \\t]+CHASIS)(?:[ \\t]+(?:N[Oº°.]|NUMERO)\\.?)?'],
    ['motor', '(?:NUMERO[ \\t]+(?:DE[ \\t]+)?|NO\\.?[ \\t]+(?:DE[ \\t]+)?|NRO\\.?[ \\t]+)?MOTOR(?:[ \\t]+(?:N[Oº°.]|NUMERO)\\.?)?'],
    ['cilindraje', 'CILINDRAJE|CILINDRADA|CILINDROS'],
    ['clase', 'CLASE(?:[ \\t]+(?:DE[ \\t]+)?VEHICULO)?|TIPO(?:[ \\t]+DE[ \\t]+VEHICULO)'],
    ['numero', '(?:N(?:UMERO|O\\.?|RO\\.?)|N[º°])[ \\t]+(?:DE[ \\t]+)?(?:TARJETA[ \\t]+DE[ \\t]+)?CIRCULACION'],
    ['ignorar', 'PROPIETARIO|APELLIDOS?|NOMBRES?|CEDULA|DOMICILIO|DIRECCION|MUNICIPIO|DEPARTAMENTO|FECHA(?:[ \\t]+DE[ \\t]+(?:EMISION|EXPIRACION|VENCIMIENTO))?|EMISION|VENCIMIENTO|COMBUSTIBLE|CAPACIDAD|SERVICIO|USO|PESO|POLICIA[ \\t]+NACIONAL|REPUBLICA[ \\t]+DE[ \\t]+NICARAGUA|LICENCIA[ \\t]+DE[ \\t]+CIRCULACION|TARJETA[ \\t]+DE[ \\t]+CIRCULACION|CIRCULACION[ \\t]+VEHICULAR']
  ];
  const patron = new RegExp('(?:^|[ \\t:;])(' + etiquetas.map(([,p]) => '(?:'+p+')').join('|') + ')(?=[:. \\t/=-]|$)', 'g');
  const clave = s => etiquetas.find(([,p]) => new RegExp('^(?:'+p+')$').test(s))?.[0];
  const esEtiqueta = s => etiquetas.some(([,p]) => new RegExp('^(?:'+p+')(?:[ \\t:.-]|$)').test(s));
  const MARCAS='YAMAHA,HONDA,SUZUKI,BAJAJ,GENESIS,SERPENTO,HERO,KTM,KAWASAKI,TVS,YUMBO,FREEDOM,AKT,LONCIN,HAOJUE,RAYBAR,DAYUN,LIFAN,KEEWAY,BENELLI,VENTO,ITALIKA,APACHE,PULSAR,DUCATI,VESPA,PIAGGIO,TOYOTA,NISSAN,HYUNDAI,KIA,MITSUBISHI,ISUZU,FORD,CHEVROLET,MAZDA,SUBARU,VOLKSWAGEN,JEEP,DAIHATSU,GEELY,CHERY,GREAT WALL'.split(',');
  const COLORES='AZUL,ROJO,NEGRO,BLANCO,GRIS,VERDE,AMARILLO,PLATEADO,PLATA,NARANJA,ANARANJADO,CAFE,BEIGE,DORADO,CELESTE,VINO,MORADO,ROSADO,METALICO,MATE,OSCURO,CLARO,PERLA,CON,Y'.split(',');
  const dist=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(q[j-1]+1,p[j]+1,p[j-1]+(a[i-1]!==b[j-1]));p=q;}return p[b.length];};
  // Palabra conocida aunque el sello tape la primera letra
  const conocida=(w,lista)=>{if(lista.includes(w))return w;if(w.length<4)return '';const a=lista.filter(x=>x.length>=4&&dist(w,x)<=1);return a.length===1?a[0]:'';};
  function color(s){
    const w=s.replace(/[^A-Z ]/g,' ').split(/\s+/).filter(Boolean),out=[];
    for(const x of w){let c=conocida(x,COLORES);if(!c&&x.length>=2&&x.length<=5&&!out.length){const a=COLORES.filter(y=>y.endsWith(x)&&y.length-x.length<=2);if(a.length===1)c=a[0];}if(c&&!out.includes(c))out.push(c);}
    const r=out.join(' ').replace(/^(?:CON|Y)\b\s*|\s*\b(?:CON|Y)$/g,'');return /^(?:METALICO|MATE|OSCURO|CLARO|PERLA)?$/.test(r)?'':r;
  }
  function validar(k, s) {
    s=String(s||'').replace(/^[\s:;.=#-]+|[\s:;.=#-]+$/g,'').replace(/\s+/g,' ').trim();
    if(!s || s.length>90 || /REPUBLICA|NICARAGUA|POLICIA|PROPIETARIO|CEDULA|DOMICILIO|CONTRATO/.test(s))return '';
    if(k==='placa'){s=s.replace(/^J\s?[1L!](?=\s)/,'JI');const m=s.match(/^([A-Z]{1,3})[ -]?(\d{3,7})$/); return m ? m[1].replace(/^JL$/,'JI')+' '+m[2] : '';}
    if(k==='anio'){const m=s.match(/^(19\d{2}|20\d{2})$/);return m && +m[1]<=new Date().getFullYear()+2 ? m[1]:'';}
    if(k==='chasis'||k==='motor'||k==='numero'){const v=s.replace(/\s/g,'');return /^[A-Z0-9-]{4,35}$/.test(v)&&/\d/.test(v)&&(k!=='chasis'||v.length>=8)&&(k!=='motor'||v.length>=5)?v:'';}
    if(k==='cilindraje'){const m=s.match(/^(\d{2,5})(?:\s*(?:CC|CM3|CM³))?$/);return m ? m[1]+' cc':'';}
    if(k==='marca')return /^[A-Z][A-Z0-9 .-]{1,34}$/.test(s)?s:'';
    if(k==='modelo')return /^[A-Z0-9][A-Z0-9 .\-/]{0,49}$/.test(s)?s:'';
    if(k==='color')return color(s)||(/^[A-Z]{4,}(?: [A-Z]{3,})*$/.test(s)&&!/METAL/.test(s)?s:'');
    if(k==='clase')return /^[A-Z][A-Z0-9 ./-]{1,49}$/.test(s)?s:'';
    return '';
  }
  function texto(txt) {
    const lineas=limpiar(txt).split('\n').map(x=>x.trim()).filter(Boolean), r={};
    for(let i=0;i<lineas.length;i++){
      const l=lineas[i]; const ms=[...l.matchAll(patron)];
      for(let j=0;j<ms.length;j++){
        const m=ms[j],k=clave(m[1]);if(!k||k==='ignorar')continue;
        let v=l.slice(m.index+m[0].length,ms[j+1]?.index??l.length).replace(/^[\s:;.=#-]+/,'').trim();
        if(!v && j===ms.length-1 && lineas[i+1]&&!esEtiqueta(lineas[i+1]))v=lineas[i+1];
        v=validar(k,v);
        if(v&&!r[k])r[k]=v;
      }
    }
    // Tarjeta actual: «MOTOCICLETA,YAMAHA,YD110-D» viene en un renglón sin rótulos
    for(const l of lineas){
      const m=l.match(/(MOTOCICLETA|MOTONETA|AUTOMOVIL|CAMIONETA|CAMION|MICROBUS|CUADRICICLO|TRICICLO)[\s,.;:]*(.+)$/);
      if(m){
        const p=m[2].split(/[,;]+|\.(?=\s)/).map(x=>x.trim()).filter(Boolean);let ma='',mo='';
        if(p.length>=2){ma=conocida(p[0],MARCAS)||validar('marca',p[0]);mo=validar('modelo',p.slice(1).join(' '));}
        else{const w=p[0]?.split(' ')||[];ma=conocida(w[0]||'',MARCAS);if(ma)mo=validar('modelo',w.slice(1).join(' '));}
        if(!r.clase)r.clase=m[1];if(ma&&!r.marca)r.marca=ma;if(mo&&/\d|^[A-Z]{3,}/.test(mo)&&!r.modelo)r.modelo=mo;
      }
      if(!r.color&&/METALIC|^\W*.?C?OLO/.test(l)){const c=color(l.replace(/EMISI.*$/,'').replace(/^.*?COLO[RP]?/,''));if(c)r.color=c;}
    }
    const encabezado=/CIRCULACION|REGISTRO VEHICULAR|REGISTRO DE VEHICULOS/.test(limpiar(txt));
    // Solo una placa sola en su renglón, en un documento con otros datos vehiculares.
    if(!r.placa&&encabezado&&(r.marca||r.modelo||r.chasis)){
      const ps=[...new Set(lineas.map(l=>validar('placa',l)).filter(Boolean))];if(ps.length===1)r.placa=ps[0];
    }
    const peso=(r.placa?4:0)+(r.marca?3:0)+(r.modelo?2:0)+(r.chasis?2:0)+(r.motor?1:0)+Object.keys(campos).filter(k=>!['chasis','motor'].includes(k)&&r[k]).length;
    return {datos:r,puntos:peso,encabezado};
  }
  function combinar(rs) {
    // Omitir lecturas dudosas/conflictivas: nunca adivinar letras ni números.
    const validas=rs.filter(r=>r.puntos>=3||(r.encabezado&&r.puntos>=1)).sort((a,b)=>b.puntos-a.puntos);
    // Un chasis correcto trae 17 signos; si alguna lectura lo cumple, las demás no compiten
    const esVin=v=>/^[A-HJ-NPR-Z0-9]{17}$/.test(v),hayVin=validas.some(r=>esVin(r.datos.chasis||''));
    const datos={},dudas=[];
    for(const k of ['placa','marca','modelo',...Object.keys(campos)]){
      const cuenta=new Map();for(const r of validas)if(r.datos[k]&&!(k==='chasis'&&hayVin&&!esVin(r.datos[k])))cuenta.set(r.datos[k],(cuenta.get(r.datos[k])||0)+1);
      const a=[...cuenta].sort((x,y)=>y[1]-x[1]);
      if(a.length===1||a.length>1&&a[0][1]>a[1][1])datos[k]=a[0][0];
      else if(a.length>1)dudas.push(k);
    }
    return {datos,dudas};
  }
  async function leer(file,aviso=()=>{}) {
    const cv=await Lector.abrir(file), escala=Math.max(.6,Math.min(2,2100/Math.max(cv.width,cv.height)));
    let mejor=null,angulo=0;
    const rs=[];
    try{
      // Primero la tarjeta verde sola, recortada y derecha
      const tj=Lector.tarjeta(cv,'verde');
      if(tj){
        const az=Lector.parejo(Lector.canal(tj,2)),vs=[];
        for(const g of [0,180]){
          for(const [b,psm] of [[az,11],[az,6],[tj,11],[tj,6],[Lector.parejo(tj),11]]){
            aviso('Leyendo circulación…');vs.push(texto(await Lector.leer(g?Lector.girar(b,g):b,psm)));
            if(vs.length===1&&!vs[0].puntos)break;
          }
          const c=combinar(vs);if(c.datos.placa&&(c.datos.marca||c.datos.chasis))return c;vs.length=0;
        }
      }
      // Probar las cuatro orientaciones hasta encontrar campos suficientes; mantener la foto original guardada.
      for(const g of [0,90,270,180]){
        aviso('Leyendo circulación…');
        const base=Lector.girar(cv,g,escala);
        let r=texto(await Lector.leer(base,11)); 
        if(!mejor||r.puntos>mejor.puntos){mejor=r;angulo=g;}
        if(r.puntos>=7)break;
      }
      const base=Lector.girar(cv,angulo,escala);
      rs.push(mejor||{datos:{},puntos:0});
      for(const [psm,mejora] of [[6,false],[11,true],[6,true]]){
        aviso('Verificando los datos…');
        const r=texto(await Lector.leer(mejora?Lector.parejo(base):base,psm));
        rs.push(r);
        if(rs.length>=2&&rs[0].datos.placa&&rs[0].datos.placa===r.datos.placa&&rs[0].datos.marca&&rs[0].datos.marca===r.datos.marca&&rs[0].datos.modelo&&rs[0].datos.modelo===r.datos.modelo&&Object.keys(r.datos).length>=6)break;
      }
      return combinar(rs);
    } finally {await Lector.cerrar();}
  }
  return {campos,texto,combinar,leer,validar};
})();
