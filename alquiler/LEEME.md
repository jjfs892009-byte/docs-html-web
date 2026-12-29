# Alquiler El Leones

Página privada para el alquiler de motos: https://jjfs892009-byte.github.io/docs-html-web/alquiler/

- Este repositorio es público: aquí solo va el código. **Nunca subir fotos, cédulas ni datos de clientes.**
- Los datos están en Supabase (tablas `mt_*` y carpeta privada `mt-fotos`). Solo entran el dueño (`mt_duenos`) y hasta 2 trabajadores (`mt_equipo`), que se agregan con un código de un solo uso.
- `lector.js` lee las capturas dentro del teléfono con Tesseract (Apache-2.0). `lib/jspdf.umd.min.js` (MIT) arma el expediente.
- Plática abre `alquiler/#nuevo-tel-NUMERO` para registrar a un cliente desde su chat.
- Los oficiales (`rol = policia`) no leen ninguna tabla: solo `mt_oficial_lista()` (nombre, cédula y vehículo actual de quienes aceptaron) y `mt_oficial_observar()`.
- `importar.js` separa un .docx (descargado de Google Docs) en clientes. `lib/jszip.min.js` es MIT. No subir los documentos a este repositorio.
- `conector-docs.txt` es el código de Apps Script que Javier instala en su propia cuenta de Google; solo responde a la cuenta del dueño.
- `heic-worker.js` convierte fotos HEIC a JPEG dentro del teléfono con `lib/libheif-bundle.js` (libheif-js 1.23.7, LGPL-3.0, sin modificar).
