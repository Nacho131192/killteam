// Genera los JSON de equipos integrados. Editar aquí (o el JSON) y ejecutar: node herramientas/generar-equipos.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const id = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const d = (nombre, ataques, impactar, dano, ...reglas) => ({ id: id(nombre), nombre, tipo: 'distancia', ataques, impactar, dano, reglas })
const c = (nombre, ataques, impactar, dano, ...reglas) => ({ id: id(nombre), nombre, tipo: 'cuerpo', ataques, impactar, dano, reglas })
const h = (nombre, texto, efecto) => ({ nombre, texto, ...(efecto ? { efecto } : {}) })

/* ───────────── KASRKIN ───────────── */
const rifle = d('Rifle láser potenciado', 4, 3, [3, 4])
const culata = c('Culata', 3, 4, [2, 3])
const k = (nombre, cabeza, atributo, armas, extra = {}) => ({
  id: id(nombre), nombre, lpa: 2, mov: 6, salv: 4, heridas: 8, peana: 28, cabeza, atributo,
  palabras: ['Kasrkin', 'Imperium', 'Astra Militarum'], armas, habilidades: [], acciones: [], max: 1, ...extra,
})
const tirador = (sufijo, atributo, ...armas) => k(`Tirador (${sufijo})`, 'casco', atributo, [...armas, culata], { cupo: 'especialistas' })

const kasrkin = {
  id: 'kasrkin', nombre: 'Kasrkin', familia: 'leal', emblema: 'torre', origen: 'integrado', actualizado: '29/04/2026',
  arquetipos: ['Seguridad', 'Buscar y destruir'],
  composicion: {
    total: 10, lideres: 1,
    cupos: [{ id: 'especialistas', nombre: 'Tiradores y francotirador', max: 4 }],
    notas: ['1 sargento y 9 agentes más.', 'Solo el Soldado puede repetirse.', 'Como mucho 4 entre tiradores y francotirador.'],
  },
  reglas: [
    { ...h('Fuego rápido', 'Si un agente no se mueve en su activación, puede Disparar dos veces. En ambas debe usar pistola bólter, pistola láser potenciada o rifle láser potenciado.'), doble: { disparar: { ambas: '^(pistola bolter|pistola laser potenciada|rifle laser potenciado)', sinMover: true } } },
    h('Armas potenciadas', 'Son todas las armas a distancia que llevan «potenciado» o «potenciada» en el nombre. Varias reglas del equipo dependen de ello.'),
  ],
  gambitos: {
    nombre: 'Habilidad con armas',
    opciones: [
      { id: 'acribilladlos', nombre: 'Acribilladlos', texto: 'Todas las armas a distancia del comando ganan Severa.', efecto: { en: 'disparar', tipo: 'distancia', reglas: ['Severa'] } },
      { id: 'golpead-deprisa', nombre: 'Golpead deprisa', texto: '+1" de Movimiento al Reposicionarse.' },
      { id: 'frios-como-el-hielo', nombre: 'Fríos como el hielo', texto: 'En cada secuencia, el primer dado que inflija Daño normal de 3 o más hace 1 menos.', efecto: { en: 'defender', aguante: 1 } },
      { id: 'por-cadia', nombre: '¡Por Cadia!', texto: '+1 Ataque en cuerpo a cuerpo (tope 4). Al combatir, el primer golpe de la secuencia hace 1 de daño extra.', efecto: { en: 'combatir', tipo: 'cuerpo', ataques: 1 } },
    ],
  },
  agentes: [
    k('Sargento', 'casco', 'mando', [
      d('Pistola bólter', 4, 3, [3, 4], 'Alcance 8"'),
      d('Pistola de plasma (normal)', 4, 3, [3, 5], 'Alcance 8"', 'Penetración 1'),
      d('Pistola de plasma (sobrecarga)', 4, 3, [4, 5], 'Alcance 8"', 'Letal 5+', 'Penetración 1', 'Sobrecalentamiento'),
      d('Pistola láser potenciada', 4, 3, [3, 4], 'Alcance 8"'),
      rifle,
      c('Espada sierra', 4, 3, [4, 5]),
      c('Culata', 3, 3, [2, 3]),
      c('Arma de energía', 4, 3, [4, 6], 'Letal 5+'),
    ], {
      lider: true, lpa: 3, heridas: 9,
      opciones: [
        { id: 'bolter', nombre: 'Pistola bólter y arma de energía', armas: ['pistola-bolter', 'arma-de-energia'] },
        { id: 'rifle', nombre: 'Rifle láser potenciado y culata', armas: ['rifle-laser-potenciado', 'culata'] },
        { id: 'laser', nombre: 'Pistola láser potenciada y arma de energía', armas: ['pistola-laser-potenciada', 'arma-de-energia'] },
        { id: 'plasma', nombre: 'Pistola de plasma y espada sierra', armas: ['pistola-de-plasma-normal', 'pistola-de-plasma-sobrecarga', 'espada-sierra'] },
      ],
      habilidades: [h('Liderazgo veterano', 'Mientras esté en mesa, al usar Habilidad con armas eliges dos opciones distintas en lugar de una.')],
      acciones: [{ nombre: 'Orden táctica', pa: 0, texto: 'Un agente amigo recibe además otra Habilidad con armas que no tenga, hasta la próxima preparación. O bien recolocas tu marcador de Barrer área.' }],
    }),
    k('Médico de combate', 'casco', 'medico', [rifle, culata], {
      habilidades: [h('¡Sanitario!', 'Una vez por punto de inflexión: si un compañero visible a 3" o menos fuera a caer, y ninguno de los dos tiene enemigos en su zona de control, sobrevive con 1 herida. Después puede Correr gratis hasta quedar junto al médico. Ambos pierden 1 LPA hasta acabar su próxima activación.')],
      acciones: [{ nombre: 'Botiquín', pa: 0, texto: 'Un compañero en zona de control recupera 2D3 heridas, salvo que ya se le aplicara ¡Sanitario! en este punto de inflexión.' }],
    }),
    k('Soldado de demoliciones', 'casco', 'bomba', [d('Pistola láser potenciada', 4, 3, [3, 4], 'Alcance 8"'), culata], {
      habilidades: [
        h('Mina de fusión', 'Lleva un marcador de mina. Al colocarlo puede Correr gratis. No puede dejarlo en zona de control enemiga.'),
        h('Mina de proximidad', 'El primer otro agente que tenga la mina en su zona de control sufre 2D6+3 de daño y termina su acción; la mina se retira.'),
        h('Blindaje antiexplosiones', 'Contra armas con Área o Ráfaga (excepto perfiles de barrido) repite un dado de defensa. Ignora la Devastadora con distancia si no es el blanco.', { en: 'defender', repetirDefensa: 1, condicion: 'El arma tiene Área o Ráfaga (no barrido)' }),
      ],
    }),
    tirador('lanzallamas', 'fuego', d('Lanzallamas', 4, 2, [3, 3], 'Alcance 8"', 'Ráfaga 2"', 'Saturación')),
    tirador('lanzagranadas', 'bomba', d('Lanzagranadas (frag)', 4, 3, [2, 4], 'Área 2"'), d('Lanzagranadas (perforante)', 4, 3, [4, 5], 'Penetración 1')),
    tirador('fusil repetidor', 'fusil', d('Fusil repetidor potenciado (concentrado)', 5, 3, [3, 4], 'Críticos de penetración 1'), d('Fusil repetidor potenciado (barrido)', 4, 3, [3, 4], 'Críticos de penetración 1', 'Ráfaga 1"')),
    tirador('rifle de fusión', 'fuego', d('Rifle de fusión', 4, 3, [6, 3], 'Alcance 6"', 'Devastadora 4', 'Penetración 2')),
    tirador('rifle de plasma', 'fusil', d('Rifle de plasma (normal)', 4, 3, [4, 6], 'Penetración 1'), d('Rifle de plasma (sobrecargado)', 4, 3, [5, 6], 'Letal 5+', 'Penetración 1', 'Sobrecalentamiento')),
    k('Soldado de reconocimiento', 'casco', 'ojo', [rifle, culata], {
      habilidades: [h('Reconocer zona', 'Si es el agente elegido para Reubicarse, ese ardid te cuesta 0 PM.')],
      acciones: [{ nombre: 'Escaneo auspex', pa: 1, texto: 'Hasta su próxima activación, los enemigos a 8" o menos quedan escaneados: tus agentes nunca los consideran ofuscados.' }],
    }),
    k('Francotirador', 'capucha', 'mira', [
      d('Rifle de francotirador potenciado (oculto)', 4, 2, [3, 3], 'Devastadora 3', 'Pesada', 'Silenciosa', 'Limitada 1'),
      d('Rifle de francotirador potenciado (móvil)', 4, 3, [3, 4]),
      d('Rifle de francotirador potenciado (inmóvil)', 4, 2, [3, 3], 'Devastadora 3', 'Pesada'),
      culata,
    ], {
      cupo: 'especialistas',
      habilidades: [
        h('Capa de camuflaje', 'Quien le dispare no aplica Saturación. Si tiene salvación por cobertura, guarda una más o convierte una en crítica (no se acumula con terreno aventajado).'),
        h('Posición oculta', 'El perfil oculto solo sirve en su primer disparo de la batalla.'),
      ],
    }),
    k('Soldado', 'mascara', 'fusil', [rifle, culata], {
      max: 9,
      habilidades: [h('Equipo adaptable', 'Una vez por punto de inflexión un Soldado puede lanzar una granada de humo, y otra vez una aturdidora, sin gastar las del equipo universal.')],
    }),
    k('Vocosoldado', 'casco', 'voz', [rifle, culata], {
      acciones: [{ nombre: 'Comunicaciones de batalla', pa: 1, veces: 2, texto: 'Otro agente amigo gana +1 LPA (tope 3) hasta el final de su próxima activación. Puede hacerlo dos veces por activación.' }],
    }),
  ],
  ardides: [
    { id: 'pauta-de-eliminacion', nombre: 'Pauta de eliminación', fase: 'estrategia', pm: 1, texto: 'Las armas potenciadas ganan Críticos de penetración 1 (el fusil repetidor, Penetración 1) contra blancos sin salvación por cobertura o escaneados.', efecto: { en: 'disparar', arma: 'potenciad', reglas: ['Críticos de penetración 1'], condicion: 'Blanco sin cobertura o escaneado' } },
    { id: 'pelear-a-cubierto', nombre: 'Pelear a cubierto', fase: 'estrategia', pm: 1, texto: 'Cuando disparen a un Kasrkin a cubierto, repite uno de sus dados de defensa.', efecto: { en: 'defender', repetirDefensa: 1, condicion: 'El blanco está a cubierto' } },
    { id: 'barrer-area', nombre: 'Barrer área', fase: 'estrategia', pm: 1, texto: 'Coloca tu marcador. Si tirador y blanco están a 5" o menos de él en horizontal, el arma gana Incesante. Dura hasta la próxima preparación.', efecto: { en: 'disparar', reglas: ['Incesante'], condicion: 'Ambos a 5" o menos del marcador' } },
    { id: 'reubicarse', nombre: 'Reubicarse', fase: 'estrategia', pm: 1, texto: 'Un agente a más de 3" de enemigos, y los compañeros a 3" o menos de él que también lo estén, Corren gratis. No en el primer punto de inflexión.' },
    { id: 'tomar-la-iniciativa', nombre: 'Tomar la iniciativa', fase: 'tiroteo', pm: 1, texto: 'Al empezar el tiroteo, si no tienes la iniciativa: un agente hace gratis una acción de 1 PA sin moverse.' },
    { id: 'cubrir-la-retirada', nombre: 'Cubrir la retirada', fase: 'tiroteo', pm: 1, texto: 'Cuando un agente Retrocede a 6" o menos de otro sin enemigos encima, ese otro puede Disparar gratis al terminar el movimiento y pasar a Trabarse para hacerlo.' },
    { id: 'neutralizar-blanco', nombre: 'Neutralizar blanco', fase: 'tiroteo', pm: 1, texto: 'Tras tirar para disparar a un blanco sin salvación por cobertura o escaneado, repite los dados de ataque que quieras.', efecto: { en: 'disparar', reglas: ['Implacable'], condicion: 'Blanco sin cobertura o escaneado' } },
    { id: 'no-cedais-terreno', nombre: 'No cedáis terreno', fase: 'tiroteo', pm: 1, texto: 'Elige un marcador que disputes con 2 de LPA total: si el enemigo iguala esa suma, lo controlas tú.' },
  ],
  equipo: [
    { id: 'guardamanos', nombre: 'Guardamanos', texto: 'A 3" o menos, las armas a distancia de la ficha (salvo pistolas) ganan Certera 1.', efecto: { en: 'disparar', arma: '^(?!.*pistola)(?!.*granada (frag|perforante))', reglas: ['Certera 1'], condicion: 'Blanco a 3" o menos' } },
    { id: 'mira-larga', nombre: 'Mira de largo alcance', texto: 'A más de 6", las armas potenciadas ganan Saturación.', efecto: { en: 'disparar', arma: 'potenciad', reglas: ['Saturación'], condicion: 'Blanco a más de 6"' } },
    { id: 'reliquias', nombre: 'Reliquias de Cadia', texto: 'Una vez por punto de inflexión, con 2 o más fallos al disparar, combatir o contraatacar, descarta uno para convertir otro en éxito normal.' },
    { id: 'filodagas', nombre: 'Filodagas', texto: 'Todos los agentes ganan un arma de combate: 3 ataques, impacta a 4+, daño 3/4.', armas: [c('Filodaga', 3, 4, [3, 4])] },
  ],
}

/* ───────────── MARINES DE PLAGA ───────────── */
const V = 'Veneno'
const pistolaB = d('Pistola bólter', 4, 3, [3, 4], 'Alcance 8"')
const punos = c('Puños', 4, 3, [3, 4])
const p = (nombre, cabeza, atributo, armas, extra = {}) => ({
  id: id(nombre), nombre, lpa: 3, mov: 5, salv: 3, heridas: 14, peana: 32, cabeza, atributo,
  palabras: ['Marine de Plaga', 'Caos', 'Astartes Herejes'], armas, habilidades: [], acciones: [], max: 1, ...extra,
})
const toxica = h('Tóxica', 'Contra enemigos que ya tenían una ficha de Veneno al empezar la acción, ambos valores de Daño suben 1.')

const plaga = {
  id: 'plague-marines', nombre: 'Marines de Plaga', familia: 'plaga', emblema: 'polilla', origen: 'integrado', actualizado: '28/10/2026',
  arquetipos: ['Seguridad', 'Buscar y destruir'],
  composicion: { total: 6, lideres: 1, notas: ['1 campeón y 5 agentes más.', 'Ningún agente puede repetirse.'] },
  reglas: [
    { ...h('Astartes', 'En su activación, cada agente puede Combatir dos veces o Disparar dos veces. Si dispara dos veces, al menos una será con bólter, pistola bólter o arma Psíquica, y no puede repetir la misma arma Psíquica. Pueden reaccionar con cualquier orden.'), reacciona: true, doble: { combatir: true, disparar: { arma: 'bolter|psiquica', distintas: 'psiquica' } } },
    h('Veneno', 'Si un arma con esta regla hiere, el blanco recibe una ficha de Veneno (máximo una). Cada vez que un agente con ficha se activa, sufre 1 de daño.'),
    h('Asquerosamente resistentes', 'Cada dado de ataque que inflija 3 o más: tira 1D6 y con 4+ hace 1 menos.'),
  ],
  agentes: [
    p('Campeón', 'yelmo', 'mando', [
      // Manual físico de la caja, páginas 23 y 24: la pistola hace 4/6 y la espada 4/6. La sobrecarga no sale en las fotos.
      d('Pistola de plasma (normal)', 4, 3, [4, 6], 'Alcance 8"', 'Penetración 1'),
      d('Pistola de plasma (sobrecarga)', 4, 3, [4, 5], 'Alcance 8"', 'Letal 5+', 'Penetración 1', 'Sobrecalentamiento'),
      c('Espada de plaga', 5, 3, [4, 6], 'Severa', 'Tóxica', V),
    ], { lider: true, heridas: 15, habilidades: [h('Bendición del Abuelo', 'Cuando un enemigo envenenado a 7" o menos pierde heridas, el campeón recupera las mismas, hasta 3 por punto de inflexión.'), toxica] }),
    p('Bombardero', 'mascara', 'bomba', [d('Bólter', 4, 3, [3, 4]), punos], {
      habilidades: [h('Granadero', 'Usa granadas de plaga y perforantes sin gastar las del equipo. En sus manos impactan 1 mejor, y las de plaga ganan Tóxica.'), toxica],
    }),
    p('Luchador', 'yelmo', 'hoja', [pistolaB, c('Mayal de corrupción', 5, 3, [4, 5], 'Brutal', 'Choque', 'Severa', V)], {
      acciones: [{ nombre: 'Mayal giratorio', pa: 1, como: 'combatir', cercaDeEnemigo: true, texto: 'Cada otro agente visible a 2" o menos sufre 1D3+2 (tira por separado). Con un 3 en el dado, los enemigos además reciben Veneno. Cuenta como Combatir y exige orden de Trabarse.' }],
    }),
    p('Tirador pesado', 'mascara', 'fuego', [pistolaB, d('Regurgitador de plaga', 5, 2, [3, 3], 'Alcance 7"', 'Ráfaga 2"', 'Saturación', 'Severa', V), punos]),
    p('Portaicono', 'yelmo', 'estandarte', [pistolaB, c('Cuchillo de plaga', 5, 3, [3, 4], 'Severa', V)], {
      habilidades: [
        h('Portador del icono', 'Cuenta como si tuviera 1 LPA más al decidir quién controla un marcador.'),
        h('Icono del contagio', 'Mientras esté en territorio enemigo, Contagio te cuesta 0 PM.'),
      ],
    }),
    p('Conjuraplagas maligno', 'capucha', 'arcano', [
      d('Entropía', 4, 3, [3, 7], 'Psíquica', 'Alcance 7"', 'Saturación', 'Severa', V),
      d('Viento de plaga', 6, 3, [2, 3], 'Psíquica', 'Ráfaga 1"', 'Saturación', 'Severa', V),
      c('Báculo corrompido', 4, 3, [3, 4], 'Psíquica', 'Aturdidora', 'Choque', 'Severa', V),
    ], {
      acciones: [
        { nombre: 'Miasma venenoso', pa: 1, texto: 'Psíquica. Un enemigo visible a 7" o menos, o un blanco válido, recibe Veneno; si ya lo tenía, sufre 3 de daño.' },
        { nombre: 'Vitalidad pútrida', pa: 1, vecesPorPunto: 1, texto: 'Psíquica. Un amigo visible a 3" o menos: tira 2D6 y recupera 7 heridas si suman 7; si no, tantas como el dado más alto. Una vez por punto de inflexión.' },
      ],
    }),
    p('Combatiente', 'mascara', 'escudo', [d('Bólter', 4, 3, [3, 4], 'Tóxica'), c('Cuchillo de plaga', 4, 3, [3, 4], 'Severa', V)], {
      habilidades: [h('Fortaleza repugnante', 'Cuando le disparan, sus defensas de 5+ son éxitos críticos.'), toxica],
    }),
  ],
  ardides: [
    { id: 'contagio', nombre: 'Contagio', fase: 'estrategia', pm: 1, texto: 'Un enemigo pierde 2" de Movimiento e impacta 1 peor (sin sumarse a estar lesionado) si está envenenado y a 3" con visibilidad de un agente tuyo, o a 3" con visibilidad del Portaicono.' },
    { id: 'lentos-y-mortiferos', nombre: 'Lentos y mortíferos', fase: 'estrategia', pm: 1, texto: 'Las armas ganan Incesante si el agente no se ha movido más de 3" en su activación, y siempre que contraataque.', efecto: { en: 'disparar', reglas: ['Incesante'], condicion: 'No se ha movido más de 3"' } },
    { id: 'nube-de-moscas', nombre: 'Nube de moscas', fase: 'estrategia', pm: 1, texto: 'Coloca un marcador: tus agentes completamente a 1" o menos de él están ofuscados para quien dispare desde más de 3". Dura hasta la próxima preparación.' },
    { id: 'nurgletes', nombre: 'Nurgletes', fase: 'estrategia', pm: 1, texto: 'Un enemigo a 3" o menos de un agente tuyo (o a 7" si está envenenado) pierde 1 LPA hasta el final de su próxima activación.' },
    { id: 'veneno-virulento', nombre: 'Veneno virulento', fase: 'tiroteo', pm: 1, texto: 'En la activación o reacción de un agente tuyo, antes o después de una acción: envenena a un enemigo a 3" o menos, o visible a 7" o menos.' },
    { id: 'final-ponzonoso', nombre: 'Final ponzoñoso', fase: 'tiroteo', pm: 1, texto: 'Al caer un agente tuyo, cada enemigo visible a 3" o menos recibe Veneno; los que ya lo tenían sufren 1 de daño.' },
    { id: 'robustez-enfermiza', nombre: 'Robustez enfermiza', fase: 'tiroteo', pm: 1, texto: 'Cuando hieran a un agente tuyo: hasta el final de la activación, Asquerosamente resistentes funciona sin tirar (daño mínimo 2).' },
    { id: 'maldicion-de-la-podredumbre', nombre: 'Maldición de la podredumbre', fase: 'tiroteo', pm: 1, texto: 'Tras la tirada del rival, si está a 3" o menos (7" si está envenenado): cada 3 que haya sacado le hace 1 de daño, no puede guardarse ni repetirse.' },
  ],
  equipo: [
    { id: 'campanas', nombre: 'Campanas de la plaga', texto: 'Puedes ignorar las penalizaciones por estar lesionado.' },
    { id: 'granadas-de-plaga', nombre: 'Granadas de plaga', texto: 'Arma a distancia para todo el comando, dos usos en la batalla.', usos: 2, armas: [d('Granada de plaga', 4, 4, [2, 4], 'Alcance 6"', 'Área 2"', 'Saturación', 'Severa', V)] },
    { id: 'municion-de-plaga', nombre: 'Munición de plaga', texto: 'Bólteres y pistolas bólter ganan Severa y Veneno.', efecto: { en: 'disparar', arma: 'b[oó]lter', reglas: ['Severa', V] } },
    { id: 'ventilacion', nombre: 'Ventilación de veneno', texto: 'Cuando un enemigo se active a 3" o menos de un agente tuyo: sin ficha, tira 1D3 y con 3 recibe Veneno; con ficha, sufre 1D3 en lugar de 1.' },
  ],
}

// Lo que la app hace sola con cada ardid y objeto está aparte, con el mismo formato que en las fichas curadas.
const usos = JSON.parse(readFileSync(new URL('./usos-base.json', import.meta.url), 'utf8'))
for (const e of [kasrkin, plaga]) for (const x of [...e.ardides, ...e.equipo]) { const u = usos[e.id][x.id]; if (u) { delete x.efecto; delete x.efectos; Object.assign(x, u) } }
for (const e of [kasrkin, plaga]) for (const a of e.agentes) for (const x of [...a.habilidades, ...a.acciones]) { const u = usos[e.id][`${a.id}/${id(x.nombre)}`]; if (u) Object.assign(x, u) }
for (const e of [kasrkin, plaga]) if (usos[e.id].$marcas) e.marcas = usos[e.id].$marcas
for (const e of [kasrkin, plaga]) writeFileSync(new URL(`../src/data/equipos/${e.id}.json`, import.meta.url), JSON.stringify({ schemaVersion: 1, ...e }, null, 2) + '\n')
console.log('Equipos generados:', kasrkin.agentes.length, plaga.agentes.length)
