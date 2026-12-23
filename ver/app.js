'use strict';
/* Docs HTML — app principal (corre dentro del WebView de Android). */

// ===================================================================== puente con Android
const Native = window.Android || {
  config: () => JSON.stringify(window.HD_CONFIG || window.HD_TEST_CONFIG || {}),
  setSelection: () => {},
  saveFile: (name, content) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/html' }));
    a.download = name; a.click();
  },
  shareText: (t) => { if (navigator.share) navigator.share({ text: t }).catch(() => {}); },
  copyText: (t) => { navigator.clipboard && navigator.clipboard.writeText(t); },
  openExternal: (u) => window.open(u, '_blank'),
  version: () => 'web',
};
const IS_WEB = !window.Android;
const IS_IOS = IS_WEB && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const CFG = (() => { try { return JSON.parse(Native.config() || '{}'); } catch (e) { return {}; } })();
if (IS_WEB && CFG.dark === undefined) CFG.dark = !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
const SB_URL = String(CFG.url || '').replace(/\/+$/, '');
const SB_KEY = String(CFG.key || '');
const BUCKET = 'hd-archivos';
const WEB_URL = String(CFG.web || 'https://jjfs892009-byte.github.io/docs-html-web/').replace(/\/?$/, '/');
const MAX_FILE = 50 * 1024 * 1024;
if (CFG.dark) document.documentElement.classList.add('dark');
// Cuentas que sí pueden tomar capturas de pantalla en la app
const ADMIN_EMAILS = ['jjfs892009@gmail.com'];
const Bridge = {
  sel(a) { try { if (window.Android) window.Android.setSelection(CFG.token || '', !!a); } catch (e) {} },
  secure(on) { try { if (window.Android && window.Android.setSecure) window.Android.setSecure(CFG.token || '', !!on); } catch (e) {} },
};

// ===================================================================== utilidades
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// ===================================================================== dispositivo (cada cliente: 1 solo celular o computadora)
const Device = {
  id: (() => {
    const ok = (v) => typeof v === 'string' && /^[A-Za-z0-9-]{16,80}$/.test(v);
    let v = store.get('hd_dev', '');
    if (!ok(v)) { try { const m = document.cookie.match(/(?:^|;\s*)hd_dev=([A-Za-z0-9-]{16,80})/); if (m) v = m[1]; } catch (e) {} }
    if (!ok(v)) {
      const a = new Uint8Array(16);
      try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256); }
      v = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    store.set('hd_dev', v);
    try { document.cookie = `hd_dev=${v}; max-age=34560000; path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; } catch (e) {}
    return v;
  })(),
  state: '', at: 0,
  os() {
    const u = navigator.userAgent || '';
    if (window.Android || /Android/i.test(u)) return 'android';
    if (IS_IOS) return 'ios';
    if (/Windows/i.test(u)) return 'windows';
    if (/CrOS/i.test(u)) return 'chromeos';
    if (/Macintosh|Mac OS X/i.test(u)) return 'mac';
    if (/Linux/i.test(u)) return 'linux';
    return 'otro';
  },
  // huella del equipo (sirve si el navegador borra el identificador)
  fp() {
    const s = screen || {};
    let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    const parts = [navigator.userAgent, Math.min(s.width || 0, s.height || 0), Math.max(s.width || 0, s.height || 0), window.devicePixelRatio || 1,
      tz, navigator.language, navigator.hardwareConcurrency || 0, navigator.platform || '', navigator.maxTouchPoints || 0].join('|');
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < parts.length; i++) { const c = parts.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  },
  // registra este equipo; devuelve 'ok', 'otro' (la cuenta es de otro dispositivo) o 'libre' (no es cliente)
  async claim(force) {
    if (!Auth.s) return 'libre';
    if (!force && this.state && Date.now() - this.at < 5 * 60000) return this.state;
    try {
      const r = await db.rpc('hd_device_claim', { p_device: this.id, p_fp: this.fp(), p_os: this.os(), p_ua: String(navigator.userAgent || '').slice(0, 300) });
      if (typeof r === 'string') { this.state = r; this.at = Date.now(); if (r === 'ok' || r === 'otro') this.zona(r); }
    } catch (e) { /* sin conexión: decide el servidor al leer */ }
    return this.state || 'error';
  },
  // zona aproximada (ciudad y compañía) de este acceso, para que el vendedor vea desde dónde abren la cuenta
  zona(estado) {
    const k = 'hd_zona_' + estado;
    if (estado === 'ok' && Date.now() - (Number(store.get(k, 0)) || 0) < 6 * 3600000) return;
    store.set(k, Date.now());
    api('/functions/v1/hd-zona', { method: 'POST', body: { device: this.id, fp: this.fp(), estado } }).catch(() => {});
  },
};
// "Android · Chrome", "iPhone · Safari"… para que el vendedor reconozca el equipo
function deviceLabel(ua, os) {
  const u = String(ua || '');
  const sys = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /CrOS/.test(u) ? 'Chromebook' : /Mac OS X|Macintosh/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : ({ android: 'Android', ios: 'iPhone', windows: 'Windows', mac: 'Mac', linux: 'Linux' }[os] || 'Otro equipo');
  const model = (u.match(/Android [\d.]+; (?:[a-z]{2}[-_][A-Z]{2}; )?([^;)]+?)(?: Build|\))/) || [])[1] || '';
  const app = /; wv\)/.test(u) ? 'App' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /EdgA?\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /CriOS|Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : '';
  return [sys, model && model !== 'K' ? model : '', app].filter(Boolean).join(' · ');
}
function fmtDate(s) {
  if (!s) return '';
  const d = new Date(s), now = new Date();
  if (d.toDateString() === now.toDateString()) return 'hoy, ' + d.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'ayer, ' + d.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtFull(s) { return s ? new Date(s).toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' }) : ''; }
function fmtDay(s) { if (!s) return ''; const d = new Date(s); return d.toLocaleDateString('es', d.getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }); }
// "hace 5 minutos", "hace 2 horas"…
function timeAgo(s) {
  if (!s) return '';
  const sec = Math.max(0, (Date.now() - new Date(s).getTime()) / 1000);
  const n = (v, one, many) => (v === 1 ? `hace 1 ${one}` : `hace ${v} ${many}`);
  if (sec < 60) return 'hace unos segundos';
  const m = Math.floor(sec / 60); if (m < 60) return n(m, 'minuto', 'minutos');
  const h = Math.floor(m / 60); if (h < 24) return n(h, 'hora', 'horas');
  const d = Math.floor(h / 24); if (d < 30) return n(d, 'día', 'días');
  const mo = Math.floor(d / 30); if (mo < 12) return n(mo, 'mes', 'meses');
  return n(Math.max(1, Math.floor(d / 365)), 'año', 'años');
}

// ===================================================================== clientes y cobros
const PAY_PHONE = '88449696';          // número donde pagan los clientes
const PAY_WA = '505' + PAY_PHONE;     // mismo número para WhatsApp (Nicaragua +505)
function normPhone(v) { let p = String(v || '').replace(/\D/g, ''); if (p.length === 8) p = '505' + p; return p.slice(0, 15); }
function fmtPhone(p) {
  p = String(p || ''); if (!p) return '';
  const l = p.length === 11 && p.startsWith('505') ? p.slice(3) : '';
  return l ? `${l.slice(0, 4)} ${l.slice(4)}` : '+' + p;
}
function waLink(phone, text) { return `https://wa.me/${phone}${text ? '?text=' + encodeURIComponent(text) : ''}`; }
// ¿El acceso está vencido? (quitado a mano o pasó su fecha)
function isOff(s) { return !!(s.revoked_at || (s.expires_at && new Date(s.expires_at).getTime() <= Date.now())); }
const WA_APPS = { 'com.whatsapp.w4b': 'WhatsApp Business', 'com.whatsapp': 'WhatsApp' };
function waApps() { try { return String((window.Android && window.Android.whatsAppApps && window.Android.whatsAppApps()) || '').split(',').filter((x) => WA_APPS[x]); } catch (e) { return []; } }
function chooseWaApp(then) {
  const apps = waApps();
  sheet({
    title: '¿Con cuál WhatsApp enviar?', sub: 'Se recordará. Puedes cambiarlo en el menú ☰ → WhatsApp para enviar.',
    items: (apps.length ? apps : Object.keys(WA_APPS)).map((pkg) => ({ icon: 'chat', label: WA_APPS[pkg], sub: store.get('hd_wa_app', '') === pkg ? 'Elegido ahora' : '', onClick: () => { store.set('hd_wa_app', pkg); if (then) then(pkg); else snack(`Los mensajes se abrirán en ${WA_APPS[pkg]}.`); } })),
  });
}
function openWa(phone, text) {
  const A = window.Android;
  if (A && A.openWhatsApp) {
    const apps = waApps();
    if (apps.length) {
      const go = (pkg) => A.openWhatsApp(CFG.token || '', pkg, phone, text || '');
      const pick = store.get('hd_wa_app', '');
      if (apps.includes(pick)) return go(pick);
      if (apps.length === 1) return go(apps[0]);
      return chooseWaApp(go);
    }
  }
  Native.openExternal(waLink(phone, text));
}
async function readClip() {
  try { if (window.Android && window.Android.readClipboard) return window.Android.readClipboard(CFG.token || '') || ''; } catch (e) {}
  try { if (navigator.clipboard && navigator.clipboard.readText) return (await navigator.clipboard.readText()) || ''; } catch (e) {}
  return '';
}
// saca un celular de un texto copiado ("+505 8844-9696", "Juan: 88449696"…)
function phoneFrom(text) {
  const t = String(text || '').trim();
  if (/^\+(?!\s*505)/.test(t)) { const g = t.replace(/\D/g, ''); return g.length >= 8 && g.length <= 15 ? g : ''; }
  const m = t.match(/(?:\+?\s*505[\s.-]*)?\d{4}[\s.-]?\d{4}/);
  return m ? normPhone(m[0]) : '';
}
function addMonth(from) {
  const base = from && new Date(from) > new Date() ? new Date(from) : new Date();
  const d = new Date(base); d.setMonth(d.getMonth() + 1);
  if (d.getDate() !== base.getDate()) d.setDate(0); // 31 ene → 28/29 feb
  return d.toISOString();
}
function plusMonth(from) { const b = new Date(from), d = new Date(b); d.setMonth(d.getMonth() + 1); if (d.getDate() !== b.getDate()) d.setDate(0); return d.toISOString(); }
// vencimiento: el guardado o, si no tiene (clientes de antes), 1 mes desde que entró
function dueOf(s) { return s ? (s.expires_at || (s.created_at ? plusMonth(s.created_at) : null)) : null; }
function dueCls(d) { const n = daysLeft(d); return n === null ? '' : n < 0 ? 'st-off' : n <= 3 ? 'st-warn' : ''; }
function dueShort(d) { const n = daysLeft(d); return n === null ? '' : n < 0 ? `Venció ${fmtDay(d)}` : n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : `Vence ${fmtDay(d)}`; }
function daysLeft(s) { return s ? Math.floor((new Date(s).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000) : null; }
function dueText(s) {
  const n = daysLeft(s);
  if (n === null) return 'Sin fecha de vencimiento';
  if (n < 0) return `Venció el ${fmtDay(s)}`;
  if (n === 0) return 'Vence hoy';
  if (n === 1) return 'Vence mañana';
  return `Vence el ${fmtDay(s)}${n <= 5 ? ` (en ${n} días)` : ''}`;
}
// Barra azul de abajo: cuánto tiempo le queda al cliente
function timeLeftText(due) {
  if (!due) return 'Servicio activo';
  const ms = new Date(due).getTime() - Date.now();
  if (ms <= 0) return 'Su servicio venció';
  const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000), m = Math.max(1, Math.floor(ms / 60000));
  const left = d >= 2 ? `Le quedan ${d} días` : d === 1 ? `Le queda 1 día y ${h - 24} h` : h >= 1 ? `Le quedan ${h} hora${h === 1 ? '' : 's'}` : `Le quedan ${m} minuto${m === 1 ? '' : 's'}`;
  const n = daysLeft(due);
  return `${left} · vence ${n === 0 ? 'hoy' : n === 1 ? 'mañana' : 'el ' + fmtDay(due)}`;
}
function timeLeftBar(due) {
  const b = el(`<div class="time-bar"><span class="time-ico" aria-hidden="true">⏳</span><span class="time-txt"></span></div>`);
  const upd = () => {
    $('.time-txt', b).textContent = timeLeftText(due);
    const ms = due ? new Date(due).getTime() - Date.now() : Infinity;
    b.classList.toggle('soon', ms < 3 * 86400000);
  };
  upd(); b.upd = upd;
  return b;
}
function chargeMessage(name, title, expires, docId, email) {
  const isTrial = /^anon_/i.test(String(email || '')) || /^Prueba\b/i.test(String(name || '').trim());
  const realName = String(name || '').replace(/^Prueba\s*·?\s*/i, '').trim();
  const hola = realName ? `Hola ${realName} 👋` : 'Hola 👋';
  const venc = expires && daysLeft(expires) <= 0 ? ` el ${fmtDay(expires)}` : '';
  const pay = typeof Pagos !== 'undefined' && docId ? Pagos.payText(docId) : '';
  const link = `${WEB_URL}contratar/?combo=${encodeURIComponent(docId)}&renovar=1`;
  if (isTrial) {
    const base = `${hola}\n\nSu *prueba* de *${title}* venció${venc}.\n\n¿Le gustó? Active el plan completo aquí 👇\n${link}`;
    if (pay) return `${base}\n\n${pay}\n\nTambién puede enviarnos el comprobante por aquí. ¡Gracias!`;
    return `${base}\n\nTambién puede pagar al número *${PAY_PHONE}* y enviarnos el comprobante por aquí. ¡Gracias!`;
  }
  if (pay) return `${hola}\n\nLe informamos que su servicio *${title}* ha vencido${venc}.\n\n${pay}\n\n📲 Renueve aquí: elija su combo, suba su comprobante y se activa al instante 👇\n${link}\n\nTambién puede enviarnos el comprobante por aquí. ¡Gracias por su preferencia!`;
  return `${hola}\n\nLe informamos que su servicio *${title}* ha vencido${venc}.\n\nSi desea renovar nuestro servicio puede pagar al número *${PAY_PHONE}*. Cuando pague, envíenos su comprobante por aquí. ¡Gracias por su preferencia!`;
}
function initial(nameOrEmail) { return (String(nameOrEmail || '?').trim()[0] || '?').toUpperCase(); }
const AV_COLORS = ['#7b1fa2', '#1a73e8', '#188038', '#e8710a', '#c5221f', '#00897b', '#5e35b1', '#d81b60', '#3949ab', '#6d4c41'];
function avColor(s) { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AV_COLORS[h % AV_COLORS.length]; }
function avatar(nameOrEmail, key, cls = '') { return `<div class="avatar ${cls}" style="background:${avColor(key || nameOrEmail)}">${esc(initial(nameOrEmail))}</div>`; }
function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }
function rid() { return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, ''); }

// ===================================================================== iconos (Material)
const P = {
  menu: 'M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  undo: 'M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z',
  redo: 'M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z',
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  personAdd: 'M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  more: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  grid: 'M3 3v8h8V3H3zm6 6H5V5h4v4zm-6 4v8h8v-8H3zm6 6H5v-4h4v4zm4-16v8h8V3h-8zm6 6h-4V5h4v4zm-6 4v8h8v-8h-8zm6 6h-4v-4h4v4z',
  list: 'M3 14h4v-4H3v4zm0 5h4v-4H3v4zM3 9h4V5H3v4zm5 5h13v-4H8v4zm0 5h13v-4H8v4zM8 5v4h13V5H8z',
  people: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  download: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
  code: 'M9.4 16.6 4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0 4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z',
  video: 'M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z',
  image: 'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z',
  link: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  table: 'M3 3v18h18V3H3zm8 16H5v-6h6v6zm0-8H5V5h6v6zm8 8h-6v-6h6v6zm0-8h-6V5h6v6z',
  hr: 'M4 11h16v2H4z',
  bold: 'M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z',
  italic: 'M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z',
  underline: 'M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z',
  strike: 'M10 19h4v-3h-4v3zM5 4v3h5v3h4V7h5V4H5zM3 14h18v-2H3v2z',
  ul: 'M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z',
  ol: 'M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z',
  alignL: 'M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z',
  alignC: 'M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z',
  alignR: 'M3 21h18v-2H3v2zm6-4h12v-2H9v2zm-6-4h18v-2H3v2zm6-4h12V7H9v2zM3 3v2h18V3H3z',
  color: 'M2 20h20v4H2v-4zm3.49-3h2.42l1.27-3.58h5.65L16.09 17h2.42L13.25 3h-2.5L5.49 17zm4.42-5.61 2.03-5.79h.12l2.03 5.79H9.91z',
  fill: 'M16.56 8.94 7.62 0 6.21 1.41l2.38 2.38-5.15 5.15a1.49 1.49 0 0 0 0 2.12l5.5 5.5c.29.29.68.44 1.06.44s.77-.15 1.06-.44l5.5-5.5c.59-.58.59-1.53 0-2.12zM5.21 10 10 5.21 14.79 10H5.21zM19 11.5s-2 2.17-2 3.5c0 1.1.9 2 2 2s2-.9 2-2c0-1.33-2-3.5-2-3.5zM2 20h20v4H2v-4z',
  clear: 'M3.27 5 2 6.27l6.97 6.97L6.5 19h3l1.57-3.66L16.73 21 18 19.73 3.55 5.27 3.27 5zM6 5v.18L8.82 8h2.4l-.72 1.68 2.1 2.1L14.21 8H20V5H6z',
  indentMore: 'M3 21h18v-2H3v2zM3 8v8l4-4-4-4zm8 9h10v-2H11v2zM3 3v2h18V3H3zm8 6h10V7H11v2zm0 4h10v-2H11v2z',
  indentLess: 'M11 17h10v-2H11v2zm-8-5 4 4V8l-4 4zm0 9h18v-2H3v2zM3 3v2h18V3H3zm8 6h10V7H11v2zm0 4h10v-2H11v2z',
  drop: 'M7 10l5 5 5-5z',
  lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z',
  eye: 'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z',
  clock: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
  key: 'M12.65 10A5.99 5.99 0 0 0 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6a5.99 5.99 0 0 0 5.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z',
  inbox: 'M19 3H4.99c-1.11 0-1.98.89-1.98 2L3 19c0 1.1.88 2 1.99 2H19c1.1 0 2-.9 2-2V5c0-1.11-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H4.99V5H19v10z',
  refresh: 'M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
  info: 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
  share: 'M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z',
  upload: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm4 18H6V4h7v5h5v11zM8 15.01l1.41 1.41L11 14.84V19h2v-4.16l1.59 1.59L16 15.01 12.01 11 8 15.01z',
  shield: 'M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
  doc: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  rename: 'M18.41 5.8 17.2 4.59c-.78-.78-2.05-.78-2.83 0l-2.68 2.68L3 15.96V20h4.04l8.74-8.74 2.63-2.63c.79-.78.79-2.05 0-2.83zM6.21 18H5v-1.21l8.66-8.66 1.21 1.21L6.21 18zM11 20l4-4h6v4H11z',
  removeUser: 'M14 8c0-2.21-1.79-4-4-4S6 5.79 6 8s1.79 4 4 4 4-1.79 4-4zm3 2v2h6v-2h-6zM2 18v2h16v-2c0-2.66-5.33-4-8-4s-8 1.34-8 4z',
  play: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z',
  title: 'M5 4v3h5.5v12h3V7H19V4z',
  chat: 'M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z',
  phone: 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z',
  money: 'M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z',
  paste: 'M19 2h-4.18C14.4.84 13.3 0 12 0c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 18H5V4h2v3h10V4h2v16z',
  block: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9A7.902 7.902 0 0 1 4 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1A7.902 7.902 0 0 1 20 12c0 4.42-3.58 8-8 8z',
  moon: 'M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z',
  sun: 'M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0a.996.996 0 0 0 0-1.41l-1.06-1.06zm1.06-10.96a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z',
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
// logo de Streaming Nicaragua (pantalla de TV con botón de play)
function docIcon() {
  return `<svg viewBox="0 0 30 36" aria-hidden="true"><defs><linearGradient id="stg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e50914"/><stop offset="1" stop-color="#7b1fa2"/></linearGradient></defs><rect x="0" y="3" width="30" height="30" rx="8" fill="url(#stg)"/><rect x="4.5" y="9" width="21" height="14" rx="3" fill="none" stroke="#fff" stroke-width="2"/><path d="M12.6 12.4v7.2l6-3.6z" fill="#fff"/><path d="M11 27.5h8" stroke="#ffe082" stroke-width="2.2" stroke-linecap="round"/></svg>`;
}

// ===================================================================== avisos
let snackTimer = 0;
function snack(msg, ms = 3200) {
  const s = $('#snack'); s.textContent = msg; s.classList.add('show');
  clearTimeout(snackTimer); snackTimer = setTimeout(() => s.classList.remove('show'), ms);
}

// ===================================================================== servidor (Supabase)
function errText(data, status) {
  let m = '';
  if (data && typeof data === 'object') m = data.msg || data.message || data.error_description || data.error || '';
  else if (typeof data === 'string') m = data;
  const map = [
    [/invalid login credentials/i, 'Correo o contraseña incorrectos.'],
    [/already registered|already been registered|user already exists/i, 'Ese correo ya tiene una cuenta. Inicia sesión.'],
    [/password should be at least|weak password/i, 'La contraseña debe tener al menos 6 caracteres.'],
    [/unable to validate email|invalid format|email address .* is invalid/i, 'Escribe un correo válido.'],
    [/email not confirmed/i, 'Falta confirmar el correo de esta cuenta.'],
    [/rate limit|too many/i, 'Demasiados intentos. Espera un momento y vuelve a intentar.'],
    [/payload too large|maximum allowed size|exceeded the maximum/i, 'El archivo pasa de 50 MB.'],
    [/mime type .* is not supported|invalid_mime/i, 'Ese tipo de archivo no se puede subir.'],
    [/row-level security|permission denied|not allowed|unauthorized/i, 'No tienes permiso para hacer eso.'],
    [/jwt expired/i, 'La sesión venció. Vuelve a entrar.'],
    [/duplicate key/i, 'Ese correo ya estaba aprobado.'],
  ];
  for (const [re, t] of map) if (re.test(m)) return t;
  if (m && /[áéíóúñ¿¡]|^[A-ZÁÉÍÓÚ][a-záéíóú]+ /.test(m) && !/[a-z]+_[a-z]+/.test(m)) return m; // ya viene en español (funciones del servidor)
  return m ? `Error del servidor (${status}): ${m}` : `Error del servidor (${status}).`;
}

const Auth = {
  s: store.get('hd_session', null),
  refreshing: null,
  get user() { return this.s && this.s.user; },
  get email() { return ((this.user && this.user.email) || '').toLowerCase(); },
  get name() { const m = (this.user && this.user.user_metadata) || {}; return m.name || this.email.split('@')[0]; },
  get uid() { return this.user && this.user.id; },
  set(s) {
    this.s = {
      access_token: s.access_token, refresh_token: s.refresh_token,
      expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
      user: s.user || (this.s && this.s.user),
    };
    store.set('hd_session', this.s);
  },
  clear() { this.s = null; store.del('hd_session'); },
  async call(path, body) {
    let r;
    try {
      r = await fetch(`${SB_URL}/auth/v1/${path}`, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch (e) { throw new Error('Sin conexión a Internet.'); }
    let data = null; try { data = await r.json(); } catch (e) {}
    if (!r.ok) { const err = new Error(errText(data, r.status)); err.status = r.status; throw err; }
    return data;
  },
  async signIn(email, password) { this.set(await this.call('token?grant_type=password', { email, password })); },
  async signUp(email, password, name) {
    const d = await this.call('signup', { email, password, data: { name } });
    if (d && d.access_token) this.set(d);
    else await this.signIn(email, password);
  },
  async signInGuest() { this.set(await this.call('signup', { data: {} })); },
  async refresh() {
    if (!this.s) throw new Error('Inicia sesión.');
    if (!this.refreshing) {
      this.refreshing = this.call('token?grant_type=refresh_token', { refresh_token: this.s.refresh_token })
        .then((d) => this.set(d))
        .catch((e) => { if (e.status === 400 || e.status === 401 || e.status === 403) { this.clear(); setTimeout(() => go('login'), 0); } throw e; })
        .finally(() => { this.refreshing = null; });
    }
    return this.refreshing;
  },
  async token() {
    if (!this.s) throw new Error('Inicia sesión.');
    if (this.s.expires_at - 90 < Date.now() / 1000) await this.refresh();
    return this.s.access_token;
  },
  async signOut() {
    try { const t = this.s && this.s.access_token; if (t) await fetch(`${SB_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + t } }); } catch (e) {}
    this.clear();
  },
};

async function api(path, opt = {}, retry = true) {
  const t = await Auth.token();
  const h = Object.assign({ apikey: SB_KEY, Authorization: 'Bearer ' + t, 'x-client-info': 'hd/1 dev:' + Device.id }, opt.headers || {});
  let body = opt.body;
  if (body !== undefined && !(body instanceof Blob)) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  if (opt.prefer) h.Prefer = opt.prefer;
  let r;
  try { r = await fetch(SB_URL + path, { method: opt.method || 'GET', headers: h, body }); } catch (e) { throw new Error('Sin conexión a Internet.'); }
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  if ((r.status === 401 || (data && /jwt expired/i.test(data.message || data.msg || ''))) && retry) { await Auth.refresh(); return api(path, opt, false); }
  if (!r.ok) { const err = new Error(errText(data, r.status)); err.status = r.status; throw err; }
  return data;
}
const db = {
  select: (table, q) => api(`/rest/v1/${table}?${q}`),
  insert: (table, row) => api(`/rest/v1/${table}`, { method: 'POST', body: row, prefer: 'return=representation' }),
  upsert: (table, row) => api(`/rest/v1/${table}`, { method: 'POST', body: row, prefer: 'return=representation,resolution=merge-duplicates' }),
  update: (table, q, patch) => api(`/rest/v1/${table}?${q}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }),
  remove: (table, q) => api(`/rest/v1/${table}?${q}`, { method: 'DELETE' }),
  rpc: (fn, args) => api(`/rest/v1/rpc/${fn}`, { method: 'POST', body: args || {} }),
};
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');
const files = {
  cache: new Map(),
  async sign(paths) {
    const now = Date.now(), out = {}, need = [];
    for (const p of paths) { const c = this.cache.get(p); if (c && c.exp > now + 600000) out[p] = c.url; else need.push(p); }
    if (need.length) {
      const res = await api(`/storage/v1/object/sign/${BUCKET}`, { method: 'POST', body: { expiresIn: 21600, paths: need } });
      for (const r of res || []) {
        if (r && r.signedURL) {
          const url = SB_URL + '/storage/v1' + (r.signedURL.startsWith('/') ? '' : '/') + r.signedURL;
          this.cache.set(r.path, { url, exp: now + 21600000 }); out[r.path] = url;
        }
      }
    }
    return out;
  },
  async upload(path, file, onProgress) {
    const t = await Auth.token();
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', `${SB_URL}/storage/v1/object/${BUCKET}/${encPath(path)}`);
      x.setRequestHeader('apikey', SB_KEY);
      x.setRequestHeader('Authorization', 'Bearer ' + t);
      x.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      x.setRequestHeader('x-upsert', 'false');
      x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => {
        if (x.status >= 200 && x.status < 300) resolve(path);
        else { let d = null; try { d = JSON.parse(x.responseText); } catch (e) {} reject(new Error(errText(d, x.status))); }
      };
      x.onerror = () => reject(new Error('Sin conexión a Internet.'));
      x.send(file);
    });
  },
  async removeFolder(docId) {
    try {
      const list = await api(`/storage/v1/object/list/${BUCKET}`, { method: 'POST', body: { prefix: docId + '/', limit: 1000 } });
      const names = (list || []).filter((o) => o && o.name).map((o) => `${docId}/${o.name}`);
      if (names.length) await api(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: names } });
    } catch (e) { /* si falla, el documento igual se borra */ }
  },
};

// ===================================================================== HTML de los documentos
const BASE_STYLE = `body{font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#202124;background:#fff;margin:0 auto;padding:28px 22px 60px;max-width:820px;word-wrap:break-word}
h1{font-size:28px;font-weight:400;margin:.4em 0}h2{font-size:22px;font-weight:400;margin:.6em 0 .3em}h3{font-size:18px;margin:.6em 0 .3em}
img,video{max-width:100%;height:auto}video{display:block;width:100%;border-radius:8px;background:#000}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #dadce0;padding:6px 8px;vertical-align:top}
blockquote{border-left:3px solid #dadce0;margin:0;padding-left:14px;color:#5f6368}a{color:#1a73e8}hr{border:0;border-top:1px solid #dadce0;margin:18px 0}
.hd-title{font-size:34px;margin:.2em 0}.hd-subtitle{font-size:18px;color:#5f6368;margin:0 0 .8em}`;

function wrapDoc(title, body, extraStyle = '') {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
${BASE_STYLE}${extraStyle ? '\n' + extraStyle : ''}
</style>
</head>
<body>
${body}
</body>
</html>`;
}
const TEMPLATES = [
  { id: 'blank', name: 'En blanco', desc: 'Documento vacío', make: (t) => wrapDoc(t, '<p><br></p>') },
  {
    id: 'blank-dark', name: 'En blanco · fondo oscuro', desc: 'Todos lo verán con fondo oscuro',
    make: (t) => wrapDoc(t, '<p><br></p>', 'body{background:#1f1f1f;color:#e8eaed}a{color:#8ab4f8}h1,h2,h3{color:#fff}td,th,hr{border-color:#5f6368}blockquote{color:#bdc1c6;border-color:#5f6368}.hd-subtitle{color:#bdc1c6}'),
  },
  {
    id: 'video', name: 'Página con video', desc: 'Título, texto y espacio para un video',
    make: (t) => wrapDoc(t, `<h1 class="hd-title">${esc(t)}</h1>\n<p class="hd-subtitle">Escribe aquí una descripción corta.</p>\n<p>Toca <b>+</b> arriba y elige <b>Video de la galería</b> para agregar tu video aquí abajo.</p>\n<p><br></p>`),
  },
  {
    id: 'promo', name: 'Anuncio / promoción', desc: 'Página llamativa con encabezado de color',
    make: (t) => wrapDoc(t, `<div class="banner"><h1>${esc(t)}</h1><p>¡Oferta especial por tiempo limitado!</p></div>\n<h2>¿Qué incluye?</h2>\n<ul><li>Primer punto</li><li>Segundo punto</li><li>Tercer punto</li></ul>\n<p class="nota">Escríbenos para más información.</p>`,
      `.banner{background:linear-gradient(135deg,#1a73e8,#7b1fa2);color:#fff;border-radius:16px;padding:28px 22px;margin-bottom:20px}.banner h1{margin:0 0 6px;font-weight:700}.banner p{margin:0;font-size:18px}.nota{background:#fef7e0;border-radius:10px;padding:12px 14px}`),
  },
  {
    id: 'code', name: 'Código HTML', desc: 'Empieza escribiendo HTML a mano', code: true,
    make: (t) => wrapDoc(t, `<h1>${esc(t)}</h1>\n<p>Edita este código como quieras.</p>`),
  },
];

const tpl = (id) => TEMPLATES.find((t) => t.id === id);
const parseHtml = (html) => new DOMParser().parseFromString(html || '', 'text/html');
const serialize = (d) => '<!DOCTYPE html>\n' + d.documentElement.outerHTML;
function ensureDoc(html, title) {
  const s = String(html || '').trim();
  if (!s) return TEMPLATES[0].make(title || 'Documento sin título');
  if (/<html[\s>]/i.test(s)) return s;
  return wrapDoc(title || 'Documento sin título', s);
}
async function resolveMedia(d) {
  const nodes = $$('[data-hd-src]', d), posters = $$('[data-hd-poster]', d);
  if (!nodes.length && !posters.length) return;
  let urls = {};
  const paths = [...new Set(nodes.map((n) => n.getAttribute('data-hd-src')).concat(posters.map((n) => n.getAttribute('data-hd-poster'))))];
  try { for (let i = 0; i < paths.length; i += 100) Object.assign(urls, await files.sign(paths.slice(i, i + 100))); } catch (e) { snack('No se pudieron cargar los videos: ' + e.message); }
  for (const n of nodes) { const u = urls[n.getAttribute('data-hd-src')]; if (u) n.setAttribute('src', u); }
  for (const n of posters) { const u = urls[n.getAttribute('data-hd-poster')]; if (u) n.setAttribute('poster', u); }
}
function stripMedia(d) {
  for (const n of $$('[data-hd-src]', d)) n.removeAttribute('src');
  for (const n of $$('[data-hd-poster]', d)) n.removeAttribute('poster');
}

// ---- documentos grandes: si el HTML pasa de este tamaño se guarda como archivo en el almacenamiento
const BIG_HTML = 3 * 1024 * 1024;
const MAX_IMPORT = 40 * 1024 * 1024;
async function loadContent(row) {
  if (row.content_path) {
    const urls = await files.sign([row.content_path]);
    const u = urls[row.content_path];
    if (!u) throw new Error('No se pudo abrir el archivo del documento.');
    let r;
    try { r = await fetch(u); } catch (e) { throw new Error('Sin conexión a Internet.'); }
    if (!r.ok) throw new Error('No se pudo descargar el documento (' + r.status + ').');
    row.content = await r.text();
  }
  row.content = ensureDoc(row.content, row.title);
  return row;
}
// Guarda el HTML (en la base de datos o, si es grande, como archivo). q = filtro para la actualización.
async function persistContent(d, html, q, onProgress) {
  const old = d.content_path || null;
  let patch;
  if (html.length > BIG_HTML) {
    const path = `${d.id}/_documento-${rid()}.html`;
    await files.upload(path, new Blob([html], { type: 'text/html' }), onProgress);
    patch = { content: '', content_path: path };
  } else {
    patch = { content: html, content_path: null };
  }
  const rows = await db.update('hd_documents', q || `id=eq.${d.id}`, patch);
  if (rows && rows.length) {
    d.content_path = patch.content_path;
    if (old && old !== patch.content_path) api(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: [old] } }).catch(() => {});
  } else if (patch.content_path) {
    api(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: [patch.content_path] } }).catch(() => {});
  }
  return rows;
}
// Saca las imágenes/videos/audios incrustados (data:...) y los sube como archivos privados.
async function extractEmbedded(doc, docId, onProgress) {
  const pairs = [['img', 'src'], ['video', 'src'], ['video', 'poster'], ['source', 'src'], ['audio', 'src'], ['input', 'src'], ['embed', 'src']];
  const items = [];
  for (const [tag, at] of pairs) for (const n of $$(tag, doc)) {
    const v = n.getAttribute(at) || '';
    if (/^data:(image|video|audio)\//i.test(v) && v.length > 40000) items.push([n, at, v]);
  }
  let done = 0, skipped = 0;
  for (const [n, at, v] of items) {
    try {
      const blob = await (await fetch(v)).blob();
      if (blob.size > MAX_FILE) { skipped++; continue; }
      const type = blob.type || 'application/octet-stream';
      const ext = (type.split('/')[1] || 'bin').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'bin';
      const path = `${docId}/${rid()}.${ext}`;
      await files.upload(path, new Blob([blob], { type }), (p) => onProgress && onProgress((done + p) / items.length));
      if (at === 'poster') { n.setAttribute('data-hd-poster', path); n.removeAttribute('poster'); }
      else { n.setAttribute('data-hd-src', path); n.removeAttribute(at); }
    } catch (e) { skipped++; }
    done++;
    onProgress && onProgress(done / items.length);
  }
  return { total: items.length, skipped };
}
function setTitleTag(d, title) {
  let t = d.querySelector('head > title');
  if (!t) { t = d.createElement('title'); d.head.prepend(t); }
  t.textContent = title;
}

const PROTECT_STYLE = `*{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}input,textarea{-webkit-user-select:text!important;user-select:text!important}`;
const PROTECT_SCRIPT = `(function(){var s=function(e){var t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'))return;e.preventDefault();};['selectstart','contextmenu','copy','cut','dragstart'].forEach(function(n){document.addEventListener(n,s,true);});document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;var h=a.getAttribute('href')||'';if(h.charAt(0)==='#')return;e.preventDefault();try{parent.postMessage({hdOpen:a.href},'*');}catch(x){}},true);})();`;

// Documento oscuro: solo cambia cómo lo ves tú en esta app (no cambia el HTML guardado).
// El marco completo se invierte con la GPU (clase .dark en el iframe); aquí solo se vuelven a invertir imágenes y videos.
const DARK_DOC_CSS = `html{background:#fff}img,video,picture,canvas,iframe,object,embed,[data-yt]>span,[style*="background-image"],[style*="background: url"],[style*="background:url"]{filter:invert(1) hue-rotate(180deg)!important}`;
const docDark = {
  // Por defecto cada documento se ve con sus colores originales; en oscuro solo si tú lo eliges
  // (o si es tu documento y tu teléfono está en modo oscuro).
  get on() {
    const v = store.get('hd_docdark', null);
    if (v !== null) return !!v;
    return !!CFG.dark && (Doc.role === 'propietario' || Doc.role === 'editor');
  },
  set on(v) { store.set('hd_docdark', !!v); },
  apply(d) {
    const old = d.getElementById('hd-dark-style'); if (old) old.remove();
    if (!this.on) return;
    const st = d.createElement('style'); st.id = 'hd-dark-style'; st.textContent = DARK_DOC_CSS;
    (d.head || d.documentElement).appendChild(st);
  },
  frame(f) { f.classList.toggle('dark', this.on); f.style.background = '#fff'; },
};

// Convierte en enlaces (azules) las direcciones escritas o pegadas como texto.
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
function linkify(d) {
  if (!d.body) return 0;
  const skip = new Set(['A', 'SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'BUTTON', 'SELECT', 'OPTION', 'TITLE']);
  const walker = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (!n.nodeValue || !/https?:\/\/|www\./i.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
      for (let p = n.parentNode; p && p !== d.body; p = p.parentNode) if (skip.has(p.nodeName)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  let count = 0;
  for (const n of nodes) {
    const text = n.nodeValue, frag = d.createDocumentFragment();
    let last = 0, found = 0; URL_RE.lastIndex = 0; let m;
    while ((m = URL_RE.exec(text))) {
      let url = m[0];
      const trail = url.match(/[.,;:!?)\]}»”]+$/); if (trail) url = url.slice(0, -trail[0].length);
      if (!url) continue;
      frag.appendChild(d.createTextNode(text.slice(last, m.index)));
      const a = d.createElement('a');
      a.href = /^www\./i.test(url) ? 'https://' + url : url;
      a.textContent = url;
      frag.appendChild(a);
      last = m.index + url.length; count++; found++;
    }
    if (!found) continue;
    frag.appendChild(d.createTextNode(text.slice(last)));
    n.parentNode.replaceChild(frag, n);
  }
  return count;
}

// espacio al final del documento para el muñequito (Nico): el documento avisa dónde está ese espacio y el robot se pinta ahí, sin tapar nada
const AG_TAIL_H = 300;
const AG_TAIL_SCRIPT = `(function(){var t=document.getElementById('hd-ag-tail');if(!t)return;var last=null,q=0;function send(){q=0;var y=Math.round(t.getBoundingClientRect().top);if(y===last)return;last=y;try{parent.postMessage({hdAgTail:y},'*');}catch(e){}}function req(){if(!q){q=1;(window.requestAnimationFrame||setTimeout)(send);}}addEventListener('scroll',req,{passive:true});addEventListener('resize',req);addEventListener('load',req);document.addEventListener('scroll',req,{passive:true,capture:true});setInterval(req,400);req();})();`;
function promoHtml() {
  const wa = 'https://wa.me/50588449696?text=' + encodeURIComponent('Hola, estuve probando y quiero contratar el combo 😊');
  return `<div style="max-width:520px;margin:28px auto 0;padding:20px 14px 40px;background:#0a0916;border-top:1px solid rgba(205,188,255,.18);font-family:system-ui,-apple-system,sans-serif;color:#efeafe;text-align:center">
    <div style="font-size:21px;font-weight:800">🍿 ¿Te gustó?</div>
    <div style="font-size:14px;color:#c3b8e0;margin:4px 0 16px">Contratá el combo completo y seguí disfrutando</div>
    <img src="${WEB_URL}promo/combo180.jpg" loading="lazy" style="width:100%;border-radius:16px;display:block;margin-bottom:12px">
    <img src="${WEB_URL}promo/combo380.jpg" loading="lazy" style="width:100%;border-radius:16px;display:block;margin-bottom:18px">
    <div style="font-size:16px;font-weight:800;margin-bottom:8px">💳 Métodos de pago</div>
    <img src="${WEB_URL}promo/pago.jpg" loading="lazy" style="width:100%;border-radius:16px;display:block;margin-bottom:18px">
    <a href="${wa}" style="display:block;background:linear-gradient(135deg,#1f9d4e,#13713a);color:#fff;font-weight:700;font-size:16px;text-decoration:none;padding:14px;border-radius:14px">💬 Contratar por WhatsApp</a>
  </div>`;
}
async function buildViewerHtml(html, opt = {}) {
  const d = parseHtml(html);
  linkify(d);
  await resolveMedia(d);
  docDark.apply(d);
  for (const im of $$('img', d)) { if (!im.hasAttribute('loading')) im.setAttribute('loading', 'lazy'); im.setAttribute('decoding', 'async'); }
  if (html.length > 400000) {
    const perf = d.createElement('style');
    perf.textContent = 'body>*{content-visibility:auto;contain-intrinsic-size:auto 120px}';
    d.head.appendChild(perf);
  }
  for (const v of $$('video', d)) { v.setAttribute('preload', 'metadata'); v.setAttribute('controlsList', 'nodownload'); v.setAttribute('disablePictureInPicture', ''); v.setAttribute('playsinline', ''); if (!v.hasAttribute('controls')) v.setAttribute('controls', ''); }
  const st = d.createElement('style'); st.textContent = PROTECT_STYLE; d.head.appendChild(st);
  const sc = d.createElement('script'); sc.textContent = PROTECT_SCRIPT; d.body.appendChild(sc);
  if (opt.agTail) {
    const tail = d.createElement('div'); tail.id = 'hd-ag-tail'; tail.setAttribute('aria-hidden', 'true');
    tail.style.cssText = `display:block;clear:both;width:100%;height:${AG_TAIL_H}px;margin:0;padding:0;border:0;background:transparent;pointer-events:none`;
    d.body.appendChild(tail);
    const ts = d.createElement('script'); ts.textContent = AG_TAIL_SCRIPT; d.body.appendChild(ts);
  }
  if (opt.promo) { const pr = d.createElement('div'); pr.innerHTML = opt.promo; d.body.appendChild(pr); }
  return serialize(d);
}

function watermarkBg(text) {
  const t = String(text).replace(/[<&>"']/g, '');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='170'><text x='150' y='95' text-anchor='middle' transform='rotate(-24 150 85)' font-family='Arial, sans-serif' font-size='15' fill='rgba(120,120,120,0.33)'>${t}</text></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

// ===================================================================== capas (hojas, diálogos) y botón atrás
const layers = [];
function pushLayer(node, onClose) {
  $('#layers').appendChild(node);
  const L = { node, onClose, close: () => closeLayer(L) };
  layers.push(L);
  return L;
}
function closeLayer(L) {
  const i = layers.indexOf(L); if (i < 0) return;
  layers.splice(i, 1); L.node.remove();
  if (L.onClose) L.onClose();
}
let closingAllLayers = false;
function closeAllLayers() { closingAllLayers = true; try { while (layers.length) closeLayer(layers[layers.length - 1]); } finally { closingAllLayers = false; } }

function sheet({ title, sub, icon, items, body }) {
  const node = el(`<div class="layer"><div class="scrim"></div><div class="sheet"><div class="sheet-handle"></div></div></div>`);
  const sh = $('.sheet', node);
  if (title) sh.appendChild(el(`<div class="sheet-title">${icon || ''}<span>${esc(title)}</span></div>`));
  if (sub) sh.appendChild(el(`<div class="sheet-sub">${esc(sub)}</div>`));
  if (body) sh.appendChild(body);
  const L = pushLayer(node);
  for (const it of items || []) {
    if (it === '-') { sh.appendChild(el('<div class="sheet-div"></div>')); continue; }
    if (!it || it.hidden) continue;
    const b = el(`<button class="sheet-item ${it.danger ? 'danger' : ''}">${it.icon ? ic(it.icon) : ''}<div>${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</div></button>`);
    b.addEventListener('click', () => { L.close(); it.onClick && it.onClick(); });
    sh.appendChild(b);
  }
  $('.scrim', node).addEventListener('click', () => L.close());
  return L;
}

function dialog({ title, text, body, actions, dismiss = true, onClose }) {
  const node = el(`<div class="layer center"><div class="scrim"></div><div class="dialog">${title ? `<h2>${esc(title)}</h2>` : ''}${text ? `<p>${esc(text)}</p>` : ''}</div></div>`);
  const dg = $('.dialog', node);
  if (body) dg.appendChild(body);
  const row = el('<div class="dialog-actions"></div>');
  const L = pushLayer(node, onClose);
  for (const a of actions || []) {
    const b = el(`<button class="${a.primary ? 'btn-filled' : 'btn-text'} ${a.danger ? 'danger' : ''}">${esc(a.label)}</button>`);
    b.addEventListener('click', async () => {
      if (a.onClick) { const r = await a.onClick(b); if (r === false) return; }
      L.close();
    });
    row.appendChild(b);
  }
  if ((actions || []).length) dg.appendChild(row);
  if (dismiss) $('.scrim', node).addEventListener('click', () => L.close());
  L.dismissable = dismiss;
  return L;
}
function confirmBox(title, text, okLabel = 'Aceptar', danger = false) {
  return new Promise((res) => {
    let v = false;
    dialog({ title, text, onClose: () => res(v), actions: [{ label: 'Cancelar' }, { label: okLabel, primary: !danger, danger, onClick: () => { v = true; } }] });
  });
}
function promptBox({ title, text, label, value = '', placeholder = '', ok = 'Aceptar', type = 'text', multiline = false, validate }) {
  return new Promise((res) => {
    let v = null;
    const body = el(`<div><label class="field">${label ? `<span>${esc(label)}</span>` : ''}${multiline ? '<textarea></textarea>' : `<input type="${type}" autocomplete="off" spellcheck="false">`}</label><p class="form-err" style="margin-top:-6px"></p></div>`);
    const inp = $('input,textarea', body); inp.value = value; inp.placeholder = placeholder;
    const err = $('.form-err', body);
    const submit = () => {
      const val = inp.value.trim();
      const m = validate ? validate(val) : '';
      if (m) { err.textContent = m; return false; }
      v = val; return true;
    };
    const L = dialog({ title, text, body, onClose: () => res(v), actions: [{ label: 'Cancelar' }, { label: ok, primary: true, onClick: () => submit() }] });
    if (!multiline) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (submit()) L.close(); } });
    setTimeout(() => { inp.focus(); if (!multiline) inp.select(); }, 60);
  });
}
// ===================================================================== leer el nombre del cliente en la foto del pago
const FotoTexto = {
  waits: {},
  native() { return !!(window.Android && window.Android.readImageText); },
  // en la app: lector de Google en el celular (rápido); en la página web: el lector de pagos.js (más lento)
  can() { return this.native() || typeof OCR !== 'undefined'; },
  // Achica la foto (máx. 1600 px) y la manda a Google ML Kit en el celular
  async read(file) {
    if (!file) return '';
    if (!this.native()) { try { return typeof OCR !== 'undefined' ? await OCR.read(file) : ''; } catch (e) { return ''; } }
    const b64 = await new Promise((res) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.88).split(',')[1] || '');
      };
      img.onerror = () => { URL.revokeObjectURL(url); res(''); };
      img.src = url;
    });
    if (!b64) return '';
    const id = 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    return new Promise((res) => {
      const t = setTimeout(() => { delete this.waits[id]; res(''); }, 20000);
      this.waits[id] = (text) => { clearTimeout(t); delete this.waits[id]; res(text || ''); };
      try { window.Android.readImageText(CFG.token || '', id, b64); } catch (e) { this.waits[id](''); }
    });
  },
};
window.hdOcr = (id, text) => { const f = FotoTexto.waits[id]; if (f) f(text); };

// Tu nombre (el de quien recibe los pagos): nunca se toma como nombre del cliente.
const OWNER_NAMES = ['Javier de Jesús Flores Sánchez'];
function ownerNames() {
  const holder = (typeof Pagos !== 'undefined' && Pagos.holder) || '';
  return [Auth.name, holder, ...OWNER_NAMES].filter(Boolean).join(' ');
}
// Busca en el texto del recibo el nombre de quien pagó (no el tuyo, que es quien recibe).
function nameFromReceipt(text, ownerName) {
  const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const lines = String(text || '').split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const owner = strip(ownerName || '').split(/\s+/).filter((w) => w.length > 2);
  const STOP = /\b(banco|bancentro|banpro|lafise|bac|avanz|ficohsa|bdf|credomatic|tigo|claro|money|billetera|transferencia|transferiste|enviaste|pagaste|recibiste|depositaste|transaccion|comprobante|exitosa|exitoso|cuenta|ahorro|corriente|cordobas|dolares|monto|total|fecha|hora|referencia|numero|codigo|concepto|descripcion|detalle|pago|pagos|envio|enviado|recibido|recarga|saldo|comision|nicaragua|managua|aprobada|aprobado|autorizacion|operacion|servicio|cliente|nombre|titular|origen|destino|beneficiario|para|desde|propia|tercero|terceros|ach|sinpe|internet|movil|app|compartir|descargar|inicio|cerrar|gracias|combo|streaming|netflix)\b/;
  const looksName = (s) => {
    const c = s.replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñÜü]+|[^A-Za-zÁÉÍÓÚÑáéíóúñÜü.]+$/g, '').replace(/\.$/, '').trim();
    if (!c || /\d|@|\$|%|#|\*/.test(s)) return '';
    const w = c.split(/\s+/);
    if (w.length < 2 || w.length > 5 || c.length < 5 || c.length > 50) return '';
    if (!w.every((x) => /^[A-Za-zÁÉÍÓÚÑáéíóúñÜü][A-Za-zÁÉÍÓÚÑáéíóúñÜü'.-]*$/.test(x))) return '';
    if (STOP.test(strip(c))) return '';
    const sw = strip(c).split(/\s+/);
    if (owner.length && sw.filter((x) => owner.includes(x)).length >= Math.min(2, owner.length)) return ''; // es tu nombre
    return c;
  };
  const nice = (s) => s.toLowerCase().replace(/(^|[\s'-])([a-záéíóúñü])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Los|Las|Y)\b/g, (m) => m.toLowerCase()).replace(/^./, (m) => m.toUpperCase());
  const PAYER = /^(de|desde|ordenante|remitente|enviad[oa] por|pagad[oa] por|realizad[oa] por|depositante|emisor|titular|nombre del titular|nombre del cliente|nombre del remitente|nombre del ordenante|cliente|cuenta origen|cuenta de origen|origen|nombre)\b\s*[:\-]?\s*(.*)$/i;
  const PAYEE = /^(para|a|beneficiario|destinatario|destino|cuenta destino|cuenta de destino|enviad[oa] a|recibe|nombre del beneficiario|nombre del destinatario)\b/i;
  // 1) junto a una palabra como «De:», «Ordenante», «Remitente»…
  for (let i = 0; i < lines.length; i++) {
    const m = strip(lines[i]).match(PAYER);
    if (!m || PAYEE.test(strip(lines[i]))) continue;
    const rest = lines[i].slice(lines[i].length - m[2].length);
    const cand = looksName(rest) || (lines[i + 1] && !PAYEE.test(strip(lines[i + 1])) && looksName(lines[i + 1])) || (lines[i + 2] && !PAYEE.test(strip(lines[i + 1] || '')) && looksName(lines[i + 2]));
    if (cand) return nice(cand);
  }
  // 2) si en todo el recibo hay un solo nombre de persona (que no sea el tuyo), ese es
  const skip = new Set();
  lines.forEach((l, i) => { if (PAYEE.test(strip(l))) { skip.add(i); skip.add(i + 1); } });
  const found = [...new Set(lines.filter((l, i) => !skip.has(i)).map(looksName).filter(Boolean).map((x) => strip(x)))];
  if (found.length === 1) return nice(lines.map(looksName).find((x) => x && strip(x) === found[0]));
  return '';
}

// Pide nombre y celular del cliente. Devuelve { name, phone } o null si cancela.
function clientBox({ title = 'Datos del cliente', text = '', name = '', phone = '', ok = 'Guardar', skip = '', photo = false } = {}) {
  return new Promise((res) => {
    let v = null, file = null;
    const withPhoto = photo && typeof Pagos !== 'undefined';
    const body = el(`<div>
      <label class="field"><span>Nombre del cliente</span><input class="c-name" maxlength="80" autocomplete="off" placeholder="Ej. María López"></label>
      <div class="field"><span>Celular (WhatsApp)</span><div class="phone-row"><input class="c-phone" type="tel" inputmode="tel" maxlength="25" autocomplete="off" placeholder="Ej. 8844 9696"><button type="button" class="btn-tonal paste-btn">${ic('paste')}Pegar</button></div></div>
      ${withPhoto ? `<label class="pay-tile c-photo" style="min-height:76px;margin-bottom:10px">${ic('camera')}<b>Foto del pago (opcional)</b><small>Queda guardada como registro</small><input type="file" accept="image/*" hidden></label><p class="ocr-warn" hidden></p>` : ''}
      <p class="form-err" style="margin-top:-6px"></p></div>`);
    if (withPhoto) {
      const t = $('.c-photo', body), fi = $('input', t);
      let autoName = '';
      fi.addEventListener('change', async () => {
        if (!(fi.files && fi.files[0])) return;
        file = fi.files[0]; t.classList.add('done'); $('b', t).textContent = 'Foto del pago lista';
        const sm = $('small', t), warn = $('.ocr-warn', body);
        sm.textContent = file.name || 'Toque para cambiarla';
        warn.hidden = true;
        // el nombre se pone solo: se lee del recibo (nunca se toma tu nombre)
        if (!FotoTexto.can() || (nIn.value.trim() && nIn.value.trim() !== autoName)) return;
        const mine = file;
        sm.textContent = FotoTexto.native() ? 'Leyendo el nombre en el recibo…' : 'Leyendo el nombre en el recibo… (puede tardar)';
        const found = nameFromReceipt(await FotoTexto.read(file), ownerNames());
        if (file !== mine) return;
        if (found && (!nIn.value.trim() || nIn.value.trim() === autoName)) {
          nIn.value = found; autoName = found;
          sm.textContent = '✓ Nombre leído del recibo. Revísalo.';
          nIn.classList.add('auto-filled'); setTimeout(() => nIn.classList.remove('auto-filled'), 1800);
          if (!pIn.value.trim()) pIn.focus();
        } else if (!found) {
          // el recibo no trae el nombre del cliente (solo el tuyo): avisar para buscarlo
          sm.textContent = file.name || 'Foto lista';
          if (autoName && nIn.value.trim() === autoName) { nIn.value = ''; autoName = ''; }
          warn.textContent = '⚠️ Este recibo no trae el nombre del cliente. Búscalo en el chat de WhatsApp y escríbelo aquí.';
          warn.hidden = false;
          snack('El recibo no trae el nombre del cliente. Escríbelo tú.', 4000);
          nIn.focus();
        } else sm.textContent = file.name || 'Foto lista';
      });
    }
    const nIn = $('.c-name', body), pIn = $('.c-phone', body), err = $('.form-err', body);
    nIn.value = name; pIn.value = phone ? fmtPhone(phone) : '';
    $('.paste-btn', body).addEventListener('click', async () => {
      const t = await readClip(), p = phoneFrom(t);
      if (p) { pIn.value = fmtPhone(p); err.textContent = ''; snack('Número pegado.'); }
      else err.textContent = t.trim() ? 'Lo copiado no parece un número de celular.' : 'No hay ningún número copiado. Cópialo en WhatsApp y vuelve a tocar Pegar.';
    });
    const submit = () => {
      const p = normPhone(pIn.value);
      if (p.length < 8) { err.textContent = 'Escribe el número de celular (8 dígitos).'; pIn.focus(); return false; }
      v = { name: nIn.value.trim().slice(0, 80), phone: p, file }; return true;
    };
    const actions = [skip ? { label: skip, onClick: () => { v = { name: '', phone: '' }; } } : { label: 'Cancelar' }, { label: ok, primary: true, onClick: () => submit() }];
    const L = dialog({ title, text, body, onClose: () => res(v), actions });
    pIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (submit()) L.close(); } });
    setTimeout(() => (name ? pIn : nIn).focus(), 60);
  });
}
// Cambiar la fecha de vencimiento: sumar o quitar días/meses, o elegir la fecha. Devuelve la fecha (ISO) o null.
function dueDialog({ title = 'Cambiar fecha de vencimiento', name = '', due = null } = {}) {
  return new Promise((res) => {
    let v = null;
    let cur = due ? new Date(due) : new Date();
    const toInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const body = el(`<div>
      <p style="margin-top:0">${name ? `<b>${esc(name)}</b><br>` : ''}Ahora: ${due ? esc(dueText(due)) : 'sin fecha'}</p>
      <div class="due-btns">
        <button type="button" class="btn-tonal" data-m="-1">−1 mes</button><button type="button" class="btn-tonal" data-d="-7">−1 semana</button><button type="button" class="btn-tonal" data-d="-1">−1 día</button>
        <button type="button" class="btn-tonal" data-d="1">+1 día</button><button type="button" class="btn-tonal" data-d="7">+1 semana</button><button type="button" class="btn-tonal" data-m="1">+1 mes</button>
        <button type="button" class="btn-tonal" data-h="1">+1 h</button><button type="button" class="btn-tonal" data-h="3">+3 h</button><button type="button" class="btn-tonal" data-h="6">+6 h</button><button type="button" class="btn-tonal" data-h="12">+12 h</button>
      </div>
      <label class="field"><span>Nueva fecha</span><input type="date" class="inp due-inp"></label>
      <p class="due-prev"></p></div>`);
    const inp = $('.due-inp', body), prev = $('.due-prev', body);
    const show = () => {
      inp.value = toInput(cur);
      const past = cur.getTime() <= Date.now();
      const soon = !past && cur.getTime() - Date.now() < 2 * 86400000;
      const txt = soon ? timeLeftText(cur.toISOString()) : dueText(cur.toISOString());
      prev.innerHTML = `<b class="${past ? 'st-off' : dueCls(cur.toISOString())}">${esc(txt)}</b>${past ? '<br><small>Con esta fecha queda vencido: verá la pantalla de cobro.</small>' : ''}`;
    };
    for (const b of $$('.due-btns button', body)) b.addEventListener('click', () => {
      const d = new Date(cur);
      if (b.dataset.m) { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + Number(b.dataset.m)); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
      else if (b.dataset.h) d.setHours(d.getHours() + Number(b.dataset.h));
      else d.setDate(d.getDate() + Number(b.dataset.d));
      cur = d; show();
    });
    inp.addEventListener('change', () => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(inp.value);
      if (!m) return;
      const d = new Date(cur); d.setFullYear(+m[1], +m[2] - 1, +m[3]);
      if (d.getTime() <= Date.now() && toInput(d) === toInput(new Date())) d.setHours(23, 59, 0, 0); // hoy: hasta el final del día
      cur = d; show();
    });
    show();
    dialog({ title, body, onClose: () => res(v), actions: [{ label: 'Cancelar' }, { label: 'Guardar fecha', primary: true, onClick: () => { v = cur.toISOString(); } }] });
  });
}
function progressBox(title) {
  const body = el(`<div><div class="progress"><div></div></div><p class="pct" style="margin:4px 0 0">0%</p></div>`);
  const L = dialog({ title, body, dismiss: false });
  return {
    set(f) { $('.progress div', body).style.width = Math.round(f * 100) + '%'; $('.pct', body).textContent = Math.round(f * 100) + '%'; },
    close() { L.close(); },
  };
}
function busy(title) { const L = dialog({ title, body: el('<div class="spinner" style="margin:16px auto"></div>'), dismiss: false }); return () => L.close(); }

// Llamado desde Android al tocar "atrás". Devuelve true si la app lo manejó.
window.hdBack = function () {
  if (layers.length) {
    const L = layers[layers.length - 1];
    if (L.dismissable === false) return true;
    L.close(); return true;
  }
  if (state.screen === 'doc') { Doc.back(); return true; }
  if (state.screen === 'home' && $('#search').value) { $('#search').value = ''; renderList(); return true; }
  return false;
};
// Llamado desde Android cuando se abre un enlace docshtml://abrir?c=CODIGO
window.hdOpenCode = function (code, key) {
  const c = String(code || '').toUpperCase();
  if (!/^[0-9A-Z]{8}$/.test(c)) return;
  const k = String(key || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
  if (k) store.set('hd_pending_key', k);
  if (!Auth.s) { store.set('hd_pending_code', c); go('login'); snack('Inicia sesión o crea tu cuenta para abrir el documento.', 5000); return; }
  openCode(c);
};
if (IS_WEB) {
  window.addEventListener('popstate', () => {
    if (!layers.length && state.screen !== 'doc') return;
    window.hdBack();
    if (layers.length || state.screen === 'doc') history.pushState({ hd: 'doc' }, '');
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) window.hdResume(); });
}
// ===================================================================== actualización automática de la app (APK)
// La página web publica version.json; si hay una versión más nueva, la app la descarga y abre el instalador.
const Updater = {
  checking: false, open: null, last: 0,
  async check(force) {
    if (!window.Android || !window.Android.versionCode || !window.Android.installUpdate || !CFG.web) return;
    if (this.checking || this.open || (!force && Date.now() - this.last < 10 * 60 * 1000)) return;
    this.checking = true; this.last = Date.now();
    try {
      const r = await fetch(CFG.web + 'version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const v = await r.json();
      const mine = Number(window.Android.versionCode()) || 0;
      if (Number(v.version) > mine) this.show(v, mine < Number(v.minimo || 0));
    } catch (e) { /* sin internet: se revisa luego */ } finally { this.checking = false; }
  },
  show(v, forced) {
    const body = el(`<div><p class="upd-notes"></p><div class="upd-prog" hidden><div class="upd-bar-bg"><i></i></div><small></small></div></div>`);
    $('.upd-notes', body).textContent = `Ya está la versión ${v.nombre || ''}. ${v.notas || ''}${forced ? ' Para seguir usando la app hay que actualizarla.' : ''}`.trim();
    let btn = null;
    const start = (b) => {
      btn = b; b.disabled = true; b.textContent = 'Descargando…';
      $('.upd-prog', body).hidden = false; this.state('descargando', 0);
      window.Android.installUpdate(CFG.token || '', CFG.web + (v.apk || 'DocsHTML.apk'));
      return false;
    };
    this.btn = () => btn;
    this.body = body;
    this.open = dialog({
      title: 'Actualización disponible', body, dismiss: !forced,
      onClose: () => { this.open = null; },
      actions: (forced ? [] : [{ label: 'Después' }]).concat([{ label: 'Actualizar', primary: true, onClick: start }]),
    });
  },
  state(st, p) {
    if (!this.body) return;
    const bar = $('.upd-bar-bg i', this.body), msg = $('.upd-prog small', this.body), b = this.btn && this.btn();
    bar.style.width = (st === 'descargando' ? p : 100) + '%';
    if (st === 'descargando') msg.textContent = `Descargando… ${p}%`;
    if (st === 'listo') { msg.textContent = 'Listo. En la ventana de Android toca «Actualizar» o «Instalar».'; if (b) { b.disabled = false; b.textContent = 'Instalar otra vez'; } }
    if (st === 'permiso') msg.textContent = 'Android pide permiso (solo la primera vez): activa «Permitir de esta fuente» para Docs HTML y vuelve con la flecha atrás.';
    if (st === 'error') { msg.textContent = 'No se pudo descargar. Revisa tu internet e intenta de nuevo.'; bar.style.width = '0'; if (b) { b.disabled = false; b.textContent = 'Reintentar'; } }
  },
};
window.hdUpdateState = (st, p) => Updater.state(st, p);

window.hdResume = function () {
  Updater.check();
  if (state.screen === 'home') loadHome(true);
  if (state.screen === 'doc') Doc.checkUpdate();
};

// ===================================================================== navegación
const state = { screen: 'login', docs: [], myShares: {}, sharedDocs: new Set(), requests: [], filter: 'all', layout: store.get('hd_layout', 'list'), openFolder: null };
function go(screen) {
  closeAllLayers();
  Bridge.secure(!(Auth.s && ADMIN_EMAILS.includes(Auth.email)));
  state.screen = screen;
  for (const s of ['login', 'home', 'doc']) $('#scr-' + s).hidden = s !== screen;
  Bridge.sel(false);
  if (screen === 'home') {
    renderAvatar(); loadHome();
    const pc = store.get('hd_pending_code', null);
    if (pc) { store.del('hd_pending_code'); setTimeout(() => openCode(pc), 300); }
    const pp = store.get('hd_pending_pay', null);
    if (pp && !pc && typeof Pagos !== 'undefined') { store.del('hd_pending_pay'); setTimeout(() => Pagos.openPay(pp === '1' ? undefined : pp), 400); }
  }
  if (screen === 'login') {
    const t = $('.seg-btn[data-tab=in]'); if (t) t.click();
    const note = $('#login-note'), pc = store.get('hd_pending_code', null), pp = store.get('hd_pending_pay', null);
    if (note) {
      note.hidden = !pc && !pp;
      if (pp && !pc) note.innerHTML = `${ic('lock')}<div>Para contratar su combo, <b>inicia sesión</b> o <b>crea tu cuenta</b> con tu correo y una contraseña.</div>`;
      if (pc) note.innerHTML = `${ic('lock')}<div>Para ver el documento que te compartieron, <b>inicia sesión</b> o <b>crea tu cuenta</b> con tu correo y una contraseña.</div>`;
    }
  }
  if (IS_WEB) {
    if (screen === 'doc') history.pushState({ hd: 'doc' }, '');
  }
}

// ===================================================================== entrar / crear cuenta
let loginTab = 'in';
function initLogin() {
  $('#login-logo').innerHTML = docIcon();
  $$('.seg-btn').forEach((b) => b.addEventListener('click', () => {
    loginTab = b.dataset.tab;
    $$('.seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    $('#f-name').hidden = loginTab !== 'up';
    $('#login-go').textContent = loginTab === 'up' ? 'Crear cuenta' : 'Iniciar sesión';
    $('#in-pass').autocomplete = loginTab === 'up' ? 'new-password' : 'current-password';
    $('#login-err').textContent = '';
  }));
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#in-email').value.trim().toLowerCase(), pass = $('#in-pass').value, name = $('#in-name').value.trim();
    const err = $('#login-err'); err.textContent = '';
    if (!SB_URL || !SB_KEY) { err.textContent = 'La app no tiene configurado el servidor.'; return; }
    if (!validEmail(email)) { err.textContent = 'Escribe un correo válido.'; return; }
    if (pass.length < 6) { err.textContent = 'La contraseña debe tener al menos 6 caracteres.'; return; }
    if (loginTab === 'up' && !name) { err.textContent = 'Escribe tu nombre.'; return; }
    const btn = $('#login-go'); btn.disabled = true; btn.textContent = 'Un momento…';
    try {
      if (loginTab === 'up') await Auth.signUp(email, pass, name); else await Auth.signIn(email, pass);
      $('#in-pass').value = '';
      go('home');
    } catch (ex) { err.textContent = ex.message; }
    finally { btn.disabled = false; btn.textContent = loginTab === 'up' ? 'Crear cuenta' : 'Iniciar sesión'; }
  });
}

// ===================================================================== lista de documentos
function renderAvatar() {
  const b = $('#btn-avatar'); b.textContent = initial(Auth.name); b.style.background = avColor(Auth.email);
}
function initHome() {
  $('#btn-menu').innerHTML = ic('menu');
  $('#fab-new').innerHTML = ic('add');
  $('#btn-menu').addEventListener('click', openDrawer);
  $('#btn-avatar').addEventListener('click', openAccount);
  $('#fab-new').addEventListener('click', openNewSheet);
  $('#search').addEventListener('input', renderList);
  $('#btn-voucher').innerHTML = ic('receipt');
  $('#btn-voucher').addEventListener('click', () => (typeof Pagos !== 'undefined' ? Pagos.checkVoucher() : null));
  $('#btn-paste').innerHTML = ic('paste');
  $('#btn-paste').addEventListener('click', async () => {
    const t = String(await readClip() || '').trim();
    if (!t) { snack('No hay nada copiado. Copia el número o la clave del cliente y vuelve a tocar Pegar.', 4000); return; }
    const ph = phoneFrom(t);
    const key = t.toUpperCase().replace(/[^0-9A-Z]/g, '');
    $('#search').value = ph ? ph.replace(/^505(?=\d{8}$)/, '') : /^[0-9A-Z]{6,8}$/.test(key) ? key : t.slice(0, 60);
    renderList();
  });
  $$('#chips .chip').forEach((c) => c.addEventListener('click', () => {
    state.filter = c.dataset.f; state.openFolder = null; $$('#chips .chip').forEach((x) => x.classList.toggle('active', x === c)); renderList();
  }));
  $('#btn-layout').addEventListener('click', () => { state.layout = state.layout === 'list' ? 'grid' : 'list'; store.set('hd_layout', state.layout); renderList(); });
  $('#req-banner').addEventListener('click', openRequests);
  initPullToRefresh();
}
let homeLoading = false;
// ===================================================================== avisos de cobro (para los clientes)
const Cobros = {
  lastShown: 0,
  update(active, expired) {
    this.schedule(active);
    // pantalla de cobro sola: solo si NO tiene ningún servicio activo (un cliente con su combo al día
    // puede tener accesos viejos vencidos de otros documentos: a ese no se le muestra el cobro)
    if (expired.length && !active.length && !layers.length && state.screen === 'home' && Date.now() - this.lastShown > 15 * 60 * 1000) {
      this.lastShown = Date.now();
      expiredPage(null, expired[0].doc_id);
    }
  },
  schedule(active) {
    const A = window.Android;
    if (!A || !A.scheduleReminders) return;
    const items = [], now = Date.now(), day = 86400000;
    for (const s of active) {
      if (!s.expires_at) continue;
      const at = new Date(s.expires_at).getTime();
      const d = state.docs.find((x) => x.id === s.doc_id);
      const t = d ? d.title : 'su servicio';
      if (at - day > now) items.push({ id: s.doc_id + ':antes', at: at - day, title: 'Su servicio vence mañana', text: `«${t}» vence mañana. Para renovar, pague y toque «Agregar más días a mi plan» en su documento.` });
      if (at > now) items.push({ id: s.doc_id + ':vencio', at: at + 60000, title: 'Servicio vencido', text: `Su servicio «${t}» está vencido. Toque aquí para ver las formas de pago y renovar al instante.` });
    }
    try { A.scheduleReminders(CFG.token || '', JSON.stringify(items)); } catch (e) {}
  },
};

async function loadHome(quiet) {
  if (homeLoading) return;
  homeLoading = true;
  if (!state.docs.length && !quiet) $('#doc-list').innerHTML = '<div class="spinner"></div>';
  try {
    const [docs, shares, reqs] = await Promise.all([
      db.select('hd_documents', 'select=id,title,owner_id,owner_email,owner_name,updated_at,edited_by,code,created_at,folder&order=updated_at.desc&limit=500'),
      db.select('hd_shares', 'select=doc_id,email,role,expires_at,revoked_at,created_at'),
      db.select('hd_requests', 'select=id,doc_id,email,name,message,status,created_at&status=eq.pendiente&order=created_at.desc'),
    ]);
    state.docs = docs || [];
    const mine = new Set(state.docs.filter((d) => d.owner_id === Auth.uid).map((d) => d.id));
    state.myShares = {}; state.myDue = {}; state.sharedDocs = new Set();
    const myActive = [], myExpired = [];
    const visible = new Set(state.docs.map((d) => d.id));
    for (const s of shares || []) {
      if (s.email === Auth.email && !mine.has(s.doc_id)) {
        if (!isOff(s)) { state.myShares[s.doc_id] = s.role; state.myDue[s.doc_id] = dueOf(s); myActive.push(s); }
        else if (!visible.has(s.doc_id)) myExpired.push(s);
      }
      if (mine.has(s.doc_id) && !isOff(s)) state.sharedDocs.add(s.doc_id);
    }
    Cobros.update(myActive, myExpired);
    if (myActive.length) Device.claim().then((r) => { if (r === 'otro') devicePage(); });
    if (/codigos/.test(location.hash || '') && !state.codOpened) { state.codOpened = true; setTimeout(openCodigos, 300); }
    if (location.hash === '#netflix-asistente' && state.netflixUid !== Auth.uid && typeof openNetflixAssistance === 'function') { state.netflixUid = Auth.uid; setTimeout(openNetflixAssistance, 320); }
    if (location.hash === '#netflix-buzon' && state.netflixMailboxUid !== Auth.uid && typeof openNetflixMailbox === 'function') { state.netflixMailboxUid = Auth.uid; setTimeout(openNetflixMailbox, 320); }
    if (mine.size) Promise.all([ClientIdx.load(), Devices.load(), Cuentas.soon()]).then(() => { if (state.screen === 'home') renderList(); }).catch(() => {});
    if (mine.size && /panel/.test(location.hash || '') && !state.panelOpened) { state.panelOpened = true; setTimeout(openCuentas, 300); }
    if (typeof Pagos !== 'undefined') Pagos.refresh();
    state.requests = (reqs || []).filter((r) => mine.has(r.doc_id));
    store.set('hd_cache_' + Auth.uid, { docs: state.docs, myShares: state.myShares, shared: [...state.sharedDocs] });
  } catch (e) {
    if (!state.docs.length) {
      const c = store.get('hd_cache_' + Auth.uid, null);
      if (c) { state.docs = c.docs || []; state.myShares = c.myShares || {}; state.sharedDocs = new Set(c.shared || []); }
    }
    if (state.screen === 'home') snack(e.message);
  } finally {
    homeLoading = false;
    if (state.screen === 'home') renderList();
  }
}
function docRole(d) { return d.owner_id === Auth.uid ? 'propietario' : (state.myShares[d.id] || 'lector'); }
function renderList() {
  renderDocs();
  renderClientHits();
}
// ===================================================================== buscar clientes (vendedor)
// En el buscador de arriba: número de celular, clave de acceso, nombre o correo del cliente.
const ClientIdx = {
  at: 0, shares: [], invites: [], loading: null,
  load(force) {
    if (!force && Date.now() - this.at < 60000) return Promise.resolve();
    if (this.loading) return this.loading;
    const ids = state.docs.filter((d) => d.owner_id === Auth.uid).map((d) => d.id);
    if (!ids.length) { this.at = Date.now(); return Promise.resolve(); }
    const inn = `doc_id=in.(${ids.join(',')})`;
    this.loading = Promise.all([
      db.select('hd_shares', `${inn}&select=doc_id,email,role,created_at,client_name,phone,expires_at,revoked_at`),
      db.select('hd_invites', `${inn}&select=id,doc_id,key,role,client_name,phone,used_by,uses,max_uses,revoked,created_at,expires_at&order=created_at.desc`).catch(() => []),
    ]).then(([s, i]) => { this.shares = s || []; this.invites = i || []; this.at = Date.now(); })
      .catch(() => {}).finally(() => { this.loading = null; });
    return this.loading;
  },
  find(q) {
    const raw = String(q || '').trim();
    let qd = raw.replace(/\D/g, ''); if (qd.length === 11 && qd.startsWith('505')) qd = qd.slice(3);
    const qk = raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
    const qt = raw.toLowerCase();
    const digitsOnly = /^[\d\s+().-]+$/.test(raw);
    const out = [], seen = new Set();
    const keyOf = (s) => this.invites.find((i) => i.doc_id === s.doc_id && (i.used_by || []).includes(s.email));
    const add = (s, inv) => { const id = s.doc_id + '|' + s.email; if (seen.has(id)) return; seen.add(id); out.push({ s, inv: inv || keyOf(s) }); };
    for (const inv of this.invites) {
      const byKey = qk.length >= 6 && inv.key === qk;
      const byPhone = digitsOnly && qd.length >= 4 && String(inv.phone || '').replace(/\D/g, '').includes(qd);
      const byName = !digitsOnly && qt.length >= 3 && (inv.client_name || '').toLowerCase().includes(qt);
      if (!byKey && !byPhone && !byName) continue;
      const used = this.shares.filter((s) => s.doc_id === inv.doc_id && (inv.used_by || []).includes(s.email));
      if (used.length) used.forEach((s) => add(s, inv));
      else if (!seen.has('inv' + inv.id)) { seen.add('inv' + inv.id); out.push({ inv }); }
    }
    for (const s of this.shares) {
      const byPhone = digitsOnly && qd.length >= 4 && String(s.phone || '').replace(/\D/g, '').includes(qd);
      const byName = !digitsOnly && qt.length >= 3 && ((s.client_name || '').toLowerCase().includes(qt) || String(s.email || '').toLowerCase().includes(qt));
      if (byPhone || byName) add(s);
    }
    return out.slice(0, 30);
  },
};
function renderClientHits() {
  const q = $('#search').value.trim();
  const box = $('#doc-list');
  const old = $('#client-hits', box); if (old) old.remove();
  if (!q || q.length < 3 || !state.docs.some((d) => d.owner_id === Auth.uid)) return;
  const draw = () => {
    if ($('#search').value.trim() !== q) return;
    const prev = $('#client-hits', box); if (prev) prev.remove();
    const hits = ClientIdx.find(q);
    if (!hits.length) return;
    const sec = el(`<div id="client-hits"><div class="sec-title" style="padding-left:16px">Clientes · ${hits.length}</div></div>`);
    for (const h of hits) sec.appendChild(clientHitRow(h));
    const empty = $('.empty', box); if (empty) empty.remove();
    box.prepend(sec);
    if (!$('.doc-item, .doc-card, .doc-row', box) && !$('.empty', box)) {
      sec.appendChild(el(`<div style="padding:4px 16px 12px;font-size:13px;color:var(--on-2)">No hay documentos con «${esc(q)}».</div>`));
    }
  };
  draw();
  if (Date.now() - ClientIdx.at >= 60000) ClientIdx.load().then(draw);
}
function clientHitRow({ s, inv }) {
  const d = state.docs.find((x) => x.id === (s ? s.doc_id : inv.doc_id));
  const combo = d ? (((typeof Pagos !== 'undefined' && Pagos.prices && Pagos.prices[d.id]) || {}).name || d.title) : '';
  const name = (s && s.client_name) || (inv && inv.client_name) || (s && s.email) || 'Cliente';
  const phone = (s && s.phone) || (inv && inv.phone) || '';
  let st = '';
  if (s) { const off = isOff(s), due = dueOf(s); st = off ? `<b class="st-off">${s.revoked_at ? 'Acceso quitado' : 'Vencido'}${due ? ' · ' + esc(dueShort(due)) : ''}</b>` : `<span class="${dueCls(due)}">${esc(dueText(due))}</span>`; }
  else st = '<span class="st-warn">Clave sin usar todavía</span>';
  const row = el(`<div class="person client-hit">${avatar(name, (s && s.email) || name)}<div class="person-txt"><div>${esc(name)}</div><small>${[phone ? esc(fmtPhone(phone)) : '', esc(combo)].filter(Boolean).join(' · ')}</small><small>${st}</small></div>${inv ? `<span class="hit-key">${esc(inv.key)}</span>` : ''}<button class="icon-btn small" aria-label="Opciones">${ic('more')}</button></div>`);
  row.addEventListener('click', () => clientSheet(d, s, inv));
  return row;
}
// Muestra la clave recién creada con los botones para mandarla.
function showKeyDialog(d, inv) {
  const who = inv.client_name ? `Para <b>${esc(inv.client_name)}</b>${inv.phone ? ` (${esc(fmtPhone(inv.phone))})` : ''}. ` : inv.phone ? `Para ${esc(fmtPhone(inv.phone))}. ` : '';
  const body = el(`<div style="text-align:center"><div class="key-big">${esc(inv.key)}</div><p>${who}${inv.role === 'editor' ? 'Podrá ver y editar.' : 'Solo podrá ver.'} ${inv.max_uses === 1 ? 'Sirve para <b>una sola persona</b>.' : inv.max_uses > 1 ? `Sirve para <b>${inv.max_uses} personas</b>.` : 'Sirve para <b>todas las personas</b> que la tengan.'}${inv.expires_at ? `<br>Vencerá el <b>${esc(fmtDay(inv.expires_at))}</b>.` : ''}</p></div>`);
  dialog({ title: 'Clave de acceso', body, actions: [
    { label: 'Copiar', onClick: () => { Native.copyText(inv.key); snack('Clave copiada.'); return false; } },
    inv.phone && { label: 'Otra app', onClick: () => Native.shareText(inviteMessage(d, inv)) },
    { label: inv.phone ? 'Enviar por WhatsApp' : 'Enviar enlace y clave', primary: true, onClick: () => (inv.phone ? openWa(inv.phone, inviteMessage(d, inv)) : Native.shareText(inviteMessage(d, inv))) },
  ].filter(Boolean) });
}
// Generar clave nueva (por ejemplo si el cliente compartió la suya): la vieja deja de servir,
// quien entró con ella pierde el acceso y la nueva conserva el cliente y su fecha de vencimiento.
async function regenKey(d, inv, ks = []) {
  const active = ks.filter((s) => !isOff(s));
  const due = ks.length ? dueOf(active[0] || ks[0]) : (inv.expires_at || null);
  const who = inv.client_name || (inv.phone ? fmtPhone(inv.phone) : 'el cliente');
  const text = ks.length
    ? `La clave ${inv.key} deja de servir y se le quita el acceso a ${ks.map((s) => s.email).join(', ')}. Se crea una clave nueva para ${who}${due ? ` con la misma fecha de vencimiento (${fmtDay(due)})` : ''}. Úsalo si compartió su acceso.`
    : `La clave ${inv.key} deja de servir y se crea una clave nueva para ${who}. Solo funcionará la nueva.`;
  if (!(await confirmBox('¿Generar clave nueva?', text, 'Generar clave nueva'))) return null;
  const stop = busy('Generando clave nueva…');
  try {
    for (const s of ks) await db.remove('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`);
    if (!inv.revoked) { await db.update('hd_invites', `id=eq.${inv.id}`, { revoked: true }); inv.revoked = true; }
    const [n] = await db.insert('hd_invites', {
      doc_id: d.id, role: inv.role || 'lector', max_uses: inv.max_uses === 0 ? 0 : Math.max(1, inv.max_uses || 1),
      client_name: inv.client_name || '', phone: inv.phone || '', expires_at: due || null,
    });
    stop();
    if (typeof ClientIdx !== 'undefined') ClientIdx.at = 0;
    showKeyDialog(d, n);
    return n;
  } catch (e) { stop(); snack(e.message); return null; }
}
function clientSheet(d, s, inv) {
  if (!d) return;
  const phone = (s && s.phone) || (inv && inv.phone) || '';
  const name = (s && s.client_name) || (inv && inv.client_name) || (s && s.email) || 'Cliente';
  const refresh = () => { ClientIdx.at = 0; ClientIdx.load(true).then(renderList); };
  const renewN = async (n) => {
    let exp = isOff(s) ? null : dueOf(s);
    for (let i = 0; i < n; i++) exp = addMonth(exp);
    try {
      await db.update('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`, { expires_at: exp, revoked_at: null });
      s.expires_at = exp; s.revoked_at = null; state.sharedDocs.add(d.id);
      snack(`Renovado: ${name} vence el ${fmtDay(exp)}.`, 4500);
      refresh();
    } catch (e) { snack(e.message); }
  };
  const sub = [phone ? fmtPhone(phone) : '', s ? s.email : '', d.title, s ? (isOff(s) ? 'Vencido' : dueText(dueOf(s))) : 'Todavía no ha usado su clave', inv ? 'Clave ' + inv.key : ''].filter(Boolean).join('\n');
  const items = s ? [
    { icon: 'refresh', label: 'Renovar 1 mes', sub: `Vencería el ${fmtDay(addMonth(isOff(s) ? null : dueOf(s)))}`, onClick: () => renewN(1) },
    { icon: 'refresh', label: 'Renovar 2 meses', onClick: () => renewN(2) },
    { icon: 'refresh', label: 'Renovar 3 meses', onClick: () => renewN(3) },
    typeof Pagos !== 'undefined' && { icon: 'receipt', label: 'Registrar pago con foto', sub: 'Guarda el comprobante y suma el mes', onClick: () => Pagos.manualDialog(d, s, (add) => (add ? renewN(1) : refresh())) },
    typeof Pagos !== 'undefined' && phone && { icon: 'search', label: 'Ver sus pagos y comprobantes', onClick: () => Pagos.openAdmin(String(phone).replace(/^505/, '')) },
    '-',
    phone && { icon: 'money', label: 'Cobrar por WhatsApp', sub: 'Mensaje con las formas de pago', onClick: () => openWa(phone, chargeMessage(s.client_name, d.title, dueOf(s), d.id, s.email)) },
    phone && { icon: 'phone', label: 'Escribirle por WhatsApp', onClick: () => openWa(phone, '') },
    { icon: 'edit', label: 'Cambiar fecha de vencimiento', sub: 'Aumentar o disminuir días', onClick: async () => {
      const iso = await dueDialog({ name, due: dueOf(s) });
      if (!iso) return;
      const patch = { expires_at: iso }; if (new Date(iso).getTime() > Date.now()) patch.revoked_at = null;
      try { await db.update('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`, patch); Object.assign(s, patch); snack(`${name}: ${dueText(iso)}.`, 4000); refresh(); } catch (e) { snack(e.message); }
    } },
    inv && { icon: 'key', label: 'Generar clave nueva', sub: 'Si compartió su acceso: la vieja deja de servir', onClick: async () => { if (await regenKey(d, inv, [s])) refresh(); } },
    { icon: 'people', label: 'Abrir «Compartir» del documento', onClick: () => openShare(d) },
  ] : [
    { icon: 'share', label: phone ? 'Enviar enlace y clave por WhatsApp' : 'Enviar enlace y clave', onClick: () => (phone ? openWa(phone, inviteMessage(d, inv)) : Native.shareText(inviteMessage(d, inv))) },
    { icon: 'copy', label: 'Copiar clave', onClick: () => { Native.copyText(inv.key); snack('Clave copiada.'); } },
    { icon: 'key', label: 'Generar clave nueva y compartirla', sub: `La clave ${inv.key} deja de servir`, onClick: async () => { if (await regenKey(d, inv, [])) refresh(); } },
    { icon: 'people', label: 'Abrir «Compartir» del documento', onClick: () => openShare(d) },
  ];
  const dv = s && Devices.of(s.email);
  if (s) items.splice(items.length - 1, 0, dv
    ? { icon: 'lock', label: 'Liberar su dispositivo', sub: `${deviceLabel(dv.ua, dv.os)} · visto ${timeAgo(dv.last_seen)}. Para cuando cambie de celular`, onClick: () => Devices.release(dv.email, name) }
    : { icon: 'lock', label: 'Dispositivo', sub: 'Todavía no ha abierto su combo: se registrará el primero que use' });
  sheet({ title: name, sub, items: items.filter(Boolean) });
}

// ===================================================================== dispositivos de los clientes (1 por cliente)
const Devices = {
  rows: [], attempts: [], at: 0,
  async load() {
    if (!state.docs.some((d) => d.owner_id === Auth.uid)) return;
    const desde = new Date(Date.now() - 30 * 86400000).toISOString();
    const [r, a, z] = await Promise.all([
      db.select('hd_devices', 'select=*&order=last_seen.desc&limit=2000'),
      db.select('hd_device_attempts', 'select=*&order=last_at.desc&limit=500'),
      db.select('hd_access_log', `last_at=gte.${encodeURIComponent(desde)}&select=email,device_id,fp,ok,city,region,isp,last_at,hits&order=last_at.desc&limit=3000`).catch(() => []),
    ]);
    this.rows = (r || []).filter((x) => x.email !== Auth.email); this.attempts = a || []; this.log = z || []; this.at = Date.now();
  },
  // lugares desde donde se abrió la cuenta en los últimos 30 días: "Managua · Claro (12)"
  places(email) {
    const m = new Map();
    for (const x of (this.log || []).filter((y) => y.email === email)) {
      const k = [x.city || x.region || 'Zona desconocida', x.isp].filter(Boolean).join(' · ');
      const o = m.get(k) || { k, n: 0, bad: false }; o.n += x.hits || 1; o.bad = o.bad || !x.ok; m.set(k, o);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  },
  // ciudades distintas el mismo día (señal fuerte de cuenta compartida)
  cities(email) {
    const byDay = new Map();
    for (const x of (this.log || []).filter((y) => y.email === email && (y.city || y.region))) {
      const d = new Date(x.last_at).toDateString();
      if (!byDay.has(d)) byDay.set(d, new Set());
      byDay.get(d).add(x.city || x.region);
    }
    return Math.max(0, ...[...byDay.values()].map((s) => s.size));
  },
  of(email) { return this.rows.find((r) => r.email === email) || null; },
  pending() { return this.attempts.filter((x) => x.status === 'bloqueado'); },
  pendingClients() { return new Set(this.pending().map((x) => x.email)).size; },
  // cuántos equipos distintos intentaron entrar con la misma cuenta en los últimos 30 días
  others(email) {
    const lim = Date.now() - 30 * 86400000, cur = this.of(email);
    const fps = new Set(this.attempts.filter((x) => x.email === email && new Date(x.last_at).getTime() > lim && (!cur || !x.fp || x.fp !== cur.fp)).map((x) => x.fp || x.device_id));
    return fps.size;
  },
  who(email) {
    const ss = ClientIdx.shares.filter((s) => s.email === email);
    const s = ss.find((x) => x.client_name) || ss[0] || {};
    const combos = ss.map((x) => { const d = state.docs.find((y) => y.id === x.doc_id); return d ? (((typeof Pagos !== 'undefined' && Pagos.prices && Pagos.prices[d.id]) || {}).name || d.title) : ''; }).filter(Boolean);
    return { name: s.client_name || email, phone: (ss.find((x) => x.phone) || {}).phone || '', combos: [...new Set(combos)].join(', '), share: s.doc_id ? s : null };
  },
  async release(email, name) {
    if (!(await confirmBox('¿Liberar su dispositivo?', `${name || email} podrá abrir su combo en el próximo celular o computadora que use (el de ahora deja de funcionar). Úsalo cuando cambie de celular.`, 'Liberar'))) return;
    try { await db.remove('hd_devices', `email=eq.${encodeURIComponent(email)}`); this.rows = this.rows.filter((r) => r.email !== email); snack('Listo: se registrará el próximo dispositivo que use.', 4500); }
    catch (e) { snack(e.message); }
  },
  async approve(a, name) {
    if (!(await confirmBox('¿Pasar su cuenta a este dispositivo?', `${name} podrá abrir su combo en ${deviceLabel(a.ua, a.os)}. El dispositivo anterior deja de funcionar.`, 'Pasar la cuenta'))) return false;
    try { await db.rpc('hd_device_switch', { p_attempt: a.id }); snack('Listo: ya puede entrar desde el dispositivo nuevo.', 4500); await this.load(); return true; }
    catch (e) { snack(e.message); return false; }
  },
  async ignore(a) {
    try { await db.update('hd_device_attempts', `id=eq.${a.id}`, { status: 'ignorado' }); a.status = 'ignorado'; snack('Se queda bloqueado.'); return true; }
    catch (e) { snack(e.message); return false; }
  },
};
async function openDevices() {
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2>Dispositivos de clientes</h2></div><div class="full-body dev-list"><div class="spinner" style="margin-top:60px"></div></div></div>`);
  const L = pushLayer(node, () => { if (state.screen === 'home') renderList(); });
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  const box = $('.dev-list', node);
  const draw = () => {
    box.innerHTML = '';
    box.appendChild(el(`<p class="dev-intro">Cada cliente puede abrir su combo en <b>un solo celular o computadora</b>: el primero que usa queda registrado. Si entra desde otro, se bloquea y aparece aquí.</p>`));
    const pend = Devices.pending();
    const byMail = new Map(); for (const a of pend) { if (!byMail.has(a.email)) byMail.set(a.email, []); byMail.get(a.email).push(a); }
    box.appendChild(el(`<div class="sec-title">Intentos desde otro dispositivo · ${byMail.size}</div>`));
    if (!byMail.size) box.appendChild(el('<div class="dev-empty">Nadie ha intentado entrar desde otro dispositivo. 👍</div>'));
    for (const [email, list] of byMail) {
      const w = Devices.who(email), cur = Devices.of(email), n = Devices.others(email), nc = Devices.cities(email), pl = Devices.places(email);
      const card = el(`<div class="dev-card">
        <div class="person">${avatar(w.name, email)}<div class="person-txt"><div>${esc(w.name)}</div><small>${esc([w.phone ? fmtPhone(w.phone) : '', w.combos].filter(Boolean).join(' · '))}</small><small>${esc(email)}</small></div></div>
        ${n >= 2 || nc >= 2 ? `<div class="dev-warn">⚠️ Posible reventa: ${[n >= 2 ? `${n} equipos distintos intentaron entrar` : '', nc >= 2 ? `se abrió desde ${nc} ciudades el mismo día` : ''].filter(Boolean).join(' y ')}.</div>` : ''}
        <div class="dev-line">✅ Registrado: <b>${esc(cur ? deviceLabel(cur.ua, cur.os) : 'ninguno')}</b>${cur ? ` · visto ${esc(timeAgo(cur.last_seen))}` : ''}${cur && cur.zona ? `<br>📍 ${esc(cur.zona)}` : ''}</div>
        ${pl.length ? `<div class="dev-places">📍 Lugares (30 días): ${pl.slice(0, 6).map((p) => `<span class="${p.bad ? 'bad' : ''}">${esc(p.k)} (${p.n})</span>`).join('')}</div>` : ''}
        <div class="dev-tries"></div>
        ${w.phone ? `<button class="btn-text dev-wa">${ic('chat')}Escribirle por WhatsApp</button>` : ''}
      </div>`);
      for (const a of list) {
        const row = el(`<div class="dev-try"><div>🚫 <b>${esc(deviceLabel(a.ua, a.os))}</b>${a.zona ? `<small>📍 ${esc(a.zona)}</small>` : ''}<small>${a.tries > 1 ? `${a.tries} intentos · ` : ''}último ${esc(timeAgo(a.last_at))}</small></div>
          <div class="dev-btns"><button class="btn-tonal ok">Pasar a este</button><button class="btn-text no">Dejar bloqueado</button></div></div>`);
        $('.ok', row).addEventListener('click', async () => { if (await Devices.approve(a, w.name)) draw(); });
        $('.no', row).addEventListener('click', async () => { if (await Devices.ignore(a)) draw(); });
        $('.dev-tries', card).appendChild(row);
      }
      const wa = $('.dev-wa', card); if (wa) wa.addEventListener('click', () => openWa(w.phone, `Hola ${w.name !== email ? w.name : ''} 👋 Vimos que su cuenta se intentó abrir en otro dispositivo (${deviceLabel(list[0].ua, list[0].os)}). Cada cuenta funciona en un solo celular. ¿Cambió de celular?`));
      box.appendChild(card);
    }
    const reg = Devices.rows;
    box.appendChild(el(`<div class="sec-title">Clientes con dispositivo registrado · ${reg.length}</div>`));
    if (!reg.length) box.appendChild(el('<div class="dev-empty">Se registran solos cuando cada cliente abre su combo.</div>'));
    for (const r of reg.slice(0, 400)) {
      const w = Devices.who(r.email);
      const row = el(`<div class="person client-hit">${avatar(w.name, r.email)}<div class="person-txt"><div>${esc(w.name)}</div><small>${esc(deviceLabel(r.ua, r.os))} · visto ${esc(timeAgo(r.last_seen))}</small><small>${esc([r.zona ? '📍 ' + r.zona : '', w.combos || r.email].filter(Boolean).join(' · '))}</small></div><button class="icon-btn small" aria-label="Opciones">${ic('more')}</button></div>`);
      row.addEventListener('click', () => sheet({ title: w.name, sub: `${r.email}\n${deviceLabel(r.ua, r.os)}\nRegistrado ${fmtFull(r.bound_at)}${Devices.places(r.email).length ? '\n📍 ' + Devices.places(r.email).slice(0, 4).map((p) => `${p.k} (${p.n})`).join(', ') : ''}`, items: [
        { icon: 'lock', label: 'Liberar su dispositivo', sub: 'Para cuando cambie de celular: se registra el próximo que use', onClick: async () => { await Devices.release(r.email, w.name); draw(); } },
        w.phone && { icon: 'chat', label: 'Escribirle por WhatsApp', onClick: () => openWa(w.phone, '') },
      ].filter(Boolean) }));
      box.appendChild(row);
    }
  };
  try { await Promise.all([ClientIdx.load(true), Devices.load()]); draw(); }
  catch (e) { box.innerHTML = `<div class="empty"><h3>No se pudo cargar</h3>${esc(e.message)}</div>`; }
}

// ===================================================================== panel privado de cuentas (solo el vendedor)
// Lee las tarjetas de plataformas de cada combo (<code id="paramount-email">…) y, al poner una cuenta nueva,
// la cambia en todos los combos donde va esa plataforma. Guarda cuándo se ingresó y cuándo vence.
const Cuentas = {
  docs: [], items: [], rows: [], at: 0,
  comboName(doc) {
    const pr = (typeof Pagos !== 'undefined' && Pagos.prices && Pagos.prices[doc.id]) || {};
    const n = (String(pr.name || doc.title).match(/\b(\d{3})\b/) || [])[1];
    return n ? `Combo ${n}` : (pr.name || doc.title);
  },
  parse(html) {
    const d = new DOMParser().parseFromString(html || '', 'text/html');
    const out = [];
    for (const a of d.querySelectorAll('article')) {
      const codes = [...a.querySelectorAll('code[id]')].filter((c) => /^[a-z0-9-]{2,60}$/.test(c.id));
      if (!codes.length) continue;
      const cls = [...a.classList];
      let key = cls.includes('netflix-panel') ? 'netflix' : cls.find((c) => !['panel', 'service-card', 'lightning-host'].includes(c) && !/^platform-/.test(c)) || codes[0].id.split('-')[0];
      key = String(key).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'plataforma';
      if (out.some((p) => p.key === key)) continue;
      const h = a.querySelector('h3');
      const name = key === 'netflix' ? 'Netflix' : (h ? h.textContent.trim() : key);
      const fields = codes.map((c) => {
        const f = c.closest('.access-field'); const l = f && f.querySelector('.field-label');
        return { id: c.id, label: (l ? l.textContent.trim() : '') || c.id, value: c.textContent.trim() };
      });
      out.push({ key, name, fields });
    }
    return out;
  },
  async load() {
    const pr = (typeof Pagos !== 'undefined' && Pagos.prices) || {};
    let ids = Object.keys(pr);
    if (!ids.length) ids = state.docs.filter((d) => d.owner_id === Auth.uid).map((d) => d.id);
    if (!ids.length) { this.docs = []; this.items = []; return; }
    const [docs, rows] = await Promise.all([
      db.select('hd_documents', `id=in.(${ids.join(',')})&owner_id=eq.${Auth.uid}&select=id,title,content`),
      db.select('hd_accounts', 'select=*&order=entered_at.desc&limit=1000'),
    ]);
    this.rows = rows || [];
    this.docs = (docs || []).map((d) => ({ id: d.id, title: d.title, plats: this.parse(d.content) })).filter((d) => d.plats.length)
      .sort((a, b) => ((pr[b.id] || {}).NIO || 0) - ((pr[a.id] || {}).NIO || 0));
    // misma plataforma con los mismos datos en varios combos = una sola cuenta; si son distintos (Netflix) = una por combo
    const byKey = new Map();
    for (const doc of this.docs) for (const p of doc.plats) { if (!byKey.has(p.key)) byKey.set(p.key, []); byKey.get(p.key).push({ doc, p }); }
    const sig = (p) => p.fields.map((f) => f.id + '=' + f.value).join('|');
    this.items = [];
    for (const [key, list] of byKey) {
      if (list.every((x) => sig(x.p) === sig(list[0].p))) this.items.push({ key, name: list[0].p.name, docs: list.map((x) => x.doc), fields: list[0].p.fields, all: list.map((x) => x.doc) });
      else for (const x of list) this.items.push({ key, name: list[0].p.name, docs: [x.doc], fields: x.p.fields, all: list.map((y) => y.doc), split: true });
    }
    this.at = Date.now();
  },
  last(it) { const ids = it.docs.map((d) => d.id); return this.rows.find((r) => r.status === 'activa' && r.platform === it.key && (r.doc_ids || []).some((x) => ids.includes(x))) || null; },
  // cuentas activas que vencen en los próximos 3 días o ya vencieron (para el aviso del inicio)
  async soon() {
    try {
      const lim = new Date(Date.now() + 3 * 86400000).toISOString();
      const r = await db.select('hd_accounts', `status=eq.activa&expires_at=lte.${encodeURIComponent(lim)}&select=id,name,platform,expires_at&order=expires_at.asc&limit=50`);
      this.soonList = r || [];
    } catch (e) { this.soonList = []; }
    return this.soonList;
  },
};
function accState(row) {
  if (!row) return { cls: 'none', txt: 'Sin registrar en el panel' };
  if (!row.expires_at) return { cls: 'none', txt: 'Sin fecha de vencimiento' };
  const n = daysLeft(row.expires_at);
  if (n < 0) return { cls: 'off', txt: `Venció el ${fmtDay(row.expires_at)}` };
  if (n === 0) return { cls: 'warn', txt: 'Vence hoy' };
  if (n <= 3) return { cls: 'warn', txt: `Vence ${n === 1 ? 'mañana' : `en ${n} días`} (${fmtDay(row.expires_at)})` };
  return { cls: 'ok', txt: `Vence el ${fmtDay(row.expires_at)} (en ${n} días)` };
}
// saca correo y contraseña de un texto copiado ("DISNEY PLUS - correo@x.com CLAVE: ABC123")
function accFromText(text) {
  const t = String(text || '');
  const email = (t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [])[0] || '';
  const pass = (t.match(/(?:clave|contrase[ñn]a|password|pass|pin)\s*[:=\-]?\s*([^\s"'”]+)/i) || [])[1] || '';
  const user = (t.match(/(?:usuario|user)\s*[:=\-]?\s*([^\s"'”]+)/i) || [])[1] || '';
  return { email, pass, user };
}
async function openCuentas() {
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2>Panel de cuentas</h2><button class="icon-btn acc-refresh" aria-label="Actualizar">${ic('refresh')}</button></div><div class="full-body acc-list"><div class="spinner" style="margin-top:60px"></div></div></div>`);
  const L = pushLayer(node, () => { if (state.screen === 'home') { Cuentas.soon().then(() => renderList()); } });
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  const box = $('.acc-list', node);
  const draw = () => {
    box.innerHTML = '';
    if (!Cuentas.items.length) { box.innerHTML = '<div class="empty"><h3>No encontré plataformas</h3>Tus combos necesitan tarjetas con campos (correo, contraseña) para poder cambiarlos desde aquí.</div>'; return; }
    const order = { off: 0, warn: 1, none: 2, ok: 3 };
    const list = Cuentas.items.map((it) => ({ it, row: Cuentas.last(it) })).map((x) => ({ ...x, st: accState(x.row) }))
      .sort((a, b) => (order[a.st.cls] - order[b.st.cls]) || ((a.row && a.row.expires_at ? new Date(a.row.expires_at) : Infinity) - (b.row && b.row.expires_at ? new Date(b.row.expires_at) : Infinity)) || a.it.name.localeCompare(b.it.name));
    const cnt = (c) => list.filter((x) => x.st.cls === c).length;
    box.appendChild(el(`<div class="acc-sum"><span class="acc-chip off">${cnt('off')} vencidas</span><span class="acc-chip warn">${cnt('warn')} por vencer</span><span class="acc-chip ok">${cnt('ok')} al día</span><span class="acc-chip none">${cnt('none')} sin fecha</span></div>`));
    box.appendChild(el(`<p class="dev-intro">🔒 Solo tú ves este panel. Cuando pones una cuenta nueva, se cambia sola en los combos marcados y tus clientes la ven al instante.</p>`));
    for (const { it, row, st } of list) {
      const combos = it.docs.map((d) => `<span class="acc-combo">${esc(Cuentas.comboName(d))}</span>`).join('');
      const first = it.fields[0];
      const card = el(`<div class="acc-card ${st.cls}">
        <div class="acc-head"><b>${esc(it.name)}</b>${combos}${it.docs.length === 1 && it.all.length === 1 && Cuentas.docs.length > 1 ? '<span class="acc-only">solo aquí</span>' : ''}</div>
        <div class="acc-val">${esc(first.label)}: <code>${esc(first.value || '—')}</code></div>
        <div class="acc-st">${row ? `Ingresada el ${esc(fmtDay(row.entered_at))} · ` : ''}<b>${esc(st.txt)}</b></div>
        <div class="acc-btns"><button class="btn-tonal acc-new">${ic('add')}Cuenta nueva</button><button class="btn-text acc-hist">Historial</button></div>
      </div>`);
      $('.acc-new', card).addEventListener('click', () => accForm(it, row, async () => { await Cuentas.load(); draw(); }));
      $('.acc-hist', card).addEventListener('click', () => accHistory(it));
      box.appendChild(card);
    }
  };
  const reload = async () => {
    box.innerHTML = '<div class="spinner" style="margin-top:60px"></div>';
    try { await Cuentas.load(); draw(); } catch (e) { box.innerHTML = `<div class="empty"><h3>No se pudo cargar</h3>${esc(e.message)}</div>`; }
  };
  $('.acc-refresh', node).addEventListener('click', reload);
  reload();
}
function accForm(it, row, done) {
  const today = new Date(); const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const plus = (n) => { const d = new Date(); d.setMonth(d.getMonth() + n); return iso(d); };
  const body = el(`<div class="acc-form">
    <button class="btn-tonal wide acc-paste">${ic('copy')}Pegar datos copiados</button>
    ${it.fields.map((f, i) => `<label class="field"><span>${esc(f.label)}</span><input class="acc-f" data-i="${i}" value="${esc(f.value)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`).join('')}
    <div class="field"><span>¿En qué combos va?</span>${it.all.map((d) => `<label class="acc-ck"><input type="checkbox" value="${esc(d.id)}" ${it.docs.some((x) => x.id === d.id) ? 'checked' : ''}> ${esc(Cuentas.comboName(d))}</label>`).join('')}
      ${it.split ? '<small class="acc-hint">Esta plataforma tiene una cuenta distinta en cada combo.</small>' : ''}</div>
    <div class="acc-2"><label class="field"><span>Fecha de ingreso</span><input type="date" class="acc-in" value="${iso(today)}"></label>
    <label class="field"><span>Vence</span><input type="date" class="acc-exp" value="${plus(1)}"></label></div>
    <div class="due-btns"><button class="btn-text" data-m="1">1 mes</button><button class="btn-text" data-m="2">2 meses</button><button class="btn-text" data-m="3">3 meses</button><button class="btn-text" data-m="0">Sin fecha</button></div>
    <label class="field"><span>Notas (proveedor, perfil, PIN…)</span><input class="acc-notes" maxlength="500" value=""></label>
    <div class="c-err acc-err"></div></div>`);
  $$('.due-btns button', body).forEach((b) => b.addEventListener('click', () => { $('.acc-exp', body).value = b.dataset.m === '0' ? '' : plus(+b.dataset.m); }));
  $('.acc-paste', body).addEventListener('click', async () => {
    const t = await readClip();
    if (!t) { snack('No hay texto copiado.'); return; }
    const p = accFromText(t), ins = $$('.acc-f', body);
    let n = 0;
    it.fields.forEach((f, i) => {
      const L = f.label.toLowerCase() + ' ' + f.id;
      const v = /contrase|clave|password|pass/.test(L) && !/panel/.test(L) ? p.pass : /usuario|user/.test(L) && !/correo|mail/.test(L) && !/panel/.test(L) ? (p.user || p.email) : /correo|mail|email/.test(L) && !/panel|buz/.test(L) ? p.email : '';
      if (v) { ins[i].value = v; ins[i].classList.add('auto-filled'); n++; }
    });
    snack(n ? `Listo: se llenaron ${n} campo${n > 1 ? 's' : ''}. Revísalos antes de guardar.` : 'No reconocí correo ni clave en el texto copiado.');
  });
  dialog({ title: `${it.name} · cuenta nueva`, body, dismiss: false, actions: [
    { label: 'Cancelar' },
    { label: 'Guardar y cambiar', primary: true, onClick: async (b) => {
      const err = $('.acc-err', body); err.textContent = '';
      const vals = {}; $$('.acc-f', body).forEach((inp) => { vals[it.fields[+inp.dataset.i].id] = inp.value.trim(); });
      if (!Object.values(vals).some(Boolean)) { err.textContent = 'Escribe los datos de la cuenta.'; return false; }
      const docs = $$('.acc-ck input:checked', body).map((c) => c.value);
      if (!docs.length) { err.textContent = 'Marca al menos un combo.'; return false; }
      const dIn = $('.acc-in', body).value, dExp = $('.acc-exp', body).value;
      const at = (s, h, m) => { if (!s) return null; const [y, mo, d] = s.split('-').map(Number); return new Date(y, mo - 1, d, h, m).toISOString(); };
      b.disabled = true;
      try {
        const r = await db.rpc('hd_account_save', { p_platform: it.key, p_name: it.name, p_docs: docs, p_vals: vals, p_expires: at(dExp, 23, 59), p_notes: $('.acc-notes', body).value.trim(), p_entered: dIn === iso(today) ? null : at(dIn, 12, 0) });
        const names = ((r && r.detalle) || []).filter((x) => x.campos > 0).map((x) => Cuentas.comboName({ id: x.doc, title: x.title }));
        const miss = (r && r.no_encontrados) || [];
        snack(names.length ? `${it.name}: cambiada en ${names.join(' y ')}.` : `${it.name}: guardada.`, 4500);
        if (miss.length) dialog({ title: 'Ojo: algunos campos no estaban', text: `No encontré estos campos y no se cambiaron: ${miss.join(', ')}.`, actions: [{ label: 'Entendido', primary: true }] });
        ClientIdx.at = 0;
        if (done) done();
      } catch (e) { b.disabled = false; err.textContent = e.message; return false; }
    } },
  ] });
}
// ===================================================================== campañas de WhatsApp (solo el vendedor)
// Pega cualquier texto: el sistema saca solo los números, quita repetidos, respeta 15 días entre ofertas
// y el bot de la PC le manda a cada uno: saludo distinto + mensaje + imágenes + despedida con enlace.
const CAMP_DEF = {
  body: 'Le saluda *Streaming Nicaragua* 📺✨\n\nLe compartimos nuestras ofertas de este mes:\n\n🔥 *Combo 380*: Netflix, Disney+, Prime Video, HBO Max, Paramount+, ViX, ESPN, YouTube Premium, IPTV y muchas más por solo *C$380 al mes*.\n\n⭐ *Combo 180*: Netflix, HBO Max, Paramount+, ViX e IPTV con canales en vivo por *C$180 al mes*.',
  closing: 'Si desea contratar, hágalo aquí y se activa al instante 👉 {enlace}\nO escríbanos por aquí mismo 😊\n\n_Si no desea recibir más ofertas, responda NO._',
  images: [`${WEB_URL}ver/img/combo-380.jpg`, `${WEB_URL}ver/img/combo-180.jpg`],
};
// saca solo los números de celular de Nicaragua (8 dígitos, con o sin +505); ignora enlaces y lo demás
function campPhones(text) {
  const t = String(text || '').replace(/https?:\/\/\S+/gi, ' ').replace(/\S+@\S+/g, ' ');
  const out = [];
  const re = /(?<![\d\w])(?:\+?\s?505[\s.-]?)?([578]\d{3})[\s.-]?(\d{4})(?![\d\w])/g;
  let m; while ((m = re.exec(t))) out.push(m[1] + m[2]);
  return out;
}
async function campUpload(file) {
  // se achica la foto (máx. 1280 px) para que llegue rápido por WhatsApp
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
  const path = `${Auth.uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const t = await Auth.token();
  const r = await fetch(`${SB_URL}/storage/v1/object/hd-campanas/${path}`, { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: blob });
  if (!r.ok) throw new Error('No se pudo subir la imagen.');
  return `${SB_URL}/storage/v1/object/public/hd-campanas/${path}`;
}
async function openCampanas() {
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2>Campañas de WhatsApp</h2></div>
    <div class="camp-bot"></div>
    <div class="camp-tabs"><button class="camp-tab on" data-t="nueva">Nueva campaña</button><button class="camp-tab" data-t="lista">Enviadas</button></div>
    <div class="full-body camp-body"></div></div>`);
  let botTimer = 0;
  const L = pushLayer(node, () => clearTimeout(botTimer));
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  const box = $('.camp-body', node);

  // ---- el WhatsApp que usa el bot de la PC (y cambiarlo)
  const botBox = $('.camp-bot', node);
  const fmtWa = (p) => { const d = String(p || '').replace(/\D/g, '').replace(/^505(?=\d{8}$)/, ''); return d.length === 8 ? `+505 ${d.slice(0, 4)} ${d.slice(4)}` : (d ? '+' + d : '—'); };
  const drawBot = async () => {
    clearTimeout(botTimer);
    let st = null;
    try { st = await db.rpc('hd_bot_get', {}); } catch (e) {}
    if (!st) { botBox.innerHTML = ''; return; }
    const vivo = st.last_seen && Date.now() - new Date(st.last_seen).getTime() < 3 * 60000;
    const estado = !st.last_seen ? '⚪ El bot todavía no se ha reportado (actualiza el bot.js de la PC)'
      : !vivo ? `⚠️ La PC del bot está apagada o sin internet (visto ${timeAgo(st.last_seen)})`
      : st.connected ? '✅ Conectado y enviando' : '⏳ Esperando que se vincule';
    let pend = '';
    if (st.pending_phone) {
      const code = String(st.pairing_code || '');
      pend = `<div class="bot-pend"><b>Cambiando a ${esc(fmtWa(st.pending_phone))}</b>
        ${code ? `<div class="bot-code">${esc(code.slice(0, 4))}-${esc(code.slice(4))}</div>
          <ol><li>Abre WhatsApp en el celular de <b>${esc(fmtWa(st.pending_phone))}</b>.</li><li>⋮ → <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b>.</li><li>Abajo toca <b>«Vincular con el número de teléfono»</b> y escribe este código.</li></ol>`
          : `<p>${esc(st.note || 'Esperando que el bot de la PC tome el cambio (hasta 1 minuto)…')}</p>`}
        <div class="acc-btns"><button class="btn-tonal again">Pedir otro código</button><button class="btn-text cancel">Cancelar</button></div></div>`;
    }
    botBox.innerHTML = `<div class="bot-card"><div class="bot-row"><div>📱 WhatsApp que envía: <b>${esc(fmtWa(st.phone))}</b><small>${esc(estado)}</small></div>
      ${st.pending_phone ? '' : '<button class="btn-tonal chg">Cambiar número</button>'}</div>${pend}
      ${!st.pending_phone && st.note && /venció|cerró/.test(st.note) ? `<small class="c-err">${esc(st.note)}</small>` : ''}</div>`;
    const chg = $('.chg', botBox);
    if (chg) chg.addEventListener('click', async () => {
      const v = await promptBox({ title: 'Cambiar el WhatsApp del bot', text: 'Escribe el número de negocio que va a mandar los cobros y las campañas. El número actual se desvincula del bot (tu WhatsApp personal sigue normal en tu celular).', label: 'Número nuevo', placeholder: 'Ej. 8888 8888', ok: 'Cambiar' });
      if (v === null) return;
      try { await db.rpc('hd_bot_link', { p_phone: v }); snack('Listo. En un minuto aparece el código para vincular.', 4500); drawBot(); } catch (e) { snack(e.message); }
    });
    const again = $('.again', botBox);
    if (again) again.addEventListener('click', async () => { try { await db.rpc('hd_bot_link', { p_phone: st.pending_phone }); snack('Pidiendo un código nuevo…'); drawBot(); } catch (e) { snack(e.message); } });
    const cancel = $('.cancel', botBox);
    if (cancel) cancel.addEventListener('click', async () => { try { await db.rpc('hd_bot_cancel', {}); drawBot(); } catch (e) { snack(e.message); } });
    // mientras se cambia de número, se actualiza solo
    if (st.pending_phone && layers.includes(L)) botTimer = setTimeout(drawBot, 4000);
  };
  drawBot();
  const tab = (t) => { $$('.camp-tab', node).forEach((b) => b.classList.toggle('on', b.dataset.t === t)); if (t === 'nueva') drawNueva(); else drawLista(); };
  $$('.camp-tab', node).forEach((b) => b.addEventListener('click', () => tab(b.dataset.t)));

  // borrador: lo último que usaste
  let last = null;
  try { const r = await db.select('hd_campaigns', 'select=body,closing,images,link&order=id.desc&limit=1'); last = r && r[0]; } catch (e) {}
  const draft = Object.assign({ title: '', list: '', skip: true }, {
    body: (last && last.body) || CAMP_DEF.body, closing: (last && last.closing) || CAMP_DEF.closing,
    images: (last && last.images && last.images.length ? last.images : CAMP_DEF.images).slice(0, 5), link: (last && last.link) || `${WEB_URL}contratar/`,
  }, store.get('hd_camp_draft', {}) || {});
  const save = () => store.set('hd_camp_draft', { title: draft.title, list: draft.list, body: draft.body, closing: draft.closing, images: draft.images, link: draft.link, skip: draft.skip });
  let check = null;

  function drawNueva() {
    box.innerHTML = '';
    const f = el(`<div class="camp-form">
      <label class="field"><span>Nombre de la campaña</span><input class="cp-title" maxlength="80" placeholder="Ej. Combo 180 diciembre" value="${esc(draft.title)}"></label>
      <label class="field"><span>Pega aquí tu lista (puede llevar texto, enlaces y números: solo se toman los números)</span>
        <textarea class="cp-list" rows="6" placeholder="+505 8504 5779&#10;8417 4830&#10;…">${esc(draft.list)}</textarea></label>
      <div class="camp-check"><div class="camp-sum">Pega tu lista para ver cuántos números encontré.</div></div>
      <label class="acc-ck"><input type="checkbox" class="cp-skip" ${draft.skip ? 'checked' : ''}> No mandar a clientes que tienen su combo activo</label>
      <label class="field"><span>Mensaje de la oferta (va después del saludo, que es distinto para cada uno)</span><textarea class="cp-body" rows="8">${esc(draft.body)}</textarea></label>
      <div class="field"><span>Imágenes (hasta 5, van después del mensaje)</span><div class="camp-imgs"></div></div>
      <label class="field"><span>Despedida ({enlace} se cambia por el enlace)</span><textarea class="cp-closing" rows="4">${esc(draft.closing)}</textarea></label>
      <label class="field"><span>Enlace para contratar</span><input class="cp-link" value="${esc(draft.link)}" autocapitalize="off" spellcheck="false"></label>
      <div class="field"><span>Así le llega a cada cliente</span><div class="camp-prev"></div></div>
      <p class="dev-intro">📲 Lo manda el bot de la PC del taller: a cualquier hora, máximo 100 por día (los números sin WhatsApp no cuentan), con 1½ a 4 minutos entre cada número. Cada número recibe <b>1 oferta cada 15 días</b> como máximo, y si responde <b>NO</b> ya no se le manda más.</p>
      <button class="btn-filled wide cp-send" disabled>Enviar oferta</button>
    </div>`);
    box.appendChild(f);
    const imgs = () => {
      const g = $('.camp-imgs', f); g.innerHTML = '';
      for (let i = 0; i < 5; i++) {
        const u = draft.images[i];
        const s = el(`<div class="camp-img">${u ? `<img src="${esc(u)}" alt="">` : `<div class="camp-img-empty">${ic('add')}</div>`}
          <div class="camp-img-btns"><label class="btn-text">${u ? 'Cambiar' : 'Agregar'}<input type="file" accept="image/*" hidden></label>${u ? '<button class="btn-text rm">Quitar</button>' : ''}</div></div>`);
        $('input', s).addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0]; if (!file) return;
          const stop = busy('Subiendo imagen…');
          try { const url = await campUpload(file); draft.images[i] = url; draft.images = draft.images.filter(Boolean); save(); imgs(); prev(); }
          catch (er) { snack(er.message); } finally { stop(); }
        });
        const rm = $('.rm', s); if (rm) rm.addEventListener('click', () => { draft.images.splice(i, 1); save(); imgs(); prev(); });
        g.appendChild(s);
      }
    };
    const prev = () => {
      const link = draft.link.trim();
      let cierre = draft.closing; if (link) cierre = cierre.includes('{enlace}') ? cierre.split('{enlace}').join(link) : (cierre ? cierre + '\n' : '') + '👉 ' + link;
      const wa = (s) => esc(s).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_([^_\n]+)_/g, '<i>$1</i>').replace(/\n/g, '<br>');
      $('.camp-prev', f).innerHTML = `<div class="wa-bub">${wa('¡Buenas tardes Ana! 😊\n\n' + draft.body)}</div>${draft.images.map((u) => `<div class="wa-bub img"><img src="${esc(u)}" alt=""></div>`).join('')}${cierre.trim() ? `<div class="wa-bub">${wa(cierre.trim())}</div>` : ''}
        <small class="acc-hint">El saludo cambia para cada número («¡Hola!», «Buenos días», «¿Cómo está?»…) y lleva su nombre si es cliente tuyo.</small>`;
    };
    let tmr = 0;
    const revisar = () => {
      clearTimeout(tmr);
      tmr = setTimeout(async () => {
        const ph = campPhones(draft.list), sum = $('.camp-sum', f), btn = $('.cp-send', f);
        if (!ph.length) { check = null; sum.textContent = draft.list.trim() ? 'No encontré números de celular en el texto.' : 'Pega tu lista para ver cuántos números encontré.'; btn.disabled = true; btn.textContent = 'Enviar oferta'; return; }
        sum.textContent = 'Revisando números…';
        try {
          check = await db.rpc('hd_campaign_create', { p_phones: ph, p_title: '', p_body: '', p_closing: '', p_images: [], p_link: '', p_skip_active: draft.skip, p_dry: true });
          const n = (check.enviar || []).length, a = (check.clientes_activos || []).length, q = (check.hace_menos_de_15_dias || []).length, no = (check.no_quieren || []).length;
          sum.innerHTML = `<b>Encontré ${ph.length} número${ph.length > 1 ? 's' : ''}:</b>
            <span class="camp-c ok">✅ ${n} para enviar</span>
            ${check.repetidos ? `<span class="camp-c">🔁 ${check.repetidos} repetido${check.repetidos > 1 ? 's' : ''} (se manda 1 sola vez)</span>` : ''}
            ${q ? `<span class="camp-c warn">⏳ ${q} ya recibieron oferta hace menos de 15 días</span>` : ''}
            ${a ? `<span class="camp-c">👤 ${a} con su combo activo</span>` : ''}
            ${no ? `<span class="camp-c bad">🚫 ${no} pidieron no recibir ofertas</span>` : ''}
            ${check.invalidos ? `<span class="camp-c bad">❌ ${check.invalidos} no válido${check.invalidos > 1 ? 's' : ''}</span>` : ''}
            ${n ? `<small class="acc-hint">${n <= 100 ? 'Empieza a salir en unos minutos (con la PC del taller prendida).' : `Con 100 por día tarda unos ${Math.ceil(n / 100)} días.`}</small>` : ''}`;
          btn.disabled = !n; btn.textContent = n ? `Enviar oferta a ${n} número${n > 1 ? 's' : ''}` : 'No hay números para enviar';
        } catch (e) { sum.textContent = e.message; btn.disabled = true; }
      }, 450);
    };
    $('.cp-title', f).addEventListener('input', (e) => { draft.title = e.target.value; save(); });
    $('.cp-list', f).addEventListener('input', (e) => { draft.list = e.target.value; save(); revisar(); });
    $('.cp-skip', f).addEventListener('change', (e) => { draft.skip = e.target.checked; save(); revisar(); });
    $('.cp-body', f).addEventListener('input', (e) => { draft.body = e.target.value; save(); prev(); });
    $('.cp-closing', f).addEventListener('input', (e) => { draft.closing = e.target.value; save(); prev(); });
    $('.cp-link', f).addEventListener('input', (e) => { draft.link = e.target.value; save(); prev(); });
    $('.cp-send', f).addEventListener('click', async (e) => {
      const b = e.currentTarget;
      const n = check && (check.enviar || []).length; if (!n) return;
      if (!draft.body.trim()) { snack('Escribe el mensaje de la oferta.'); return; }
      if (!(await confirmBox(`¿Enviar la oferta a ${n} número${n > 1 ? 's' : ''}?`, `El bot de la PC la irá mandando poco a poco (máximo 100 por día). Puedes pausarla o cancelarla en «Enviadas».`, 'Enviar'))) return;
      b.disabled = true;
      try {
        const r = await db.rpc('hd_campaign_create', { p_phones: campPhones(draft.list), p_title: draft.title.trim() || `Campaña ${fmtDay(new Date().toISOString())}`, p_body: draft.body, p_closing: draft.closing, p_images: draft.images.slice(0, 5), p_link: draft.link.trim(), p_skip_active: draft.skip, p_dry: false });
        if (!r || !r.campana) throw new Error('No quedó ningún número para enviar.');
        snack(`Listo: ${(r.enviar || []).length} números en cola. El bot los irá mandando.`, 4500);
        draft.list = ''; draft.title = ''; save(); tab('lista');
      } catch (er) { b.disabled = false; snack(er.message); }
    });
    imgs(); prev(); revisar();
  }

  async function drawLista() {
    box.innerHTML = '<div class="spinner" style="margin-top:60px"></div>';
    try {
      const [camps, items] = await Promise.all([
        db.select('hd_campaigns', 'select=*&order=id.desc&limit=50'),
        db.select('hd_campaign_items', 'select=campaign_id,status&limit=20000'),
      ]);
      box.innerHTML = '';
      if (!camps || !camps.length) { box.innerHTML = '<div class="empty"><h3>Todavía no hay campañas</h3>Crea la primera en «Nueva campaña».</div>'; return; }
      const est = { activa: '▶️ Enviando', pausada: '⏸️ Pausada', terminada: '✅ Terminada', cancelada: '⛔ Cancelada' };
      for (const c of camps) {
        const its = (items || []).filter((x) => x.campaign_id === c.id), cnt = (s) => its.filter((x) => x.status === s).length;
        const tot = its.length, env = cnt('enviado'), pen = cnt('pendiente');
        const card = el(`<div class="acc-card ${c.status === 'activa' ? 'ok' : c.status === 'pausada' ? 'warn' : 'none'}">
          <div class="acc-head"><b>${esc(c.title || 'Campaña')}</b><span class="acc-combo">${esc(est[c.status] || c.status)}</span></div>
          <div class="acc-st">${esc(fmtFull(c.created_at))}</div>
          <div class="camp-bar"><i style="width:${tot ? Math.round(env * 100 / tot) : 0}%"></i></div>
          <div class="acc-val">📤 ${env} enviados · ⏳ ${c.status === 'activa' || c.status === 'pausada' ? pen : 0} en cola${cnt('sin_whatsapp') ? ` · 📵 ${cnt('sin_whatsapp')} sin WhatsApp` : ''}${cnt('omitido') + cnt('cancelado') ? ` · 🚫 ${cnt('omitido') + cnt('cancelado')} omitidos` : ''}${cnt('fallo') ? ` · ⚠️ ${cnt('fallo')} con error` : ''} · de ${tot}</div>
          <div class="acc-btns">${c.status === 'activa' ? '<button class="btn-tonal pa">Pausar</button>' : c.status === 'pausada' ? '<button class="btn-tonal re">Reanudar</button>' : ''}${c.status === 'activa' || c.status === 'pausada' ? '<button class="btn-text ca">Cancelar</button>' : ''}<button class="btn-text ve">Ver números</button></div>
        </div>`);
        const set = async (s, msg) => { try { await db.update('hd_campaigns', `id=eq.${c.id}`, { status: s }); snack(msg); drawLista(); } catch (e) { snack(e.message); } };
        const pa = $('.pa', card); if (pa) pa.addEventListener('click', () => set('pausada', 'Campaña pausada.'));
        const re = $('.re', card); if (re) re.addEventListener('click', () => set('activa', 'Campaña reanudada.'));
        const ca = $('.ca', card); if (ca) ca.addEventListener('click', async () => { if (await confirmBox('¿Cancelar la campaña?', 'Los números que faltan ya no recibirán esta oferta.', 'Cancelar campaña')) set('cancelada', 'Campaña cancelada.'); });
        $('.ve', card).addEventListener('click', async () => {
          const rows = await db.select('hd_campaign_items', `campaign_id=eq.${c.id}&select=phone,name,status,reason,sent_at&order=id.asc&limit=2000`).catch(() => []);
          const lab = { pendiente: '⏳ En cola', enviado: '✅ Enviado', sin_whatsapp: '📵 Sin WhatsApp', omitido: '🚫 Omitido', fallo: '⚠️ Error', cancelado: '🚫 No quiere ofertas' };
          const body = el(`<div class="acc-histlist">${(rows || []).map((r) => `<div class="acc-h ${r.status === 'enviado' ? 'ok' : r.status === 'pendiente' ? '' : 'off'}"><b>${esc(fmtPhone(r.phone))}${r.name ? ' · ' + esc(r.name) : ''}</b><small>${esc(lab[r.status] || r.status)}${r.sent_at ? ' · ' + esc(fmtFull(r.sent_at)) : ''}${r.reason ? ' · ' + esc(r.reason) : ''}</small></div>`).join('')}</div>`);
          dialog({ title: c.title || 'Campaña', body, actions: [{ label: 'Cerrar', primary: true }] });
        });
        box.appendChild(card);
      }
    } catch (e) { box.innerHTML = `<div class="empty"><h3>No se pudo cargar</h3>${esc(e.message)}</div>`; }
  }
  drawNueva();
}

function accHistory(it) {
  const ids = it.docs.map((d) => d.id);
  const rows = Cuentas.rows.filter((r) => r.platform === it.key && (r.doc_ids || []).some((x) => ids.includes(x)));
  const body = el(`<div class="acc-histlist">${rows.length ? rows.map((r) => {
    const st = r.status === 'activa' ? accState(r) : { cls: 'old', txt: 'Reemplazada' };
    const v = Object.values(r.vals || {}).filter(Boolean);
    return `<div class="acc-h ${st.cls}"><b>${esc(fmtFull(r.entered_at))}</b><small>${r.status === 'activa' ? '✅ En uso · ' : ''}${esc(r.expires_at ? 'Vence ' + fmtDay(r.expires_at) : 'Sin fecha')}${r.status !== 'activa' ? ' · reemplazada' : ''}</small><code>${esc(v.join('  ·  '))}</code>${r.notes ? `<small>📝 ${esc(r.notes)}</small>` : ''}</div>`;
  }).join('') : '<p>Todavía no has puesto cuentas de esta plataforma desde el panel.</p>'}</div>`);
  dialog({ title: `Historial · ${it.name}`, body, actions: [{ label: 'Cerrar', primary: true }] });
}
function renderDocs() {
  const q = $('#search').value.trim().toLowerCase();
  let list = state.docs;
  if (state.filter === 'mine') list = list.filter((d) => d.owner_id === Auth.uid);
  if (state.filter === 'shared') list = list.filter((d) => d.owner_id !== Auth.uid);
  if (q) list = list.filter((d) => (d.title || '').toLowerCase().includes(q) || (d.owner_email || '').includes(q) || (d.owner_name || '').toLowerCase().includes(q));
  const canFolder = !q && state.filter !== 'shared';
  const inFolder = canFolder ? state.openFolder : null;
  $('#list-title').textContent = q ? 'Resultados' : inFolder ? inFolder : (state.filter === 'shared' ? 'Compartidos conmigo' : 'Recientes');
  $('#btn-layout').innerHTML = ic(state.layout === 'list' ? 'grid' : 'list');
  const box = $('#doc-list');
  box.className = 'doc-list' + (state.layout === 'grid' ? ' grid' : '');
  const n = state.requests.length;
  const rb = $('#req-banner'); rb.hidden = !n;
  if (n) rb.innerHTML = `${ic('inbox')}<div><b>${n === 1 ? '1 persona pide' : n + ' personas piden'} acceso</b> a tus documentos. Toca para revisar.</div>`;
  let dvb = $('#dev-banner');
  if (!dvb) { dvb = el('<div class="req-banner dev-banner" id="dev-banner" hidden></div>'); rb.after(dvb); dvb.addEventListener('click', openDevices); }
  const nd = Devices.pendingClients();
  dvb.hidden = !nd;
  if (nd) dvb.innerHTML = `${ic('lock')}<div><b>${nd === 1 ? '1 cliente intentó' : nd + ' clientes intentaron'} entrar desde otro dispositivo.</b> Toca para aprobar o dejar bloqueado.</div>`;
  let acb = $('#acc-banner');
  if (!acb) { acb = el('<div class="req-banner acc-banner" id="acc-banner" hidden></div>'); dvb.after(acb); acb.addEventListener('click', openCuentas); }
  const sl = Cuentas.soonList || [];
  acb.hidden = !sl.length;
  if (sl.length) {
    const off = sl.filter((r) => daysLeft(r.expires_at) < 0).length;
    acb.innerHTML = `${ic('key')}<div><b>${off ? `${off} cuenta${off > 1 ? 's' : ''} vencida${off > 1 ? 's' : ''}` : ''}${off && sl.length > off ? ' y ' : ''}${sl.length > off ? `${sl.length - off} por vencer` : ''}</b>: ${esc(sl.slice(0, 4).map((r) => r.name || r.platform).join(', '))}. Toca para poner la cuenta nueva.</div>`;
  }
  if (!list.length) {
    box.className = 'doc-list';
    box.innerHTML = q
      ? `<div class="empty"><h3>Sin resultados</h3>No hay documentos que coincidan con «${esc(q)}».</div>`
      : state.filter === 'shared'
        ? `<div class="empty">${emptyArt()}<h3>Nada compartido todavía</h3>Cuando alguien apruebe tu correo en un documento, aparecerá aquí.</div>`
        : `<div class="empty">${emptyArt()}<h3>Crea un documento</h3>Toca el botón + para crear tu primer documento HTML.</div>`;
    return;
  }
  box.innerHTML = '';
  const mkRow = (d) => {
    const own = d.owner_id === Auth.uid;
    const sub = own
      ? `${state.sharedDocs.has(d.id) ? ic('people') : ''}<span>Actualizado ${esc(timeAgo(d.updated_at))}</span>`
      : `${ic(state.myShares[d.id] === 'editor' ? 'edit' : 'eye')}<span>De ${esc(d.owner_name || d.owner_email)} · actualizada ${esc(timeAgo(d.updated_at))}</span>`;
    const row = el(`<div class="doc-row" role="button"><div class="doc-ico">${docIcon()}</div><div class="doc-meta"><div class="doc-txt"><div class="doc-name">${esc(d.title || 'Documento sin título')}</div><div class="doc-sub">${sub}</div></div><button class="icon-btn small" aria-label="Opciones">${ic('more')}</button></div></div>`);
    row.addEventListener('click', (e) => { if (e.target.closest('.icon-btn')) return; Doc.open(d.id); });
    $('.icon-btn', row).addEventListener('click', (e) => { e.stopPropagation(); docMenu(d); });
    box.appendChild(row);
  };
  const FEMO = { 'Combos': '🎬', 'Individuales': '📺', 'Cuentas individuales': '📺' };
  const FGRAD = { 'Combos': 'linear-gradient(135deg,#f0b429,#ff8a3c)', 'Individuales': 'linear-gradient(135deg,#7c3aed,#b58bff)' };
  if (canFolder && !inFolder) {
    const folders = {}; const loose = [];
    for (const d of list) {
      const f = (d.owner_id === Auth.uid && d.folder) ? d.folder : '';
      if (f) (folders[f] = folders[f] || []).push(d); else loose.push(d);
    }
    for (const fname of Object.keys(folders).sort()) {
      const emo = FEMO[fname] || '📁', grad = FGRAD[fname] || 'linear-gradient(135deg,#7c3aed,#b58bff)';
      const fr = el(`<div class="doc-row folder-row" role="button"><div class="doc-ico" style="background:${grad};display:flex;align-items:center;justify-content:center;font-size:24px;box-shadow:0 4px 12px rgba(0,0,0,.25)">${emo}</div><div class="doc-meta"><div class="doc-txt"><div class="doc-name">${esc(fname)}</div><div class="doc-sub"><span>${folders[fname].length} documento${folders[fname].length > 1 ? 's' : ''} · toca para abrir</span></div></div><span class="icon-btn small" style="pointer-events:none;font-size:20px;font-weight:700">›</span></div></div>`);
      fr.addEventListener('click', () => { state.openFolder = fname; renderList(); });
      box.appendChild(fr);
    }
    for (const d of loose) mkRow(d);
  } else {
    if (inFolder) {
      const back = el(`<div class="doc-row back-row" role="button"><div class="doc-ico" style="display:flex;align-items:center;justify-content:center;font-size:26px;background:var(--surface-2)">‹</div><div class="doc-meta"><div class="doc-txt"><div class="doc-name">Volver a las carpetas</div><div class="doc-sub"><span>Estás en «${esc(inFolder)}»</span></div></div></div></div>`);
      back.addEventListener('click', () => { state.openFolder = null; renderList(); });
      box.appendChild(back);
    }
    const view = inFolder ? list.filter((d) => d.owner_id === Auth.uid && (d.folder || '') === inFolder) : list;
    for (const d of view) mkRow(d);
  }
}
function emptyArt() {
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="var(--surface-2)"/><g transform="translate(37 26) scale(1.55)">${docIcon().replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></svg>`;
}
function initPullToRefresh() {
  const main = $('#home-main'), ptr = $('#ptr');
  let y0 = null, dy = 0;
  main.addEventListener('touchstart', (e) => { y0 = main.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  main.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0) { ptr.style.transition = 'none'; ptr.style.height = Math.min(70, dy / 2.2) + 'px'; }
  }, { passive: true });
  main.addEventListener('touchend', async () => {
    if (y0 == null) return;
    ptr.style.transition = '';
    if (dy / 2.2 > 50) {
      ptr.style.height = '56px'; ptr.classList.add('loading');
      await loadHome(true);
      ptr.classList.remove('loading');
    }
    ptr.style.height = '0'; y0 = null;
  });
}

function docMenu(d) {
  const role = docRole(d), own = role === 'propietario';
  sheet({
    title: d.title || 'Documento sin título', icon: `<div class="doc-ico">${docIcon()}</div>`,
    sub: own ? `Código: ${d.code}` : `De ${d.owner_name || d.owner_email} · ${role === 'editor' ? 'Puedes editar' : 'Solo lectura'}`,
    items: [
      { icon: 'eye', label: 'Abrir', onClick: () => Doc.open(d.id) },
      own && { icon: 'personAdd', label: 'Compartir', onClick: () => openShare(d) },
      own && { icon: 'link', label: 'Copiar enlace', onClick: () => { Native.copyText(shareLink(d)); snack('Enlace copiado.'); } },
      (own || role === 'editor') && { icon: 'rename', label: 'Cambiar nombre', onClick: () => renameDoc(d) },
      (own || role === 'editor') && { icon: 'upload', label: 'Reemplazar con archivo .html', sub: 'Cambia los datos, mismo enlace', onClick: () => replaceDocFile(d) },
      own && { icon: 'download', label: 'Descargar archivo HTML', onClick: () => downloadDoc(d.id) },
      own && { icon: 'info', label: 'Detalles', onClick: () => openDetails(d) },
      '-',
      own && { icon: 'delete', label: 'Eliminar', danger: true, onClick: () => deleteDoc(d) },
      !own && { icon: 'removeUser', label: 'Quitar de mi lista', danger: true, onClick: () => leaveDoc(d) },
    ],
  });
}

async function createDoc(tpl, html, title) {
  title = title || 'Documento sin título';
  const stop = busy('Creando documento…');
  try {
    const content = html ? ensureDoc(html, title) : tpl.make(title);
    const [row] = await db.insert('hd_documents', { title, content: content.length > BIG_HTML ? '' : content });
    if (content.length > BIG_HTML) { await persistContent(row, content); row.content = content; }
    stop();
    state.docs.unshift(row);
    Doc.open(row.id, { edit: true, code: !!(tpl && tpl.code), fresh: row });
  } catch (e) { stop(); snack(e.message); }
}
function openNewSheet() {
  sheet({
    title: 'Nuevo',
    items: [
      { icon: 'doc', label: 'Nuevo documento', sub: 'En blanco', onClick: () => askTitleThen(tpl('blank')) },
      { icon: 'moon', label: 'Documento con fondo oscuro', sub: 'Todos lo verán oscuro', onClick: () => askTitleThen(tpl('blank-dark')) },
      { icon: 'video', label: 'Página con video', sub: 'Título, texto y video', onClick: () => askTitleThen(tpl('video')) },
      { icon: 'title', label: 'Anuncio / promoción', sub: 'Encabezado de color y lista', onClick: () => askTitleThen(tpl('promo')) },
      { icon: 'code', label: 'Escribir código HTML', sub: 'Editor de código', onClick: () => askTitleThen(tpl('code')) },
      '-',
      { icon: 'upload', label: 'Importar archivo HTML', sub: 'Desde tu teléfono', onClick: importHtml },
    ],
  });
}
async function askTitleThen(tpl) {
  const t = await promptBox({ title: 'Nombre del documento', value: '', placeholder: 'Documento sin título', ok: 'Crear' });
  if (t === null) return;
  createDoc(tpl, null, t || 'Documento sin título');
}
function pickFile(accept) {
  return new Promise((res) => {
    const old = $('#pick-file');
    const inp = old.cloneNode(); old.replaceWith(inp);
    inp.accept = accept;
    inp.addEventListener('change', () => res(inp.files && inp.files[0] ? inp.files[0] : null), { once: true });
    inp.click();
  });
}
async function importHtml() {
  const f = await pickFile('text/html,.html,.htm');
  if (!f) return;
  if (f.size > MAX_IMPORT) { dialog({ title: 'Archivo muy grande', text: `Pesa ${(f.size / 1048576).toFixed(1)} MB y el máximo es 40 MB.`, actions: [{ label: 'Aceptar', primary: true }] }); return; }
  const text = await f.text();
  const m = text.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = ((m && m[1].trim()) || f.name.replace(/\.html?$/i, '') || 'Documento importado').slice(0, 120);
  if (text.length < BIG_HTML && !/src\s*=\s*["']?data:(image|video|audio)\//i.test(text)) { createDoc(null, text, title); return; }
  // archivo grande: primero se crea el documento, luego se suben sus imágenes/videos y al final el HTML
  const pb = progressBox('Importando archivo…');
  let row = null;
  try {
    [row] = await db.insert('hd_documents', { title, content: '' });
    const doc = parseHtml(ensureDoc(text, title));
    const res = await extractEmbedded(doc, row.id, (p) => pb.set(p * 0.85));
    const html = serialize(doc);
    await persistContent(row, html, null, (p) => pb.set(0.85 + p * 0.15));
    pb.close();
    state.docs.unshift(row);
    if (res.skipped) snack(`${res.skipped} archivo(s) incrustado(s) no se pudieron subir (más de 50 MB o tipo no permitido).`, 5000);
    else if (res.total) snack(`Importado: ${res.total} imagen(es)/video(s) guardados aparte.`);
    Doc.open(row.id);
  } catch (e) {
    pb.close();
    if (row) { files.removeFolder(row.id); db.remove('hd_documents', `id=eq.${row.id}`).catch(() => {}); }
    snack(e.message, 5000);
  }
}
// Cambia todo el contenido del documento por un archivo .html (mismo enlace, mismos accesos).
async function replaceDocFile(d, after) {
  const f = await pickFile('text/html,.html,.htm');
  if (!f) return;
  if (f.size > MAX_IMPORT) { dialog({ title: 'Archivo muy grande', text: `Pesa ${(f.size / 1048576).toFixed(1)} MB y el máximo es 40 MB.`, actions: [{ label: 'Aceptar', primary: true }] }); return; }
  if (!(await confirmBox('¿Reemplazar el contenido?', `Todo lo de «${d.title}» se cambiará por el archivo «${f.name}». Tus clientes verán los datos nuevos al momento, con el mismo enlace y sus mismos accesos.`, 'Reemplazar'))) return;
  const pb = progressBox('Reemplazando contenido…');
  try {
    const text = await f.text();
    if (!/<(html|body|div|p|h1|h2|section|article|table)\b/i.test(text)) throw new Error('Ese archivo no parece una página HTML.');
    const [row] = await db.select('hd_documents', `id=eq.${d.id}&select=id,title,content_path,updated_at`);
    if (!row) throw new Error('No se encontró el documento.');
    const doc = parseHtml(ensureDoc(text, row.title));
    setTitleTag(doc, row.title);
    stripMedia(doc); // quita los enlaces temporales de fotos/videos que trae un archivo descargado
    const res = await extractEmbedded(doc, row.id, (p) => pb.set(p * 0.85));
    const html = serialize(doc);
    const rows = await persistContent(row, html, `id=eq.${row.id}`, (p) => pb.set(0.85 + p * 0.15));
    pb.close();
    if (!rows || !rows.length) throw new Error('No se pudo guardar. Intenta de nuevo.');
    d.updated_at = rows[0].updated_at;
    const cached = state.docs.find((x) => x.id === d.id); if (cached) cached.updated_at = d.updated_at;
    snack(res && res.skipped ? `Reemplazado, pero ${res.skipped} archivo(s) incrustado(s) no se pudieron subir.` : 'Listo: contenido reemplazado. Tus clientes ya ven los datos nuevos.', 5000);
    if (after) after(); else if (state.screen === 'home') renderList();
  } catch (e) { pb.close(); snack(e.message, 5000); }
}
async function renameDoc(d, after) {
  const t = await promptBox({ title: 'Cambiar nombre', value: d.title, ok: 'Guardar', validate: (v) => (v ? '' : 'Escribe un nombre.') });
  if (!t || t === d.title) return;
  try {
    await db.update('hd_documents', `id=eq.${d.id}`, { title: t });
    d.title = t;
    const cached = state.docs.find((x) => x.id === d.id); if (cached) cached.title = t;
    if (state.screen === 'home') renderList();
    after && after(t);
    snack('Nombre cambiado.');
  } catch (e) { snack(e.message); }
}
async function deleteDoc(d, after) {
  if (!(await confirmBox('¿Eliminar documento?', `«${d.title}» se borrará para siempre, junto con sus videos. Las personas aprobadas ya no podrán abrirlo.`, 'Eliminar', true))) return;
  const stop = busy('Eliminando…');
  try {
    await files.removeFolder(d.id);
    await db.remove('hd_documents', `id=eq.${d.id}`);
    state.docs = state.docs.filter((x) => x.id !== d.id);
    stop(); snack('Documento eliminado.');
    if (after) after(); else renderList();
  } catch (e) { stop(); snack(e.message); }
}
async function leaveDoc(d, after) {
  if (!(await confirmBox('¿Quitar de tu lista?', `Ya no podrás abrir «${d.title}» a menos que el propietario te vuelva a aprobar.`, 'Quitar', true))) return;
  try {
    await db.remove('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(Auth.email)}`);
    state.docs = state.docs.filter((x) => x.id !== d.id);
    snack('Quitado de tu lista.');
    if (after) after(); else renderList();
  } catch (e) { snack(e.message); }
}
async function downloadDoc(id) {
  const stop = busy('Preparando archivo…');
  try {
    const [d] = await db.select('hd_documents', `id=eq.${id}&select=title,content,content_path`);
    await loadContent(d);
    const doc = parseHtml(d.content);
    await resolveMedia(doc);
    const name = (d.title || 'documento').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) + '.html';
    stop();
    Native.saveFile(name, serialize(doc));
  } catch (e) { stop(); snack(e.message); }
}
function openDetails(d) {
  const body = el(`<div>
    <div class="info-row"><small>Propietario</small><div>${esc(d.owner_name ? d.owner_name + ' · ' + d.owner_email : d.owner_email)}</div></div>
    <div class="info-row"><small>Código del documento</small><div>${esc(d.code)}</div></div>
    <div class="info-row"><small>Creado</small><div>${esc(fmtFull(d.created_at))}</div></div>
    <div class="info-row"><small>Última modificación</small><div>${esc(fmtFull(d.updated_at))}${d.edited_by ? ' · ' + esc(d.edited_by) : ''}</div></div>
  </div>`);
  sheet({ title: 'Detalles', icon: `<div class="doc-ico">${docIcon()}</div>`, body });
}

// ===================================================================== menú lateral y cuenta
// focus: opción del menú que se marca y se muestra (al volver con «atrás» desde esa pantalla)
function openDrawer(focus) {
  if (typeof focus !== 'string') focus = '';
  const n = state.requests.length;
  const node = el(`<div class="layer"><div class="scrim"></div><nav class="drawer">
    <div class="drawer-head">${docIcon()}<span>Streaming</span></div>
    <button class="drawer-item active" data-a="docs">${ic('doc')}Documentos</button>
    <button class="drawer-item" data-a="code">${ic('key')}Abrir con código</button>
    <button class="drawer-item" data-a="req">${ic('inbox')}Solicitudes de acceso${n ? `<span class="badge">${n}</span>` : ''}</button>
    ${typeof Pagos !== 'undefined' && Pagos.owner && Object.keys(Pagos.prices || {}).length ? `<button class="drawer-item" data-a="admin">${ic('people')}Administrar<span class="drawer-sub">Combos</span></button>` : ''}
    ${typeof Pagos !== 'undefined' && Pagos.owner ? `<button class="drawer-item" data-a="pagos">${ic('receipt')}Pagos de clientes${Pagos.badgeOwner ? `<span class="badge">${Pagos.badgeOwner}</span>` : ''}</button>` : ''}
    ${typeof Pagos !== 'undefined' ? `<button class="drawer-item" data-a="pagar">${ic('money')}Pagar / renovar</button><button class="drawer-item" data-a="mispagos">${ic('receipt')}Mis pagos${Pagos.badgeClient ? `<span class="badge">${Pagos.badgeClient}</span>` : ''}</button>` : ''}
    ${state.docs.some((d) => d.owner_id === Auth.uid) ? `<button class="drawer-item" data-a="cuentas">${ic('key')}Panel de cuentas${(Cuentas.soonList || []).length ? `<span class="badge">${Cuentas.soonList.length}</span>` : '<span class="drawer-sub">Plataformas</span>'}</button>` : ''}
    ${state.docs.some((d) => d.owner_id === Auth.uid) ? `<button class="drawer-item" data-a="camp">${ic('chat')}Campañas de WhatsApp<span class="drawer-sub">Ofertas</span></button>` : ''}
    ${window.Android && window.Android.sendSmsVia && typeof Campana !== 'undefined' && state.docs.some((d) => d.owner_id === Auth.uid) ? `<button class="drawer-item" data-a="campsms">${ic('chat')}Campaña de SMS<span class="drawer-sub">Desde tus chips</span></button>` : ''}
    ${typeof Perfiles !== 'undefined' && state.docs.some((d) => d.owner_id === Auth.uid) ? `<button class="drawer-item" data-a="perfiles">${ic('key')}Perfiles de Netflix<span class="drawer-sub">PIN por cliente</span></button>` : ''}
    ${state.docs.some((d) => d.owner_id === Auth.uid) ? `<button class="drawer-item" data-a="devs">${ic('lock')}Dispositivos de clientes${Devices.pendingClients() ? `<span class="badge">${Devices.pendingClients()}</span>` : ''}</button>` : ''}
    ${window.Android && window.Android.smsState && state.docs.some((d) => d.owner_id === Auth.uid) ? `<button class="drawer-item" data-a="sms">${ic('chat')}Cobros por SMS<span class="drawer-sub">${(smsInfo() || {}).on ? 'Activados' : 'Apagados'}</span></button>` : ''}
    <button class="drawer-item" data-a="refresh">${ic('refresh')}Actualizar</button>
    <button class="drawer-item" data-a="sec">${ic('shield')}Seguridad</button>
    ${window.Android && window.Android.openWhatsApp ? `<button class="drawer-item" data-a="wa">${ic('chat')}WhatsApp para enviar${store.get('hd_wa_app', '') ? `<span class="drawer-sub">${esc(WA_APPS[store.get('hd_wa_app', '')] || '')}</span>` : ''}</button>` : ''}
    <button class="drawer-item" data-a="out">${ic('logout')}Cerrar sesión</button>
    <div class="drawer-foot">Docs HTML ${esc(Native.version())}<br>${esc(Auth.email)}</div>
  </nav></div>`);
  const L = pushLayer(node);
  $('.scrim', node).addEventListener('click', () => L.close());
  const fb = focus && $(`.drawer-item[data-a="${focus}"]`, node);
  if (fb) {
    $$('.drawer-item.active', node).forEach((x) => x.classList.toggle('active', false));
    fb.classList.add('active');
    setTimeout(() => { try { fb.scrollIntoView({ block: 'center' }); } catch (e) {} }, 0);
  }
  $$('.drawer-item', node).forEach((b) => b.addEventListener('click', () => {
    L.close();
    const a = b.dataset.a;
    if (a === 'code') openByCode();
    if (a === 'req') openRequests();
    if (a === 'admin') openManage();
    if (a === 'pagos') Pagos.openAdmin();
    if (a === 'pagar') Pagos.openPay();
    if (a === 'mispagos') Pagos.openMine();
    if (a === 'refresh') loadHome();
    if (a === 'sec') openSecurity();
    if (a === 'devs') openDevices();
    if (a === 'cuentas') openCuentas();
    if (a === 'camp') openCampanas();
    if (a === 'campsms') Campana.open();
    if (a === 'perfiles') Perfiles.open();
    if (a === 'sms') openSms();
    if (a === 'wa') chooseWaApp();
    if (a === 'out') signOut();
  }));
}
// ---- cobros por SMS: el celular del vendedor los manda con su propio chip
function smsInfo() { try { return JSON.parse(window.Android.smsState()); } catch (e) { return null; } }
function openSms() {
  if (!smsInfo()) { snack('Actualiza la app para usar los cobros por SMS.'); return; }
  const body = el('<div class="sms-box"></div>');
  let L = null;
  const draw = () => {
    const x = smsInfo() || {};
    const on = x.on && x.perm;
    body.innerHTML = `<p style="margin-top:0">Tu celular le manda un <b>SMS de cobro</b> a cada cliente que tiene su número guardado: <b>un día antes</b> de que venza y <b>cuando vence</b>, con el enlace para renovar. Sale de <b>tu propio chip</b> (cuesta lo que cobre tu plan).</p>
      <div class="sms-st ${on ? 'on' : ''}">${on ? '✅ Activados' : '⏸️ Apagados'}${x.sent ? ` · ${x.sent} SMS enviados` : ''}${x.last ? `<small>Último: ${esc(x.last)}</small>` : ''}</div>
      ${x.tel === false ? '<p class="c-err">Este celular no tiene línea para mandar SMS.</p>' : ''}
      ${!x.watching ? '<p class="c-err">Activa también los avisos de pagos en este celular (se activan solos al abrir «Pagos de clientes»).</p>' : ''}
      ${x.on && !x.perm ? `<p class="c-err">Android no dio el permiso de SMS. Toca «Abrir ajustes» → Permisos → SMS → Permitir. Si sale bloqueado, toca ⋮ arriba a la derecha → «Permitir ajustes restringidos» y vuelve a intentarlo.</p>` : ''}
      <p class="sms-note">Solo se mandan entre 8 am y 8 pm, uno por cliente en cada aviso. El celular revisa cada 15 minutos aunque la app esté cerrada.</p>`;
    const b = L && $('.dialog-actions .btn-filled', L.node); if (b) b.textContent = on ? 'Apagar' : 'Activar';
  };
  window.hdSmsState = (r) => {
    if (r === 'no') { const x = smsInfo() || {}; if (!x.perm) snack('Sin el permiso de SMS no se pueden mandar los cobros.', 4500); }
    if (r === 'ok') snack('Cobros por SMS activados.');
    draw();
  };
  draw();
  L = dialog({ title: 'Cobros por SMS', body, onClose: () => { window.hdSmsState = null; }, actions: [
    { label: 'Abrir ajustes', onClick: () => { try { window.Android.openAppSettings(CFG.token || ''); } catch (e) {} return false; } },
    { label: 'Cerrar' },
    { label: (smsInfo() || {}).on && (smsInfo() || {}).perm ? 'Apagar' : 'Activar', primary: true, onClick: () => {
      const x = smsInfo() || {};
      window.Android.setSms(CFG.token || '', !(x.on && x.perm));
      setTimeout(draw, 300);
      return false;
    } },
  ] });
  draw();
}
// la app abre el panel o los dispositivos desde una notificación
window.hdOpen = async (what) => {
  for (let i = 0; i < 20 && !(Auth.s && state.docs.length); i++) await sleep(300);
  if (!Auth.s) return;
  closeAllLayers();
  if (what === 'cuentas') openCuentas();
  if (what === 'dispositivos') openDevices();
};

// «Administrar»: elegir el combo (380, 180…) y abrir directo su pantalla de clientes
function openManage() {
  const pr = (typeof Pagos !== 'undefined' && Pagos.prices) || {};
  const docs = Object.keys(pr).map((id) => (state.docs || []).find((d) => d.id === id)).filter(Boolean)
    .sort((a, b) => (pr[b.id].NIO || 0) - (pr[a.id].NIO || 0));
  if (!docs.length) { snack('No hay combos para administrar.'); return; }
  sheet({
    title: 'Administrar', sub: '¿Qué combo quiere administrar?',
    items: [...docs.map((d) => ({ icon: 'people', label: pr[d.id].name || d.title, sub: `${pr[d.id].NIO ? 'C$' + pr[d.id].NIO + ' al mes · ' : ''}Clientes, vencidos y pagos`, onClick: () => openShare(d, () => loadHome()) })),
      '-', { icon: 'share', label: 'Compartir la tienda', sub: 'Página con los combos, los planes y las formas de pago', onClick: shareTienda },
      { icon: 'copy', label: 'Copiar enlace de la tienda', onClick: () => { try { Native.copyText(TIENDA_URL); } catch (e) {} snack('Enlace copiado'); } },
      '-', { icon: 'share', label: 'Compartir enlace para contratar', sub: 'Va directo al formulario de pago', onClick: shareContract },
      { icon: 'copy', label: 'Copiar enlace para contratar', onClick: () => { try { Native.copyText(CONTRACT_URL); } catch (e) {} snack('Enlace copiado'); } }],
  });
}
const CONTRACT_URL = 'https://jjfs892009-byte.github.io/docs-html-web/contratar/';
const TIENDA_URL = 'https://jjfs892009-byte.github.io/docs-html-web/tienda/';
function shareContract() {
  Native.shareText(`🎄 *Streaming Nicaragua*\nTodas sus plataformas en un solo combo.\n\n👉 Vea los combos y contrate aquí:\n${CONTRACT_URL}\n\n💬 WhatsApp: https://wa.me/50588449696`);
}
function shareTienda() {
  Native.shareText(`🎬 *Streaming Nicaragua*\nTodas sus plataformas en un solo lugar.\n\n🛒 Vea los combos, los planes y las formas de pago aquí:\n${TIENDA_URL}\n\n💬 WhatsApp: https://wa.me/50588449696`);
}
function openAccount() {
  const body = el(`<div style="text-align:center;padding:4px 24px 12px">${avatar(Auth.name, Auth.email, 'big')}<div style="font-size:18px">${esc(Auth.name)}</div><div style="color:var(--on-2);font-size:14px">${esc(Auth.email)}</div></div>`);
  sheet({ body, items: ['-', { icon: 'key', label: 'Abrir con código', onClick: openByCode }, { icon: 'shield', label: 'Seguridad', onClick: openSecurity }, { icon: 'logout', label: 'Cerrar sesión', onClick: signOut }] });
}
async function signOut() {
  if (!(await confirmBox('¿Cerrar sesión?', 'Tendrás que escribir tu correo y contraseña para volver a entrar.', 'Cerrar sesión'))) return;
  await Auth.signOut();
  state.docs = []; state.requests = [];
  go('login');
}
function openSecurity() {
  dialog({
    title: 'Cómo se protegen tus documentos',
    body: el(`<div style="font-size:14px;color:var(--on-2)">
      <p>• Solo pueden abrir un documento <b>tú</b> y los <b>correos que apruebes</b> en «Compartir». Nadie más lo ve, aunque tenga el código.</p>
      <p>• Con el código, otra persona solo puede <b>pedirte acceso</b>; tú decides si aprobar o rechazar.</p>
      <p>• En esta app <b>no se pueden tomar capturas</b> ni grabar la pantalla (sale negra), y el texto <b>no se puede seleccionar ni copiar</b> al leer.</p>
      <p>• Los videos se guardan en privado; los lectores no tienen botón de descarga.</p>
      <p style="margin:0">• Nada impide que alguien le tome foto a la pantalla con otro teléfono: comparte solo con personas de confianza.</p>
    </div>`),
    actions: [{ label: 'Entendido', primary: true }],
  });
}

// ===================================================================== abrir con código / pedir acceso
async function openByCode(prefill) {
  const code = await promptBox({
    title: 'Abrir con código', text: 'Escribe el código de 8 letras y números que te dio el propietario.', value: prefill || '',
    placeholder: 'Ej. 4F7A2C9B', ok: 'Buscar', validate: (v) => (/^[0-9a-zA-Z]{8}$/.test(v.replace(/\s/g, '')) ? '' : 'El código tiene 8 letras o números.'),
  });
  if (!code) return;
  openCode(code);
}
async function openCode(code) {
  const c = String(code).replace(/\s/g, '').toUpperCase();
  if (!/^[0-9A-Z]{8}$/.test(c)) { snack('Código no válido.'); return; }
  const stop = busy('Buscando…');
  let rows;
  try { rows = await db.rpc('hd_find_code', { p_code: c }); } catch (e) { stop(); snack(e.message); return; }
  stop();
  const r = rows && rows[0];
  if (!r) { dialog({ title: 'No encontrado', text: 'No existe ningún documento con ese código. Revisa que esté bien escrito.', actions: [{ label: 'Aceptar', primary: true }] }); return; }
  if (r.my_role) { store.del('hd_pending_key'); Doc.open(r.id); return; }
  // El enlace que mandó el vendedor ya trae la clave: se usa sola, sin que el cliente la escriba
  const pk = String(store.get('hd_pending_key', '') || '');
  if (pk) {
    const stop2 = busy('Activando tu acceso…');
    try {
      const res = await db.rpc('hd_redeem_invite', { p_code: c, p_key: pk });
      stop2();
      if (!(typeof res === 'string' && res.startsWith('ERR:'))) {
        store.del('hd_pending_key');
        snack('¡Listo! Ya tienes acceso.');
        Doc.open(res);
        return;
      }
    } catch (e) { stop2(); }
  }
  if (r.expired) { expiredPage(c, r.id); return; }
  requestAccessPage(c, r);
}
// Caja "¿Te enviaron una clave?" (la usan la página de pedir acceso y la de servicio vencido)
function keyBoxHtml(title) {
  return `<div class="key-box">
      <div class="key-title">${ic('key')}${esc(title)}</div>
      <input class="inp key-inp" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ej. K7P2QX">
      <p class="form-err key-err"></p>
      <button class="btn-filled wide key-go">Entrar con la clave</button>
    </div>`;
}
function wireKeyBox(node, code, L) {
  const kin = $('.key-inp', node), kerr = $('.key-err', node), b = $('.key-go', node);
  kin.addEventListener('input', () => { kin.value = kin.value.toUpperCase().replace(/[^0-9A-Z]/g, ''); kerr.textContent = ''; });
  const pk = String(store.get('hd_pending_key', '') || '');
  if (pk && !kin.value) kin.value = pk.toUpperCase();
  const redeem = async () => {
    const key = kin.value.trim();
    if (key.length < 6) { kerr.textContent = 'La clave tiene 6 letras o números.'; kin.focus(); return; }
    if (key === String(code).toUpperCase()) { kerr.textContent = 'Ese es el código del documento. La clave es la de 6 letras o números que te enviaron en el mensaje.'; kin.select(); return; }
    b.disabled = true; b.textContent = 'Comprobando…';
    try {
      const res = await db.rpc('hd_redeem_invite', { p_code: code, p_key: key });
      if (typeof res === 'string' && res.startsWith('ERR:')) { kerr.textContent = res.slice(4); return; }
      L.close();
      store.del('hd_pending_key');
      snack('¡Listo! Ya tienes acceso.');
      Doc.open(res);
    } catch (ex) { kerr.textContent = ex.message; }
    finally { b.disabled = false; b.textContent = 'Entrar con la clave'; }
  };
  b.addEventListener('click', redeem);
  kin.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); redeem(); } });
}
// Lo que ve un cliente que abre su cuenta en un segundo celular o computadora.
let devicePageL = null;
function devicePage() {
  if (devicePageL && layers.includes(devicePageL)) return;
  if (state.screen === 'doc') { Doc.loadToken++; Doc.stopLive(); go('home'); }
  const msg = `Hola, necesito abrir mi combo en este dispositivo (${deviceLabel(navigator.userAgent, Device.os())}). Mi correo es ${Auth.email}`;
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2></h2></div><div class="full-body"><div class="access-page expired-page dev-page">
    ${ic('lock', 'big')}
    <h2>Cuenta abierta en otro dispositivo</h2>
    <p class="exp-main">Esta cuenta ya está abierta en otro dispositivo.</p>
    <p>Cada cuenta funciona en <b>un solo celular o computadora</b>. Si cambió de celular, usa otro navegador o borró los datos del navegador, escríbale al vendedor para pasar su cuenta a este dispositivo.</p>
    <button class="btn-filled wide wa-btn">${ic('chat')}Escribirle al vendedor</button>
    <button class="btn-text wide retry">Ya me lo aprobaron · intentar de nuevo</button>
    <p class="dev-note">Este dispositivo: <b>${esc(deviceLabel(navigator.userAgent, Device.os()))}</b><br>Cuenta: <b>${esc(Auth.email)}</b><br>Por seguridad, cada intento queda registrado con el dispositivo y la zona aproximada desde donde se hizo.</p>
  </div></div></div>`);
  const L = devicePageL = pushLayer(node, () => { devicePageL = null; });
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  $('.wa-btn', node).addEventListener('click', () => openWa(PAY_WA, msg));
  $('.retry', node).addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    const r = await Device.claim(true);
    b.disabled = false;
    if (r === 'otro') { snack('Todavía no está aprobado. Escríbale al vendedor.', 4500); return; }
    L.close(); loadHome();
  });
}

// Códigos de Netflix (actualizar hogar / código de acceso): los trae el servidor y solo se ven en el dispositivo autorizado.
let codigosL = null;
async function openCodigos() {
  if (codigosL && layers.includes(codigosL)) return;
  if (!Auth.s) { snack('Inicia sesión para ver tus códigos.'); return; }
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2>Mis códigos de Netflix</h2></div>
    <div class="full-body cod-body"><div class="cod-owner"></div><p class="dev-intro">Pide el código o la actualización de hogar en tu TV o celular y espera aquí. Se actualiza sola cada 15 segundos.</p>
    <div class="cod-list"><div class="spinner" style="margin-top:40px"></div></div><p class="cod-st"></p></div></div>`);
  let timer = 0;
  const L = codigosL = pushLayer(node, () => { clearTimeout(timer); codigosL = null; });
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  const list = $('.cod-list', node), st = $('.cod-st', node);
  // el vendedor puede cambiar aquí la contraseña del mes de su página de códigos
  if (state.docs.some((d) => d.owner_id === Auth.uid)) {
    db.rpc('hd_codigos_get', {}).then((g) => {
      if (!g) return;
      const box = $('.cod-owner', node);
      box.innerHTML = `<div class="bot-card"><b>🔒 Solo tú ves esto</b><small style="display:block;color:var(--on-2);margin:2px 0 8px">Contraseña del mes de tu página de códigos (${esc(g.u || '')}). Ya no se muestra a los clientes: si la cambias en tu página, cámbiala también aquí.</small>
        <div class="bot-row"><input class="inp cod-pass" value="${esc(g.c || '')}" autocomplete="off" style="flex:1"><button class="btn-tonal cod-save">Guardar</button></div>
        ${g.bu ? `<small style="display:block;color:var(--on-2);margin:12px 0 8px">Contraseña del buzón del Combo 180 (${esc(g.bu)}). Si la cambias en Bluehost, cámbiala también aquí.</small>
        <div class="bot-row"><input class="inp cod-buzon" value="${esc(g.bc || '')}" autocomplete="off" style="flex:1"><button class="btn-tonal cod-save2">Guardar</button></div>` : ''}</div>`;
      $('.cod-save', box).addEventListener('click', async () => {
        try { await db.rpc('hd_codigos_set', { p_c: $('.cod-pass', box).value }); snack('Contraseña del mes guardada.'); cargar(); } catch (e) { snack(e.message); }
      });
      const s2 = $('.cod-save2', box);
      if (s2) s2.addEventListener('click', async () => {
        try { await db.rpc('hd_codigos_set_buzon', { p_c: $('.cod-buzon', box).value }); snack('Contraseña del buzón guardada.'); cargar(); } catch (e) { snack(e.message); }
      });
    }).catch(() => {});
  }
  const pintar = (r) => {
    list.innerHTML = '';
    if (!r.correos || !r.correos.length) { list.innerHTML = '<div class="dev-empty" style="text-align:center;padding:24px 8px">Todavía no ha llegado ningún correo. Pide el código y espera unos segundos.</div>'; return; }
    for (const m of r.correos) {
      const c = el(`<div class="cod-card"><span class="cod-tag ${m.tipo === 'Actualizar hogar' ? '' : 'cod'}">${esc(m.tipo || 'Netflix')}</span>${m.combo ? ` <span class="cod-tag" style="background:rgba(255,255,255,.1)">${esc(m.combo)}</span>` : ''}
        <p class="cod-asunto">${esc(m.asunto)}</p><p class="cod-hace">${m.hace === 0 ? 'Hace un momento' : `Hace ${m.hace} min`}</p>
        ${m.codigo ? `<div class="cod-code" title="Toca para copiar">${esc(m.codigo)}</div><button class="btn-tonal wide cod-copy">${ic('copy')} Copiar código</button>` : ''}</div>`);
      if (m.codigo) {
        const copiar = () => { try { Native.copyText(String(m.codigo)); } catch (e) {} snack(`Código ${m.codigo} copiado. Pégalo en Netflix.`); };
        $('.cod-copy', c).addEventListener('click', copiar);
        $('.cod-code', c).addEventListener('click', copiar);
      }
      for (const b of m.botones || []) {
        const a = el(`<button class="btn-filled wide cod-btn">${esc(b.texto)}</button>`);
        a.addEventListener('click', () => Native.openExternal(b.url));
        c.appendChild(a);
      }
      list.appendChild(c);
    }
  };
  async function cargar() {
    clearTimeout(timer);
    st.textContent = 'Buscando correos…';
    try {
      const r = await api('/functions/v1/hd-codigos', { method: 'POST', body: {} });
      pintar(r); st.textContent = r.aviso ? '⚠️ ' + r.aviso : '';
    } catch (e) {
      const msg = String(e.message || e);
      if (/dispositivo autorizado/.test(msg)) { L.close(); devicePage(); return; }
      list.innerHTML = `<div class="dev-empty" style="text-align:center;padding:24px 8px">${esc(msg)}</div>`; st.textContent = '';
      if (/vencido|no incluye/.test(msg)) return;
    }
    if (layers.includes(L)) timer = setTimeout(cargar, 15000);
  }
  await Device.claim();
  cargar();
}

// El cliente que no tiene su WhatsApp registrado: se le pide una vez (para avisarle antes de que venza)
function askContact(s) {
  if (state.askedContact || store.get('hd_contact_skip', 0) > Date.now()) return;
  state.askedContact = true;
  const body = el(`<div><p style="margin-top:0">Escriba su número de WhatsApp para avisarle antes de que venza su plan y enviarle sus renovaciones.</p>
    ${s.client_name ? '' : '<input class="inp c-nm" maxlength="80" autocomplete="name" placeholder="Su nombre y apellido" style="margin-bottom:10px">'}
    <input class="inp c-ph" type="tel" inputmode="numeric" maxlength="16" autocomplete="tel" placeholder="Ej. 8888 8888">
    <div class="c-err" style="color:#d93025;font-size:13px;margin-top:6px;min-height:16px"></div></div>`);
  dialog({ title: 'Su número de WhatsApp', body, dismiss: false, actions: [
    { label: 'Ahora no', onClick: () => { store.set('hd_contact_skip', Date.now() + 3 * 86400000); } },
    { label: 'Guardar', primary: true, onClick: async (b) => {
      const ph = $('.c-ph', body).value, nm = ($('.c-nm', body) || {}).value || '';
      const digits = ph.replace(/\D/g, '').replace(/^505(?=\d{8}$)/, '');
      if (!/^[2-9]\d{7}$/.test(digits)) { $('.c-err', body).textContent = 'Escriba su número de 8 dígitos.'; return false; }
      b.disabled = true;
      try { await db.rpc('hd_set_my_contact', { p_phone: digits, p_name: nm.trim() }); snack('¡Listo! Le avisaremos por WhatsApp.'); s.phone = digits; if (!s.client_name) s.client_name = nm.trim(); if (state.screen === 'doc') Doc.watermark(s); }
      catch (e) { b.disabled = false; $('.c-err', body).textContent = e.message; return false; }
    } },
  ] });
  setTimeout(() => { const i = $('.c-nm', body) || $('.c-ph', body); if (i) i.focus(); }, 120);
}

// Lo que ve un cliente al que se le quitó el acceso.
// Si el dueño tiene "página de pago", se muestra esa página (combos, precios, WhatsApp).
async function expiredPage(code, docId, previewHtml) {
  if (state.screen === 'doc' && previewHtml === undefined) { Doc.stopLive(); go('home'); }
  if (previewHtml === undefined && window.Agente) { try { window.Agente.suspendido(docId, ((Auth && Auth.name) || '').split('@')[0].trim()); } catch (e) {} }
  let html = previewHtml || '';
  if (previewHtml === undefined && docId) { try { html = (await db.rpc('hd_expired_page', { p_doc: docId })) || ''; } catch (e) { html = ''; } }
  if (typeof html !== 'string') html = '';
  const wa = () => openWa(PAY_WA, previewHtml !== undefined ? 'Hola, quiero renovar mi servicio.' : `Hola, quiero renovar mi servicio. Mi correo es ${Auth.email}`);

  if (html.trim()) {
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2>${previewHtml !== undefined ? 'Vista previa · ' : ''}Servicio vencido</h2></div>
      <div class="exp-banner">${ic('block')}<div><b>Su servicio está vencido por falta de pago.</b><small>Puede pagar al número ${esc(fmtPhone(PAY_WA))}</small></div><button class="btn-filled wa-mini">${ic('chat')}WhatsApp</button></div>
      <div class="pay-slot"></div>
      <div class="pp-frame"><div class="spinner" style="margin-top:60px"></div></div>
      ${code ? '<button class="btn-text exp-key">¿Ya pagó? Escriba la clave nueva que le enviamos</button>' : ''}</div>`);
    const L = pushLayer(node);
    $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
    $('.wa-mini', node).addEventListener('click', wa);
    if (typeof Pagos !== 'undefined') $('.pay-slot', node).replaceWith(Pagos.payBox(docId, previewHtml !== undefined));
    if (code) $('.exp-key', node).addEventListener('click', () => {
      const body = el(`<div>${keyBoxHtml('Clave de acceso')}</div>`);
      const D = dialog({ title: 'Entrar con clave nueva', body, actions: [{ label: 'Cerrar' }] });
      wireKeyBox(body, code, { close: () => { D.close(); L.close(); } });
      setTimeout(() => $('.key-inp', body).focus(), 80);
    });
    try {
      const d = parseHtml(html);
      for (const n of $$('[data-hd-src],[data-hd-poster]', d)) { n.removeAttribute('data-hd-src'); n.removeAttribute('data-hd-poster'); }
      const page = await buildViewerHtml(serialize(d));
      const box = $('.pp-frame', node); box.innerHTML = '';
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts allow-forms allow-presentation');
      f.setAttribute('allow', 'fullscreen; autoplay');
      docDark.frame(f);
      f.srcdoc = page;
      box.appendChild(f);
    } catch (e) { $('.pp-frame', node).innerHTML = `<p style="padding:20px;text-align:center">${esc(e.message)}</p>`; }
    return;
  }

  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2></h2></div><div class="full-body"><div class="access-page expired-page">
    ${ic('block', 'big')}
    <h2>Servicio vencido</h2>
    <p class="exp-main">Su servicio está vencido por falta de pago.</p>
    <p>Si desea renovar nuestro servicio puede pagar al número <b class="pay-num">${esc(fmtPhone(PAY_WA))}</b></p>
    <div class="pay-slot"></div>
    <button class="${typeof Pagos !== 'undefined' ? 'btn-tonal' : 'btn-filled'} wide wa-btn">${ic('chat')}Escribir por WhatsApp</button>
    <a class="wa-link" href="${esc(waLink(PAY_WA))}">${esc(waLink(PAY_WA).replace('https://', ''))}</a>
    ${code ? `<div class="or-sep"><span>¿Ya pagó?</span></div>${keyBoxHtml('Escriba la clave nueva que le enviamos')}` : ''}
    <p style="margin-top:14px">Cuenta: <b>${esc(Auth.email)}</b></p>
  </div></div></div>`);
  const L = pushLayer(node);
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  $('.wa-btn', node).addEventListener('click', wa);
  const slot = $('.pay-slot', node);
  if (typeof Pagos !== 'undefined') slot.replaceWith(Pagos.payBox(docId, previewHtml !== undefined)); else slot.remove();
  $('.wa-link', node).addEventListener('click', (e) => { e.preventDefault(); wa(); });
  if (code) wireKeyBox(node, code, L);
}

// ===================================================================== página de pago (para clientes vencidos)
const PayPage = {
  row: null,
  async load() { const r = await db.select('hd_pay_pages', `owner_id=eq.${Auth.uid}&select=*`); this.row = (r && r[0]) || null; return this.row; },
  has() { return !!(this.row && (this.row.doc_id || (this.row.html || '').trim())); },
  async save(fields) {
    const [r] = await db.upsert('hd_pay_pages', { owner_id: Auth.uid, html: '', doc_id: null, ...fields, updated_at: new Date().toISOString() });
    this.row = r || { owner_id: Auth.uid, html: '', doc_id: null, ...fields };
  },
  async clear() { await db.remove('hd_pay_pages', `owner_id=eq.${Auth.uid}`); this.row = null; },
  async html() {
    if (!this.row) return '';
    if (this.row.doc_id) {
      try { const [d] = await db.select('hd_documents', `id=eq.${this.row.doc_id}&select=*`); if (d) return (await loadContent(d)).content || ''; } catch (e) {}
    }
    return this.row.html || '';
  },
};

function payTemplate() {
  const wa = (t) => esc(waLink(PAY_WA, t));
  const combo = (name, price, items, color) => `
  <div class="card" style="border-top:6px solid ${color}">
    <h2>${name}</h2>
    <p class="price" style="color:${color}">${price}</p>
    <ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>
    <a class="btn" href="${wa(`Hola, quiero renovar con el ${name}`)}">Pedir ${name} por WhatsApp</a>
  </div>`;
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Renueve su servicio</title>
<style>
  body{margin:0;font-family:Roboto,Arial,sans-serif;background:#f3f5fb;color:#1f1f1f}
  .hero{background:linear-gradient(135deg,#b3261e,#e8710a);color:#fff;text-align:center;padding:28px 20px 30px}
  .hero h1{margin:6px 0 8px;font-size:26px}
  .hero p{margin:0;font-size:16px;opacity:.95}
  .ico{font-size:44px}
  .sec{margin:22px 18px 4px;font-size:20px}
  .card{background:#fff;margin:14px 16px;padding:16px 18px 18px;border-radius:16px;box-shadow:0 2px 10px rgba(0,0,0,.08)}
  .card h2{margin:0;font-size:22px}
  .price{margin:4px 0 8px;font-size:28px;font-weight:700}
  .card ul{margin:0 0 14px;padding-left:20px;line-height:1.6}
  .btn{display:block;text-align:center;background:#1e8e3e;color:#fff !important;text-decoration:none;font-weight:700;padding:14px;border-radius:30px;font-size:16px}
  .pay{background:#fff;margin:20px 16px 30px;padding:18px;border-radius:16px;text-align:center;border:2px dashed #1e8e3e}
  .pay h2{margin:0 0 6px}
  .num{font-size:30px;font-weight:700;letter-spacing:1px;margin:6px 0 14px}
</style></head>
<body>
  <div class="hero">
    <div class="ico">⚠️</div>
    <h1>Su servicio está vencido</h1>
    <p>Por falta de pago ya no puede ver su cuenta.<br>¡Renueve hoy y siga disfrutando!</p>
  </div>

  <h2 class="sec">Nuestros combos</h2>
  <!-- Cambia aquí los precios y lo que incluye cada combo -->
  ${combo('Combo 180', 'C$ 180 al mes', ['Netflix', 'Escriba aquí lo que incluye'], '#1a73e8')}
  ${combo('Combo 380', 'C$ 380 al mes', ['Netflix', 'Escriba aquí lo que incluye', 'Escriba aquí otra plataforma'], '#8430ce')}

  <div class="card" style="border-top:6px solid #e8710a">
    <h2>Otras plataformas</h2>
    <p>Pregúntenos por las demás plataformas que tenemos disponibles.</p>
    <a class="btn" href="${wa('Hola, ¿qué otras plataformas tienen?')}">Preguntar por WhatsApp</a>
  </div>

  <div class="pay">
    <h2>¿Cómo pagar?</h2>
    <p>Pague al número</p>
    <div class="num">${esc(fmtPhone(PAY_WA))}</div>
    <p>y envíenos su comprobante por WhatsApp. Le activamos su cuenta al momento.</p>
    <a class="btn" href="${wa('Hola, quiero renovar mi servicio. Aquí le envío mi comprobante.')}">Enviar comprobante por WhatsApp</a>
  </div>
</body></html>`;
}

async function openPayPage() {
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>Página de pago (vencidos)</h2></div><div class="full-body">
    <div class="note" style="margin-top:4px">${ic('money')}<div>La ven los clientes a los que les quitas el acceso, en vez del mensaje normal: pon tus combos, precios y botones de WhatsApp al ${esc(fmtPhone(PAY_WA))}. Sirve para todos tus documentos.</div></div>
    <div class="sec-title">Ahora se muestra</div>
    <div class="pp-now"><div class="spinner"></div></div>
    <div class="sec-title">Cambiar</div>
    <div class="pp-opts"></div>
    <div class="pp-html" hidden>
      <div class="sec-title">Tu HTML</div>
      <div style="padding:0 20px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn-tonal pp-file">${ic('upload')}Importar .html</button><button class="btn-tonal pp-paste">${ic('paste')}Pegar</button></div>
      <textarea class="inp pp-code" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="<!DOCTYPE html> …"></textarea>
      <div style="padding:8px 20px 20px;display:flex;justify-content:flex-end;gap:8px"><button class="btn-text pp-prev">Vista previa</button><button class="btn-filled pp-save">Guardar HTML</button></div>
    </div>
  </div></div>`);
  const L = pushLayer(node);
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  const now = $('.pp-now', node), opts = $('.pp-opts', node), box = $('.pp-html', node), code = $('.pp-code', node);
  const myDocs = () => state.docs.filter((d) => d.owner_id === Auth.uid);
  const opt = (icon, label, sub, fn, danger) => {
    const b = el(`<button class="sheet-item pp-opt ${danger ? 'danger' : ''}">${ic(icon)}<div>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</div></button>`);
    b.addEventListener('click', fn); opts.appendChild(b);
  };
  const render = () => {
    const r = PayPage.row;
    const doc = r && r.doc_id ? myDocs().find((d) => d.id === r.doc_id) : null;
    if (r && r.doc_id) now.innerHTML = `<div class="pp-cur">${ic('list')}<div><b>Documento: «${esc(doc ? doc.title : 'documento')}»</b><small>Cuando lo edites, los clientes vencidos verán los cambios.</small></div></div>`;
    else if (r && (r.html || '').trim()) now.innerHTML = `<div class="pp-cur">${ic('code')}<div><b>HTML pegado (${Math.ceil(r.html.length / 1024)} KB)</b><small>Actualizado ${esc(timeAgo(r.updated_at))}</small></div></div>`;
    else now.innerHTML = `<div class="pp-cur">${ic('block')}<div><b>Ninguna</b><small>Los vencidos ven el mensaje normal con tu número ${esc(fmtPhone(PAY_WA))}.</small></div></div>`;
    opts.innerHTML = '';
    opt('add', 'Crear con plantilla (recomendado)', 'Crea un documento con combos y botones de WhatsApp. Lo editas como cualquier documento.', fromTemplate);
    opt('list', 'Usar uno de mis documentos', 'Elige un documento que ya hiciste', pickDoc);
    opt('code', 'Pegar o importar HTML', 'Si ya tienes tu página en HTML', () => { box.hidden = false; if (!code.value && r && r.html) code.value = r.html; code.focus(); });
    if (PayPage.has()) {
      if (doc) opt('edit', 'Editar el documento', `«${doc.title}»`, () => { L.close(); Doc.open(doc.id); });
      opt('eye', 'Vista previa', 'Así lo ve un cliente vencido', async () => expiredPage(null, null, await PayPage.html()));
      opt('delete', 'Quitar página de pago', 'Volver al mensaje normal', async () => {
        if (!(await confirmBox('¿Quitar página de pago?', 'Los clientes vencidos verán el mensaje normal con tu número.', 'Quitar', true))) return;
        try { await PayPage.clear(); render(); snack('Página de pago quitada.'); } catch (e) { snack(e.message); }
      }, true);
    }
  };
  const fromTemplate = async () => {
    const stop = busy('Creando página…');
    try {
      const title = 'Página de pago · servicio vencido';
      const [row] = await db.insert('hd_documents', { title, content: payTemplate() });
      await PayPage.save({ doc_id: row.id });
      stop();
      state.docs.unshift(row);
      L.close();
      Doc.open(row.id, { edit: true, fresh: row });
      snack('Cambia precios y combos y toca Guardar: eso verán los clientes vencidos.', 6000);
    } catch (e) { stop(); snack(e.message); }
  };
  const pickDoc = () => {
    const list = myDocs();
    if (!list.length) { snack('Aún no tienes documentos.'); return; }
    sheet({
      title: 'Elige el documento', sub: 'Los clientes vencidos lo verán (aunque no tengan acceso a él)',
      items: list.slice(0, 40).map((d) => ({ icon: 'list', label: d.title, sub: 'Actualizado ' + timeAgo(d.updated_at), onClick: async () => {
        if (d.content_path && !d.content) { snack('Ese documento es muy grande. Usa uno más liviano (sin videos pesados).', 5000); return; }
        try { await PayPage.save({ doc_id: d.id }); render(); snack(`Listo: los vencidos verán «${d.title}».`); } catch (e) { snack(e.message); }
      } })),
    });
  };
  $('.pp-file', node).addEventListener('click', async () => {
    const f = await pickFile('text/html,.html,.htm');
    if (!f) return;
    if (f.size > BIG_HTML) { snack('El archivo pesa más de 3 MB. Usa uno más liviano.'); return; }
    code.value = await f.text();
  });
  $('.pp-paste', node).addEventListener('click', async () => {
    const t = await readClip();
    if (!t.trim()) { snack('No hay nada copiado.'); return; }
    code.value = t;
  });
  $('.pp-prev', node).addEventListener('click', () => { if (code.value.trim()) expiredPage(null, null, code.value); });
  $('.pp-save', node).addEventListener('click', async () => {
    const html = code.value;
    if (!html.trim()) { snack('Escribe o pega tu HTML.'); return; }
    if (html.length > BIG_HTML) { snack('El HTML pasa de 3 MB. Usa uno más liviano.'); return; }
    const stop = busy('Guardando…');
    try { await PayPage.save({ html }); stop(); box.hidden = true; render(); snack('Página de pago guardada.'); } catch (e) { stop(); snack(e.message); }
  });
  try { await PayPage.load(); } catch (e) { snack(e.message); }
  render();
}
function requestAccessPage(code, r) {
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2></h2></div><div class="full-body"><div class="access-page">
    ${ic('lock', 'big')}
    <h2>Necesitas acceso</h2>
    <p>Este documento es de <b>${esc(r.owner_name || r.owner_email)}</b>${r.owner_name ? ` (${esc(r.owner_email)})` : ''}. Solo lo pueden abrir las personas que apruebe.</p>
    ${keyBoxHtml('¿Te enviaron una clave de acceso?')}
    <div class="or-sep"><span>o</span></div>
    <div class="st"></div>
    <label class="field" style="text-align:left"><span>Pedir acceso al propietario (mensaje opcional)</span><textarea maxlength="500" placeholder="Hola, soy… ¿me das acceso?"></textarea></label>
    <button class="btn-tonal wide req-go" style="height:44px">Solicitar acceso</button>
    <p style="margin-top:14px">Se usará tu correo <b>${esc(Auth.email)}</b>.</p>
  </div></div></div>`);
  const L = pushLayer(node);
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  const st = $('.st', node);
  if (r.request_status === 'pendiente') st.innerHTML = `<div class="note">${ic('info')}<div>Ya pediste acceso. Espera a que el propietario lo apruebe; luego aparecerá en «Compartidos conmigo».</div></div><br>`;
  if (r.request_status === 'rechazada') st.innerHTML = `<div class="note">${ic('info')}<div>El propietario rechazó tu solicitud anterior. Puedes volver a pedirla.</div></div><br>`;
  wireKeyBox(node, code, L);
  setTimeout(() => $('.key-inp', node).focus(), 250);
  $('.req-go', node).addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const res = await db.rpc('hd_request_access', { p_code: code, p_message: $('textarea', node).value.trim() });
      L.close();
      if (res === 'ya_tienes_acceso') { Doc.open(r.id); return; }
      dialog({ title: 'Solicitud enviada', text: 'Cuando el propietario apruebe tu correo, el documento aparecerá en «Compartidos conmigo».', actions: [{ label: 'Aceptar', primary: true }] });
    } catch (ex) { b.disabled = false; snack(ex.message); }
  });
}

// ===================================================================== solicitudes (propietario)
function openRequests() {
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>Solicitudes de acceso</h2></div><div class="full-body"></div></div>`);
  const L = pushLayer(node, () => { if (state.screen === 'home') renderList(); });
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  const body = $('.full-body', node);
  const render = () => {
    if (!state.requests.length) { body.innerHTML = `<div class="empty">${ic('inbox')}<h3>Sin solicitudes</h3>Cuando alguien con el código de un documento pida acceso, aparecerá aquí.</div>`; $('.empty svg', body).style.cssText = 'width:72px;height:72px;color:var(--on-3)'; return; }
    body.innerHTML = '';
    for (const r of state.requests) {
      const d = state.docs.find((x) => x.id === r.doc_id) || { title: 'Documento' };
      body.appendChild(requestCard(r, d, () => { state.requests = state.requests.filter((x) => x.id !== r.id); render(); }));
    }
  };
  render();
}
function requestCard(r, d, done) {
  const card = el(`<div class="req-card">
    <div class="person">${avatar(r.name || r.email, r.email)}<div class="person-txt"><div>${esc(r.name || r.email)}</div><small>${esc(r.email)}</small><small>Pide ver «${esc(d.title)}» · ${esc(fmtDate(r.created_at))}</small></div></div>
    ${r.message ? `<p class="req-msg">“${esc(r.message)}”</p>` : ''}
    <div class="req-actions"><button class="btn-text danger" data-a="no">Rechazar</button><button class="btn-text" data-a="editor">Aprobar como editor</button><button class="btn-tonal" data-a="lector">Aprobar</button></div>
  </div>`);
  $$('button', card).forEach((b) => b.addEventListener('click', async () => {
    const a = b.dataset.a;
    $$('button', card).forEach((x) => { x.disabled = true; });
    try {
      await db.rpc('hd_answer_request', { p_id: r.id, p_approve: a !== 'no', p_role: a === 'editor' ? 'editor' : 'lector' });
      if (a !== 'no') state.sharedDocs.add(r.doc_id);
      snack(a === 'no' ? 'Solicitud rechazada.' : `${r.email} ya puede ${a === 'editor' ? 'editar' : 'ver'} el documento.`);
      done();
    } catch (e) { $$('button', card).forEach((x) => { x.disabled = false; }); snack(e.message); }
  }));
  return card;
}

// ===================================================================== compartir (propietario)
function shareLink(d, key) {
  return `${WEB_URL}?c=${encodeURIComponent(d.code)}${key ? `&k=${encodeURIComponent(key)}` : ''}&t=${encodeURIComponent((d.title || '').slice(0, 80))}&de=${encodeURIComponent(Auth.name)}`;
}
function inviteMessage(d, inv) {
  const uso = inv.max_uses === 1 ? 'Es solo para vos.' : inv.max_uses > 1 ? `Sirve para ${inv.max_uses} personas.` : 'Sirve para varias personas.';
  const hola = inv.client_name ? `¡Hola ${inv.client_name}! 👋` : '¡Hola! 👋';
  return `🎬 *Streaming Nicaragua*\n${hola} Aquí está tu acceso 👇\n\n${shareLink(d, inv.key)}\n\n🔑 Tu clave: *${inv.key}*\n_Por si te la pide. ${uso}_\n\nEntrás con tu correo y ¡a disfrutar! 🍿`;
}
function shareMessage(d, emails) {
  const who = emails && emails.length === 1 ? `\n\nEntra con tu correo ${emails[0]} (es el que aprobé).` : '';
  return `Te compartí el documento «${d.title}».\n\nÁbrelo aquí 👇\n${shareLink(d)}${who}`;
}
function openShare(d, onChange) {
  const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2></h2></div><div class="full-body">
    <div class="sec-title" style="padding-top:4px">Aprobar correos</div>
    <form class="share-add"><input class="inp" type="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="correo@ejemplo.com"><select class="inp"><option value="lector">Lector</option><option value="editor">Editor</option></select></form>
    <div style="padding:10px 20px 0;display:flex;justify-content:flex-end"><button class="btn-filled add-btn">Aprobar</button></div>
    <div class="sec-title">Claves de acceso</div>
    <div style="padding:0 20px 4px;font-size:13px;color:var(--on-2)">Para compartir por WhatsApp sin saber el correo: quien tenga la clave entra y su correo queda aprobado por 1 mes.</div>
    <div style="padding:8px 20px 0"><button class="btn-tonal new-key" style="display:flex;align-items:center;gap:8px">${ic('key')}Crear clave de acceso</button></div>
    <div class="keys"></div>
    <div class="reqs"></div>
    <div class="sec-title">Personas con acceso</div>
    <div class="people"></div>
    <div class="expired-box"></div>
    <div style="padding:10px 20px 0"><button class="btn-tonal pay-page-btn" style="display:flex;align-items:center;gap:8px">${ic('money')}Página de pago para vencidos (HTML)</button></div>
    <div class="sec-title">Enlace del documento</div>
    <div class="code-box"><div class="code-txt link-txt"><small>Solo lo abren los correos aprobados. Los demás pueden pedirte acceso.</small><span></span></div><button class="icon-btn small cp">${ic('copy')}</button><button class="icon-btn small sh">${ic('share')}</button></div>
    <div style="padding:6px 24px 0;font-size:13px;color:var(--on-2)">Código: <b style="letter-spacing:1px">${esc(d.code)}</b></div>
    <div class="note">${ic('shield')}<div>Solo tú y los correos aprobados pueden abrir este documento. A quien le quites el acceso le saldrá: «Su servicio está vencido por falta de pago» con tu número de pago ${esc(fmtPhone(PAY_WA))}.</div></div>
  </div></div>`);
  $('h2', node).textContent = `Compartir «${d.title}»`;
  const L = pushLayer(node, () => { onChange && onChange(); if (state.screen === 'home') renderList(); });
  $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
  $('.link-txt span', node).textContent = shareLink(d);
  $('.cp', node).addEventListener('click', () => { Native.copyText(shareLink(d)); snack('Enlace copiado.'); });
  $('.sh', node).addEventListener('click', () => Native.shareText(shareMessage(d)));
  const people = $('.people', node), reqBox = $('.reqs', node), keysBox = $('.keys', node), expBox = $('.expired-box', node);
  let shares = [], invites = [];
  const shareOf = (email) => shares.find((s) => s.email === email);
  const keyShares = (inv) => (inv.used_by || []).map(shareOf).filter(Boolean);

  // ------------------------------------------------ enviar, cobrar, registrar cliente
  const sendInvite = (inv) => {
    if (inv.phone) openWa(inv.phone, inviteMessage(d, inv));
    else Native.shareText(inviteMessage(d, inv));
  };
  const editClient = async (target, kind) => {
    const r = await clientBox({ title: target.phone ? 'Editar cliente' : 'Registrar cliente', name: target.client_name, phone: target.phone, photo: true });
    if (!r) return null;
    if (r.file) Pagos.saveManual({ doc: d, email: kind === 'key' ? ((keyShares(target)[0] || {}).email || '') : target.email, phone: r.phone, name: r.name, file: r.file, months: 0 });
    try {
      if (kind === 'key') {
        await db.update('hd_invites', `id=eq.${target.id}`, { client_name: r.name, phone: r.phone });
        for (const s of keyShares(target)) {
          await db.update('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`, { client_name: r.name, phone: r.phone });
          s.client_name = r.name; s.phone = r.phone;
        }
      } else {
        await db.update('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(target.email)}`, { client_name: r.name, phone: r.phone });
      }
      target.client_name = r.name; target.phone = r.phone;
      renderKeys(); render(); snack('Cliente guardado.');
      return target;
    } catch (e) { snack(e.message); return null; }
  };
  // aviso de cobro por WhatsApp; si no tiene celular, primero lo pide
  const charge = async (target, kind, expires) => {
    if (!target.phone && !(await editClient(target, kind))) return;
    openWa(target.phone, chargeMessage(target.client_name, d.title, expires, d.id, target.email));
  };
  const renew = async (s) => {
    const exp = addMonth(isOff(s) ? null : dueOf(s));
    try {
      await db.update('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`, { expires_at: exp, revoked_at: null });
      const wasOff = isOff(s);
      s.expires_at = exp; s.revoked_at = null; state.sharedDocs.add(d.id);
      renderKeys(); render();
      snack(`${wasOff ? 'Acceso devuelto' : 'Renovado'}: ${s.client_name || s.email} vence el ${fmtDay(exp)}.`, 4500);
    } catch (e) { snack(e.message); }
  };
  // cambiar la fecha de vencimiento (aumentar o disminuir)
  const setDue = async (list, name, now) => {
    const iso = await dueDialog({ name, due: now });
    if (!iso) return;
    const patch = { expires_at: iso };
    if (new Date(iso).getTime() > Date.now()) patch.revoked_at = null;
    try {
      for (const s of list) { await db.update('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`, patch); Object.assign(s, patch); }
      if (shares.some((s) => !isOff(s))) state.sharedDocs.add(d.id); else state.sharedDocs.delete(d.id);
      renderKeys(); render(); snack(`${name}: ${dueText(iso)}.`, 4000);
    } catch (e) { snack(e.message); }
  };
  // clave sin usar: con qué fecha quedará cuando entre
  const setKeyDue = async (inv) => {
    const iso = await dueDialog({ title: 'Fecha de vencimiento al entrar', name: inv.client_name || '', due: inv.expires_at || addMonth(null) });
    if (!iso) return;
    try { await db.update('hd_invites', `id=eq.${inv.id}`, { expires_at: iso }); inv.expires_at = iso; renderKeys(); snack(`Cuando entre con ${inv.key}: ${dueText(iso)}.`, 4000); } catch (e) { snack(e.message); }
  };
  // generar clave nueva (si la compartió): la vieja deja de servir
  const newKey = async (inv, ks) => {
    const n = await regenKey(d, inv, ks);
    if (!n) return;
    shares = shares.filter((s) => !ks.includes(s));
    invites.unshift(n);
    if (!shares.some((s) => !isOff(s))) state.sharedDocs.delete(d.id);
    renderKeys(); render();
  };
  // quitar acceso = servicio vencido (el cliente verá el aviso de pago)
  const expire = async (list) => {
    list = list.filter((s) => !isOff(s));
    if (!list.length) return;
    const who = list.length === 1 ? (list[0].client_name || list[0].email) : `${list.length} personas`;
    try { await PayPage.load(); } catch (e) {}
    const hasPage = PayPage.has();
    const ok = await new Promise((res) => {
      let v = false;
      dialog({
        title: '¿Quitar acceso?',
        text: `${who} ya no podrá abrir este documento. Cuando intente entrar verá: «Su servicio está vencido por falta de pago. Si desea renovar puede pagar al número ${PAY_PHONE}»${hasPage ? ' y tu página de pago con los combos.' : '.'}`,
        onClose: () => res(v),
        actions: [
          { label: hasPage ? 'Ver página de pago' : 'Agregar HTML de pago', onClick: () => { setTimeout(openPayPage, 0); } },
          { label: 'Cancelar' },
          { label: 'Quitar acceso', danger: true, onClick: () => { v = true; } },
        ],
      });
    });
    if (!ok) return;
    const now = new Date().toISOString();
    try {
      for (const s of list) {
        await db.update('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`, { revoked_at: now });
        s.revoked_at = now;
      }
      if (!shares.some((s) => !isOff(s))) state.sharedDocs.delete(d.id);
      renderKeys(); render(); snack('Acceso quitado: le saldrá «servicio vencido».', 4000);
      const s = list[0];
      if (list.length === 1 && s.phone && (await confirmBox('¿Avisarle por WhatsApp?', `Se abrirá WhatsApp con el mensaje de cobro para ${s.client_name || fmtPhone(s.phone)}.`, 'Enviar aviso'))) {
        openWa(s.phone, chargeMessage(s.client_name, d.title, dueOf(s), d.id, s.email));
      }
    } catch (e) { snack(e.message); }
  };

  // ------------------------------------------------ claves
  const renderKeys = () => {
    keysBox.innerHTML = '';
    for (const inv of invites) {
      const used = inv.max_uses > 0 ? `${inv.uses}/${inv.max_uses} uso${inv.max_uses === 1 ? '' : 's'}` : `${inv.uses} usos`;
      const spent = inv.revoked || (inv.max_uses > 0 && inv.uses >= inv.max_uses);
      const ks = keyShares(inv), active = ks.filter((s) => !isOff(s)), off = ks.filter(isOff);
      const who = inv.client_name || (inv.phone ? fmtPhone(inv.phone) : '');
      const line1 = `${who ? esc(who) + (inv.role === 'editor' ? ' · Editor' : '') : inv.role === 'editor' ? 'Editor' : 'Lector'} · ${used}${inv.revoked ? ' · anulada' : ''}`;
      const due = active.length ? dueOf(active[0]) : null;
      const line2 = 'Creada ' + esc(fmtDay(inv.created_at));
      const line3 = off.length && !active.length ? `<b class="st-off">${off[0].revoked_at ? 'Acceso quitado' : esc(dueShort(dueOf(off[0])))} · sin acceso</b>`
        : due ? `<span class="${dueCls(due)}">${esc(dueText(due))}</span>` : '';
      const row = el(`<div class="key-row ${spent && !active.length ? 'spent' : ''}"><div class="key-code">${esc(inv.key)}</div><div class="person-txt"><div>${line1}</div><small>${line2}</small>${line3 ? `<small>${line3}</small>` : ''}</div>${spent ? `<button class="icon-btn small" data-k="copy" aria-label="Copiar clave">${ic('copy')}</button>` : `<button class="icon-btn small" data-k="send">${ic('share')}</button>`}<button class="icon-btn small" data-k="more">${ic('more')}</button></div>`);
      const send = $('[data-k=send]', row); if (send) send.addEventListener('click', () => sendInvite(inv));
      const copyKey = () => { Native.copyText(inv.key); snack(`Clave ${inv.key} copiada. Búscala en tus chats de WhatsApp.`, 3500); };
      const cp = $('[data-k=copy]', row); if (cp) cp.addEventListener('click', copyKey);
      $('.key-code', row).addEventListener('click', copyKey);
      $('[data-k=more]', row).addEventListener('click', () => sheet({
        title: 'Clave ' + inv.key,
        sub: [who ? `Cliente: ${[inv.client_name, fmtPhone(inv.phone)].filter(Boolean).join(' · ')}` : '', `Creada ${fmtFull(inv.created_at)}`, active[0] ? `Entró ${fmtFull(active[0].created_at)} · ${dueText(due)}` : ''].filter(Boolean).join('\n'),
        items: [
          !spent && { icon: 'share', label: inv.phone ? 'Enviar enlace y clave por WhatsApp' : 'Enviar enlace y clave', onClick: () => sendInvite(inv) },
          { icon: 'copy', label: 'Copiar clave', sub: 'Para buscar al cliente en WhatsApp', onClick: copyKey },
          { icon: 'key', label: 'Generar clave nueva y compartirla', sub: ks.length ? 'Si compartió su acceso: la vieja deja de servir' : `La clave ${inv.key} deja de servir`, onClick: () => newKey(inv, ks) },
          ks.length && { icon: 'edit', label: 'Cambiar fecha de vencimiento', sub: 'Aumentar o disminuir días', onClick: () => setDue(ks, who || ks[0].email, due || dueOf(ks[0])) },
          !ks.length && !spent && { icon: 'edit', label: 'Fecha de vencimiento al entrar', sub: inv.expires_at ? `Vencerá el ${fmtDay(inv.expires_at)}` : '1 mes desde que entre', onClick: () => setKeyDue(inv) },
          { icon: 'money', label: 'Cobrar por WhatsApp', sub: inv.phone ? `Avisar a ${fmtPhone(inv.phone)} que su servicio venció` : 'Primero registra su celular', onClick: () => charge(inv, 'key', due) },
          { icon: 'phone', label: inv.phone ? 'Editar cliente (nombre y celular)' : 'Registrar cliente (nombre y celular)', onClick: () => editClient(inv, 'key') },
          active.length && { icon: 'refresh', label: 'Renovar 1 mes', sub: dueText(due), onClick: () => active.forEach(renew) },
          typeof Pagos !== 'undefined' && { icon: 'receipt', label: 'Registrar pago con foto', sub: 'Guarda el comprobante' + (ks.length ? ' y puede sumar el mes' : ''), onClick: () => Pagos.manualDialog(d, { email: (ks[0] || {}).email || '', phone: inv.phone, client_name: inv.client_name }, (add) => (add && ks.length ? ks.forEach(renew) : null), !ks.length) },
          off.length && { icon: 'refresh', label: 'Devolver acceso por 1 mes', sub: 'Ya pagó', onClick: () => off.forEach(renew) },
          '-',
          active.length && { icon: 'block', label: 'Quitar acceso (servicio vencido)', sub: 'Le saldrá el aviso de pago al entrar', danger: true, onClick: () => expire(active) },
          !inv.revoked && { icon: 'close', label: 'Anular clave', sub: 'Ya no servirá (quienes la usaron siguen con acceso)', danger: true, onClick: () => revokeKey(inv) },
          { icon: 'delete', label: 'Borrar de la lista', danger: true, onClick: () => deleteKey(inv) },
        ],
      }));
      keysBox.appendChild(row);
    }
  };
  const revokeKey = async (inv) => {
    try { await db.update('hd_invites', `id=eq.${inv.id}`, { revoked: true }); inv.revoked = true; renderKeys(); snack('Clave anulada.'); } catch (e) { snack(e.message); }
  };
  const deleteKey = async (inv) => {
    try { await db.remove('hd_invites', `id=eq.${inv.id}`); invites = invites.filter((x) => x !== inv); renderKeys(); } catch (e) { snack(e.message); }
  };
  const createKey = (role, max, trial) => async () => {
    let client = { name: '', phone: '' };
    if (max === 1) {
      client = await clientBox(trial
        ? { title: 'Cliente de prueba', text: 'Prueba de 2 horas. Registra su WhatsApp para avisarle cuando venza.', ok: 'Crear prueba', photo: true }
        : { title: 'Nuevo cliente', text: 'Registra al cliente para poder cobrarle por WhatsApp cuando venza (1 mes).', ok: 'Crear clave', skip: 'Sin registrar', photo: true });
      if (!client) return;
      if (trial && (!client.phone || client.phone.length < 8)) { snack('La prueba necesita el WhatsApp del cliente para avisarle.'); return; }
      if (client.file) Pagos.saveManual({ doc: d, email: '', phone: client.phone, name: client.name, file: client.file, months: 1 });
    }
    const stop = busy(trial ? 'Creando prueba…' : 'Creando clave…');
    try {
      const [inv] = await db.insert('hd_invites', { doc_id: d.id, role, max_uses: max, client_name: client.name, phone: client.phone, trial_min: trial ? 120 : null });
      stop();
      invites.unshift(inv); renderKeys();
      if (trial) {
        const link = shareLink(d, inv.key) + '&p=1';
        const msg = `🎬 *Streaming Nicaragua*\n\n¡Te regalo *2 horas* de prueba! 🍿\n\nSolo tocá este enlace y entrás directo — sin registrarte ni clave 👇\n\n${link}\n\nA las 2 horas se cierra. Si te gusta, escribime y lo activamos 😉`;
        const tbody = el(`<div style="text-align:center"><p>Prueba de <b>2 horas</b> para ${inv.client_name ? `<b>${esc(inv.client_name)}</b>` : esc(fmtPhone(inv.phone || ''))}.</p><p>Mandale este enlace: lo abre y <b>entra solo</b>, sin registrarse. A las 2 h se cierra.</p><div style="word-break:break-all;background:rgba(124,58,237,.12);border:1px solid rgba(167,139,250,.3);border-radius:12px;padding:10px;margin-top:10px;font-size:12.5px">${esc(link)}</div></div>`);
        dialog({ title: 'Enlace de prueba', body: tbody, actions: [
          { label: 'Copiar enlace', onClick: () => { Native.copyText(link); snack('Enlace de prueba copiado.'); return false; } },
          { label: inv.phone ? 'Enviar por WhatsApp' : 'Compartir enlace', primary: true, onClick: () => { if (inv.phone) openWa(inv.phone, msg); else Native.shareText(msg); } },
        ] });
      } else {
        const body = el(`<div style="text-align:center"><div class="key-big">${esc(inv.key)}</div><p>${inv.client_name ? `Para <b>${esc(inv.client_name)}</b>${inv.phone ? ` (${esc(fmtPhone(inv.phone))})` : ''}. ` : inv.phone ? `Para ${esc(fmtPhone(inv.phone))}. ` : ''}${role === 'editor' ? 'Podrá ver y editar.' : 'Solo podrá ver.'} ${max === 1 ? 'Sirve para <b>una sola persona</b>.' : max > 1 ? `Sirve para <b>${max} personas</b>.` : 'Sirve para <b>todas las personas</b> que la tengan.'}</p></div>`);
        dialog({ title: 'Clave de acceso', body, actions: [
          { label: 'Copiar', onClick: () => { Native.copyText(inv.key); snack('Clave copiada.'); return false; } },
          inv.phone && { label: 'Otra app', onClick: () => Native.shareText(inviteMessage(d, inv)) },
          { label: inv.phone ? 'Enviar por WhatsApp' : 'Enviar enlace y clave', primary: true, onClick: () => sendInvite(inv) },
        ].filter(Boolean) });
      }
    } catch (e) { stop(); snack(e.message); }
  };
  $('.pay-page-btn', node).addEventListener('click', openPayPage);
  $('.new-key', node).addEventListener('click', () => sheet({
    title: 'Nueva clave de acceso',
    sub: 'Elige quién y cuántos pueden usarla',
    items: [
      { icon: 'eye', label: 'Una persona · solo ver', sub: 'Recomendado: registras su nombre y celular', onClick: createKey('lector', 1) },
      { icon: 'clock', label: 'Prueba 2 h · solo ver', sub: 'Entra solo con el enlace, sin registrarse · 2 h y se cierra', onClick: createKey('lector', 1, true) },
      { icon: 'edit', label: 'Una persona · ver y editar', onClick: createKey('editor', 1) },
      { icon: 'people', label: 'Hasta 10 personas · solo ver', onClick: createKey('lector', 10) },
      { icon: 'people', label: 'Sin límite · solo ver', sub: 'Cualquiera que tenga la clave', onClick: createKey('lector', 0) },
    ],
  }));

  // ------------------------------------------------ personas con acceso
  const personRow = (s) => {
    const off = isOff(s), due = dueOf(s);
    const title = s.client_name || s.email;
    const st = off ? `<b class="st-off">${s.revoked_at ? 'Acceso quitado' : esc(dueShort(due))} · sin acceso</b>`
      : `Desde ${esc(fmtDay(s.created_at))}${due ? ` · <span class="${dueCls(due)}">${esc(dueShort(due))}</span>` : ''}`;
    const sub = [s.client_name ? esc(s.email) : '', s.phone ? esc(fmtPhone(s.phone)) : ''].filter(Boolean).join(' · ');
    const row = el(`<div class="person ${off ? 'spent' : ''}">${avatar(title, s.email)}<div class="person-txt"><div>${esc(title)}</div>${sub ? `<small>${sub}</small>` : ''}<small>${st}</small></div>${s.phone ? `<button class="icon-btn small" data-k="charge" aria-label="Cobrar">${ic('money')}</button>` : ''}<button class="role-btn">${off ? 'Vencido' : s.role === 'editor' ? 'Editor' : 'Lector'}${ic('drop')}</button></div>`);
    const ch = $('[data-k=charge]', row); if (ch) ch.addEventListener('click', () => charge(s, 'share', due));
    $('.role-btn', row).addEventListener('click', () => sheet({
      title, sub: s.client_name ? s.email : '',
      items: off ? [
        { icon: 'refresh', label: 'Devolver acceso por 1 mes', sub: 'Ya pagó', onClick: () => renew(s) },
        { icon: 'edit', label: 'Cambiar fecha de vencimiento', sub: 'Aumentar o disminuir días', onClick: () => setDue([s], title, due) },
        typeof Pagos !== 'undefined' && { icon: 'receipt', label: 'Registrar pago con foto', sub: 'Guarda el comprobante y le devuelve el acceso', onClick: () => Pagos.manualDialog(d, s, (add) => (add ? renew(s) : null)) },
        { icon: 'money', label: 'Cobrar por WhatsApp', sub: s.phone ? `Enviar aviso a ${fmtPhone(s.phone)}` : 'Primero registra su celular', onClick: () => charge(s, 'share', due) },
        { icon: 'phone', label: s.phone ? 'Editar cliente (nombre y celular)' : 'Registrar cliente (nombre y celular)', onClick: () => editClient(s, 'share') },
        '-',
        { icon: 'delete', label: 'Borrar de la lista', sub: 'Ya no verá el aviso de pago, solo «Necesitas acceso»', danger: true, onClick: () => removeShare(s) },
      ] : [
        { icon: 'eye', label: 'Lector', sub: 'Solo puede ver', onClick: () => setRole(s, 'lector') },
        { icon: 'edit', label: 'Editor', sub: 'Puede ver y modificar', onClick: () => setRole(s, 'editor') },
        '-',
        { icon: 'money', label: 'Cobrar por WhatsApp', sub: s.phone ? `Avisar a ${fmtPhone(s.phone)} que su servicio venció` : 'Primero registra su celular', onClick: () => charge(s, 'share', due) },
        { icon: 'refresh', label: 'Renovar 1 mes', sub: dueText(due), onClick: () => renew(s) },
        { icon: 'edit', label: 'Cambiar fecha de vencimiento', sub: 'Aumentar o disminuir días', onClick: () => setDue([s], title, due) },
        typeof Pagos !== 'undefined' && { icon: 'receipt', label: 'Registrar pago con foto', sub: 'Guarda el comprobante y puede sumar el mes', onClick: () => Pagos.manualDialog(d, s, (add) => (add ? renew(s) : null)) },
        { icon: 'phone', label: s.phone ? 'Editar cliente (nombre y celular)' : 'Registrar cliente (nombre y celular)', onClick: () => editClient(s, 'share') },
        '-',
        { icon: 'block', label: 'Quitar acceso (servicio vencido)', sub: 'Le saldrá el aviso de pago al entrar', danger: true, onClick: () => expire([s]) },
      ],
    }));
    return row;
  };
  const render = () => {
    people.innerHTML = '';
    people.appendChild(el(`<div class="person">${avatar(Auth.name, Auth.email)}<div class="person-txt"><div>${esc(Auth.name)} (tú)</div><small>${esc(Auth.email)}</small></div><span class="role-btn">Propietario</span></div>`));
    const act = shares.filter((s) => !isOff(s)), off = shares.filter(isOff);
    // primero los que vencen antes
    act.sort((a, b) => (dueOf(a) ? new Date(dueOf(a)) : Infinity) - (dueOf(b) ? new Date(dueOf(b)) : Infinity));
    for (const s of act) people.appendChild(personRow(s));
    if (!act.length) people.appendChild(el(`<div class="person" style="color:var(--on-2);font-size:14px;min-height:0">Nadie más tiene acceso ahora.</div>`));
    expBox.innerHTML = '';
    if (off.length) {
      expBox.appendChild(el(`<div class="sec-title">Vencidos (sin acceso) · ${off.length}</div>`));
      for (const s of off) expBox.appendChild(personRow(s));
    }
    const reqs = state.requests.filter((r) => r.doc_id === d.id);
    reqBox.innerHTML = '';
    if (reqs.length) {
      reqBox.appendChild(el(`<div class="sec-title">Solicitudes pendientes</div>`));
      for (const r of reqs) reqBox.appendChild(requestCard(r, d, () => { state.requests = state.requests.filter((x) => x.id !== r.id); load(); }));
    }
  };
  const load = async () => {
    try {
      const pInv = db.select('hd_invites', `doc_id=eq.${d.id}&select=*&order=created_at.desc`).catch(() => invites);
      const [sh, rq, inv] = await Promise.all([
        db.select('hd_shares', `doc_id=eq.${d.id}&select=email,role,created_at,client_name,phone,expires_at,revoked_at&order=created_at.asc`),
        db.select('hd_requests', `doc_id=eq.${d.id}&status=eq.pendiente&select=id,doc_id,email,name,message,status,created_at&order=created_at.desc`),
        pInv,
      ]);
      shares = sh || []; invites = inv || [];
      state.requests = state.requests.filter((r) => r.doc_id !== d.id).concat(rq || []);
      if (shares.some((s) => !isOff(s))) state.sharedDocs.add(d.id); else state.sharedDocs.delete(d.id);
    } catch (e) { snack(e.message); }
    render(); renderKeys();
  };
  const setRole = async (s, role) => {
    try { await db.update('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`, { role }); s.role = role; render(); snack(`${s.email} ahora es ${role}.`); } catch (e) { snack(e.message); }
  };
  const removeShare = async (s) => {
    if (!(await confirmBox('¿Borrar de la lista?', `${s.client_name || s.email} se borrará de este documento.`, 'Borrar', true))) return;
    try { await db.remove('hd_shares', `doc_id=eq.${d.id}&email=eq.${encodeURIComponent(s.email)}`); shares = shares.filter((x) => x !== s); if (!shares.some((x) => !isOff(x))) state.sharedDocs.delete(d.id); render(); renderKeys(); snack('Borrado de la lista.'); } catch (e) { snack(e.message); }
  };
  const add = async () => {
    const inp = $('.share-add input', node), role = $('.share-add select', node).value;
    const emails = inp.value.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!emails.length) { snack('Escribe un correo.'); inp.focus(); return; }
    const bad = emails.find((x) => !validEmail(x));
    if (bad) { snack(`«${bad}» no es un correo válido.`); return; }
    if (emails.includes(Auth.email)) { snack('No necesitas aprobar tu propio correo.'); return; }
    const btn = $('.add-btn', node); btn.disabled = true;
    try {
      const exp = addMonth(null);
      await db.upsert('hd_shares', emails.map((email) => ({ doc_id: d.id, email, role, expires_at: exp, revoked_at: null })));
      inp.value = '';
      snack(emails.length === 1 ? `${emails[0]} aprobado como ${role} por 1 mes.` : `${emails.length} correos aprobados por 1 mes.`);
      await load();
      if (emails.length === 1) {
        const s = shareOf(emails[0]);
        if (s && !s.phone) await editClient(s, 'share');
        if (s && s.phone) { openWa(s.phone, shareMessage(d, emails)); return; }
      }
      if (await confirmBox('¿Enviarle el enlace?', 'Mándale el enlace por WhatsApp, correo o mensaje. Debe entrar a Docs HTML con el correo que aprobaste.', 'Enviar enlace')) Native.shareText(shareMessage(d, emails));
    } catch (e) { snack(e.message); }
    finally { btn.disabled = false; }
  };
  $('.add-btn', node).addEventListener('click', add);
  $('.share-add', node).addEventListener('submit', (e) => { e.preventDefault(); add(); });
  people.innerHTML = '<div class="spinner"></div>';
  load();
}

// ===================================================================== documento: ver y editar
const Doc = {
  d: null, role: null, mode: 'view', frame: null, fdoc: null, lastHtml: '', dirty: false, dirtyAt: 0, saving: false,
  timer: 0, range: null, codeEl: null, failCount: 0, loadToken: 0,

  get canEdit() { return this.role === 'propietario' || this.role === 'editor'; },
  get isOwner() { return this.role === 'propietario'; },

  async open(id, opt = {}) {
    const token = ++this.loadToken;
    this.stopLive();
    go('doc');
    this.d = null; this.role = null; this.mode = 'view'; this.dirty = false; this.range = null; this.previewClient = false;
    this.renderTop();
    $('#doc-body').innerHTML = '<div class="spinner" style="margin-top:80px"></div>'; $('#doc-body').classList.remove('has-bar', 'has-pay', 'has-time');
    $('#fab-edit').hidden = true; $('#fmt-bar').hidden = true;
    try {
      // cada cliente solo puede abrir sus combos desde su dispositivo
      const dev = opt.fresh ? 'libre' : await Device.claim();
      if (token !== this.loadToken) return;
      const [rows, role] = await Promise.all([
        opt.fresh ? Promise.resolve([opt.fresh]) : db.select('hd_documents', `id=eq.${id}&select=*`),
        opt.fresh ? Promise.resolve('propietario') : db.rpc('hd_role', { p_doc: id }),
      ]);
      if (token !== this.loadToken) return;
      if ((!rows || !rows[0]) && role && dev === 'otro') { devicePage(); return; }
      if (!rows || !rows[0] || !role) {
        let expired = false;
        try { expired = await db.rpc('hd_is_expired', { p_doc: id }); } catch (e) {}
        if (token !== this.loadToken) return;
        go('home');
        if (expired === true) { expiredPage(null, id); return; }
        dialog({ title: 'Sin acceso', text: 'Este documento no existe o el propietario quitó tu acceso.', actions: [{ label: 'Aceptar', primary: true }] });
        return;
      }
      this.d = rows[0]; this.role = role;
      if (opt.fresh && opt.fresh.content) this.d.content = ensureDoc(this.d.content, this.d.title);
      else await loadContent(this.d);
      if (token !== this.loadToken) return;
      if (opt.edit && this.canEdit) await this.startEdit(opt.code); else await this.showView();
      if (!opt.edit && role !== 'propietario' && window.Agente) { try { window.Agente.activo(this.d.id); } catch (e) {} }
    } catch (e) {
      if (token !== this.loadToken) return;
      $('#doc-body').innerHTML = `<div class="empty"><h3>No se pudo abrir</h3>${esc(e.message)}<br><br><button class="btn-tonal retry">Reintentar</button></div>`;
      $('#doc-body .retry').addEventListener('click', () => this.open(id, opt));
    }
  },

  renderTop() {
    const top = $('#doc-top'), d = this.d;
    top.classList.toggle('editing', this.mode !== 'view');
    if (this.mode === 'view') {
      top.innerHTML = `<button class="icon-btn" data-a="back">${ic('back')}</button>
        <div class="doc-title">${d ? esc(d.title) : ''}${d && !this.isOwner ? `<small>${this.role === 'editor' ? 'Puedes editar' : 'Solo lectura'} · de ${esc(d.owner_name || d.owner_email)}</small>` : ''}</div>
        ${d ? `<button class="icon-btn" data-a="dark" aria-label="Documento claro u oscuro">${ic(docDark.on ? 'sun' : 'moon')}</button>` : ''}
        ${d && this.isOwner ? `<button class="icon-btn" data-a="share">${ic('personAdd')}</button>` : ''}
        ${d ? `<button class="icon-btn" data-a="more">${ic('more')}</button>` : ''}`;
    } else {
      top.innerHTML = `<button class="icon-btn" data-a="done">${ic('check')}</button>
        <span class="save-state" id="save-state"></span>
        ${this.mode === 'edit' ? `<button class="icon-btn" data-a="undo">${ic('undo')}</button><button class="icon-btn" data-a="redo">${ic('redo')}</button><button class="icon-btn" data-a="insert">${ic('add')}</button><button class="icon-btn" data-a="dark" aria-label="Documento claro u oscuro">${ic(docDark.on ? 'sun' : 'moon')}</button>` : ''}
        <button class="icon-btn" data-a="more">${ic('more')}</button>`;
    }
    $$('[data-a]', top).forEach((b) => {
      b.addEventListener('pointerdown', (e) => { if (this.mode === 'edit') e.preventDefault(); });
      b.addEventListener('click', () => this.action(b.dataset.a));
    });
  },

  action(a) {
    if (a === 'back') return this.back();
    if (a === 'done') return this.stopEdit();
    if (a === 'share') return openShare(this.d, () => {});
    if (a === 'more') return this.moreMenu();
    if (a === 'undo') return this.exec('undo');
    if (a === 'redo') return this.exec('redo');
    if (a === 'insert') return this.insertMenu();
    if (a === 'dark') return this.toggleDark();
  },

  async toggleDark() {
    docDark.on = !docDark.on;
    snack(docDark.on ? 'Documento en oscuro (solo en tu pantalla).' : 'Documento en claro.');
    this.renderTop();
    if (this.mode === 'view') { await this.showView(); return; }
    if (this.mode === 'edit' && this.fdoc) { docDark.apply(this.fdoc); docDark.frame(this.frame); }
  },

  back() {
    if (this.mode === 'view' && this.previewClient) { this.previewClient = false; if (window.Agente) { try { window.Agente.hide(); } catch (e) {} } this.showView(); return; }
    if (this.mode !== 'view') { this.stopEdit(); return; }
    this.loadToken++;
    this.stopLive();
    go('home');
  },

  // ---------------------------------------------------------------- "Cuenta actualizada hace…"
  updBar() {
    const bar = $('#doc-body .upd-bar'); if (!bar || !this.d) return;
    const recent = Date.now() - new Date(this.d.updated_at).getTime() < 24 * 3600 * 1000;
    bar.classList.toggle('fresh', recent);
    $('.upd-txt', bar).textContent = `Cuenta actualizada ${timeAgo(this.d.updated_at)}`;
    bar.title = fmtFull(this.d.updated_at);
    const tb = $('#doc-body .time-bar'); if (tb && tb.upd) tb.upd();
  },
  startLive() {
    this.stopLive();
    let n = 0;
    this.liveTimer = setInterval(() => {
      if (document.hidden || state.screen !== 'doc' || this.mode !== 'view') return;
      this.updBar();
      if (++n % 2 === 0) this.checkUpdate(); // cada minuto revisa si cambió en el servidor
    }, 30000);
  },
  stopLive() { clearInterval(this.liveTimer); this.liveTimer = 0; },
  async checkUpdate() {
    const d = this.d;
    if (!d || this.mode !== 'view' || this.checking || state.screen !== 'doc') return;
    this.checking = true;
    try {
      const token = this.loadToken;
      let rows = await db.select('hd_documents', `id=eq.${d.id}&select=updated_at`);
      if (token !== this.loadToken || this.mode !== 'view') return;
      if (rows && rows[0] && rows[0].updated_at !== d.updated_at) rows = await db.select('hd_documents', `id=eq.${d.id}&select=*`);
      if (token !== this.loadToken || this.mode !== 'view') return;
      if (!rows || !rows[0]) {
        // le quitaron el acceso mientras lo veía (o el vendedor pasó la cuenta a otro dispositivo)
        if ((await Device.claim(true)) === 'otro') { if (token === this.loadToken) devicePage(); return; }
        let expired = false;
        try { expired = await db.rpc('hd_is_expired', { p_doc: d.id }); } catch (e) {}
        if (expired === true) expiredPage(null, d.id);
        return;
      }
      if (rows[0].updated_at !== d.updated_at) {
        const fresh = await loadContent(rows[0]);
        if (token !== this.loadToken || this.mode !== 'view') return;
        this.d = fresh;
        await this.showView();
        snack('La cuenta se acaba de actualizar.');
      } else this.updBar();
    } catch (e) { /* sin conexión: se intenta de nuevo luego */ }
    finally { this.checking = false; }
  },

  moreMenu() {
    const d = this.d;
    const items = this.mode === 'view' ? [
      this.canEdit && { icon: 'edit', label: 'Editar', onClick: () => this.startEdit(false) },
      this.canEdit && { icon: 'code', label: 'Editar código HTML', onClick: () => this.startEdit(true) },
      this.isOwner && { icon: 'personAdd', label: 'Compartir', onClick: () => openShare(d) },
      this.isOwner && typeof Pagos !== 'undefined' && { icon: 'receipt', label: 'Administrar pagos', sub: 'Comprobantes de los clientes de este documento', onClick: () => Pagos.openAdmin('', d.id) },
      this.isOwner && typeof Pagos !== 'undefined' && { icon: 'eye', label: 'Ver como lo ven los clientes', sub: 'Vista protegida, solo lectura', onClick: () => Pagos.clientView(d) },
      this.isOwner && { icon: 'clock', label: 'Ver como cliente de prueba', sub: 'Con Nico y el contador de 2 horas', onClick: () => { this.previewClient = true; this.showView().then(() => { if (window.Agente) { try { window.Agente.activo(d.id); } catch (e) {} } snack('Vista de cliente de prueba — tocá atrás para salir.', 4000); }); } },
      this.canEdit && { icon: 'rename', label: 'Cambiar nombre', onClick: () => renameDoc(d, () => this.renderTop()) },
      this.canEdit && { icon: 'upload', label: 'Reemplazar con archivo .html', sub: 'Cambia los datos, mismo enlace', onClick: () => replaceDocFile(d, () => this.open(d.id)) },
      this.isOwner && { icon: 'link', label: 'Copiar enlace', onClick: () => { Native.copyText(shareLink(d)); snack('Enlace copiado.'); } },
      this.isOwner && { icon: 'download', label: 'Descargar archivo HTML', onClick: () => downloadDoc(d.id) },
      { icon: docDark.on ? 'sun' : 'moon', label: docDark.on ? 'Ver documento en claro' : 'Ver documento en oscuro', onClick: () => this.toggleDark() },
      { icon: 'refresh', label: 'Actualizar', onClick: () => this.open(d.id) },
      { icon: 'info', label: 'Detalles', onClick: () => openDetails(d) },
      '-',
      this.isOwner && { icon: 'delete', label: 'Eliminar', danger: true, onClick: () => deleteDoc(d, () => go('home')) },
      !this.isOwner && typeof Pagos !== 'undefined' && { icon: 'money', label: 'Renovar o aumentar mi plan', sub: 'Pague aquí mismo, sin volver a iniciar sesión', onClick: () => Pagos.openPay(d.id) },
      !this.isOwner && { icon: 'removeUser', label: 'Quitar de mi lista', danger: true, onClick: () => leaveDoc(d, () => go('home')) },
    ] : [
      this.mode === 'edit' ? { icon: 'code', label: 'Ver código HTML', onClick: () => this.switchMode('code') } : { icon: 'edit', label: 'Editor visual', onClick: () => this.switchMode('edit') },
      this.mode === 'edit' && { icon: docDark.on ? 'sun' : 'moon', label: docDark.on ? 'Ver documento en claro' : 'Ver documento en oscuro', onClick: () => this.toggleDark() },
      { icon: 'rename', label: 'Cambiar nombre', onClick: () => renameDoc(d, () => this.renderTop()) },
      this.isOwner && { icon: 'personAdd', label: 'Compartir', onClick: () => openShare(d) },
      this.isOwner && { icon: 'download', label: 'Descargar archivo HTML', onClick: async () => { await this.saveNow(); downloadDoc(d.id); } },
      { icon: 'info', label: 'Detalles', onClick: () => openDetails(d) },
    ];
    sheet({ title: d.title, icon: `<div class="doc-ico">${docIcon()}</div>`, items });
  },

  // ---------------------------------------------------------------- ver (protegido)
  async showView() {
    this.mode = 'view';
    clearInterval(this.timer);
    Bridge.sel(false);
    this.renderTop();
    $('#fmt-bar').hidden = true;
    const body = $('#doc-body');
    const asClient = !this.isOwner || this.previewClient;
    const esPrueba = this.previewClient || !!(Auth.s && Auth.s.user && Auth.s.user.is_anonymous);
    const html = await buildViewerHtml(this.d.content, { agTail: asClient && !!window.Agente, promo: esPrueba ? promoHtml() : '' });
    body.innerHTML = '';
    body.classList.add('has-bar');
    body.appendChild(el(`<div class="upd-bar"><span class="upd-face" aria-hidden="true">😊</span><span class="upd-txt"></span></div>`));
    this.updBar();
    body.classList.remove('has-pay');
    if (asClient && typeof Pagos !== 'undefined') {
      body.classList.add('has-pay');
      const bar = el(`<div class="add-days-bar"><button class="add-days">${ic('add')}<span>Agregar más días a mi plan</span></button></div>`);
      $('.add-days', bar).addEventListener('click', () => Pagos.openPay(this.d.id));
      body.appendChild(bar);
    }
    body.classList.remove('has-time');
    if (asClient) {
      const docId = this.d.id;
      const put = (due) => {
        if (!this.d || this.d.id !== docId || state.screen !== 'doc') return;
        const old = $('.time-bar', body); if (old) old.remove();
        body.classList.add('has-time');
        body.appendChild(timeLeftBar(due));
      };
      if (this.previewClient) {
        put(new Date(Date.now() + 2 * 3600000).toISOString());
      } else {
      const known = state.myDue && state.myDue[docId];
      if (known) put(known);
      db.select('hd_shares', `doc_id=eq.${docId}&email=eq.${encodeURIComponent(Auth.email)}&select=expires_at,created_at,revoked_at,client_name,phone,role`)
        .then((r) => {
          const s = r && r[0]; if (!s) return;
          const due = dueOf(s); if (state.myDue) state.myDue[docId] = due; if (due !== known || !$('.time-bar', body)) put(due);
          if (this.d && this.d.id === docId) {
            if (s.role === 'lector') this.watermark(s);
            if (!s.phone && s.role === 'lector') askContact(s);
          }
        })
        .catch(() => {});
      }
    }
    this.startLive();
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-forms allow-presentation');
    f.setAttribute('allow', 'fullscreen; autoplay');
    f.setAttribute('allowfullscreen', '');
    docDark.frame(f);
    f.srcdoc = html;
    body.appendChild(f);
    this.frame = f;
    if (!this.canEdit) {
      const chip = el(`<div class="ro-chip">${ic('lock')}<span>Solo lectura · protegido<small>Por seguridad se registra el dispositivo y la zona desde donde entra</small></span></div>`);
      body.appendChild(chip);
      setTimeout(() => { chip.style.opacity = '0'; }, 4500);
      this.watermark(null);
    }
    const fab = $('#fab-edit'); fab.innerHTML = ic('edit'); fab.hidden = !this.canEdit;
  },
  // marca de agua con el nombre y el número del cliente: si toma foto o captura y la pasa, se sabe de quién es
  watermark(s) {
    const body = $('#doc-body'); if (!body || !this.frame) return;
    const name = (s && s.client_name) || Auth.name || '';
    // el número de la marca de agua es siempre el del negocio (Javier), no el del cliente
    const phone = fmtPhone(normPhone(PAY_PHONE));
    const text = [name && name !== Auth.email ? name : '', phone].filter(Boolean).join(' · ');
    let wm = $('.watermark', body);
    if (!wm) { wm = el('<div class="watermark" aria-hidden="true"></div>'); body.appendChild(wm); }
    wm.style.backgroundImage = watermarkBg(text);
  },

  // ---------------------------------------------------------------- editar
  async startEdit(code) {
    if (!this.canEdit) return;
    this.stopLive();
    this.mode = code ? 'code' : 'edit';
    $('#fab-edit').hidden = true;
    Bridge.sel(true);
    this.lastSavedContent = this.d.content;
    this.renderTop();
    this.setState('');
    if (this.mode === 'code') this.mountCode(this.d.content); else await this.mountEditor(this.d.content);
    clearInterval(this.timer);
    this.big = (this.d.content || '').length > 1024 * 1024;
    this.timer = setInterval(() => this.tick(), this.big ? 2500 : 700);
  },

  async mountEditor(html) {
    const body = $('#doc-body');
    body.innerHTML = ''; body.classList.remove('has-bar', 'has-pay', 'has-time');
    $('#fmt-bar').hidden = false;
    this.renderFmtBar();
    const d = parseHtml(html);
    await resolveMedia(d);
    const st = d.createElement('style'); st.id = 'hd-editor-style';
    st.textContent = 'body{min-height:calc(100vh - 2px);outline:none;caret-color:#1a73e8}body:empty::before{content:"Escribe aquí…";color:#9aa0a6}video,img{cursor:default}';
    d.head.appendChild(st);
    docDark.apply(d);
    d.body.setAttribute('contenteditable', 'true');
    d.body.setAttribute('spellcheck', 'true');
    const f = document.createElement('iframe');
    // sin allow-scripts: el código del documento no se ejecuta mientras se edita
    f.setAttribute('sandbox', 'allow-same-origin');
    docDark.frame(f);
    f.srcdoc = serialize(d);
    body.appendChild(f);
    this.frame = f; this.codeEl = null;
    await new Promise((r) => { f.addEventListener('load', r, { once: true }); setTimeout(r, 3000); });
    this.fdoc = f.contentDocument;
    try { this.fdoc.execCommand('styleWithCSS', false, false); } catch (e) {}
    this.lastHtml = this.serializeEditor();
    this.dirty = false;
  },

  mountCode(html) {
    const body = $('#doc-body');
    body.innerHTML = ''; body.classList.remove('has-bar', 'has-pay', 'has-time');
    $('#fmt-bar').hidden = true;
    const ta = document.createElement('textarea');
    ta.className = 'code'; ta.spellcheck = false;
    ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocomplete', 'off'); ta.setAttribute('autocorrect', 'off');
    ta.value = html;
    body.appendChild(ta);
    const tabs = el(`<div class="code-tabs"><button data-a="preview">${ic('eye')}Vista previa</button></div>`);
    body.appendChild(tabs);
    $('[data-a=preview]', tabs).addEventListener('click', () => this.preview());
    this.codeEl = ta; this.frame = null; this.fdoc = null;
    this.lastHtml = ta.value; this.dirty = false;
  },

  async preview() {
    const html = await buildViewerHtml(this.currentHtml());
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('close')}</button><h2>Vista previa</h2></div><div class="doc-body" style="flex:1"></div></div>`);
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-forms allow-presentation');
    f.setAttribute('allowfullscreen', '');
    docDark.frame(f);
    f.srcdoc = html;
    $('.doc-body', node).appendChild(f);
    const L = pushLayer(node);
    $('.icon-btn', node).addEventListener('click', () => L.close());
  },

  serializeEditor() {
    if (!this.fdoc || !this.fdoc.documentElement) return this.lastHtml;
    const clone = this.fdoc.documentElement.cloneNode(true);
    const st = clone.querySelector('#hd-editor-style'); if (st) st.remove();
    const ds = clone.querySelector('#hd-dark-style'); if (ds) ds.remove();
    const b = clone.querySelector('body'); if (b) { b.removeAttribute('contenteditable'); b.removeAttribute('spellcheck'); }
    for (const n of clone.querySelectorAll('[data-hd-src]')) n.removeAttribute('src');
    return '<!DOCTYPE html>\n' + clone.outerHTML;
  },
  currentHtml() { return this.mode === 'code' ? (this.codeEl ? this.codeEl.value : this.lastHtml) : this.serializeEditor(); },

  tick() {
    if (this.mode === 'view' || !this.d) return;
    const html = this.currentHtml();
    if (html !== this.lastHtml) { this.lastHtml = html; this.dirty = true; this.dirtyAt = Date.now(); this.setState('Editando…'); }
    if (this.dirty && !this.saving && Date.now() - this.dirtyAt > (this.big ? 4000 : 1300) && Date.now() >= (this.retryAt || 0)) this.save();
    if (this.mode === 'edit') this.updateFmtState();
  },

  setState(t) { const s = $('#save-state'); if (s) s.textContent = t; },

  async save(force) {
    if (!this.d || this.saving) return;
    this.saving = true;
    const content = this.lastHtml, d = this.d;
    this.dirty = false;
    this.setState('Guardando…');
    try {
      const doc = parseHtml(content); setTitleTag(doc, d.title); stripMedia(doc);
      const clean = serialize(doc);
      const q = force ? `id=eq.${d.id}` : `id=eq.${d.id}&updated_at=eq.${encodeURIComponent(d.updated_at)}`;
      const rows = await persistContent(d, clean, q);
      if (!rows || !rows.length) { this.saving = false; return this.conflict(content); }
      d.updated_at = rows[0].updated_at; d.content = clean; d.edited_by = rows[0].edited_by;
      const cached = state.docs.find((x) => x.id === d.id); if (cached) cached.updated_at = d.updated_at;
      this.failCount = 0; this.retryAt = 0;
      if (!this.dirty) this.setState('Guardado');
    } catch (e) {
      this.dirty = true; this.failCount++;
      this.retryAt = Date.now() + Math.min(30000, 2000 * this.failCount);
      this.setState(/conexión/i.test(e.message) ? 'Sin conexión · reintentando' : 'No se guardó · reintentando');
      if (this.failCount === 1) snack(e.message);
    } finally { this.saving = false; }
  },

  async conflict(mine) {
    const d = this.d;
    let latest = null;
    try { [latest] = await db.select('hd_documents', `id=eq.${d.id}&select=*`); } catch (e) {}
    if (!latest) { this.dirty = true; this.retryAt = Date.now() + 5000; return; }
    this.dirty = false;
    dialog({
      title: 'Otra persona hizo cambios',
      text: `${latest.edited_by || 'Alguien'} modificó este documento mientras lo editabas. ¿Qué versión quieres conservar?`,
      dismiss: false,
      actions: [
        { label: 'Cargar la de ellos', onClick: async () => { this.d = await loadContent(latest); if (this.mode === 'code') this.mountCode(this.d.content); else await this.mountEditor(this.d.content); this.setState('Actualizado'); } },
        { label: 'Guardar la mía', primary: true, onClick: () => { this.d.updated_at = latest.updated_at; this.lastHtml = mine; this.dirty = true; this.dirtyAt = 0; this.save(true); } },
      ],
    });
  },

  async saveNow() {
    if (this.mode === 'view') return;
    const html = this.currentHtml();
    if (html !== this.lastHtml) { this.lastHtml = html; this.dirty = true; }
    for (let i = 0; i < 50 && this.saving; i++) await sleep(100);
    if (this.dirty) await this.save();
  },

  async stopEdit() {
    if (this.mode === 'edit' && this.fdoc) { try { linkify(this.fdoc); } catch (e) {} }
    await this.saveNow();
    if (this.dirty) {
      const leave = await confirmBox('Cambios sin guardar', 'No se pudieron guardar los últimos cambios (revisa tu conexión). Si sales ahora se perderán.', 'Salir igual', true);
      if (!leave) return;
    }
    clearInterval(this.timer);
    this.fdoc = null; this.codeEl = null; this.dirty = false;
    await this.showView();
  },

  async switchMode(m) {
    const html = this.currentHtml();
    this.lastHtml = html;
    this.mode = m;
    this.renderTop();
    if (m === 'code') this.mountCode(html); else await this.mountEditor(html);
    this.lastHtml = html;
    if (this.d && html !== this.d.content) { this.dirty = true; this.dirtyAt = 0; }
  },

  // ---------------------------------------------------------------- herramientas del editor
  exec(cmd, val) {
    if (!this.fdoc) return;
    this.restoreRange();
    try { this.fdoc.execCommand(cmd, false, val == null ? null : val); } catch (e) {}
    this.saveRange();
    this.updateFmtState();
  },
  saveRange() {
    try { const s = this.fdoc.getSelection(); if (s && s.rangeCount) this.range = s.getRangeAt(0).cloneRange(); } catch (e) {}
  },
  restoreRange() {
    if (!this.fdoc) return;
    try {
      this.frame.contentWindow.focus();
      const s = this.fdoc.getSelection();
      const inBody = s && s.rangeCount && this.fdoc.body.contains(s.getRangeAt(0).commonAncestorContainer);
      if (inBody) return;
      s.removeAllRanges();
      if (this.range && this.fdoc.body.contains(this.range.commonAncestorContainer)) s.addRange(this.range);
      else { const r = this.fdoc.createRange(); r.selectNodeContents(this.fdoc.body); r.collapse(false); s.addRange(r); }
    } catch (e) {}
  },
  insertHtml(html) {
    if (this.mode === 'code') {
      const ta = this.codeEl, a = ta.selectionStart, b = ta.selectionEnd;
      ta.value = ta.value.slice(0, a) + html + ta.value.slice(b);
      ta.selectionStart = ta.selectionEnd = a + html.length;
      return;
    }
    this.exec('insertHTML', html);
  },

  renderFmtBar() {
    const bar = $('#fmt-bar');
    const B = (cmd, icon, label) => `<button class="icon-btn" data-cmd="${cmd}" aria-label="${label}">${ic(icon)}</button>`;
    bar.innerHTML = `<button class="fmt-style" data-x="style"><span id="style-label">Normal</span>${ic('drop')}</button>
      ${B('bold', 'bold', 'Negrita')}${B('italic', 'italic', 'Cursiva')}${B('underline', 'underline', 'Subrayado')}${B('strikeThrough', 'strike', 'Tachado')}
      <button class="icon-btn" data-x="color" aria-label="Color de texto">${ic('color')}</button>
      <button class="icon-btn" data-x="fill" aria-label="Resaltado">${ic('fill')}</button>
      <span class="sep"></span>
      ${B('insertUnorderedList', 'ul', 'Viñetas')}${B('insertOrderedList', 'ol', 'Numeración')}
      ${B('justifyLeft', 'alignL', 'Izquierda')}${B('justifyCenter', 'alignC', 'Centro')}${B('justifyRight', 'alignR', 'Derecha')}
      ${B('outdent', 'indentLess', 'Menos sangría')}${B('indent', 'indentMore', 'Más sangría')}
      <span class="sep"></span>
      <button class="icon-btn" data-x="link" aria-label="Enlace">${ic('link')}</button>
      ${B('removeFormat', 'clear', 'Quitar formato')}`;
    $$('button', bar).forEach((b) => {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.saveRange(); });
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        if (b.dataset.cmd) return this.exec(b.dataset.cmd);
        const x = b.dataset.x;
        if (x === 'style') this.styleSheet();
        if (x === 'color') this.colorSheet('foreColor', 'Color del texto');
        if (x === 'fill') this.colorSheet('hiliteColor', 'Color de resaltado');
        if (x === 'link') this.linkDialog();
      });
    });
  },
  updateFmtState() {
    if (!this.fdoc) return;
    for (const b of $$('#fmt-bar [data-cmd]')) {
      const c = b.dataset.cmd;
      if (['removeFormat', 'indent', 'outdent'].includes(c)) continue;
      let on = false; try { on = this.fdoc.queryCommandState(c); } catch (e) {}
      b.classList.toggle('on', !!on);
    }
    let block = ''; try { block = String(this.fdoc.queryCommandValue('formatBlock') || '').toLowerCase(); } catch (e) {}
    const names = { h1: 'Título 1', h2: 'Título 2', h3: 'Título 3', h4: 'Título 4', blockquote: 'Cita', pre: 'Código' };
    const lbl = $('#style-label'); if (lbl) lbl.textContent = names[block] || 'Normal';
  },
  styleSheet() {
    const opts = [
      ['p', 'Texto normal', 'font-size:16px'], ['h1', 'Título 1', 'font-size:26px'], ['h2', 'Título 2', 'font-size:21px'],
      ['h3', 'Título 3', 'font-size:18px;font-weight:700'], ['blockquote', 'Cita', 'font-style:italic;border-left:3px solid var(--outline);padding-left:10px'], ['pre', 'Código', 'font-family:monospace'],
    ];
    const body = el('<div></div>');
    const L = sheet({ title: 'Estilo de párrafo', body });
    for (const [tag, label, css] of opts) {
      const b = el(`<button class="style-opt"><span style="${css}">${label}</span></button>`);
      b.addEventListener('click', () => { L.close(); this.exec('formatBlock', '<' + tag + '>'); });
      body.appendChild(b);
    }
  },
  colorSheet(cmd, title) {
    const colors = ['#000000', '#434343', '#666666', '#999999', '#cccccc', '#ffffff', '#980000', '#ff0000',
      '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff',
      '#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#cfe2f3',
      '#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#8e7cc3'];
    const body = el('<div class="palette"></div>');
    const L = sheet({ title, body, items: cmd === 'hiliteColor' ? [{ icon: 'clear', label: 'Sin resaltado', onClick: () => this.exec('hiliteColor', 'transparent') }] : [] });
    for (const c of colors) {
      const s = el(`<button class="swatch" style="background:${c}" aria-label="${c}"></button>`);
      s.addEventListener('click', () => { L.close(); this.exec(cmd, c); });
      body.appendChild(s);
    }
  },
  async linkDialog() {
    this.saveRange();
    const url = await promptBox({ title: 'Insertar enlace', label: 'Dirección (https://…)', type: 'url', placeholder: 'https://', ok: 'Insertar', validate: (v) => (/^(https?:\/\/|mailto:|tel:|wa\.me|www\.)/i.test(v) ? '' : 'Escribe una dirección que empiece con https://') });
    if (!url) return;
    const href = /^www\.|^wa\.me/i.test(url) ? 'https://' + url : url;
    const sel = this.range && !this.range.collapsed;
    if (sel) this.exec('createLink', href);
    else this.insertHtml(`<a href="${esc(href)}">${esc(url)}</a>&nbsp;`);
  },

  insertMenu() {
    this.saveRange();
    sheet({
      title: 'Insertar',
      items: [
        { icon: 'video', label: 'Video de la galería', sub: 'Hasta 50 MB, se guarda en privado', onClick: () => this.insertUpload('video') },
        { icon: 'play', label: 'Video por enlace', sub: 'YouTube o un enlace .mp4', onClick: () => this.insertVideoLink() },
        { icon: 'image', label: 'Imagen de la galería', onClick: () => this.insertUpload('image') },
        { icon: 'link', label: 'Enlace', onClick: () => this.linkDialog() },
        { icon: 'table', label: 'Tabla', onClick: () => this.insertTable() },
        { icon: 'hr', label: 'Línea horizontal', onClick: () => this.insertHtml('<hr><p><br></p>') },
      ],
    });
  },
  async insertUpload(kind) {
    const f = await pickFile(kind === 'video' ? 'video/*' : 'image/*');
    if (!f) return;
    if (!(f.type || '').startsWith(kind + '/')) { snack(kind === 'video' ? 'Elige un archivo de video.' : 'Elige una imagen.'); return; }
    if (f.size > MAX_FILE) {
      dialog({ title: 'Archivo muy grande', text: `Pesa ${(f.size / 1048576).toFixed(0)} MB y el máximo es 50 MB. Grábalo en menor calidad o súbelo a YouTube y usa «Video por enlace».`, actions: [{ label: 'Aceptar', primary: true }] });
      return;
    }
    const ext = ((f.name.match(/\.([a-z0-9]{2,5})$/i) || [])[1] || (kind === 'video' ? 'mp4' : 'jpg')).toLowerCase();
    const path = `${this.d.id}/${rid()}.${ext}`;
    const pb = progressBox(kind === 'video' ? 'Subiendo video…' : 'Subiendo imagen…');
    try {
      await files.upload(path, f, (p) => pb.set(p));
      pb.close();
      const urls = await files.sign([path]);
      const src = urls[path] || '';
      const html = kind === 'video'
        ? `<video controls playsinline preload="metadata" data-hd-src="${path}" src="${src}"></video><p><br></p>`
        : `<img data-hd-src="${path}" src="${src}" alt=""><p><br></p>`;
      this.insertHtml(html);
      await this.saveNow();
      snack(kind === 'video' ? 'Video agregado.' : 'Imagen agregada.');
    } catch (e) { pb.close(); snack(e.message); }
  },
  async insertVideoLink() {
    const url = await promptBox({ title: 'Video por enlace', text: 'Pega un enlace de YouTube o de un archivo de video (.mp4).', label: 'Enlace', type: 'url', placeholder: 'https://youtu.be/…', ok: 'Insertar', validate: (v) => (/^https?:\/\//i.test(v) ? '' : 'El enlace debe empezar con https://') });
    if (!url) return;
    const yt = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i);
    if (yt) {
      const id = yt[1];
      this.insertHtml(`<a href="https://www.youtube.com/watch?v=${id}" data-yt="${id}" style="display:block;position:relative;max-width:640px;text-decoration:none"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="Video de YouTube" style="display:block;width:100%;border-radius:10px"><span style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:68px;height:48px;border-radius:12px;background:#ff0000;color:#fff;font:28px/48px Arial;text-align:center">&#9654;</span></a><p><br></p>`);
    } else {
      this.insertHtml(`<video controls playsinline preload="metadata" src="${esc(url)}"></video><p><br></p>`);
    }
  },
  async insertTable() {
    const v = await promptBox({ title: 'Insertar tabla', label: 'Filas x columnas', value: '3x3', ok: 'Insertar', validate: (s) => (/^\d{1,2}\s*[x×*]\s*\d{1,2}$/i.test(s) ? '' : 'Escribe algo como 3x3') });
    if (!v) return;
    const [r, c] = v.split(/[x×*]/i).map((n) => Math.max(1, Math.min(20, parseInt(n, 10))));
    let h = '<table><tbody>';
    for (let i = 0; i < r; i++) { h += '<tr>'; for (let j = 0; j < c; j++) h += '<td><br></td>'; h += '</tr>'; }
    this.insertHtml(h + '</tbody></table><p><br></p>');
  },
};

// ¿Es un enlace a otro documento de Docs HTML? Devuelve su código.
function internalCode(url) {
  try {
    const u = new URL(url);
    const isOurs = u.protocol === 'docshtml:' || url.startsWith(WEB_URL) || /docs-html-web/.test(u.pathname);
    const c = (u.searchParams.get('c') || '').toUpperCase();
    return isOurs && /^[0-9A-Z]{8}$/.test(c) ? c : '';
  } catch (e) { return ''; }
}
// enlaces tocados dentro de un documento (vista protegida)
window.addEventListener('message', async (e) => {
  const data = e.data;
  if (!data || typeof data.hdOpen !== 'string') return;
  const fromDoc = $$('iframe').some((f) => f.contentWindow === e.source);
  if (!fromDoc) return;
  const url = data.hdOpen;
  // la página de códigos de Netflix se abre aquí mismo (solo en el dispositivo autorizado)
  if (/docs-html-web\/(codigos\/?($|[?#])|ver\/?#codigos)/i.test(url)) { openCodigos(); return; }
  const own = internalCode(url);
  if (own) { openCode(own); return; }
  if (!/^(https?:|mailto:|tel:)/i.test(url)) return;
  const wa = /^https:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(url);
  // iPhone/iPad: Safari bloquea las ventanas que no abre un toque directo, así que el enlace se abre con un botón real.
  if (IS_IOS) { openLinkIOS(url, wa); return; }
  if (wa) { Native.openExternal(url); return; }
  if (await confirmBox('¿Abrir enlace?', url, 'Abrir')) Native.openExternal(url);
});
function openLinkIOS(url, wa) {
  const L = dialog({ title: wa ? 'Abrir WhatsApp' : '¿Abrir enlace?', text: url, actions: [{ label: 'Cancelar' }] });
  const a = document.createElement('a');
  a.className = 'btn-filled';
  a.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;text-decoration:none';
  a.href = url;
  if (/^https?:/i.test(url)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  a.textContent = 'Abrir';
  a.addEventListener('click', () => setTimeout(() => L.close(), 80));
  const row = $('.dialog-actions', L.node); if (row) row.appendChild(a);
}

// ===================================================================== arranque
function init() {
  initLogin();
  initHome();
  $('#fab-edit').addEventListener('click', () => Doc.startEdit(false));
  const qs = IS_WEB ? new URLSearchParams(location.search) : null;
  const qc = qs ? qs.get('c') : null;
  const qk = qs ? (qs.get('k') || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8) : '';
  if (qk) store.set('hd_pending_key', qk);
  if (qc) { store.set('hd_pending_code', qc.toUpperCase()); history.replaceState(null, '', location.pathname); }
  const qp = qs ? (qs.get('pagar') || '') : '';
  if (qp) { store.set('hd_pending_pay', /^[0-9a-f-]{36}$/.test(qp) ? qp : '1'); history.replaceState(null, '', location.pathname); }
  const qpru = qs ? (qs.get('p') || '') : '';
  if (Auth.s && Auth.s.refresh_token) go('home');
  else if (qpru && qc) { Auth.signInGuest().then(() => go('home')).catch(() => { go('login'); snack('No se pudo abrir la prueba. Pedí el enlace de nuevo o escribinos.', 5000); }); }
  else go('login');
  if (IS_WEB) {
    const dl = $('#web-app-link'); if (dl) dl.hidden = false;
  }
  setTimeout(() => Updater.check(true), 1500);
}
init();
