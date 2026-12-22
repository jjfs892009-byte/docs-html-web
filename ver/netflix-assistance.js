/* Asistente Netflix: orientación oficial y contacto, sin lectura o entrega de códigos de seguridad. */
let netflixSupportLayer = null;
function netflixGuide(issue) {
  const entries = {
    login: { title: 'Iniciar sesión en Netflix', description: 'Entrá desde la aplicación o la página oficial de Netflix. Utilizá la cuenta que te corresponda. Si Netflix solicita un código, completá la verificación mediante el correo o teléfono autorizado de tu propia cuenta.', url: 'https://help.netflix.com/es/node/311830241325668' },
    household: { title: 'Hogar con Netflix', description: 'Revisá el mensaje de tu televisor en el Centro de ayuda. Si vivís fuera del hogar, consultá las opciones de cuenta propia o miembro extra disponibles en tu plan. Solo el titular autorizado debe gestionar el hogar de su cuenta.', url: 'https://help.netflix.com/es/node/127200' },
    device: { title: 'Autorizar un dispositivo', description: 'Revisá las instrucciones oficiales para agregar un dispositivo. Si el dispositivo no es reconocido, pedí asistencia antes de cambiar la configuración de seguridad.', url: 'https://help.netflix.com/es/node/558253171161700' },
    service: { title: 'Revisar mi servicio', description: 'Podés solicitar al equipo de Streaming Nicaragua que revise qué acceso Netflix está asociado a tu servicio y las opciones disponibles.', url: 'https://help.netflix.com/es/' }
  };
  return entries[issue] || entries.service;
}
async function openNetflixAssistance() {
  if (!Auth.s || state.screen !== 'home') return;
  if (netflixSupportLayer && layers.includes(netflixSupportLayer)) return;
  const uid = Auth.uid;
  const isOwner = state.docs.some(d => d.owner_id === uid);
  const hasActive = Object.keys(state.myShares || {}).length > 0;
  if (!isOwner && hasActive) {
    const status = await Device.claim(true);
    if (!Auth.s || Auth.uid !== uid || state.screen !== 'home') return;
    if (status === 'otro') { devicePage(); return; }
    if (status !== 'ok') { snack('No se pudo verificar este dispositivo. Intentá de nuevo desde tu cuenta.'); return; }
  }
  if (!Auth.s || Auth.uid !== uid || state.screen !== 'home') return;
  const root = el('<div class="full"><div class="full-top"><button class="icon-btn" aria-label="Cerrar">'+ic('close')+'</button><h2>Asistente Netflix</h2></div><div class="full-body"><div class="nf-help"></div></div></div>');
  const layer = netflixSupportLayer = pushLayer(root, () => { netflixSupportLayer = null; if (location.hash === '#netflix-asistente') history.replaceState(null, '', location.pathname + location.search); });
  $('.full-top .icon-btn', root).addEventListener('click', () => layer.close());
  const panel = $('.nf-help',root);
  panel.style.cssText='max-width:480px;margin:0 auto;padding:24px 16px;color:var(--on)';
  panel.innerHTML='<div style="color:#e50914;font-weight:800;letter-spacing:2px;font-size:13px">NETFLIX</div><h2 style="margin:8px 0 5px;font-size:24px">¿Con qué necesitás ayuda?</h2><p style="color:var(--on-2);margin:0 0 18px">Cuenta: '+esc(Auth.email)+'</p>';
  if (!isOwner && !hasActive) {
    panel.appendChild(el('<div class="bot-card"><b>No encontramos un servicio vigente</b><p>Contactá al equipo de atención para confirmar tu suscripción.</p></div>'));
    const support = el('<button class="btn-filled wide" style="margin-top:12px">Contactar soporte</button>');
    support.addEventListener('click', () => openWa(PAY_WA,'Hola, necesito revisar mi servicio de Netflix. Mi correo de Streaming Nicaragua es '+Auth.email));
    panel.appendChild(support);
    return;
  }
  panel.appendChild(el('<div class="bot-card"><b>'+ (isOwner ? 'Vista de administrador' : 'Servicio vigente') +'</b><small style="display:block;color:var(--on-2);margin-top:5px">La disponibilidad específica de Netflix se revisa según tu servicio.</small></div>'));
  const form = el('<div style="display:grid;gap:12px;margin-top:18px"><label for="nf-issue" style="font-weight:700">Motivo de consulta</label><select class="inp" id="nf-issue"><option value="login">No puedo iniciar sesión</option><option value="household">Aviso del Hogar con Netflix</option><option value="device">Agregar un dispositivo</option><option value="service">Consultar mi servicio</option></select><div class="bot-card" id="nf-result" role="status" aria-live="polite"></div><button class="btn-filled wide nf-support">Solicitar asistencia por WhatsApp</button><small style="color:var(--on-2)">Se abrirá WhatsApp para revisar y enviar la consulta. No se enviará nada automáticamente.</small></div>');
  panel.appendChild(form);
  const select = $('#nf-issue',form), result = $('#nf-result',form);
  function render() {
    const guide = netflixGuide(select.value);
    result.textContent='';
    const title=document.createElement('b');title.textContent=guide.title;
    const description=document.createElement('p');description.textContent=guide.description;description.style.cssText='line-height:1.5;margin:8px 0 12px;color:var(--on-2)';
    const official=document.createElement('a');official.textContent='Abrir guía oficial de Netflix';official.href=guide.url;official.target='_blank';official.rel='noopener noreferrer';official.className='btn-text';
    result.append(title, description, official);
  }
  select.addEventListener('change',render);
  $('.nf-support',form).addEventListener('click', () => {
    if (!Auth.s || Auth.uid !== uid) { layer.close(); return; }
    openWa(PAY_WA,'Hola, solicito asistencia con Netflix: '+netflixGuide(select.value).title+'. Mi correo de Streaming Nicaragua es '+Auth.email+'.');
  });
  render();
}
