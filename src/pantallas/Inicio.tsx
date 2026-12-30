import { useState } from 'react'
import { catalogo, useEquipos } from '../estado/equipos'
import { calidadReal, useAjustes } from '../estado/ajustes'
import { usePartida } from '../estado/partida'
import { ir } from '../estado/ruta'
import { sonar } from '../audio/sonido'
import { Boton, Particulas } from '../ui/piezas'
import { Emblema, estiloTema } from '../ui/emblemas'

export function Inicio({ onAjustes, onTutorial }: { onAjustes: () => void; onTutorial: () => void }) {
  const [abre, setAbre] = useState(false), eqs = useEquipos(), { partida } = usePartida(), a = useAjustes()
  const crear = (equipo?: string) => {
    if (abre) return
    setAbre(true)
    sonar('crear')
    setTimeout(() => ir(equipo ? `crear/${equipo}` : 'crear'), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1150)
  }
  const listos = [...eqs.values()]
  const resto = catalogo.filter((c) => !eqs.has(c.id))
  return (
    <main className="inicio" data-abre={abre || undefined}>
      <div className="inicio-escena" aria-hidden="true">
        <div className="inicio-luz" />
        <div className="inicio-haces" />
        <div className="hoja izq" /><div className="hoja der" />
        <div className="inicio-velo" />
      </div>
      {a.particulas && calidadReal(a.calidad) !== 'baja' && <Particulas cantidad={74} chispas={0.62} />}
      <div className="inicio-util fila">
        <Boton icono={a.silencio ? 'silencio' : 'volumen'} aria-label="Sonido y ajustes" onClick={onAjustes} />
      </div>
      <div className="inicio-centro">
        <h1>Hierro y Ceniza</h1>
        <p>Tu mesa de guerra: comandos, dados, tablero y puntuación, de la primera orden a la última baja.</p>
        <button type="button" className="lingote" data-guia="crear" onClick={() => crear()}>Crear partida</button>
        <div className="fila envuelve inicio-otros">
          {partida && !partida.instruccion && <Boton tono="fuerte" icono="siguiente" onClick={() => ir('partida')}>Continuar «{partida.nombre}»</Boton>}
          <Boton tono="fuerte" icono="disparar" data-guia="solo" onClick={() => ir('solo')}>Un jugador contra la IA</Boton>
          <Boton icono="enlace" data-guia="dos" onClick={() => ir('sala')}>Dos jugadores</Boton>
          <Boton icono="ayuda" onClick={onTutorial}>Tutorial</Boton>
          <Boton icono="registro" onClick={() => ir('batallas')}>Batallas</Boton>
          <Boton icono="libro" onClick={() => ir('reglas')}>Reglas</Boton>
          <Boton icono="escudo" onClick={() => ir('equipos')}>Los 50 equipos</Boton>
        </div>
      </div>
      <section className="inicio-equipos" aria-label="Elige tu equipo" data-guia="selector">
        <ul>
          {listos.map((e) => <li key={e.id} style={estiloTema(e.familia)}><button type="button" onClick={() => crear(e.id)}><Emblema familia={e.familia} carga={e.emblema} tam={58} /><span>{e.nombre}</span><small>Listo para jugar</small></button></li>)}
          {resto.map((e) => <li key={e.id} data-falta style={estiloTema(e.familia)}><button type="button" onClick={() => ir(`equipos/${e.id}`)}><Emblema familia={e.familia} carga={e.emblema} tam={58} /><span>{e.nombre}</span><small>Necesita su PDF</small></button></li>)}
        </ul>
      </section>
    </main>
  )
}
