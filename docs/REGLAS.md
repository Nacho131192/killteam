# Reglas: de dónde salen y cómo están comprobadas

Las reglas se explican aquí con palabras propias. Los documentos oficiales no están en el repositorio.

## Fuentes

| Fuente | Estado |
| --- | --- |
| Manual físico de la caja (20 fotos) | Leídas las páginas 18 a 34 y 36 a 38. **Manda sobre todo lo demás.** Las comprueba `pruebas/manual.test.ts` |
| Reglamento abreviado oficial en español (PDF) | Leído entero y contrastado con el motor. Es la fuente de los ajustes de abajo |
| PDF de cada equipo | Cifras y textos contrastados de forma automática con `npm run probar-pdf` |

Orden de prioridad: manual físico, después los PDF. Donde el manual calla, se sigue el PDF.

## Contraste con el manual físico

El propio manual avisa en la página 18 de que esa sección es una versión simplificada para aprender. Por eso, que omita una regla (órdenes, cobertura, reglas de arma) no la quita del juego: solo se cambia lo que dice de otra manera.

### Estaba mal y se ha corregido

| Página | Qué dice el manual | Antes |
| --- | --- | --- |
| 19 y 26 | Pistola de plasma del Capitán: daño 4/6 y, en sobrecarga, 5/6 | 3/5 y 4/5, como en el PDF |
| 34 | Rifle bólter del Sargento intercesor: impacta a 2+ | 3+, como en el PDF |
| 23 | Pistola de plasma del Campeón de Plaga: daño 4/6 | 3/5, como en el PDF |
| 24 | Arma cuerpo a cuerpo del Campeón de Plaga: daño 4/6 | 4/5, como en el PDF |
| 34 | Controla un objetivo quien tiene más miniaturas disputándolo | Decidía la suma de LPA. Ahora solo desempata |

Las batallas empezadas antes de la versión 3.2 conservan las fichas y la regla de control con que se crearon.

### Estaba bien

- **Disparar:** 3 dados de defensa, 6 como crítico, y un crítico solo lo paran otro crítico o dos normales (páginas 22, 23, 27 y 28).
- **Combatir:** 5 dados por bando en el ejemplo y daño según normal o crítico (página 24).
- **Mover:** reposicionarse hasta el Movimiento y una sola vez, correr 3", rodear los muros y medir desde la peana (páginas 32 y 33).
- **Zona de control** de 1", y cargar o retroceder como únicas formas de entrar o salir (páginas 33 y 38).
- **Cargar:** Movimiento +2", sin Reposicionarse ni Correr en la misma activación (página 38).
- **Llevar un objetivo:** lo controla quien lo lleva, nadie se lo disputa y lo suelta al caer (página 34).
- **Dos Combatir o dos Disparar** por activación para los Ángeles que las fichas señalan (páginas 26 y 34).
- **El resto de cifras** de las fichas que se ven: Capitán, Sargento intercesor, Combatiente intercesor de asalto, Tirador intercesor pesado y Tirador pesado de Plaga.

### Pendiente de verificar

- **Páginas que no llegaron:** la 35 (segundo escenario de entrenamiento), la 39 (cómo se resuelve un combate) y la 55 (reglas de arma).
- **Empate a miniaturas** en un objetivo: el manual no lo resuelve. Decide la LPA, como en el PDF, y así siguen valiendo los iconos y estandartes.
- **Otras pistolas de plasma:** el manual solo enseña la del Capitán y la del Campeón, esta sin su sobrecarga. Las demás siguen el PDF.
- **Rifle bólter del Sargento:** la cifra se lee pequeña en la foto. Parece 2+; conviene mirarla en el papel.
- **Los refuerzos y la activación doble** de las páginas 31 y 37 son de esos escenarios de práctica, que la app no incluye.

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
