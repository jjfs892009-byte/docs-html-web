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
  function validar(k, s) {
    s=String(s||'').replace(/^[\s:;.=#-]+|[\s:;.=#-]+$/g,'').replace(/\s+/g,' ').trim();
    if(!s || s.length>90 || /REPUBLICA|NICARAGUA|POLICIA|PROPIETARIO|CEDULA|DOMICILIO|CONTRATO/.test(s))return '';
    if(k==='placa'){const m=s.match(/^([A-Z]{1,3})[ -]?(\d{3,7})$/); return m ? m[1]+' '+m[2] : '';}
    if(k==='anio'){const m=s.match(/^(19\d{2}|20\d{2})$/);return m && +m[1]<=new Date().getFullYear()+2 ? m[1]:'';}
    if(k==='chasis'||k==='motor'||k==='numero'){const v=s.replace(/\s/g,'');return /^[A-Z0-9-]{4,35}$/.test(v)&&/\d/.test(v)?v:'';}
    if(k==='cilindraje'){const m=s.match(/^(\d{2,5})(?:\s*(?:CC|CM3|CM³))?$/);return m ? m[1]+' cc':'';}
    if(k==='marca')return /^[A-Z][A-Z0-9 .-]{1,34}$/.test(s)?s:'';
    if(k==='modelo')return /^[A-Z0-9][A-Z0-9 .\-/]{0,49}$/.test(s)?s:'';
    if(k==='color'||k==='clase')return /^[A-Z][A-Z0-9 ./-]{1,49}$/.test(s)?s:'';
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
    const datos={},dudas=[];
    for(const k of ['placa','marca','modelo',...Object.keys(campos)]){
      const cuenta=new Map();for(const r of validas)if(r.datos[k])cuenta.set(r.datos[k],(cuenta.get(r.datos[k])||0)+1);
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
