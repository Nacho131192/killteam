import { useState } from 'react'
import { catalogo, equiposCompletos, useEquipos } from '../estado/equipos'
import { calidadReal, useAjustes } from '../estado/ajustes'
import { usePartida } from '../estado/partida'
import { ir } from '../estado/ruta'
import { sonar } from '../audio/sonido'
import { Boton, Particulas } from '../ui/piezas'
import { Emblema, estiloTema } from '../ui/emblemas'
import { FichaCuenta } from '../ui/escena'

export function Inicio({ onAjustes, onTutorial }: { onAjustes: () => void; onTutorial: () => void }) {
  const [abre, setAbre] = useState(false), eqs = useEquipos(), { partida } = usePartida(), a = useAjustes(), viva = partida && !partida.instruccion && partida.fase !== 'fin' ? partida : null
  /** El portón se abre y deja ver el siguiente lugar. */
  const cruzar = (ruta: string) => { if (abre) return; setAbre(true); sonar('crear'); setTimeout(() => ir(ruta), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 950) }
  const menu: [string, () => void, string?][] = [['Perfil', () => ir('perfil')], ['Batallas', () => ir('batallas')], ['Equipos y listas', () => ir('equipos')], ['Reglas', () => ir('reglas')], ['Tutorial', onTutorial], ['Ajustes', onAjustes]]
  const listos = [...eqs.values()], resto = catalogo.filter((c) => !eqs.has(c.id))
  return (
    <main className="inicio" data-abre={abre || undefined}>
      <div className="inicio-escena" aria-hidden="true"><div className="inicio-luz" /><div className="inicio-haces" /><div className="hoja izq" /><div className="hoja der" /><div className="inicio-velo" /></div>
      {a.particulas && calidadReal(a.calidad) !== 'baja' && <Particulas cantidad={74} chispas={0.62} />}
      <div className="inicio-util fila"><FichaCuenta /><Boton icono={a.silencio ? 'silencio' : 'volumen'} aria-label="Sonido y ajustes" onClick={onAjustes} /></div>
      <div className="inicio-centro">
        <h1>Hierro y Ceniza</h1>
        <p>Tu mesa de guerra: comandos, dados, tablero y puntuación, de la primera orden a la última baja.</p>
        <button type="button" className="lingote" data-guia="crear" onClick={() => cruzar(viva ? 'partida' : 'jugar')}>{viva ? 'Continuar batalla' : 'Crear partida'}</button>
        <nav aria-label="Menú principal"><ul className="menu-principal">
          {viva && <li><button type="button" onClick={() => cruzar('jugar')}>Crear partida</button></li>}
          {menu.map(([t, f]) => <li key={t}><button type="button" onClick={() => { sonar('pulsar'); f() }}>{t}</button></li>)}
        </ul></nav>
      </div>
      <section className="inicio-equipos" aria-label="Elige tu equipo" data-guia="selector"><ul>
        {listos.map((e) => <li key={e.id} style={estiloTema(e.familia)}><button type="button" onClick={() => cruzar(`crear/${e.id}`)}><Emblema familia={e.familia} carga={e.emblema} tam={50} /><span>{e.nombre}</span>{resto.length > 0 && equiposCompletos() && <small>Listo</small>}</button></li>)}
        {resto.map((e) => <li key={e.id} data-falta style={estiloTema(e.familia)}><button type="button" onClick={() => ir(`equipos/${e.id}`)}><Emblema familia={e.familia} carga={e.emblema} tam={50} /><span>{e.nombre}</span><small>{equiposCompletos() ? 'Necesita su PDF' : 'Preparando…'}</small></button></li>)}
      </ul></section>
    </main>
  )
}
