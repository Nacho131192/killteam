import type { CSSProperties, ReactNode } from 'react'
import { catalogo, useEquipos } from '../estado/equipos'
import { ir } from '../estado/ruta'
import { useCuenta, type Cuenta } from '../cuenta/cuenta'
import { hayServidor } from '../cuenta/servidor'
import { sonar } from '../audio/sonido'
import { Emblema } from './emblemas'
import { Boton } from './piezas'

export type Lugar = 'estrategia' | 'armeria' | 'vox' | 'archivo' | 'ceniza'
/**
 * Armazón de todas las pantallas: un lugar de fondo, la placa que dice dónde estás y, abajo,
 * siempre en las mismas esquinas, volver y la acción principal.
 */
export function Escena({ arte, titulo, dato, volver, pie, children, clase = '', estilo }: { arte: Lugar; titulo: ReactNode; dato?: ReactNode; volver?: { a: string; texto: string } | { al: () => void; texto: string }; pie?: ReactNode; children: ReactNode; clase?: string; estilo?: CSSProperties }) {
  return (
    <main className={`lugar ${clase}`} style={estilo}>
      <div key={arte} className="lugar-fondo" aria-hidden="true" style={{ backgroundImage: `url(./arte/lugar-${arte}.webp)` }} />
      <div className="lugar-cuerpo"><header className="placa"><h1>{titulo}</h1>{dato && <p>{dato}</p>}</header>{children}</div>
      {(volver || pie) && <footer className="mando"><div className="mando-dentro">{volver ? <Boton icono="atras" onClick={() => ('a' in volver ? ir(volver.a) : volver.al())}>{volver.texto}</Boton> : <span />}<div className="mando-avance">{pie}</div></div></footer>}
    </main>
  )
}
export function Lingote({ children, ...r }: React.ButtonHTMLAttributes<HTMLButtonElement>) { return <button type="button" className="lingote" {...r}>{children}</button> }

/** Nombre, familia y emblema de un equipo aunque no esté importado aquí. */
export function useEquipoVisto() {
  const eqs = useEquipos()
  return (id: string) => { const e = eqs.get(id) ?? catalogo.find((c) => c.id === id); return { nombre: e?.nombre ?? id, familia: e?.familia ?? 'leal', emblema: e?.emblema ?? 'escudo' } }
}
export const NUBE: Record<Cuenta['nube']['fase'], string> = { parada: 'Sin sincronizar', 'al-dia': 'Al día', enviando: 'Sincronizando…', 'sin-conexion': 'Sin conexión', caducada: 'Vuelve a entrar' }
/** Placa de la cuenta: siempre arriba a la derecha, con el estado de la nube a la vista. */
export function FichaCuenta() {
  const c = useCuenta(), ver = useEquipoVisto(), e = ver(c.perfil?.emblema ?? 'kasrkin')
  if (!hayServidor()) return null
  const dentro = c.tipo !== 'fuera', fase = c.nube.fase, pend = c.nube.pendientes
  return (
    <button type="button" className="ficha-cuenta" data-fase={dentro ? fase : undefined} data-guia="cuenta" onClick={() => { sonar('pulsar'); ir(dentro ? 'perfil' : 'cuenta') }}>
      <Emblema familia={dentro ? e.familia : 'forja'} carga={dentro ? e.emblema : 'llave'} tam={34} />
      <span><strong>{dentro ? (c.perfil?.alias ?? 'Mi cuenta') : 'Entrar'}</strong><small>{!dentro ? 'Guarda tu progreso' : fase === 'sin-conexion' && pend ? `${pend} por subir` : NUBE[fase]}</small></span>
    </button>
  )
}
