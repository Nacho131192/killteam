import { useEffect, useState } from 'react'
import { usePartida, avisar } from './estado/partida'
import { calidadReal, useAjustes } from './estado/ajustes'
import { ir, useRuta } from './estado/ruta'
import { Boton, Particulas } from './ui/piezas'
import { Emblema } from './ui/emblemas'
import { Inicio } from './pantallas/Inicio'
import { Equipos } from './pantallas/Equipos'
import { DetalleEquipo } from './pantallas/DetalleEquipo'
import { Sala } from './pantallas/Sala'
import { reconectar } from './red/sesion'
import { Batallas } from './pantallas/Batallas'
import { Crear } from './pantallas/Crear'
import { Solo } from './pantallas/Solo'
import { Jugar } from './pantallas/Jugar'
import { Cuenta } from './pantallas/Cuenta'
import { Perfil } from './pantallas/Perfil'
import { Escena, FichaCuenta } from './ui/escena'
import { Diagnostico } from './pantallas/Diagnostico'
import { Reglas } from './pantallas/Reglas'
import { Importar } from './pantallas/Importar'
import { PantallaPartida } from './pantallas/Partida'
import { Ajustes } from './pantallas/Ajustes'
import { Tutorial, useTutorial } from './pantallas/Tutorial'

/** Cada sección agrupa sus pantallas, para que el menú sea corto y diga siempre dónde estás. */
const secciones: [string, string, string[]][] = [['jugar', 'Jugar', ['solo', 'crear', 'sala']], ['batallas', 'Batallas', []], ['equipos', 'Equipos', ['importar', 'diagnostico']], ['reglas', 'Reglas', []], ['perfil', 'Perfil', ['cuenta']]]

export function App() {
  const ruta = useRuta(), { partida, aviso } = usePartida(), a = useAjustes(), tutorial = useTutorial()
  const [ajustando, setAjustando] = useState(false)
  const [base, param] = ruta.split('/')
  useEffect(() => { window.scrollTo(0, 0) }, [base])
  // Si este dispositivo estaba en una sala, vuelve a ella solo.
  useEffect(() => { void reconectar().then((si) => { if (si && location.hash.replace(/^#\/?/, '') === '') ir('partida') }) }, [])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => avisar(null), 6000); return () => clearTimeout(t) }, [aviso])
  // Sin partida abierta no hay nada que ver en la mesa.
  useEffect(() => { if (base === 'partida' && !partida) ir('') }, [base, partida])
  const ligero = ['baja', 'plano'].includes(calidadReal(a.calidad))
  // En modo rendimiento también se aligeran sombras y desenfoques de la interfaz.
  useEffect(() => { document.documentElement.toggleAttribute('data-ligero', ligero) }, [ligero])
  const enMesa = base === 'partida' && !!partida
  return (
    <>
      <svg className="oculto-visual" aria-hidden="true"><filter id="quemado" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4" /><feDisplacementMap in="SourceGraphic" scale="11" xChannelSelector="R" yChannelSelector="G" /></filter></svg>
      {a.particulas && !ligero && base !== '' && <Particulas cantidad={enMesa ? 16 : 26} chispas={0.2} />}
      {base !== '' && !enMesa && (
        <header className="barra">
          <button type="button" className="marca" onClick={() => ir('')}><Emblema familia="leal" carga="antorcha" tam={34} /><span>Hierro y Ceniza</span></button>
          <nav aria-label="Secciones">{secciones.map(([r, t, suyas]) => <a key={r} href={`#/${r}`} aria-current={base === r ? 'page' : suyas.includes(base) ? 'true' : undefined}>{t}</a>)}</nav>
          <div className="fila">
            {partida && !partida.instruccion && partida.fase !== 'fin' && <Boton chico tono="fuerte" onClick={() => ir('partida')}>Volver a la mesa</Boton>}
            <FichaCuenta />
            <Boton icono={a.silencio ? 'silencio' : 'volumen'} aria-label="Sonido y ajustes" onClick={() => setAjustando(true)} />
          </div>
        </header>
      )}
      {base === '' ? <Inicio onAjustes={() => setAjustando(true)} onTutorial={tutorial.abrir} />
        : base === 'equipos' ? (param ? <DetalleEquipo id={param} /> : <Equipos />)
        : base === 'crear' ? <Crear inicial={param} />
        : base === 'jugar' ? <Jugar onTutorial={tutorial.abrir} />
        : base === 'cuenta' ? <Cuenta />
        : base === 'perfil' ? <Perfil vista={param} />
        : base === 'solo' ? <Solo />
        : base === 'diagnostico' ? <Diagnostico equipo={param} />
        : base === 'sala' ? <Sala key={param ?? ''} codigo={param} />
        : base === 'batallas' ? <Batallas />
        : base === 'reglas' ? <Reglas />
        : base === 'importar' ? <Importar />
        : enMesa ? <PantallaPartida p={partida} onAjustes={() => setAjustando(true)} onTutorial={tutorial.abrir} />
        : base === 'partida' ? null : <Escena arte="ceniza" titulo="Aquí solo hay ceniza" dato="Esa página no existe." volver={{ a: '', texto: 'Portada' }}>{null}</Escena>}
      {ajustando && <Ajustes onCerrar={() => setAjustando(false)} onTutorial={() => { setAjustando(false); tutorial.abrir() }} />}
      <Tutorial {...tutorial} />
      {aviso && <div className="tostada" role={aviso.startsWith('Deshecho') ? 'status' : 'alert'}>{aviso}</div>}
    </>
  )
}
