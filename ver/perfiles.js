// ============================================================================
// Perfiles de Netflix con PIN (solo el dueño): maneja los 5 perfiles de una
// cuenta, les pone nombre y PIN, y los asigna a los clientes rotando 1 por 1.
// ============================================================================
const Perfiles = (() => {
  const SLOTS = 5;
  const esc2 = (s) => (typeof esc !== 'undefined' ? esc(s) : String(s == null ? '' : s));
  let acc = 'Netflix 05';
  try { acc = (window.store && store.get('hd_prof_acc', 'Netflix 05')) || 'Netflix 05'; } catch (e) {}
  let rows = [];

  async function load() {
    try { rows = await db.select('hd_profiles', `account=eq.${encodeURIComponent(acc)}&order=slot`) || []; }
    catch (e) { rows = []; }
    const have = new Set(rows.map((r) => r.slot));
    const missing = [];
    for (let s = 1; s <= SLOTS; s++) if (!have.has(s)) missing.push({ account: acc, slot: s });
    if (missing.length) {
      try { const ins = await db.insert('hd_profiles', missing); rows = rows.concat(ins || []); } catch (e) {}
    }
    rows.sort((a, b) => a.slot - b.slot);
  }

  function nextFree() { const r = rows.find((x) => !x.client_name); return r ? r.slot : 0; }

  function open() {
    if (typeof db === 'undefined') { if (window.snack) snack('Abre esta función desde la app.'); return; }
    const node = el(`<div class="full"><div class="full-top"><button class="icon-btn">${ic('back')}</button><h2>Perfiles de Netflix</h2></div>
      <div class="full-body" style="padding:0 16px 40px">
        <p style="color:var(--on-2);font-size:13px;margin:12px 0 6px">Maneja los <b>5 perfiles</b> de tu cuenta. Ponles nombre y PIN, y asígnalos a tus clientes. Se van rotando de uno en uno.</p>
        <label style="display:block;margin:8px 0">Cuenta
          <input class="pf-acc inp" value="${esc2(acc)}" style="width:100%"></label>
        <div class="pf-hint" style="font-weight:600;margin:8px 0"></div>
        <div class="pf-list"><div class="spinner" style="margin-top:40px"></div></div>
      </div></div>`);
    const L = pushLayer(node);
    $('.full-top .icon-btn', node).addEventListener('click', () => L.close());
    const listBox = $('.pf-list', node);
    const hintBox = $('.pf-hint', node);
    const accInp = $('.pf-acc', node);

    const draw = () => {
      const free = nextFree();
      hintBox.textContent = free ? `Siguiente perfil libre: Perfil ${free}` : 'Todos los perfiles están ocupados.';
      listBox.innerHTML = rows.map((r) => {
        const busy = !!r.client_name;
        return `<div class="pf-row" data-id="${r.id}" style="background:rgba(255,255,255,.03);border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <b>Perfil ${r.slot}</b>
            <span style="font-size:12px;padding:2px 10px;border-radius:999px;${busy ? 'background:rgba(240,120,120,.18);color:#ffb0b0' : 'background:rgba(120,240,160,.16);color:#8af5c0'}">${busy ? 'Ocupado' : 'Libre'}</span>
          </div>
          <div style="display:flex;gap:8px">
            <label style="flex:1;font-size:12px;color:var(--on-2)">Nombre del perfil<input class="pf-name inp" value="${esc2(r.name || '')}" style="width:100%" placeholder="Ej. Cliente 1"></label>
            <label style="flex:none;width:90px;font-size:12px;color:var(--on-2)">PIN<input class="pf-pin inp" value="${esc2(r.pin || '')}" inputmode="numeric" maxlength="6" style="width:100%" placeholder="1234"></label>
          </div>
          ${busy
            ? `<div style="margin-top:10px;font-size:14px">👤 ${esc2(r.client_name)}${r.client_phone ? ' · ' + esc2(r.client_phone) : ''}</div>
               <div style="display:flex;gap:8px;margin-top:8px"><button class="btn-tonal pf-copy">Copiar datos</button><button class="btn-text danger pf-free">Liberar</button></div>`
            : `<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><input class="pf-cn inp" placeholder="Nombre del cliente" style="flex:1;min-width:120px"><input class="pf-cp inp" placeholder="Teléfono (opcional)" inputmode="numeric" style="flex:1;min-width:110px"><button class="btn-filled pf-asignar" style="flex:none">Asignar</button></div>`}
        </div>`;
      }).join('');

      $$('.pf-row', node).forEach((rowEl) => {
        const id = rowEl.dataset.id;
        const r = rows.find((x) => String(x.id) === String(id));
        if (!r) return;
        const save = async (patch) => {
          try { await db.update('hd_profiles', `id=eq.${r.id}`, patch); Object.assign(r, patch); }
          catch (e) { snack('No se pudo guardar: ' + (e.message || e)); }
        };
        const nm = $('.pf-name', rowEl), pin = $('.pf-pin', rowEl);
        if (nm) nm.addEventListener('change', () => save({ name: nm.value.trim() }));
        if (pin) pin.addEventListener('change', () => save({ pin: pin.value.trim() }));
        const asignar = $('.pf-asignar', rowEl);
        if (asignar) asignar.addEventListener('click', async () => {
          const cn = $('.pf-cn', rowEl).value.trim();
          const cp = $('.pf-cp', rowEl).value.trim();
          if (!cn) { snack('Escribe el nombre del cliente.'); return; }
          await save({ client_name: cn, client_phone: cp, assigned_at: new Date().toISOString() });
          draw();
        });
        const copy = $('.pf-copy', rowEl);
        if (copy) copy.addEventListener('click', () => {
          const msg = `🎬 *Streaming Nicaragua — Netflix*\nTu perfil: *${r.name || ('Perfil ' + r.slot)}*\nPIN: *${r.pin || '—'}*\n\nEntra con el código que te damos en tu documento.`;
          try { Native.copyText(msg); } catch (e) {}
          snack('Datos del perfil copiados.');
        });
        const freeBtn = $('.pf-free', rowEl);
        if (freeBtn) freeBtn.addEventListener('click', async () => {
          await save({ client_name: '', client_phone: '', assigned_at: null });
          draw();
        });
      });
    };

    const reload = async () => { listBox.innerHTML = '<div class="spinner" style="margin-top:40px"></div>'; await load(); draw(); };
    accInp.addEventListener('change', () => {
      acc = accInp.value.trim() || 'Netflix 05';
      try { store.set('hd_prof_acc', acc); } catch (e) {}
      reload();
    });
    reload();
  }

  return { open };
})();
