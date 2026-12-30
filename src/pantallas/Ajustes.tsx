import { cambiarAjustes, useAjustes } from '../estado/ajustes'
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
        <Interruptor activo={a.particulas} onCambio={(v) => cambiarAjustes({ particulas: v })} detalle="Apágalo si el dispositivo va justo">Ceniza y chispas</Interruptor>
        <details className="losa"><summary>Escuchar cada efecto</summary><div className="fila envuelve muestrario">{listaSonidos.map(([id, s]) => <Boton key={id} chico mudo disabled={a.silencio} onClick={() => sonar(id)}>{s.nombre}</Boton>)}</div></details>
        <Boton icono="ayuda" onClick={onTutorial}>Repetir el tutorial</Boton>
      </div>
    </Dialogo>
  )
}
