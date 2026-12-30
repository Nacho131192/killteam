# Hierro y Ceniza

Mesa de guerra digital, en español, para jugar escaramuzas de miniaturas de principio a fin: comandos, despliegue, órdenes, dados, combate, puntuación y registro. Funciona en móvil, tableta y ordenador, sin cuenta y sin conexión tras la primera visita.

Proyecto personal **no oficial**. No está afiliado a Games Workshop ni cuenta con su respaldo. Kill Team, Warhammer 40,000 y los nombres de equipos y agentes son marcas de Games Workshop y se citan solo como referencia. El nombre, los emblemas, los retratos, las texturas, los sonidos, las misiones y los mapas de esta app son originales, y las reglas se resumen con palabras propias.

## Qué incluye

- **Dos equipos integrados** con reglas automatizadas: Kasrkin y Marines de Plaga.
- **Catálogo de 50 equipos** con enlace al PDF oficial gratuito de cada uno.
- **Importador de PDF** que se ejecuta en tu navegador: lee fichas, armas, ardides, equipo y retratos. Nada se envía a ningún servidor.
- **Tablero 3D de 30 × 22 pulgadas** con cámara libre, sombras, proyectiles e impactos, y una vista plana para equipos modestos. También hay un modo para mesa física.
- **Vectores y áreas**: zona alcanzable según perfil, heridas y terreno; vector con coste real; zonas de control y amenaza de carga; campo de tiro, líneas cortadas y radios de Área y Ráfaga antes de disparar.
- **Partida para dos en línea** con salas de seis letras, permisos por bando, resolución de choques y reconexión. Sin servidor, paquetes de turno firmados para enviar por chat.
- **Asistentes de disparo y combate** con repeticiones, reglas de arma, defensa óptima, Área y Ráfaga. Puedes tirar en pantalla o anotar tus dados.
- **Deshacer**, guardado automático, copias archivadas y exportación e importación en JSON.
- **Tutorial interactivo** con una batalla de prueba.
- **Sonido sintetizado** con volumen, silencio y ambiente opcional.

## Usarlo en local

```
npm install
npm run dev
```

| Orden | Para qué |
| --- | --- |
| `npm test` | Pruebas del motor de reglas |
| `npm run probar-pdf` | Contrasta el importador con los PDF que tengas en `pdf-oficiales/equipos/` |
| `npm run build` | Compila la web en `dist/` |
| `node herramientas/forjar-texturas.mjs` | Regenera las texturas |

## Publicación

Cada `git push` a `main` prueba, compila y actualiza la rama `gh-pages`. En **Settings → Pages** la fuente debe ser *Deploy from a branch*, rama `gh-pages`, carpeta `/ (root)`. La web queda en <https://nacho131192.github.io/killteam/>.

## Dónde está cada cosa

| Ruta | Contenido |
| --- | --- |
| `src/data/equipos/*.json` | Equipos integrados. Añade un archivo con el mismo formato y aparecerá solo |
| `src/data/catalogo.json` | Los 50 equipos y sus enlaces |
| `src/data/temas.json` | Colores y escudo de cada familia |
| `src/data/reglas.json` | Compendio de reglas, acciones y reglas de arma |
| `src/data/misiones.json` | Operaciones, mapas y tipos de terreno |
| `src/data/equipo-universal.json` | Equipo común a todos |
| `src/data/sonidos.json` | Qué suena en cada suceso. Admite archivos propios |
| `src/tipos.ts` | Formato documentado de equipos y agentes |
| `src/motor/` | Reglas del juego, sin interfaz y con pruebas |
| `src/motor/proyecciones.ts` | Vectores, áreas y plantillas, sin saber cómo se pintan |
| `src/tablero/` | Vista 3D (three.js) y vista plana (SVG) |
| `src/red/` | Transporte, sincronización y paquetes de turno |
| `src/data/conexion.json` | Servidor de las salas |
| `supabase/migraciones/` | Tabla y funciones de las salas |
| `src/importador/` | Lectura de los PDF |

Los retratos importados y los equipos leídos de un PDF viven en el almacenamiento de tu navegador. La carpeta `pdf-oficiales/` está excluida del repositorio: no subas esos documentos ni equipos exportados que contengan sus textos.

## Partida en línea

Las salas usan una sola tabla de Supabase, `hyc_salas`, cerrada a accesos directos. Solo se llega a ella con seis funciones (`hyc_crear`, `hyc_mirar`, `hyc_unirse`, `hyc_leer`, `hyc_guardar`, `hyc_cerrar`) que exigen el código y el testigo secreto de cada jugador. Cada escritura indica la versión en que se basó; si el rival escribió antes, se adopta su estado y se vuelven a aplicar las jugadas pendientes que sigan siendo válidas. Las salas caducan a los 14 días y hay un tope de 200.

Para usar otro proyecto, aplica `supabase/migraciones/001_salas.sql` y cambia `src/data/conexion.json`. Los equipos importados viajan sin sus textos: solo cifras, nombres y reglas de arma.

## Límites conocidos

- El modo en línea confía en ambos jugadores: los dados se tiran en cada dispositivo y el estado compartido incluye las elecciones secretas, aunque la interfaz no las muestra.
- Los lanzallamas usan la regla Ráfaga, medida desde el blanco. La franja que se dibuja hasta él es una ayuda visual, no una plantilla de juego.

- La visión del tablero es cenital y orientativa. Antes de cada tirada puedes corregir cobertura, ofuscación y modificadores.
- En los equipos importados los ardides y habilidades se muestran como texto; sus efectos se activan a mano desde el asistente de tiradas.
- Los umbrales de la operación de bajas se calculan como el tamaño inicial del comando rival × grado ÷ 5, redondeado. Contrástalos con tu mazo de misiones.
