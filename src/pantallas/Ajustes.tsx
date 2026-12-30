import { calidadReal, cambiarAjustes, useAjustes, type Calidad } from '../estado/ajustes'
import { listaSonidos, sonar } from '../audio/sonido'
import { Boton, Dialogo, Interruptor } from '../ui/piezas'

export function Ajustes({ onCerrar, onTutorial }: { onCerrar: () => void; onTutorial: () => void }) {
  const a = useAjustes()
  return (
    <Dialogo titulo="Sonido y ajustes" onCerrar={onCerrar} estrecho>
      <div className="pila">
        <Interruptor activo={!a.silencio} onCambio={(v) => cambiarAjustes({ silencio: !v })}>Sonido</Interruptor>
        <label className="campo">Volumen: {Math.round(a.volumen * 100)} %<input type="range" min="0" max="1" step="0.05" value={a.volumen} disabled={a.silencio} onChange={(e) => cambiarAjustes({ volumen: +e.target.value })} onPointerUp={() => sonar('seleccionar')} /></label>
        <Interruptor activo={a.ambiente} disabled={a.silencio} onCambio={(v) => cambiarAjustes({ ambiente: v })} detalle="Viento de nave vacía y golpes lejanos">Ambiente</Interruptor>
        <fieldset className="losa pila calidad"><legend>Calidad del tablero</legend>
          <div className="fila envuelve" role="radiogroup" aria-label="Calidad del tablero">{([['auto', 'Automática'], ['alta', 'Alta'], ['media', 'Media'], ['plano', 'Plano']] as [Calidad, string][]).map(([id, t]) => <Boton key={id} chico role="radio" aria-checked={a.calidad === id} onClick={() => cambiarAjustes({ calidad: id })}>{t}</Boton>)}</div>
          <p className="ayuda">{{ alta: '3D con sombras finas, resplandor y braseros.', media: '3D más ligero, para móviles y portátiles modestos.', plano: 'Vista cenital sencilla: la que menos gasta.' }[calidadReal(a.calidad)]}{a.calidad === 'auto' ? ' Elegida según tu dispositivo.' : ''}</p></fieldset>
        <Interruptor activo={a.particulas} onCambio={(v) => cambiarAjustes({ particulas: v })} detalle="Apágalo si el dispositivo va justo">Ceniza y chispas</Interruptor>
        <details className="losa"><summary>Escuchar cada efecto</summary><div className="fila envuelve muestrario">{listaSonidos.map(([id, s]) => <Boton key={id} chico mudo disabled={a.silencio} onClick={() => sonar(id)}>{s.nombre}</Boton>)}</div></details>
        <Boton icono="ayuda" onClick={onTutorial}>Repetir el tutorial</Boton>
      </div>
    </Dialogo>
  )
}
