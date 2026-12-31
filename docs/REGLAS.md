# Reglas: de dónde salen y cómo están comprobadas

Las reglas se explican aquí con palabras propias. Los documentos oficiales no están en el repositorio.

## Fuentes

| Fuente | Estado |
| --- | --- |
| Fotografía del manual físico | **No recibida.** El encargo de la versión 3.0 la citaba como prioritaria, pero no llegó ninguna imagen. **Nada de esta página está verificado por foto.** |
| Reglamento abreviado oficial en español (PDF) | Leído entero y contrastado con el motor. Es la fuente de los ajustes de abajo |
| PDF de cada equipo | Cifras y textos contrastados de forma automática con `npm run probar-pdf` |

Si la foto dice algo distinto, manda la foto: se cambia el motor, se añade una prueba en `pruebas/reglas.test.ts` y se marca aquí.

## Lo que ha cambiado en la versión 3.0

| Regla | Antes | Ahora |
| --- | --- | --- |
| Zona de control | Bastaba con estar a 1" | Además hay que verse: un muro entre los dos la corta |
| Armas pesadas | Se podía mover después de disparar | Tras disparar no se mueve, salvo con la acción que el arma permita |
| Área | Alcanzaba a cualquiera cerca del blanco | Solo a quien ve el blanco primario, y también a quien dispara si está dentro |
| Devastadora con distancia | Alcanzaba a través de los muros | Solo a quien ve el blanco |
| Cargar | Se podía cruzar la zona de control de un enemigo y acabar lejos de él | Hay que acabar junto a ese enemigo, salvo que ya tenga encima a uno de los tuyos |
| Cambios de LPA | Se sumaban sin límite | La suma de todos nunca pasa de +1 ni baja de −1 |
| Posición oculta | Valía en cada disparo | Solo en el primero |

## Comprobado con el reglamento en PDF

Se leyó junto al motor, apartado por apartado, y coincide con él:

- **Ritmo de la batalla:** secuencia de fases, iniciativa y empates, y PM por punto.
- **Órdenes y acciones:** coste en PA, qué acciones no se pueden repetir ni combinar, y reacciones con su movimiento de 2" como mucho.
- **Disparo:** cobertura y sus distancias de 1" y 2", ofuscación, críticos, unos y bloqueos.
- **Combate:** golpear y bloquear, con críticos y normales.
- **Heridas:** agente lesionado e incapacitado.
- **Reglas de arma:** las del reglamento abreviado.

## Sin comprobar

- **Con la fotografía:** todo, por lo dicho arriba.
- **Misiones y mapas:** son originales de esta app, no los del mazo oficial.
- **Umbrales de la operación de bajas:** se calculan como tamaño inicial del comando rival × grado ÷ 5, redondeado. Contrástalos con tu mazo.
- **Reglas de equipo que siguen a mano:** la app las muestra resumidas y las aplica quien juega. Qué falta en cada equipo está en `dudas`, en `herramientas/equipos/<id>.json`.

## Cómo se comprueban

| Orden | Qué vigila |
| --- | --- |
| `npm test` | El motor, incluida la revisión de la versión 3.0 en `pruebas/reglas.test.ts` |
| `npm run equipos` | Los 50 equipos en batallas completas, con todas sus reglas |
| `npm run probar-pdf` | Cada cifra y cada texto contra los PDF que tengas |
| `npm run estres` | Que ninguna batalla se bloquee ni llegue a un estado imposible |
