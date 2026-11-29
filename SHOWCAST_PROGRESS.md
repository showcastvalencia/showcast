# Idea 15 · Pruebas generales y revisión final

Fecha de revisión: 29 de noviembre de 2026. Estado: ejecución local completada para los flujos disponibles, revisada y aprobada por el propietario para publicarla en GitHub.

## Ejecución local

En la copia local de pruebas, ejecutar `python qa-server.py` y abrir [la vista local](http://127.0.0.1:8777/#top). El servidor de pruebas usa el mismo HTML, JavaScript y estilos, con respuestas locales ficticias para las integraciones. Se conservan las fotos históricas como respaldo. En Galería, `QA Valencia → Torneo QA` incluye una foto reciente, una antigua y una no disponible.

## Resultados

- Chromium a 320, 390, 768 y 1280 px. Portada y vídeo cargados, navegación sin desbordamiento en Inicio y menú adaptable comprobado con Enter y Esc en anchos móviles.
- Pie de página. Cambio entre inglés, valenciano y castellano y enlace para volver arriba.
- Galería. Apertura y cierre de álbum, etiqueta «Nuevo» en la foto reciente, antigüedad de 30 días sin etiqueta, aviso para la imagen ausente y exclusión de contenido oculto. Al retirar el catálogo de prueba, las ediciones históricas siguen disponibles.
- SC NEWS. Modos continuo, estático y oculto. Se excluyó un enlace externo fuera del contrato.
- Cuenta atrás. Configuración futura visible, estado de finalizado con fecha pasada y respaldo local ante una fecha inválida.
- Inscripción. El segundo formulario empieza vacío, se conserva el primero y el servidor local recibe dos envíos individuales con los nombres ficticios esperados. Comprobación simulada de jugador encontrado y jugador inexistente. El formulario se reinicia tras el envío.
- ShowCast Admin. Las 14 pruebas automatizadas existentes pasaron con `node --test --test-isolation=none`. Incluyen lógica de publicación y retirada, caducidad del contenido, SC NEWS y autorización. La web se comprobó con respuestas simuladas de esos servicios.
- JavaScript y archivos de traducciones. Comprobación de sintaxis correcta.

## Pendientes de comprobar

- Integración real entre Admin y Web para los apartados que todavía esperan conexión, incluidos el fondo de portada y las ideas 8 y 12.
- Aforo y carrusel de patrocinadores en la web integrada, y la idea 9 «ShowCast en cifras».
- Brawl Stars, escritura en Google Sheets, clasificaciones con Challonge y Firebase reales. El formulario usa respuestas opacas de Google Apps Script, así que el aviso de éxito confirma el envío desde la web y la revisión local acredita la recepción en el servidor de pruebas.
- Safari en iPhone, gestos en dispositivos físicos y medición de rendimiento. Google Maps queda fuera del servidor aislado.
- Alcance: los resultados corresponden a la copia de la web del commit b57e590. Los cambios web posteriores a ese commit quedan fuera de esta revisión.
