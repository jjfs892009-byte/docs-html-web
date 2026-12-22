# Asistente Netflix (prueba independiente)

Entrada: `netflix/index.html`. La autenticación, vigencia del servicio y comprobación de dispositivo se reutilizan del visor existente. La lupa, los documentos, el portal anterior y las cuentas actuales siguen sin cambios.

El asistente orienta de inmediato al cliente mediante las guías oficiales de Netflix e incluye una solicitud de atención por WhatsApp. No expone códigos de inicio de sesión, enlaces de cambio de hogar, contraseñas ni acceso al correo del titular. El cliente puede solicitar atención sin enviar ningún secreto.

## Conexión privada de soporte, pendiente

El buzón nuevo se vinculará únicamente desde un backend privado mediante autorización OAuth y permisos mínimos. Las claves nunca se incorporarán a este repositorio público, al navegador ni a los registros de actividad. Los mensajes de soporte deben mantenerse separados de los correos de autenticación de Netflix.

## Validación antes de publicar

- Visitar /netflix/: la página conduce al visor protegido.
- Iniciar sesión con cliente vigente y dispositivo autorizado: aparece el asistente.
- Cliente vencido: aparece la opción de consultar al equipo, no se confirma vigencia.
- Cliente con dispositivo distinto: conserva la pantalla original de autorización.
- Verificar las cuatro guías oficiales y la apertura del mensaje de WhatsApp.
- Cerrar asistente: el visor conserva sus funciones originales.
- Comprobar que /codigos/ y el APK actual continúan intactos.

No se ha conectado el buzón ni se ha publicado esta rama.
