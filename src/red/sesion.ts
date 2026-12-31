import { useSyncExternalStore } from 'react'
import type { Equipo, Lado } from '../tipos'
import { ajustes, cambiarAjustes } from '../estado/ajustes'
import { equipos } from '../estado/equipos'
import { aparcadaActual, avisar, empezar, enlazar, partidaActual, recibir } from '../estado/partida'
import { ponerLadoOnline } from '../estado/historial'
import { ladoHumano } from '../ia/piloto'
import { crearPartida, otro, unidad, type AltaBando, type Partida, type Suceso } from '../motor/partida'
import { aligerar, conEquipos, hidratar, sinEquipos } from './ligero'
import { Sincronia, type Fase } from './sincronia'
import { ErrorRed, transporteSupabase, type Transporte } from './transporte'

/** Lo que el anfitrión publica para que otra persona pueda unirse. */
export interface Oferta { v: 1; bando: AltaBando; campo: { nombre: string; mapa: string; critica: string; cerrado: boolean; modo: 'tablero' | 'mesa' } }
export interface Sesion { tipo: 'nada' | 'esperando' | 'jugando' | 'paquetes'; codigo: string; lado: Lado | null; fase: Fase; linea: boolean; rival: number; error: string | null; /** Mi bando mientras espero en la sala */ mio?: { nombre: string; equipo: Equipo } }
const vacia: Sesion = { tipo: 'nada', codigo: '', lado: null, fase: 'al-dia', linea: false, rival: 0, error: null }
let sesion = vacia, sinc: Sincronia | null = null, canal: ReturnType<Transporte['escuchar']> | null = null, reloj = 0
const oyentes = new Set<() => void>()
const poner = (c: Partial<Sesion>) => { sesion = { ...sesion, ...c }; oyentes.forEach((f) => f()) }
export const useSesion = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => sesion)
export const sesionActual = () => sesion
export const transporte: Transporte = transporteSupabase()

/** Bando que maneja este dispositivo, o null si se juega con uno solo. */
export const miLado = (): Lado | null => {
  const p = partidaActual(), ia = ladoHumano(p)
  if (ia !== null) return ia
  return (sesion.tipo === 'jugando' || sesion.tipo === 'paquetes') && !p?.instruccion ? sesion.lado : null
}
export const mando = (l: Lado) => { const p = partidaActual(); return p?.ias?.[0] && p.ias[1] ? false : miLado() === null || miLado() === l }

/** De quién es cada decisión. Devuelve null cuando vale para los dos. */
export function dueno(s: Suceso, p: Partida): Lado | null {
  switch (s.t) {
    case 'gambito': case 'ardid': case 'pasar': case 'primaria': case 'puntuar': case 'autodesplegar': case 'pm': case 'usarObjeto': case 'marcador': case 'usar': case 'ceder': case 'siguiente': case 'elegir': case 'destino': case 'cupo': return s.lado
    case 'tanda': return s.tanda.lado
    case 'finTanda': return p.tanda?.lado ?? null
    case 'resuelta': return p.ofertas?.[0]?.lado ?? null
    case 'libre': return unidad(p, s.unidad).lado
    case 'activar': case 'reaccionar': return unidad(p, s.unidad).lado
    case 'sinReaccion': return p.turno
    case 'accion': case 'mover': case 'terminarActivacion': case 'asaltar': return p.activa ? unidad(p, p.activa.unidad).lado : null
    case 'colocar': return unidad(p, s.unidad).lado
    case 'iniciativa': return p.tirada && p.tirada[0] !== p.tirada[1] ? (p.tirada[0] > p.tirada[1] ? 0 : 1) : p.tirada && p.iniciativa !== null ? otro(p.iniciativa) : null
    default: return null
  }
}
const permiso = (s: Suceso, p: Partida): string | null => { const l = miLado(), d = dueno(s, p); return l === null || d === null || d === l ? null : `Eso lo decide ${p.bandos[d].nombre}` }

/** La batalla de la sala, aunque la persona esté a medias del tutorial. */
const batallaDe = (id: string) => { const p = partidaActual(); return p?.id === id ? p : aparcadaActual()?.id === id ? aparcadaActual() : null }

function conectar(codigo: string, testigo: string, lado: Lado, version: number, eqs: [Equipo, Equipo], pid: string) {
  desconectar(false)
  cambiarAjustes({ sala: { codigo, testigo, lado, partida: pid } })
  poner({ ...vacia, tipo: 'jugando', codigo, lado })
  sinc = new Sincronia(transporte, codigo, testigo, version, eqs, { actual: () => batallaDe(pid), recibir, fase: (fase) => { if (sesion.fase !== fase) poner({ fase }) }, error: (error) => { poner({ error }); avisar(error) } })
  canal = transporte.escuchar(codigo, lado, { cambio: () => void sinc?.tirar(), rival: () => poner({ rival: Date.now() }), linea: (linea) => poner({ linea }) })
  sinc.alAvisar(() => canal?.avisar())
  enlazar({ partida: pid, jugada: (s) => sinc?.encolar(s), deshecho: () => sinc?.forzar(), puede: permiso })
  // Red de seguridad por si se pierde un aviso: consulta periódica, más pausada si el canal está vivo.
  let n = 0
  reloj = window.setInterval(() => { n++; if (!sesion.linea || n % 4 === 0) void sinc?.tirar(); if (sesion.rival && Date.now() - sesion.rival > 40000) poner({ rival: 0 }) }, 3000)
}
const alVolver = () => { if (document.hidden) return; if (sinc) void sinc.tirar(); else if (porReconectar) void reconectar() }
// El historial necesita saber desde qué bando se juega una batalla online.
ponerLadoOnline((p) => (sesion.tipo === 'jugando' || sesion.tipo === 'paquetes') && (!ajustes().sala?.partida || ajustes().sala!.partida === p.id) && !p.ias ? sesion.lado : null)
let porReconectar = false
addEventListener('online', alVolver)
document.addEventListener('visibilitychange', alVolver)
export function desconectar(olvidar = true) {
  clearInterval(reloj)
  sinc?.parar(); canal?.cerrar()
  sinc = null; canal = null
  enlazar(null)
  if (olvidar) cambiarAjustes({ sala: null })
  poner(vacia)
}

/* ── anfitrión ── */
export async function abrirSala(o: Oferta) {
  const r = await transporte.crear({ ...o, bando: { ...o.bando, equipo: aligerar(o.bando.equipo) } })
  desconectar()
  cambiarAjustes({ sala: { codigo: r.codigo, testigo: r.testigo, lado: 0, partida: '' } })
  esperar(r.codigo, r.testigo)
  poner({ mio: { nombre: o.bando.nombre, equipo: o.bando.equipo } })
  return r.codigo
}
function esperar(codigo: string, testigo: string) {
  poner({ ...vacia, tipo: 'esperando', codigo, lado: 0 })
  const mirar = async () => {
    if (sesion.tipo !== 'esperando' || sesion.codigo !== codigo) return
    try {
      const r = await transporte.leer(codigo, testigo, 0)
      if (r.version > 0 && r.estado && sesion.tipo === 'esperando') { entrar(codigo, testigo, r.lado, r.version, r.estado, r.equipos as [Equipo, Equipo]); return }
      if (sesion.error) poner({ error: null })
    } catch (e) { if (e instanceof ErrorRed && e.tipo === 'sala') { desconectar(); avisar(e.message); return } poner({ error: 'Sin conexión. Se volverá a intentar.' }) }
  }
  canal = transporte.escuchar(codigo, 0, { cambio: () => void mirar(), rival: () => void mirar(), linea: (linea) => poner({ linea }) })
  reloj = window.setInterval(() => void mirar(), 4000)
  void mirar()
}
function entrar(codigo: string, testigo: string, lado: Lado, version: number, estado: unknown, eqs: [Equipo, Equipo]) {
  const hidratados = eqs.map((e) => hidratar(e, equipos())) as [Equipo, Equipo], p = conEquipos(estado, hidratados)
  empezar(p)
  conectar(codigo, testigo, lado, version, hidratados, p.id)
}
/* ── invitado ── */
export async function mirarSala(codigo: string): Promise<Oferta> {
  const r = await transporte.mirar(codigo)
  if (!r) throw new ErrorRed('sala', 'No hay ninguna sala con ese código. Revisa las seis letras.')
  if (!r.libre) throw new ErrorRed('sala', 'Esa sala ya tiene dos jugadores.')
  return r.oferta as Oferta
}
export async function unirse(codigo: string, o: Oferta, mio: AltaBando) {
  const p = crearPartida({ ...o.campo, nombre: o.campo.nombre || `${o.bando.equipo.nombre} contra ${mio.equipo.nombre}`, bandos: [o.bando, mio] })
  const eqs = p.equipos.map(aligerar) as [Equipo, Equipo], r = await transporte.unirse(codigo, eqs, sinEquipos(p))
  entrar(codigo.toUpperCase(), r.testigo, 1, r.version, sinEquipos(p), eqs)
  canal?.avisar()
}
/** Sala guardada a la que se puede volver. */
export const salaPendiente = () => (sesion.tipo === 'nada' ? (ajustes().sala ?? null) : null)
/**
 * Vuelve a la sala guardada tras recargar o perder la conexión. Si mientras tanto se ha empezado otra batalla
 * en este dispositivo, no la pisa: se ofrece volver desde «Dos jugadores».
 */
export async function reconectar(aPeticion = false): Promise<boolean> {
  const s = ajustes().sala, local = partidaActual()
  if (!s || sesion.tipo !== 'nada') return false
  if (!aPeticion && s.partida && local && local.id !== s.partida && local.fase !== 'fin') return false
  if (!s.partida) { esperar(s.codigo, s.testigo); return false }
  try {
    const r = await transporte.leer(s.codigo, s.testigo, 0)
    entrar(s.codigo, s.testigo, r.lado, r.version, r.estado, r.equipos as [Equipo, Equipo])
    porReconectar = false
    return true
  } catch (e) {
    if (e instanceof ErrorRed && e.tipo === 'sala') { cambiarAjustes({ sala: null }); porReconectar = false; avisar(e.message) } else { if (!porReconectar) avisar('No se ha podido volver a la sala. Se intentará otra vez al recuperar la conexión.'); porReconectar = true; setTimeout(() => { if (porReconectar) void reconectar() }, 8000) }
    return false
  }
}
export async function cerrarSala() {
  const s = ajustes().sala, c = canal
  canal = null
  desconectar()
  if (s) await transporte.cerrar(s.codigo, s.testigo).catch(() => {})
  // Primero se borra y luego se avisa: el rival comprueba al instante que la sala ya no existe.
  c?.avisar()
  setTimeout(() => c?.cerrar(), 400)
}

/* ── por paquetes, sin servidor ── */
export function jugarPorPaquetes(lado: Lado) { desconectar(); poner({ ...vacia, tipo: 'paquetes', lado }); enlazar({ partida: partidaActual()?.id ?? '', jugada: () => {}, deshecho: () => {}, puede: permiso }) }
