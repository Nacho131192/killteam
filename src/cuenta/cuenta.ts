import { useSyncExternalStore } from 'react'
import { ajustes, alCambiarAjustes, cambiarAjustes, guardarLocal, leerLocal, type Ajustes } from '../estado/ajustes'
import { adoptar, alApuntar, copiaDe, historial, ponerDueno, ponerFichas, ponerListas, retirar } from '../estado/historial'
import { equipos } from '../estado/equipos'
import { abandonar, avisar, borrarArchivada, partidaActual } from '../estado/partida'
import { leerPartida, type Partida } from '../motor/partida'
import { explicar } from '../motor/versiones'
import { hidratar } from '../red/ligero'
import { alCambiarAcceso, caducada, credencial, recogerRetorno, salir as cerrar, type Retorno } from './acceso'
import type { FilaPerfil } from './filas'
import { nubeSupabase } from './nube'
import { Fallo, hayServidor } from './servidor'
import { Sincronizador, type EstadoNube } from './sincronizador'

export interface Perfil { alias: string; emblema: string }
export interface Cuenta { tipo: 'fuera' | 'dentro' | 'caducada'; uid: string | null; correo: string; perfil: Perfil | null; nube: EstadoNube; retorno: Retorno }
const parada: EstadoNube = { fase: 'parada', pendientes: 0, atascadas: [], ultima: null, totales: null }
let cuenta: Cuenta = { tipo: 'fuera', uid: null, correo: '', perfil: null, nube: parada, retorno: null }, sinc: Sincronizador | null = null
const oyentes = new Set<() => void>()
const poner = (c: Partial<Cuenta>) => { cuenta = { ...cuenta, ...c }; oyentes.forEach((f) => f()) }
export const useCuenta = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => cuenta)
export const cuentaActual = () => cuenta
export { hayServidor }

/* ── preferencias: viajan con la cuenta; los gráficos, por tipo de dispositivo ── */
const VIAJAN = ['volumen', 'silencio', 'ambiente', 'particulas', 'capas', 'seguir', 'ritmoIA', 'intenciones', 'nivelIA', 'distancia', 'dados'] as const
const clase = () => (matchMedia('(pointer: coarse)').matches || innerWidth < 800 ? 'movil' : 'escritorio')
const clavePerfil = (uid: string) => `hyc.perfil.${uid}`
type PerfilLocal = Pick<FilaPerfil, 'alias' | 'emblema' | 'preferencias'>
function preferencias(antes: Record<string, unknown> = {}): Record<string, unknown> { const a = ajustes(); return { ...antes, ...Object.fromEntries(VIAJAN.map((k) => [k, a[k]])), calidad: { ...(antes.calidad as object | undefined), [clase()]: a.calidad } } }
let aplicando = false
function aplicar(pref: Record<string, unknown>) {
  const c: Partial<Ajustes> = {}, a = ajustes()
  // Solo se acepta lo que tiene la forma esperada: un dato raro no puede estropear los ajustes.
  for (const k of VIAJAN) if (typeof pref[k] === typeof a[k] && pref[k] !== null) Object.assign(c, { [k]: pref[k] })
  const q = (pref.calidad as Record<string, unknown> | undefined)?.[clase()]
  if (typeof q === 'string' && ['auto', 'ultra', 'alta', 'media', 'baja', 'plano'].includes(q)) c.calidad = q as Ajustes['calidad']
  aplicando = true
  cambiarAjustes(c)
  aplicando = false
}

function abrir() {
  const c = credencial()
  sinc?.parar(); sinc = null
  const vieja = c ? null : caducada()
  if (vieja && hayServidor()) {
    const p = leerLocal<PerfilLocal | null>(clavePerfil(vieja.uid), null)
    ponerDueno(vieja.uid); poner({ tipo: 'caducada', uid: vieja.uid, correo: vieja.correo, perfil: p && { alias: p.alias, emblema: p.emblema }, nube: { ...parada, fase: 'caducada' } })
    return
  }
  if (!c || !hayServidor()) { ponerDueno(null); poner({ tipo: 'fuera', uid: null, correo: '', perfil: null, nube: parada }); return }
  const guardado = leerLocal<PerfilLocal | null>(clavePerfil(c.uid), null)
  ponerDueno(c.uid)
  sinc = new Sincronizador(c.uid, nubeSupabase, {
    fichas: () => historial().fichas, ponerFichas, listas: () => historial().listas, ponerListas, copia: copiaDe,
    perfil: () => leerLocal<PerfilLocal | null>(clavePerfil(c.uid), null),
    ponerPerfil: (p) => {
      guardarLocal(clavePerfil(c.uid), { alias: p.alias, emblema: p.emblema, preferencias: p.preferencias })
      poner({ perfil: { alias: p.alias, emblema: p.emblema } })
      if (Object.keys(p.preferencias).length) aplicar(p.preferencias); else setTimeout(() => editarPerfil({}))
    },
    leer: leerLocal, guardar: guardarLocal,
  }, nubeSupabaseCambia)
  poner({ tipo: 'dentro', uid: c.uid, correo: c.correo, perfil: guardado && { alias: guardado.alias, emblema: guardado.emblema }, nube: sinc.estado })
  void sinc.sincronizar()
}
function nubeSupabaseCambia() { if (sinc) poner({ nube: sinc.estado, tipo: sinc.estado.fase === 'caducada' ? 'caducada' : 'dentro' }) }
export function editarPerfil(c: Partial<Perfil>) {
  if (!cuenta.uid || !sinc) return
  const k = clavePerfil(cuenta.uid), v = leerLocal<PerfilLocal>(k, { alias: 'Comandante', emblema: 'kasrkin', preferencias: {} }), n = { ...v, ...c, preferencias: preferencias(v.preferencias) }
  guardarLocal(k, n)
  poner({ perfil: { alias: n.alias, emblema: n.emblema } })
  sinc.apuntar('p')
}
export const sincronizar = () => sinc?.sincronizar()
export const desatascar = () => sinc?.desatascar()
export function traspasar() { return cuenta.uid ? adoptar(cuenta.uid) : 0 }
/** Cierra la sesión. La batalla de la mesa sigue donde estaba; `limpiar` quita además los datos de la cuenta de aquí. */
export async function salir(limpiar = false) {
  const uid = cuenta.uid
  sinc?.parar()
  if (limpiar && uid) {
    // Limpiar es limpiar: también las copias completas y la mesa, si son de esta cuenta.
    const suyas = new Set(historial().fichas.filter((f) => f.dueno === uid).map((f) => f.clave))
    suyas.forEach((c) => borrarArchivada(c))
    if (suyas.has(partidaActual()?.id ?? '')) abandonar()
    retirar(uid); sinc?.olvidar(); try { localStorage.removeItem(clavePerfil(uid)) } catch { /* sin permiso */ }
  }
  await cerrar()
}
export async function borrarDatos() { const uid = cuenta.uid; if (!sinc || !uid) return; await sinc.borrarTodo(); await salir(true) }
/** Trae de la nube la copia completa de una batalla y la deja lista para abrir. */
export async function traerPartida(clave: string): Promise<Partida> {
  if (!sinc) throw new Fallo('sesion', 'Entra en tu cuenta para abrirla.')
  const x = await sinc.traer(clave)
  if (!x) throw new Fallo('aviso', 'La copia completa ya no está en la nube.')
  const l = leerPartida(x)
  if (!l.ok) throw new Fallo('aviso', explicar(l))
  return { ...l.valor, equipos: l.valor.equipos.map((e) => hidratar(e, equipos())) as Partida['equipos'] }
}
export const olvidarRetorno = () => poner({ retorno: null })

let en = false
/** Se llama una vez al arrancar. Nada de esto bloquea la app: sin red o sin cuenta, se juega igual. */
export async function iniciarCuenta() {
  if (en) return
  en = true
  alApuntar((que, ya) => { if (sinc && que) sinc.apuntar(que, ya); else if (ya) void sinc?.sincronizar() })
  alCambiarAcceso((m) => { if (m === 'caduca') { sinc?.parar(); poner({ tipo: 'caducada', nube: { ...cuenta.nube, fase: 'caducada' } }); avisar('La sesión ha caducado. Tus batallas siguen aquí; vuelve a entrar para sincronizarlas.') } else abrir() })
  window.addEventListener('online', () => void sinc?.sincronizar())
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - Date.parse(cuenta.nube.ultima ?? '2000') > 60000) void sinc?.sincronizar() })
  let reloj = 0, previa = JSON.stringify(preferencias())
  alCambiarAjustes(() => { const n = JSON.stringify(preferencias()); if (n === previa) return; previa = n; if (aplicando || !cuenta.uid) return; clearTimeout(reloj); reloj = window.setTimeout(() => editarPerfil({}), 1200) })
  if (!hayServidor()) return
  const retorno = await recogerRetorno()
  if (retorno) poner({ retorno })
  if (!sinc) abrir()
}
