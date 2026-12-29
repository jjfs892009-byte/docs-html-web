// Convierte fotos HEIC/HEIF (que Android WebView no sabe mostrar) en puntos de color. Todo queda dentro del teléfono.
importScripts('lib/libheif-bundle.js');
onmessage = async (e) => {
  try {
    const m = await libheif({}), l = new m.HeifDecoder().decode(new Uint8Array(e.data.bytes));
    if (!l.length) throw new Error('vacía');
    const im = l.find((x) => x.is_primary && x.is_primary()) || l[0], w = im.get_width(), h = im.get_height();
    let px = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
    await new Promise((ok, no) => im.display(px, (r) => (r ? ok() : no(new Error('no se pudo leer')))));
    // Se achica aquí para no llenar la memoria del teléfono
    const k = Math.min(1, e.data.max / Math.max(w, h));
    let W = w, H = h, d = px.data;
    if (k < 1) {
      W = Math.max(1, Math.round(w * k)); H = Math.max(1, Math.round(h * k)); const o = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const x0 = Math.floor(x * w / W), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / W)), y0 = Math.floor(y * h / H), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / H));
        let r = 0, g = 0, b = 0, n = 0;
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const p = (j * w + i) * 4; r += d[p]; g += d[p + 1]; b += d[p + 2]; n++; }
        const q = (y * W + x) * 4; o[q] = r / n; o[q + 1] = g / n; o[q + 2] = b / n; o[q + 3] = 255;
      }
      d = o;
    }
    px = null; postMessage({ w: W, h: H, d: d.buffer }, [d.buffer]);
  } catch (x) { postMessage({ error: String(x && x.message || x) }); }
};
