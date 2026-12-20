/* Agente "Nico" — robot amigable con su perrito, para las páginas de pago y de servicio suspendido.
   - Se puede arrastrar y jugar: tocá su mano y saluda; el robot y el perrito juegan solos.
   - Chat guiado (gratis, sin IA): cómo pagar, promociones, seguridad, "ya pagué".
   Uso: incluirlo con <script src="agente.js?v=..."></script>.
   En contratar/ y tienda/ aparece solo. En ver/ se muestra con Agente.suspendido(docId). */
(function () {
  if (window.Agente && window.Agente._mounted) return;

  var WA = '50588449696';
  var path = location.pathname;
  var m = path.match(/^(.*\/)(contratar|ver|tienda)\//);
  var ROOT = m ? m[1] : path.replace(/[^/]*$/, '');
  var CONTRATAR = location.origin + ROOT + 'contratar/';
  var TIENDA = location.origin + ROOT + 'tienda/';
  var seg = m ? m[2] : '';
  var DOCID = '';
  try { DOCID = new URLSearchParams(location.search).get('combo') || ''; } catch (e) {}

  // ---------- estilos ----------
  var css = ''
    + '.ag-wrap{position:fixed;z-index:2147483000;right:10px;bottom:10px;width:172px;height:200px;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab}'
    + '.ag-wrap.drag{cursor:grabbing}'
    + '.ag-mascot{position:absolute;inset:0;animation:agFloat 6.5s ease-in-out infinite;transform-origin:50% 90%}'
    + '.ag-wrap.grabbed .ag-mascot{animation:none}'
    + '.ag-bubble{position:absolute;left:50%;top:-6px;transform:translate(-50%,-100%);background:#fff;color:#222;border-radius:14px;padding:8px 11px;font:600 13px/1.25 system-ui,Segoe UI,Roboto,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,.25);max-width:190px;opacity:0;pointer-events:none;transition:opacity .2s, transform .2s;white-space:normal;text-align:center}'
    + '.ag-bubble.on{opacity:1;transform:translate(-50%,-100%) translateY(-4px)}'
    + '.ag-bubble:after{content:"";position:absolute;left:50%;bottom:-7px;transform:translateX(-50%);border:7px solid transparent;border-top-color:#fff;border-bottom:0}'
    + '.ag-eye{transform-origin:center;animation:agBlink 4.2s infinite}'
    + '.ag-ant{transform-origin:center;animation:agGlow 1.8s ease-in-out infinite}'
    + '.ag-arm{transform-origin:88px 82px;transition:transform .15s}'
    + '.ag-arm.wave{animation:agWave 1.1s ease-in-out}'
    + '.ag-tail{transform-origin:18px 14px;animation:agTail .5s ease-in-out infinite}'
    + '.ag-dog.hop{animation:agHop .6s ease}'
    + '.ag-mascot.nod{animation:agNod .7s ease}'
    + '.ag-heart{position:absolute;font-size:18px;opacity:0;pointer-events:none}'
    + '.ag-heart.go{animation:agHeart 1.1s ease forwards}'
    + '@keyframes agFloat{0%,100%{transform:translate(0,0)}25%{transform:translate(-8px,-5px)}50%{transform:translate(0,-9px)}75%{transform:translate(8px,-5px)}}'
    + '@keyframes agBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}'
    + '@keyframes agGlow{0%,100%{opacity:.5}50%{opacity:1}}'
    + '@keyframes agWave{0%,100%{transform:rotate(0)}15%{transform:rotate(-120deg)}35%{transform:rotate(-100deg)}55%{transform:rotate(-120deg)}75%{transform:rotate(-100deg)}90%{transform:rotate(-118deg)}}'
    + '@keyframes agTail{0%,100%{transform:rotate(-18deg)}50%{transform:rotate(22deg)}}'
    + '@keyframes agHop{0%,100%{transform:translateY(0)}40%{transform:translateY(-16px)}}'
    + '@keyframes agNod{0%,100%{transform:rotate(0)}30%{transform:rotate(-7deg)}60%{transform:rotate(5deg)}}'
    + '@keyframes agHeart{0%{opacity:0;transform:translateY(0) scale(.6)}20%{opacity:1}100%{opacity:0;transform:translateY(-46px) scale(1.2)}}'
    + '.ag-panel{position:fixed;z-index:2147483001;right:14px;bottom:14px;width:min(340px,calc(100vw - 28px));max-height:calc(100vh - 92px);background:#fff;border-radius:20px;box-shadow:0 18px 50px rgba(0,0,0,.35);display:none;flex-direction:column;overflow:hidden;font:400 14px/1.4 system-ui,Segoe UI,Roboto,sans-serif}'
    + '.ag-panel.on{display:flex;animation:agPop .25s ease}'
    + '@keyframes agPop{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}'
    + '.ag-head{flex:none;background:linear-gradient(135deg,#7c3aed,#9d5cff);color:#fff;padding:12px 14px;display:flex;align-items:center;gap:10px}'
    + '.ag-head b{font-size:15px}.ag-head small{opacity:.85;font-size:11px;display:block}'
    + '.ag-head .ag-x{margin-left:auto;background:rgba(255,255,255,.2);border:0;color:#fff;width:28px;height:28px;border-radius:50%;font-size:16px;cursor:pointer}'
    + '.ag-face{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center}'
    + '.ag-body{padding:12px;overflow-y:auto;background:#f6f4fb;flex:1}'
    + '.ag-msg{max-width:84%;margin:0 0 9px;padding:9px 12px;border-radius:14px;background:#fff;color:#222;box-shadow:0 2px 6px rgba(0,0,0,.06);white-space:pre-line}'
    + '.ag-msg.me{margin-left:auto;background:#7c3aed;color:#fff}'
    + '.ag-typing{display:inline-flex;gap:4px;padding:11px 14px}'
    + '.ag-typing i{width:7px;height:7px;border-radius:50%;background:#bba6e8;animation:agDot 1s infinite}'
    + '.ag-typing i:nth-child(2){animation-delay:.2s}.ag-typing i:nth-child(3){animation-delay:.4s}'
    + '@keyframes agDot{0%,60%,100%{opacity:.3;transform:translateY(0)}30%{opacity:1;transform:translateY(-4px)}}'
    + '.ag-chips{display:flex;flex-wrap:wrap;gap:7px;padding:10px 12px;border-top:1px solid #ece7f6;background:#fff}'
    + '.ag-chip{border:1.5px solid #7c3aed;color:#7c3aed;background:#fff;border-radius:999px;padding:7px 12px;font:600 13px system-ui;cursor:pointer}'
    + '.ag-chip.cta{background:#7c3aed;color:#fff}'
    + '.ag-chip:active{transform:scale(.96)}'
    + '.ag-flash{animation:agFlash 1.4s ease 2}'
    + '@keyframes agFlash{0%,100%{box-shadow:0 0 0 0 rgba(124,58,237,0)}50%{box-shadow:0 0 0 5px rgba(124,58,237,.45)}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ---------- robot + perrito (SVG) ----------
  var svg = ''
    + '<svg class="ag-mascot" viewBox="0 0 150 170" xmlns="http://www.w3.org/2000/svg">'
    + '<ellipse cx="66" cy="160" rx="52" ry="8" fill="rgba(0,0,0,.14)"/>'
    // perrito
    + '<g class="ag-dog" transform="translate(104,118)">'
    + '<g class="ag-tail"><path d="M14 16 Q-2 6 -6 -6 Q6 2 16 10Z" fill="#b07a44"/></g>'
    + '<ellipse cx="20" cy="30" rx="22" ry="15" fill="#c98a4e"/>'
    + '<circle cx="36" cy="18" r="13" fill="#c98a4e"/>'
    + '<path d="M26 8 Q22 -4 30 -2 Q30 6 30 10Z" fill="#a9703c"/>'
    + '<path d="M46 8 Q50 -4 42 -2 Q42 6 42 10Z" fill="#a9703c"/>'
    + '<circle cx="33" cy="17" r="2.2" fill="#2b1a0e"/><circle cx="41" cy="17" r="2.2" fill="#2b1a0e"/>'
    + '<ellipse cx="37" cy="23" rx="3" ry="2.3" fill="#2b1a0e"/>'
    + '<rect x="8" y="40" width="5" height="8" rx="2.5" fill="#b07a44"/><rect x="28" y="40" width="5" height="8" rx="2.5" fill="#b07a44"/>'
    + '</g>'
    // robot
    + '<g class="ag-robot">'
    + '<g class="ag-ant"><line x1="60" y1="34" x2="60" y2="18" stroke="#9d5cff" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="14" r="6" fill="#c4a3ff"/></g>'
    + '<rect x="30" y="34" width="72" height="150" rx="6" fill="none"/>'
    // brazo izquierdo
    + '<path d="M30 78 Q16 86 18 104" stroke="#8a63d6" stroke-width="9" fill="none" stroke-linecap="round"/>'
    + '<circle cx="18" cy="106" r="7" fill="#b48bff"/>'
    // cuerpo
    + '<rect x="30" y="76" width="60" height="58" rx="16" fill="#8a63d6"/>'
    + '<rect x="40" y="90" width="40" height="30" rx="9" fill="#efe9ff"/>'
    + '<circle cx="60" cy="105" r="8" fill="#9d5cff"/><circle cx="60" cy="105" r="3.5" fill="#fff"/>'
    // piernas
    + '<rect x="44" y="132" width="10" height="18" rx="5" fill="#6f4bc0"/><rect x="66" y="132" width="10" height="18" rx="5" fill="#6f4bc0"/>'
    // cabeza
    + '<rect x="34" y="36" width="52" height="44" rx="15" fill="#9d5cff"/>'
    + '<rect x="40" y="44" width="40" height="28" rx="11" fill="#20143a"/>'
    + '<ellipse class="ag-eye" cx="52" cy="58" rx="5.5" ry="6.5" fill="#71e0ff"/>'
    + '<ellipse class="ag-eye" cx="68" cy="58" rx="5.5" ry="6.5" fill="#71e0ff"/>'
    + '<path d="M50 66 Q60 72 70 66" stroke="#71e0ff" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
    // mejillas
    + '<circle cx="42" cy="64" r="3" fill="rgba(255,120,170,.5)"/><circle cx="78" cy="64" r="3" fill="rgba(255,120,170,.5)"/>'
    // brazo derecho (saluda)
    + '<g class="ag-arm"><path d="M89 80 Q103 90 103 108" stroke="#8a63d6" stroke-width="9" fill="none" stroke-linecap="round"/><circle class="ag-hand" cx="103" cy="110" r="8" fill="#b48bff"/></g>'
    + '</g>'
    + '</svg>';

  var wrap = document.createElement('div');
  wrap.className = 'ag-wrap';
  wrap.style.display = 'none';
  wrap.innerHTML = '<div class="ag-bubble"></div>' + svg;
  var panel = document.createElement('div');
  panel.className = 'ag-panel';
  panel.innerHTML = ''
    + '<div class="ag-head"><div class="ag-face">🤖</div><div><b>Nico</b><small>Asistente de Streaming Nicaragua</small></div><button class="ag-x" aria-label="Cerrar">×</button></div>'
    + '<div class="ag-body"></div>'
    + '<div class="ag-chips"></div>';

  function mount() {
    if (!document.body) { document.addEventListener('DOMContentLoaded', mount); return; }
    document.body.appendChild(wrap); document.body.appendChild(panel);
  }
  mount();

  var bubble = wrap.querySelector('.ag-bubble');
  var mascot = wrap.querySelector('.ag-mascot');
  var arm = wrap.querySelector('.ag-arm');
  var dog = wrap.querySelector('.ag-dog');
  var body = panel.querySelector('.ag-body');
  var chips = panel.querySelector('.ag-chips');

  // ---------- animaciones de "juego" ----------
  var bubbleT = 0;
  function say(t, ms) {
    bubble.textContent = t; bubble.classList.add('on');
    clearTimeout(bubbleT); bubbleT = setTimeout(function () { bubble.classList.remove('on'); }, ms || 2600);
  }
  function wave() { if (is3D) { wave3(); return; } arm.classList.remove('wave'); void arm.offsetWidth; arm.classList.add('wave'); }
  function heart(emoji) {
    var h = document.createElement('div'); h.className = 'ag-heart'; h.textContent = emoji || '❤️';
    h.style.left = (30 + Math.random() * 60) + 'px'; h.style.top = '60px';
    wrap.appendChild(h); void h.offsetWidth; h.classList.add('go');
    setTimeout(function () { h.remove(); }, 1200);
  }
  var playT = 0;
  function playLoop() {
    clearTimeout(playT);
    playT = setTimeout(function () {
      if (!wrap.classList.contains('grabbed')) {
        var r = Math.random();
        if (r < 0.4) { dog.classList.remove('hop'); void dog.offsetWidth; dog.classList.add('hop'); heart('✨'); }
        else if (r < 0.7) { mascot.classList.remove('nod'); void mascot.offsetWidth; mascot.classList.add('nod'); }
        else { wave(); }
      }
      playLoop();
    }, 5000 + Math.random() * 4000);
  }

  // ---------- Lucas en 3D (Three.js) con respaldo al SVG ----------
  var is3D = false, three3 = null, R3, scene3, cam3, G3, arm3, eyes3 = [], orbit3 = [], raf3 = 0, spin = 0, spinV = 0, drag3 = false, waveT3 = 0, blinkT3 = 0, lastT = 0;
  var canvas3 = document.createElement('canvas');
  canvas3.width = 180; canvas3.height = 210;
  canvas3.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:none;cursor:grab';
  function attachCanvas() { if (canvas3.parentNode) return; wrap.appendChild(canvas3); }
  function ensure3D() {
    attachCanvas();
    if (is3D || three3 === false) return;
    if (window.THREE) { build3D(); return; }
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
    s.onload = function () { try { build3D(); } catch (e) { three3 = false; } };
    s.onerror = function () { three3 = false; };
    document.head.appendChild(s);
  }
  function mat(T, c, ro) { return new T.MeshStandardMaterial({ color: c, roughness: ro === undefined ? 0.6 : ro }); }
  function tile3(T, txt, bg) {
    var cv = document.createElement('canvas'); cv.width = cv.height = 128; var x = cv.getContext('2d');
    x.fillStyle = bg; var rr = 26, w = 128; x.beginPath(); x.moveTo(rr, 0); x.arcTo(w, 0, w, w, rr); x.arcTo(w, w, 0, w, rr); x.arcTo(0, w, 0, 0, rr); x.arcTo(0, 0, w, 0, rr); x.fill();
    x.fillStyle = '#fff'; x.font = 'bold 58px system-ui,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 70);
    return new T.CanvasTexture(cv);
  }
  function makeTiles(T, parent) {
    var icons = [['N', '#e50914'], ['D+', '#113ccf'], ['Max', '#7b2ff7'], ['P+', '#0064ff'], ['ViX', '#ff5a00'], ['\u25B6', '#00a8e1']];
    icons.forEach(function (ic) {
      var sp = new T.Mesh(new T.PlaneGeometry(.62, .62), new T.MeshBasicMaterial({ map: tile3(T, ic[0], ic[1]), transparent: true }));
      parent.add(sp); orbit3.push(sp);
    });
  }
  function robotModel(T) {
    var white = mat(T, 0xf6f7fd, .32, .12), blue = mat(T, 0x4c6ef5, .3, .2), blued = mat(T, 0x3a4fc4, .3, .2), visor = mat(T, 0x15122b, .12, .3);
    var glow = new T.MeshStandardMaterial({ color: 0x44e3ff, emissive: 0x24d3ff, emissiveIntensity: 1.3, roughness: .3 });
    var g = new T.Group();
    function add(geo, m, x, y, z) { var e = new T.Mesh(geo, m); e.position.set(x, y, z); g.add(e); return e; }
    add(new T.CylinderGeometry(.06, .06, .3, 12), blue, 0, 2.45, 0);
    add(new T.SphereGeometry(.17, 18, 18), glow, 0, 2.65, 0);
    add(new T.SphereGeometry(1.25, 36, 36), white, 0, 1.35, 0).scale.set(1.14, 1, 1.05);
    add(new T.SphereGeometry(1.0, 32, 32), visor, 0, 1.34, .9).scale.set(1.12, .82, .52);
    var eL = add(new T.SphereGeometry(.23, 20, 20), glow, -.42, 1.37, 1.44); eL.scale.set(.7, 1.2, .42);
    var eR = add(new T.SphereGeometry(.23, 20, 20), glow, .42, 1.37, 1.44); eR.scale.set(.7, 1.2, .42); eyes3 = [eL, eR]; eL.userData.sy = 1.2; eR.userData.sy = 1.2;
    add(new T.CylinderGeometry(.28, .28, .22, 20), blue, -1.33, 1.3, 0).rotation.z = Math.PI / 2;
    add(new T.CylinderGeometry(.28, .28, .22, 20), blue, 1.33, 1.3, 0).rotation.z = Math.PI / 2;
    add(new T.SphereGeometry(.12, 14, 14), glow, -1.46, 1.3, 0); add(new T.SphereGeometry(.12, 14, 14), glow, 1.46, 1.3, 0);
    add(new T.CylinderGeometry(.28, .34, .3, 18), blued, 0, .45, 0);
    add(new T.SphereGeometry(1.0, 32, 32), white, 0, -.25, 0).scale.set(.95, .98, .92);
    add(new T.TorusGeometry(.85, .08, 10, 28), blue, 0, -.1, 0).rotation.x = 1.2;
    add(new T.CircleGeometry(.3, 20), glow, 0, -.2, .9);
    add(new T.CapsuleGeometry(.16, .5, 6, 12), white, -1.0, -.1, 0).rotation.z = .5;
    add(new T.SphereGeometry(.2, 14, 14), blue, -1.2, -.55, 0);
    arm3 = new T.Group(); arm3.position.set(1.0, .1, 0);
    var am = new T.Mesh(new T.CapsuleGeometry(.16, .5, 6, 12), white); am.position.set(.05, -.28, 0); arm3.add(am);
    var ah = new T.Mesh(new T.SphereGeometry(.2, 14, 14), blue); ah.position.set(.12, -.56, 0); arm3.add(ah);
    arm3.rotation.z = -.5; g.add(arm3);
    var sh = new T.Mesh(new T.CircleGeometry(1.0, 20), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: .14 })); sh.rotation.x = -Math.PI / 2; sh.position.y = -1.5; g.add(sh);
    g.position.y = .1; return g;
  }
  function build3D() {
    var T = window.THREE; if (!T) { three3 = false; return; }
    try {
      R3 = new T.WebGLRenderer({ canvas: canvas3, antialias: true, alpha: true });
      R3.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      scene3 = new T.Scene();
      cam3 = new T.PerspectiveCamera(42, 180 / 210, .1, 100); cam3.position.set(0, .5, 10); cam3.lookAt(0, .5, 0);
      scene3.add(new T.AmbientLight(0xffffff, 1.0));
      var dl = new T.DirectionalLight(0xffffff, .9); dl.position.set(3, 6, 5); scene3.add(dl);
      var dl2 = new T.DirectionalLight(0x7aa0ff, .4); dl2.position.set(-4, 1, 3); scene3.add(dl2);
      G3 = robotModel(T); scene3.add(G3);
      var tg = new T.Group(); scene3.add(tg); makeTiles(T, tg);
      is3D = true; mascot.style.display = 'none'; canvas3.style.display = 'block';
      lastT = performance.now(); loop3();
      setTimeout(wave3, 500);
    } catch (e) { three3 = false; }
  }
  function wave3() { waveT3 = performance.now(); }
  function loop3() {
    raf3 = requestAnimationFrame(loop3);
    if (!R3 || document.hidden || panel.classList.contains('on') || wrap.style.display === 'none') return;
    var now = performance.now(), dt = Math.min(50, now - lastT) / 1000; lastT = now;
    if (!drag3) { spinV += (0 - spinV) * .05; spin += spinV + dt * .3; } // gira solito + inercia
    G3.rotation.y = spin;
    G3.position.y = .1 + Math.sin(now / 650) * .07;
    // iconos de plataformas orbitando
    var ot = now / 1000 * .5;
    for (var i = 0; i < orbit3.length; i++) { var a = ot + i * (Math.PI * 2 / orbit3.length); var tl = orbit3[i]; tl.position.set(Math.cos(a) * 2.2, .5 + Math.sin(a) * .8, Math.sin(a) * 2.2); tl.lookAt(cam3.position); }
    // parpadeo
    if (now > blinkT3) { blinkT3 = now + 2600 + Math.random() * 2600; eyes3.forEach(function (e) { e.scale.y = .1; setTimeout(function () { e.scale.y = e.userData.sy || 1; }, 120); }); }
    // saludo
    var w = now - waveT3;
    if (w < 1200) { var p = w / 1200; arm3.rotation.z = -1.7 + Math.sin(p * Math.PI * 4) * .3; }
    else arm3.rotation.z += (-.5 - arm3.rotation.z) * .1;
    R3.render(scene3, cam3);
  }
  // girar arrastrando / tocar para abrir
  (function () {
    var dx0 = 0, sp0 = 0, mv = false, px = 0;
    function dn(e) { if (!is3D) return; var p = e.touches ? e.touches[0] : e; drag3 = true; mv = false; px = p.clientX; dx0 = p.clientX; sp0 = spin; canvas3.style.cursor = 'grabbing'; e.stopPropagation(); }
    function mvf(e) { if (!drag3) return; var p = e.touches ? e.touches[0] : e; var d = p.clientX - dx0; if (Math.abs(d) > 5) mv = true; spin = sp0 + d * .012; spinV = (p.clientX - px) * .012; px = p.clientX; if (e.cancelable) e.preventDefault(); }
    function up() { if (!drag3) return; drag3 = false; canvas3.style.cursor = 'grab'; if (!mv) { wave3(); toggle(); } }
    canvas3.addEventListener('mousedown', dn); window.addEventListener('mousemove', mvf); window.addEventListener('mouseup', up);
    canvas3.addEventListener('touchstart', dn, { passive: true }); window.addEventListener('touchmove', mvf, { passive: false }); window.addEventListener('touchend', up);
  })();

  // ---------- arrastrar / tocar ----------
  var dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0, startedOnHand = false;
  function onDown(e) {
    if (is3D) return; // en 3D, el lienzo maneja girar/tocar
    var p = e.touches ? e.touches[0] : e;
    dragging = true; moved = false; sx = p.clientX; sy = p.clientY;
    var r = wrap.getBoundingClientRect(); ox = r.left; oy = r.top;
    startedOnHand = !!(e.target && e.target.classList && e.target.classList.contains('ag-hand'));
    wrap.classList.add('grabbed'); wrap.classList.add('drag');
  }
  function onMove(e) {
    if (!dragging) return;
    var p = e.touches ? e.touches[0] : e;
    var dx = p.clientX - sx, dy = p.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
    if (moved) {
      var nx = Math.max(4, Math.min(window.innerWidth - wrap.offsetWidth - 4, ox + dx));
      var ny = Math.max(4, Math.min(window.innerHeight - wrap.offsetHeight - 4, oy + dy));
      wrap.style.left = nx + 'px'; wrap.style.top = ny + 'px';
      wrap.style.right = 'auto'; wrap.style.bottom = 'auto';
      if (e.cancelable) e.preventDefault();
    }
  }
  function onUp() {
    if (!dragging) return;
    dragging = false; wrap.classList.remove('drag');
    setTimeout(function () { wrap.classList.remove('grabbed'); }, 300);
    if (!moved) {
      if (startedOnHand) { wave(); say('¡Hola! 👋😄', 1800); heart('💜'); }
      else { toggle(); }
    }
  }
  wrap.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  wrap.addEventListener('touchstart', onDown, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp);

  // ---------- chat ----------
  function addMsg(text, me) {
    var d = document.createElement('div'); d.className = 'ag-msg' + (me ? ' me' : '');
    d.textContent = text; body.appendChild(d); body.scrollTop = body.scrollHeight; return d;
  }
  function typing(cb, text) {
    var t = document.createElement('div'); t.className = 'ag-msg';
    t.innerHTML = '<span class="ag-typing"><i></i><i></i><i></i></span>';
    body.appendChild(t); body.scrollTop = body.scrollHeight;
    setTimeout(function () { t.remove(); var d = addMsg(text); cb && cb(d); }, 650 + Math.min(900, text.length * 12));
  }
  function setChips(list) {
    chips.innerHTML = '';
    list.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'ag-chip' + (c.cta ? ' cta' : ''); b.textContent = c.label;
      b.addEventListener('click', function () { c.act(); });
      chips.appendChild(b);
    });
  }

  function goPay() {
    toggle(false);
    if (seg === 'tienda') { var cc = document.querySelector('#combos'); if (cc) { cc.scrollIntoView({ behavior: 'smooth' }); flash(cc); say('¡Elegí tu combo aquí! 👇', 2600); return; } }
    var el = document.querySelector('.pay-slot, #pago, [data-pay], .add-days, form');
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); flash(el); say('¡Tocá aquí para pagar! 👇', 2800); return; }
    location.href = CONTRATAR + (DOCID ? ('?combo=' + encodeURIComponent(DOCID) + '&renovar=1') : '');
  }
  function flash(el) { try { el.classList.add('ag-flash'); setTimeout(function () { el.classList.remove('ag-flash'); }, 3000); } catch (e) {} }

  var PASOS = '¡Súper fácil! 😄\n\n1️⃣ Elegí tu plan y tocá «Pagar».\n2️⃣ Transferí a cualquiera de nuestras cuentas (Banpro, BAC, Lafise, billetera…).\n3️⃣ Subí la foto del comprobante.\n4️⃣ ¡Listo! Tu servicio se activa al instante ⚡';
  var PROMOS = '🎁 Nuestras promos (¡las mejores de Nicaragua!):\n\n⭐ Combo 380 — ¡24 plataformas! Netflix, Disney+, HBO, Prime y más, por solo C$380/mes. ¡El más vendido! 🏆\n🎬 Combo 180 — 5 plataformas por C$180/mes.\n📺 Una sola cuenta — desde C$120/mes.';
  var SEGURO = '¡Claro que sí! 🔒 Somos Streaming Nicaragua y atendemos a montones de clientes felices. Pagás a cuentas bancarias reales a nombre del negocio y tu acceso se activa al instante. 😊';

  // ---------- bot de películas: sugiere qué ver según el combo ----------
  var ID380 = 'f1e93b0b-246c-4e2e-884f-0b3d4cf00e37';
  var IDS180 = ['9686611a-21b6-4982-886f-462699aabee7', '34e740b2-a246-48ed-bf54-6487e87be799', 'b963ba76-b440-4fbd-a354-a3d5aa8b85d0', '32af0068-d7e0-40f9-ad5d-c7ac2b14e475', '94f93328-74c7-4ec8-977b-8aee9d25f18b'];
  var PLAT_BY_DOC = { '2458ca90-eb62-495e-a3d8-34da4cceacd0': 'Netflix', '5383e2b1-54b5-465c-8370-4a83e0f37d09': 'Disney+', 'd5e7fd2e-85e1-4b15-8b25-2d5349b44e31': 'HBO Max', '6209c00c-3074-45a3-9e28-36d763a8dff5': 'Prime Video', '7fb5dda5-0880-4cca-a705-9d2beead4fb5': 'Paramount+', '8ac2d6ac-9251-41ce-95f2-7e6381bf483b': 'Star+', 'd6c9befe-53f8-4b3a-96f9-f08825c32a86': 'ViX', 'e7634344-26e7-4a20-8b0f-860e56334be1': 'Crunchyroll', 'e7d5fcf0-f830-4cb4-a997-54c297fa7143': 'ESPN', '39ef0433-fef6-458a-a53b-1f97c12bfe8d': 'YouTube Premium', 'c6f8dcd6-321f-4e52-a034-c85c70682047': 'IPTV Smarters', '30a9adac-66a6-47e9-b899-3721a7570332': 'Magis Pro' };
  var COMBO380 = ['Netflix', 'Disney+', 'HBO Max', 'Prime Video', 'Paramount+', 'ViX', 'Crunchyroll', 'ESPN', 'Flujo TV'];
  var COMBO180 = ['Netflix', 'Paramount+', 'ViX', 'HBO Max', 'Flujo TV'];
  var CATALOG = [
    ['Stranger Things', 'Netflix', 'series'], ['La Casa de Papel', 'Netflix', 'series'], ['Merlina', 'Netflix', 'series'], ['Rebelde', 'Netflix', 'series'], ['El Hoyo', 'Netflix', 'terror'], ['Enola Holmes', 'Netflix', 'accion'],
    ['The Mandalorian', 'Disney+', 'series'], ['Encanto', 'Disney+', 'ninos'], ['Moana', 'Disney+', 'ninos'], ['Toy Story', 'Disney+', 'ninos'], ['Avatar', 'Disney+', 'accion'],
    ['The Last of Us', 'HBO Max', 'series'], ['Game of Thrones', 'HBO Max', 'series'], ['Harry Potter', 'HBO Max', 'ninos'], ['Batman', 'HBO Max', 'accion'], ['It', 'HBO Max', 'terror'],
    ['The Boys', 'Prime Video', 'series'], ['Reacher', 'Prime Video', 'accion'], ['Los Anillos de Poder', 'Prime Video', 'series'],
    ['Top Gun: Maverick', 'Paramount+', 'accion'], ['Sonic', 'Paramount+', 'ninos'], ['Bob Esponja', 'Paramount+', 'ninos'], ['Scream', 'Paramount+', 'terror'], ['Yellowstone', 'Paramount+', 'series'],
    ['El Chavo del 8', 'ViX', 'comedia'], ['Novelas y clásicos', 'ViX', 'series'], ['Fútbol en vivo', 'ViX', 'deportes'],
    ['One Piece', 'Crunchyroll', 'anime'], ['Dragon Ball', 'Crunchyroll', 'anime'], ['Jujutsu Kaisen', 'Crunchyroll', 'anime'], ['Demon Slayer', 'Crunchyroll', 'anime'], ['Naruto', 'Crunchyroll', 'anime'],
    ['Fútbol y deportes en vivo', 'ESPN', 'deportes'],
    ['Canales en vivo 24/7', 'Flujo TV', 'series'], ['Partidos de fútbol en vivo', 'Flujo TV', 'deportes'], ['Pelis y series del momento', 'Flujo TV', 'accion']
  ];
  var GENRES = [['Acción', 'accion'], ['Comedia', 'comedia'], ['Terror', 'terror'], ['Niños', 'ninos'], ['Anime', 'anime'], ['Series', 'series'], ['Deportes', 'deportes']];
  function platsForClient() {
    if (DOCID === ID380) return COMBO380;
    if (IDS180.indexOf(DOCID) >= 0) return COMBO180;
    if (PLAT_BY_DOC[DOCID]) return [PLAT_BY_DOC[DOCID]];
    return COMBO380;
  }
  function tiene(d) { return d === ID380 || IDS180.indexOf(d) >= 0 || !!PLAT_BY_DOC[d]; }
  function movieMenu() {
    addMsg('¿Qué veo hoy? 🍿', 1);
    typing(null, '¡Me encanta ayudarte a elegir! 🍿😄 ¿Qué se te antoja hoy?');
    var cs = [{ label: 'Sorpréndeme ✨', cta: 1, act: suggestMovie.bind(null, '') }];
    var plats = platsForClient();
    GENRES.forEach(function (gg) { if (CATALOG.some(function (m) { return m[2] === gg[1] && plats.indexOf(m[1]) >= 0; })) cs.push({ label: gg[0], act: suggestMovie.bind(null, gg[1]) }); });
    setChips(cs.concat(base()));
  }
  function suggestMovie(genre) {
    var plats = platsForClient();
    var pool = CATALOG.filter(function (m) { return plats.indexOf(m[1]) >= 0 && (!genre || m[2] === genre); });
    if (!pool.length) pool = CATALOG.filter(function (m) { return plats.indexOf(m[1]) >= 0; });
    if (!pool.length) pool = CATALOG;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    typing(null, '🍿 ¡Hoy te recomiendo «' + pick[0] + '»!\nLa podés ver en ' + pick[1] + (tiene(DOCID) ? ', que tenés en tu servicio 😄🎉' : ' 😄') + ' ¡Que la disfrutes!');
    setChips([{ label: 'Otra 🎬', cta: 1, act: suggestMovie.bind(null, genre) }, { label: 'Cambiar tipo 🎭', act: movieMenu }].concat(base()));
    playLoop();
  }

  function base(extra) {
    var c = [
      { label: '¿Qué veo hoy? 🍿', act: movieMenu },
      { label: '¿Cómo pago? 💳', act: ans.bind(null, 'pago') },
      { label: 'Promociones 🎁', act: ans.bind(null, 'promos') },
      { label: '¿Es seguro? 🔒', act: ans.bind(null, 'seguro') },
      { label: 'Ya pagué ✅', act: ans.bind(null, 'yapague') }
    ];
    return extra ? extra.concat(c) : c;
  }
  function ans(key) {
    if (key === 'pago') { addMsg('¿Cómo pago?', 1); typing(null, PASOS); setChips([{ label: 'Pagar ahora 🚀', cta: 1, act: goPay }].concat(base())); }
    else if (key === 'promos') { addMsg('Ver promociones', 1); typing(null, PROMOS); setChips([{ label: 'Quiero contratar 🚀', cta: 1, act: goPay }].concat(base())); }
    else if (key === 'seguro') { addMsg('¿Es seguro?', 1); typing(null, SEGURO); setChips(base()); }
    else if (key === 'yapague') { addMsg('Ya pagué ✅', 1); typing(null, '¡Excelente! 🎉 Solo subí la foto de tu comprobante en el botón de pago y tu servicio se reactiva al instante. Si ya la subiste, ¡en un momentito queda listo! 😄'); setChips([{ label: 'Ir a subir comprobante 📷', cta: 1, act: goPay }].concat(base())); }
    else if (key === 'sueltas') { addMsg('Una sola plataforma', 1); typing(null, '🎬 Tenemos Netflix, Disney+, HBO Max, Prime, Crunchyroll, ESPN y muchas más — ¡cada una a solo C$120/mes! Tocá «Ver» y elegí la que quieras 😄'); setChips([{ label: 'Ver plataformas 🎬', cta: 1, act: goPay }].concat(base())); }
    playLoop();
  }

  var started = false;
  function startChat() {
    if (started) return; started = true;
    var ctx = currentCtx();
    var hi, extra = null;
    if (ctx === 'suspendido') { hi = '¡Hola! 👋 Soy Nico 🤖\nVi que tu servicio está en pausa… ¡pero tranquilo! Reactivarlo toma menos de 2 minutos y volvés a ver todo 😄'; }
    else if (ctx === 'pago') { hi = '¡Hola! 👋 Soy Nico 🤖\nTe acompaño para activar tu plan. ¡Es rapidísimo! 🚀'; }
    else if (ctx === 'tienda') { hi = '¡Hola! 👋 Soy Nico 🤖\n¿Buscás Netflix, Disney o un combo con todo? Te ayudo a elegir 😄'; extra = [{ label: 'Ver combos 🎁', act: ans.bind(null, 'promos') }, { label: 'Una plataforma 🎬', act: ans.bind(null, 'sueltas') }]; }
    else { hi = '¡Hola! 👋 Soy Nico 🤖 ¿En qué te ayudo?'; }
    typing(null, hi);
    setChips(base(extra));
  }

  function currentCtx() { return window.AGENTE_CTX || (seg === 'contratar' ? 'pago' : seg === 'tienda' ? 'tienda' : seg === 'ver' ? 'suspendido' : 'welcome'); }

  function toggle(force) {
    var on = force === undefined ? !panel.classList.contains('on') : force;
    panel.classList.toggle('on', on);
    wrap.style.visibility = on ? 'hidden' : 'visible'; // ocultar el robot mientras el chat está abierto
    if (on) { startChat(); }
  }
  panel.querySelector('.ag-x').addEventListener('click', function () { toggle(false); });

  // ---------- API pública ----------
  function show(ctx, docId) {
    if (ctx) window.AGENTE_CTX = ctx;
    if (docId) DOCID = docId;
    wrap.style.display = 'block';
    wrap.style.visibility = 'visible';
    // espacio abajo para que Nico tenga su lugar y no tape el contenido
    try { if (!document.getElementById('ag-space')) { var sp = document.createElement('div'); sp.id = 'ag-space'; sp.style.cssText = 'height:160px;pointer-events:none'; (document.body || document.documentElement).appendChild(sp); } } catch (e) {}
    ensure3D();
    playLoop();
    // saludo inicial con la mano
    setTimeout(function () { wave(); say(ctx === 'suspendido' ? '¡Hola! Te ayudo 😊' : '¡Hola! 👋', 2600); }, 600);
  }

  window.Agente = {
    _mounted: true,
    suspendido: function (docId) { show('suspendido', docId); },
    pago: function (docId) { show('pago', docId); },
    tienda: function () { show('tienda'); },
    open: function () { toggle(true); },
    hide: function () { wrap.style.display = 'none'; toggle(false); }
  };

  // modo demo por enlace: ?agente=suspendido | pago | tienda (para ver cómo queda)
  var forced = '';
  try { forced = new URLSearchParams(location.search).get('agente') || ''; } catch (e) {}
  if (forced === 'suspendido') { window.Agente.suspendido(DOCID); setTimeout(function () { toggle(true); }, 1300); }
  else if (forced === 'pago') { window.Agente.pago(DOCID); }
  else if (forced === 'tienda') { window.Agente.tienda(); }
  else if (seg === 'contratar') window.Agente.pago(DOCID);
  else if (seg === 'tienda') window.Agente.tienda();
})();
