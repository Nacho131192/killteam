/** Modelo de datos compartido por la base de datos, el importador y el motor. */

export type Orden = 'ocultar' | 'trabar'
export type Lado = 0 | 1

export interface Arma {
  id: string
  nombre: string
  tipo: 'distancia' | 'cuerpo'
  ataques: number
  impactar: number
  dano: [number, number]
  /** Reglas tal y como se leen en mesa: "Alcance 8\"", "Letal 5+"… Las interpreta motor/reglasArma.ts */
  reglas: string[]
  /** Tope de usos entre todo el comando. Con `grupo`, el de cada punto se comparte con las armas del mismo grupo */
  limite?: { grupo?: string; porPunto?: number; porBatalla?: number }
}

/**
 * Efecto automatizable. El asistente de tiradas lo ofrece como interruptor;
 * si `condicion` está vacío se activa solo.
 */
/** «tirar» pide 4+; «cinco», 5+ y «seis», 6 */
export type Resiste = 'tirar' | 'seguro' | 'cinco' | 'seis'
export interface Efecto {
  en: 'disparar' | 'combatir' | 'defender'
  /** Expresión regular (sin distinguir mayúsculas) que debe cumplir el nombre del arma */
  arma?: string
  tipo?: 'distancia' | 'cuerpo'
  reglas?: string[]
  ataques?: number
  /** Hasta cuántos dados pueden subir con `ataques`; 4 si no se dice */
  tope?: number
  /** Suma al daño normal y al crítico */
  dano?: [number, number]
  /** Resta al primer dado normal de 3 o más */
  aguante?: number
  /** El aguante vale para todos los dados normales, no solo para el primero */
  cada?: boolean
  /** Daño desde el que cuenta el aguante; 3 si no se dice */
  umbral?: number
  repetirDefensa?: number
  /** Mejora el Impactar en tantos puntos (negativo, lo empeora) */
  impactar?: number
  /** Al defender, suma a la Salvación: 1 la mejora un punto y -1 la empeora */
  salvMas?: number
  /** Al defender, la Salvación pasa a ser esta si es mejor que la suya */
  salv?: number
  /** Al defender a cubierto, guarda un éxito más o convierte uno en crítico */
  cobertura?: 'extra'
  condicion?: string
  /** Lo que la app comprueba por su cuenta, además de `condicion`; ver Requisito */
  si?: Requisito[]
  /**
   * Convierte dados propios tras la tirada, de ataque o de defensa: «dos-fallos» descarta un fallo y otro pasa a normal,
   * «fallo» convierte uno en normal, «normal» sube un normal a crítico, «paso» hace lo mejor de las dos cosas,
   * «tres» pide tres fallos o tres éxitos, «pocos» solo vale con un éxito o ninguno y «suerte» copia el mejor dado de la mesa.
   */
  mejora?: 'dos-fallos' | 'fallo' | 'normal' | 'paso' | 'tres' | 'pocos' | 'suerte'
  /** Repeticiones de un dado de ataque, además de las del arma */
  repite?: number
  /** Al defender, elige un resultado y repite todos los que lo muestren */
  repiteIguales?: boolean
  /** Puede repetir la tirada de ataque, pero entera */
  repiteTodo?: boolean
  /** Dados de defensa que se guardan como éxito normal sin tirar */
  fijo?: number
  /** Uno de los dados de defensa que saque este número vale como éxito normal */
  valeDe?: number
  /** Defensa crítica desde este número */
  critDef?: number
  /** El primer dado que le haga daño hace la mitad, hacia arriba y con un mínimo de 2 */
  mitad?: boolean
  /** Dados normales cuyo daño se anula entero */
  anula?: number
  /** Dados, los que más daño hagan, cuyo daño se anula entero */
  anulaMayor?: number
  /** Dados críticos que hacen su daño normal */
  rebajaCritico?: number
  /** El aguante también vale contra los críticos */
  aguanteCrit?: boolean
  /** Lo mínimo que hace un dado tras el aguante */
  minimo?: number
  /** Tira 1D6 por cada dado de 3 o más: con 4+ hace 1 menos. «seguro» no tira */
  resiste?: Resiste
  /** Lo más que puede sufrir en una acción de disparo */
  techo?: number
  /** Al disparar, el blanco no cuenta como ofuscado */
  aclara?: boolean
  /** Los golpes de 3 o más le hacen tanto de más */
  sufreMas?: number
  /** Daño de más del primer golpe */
  primerGolpe?: number
  /** Daño de más de los críticos: un número o una tirada por secuencia */
  critMas?: number | 'D3'
  /** Pulgadas de más del alcance del arma */
  alcance?: number
  /** Pulgadas de más del Área o la Ráfaga */
  area?: number
  /** Dados de defensa de más */
  defensas?: number
  /** Reglas que el arma propia pierde */
  pierde?: string[]
  /** Lo que le pasa al arma o a los dados del contrario */
  rival?: {
    impactar?: number
    ataques?: number
    dano?: [number, number]
    /** Reglas que pierde y que gana */
    quita?: string[]
    reglas?: string[]
    /** Baja la Penetración en tantos puntos */
    perfora?: number
    /** Penetración 1 pasa a Críticos de penetración 1 */
    perforaCrit?: boolean
    sinRepetir?: 'todo' | 'unos'
    /** Sus críticos cuentan como normales */
    sinCriticos?: boolean
    /** Críticos suyos que pasan a normales */
    menosCriticos?: number
    /** Éxitos que descarta, primero de los normales */
    descarta?: number
    /** Los dados que saquen este número son fallos */
    falla?: number
    /** Cada dado que saque un 3 le hace 1 de daño y no cuenta */
    podrido?: boolean
  }
  /** Cómo cambia el orden o las jugadas de un combate */
  lucha?: 'primero' | 'doblete' | 'doblete-normal' | 'previo' | 'bloquea-dos' | 'sin-bloqueo' | 'no-bloquea' | 'unico' | 'acido' | 'espinas' | 'castiga-fallos' | 'castiga-uno' | 'duelista'
  /** Un bloqueo propio vale más: normal contra crítico y crítico contra dos */
  bloqueoMejor?: boolean
  /** Lo más que puede bajar el Impactar con `impactar` */
  topeImpactar?: number
  /** Al defender, cuenta como a cubierto */
  cubre?: boolean
  /** Por cada dado que el atacante guarde, repita o convierta, el defensor hace lo mismo con uno suyo */
  copia?: boolean
  /** La primera vez que lo golpeen con un normal, tira 1D6: por debajo del Impactar rival, ese golpe solo bloquea */
  bromea?: boolean
  /** Un éxito de defensa bloquea todos los dados de ataque con su mismo número */
  espejo?: boolean
}

/**
 * Condición que la app sabe comprobar. «!» la niega y «:» separa sus datos. Sobre el agente: listo, usado, oculto, trabado,
 * libre (sin enemigos encima), encima, cargo, movio, reaccion, lesionado, herido, combate, contraataca, dispara, cubierto, invisible
 * (ningún enemigo lo tiene de blanco), objetivo (disputa uno), territorio, territorio-rival, zona, primero (el primero en activarse),
 * emboscado (pasó de Oculto a Trabado), ficha:x, clave:x, lejos:n (de todo enemigo), cerca:n, solo:n (de sus compañeros), amigo:clave:n,
 * marca:tipo:n, marca-rival:tipo:n (el contrario junto a un marcador tuyo), sombra, matriz, opcion:ardid:x, elegido:ardid (es a quien se eligió), junto:ardid:n (cerca del marcador elegido), hizo:accion, mov:n (movido como mucho). Sobre el punto: desde:n, hasta:n, iniciativa. Sobre el contrario: rival-…
 * con cualquiera de las anteriores, d:n (a esa distancia o menos), lejano:n (a más) y ve (lo ve).
 */
/** Separadas por «|», basta con una. */
export type Requisito = string

/** Excepciones a las acciones de siempre mientras vale una regla. */
export type Rasgo =
  | 'ignora-movimiento' | 'ignora-armas' | 'ignora-lpa' | 'impactar-5'
  | 'mision-trabado' | 'mision-disputa' | 'recoger-disputa' | 'mision-4'
  | 'cargar-oculto' | 'cargar-trabado' | 'cargar-siempre' | 'correr-tras-cargar' | 'guardia-oculto'
  | 'atraviesa-terreno' | 'atraviesa-enemigos' | 'trepa-2' | 'sube-2' | 'baja-libre' | 'accesible'
  | 'apunta-trabados' | 'apunta-trabados-6' | 'fuego-amigo' | 'descubre-4' | 'sin-ofuscar' | 'mira-alta' | 'ofuscado-ligero'
  | 'intocable' | 'nodo' | 'todas-las-armas' | 'sin-lpa-extra' | 'reacciona-oculto' | 'cuerpo-a-tiro' | 'tiro-al-contraatacar' | 'dispara-trabado' | 'sin-ligero' | 'firme' | 'no-recoge' | 'recalienta' | 'reflectores' | 'trepa-libre' | 'vuela' | 'sigilo-3' | 'sigilo-6' | 'ofuscado-sombra' | 'guardia-abierta'

/** Lo que cambia para ciertos agentes mientras está en vigor una regla, un gambito, un ardid o un objeto. */
export interface Vigente {
  efecto?: Efecto
  /** Cuando la regla mejora varias cosas a la vez */
  efectos?: Efecto[]
  mueve?: Mueve | Mueve[]
  doble?: Doble
  /** Cambia la LPA de la ficha mientras vale */
  lpa?: number
  /** Pulgadas de más en su atributo Movimiento */
  mov?: number
  /** Cuenta con tanta LPA de más al decidir quién controla un marcador */
  control?: number
  /** PA que le cuestan ciertas acciones básicas, si no es lo normal */
  cuesta?: Record<string, number>
  /** PA de menos en ciertas acciones, básicas o únicas */
  rebaja?: Record<string, number>
  /** Acciones básicas que no puede hacer */
  veta?: string[]
  /** Solo para agentes con alguna de estas claves, o sin ellas si empiezan por «!». «#id» es una ficha concreta y «lider», quien dirige */
  claves?: string[]
  rasgos?: Rasgo[]
  /** Salvación de más, o Movimiento de más si va en `mueve` */
  si?: Requisito[]
  /** Lo que gana quien esté cerca de los suyos que la tienen. `yo` si también le vale a él */
  cerca?: Cerca | Cerca[]
  /** Lo que vale siempre, aunque el resto haya que usarlo */
  base?: Vigente
  /** Lo que le pasa al enemigo al que se le ha puesto */
  sufre?: Vigente
  /** Al acabar su activación hay que activar enseguida a otro con alguna de estas claves, si queda alguno listo */
  grupo?: string[]
  /** Evita que caiga uno de los suyos: se queda con `con` heridas y no puede caer en esa acción */
  salva?: { con?: number; /** Ficha que se queda y que impide repetirlo */ ficha?: string; /** Solo a sí mismo */ propio?: boolean; radio?: number; /** Los dos pierden 1 LPA */ cansa?: boolean; batalla?: boolean; quien?: string[] }
  /** Con esta regla se reacciona estando Oculto, pasando a Trabado, y solo con estas acciones */
  alReaccionar?: string[]
  /** Lo que sufren los enemigos cerca de quien la tiene */
  aura?: { radio: number; /** Otro alcance para quien tenga esa clave */ radios?: Record<string, number>; impactar?: number; control?: number; sinRepetir?: 'todo' | 'unos'; sinLpa?: boolean; /** Dados de ataque de menos */ menosDados?: number; /** El veneno les hace 1D3 */ veneno?: boolean; /** Cualquier otro cambio que sufran mientras estén ahí */ sufre?: Vigente; /** El centro es un marcador propio de este tipo */ marca?: string }
}

/** Lo que da a los suyos quien la tiene, o un marcador propio. */
export interface Cerca { radio: number; claves?: string[]; ve?: boolean; yo?: boolean; /** Vale en toda la mesa y aunque haya caído */ siempre?: boolean; /** El centro es un marcador propio */ marca?: string; /** Hay que estar entero dentro */ entero?: boolean; si?: Requisito[]; da: Vigente }

/** Tirada escrita como en mesa: «1D3», «2D3+1», «4» */
export type Tirada = string
/** Acción gratis que da una regla. */
export interface Libre {
  acciones: string[]
  /** Pulgadas como mucho */
  max?: number
  /** Solo contra este agente */
  contra?: string
  /** Cuántas acciones; una si no se dice */
  n?: number
  /** No puede repetir la misma */
  distintas?: boolean
  /** Solo con armas cuyo nombre cumpla esto */
  arma?: string
  /** Una vez con cada arma */
  otraArma?: boolean
  /** Contra cualquiera menos este */
  menos?: string
  /** Tiene que ser algo que no haya hecho en este punto, y ya no podrá repetirlo */
  nueva?: boolean
  /** Desaparece y reaparece a estas pulgadas o menos, por encima de todo */
  salta?: number
  rasgos?: Rasgo[]
  /** Pasa a Trabado antes de actuar */
  trabarse?: boolean
  /** Lo que tiene que cumplir el sitio donde acaba */
  acaba?: ('rival' | 'zona' | 'no-cerca' | 'no-zona' | 'enemigo' | 'elegido' | 'refugio' | 'junto' | 'sombra' | 'borde' | 'terreno' | 'discreto')[]
  /** Solo las pulgadas que le sobraron de ese movimiento */
  resto?: boolean
  /** Acciones que ya no podrá hacer en este punto */
  veta?: string[]
}
/** «amigos» son los suyos en el radio, él incluido */
export type Destino = 'yo' | 'rival' | 'elegido' | 'cerca' | 'amigos'
/** Un paso de lo que hace un ardid o un objeto. */
export interface Paso {
  /** Solo si quien lo usa lo cumple, o si lo cumple cada afectado */
  si?: Requisito[]
  siEl?: Requisito[]
  /** Solo si la última tirada llegó a tanto */
  siPrevio?: number
  /** Retira antes los marcadores propios de estos tipos */
  borra?: string[]
  /** El centro es un marcador propio */
  marcaDe?: string
  /** Tirada previa: los pasos siguientes solo ocurren si se supera. «lpa» pide más que la LPA del contrario */
  tira?: { dado: Tirada; con: number | 'lpa' | 'lpa-igual' | 'impactar' | 'punto' | 'heridas'; /** +1 o −1 por cada condición que se cumpla */ mas?: Requisito[]; menos?: Requisito[]; /** Basta con que un dado lo logre */ alguno?: boolean; /** Con más Heridas de ficha que los suyos tira un dado menos */ grande?: boolean; /** Si falla se recuperan los PM */ devuelve?: boolean }
  /** Cada afectado tira por su cuenta; con un 6, además, sufre `seis` */
  cadaUno?: { dado: Tirada; con: number | 'lpa'; seis?: Tirada; mas?: Requisito[] }
  /** A quién: el agente (por defecto), el contrario, el elegido o todos los que haya cerca */
  a?: Destino
  /** Para «cerca» */
  radio?: number
  de?: 'enemigos' | 'todos'
  ve?: boolean
  /** Centro del radio, si no es quien lo usa */
  desde?: 'elegido' | 'rival'
  /** Solo a quien tenga esa ficha o esa orden */
  siFicha?: string
  siOrden?: Orden
  /** No alcanza al contrario */
  menosRival?: boolean
  /** Solo con esa opción elegida */
  opcion?: string
  claves?: string[]
  cura?: Tirada
  dano?: Tirada
  ficha?: string
  cambio?: number
  /** La ficha se suma a las que ya tenga */
  apila?: boolean
  /** PA que cuesta */
  gasta?: number
  /** Gana o pierde puntos propios del equipo */
  puntos?: { id: string; n: Tirada }
  /** Retira el marcador de ese tipo más cercano al contrario */
  quita?: string
  /** No puede activarse hasta que su bando complete tantas activaciones */
  retiene?: Tirada
  /** En el objetivo elegido, los rivales suman 1 LPA menos si uno está a estas pulgadas de los suyos */
  interfiere?: number
  /** Casos únicos que resuelve motor/especiales.ts */
  especial?: 'encarece' | 'tarot' | 'festin' | 'tercera' | 'textos' | 'robados' | 'excava' | 'anula-disparo' | 'a-tiros' | 'destino' | 'gasta-destino' | 'marca-junto' | 'aclara' | 'esgrima' | 'golpe-dorado' | 'acumula' | 'espejo' | 'masacre' | 'nodo-pm' | 'cadaver' | 'reanima' | 'mancilla' | 'putrida' | 'mayal' | 'salv' | 'sinaptico'
  /** Cambio de LPA; sin `dura`, el negativo vale hasta el final de su próxima activación y el positivo, en esta */
  lpa?: number
  /** Pulgadas de más o de menos */
  mov?: Tirada
  orden?: Orden | 'otra'
  pm?: number
  /** Quita los efectos y fichas que le haya puesto el rival */
  limpia?: boolean
  libre?: Libre
  /** Pasa el turno sin activar a nadie */
  pasa?: boolean
  /** El elegido se activa después, antes que el rival */
  sigue?: boolean
  /** Impide la acción del rival que ha provocado la oferta */
  impide?: boolean
  /** El elegido ocupa el sitio del blanco */
  cubre?: boolean
  intercambia?: boolean
  /** Una acción más en esta reacción */
  extra?: number
  /** Marcador que deja donde se elija */
  marca?: { tipo: string; nombre: string; radio: number; dura?: 'punto' | 'partida' | 'dueno' | 'cae'; /** Pueden estar tantos a la vez */ cuantos?: number; /** Pulgadas desde el anterior, o desde la zona propia si es el primero */ paso?: number }
  /** Recordatorio que se apunta en el registro */
  nota?: string
  /** Termina el combate sin resolver lo que quede */
  acaba?: boolean
  /** El objetivo elegido es suyo en caso de empate, este punto */
  firme?: boolean
  /** LPA de más para controlar el objetivo elegido */
  controla?: number
  /** Usos que tendrá el objeto en la batalla */
  cupo?: Tirada
  /** Suma a la iniciativa: una tirada, o «repite» para volver a tirar */
  iniciativa?: Tirada | 'repite'
  /** Pone en vigor el resto de la regla para el destinatario, no para quien la usa */
  pone?: boolean
  /** Da un gambito a cada uno: el de la opción elegida o todos */
  da?: 'opcion' | 'todos'
  /** Cambia la opción que se eligió con otro ardid */
  reelige?: string
  /** Usa además otro ardid de estrategia, pagándolo */
  ardid?: boolean
  /** Efecto que la app ya conoce, por su nombre interno */
  efecto?: string
  /** La cobertura del blanco se mira desde el elegido */
  mira?: boolean
  /** Se multiplica por los compañeros que tengan encima al contrario */
  porEncima?: boolean
  /** Acciones que no podrá hacer mientras dure */
  veta?: string[]
}
export interface Opcion { id: string; nombre: string }
/** Cuándo se puede usar y qué hace la app en ese momento. Sin él, un ardid vale para todos hasta acabar el punto. */
export interface Uso {
  en:
    | 'gambito' | 'turno' | 'activacion' | 'antes' | 'guarda' | 'tirada' | 'dano' | 'critico'
    | 'baja' | 'mata' | 'herido' | 'fin' | 'fin-rival' | 'activa' | 'activa-rival' | 'carga-rival' | 'mueve-rival' | 'retrocede-rival' | 'mision-rival'
    | 'combatio' | 'combatio-rival' | 'atacado' | 'hiere' | 'iniciativa' | 'preparacion' | 'revela' | 'reaccion' | 'empieza' | 'cierre' | 'retirada' | 'accion' | 'cargo' | 'salvado' | 'pisa' | 'baja-amigo' | 'carga-amigo' | 'ataco'
  /** Quién lo usa: claves, como en `claves` */
  quien?: string[]
  si?: Requisito[]
  /** Se elige una al usarlo. «gambitos» y «ardides» son los del propio equipo */
  opciones?: Opcion[] | 'gambitos' | 'ardides'
  /** Antes hay que elegir a uno de los tuyos */
  actor?: boolean
  /** Es consecuencia de haberlo usado antes: no cuesta ni se gasta */
  sinCoste?: boolean
  /** Una vez usado, sus cambios valen para todo el comando mientras dure */
  todos?: boolean
  /** Puede usarse más de una vez en el punto pagando una sola */
  repite?: boolean
  /** Lo puede usar cualquiera de los suyos, no solo quien trae la regla */
  comun?: boolean
  /** Todos los que tienen la regla comparten sus usos */
  comparte?: boolean
  /** Si además dispara en esa activación, tiene que ser al mismo */
  ata?: boolean
  /** No hay nada que decidir: ocurre siempre */
  fijo?: boolean
  veces?: { punto?: number; batalla?: number; /** Por agente */ activacion?: number; agentePunto?: number; agente?: number; /** Solo cuenta si sale bien la tirada */ exito?: boolean; /** Tantas en el punto como su número */ tantos?: boolean; /** Cada opción, tantas en la batalla */ opcion?: number }
  elige?: { /** Dónde puede ir un marcador: entero en la zona o el territorio propios, a 2" por punto de la zona, lejos de la rival, encadenado al anterior… */ zona?: 'zona' | 'territorio' | 'punto' | 'lejos' | 'cadena' | 'descenso'; /** Lo normal es ponerlo junto a un enemigo */ sobre?: 'enemigo'; que: 'amigo' | 'enemigo' | 'objetivo' | 'sitio'; quien?: string[]; si?: Requisito[]; /** Desde quien lo usa, o desde el contrario */ rango?: number; desde?: 'rival'; ve?: boolean; otro?: boolean }
  /** Hasta cuándo valen sus cambios. «asalto» si se usa en un ataque y «ahora», hasta acabar la activación, si no */
  /** Puntos propios que cuesta */
  cuesta?: { id: string; n: number }
  /** Con «dueno», hasta que quien lo usa vuelva a activarse, caiga o lo repita */
  /** «ataque»: hasta su próximo ataque */
  dura?: 'ataque' | 'dueno' | 'asalto' | 'ahora' | 'propia' | 'activacion' | 'punto' | 'partida'
  haz?: Paso[]
  /** Varios agentes, uno tras otro, hacen una acción gratis */
  tanda?: { libre: Libre; cuantos?: Tirada | 'tercio'; quien?: string[]; si?: Requisito[]; /** Cuántos de los permitidos gasta quien tenga la clave */ pesa?: Record<string, number>; /** A esta distancia del elegido */ del?: number; /** El elegido también */ conElegido?: boolean }
}
/** Lo que comparten los ardides y objetos con uso propio. */
export interface Usable extends Vigente {
  uso?: Uso
  usos2?: Uso[]
  /** Abarata un ardid: lo deja en 0 PM si se cumple */
  gratis?: { ardid: string[]; si?: Requisito[]; veces?: { punto?: number; batalla?: number; cada?: number }; dado?: Tirada }
  /** Granadas especiales que aporta */
  granadas?: { aturdidora?: number; humo?: number; aElegir?: number; /** La aturdidora hiere: la mitad de la tirada, o entera a esa clave */ hiere?: string }
}

/** Pulgadas de más al moverse. Sin `en`, valen para Reposicionarse, Cargar y Retroceder */
export interface Mueve { mas: number; en?: ('reposicionarse' | 'correr' | 'cargar' | 'retroceder')[]; si?: Requisito[]; /** Solo cuenta si acaba donde pide la regla */ acaba?: Libre['acaba'] }

/**
 * Dos acciones de Disparar o de Combatir en la misma activación. Los patrones se prueban, sin tildes, contra
 * el nombre del arma seguido de sus reglas entre corchetes: «bolter» o «psiquica».
 */
export interface Doble {
  combatir?: boolean
  disparar?: {
    /** Al menos una de las dos armas tiene que cumplirlo */
    arma?: string
    /** Las dos tienen que cumplirlo */
    ambas?: string
    /** Exactamente una */
    una?: string
    /** Estas no pueden repetirse */
    distintas?: string
    /** Si las dos lo cumplen, la segunda cuesta 1 PA más */
    paExtra?: string
    sinMover?: boolean
  }
}
export interface Habilidad extends Usable {
  nombre: string
  texto: string
  /** Puede reaccionar con cualquier orden */
  reacciona?: boolean
  /** Punto de inflexión a partir del que vale */
  desde?: number
  /** Armas que da la regla a quien la tiene, además de las de su ficha */
  armas?: Arma[]
  /** Se activa varias veces por punto: PA como mucho en cada una y pulgadas en total. Entre todas no gasta más que su LPA */
  activaciones?: { veces: number; pa: number; mov?: number }
  /** En la regla Veneno: cada activación hace 1D3 en lugar de 1 */
  veneno?: '1D3'
}

export interface AccionUnica extends Usable {
  nombre: string
  pa: number
  texto: string
  /** Cuenta como esta acción básica a efectos de restricciones */
  como?: string
  veces?: number
  vecesPorPunto?: number
  cercaDeEnemigo?: boolean
}

export interface OpcionArmas {
  id: string
  nombre: string
  armas: string[]
  /** Cuántos agentes del comando pueden llevar esta opción */
  max?: number
  /** Atributos que cambian al llevarla, como la Salvación con un escudo */
  atributos?: Partial<Pick<Agente, 'mov' | 'salv' | 'heridas' | 'peana'>>
}

export type Cabeza = 'casco' | 'mascara' | 'yelmo' | 'capucha' | 'bestia' | 'cresta' | 'automata' | 'enjambre'
export type Atributo =
  | 'mando' | 'medico' | 'bomba' | 'mira' | 'fuego' | 'ojo' | 'voz' | 'estandarte' | 'hoja' | 'arcano' | 'escudo' | 'garra' | 'engranaje' | 'fusil'

export interface Agente {
  id: string
  nombre: string
  lider?: boolean
  lpa: number
  mov: number
  salv: number
  heridas: number
  /** Diámetro de peana en milímetros */
  peana: number
  cabeza: Cabeza
  atributo: Atributo
  palabras: string[]
  armas: Arma[]
  opciones?: OpcionArmas[]
  habilidades: Habilidad[]
  acciones: AccionUnica[]
  /** Copias permitidas en el comando. Con 0 no se recluta: aparece durante la batalla */
  max: number
  /** Copias obligatorias */
  min?: number
  /** Puede convertirse en las fichas de `max: 0` durante la batalla */
  transforma?: boolean
  /** No cuenta en las operaciones de bajas del rival */
  prescindible?: boolean
  /** Selecciones que ocupa: 2 si «cuenta como dos», 0.5 si dos cuentan como una */
  plazas?: number
  /** Solo puede ir si el comando incluye también a este otro agente */
  requiere?: string
  /** La ficha oficial no trae armas: no es un fallo de lectura */
  desarmado?: boolean
  /** Grupo con tope compartido (ver Composicion.cupos) */
  cupo?: string
}

export interface Composicion {
  /** Selecciones del comando, contando las plazas de cada agente */
  total: number
  lideres: number
  /** Fichas que pasan a ser el líder si van en el comando: quien lo dirigía deja de serlo durante la batalla */
  relevo?: string[]
  /** Topes compartidos. `de` lista agentes («tirador») u opciones concretas («tirador/fusion»); sin él, cuentan los que llevan ese `cupo` */
  cupos?: { id: string; nombre: string; max: number; min?: number; de?: string[] }[]
  notas: string[]
}

export interface Ardid extends Usable {
  id: string
  nombre: string
  fase: 'estrategia' | 'tiroteo'
  pm: number
  texto: string
}

export interface EquipoObjeto extends Usable {
  id: string
  nombre: string
  texto: string
  armas?: Arma[]
  usos?: number
}

export interface Gambito extends Vigente {
  id: string
  nombre: string
  texto: string
}

/** Agentes que empiezan la batalla fuera de la mesa y entran al activarse. */
export interface Reserva {
  /** Cómo lo llama el equipo: «En reserva», «Bajo tierra» */
  nombre: string
  /** Cuántos se despliegan de forma normal, como mínimo */
  enMesa: number
  /** Fichas que pueden esperar fuera; sin indicarlo, cualquiera */
  de?: string[]
  /** El tope es un tercio del comando, redondeando al alza, en lugar de `enMesa` */
  tercio?: boolean
  /** Primer punto en el que pueden entrar. Antes se les puede activar, pero solo quedan usados */
  desde?: number
  /** Marcador que se deja en el territorio propio al activarlos antes de `desde` */
  marca?: { tipo: string; nombre: string }
  /** Límites de la activación en la que entran: PA y pulgadas */
  tope?: { pa: number; mov: number }
  /** Todos los que pasen de `enMesa` tienen que esperar fuera */
  obligatoria?: boolean
  /** Cuántos pueden entrar en cada punto; los demás quedan usados */
  porPunto?: number
  /** Solo entran cuando no queda nadie listo en la mesa */
  alFinal?: boolean
  /** PA que cuesta entrar y acción básica por la que cuenta */
  pa: number
  como?: string
  /** Por dónde los hace entrar la IA: su zona de descenso o el borde de la mesa */
  entrada: 'zona' | 'borde'
  /** También pueden entrar a estas pulgadas de un marcador propio */
  marcas?: { tipo: string; radio: number }
}

export interface Equipo {
  /** Versión del formato; ver motor/versiones.ts */
  schemaVersion?: number
  id: string
  nombre: string
  familia: string
  emblema: string
  arquetipos: string[]
  actualizado: string
  /** integrado = en el código; importado = leído de un PDF en este navegador; propio = creado o importado en JSON */
  origen: 'integrado' | 'importado' | 'propio'
  composicion: Composicion
  reglas: Habilidad[]
  /** Gambitos estratégicos propios, de los que se elige uno por punto de inflexión */
  gambitos?: { nombre: string; opciones: Gambito[] }
  reserva?: Reserva
  /** Fichas propias que se ponen y quitan a mano o con sus reglas */
  fichas?: { id: string; nombre: string; rival?: boolean; max?: number; /** Con cuántas empieza cada uno */ empieza?: number; /** Solo una de cada grupo por agente, elegida antes de empezar */ grupo?: string; /** Daño que sufre quien la lleva cada vez que se activa */ quema?: Tirada; /** Sube sola con las pulgadas del último movimiento */ tramos?: number[]; claves?: string[] }[]
  /** Puntos que lleva la cuenta del comando */
  contadores?: { /** Gana uno por cada 6 que saque al atacar */ porSeis?: boolean; id: string; nombre: string; max?: number; empieza?: number; /** Los que sobran se pierden al acabar el punto */ borra?: boolean }[]
  /** Marcadores propios que se colocan en la mesa. `cuantos` pueden estar a la vez */
  marcas?: { tipo: string; nombre: string; radio: number; cuantos?: number }[]
  agentes: Agente[]
  ardides: Ardid[]
  equipo: EquipoObjeto[]
  avisos?: string[]
}

export interface FichaCatalogo {
  id: string
  nombre: string
  familia: string
  emblema: string
  actualizado: string
  pdf: string
}
