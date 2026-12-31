# Fichas curadas

Un archivo por equipo. Las cifras (atributos, armas) salen del PDF oficial; aquí va lo que un lector automático no sabe hacer bien: cómo se arma el comando, qué armas se excluyen entre sí y qué hace cada regla, **contado con palabras propias**. `mandrakes.json` es el modelo.

`node herramientas/comprobar-fichas.mjs <id>` lo contrasta con el PDF. Tiene que dar 0 errores; cada aviso se corrige o se da por bueno a conciencia.

## Textos

El repositorio es público: **no se copia ninguna frase del PDF**. Se lee la regla, se entiende y se cuenta como se le explicaría a alguien en la mesa.

- Todas las condiciones y cifras que cambian una decisión: distancia, PA, tirada, cuántas veces, hasta cuándo, contra quién, excepciones con efecto real. Sin ambientación, notas de diseño ni ejemplos.
- Entre 1 y 3 frases, casi siempre menos de 260 caracteres (tope 520). Español de España, tono directo.
- Fidelidad antes que estilo: ante la duda, más preciso. Si el PDF trae erratas al final, manda la errata.
- El verificador rechaza cualquier tramo de 9 palabras igual al original. Reescribe la frase entera, no cambies una palabra suelta.
- Vocabulario de la app: «Trabado» y «Oculto» (órdenes), «punto» o «punto de inflexión», «Reposicionarse», «Correr», «Cargar», «Retroceder», «Disparar», «Combatir», «LPA», «PA», «PM», «zona de control», «compañero» (amigo), «enemigo», «blanco». «Agente apostado» es quien aún no se ha activado: se dice «listo».

## Formato

```jsonc
{
  "id": "mandrakes",
  "composicion": {
    "total": 9,              // selecciones, contando al líder y a los obligatorios
    "lideres": 1,
    "cupos": [               // topes compartidos entre varios agentes u opciones
      { "id": "fusion", "nombre": "Armas de fusión", "max": 1, "de": ["tirador/fusion", "servidor"] }
    ],
    "notas": ["Una o dos frases propias que expliquen cómo se arma."]
  },
  "reglas": [ { "nombre": "…", "texto": "…", "efecto": { } } ],
  "gambitos": { "nombre": "…", "opciones": [ { "id": "…", "nombre": "…", "texto": "…", "efecto": { } } ] },
  "agentes": {
    "<id que da el PDF>": {
      "nombre": "…",         // solo si el leído queda raro; en minúsculas salvo la inicial y nombres propios
      "cabeza": "casco", "atributo": "mira",
      "lider": true, "min": 1, "max": 1, "plazas": 1,
      "opciones": [ { "id": "plasma", "nombre": "Pistola de plasma y espada sierra", "armas": ["pistola-de-plasma-normal", "pistola-de-plasma-sobrecarga", "espada-sierra"], "max": 1 } ],
      "habilidades": [ { "nombre": "…", "texto": "…", "efecto": { } } ],
      "acciones": [ { "nombre": "…", "pa": 1, "texto": "…" } ]
    }
  },
  "ardides": [ { "id": "nombre-en-minusculas", "nombre": "…", "fase": "estrategia", "pm": 1, "texto": "…", "efecto": { } } ],
  "equipo": [ { "id": "…", "nombre": "…", "texto": "…", "usos": 2, "armas": [ ], "efecto": { } } ],
  "omitir": [], "correcciones": [], "dudas": []
}
```

**Composición**

- `total` es la suma de plazas del comando completo. «1 X y 8 de la lista» son 9.
- `relevo`: ids que pasan a ser el líder si van en el comando. Quien lo dirigía sigue siendo obligatorio al elegir, pero pierde el mando en la batalla.
- `min`: obligatorios. «1 dron» fijo es `min: 1, max: 1`; «2 trepatumbas» es `min: 2, max: 2`.
- `max`: 1 salvo los que se pueden repetir; para esos, los que quepan. Fichas que solo aparecen durante la batalla (mutaciones): `max: 0`.
- `plazas`: 2 si «cuenta como dos selecciones», 0.5 si dos cuentan como una (con `min`/`max` coherentes).
- `requiere`: id del agente sin el que este no puede ir («solo si también incluye un…»).
- `desarmado: true`: la ficha del PDF no trae ninguna arma. Si las trae y no se han leído, van en `armas` del agente con el mismo formato que el resto, y se explica en `correcciones`.
- Si el líder se elige de una lista, todas esas fichas llevan `lider: true` y `lideres` es 1.
- «No puedes elegir más de tres de estos» es un cupo. Límites por arma: `max` en la opción, o un cupo con `de: ["agente/opcion"]`.

**Opciones de armas**: si la ficha trae más armas de las que se pueden llevar a la vez, cada combinación legal es una opción con todas sus armas (incluidas las fijas, como los puños). «Una de cada categoría» se despliega en todas las combinaciones. Un arma con varios perfiles mete todos sus perfiles. Si la ficha trae solo un equipo posible, no hay `opciones`. Si el PDF lista «TIRADOR con lanzallamas» y «TIRADOR con rifle de fusión» como entradas distintas de las que solo cabe una de cada, son opciones con `max: 1` y el agente lleva `max` igual al número de entradas.

**Acciones**: `como` si cuenta como una básica (`disparar`, `combatir`, `reposicionarse`, `correr`, `cargar`, `retroceder`, `recoger`, `mision`), `veces` por activación si es más de 1, `vecesPorPunto` si está limitada por punto, `cercaDeEnemigo: true` si se puede hacer con un enemigo encima. Muchas fichas dicen que no se puede con un enemigo encima: eso ya lo aplica la app, basta con mencionarlo si cabe.

**Gambitos**: solo si el equipo elige, en cada fase de estrategia y gratis, una de varias opciones que afectan a todo el comando.

**Efecto** (opcional): automatiza bonificaciones simples de dados. Úsalo solo si la regla encaja exactamente; si no, basta el texto.

- `en`: `disparar`, `combatir` (incluye contraatacar) o `defender` (al recibir disparos).
- `reglas`: reglas de arma que se ganan, con su nombre: Equilibrada (repetir un dado), Incesante (repetir los de un mismo resultado), Implacable (repetir los que quieras), Certera N, Letal N+, Severa, Desgarradora, Castigadora, Brutal, Choque, Aturdidora, Saturación, Silenciosa, Penetración N, Críticos de penetración N, Devastadora N, Área N", Ráfaga N", Alcance N".
- `ataques`: dados de ataque de más (con `tope` si pueden pasar de 4). `dano: [1, 1]`: suma al daño normal y al crítico. `repetirDefensa`: dados de defensa que se repiten. `aguante`: daño que se resta al primer golpe normal de 3 o más, o a todos si lleva `"cada": true` (y a partir de 4 con `"umbral": 4`). `impactar: 1`: mejora el Impactar en 1. Al defender, `salv: 3` (Salvación 3+ si la suya es peor) y `cobertura: "extra"` (con cobertura, guarda un éxito más o hace uno crítico).
- `arma`: expresión regular sobre el nombre del arma (sin tildes, en minúsculas). `tipo`: `distancia` o `cuerpo`.
- `condicion`: frase breve que la persona verá junto al interruptor («Blanco a 3\" o menos»). **Ponla siempre que el efecto no valga para todos los ataques del equipo.** Sin ella, se aplica solo.

**Dos veces la misma acción** (`doble`, en una regla del equipo o en la habilidad de un agente): permite Combatir o Disparar dos veces en la activación.

```jsonc
{ "nombre": "Astartes", "texto": "…", "reacciona": true, "doble": { "combatir": true, "disparar": { "arma": "bolter" } } }
```

- `disparar` admite expresiones sobre el nombre del arma seguido de sus reglas entre corchetes, **sin tildes y en minúsculas**: `arma` (al menos una de las dos), `ambas`, `una` (exactamente una), `distintas` (no se repite: `"psiquica"`), `paExtra` (si las dos lo cumplen, la segunda cuesta 1 PA más) y `sinMover: true`. `{}` es sin condiciones.
- `reacciona: true`: puede reaccionar con cualquier orden.
- `claves`: en reglas de equipo, limita `doble` y `reacciona` a quien tenga alguna de esas claves; `["!GROT"]` es «todos menos los GROT».
- Si solo pasa en una situación pasajera (una ficha, un ardid, estar cerca de alguien), no lleva `doble`: basta el texto.

**Otros datos de una regla o habilidad**: `mueve: { "mas": 1, "en": ["reposicionarse"] }` (también en ardides y gambitos), `control: 1` (cuenta con 1 LPA más al controlar marcadores), `armas: [ … ]` (armas que da la regla a quien la tiene; con `"limite": { "grupo": "…", "porPunto": 1, "porBatalla": 1 }` si el comando entero las comparte) y `veneno: "1D3"` en la regla Veneno.

`activaciones: { "veces": 2, "pa": 3, "mov": 12 }`: se activa dos veces por punto, con 3 PA como mucho en cada una, 12" en total y sin pasar de su LPA entre las dos. `cuesta: { "retroceder": 1 }`: PA de acciones básicas que no cuestan lo normal. `veta: ["correr"]`: acciones básicas que no tiene. `salvMas: 1` en un efecto de defensa mejora la Salvación en 1.

**Condiciones que la app comprueba sola**, si se escriben así: «Blanco a N" o menos», «Blanco a más de N"», «No se ha movido en esta activación, o está reaccionando», «No ha Cargado, Retrocedido ni se ha Reposicionado», «Ha Cargado en esta activación», «El blanco ya está herido», «El blanco sigue listo», «El blanco ya se ha activado», «El blanco tiene cobertura», «El arma tiene Área o Ráfaga», «Combate, no contraataca». Las demás salen apagadas y las marca quien juega.

**Varios efectos**: si una regla mejora disparo y combate, o dos cosas distintas, usa `"efectos": [ {…}, {…} ]` en lugar de `efecto`.

**Ventajas que llegan con los puntos**: `desde: 3` en una regla o habilidad la hace valer a partir de ese punto de inflexión (sus `efecto`, `doble`, `reacciona` y `lpa`). `lpa: 1` cambia la LPA de la ficha.

**Armas de equipo restringidas**: `claves` en el objeto limita quién recibe sus `armas`, igual que en las reglas (`["!GARRAPATO"]`).

**Mínimos por grupo**: un cupo admite `min` («al menos un hechicero»).

**Reserva** (`reserva`, al nivel del equipo): agentes que empiezan fuera de la mesa y entran al activarse. La app los deja fuera, controla cuántos entran y la IA los trae por un sitio que la regla admita. El detalle de dónde pueden entrar va en el texto de la regla.

```jsonc
"reserva": { "nombre": "En reserva", "enMesa": 2, "de": ["ids que pueden esperar fuera"], "obligatoria": true, "porPunto": 2, "alFinal": true, "pa": 1, "como": "reposicionarse", "entrada": "zona" }
```

`enMesa`: mínimo desplegado de forma normal. `obligatoria`: todos los que pasen de ahí esperan fuera. `porPunto`: cuántos entran por punto. `alFinal`: solo cuando no queda nadie listo en la mesa. `pa` y `como`: lo que cuesta entrar y la acción por la que cuenta (0 y nada si es gratis). `entrada`: `zona` (zona de descenso propia) o `borde`. `tercio: true`: el tope es un tercio del comando, redondeando al alza, y sustituye a `enMesa`. `desde: 2`: antes de ese punto se les puede activar, pero no entrar; `marca: { "tipo", "nombre" }` es el marcador que dejan entonces. `tope: { "pa", "mov" }`: límites de la activación en la que entran.

**Atributos por arma**: si un escudo cambia la Salvación, la opción lleva `"atributos": { "salv": 3 }` (también `mov`, `heridas` y `peana`).

**Transformaciones**: quien puede convertirse durante la batalla en una ficha de `max: 0` lleva `"transforma": true`.

**Imagen**: `cabeza` es una de casco, mascara, yelmo, capucha, bestia, cresta, automata, enjambre. `atributo` es el oficio que se ve en su medallón: mando, medico, bomba, mira, fuego, ojo, voz, estandarte, hoja, arcano, escudo, garra, engranaje, fusil. Elige lo que mejor lo distinga de sus compañeros.

**Reglas de arma propias** (las que llevan asterisco o número pequeño): se explican en `reglas` con el nombre de la regla.

## Reglas, acciones, ardides y objetos que hacen algo solos

Todo lo que sigue vale igual para las reglas del equipo, las habilidades y las acciones únicas de cada agente. Un ardid o un objeto sin más datos que su texto se explica y cobra su coste, pero nada más. Lo que la app hace con él se escribe en estos campos. `node herramientas/comprobar-fichas.mjs <id>` rechaza cualquier clave, condición, marcador o ficha que no exista.

**Lo que cambia mientras vale** (también en reglas, gambitos y habilidades): `efecto`/`efectos`, `mueve`, `mov` (pulgadas en el atributo), `lpa`, `doble`, `cuesta`, `rebaja: { "retroceder": 1 }` (PA de menos; `segundo-combatir` si es la segunda vez la que sale gratis), `rasgos` (excepciones a las reglas de siempre: `ignora-lpa`, `cargar-oculto`, `intocable`, `sin-ofuscar`… la lista es `Rasgo` en `src/tipos.ts`), `aura` (lo que sufren los enemigos cercanos) y `claves` para limitar a quién. `"#id"` es una ficha concreta y `"lider"`, quien dirige.

**Condiciones** (`si`): lista de condiciones que comprueba la app. Se cumplen todas; `|` separa alternativas y `!` niega. `rival-` pregunta por el contrario.

```jsonc
"si": ["trabado", "cerca:2", "rival-herido", "desde:2", "territorio|objetivo"]
```

Las que existen están en `src/motor/requisitos.ts`. En mesa física, las que dependen de medir se dejan a los jugadores.

**Efectos de dados** además de los de arriba: `mejora` (convierte dados propios: `dos-fallos`, `fallo`, `normal`, `paso`…), `repite`, `repiteIguales`, `fijo`, `valeDe`, `critDef`, `mitad`, `anula`, `resiste`, `primerGolpe`, `lucha` (cambia el orden de un combate) y `rival` (lo que le pasa al arma o a los dados del contrario: `sinRepetir`, `perfora`, `quita`, `impactar`, `falla`…).

**Cuándo se usa** (`uso`, y `usos2` si hay más momentos):

```jsonc
"uso": {
  "en": "baja",                                  // cuándo se ofrece
  "quien": ["mutante"],                          // quién lo usa
  "si": ["cerca:2"],
  "elige": { "que": "enemigo", "rango": 2, "ve": true },
  "haz": [ { "a": "elegido", "dano": "1D3" } ]
}
```

- `en`: `accion` (en una acción de la ficha: gasta sus PA), `gambito`, `turno` (sin nadie activo), `activacion`; dentro de un ataque, `antes` (de los dados), `guarda` (antes de la defensa), `tirada`, `dano` y `critico`; y cuando ocurre algo: `baja`, `mata`, `fin`, `fin-rival`, `activa`, `activa-rival`, `carga-rival`, `mueve-rival`, `retrocede-rival`, `mision-rival`, `combatio`, `combatio-rival`, `atacado`, `hiere`, `iniciativa`, `preparacion`, `revela`, `empieza`, `cierre`, `retirada`, `reaccion`, `cargo` (al acabar su Carga), `ataco` (tras cada ataque suyo), `baja-amigo`, `carga-amigo`, `salvado` y `pisa` (alguien se acerca a un marcador: `haz` empieza por `{ "quita": "tipo" }`).
- `haz`: pasos en orden. `tira` corta los siguientes si falla. `a` dice a quién: `yo` (por defecto), `rival`, `elegido`, `cerca` (con `radio`) o `amigos`.
- `libre` da una acción gratis y `tanda` se la da a varios agentes, uno tras otro.
- `dura`: `dueno` (hasta que quien lo usa vuelva a activarse, caiga o lo repita), `ataque` (hasta su próximo ataque), `ahora`, `propia` (hasta su próxima activación), `activacion`, `punto` o `partida`. En un ataque, si no se dice, solo esa secuencia.
- `veces`: `{ "punto": 1 }`, `{ "batalla": 1 }`, por agente o por activación. Con `"exito": true` solo cuenta si sale bien.
- `fijo: true` si no hay nada que decidir. En un ardid de estrategia, los momentos que no son `gambito` actúan solos una vez pagado y no vuelven a costar.
- `nota`: recordatorio para lo que la app no resuelve. **No lo uses para ocultar un hueco**: apúntalo también en `dudas`.

**Efectos sobre otros**: `{ "a": "elegido", "pone": true }` pone la propia regla sobre el elegido. Si es de los tuyos, recibe sus `efectos`, `rasgos`, `mov`…; si es un enemigo, lo que haya en `sufre`. Para marcar a un enemigo y que lo aprovechen todos, `"todos": true` en el uso y `"si": ["rival-efecto:a:<agente>/<accion>"]` en el efecto. El identificador de una regla es `equipo/<nombre>` y el de una habilidad o acción, `<agente>/<nombre>`, en minúsculas y con guiones.

**Alrededor**: `cerca: { "radio": 3, "yo": true, "claves": […], "da": { … } }` beneficia a los tuyos cercanos (o a quien esté junto a un marcador, con `marca`), y `aura: { "radio": 3, "sufre": { … } }` estorba a los enemigos.

**Lo que vale siempre** aunque el resto haya que usarlo va en `base`. `salva` evita una baja (`propio`, `radio`, `cansa`, `batalla`, `ficha`) y `grupo` obliga a activar después a otro como él.

**Puntos del equipo** (fe, comunión, demolición…): se declaran en `contadores` y se ganan con `{ "puntos": { "id": "fe", "n": "1D3" } }`. Un uso los gasta con `"cuesta": { "id": "fe", "n": 1 }`.

**Marcadores**: `marca: { "tipo", "nombre", "radio", "dura", "cuantos" }`, y en `elige`, `zona` dice dónde pueden ir. `reserva.marcas` deja entrar en la mesa junto a ellos.

**Otros**: `gratis: { "ardid": ["…"] }` en un objeto deja a 0 PM ese ardid. `fichas` y `marcas`, al nivel del equipo, declaran las fichas y marcadores propios que se ponen a mano o con sus reglas.

Los Kasrkin y los Marines de Plaga no tienen ficha aquí: lo suyo está en `herramientas/usos-base.json` y se aplica con `node herramientas/generar-equipos.mjs`.
