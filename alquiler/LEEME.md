# Alquiler El Leones

Página privada para el alquiler de motos: https://jjfs892009-byte.github.io/docs-html-web/alquiler/

- Este repositorio es público: aquí solo va el código. **Nunca subir fotos, cédulas ni datos de clientes.**
- Los datos están en Supabase (tablas `mt_*` y carpeta privada `mt-fotos`). Solo entran las cuentas anotadas en `mt_duenos`.
- `lector.js` lee las capturas dentro del teléfono con Tesseract (Apache-2.0). `lib/jspdf.umd.min.js` (MIT) arma el expediente.
- Plática abre `alquiler/#nuevo-tel-NUMERO` para registrar a un cliente desde su chat.
