import { calidadReal, cambiarAjustes, useAjustes, type Calidad } from '../estado/ajustes'
import { ir } from '../estado/ruta'
import { listaSonidos, sonar } from '../audio/sonido'
import { Boton, Dialogo, Interruptor } from '../ui/piezas'

const NIVELES: [Calidad, string][] = [['auto', 'Automático'], ['ultra', 'Ultra AAA'], ['alta', 'Alto'], ['media', 'Equilibrado'], ['baja', 'Mesa'], ['plano', 'Plano']]
const DETALLE = {
  ultra: 'Todo al máximo: luz que atraviesa el aire y se corta en los muros, oclusión y refracción en tiempo real, miniaturas con mapas de 2K, sombras de 4096 puntos y profundidad de campo. Para tarjetas gráficas dedicadas.',
  alta: 'Materiales PBR completos, entorno HDR, resplandor, luz volumétrica, niebla y mapas de 1K. Para ordenadores normales.',
  media: 'Miniaturas y escenografía con sombras y desgaste, sin postprocesado. Para móviles y portátiles.',
  baja: 'Modo mesa: 3D sin sombras proyectadas, que baja la resolución solo si hace falta.',
  plano: 'Vista cenital sencilla: la que menos gasta.',
}
const CAPAS = [['minis', 'Miniaturas esculpidas', 'Una escultura propia por agente. Apagado, el recorte con su retrato'], ['standees', 'Recortes con retrato', 'Se usan si apagas las miniaturas. Apagado, solo el medallón'], ['atmosfera', 'Atmósfera', 'Haces de luz, niebla, vapor, estandartes y ceniza en suspensión'], ['post', 'Revelado de cámara', 'Resplandor, oclusión, enfoque y etalonaje'], ['cine', 'Cámara de cine', 'Se acerca a cada baja y vuelve sola'], ['accion', 'Encuadre de acción', 'Sigue cada disparo y cada combate, y vuelve a tu vista']] as const
export function Ajustes({ onCerrar, onTutorial }: { onCerrar: () => void; onTutorial: () => void }) {
  const a = useAjustes(), real = calidadReal(a.calidad)
  return (
    <Dialogo titulo="Sonido y ajustes" onCerrar={onCerrar} estrecho>
      <div className="pila">
        <Interruptor activo={!a.silencio} onCambio={(v) => cambiarAjustes({ silencio: !v })}>Sonido</Interruptor>
        <label className="campo">Volumen: {Math.round(a.volumen * 100)} %<input type="range" min="0" max="1" step="0.05" value={a.volumen} disabled={a.silencio} onChange={(e) => cambiarAjustes({ volumen: +e.target.value })} onPointerUp={() => sonar('seleccionar')} /></label>
        <Interruptor activo={a.ambiente} disabled={a.silencio} onCambio={(v) => cambiarAjustes({ ambiente: v })} detalle="Viento de nave vacía y golpes lejanos">Ambiente</Interruptor>
        <fieldset className="losa pila calidad"><legend>Gráficos</legend>
          <div className="fila envuelve" role="radiogroup" aria-label="Gráficos">{NIVELES.map(([id, t]) => <Boton key={id} chico role="radio" aria-checked={a.calidad === id} onClick={() => cambiarAjustes({ calidad: id })}>{t}</Boton>)}</div>
          <p className="ayuda">{a.calidad === 'auto' && <strong>{NIVELES.find(([id]) => id === real)![1]}, elegido según tu dispositivo. </strong>}{DETALLE[real]}</p>
          {real !== 'plano' && CAPAS.map(([k, t, d]) => { const no = k === 'post' ? !['ultra', 'alta'].includes(real) : k === 'atmosfera' && real === 'baja'; return <Interruptor key={k} activo={(k === 'minis' ? a.visual.minis !== false : !!a.visual[k]) && !no} disabled={no} onCambio={(v) => cambiarAjustes({ visual: { ...a.visual, [k]: v } })} detalle={no ? 'No disponible en este nivel' : d}>{t}</Interruptor> })}</fieldset>
        <Interruptor activo={a.dados === 'bandeja'} disabled={real === 'plano'} onCambio={(v) => cambiarAjustes({ dados: v ? 'bandeja' : 'rapidos' })} detalle={real === 'plano' ? 'En la vista plana el resultado sale al momento' : 'Un toque en la bandeja salta al resultado. Apagado, sale al momento'}>Ver rodar los dados</Interruptor>
        <Interruptor activo={a.distancia} onCambio={(v) => cambiarAjustes({ distancia: v })} detalle="Marcador, heridas y botones más grandes, con la tableta en el centro de la mesa">Leer desde lejos</Interruptor>
        <Interruptor activo={a.particulas && calidadReal(a.calidad) !== 'baja'} disabled={calidadReal(a.calidad) === 'baja'} onCambio={(v) => cambiarAjustes({ particulas: v })} detalle="Apágalo si el dispositivo va justo">Ceniza y chispas</Interruptor>
        <details className="losa"><summary>Escuchar cada efecto</summary><div className="fila envuelve muestrario">{listaSonidos.map(([id, s]) => <Boton key={id} chico mudo disabled={a.silencio} onClick={() => sonar(id)}>{s.nombre}</Boton>)}</div></details>
        <Boton icono="ayuda" onClick={onTutorial}>Repetir el tutorial</Boton>
        <Boton icono="lupa" onClick={() => { onCerrar(); ir('diagnostico') }}>Revisar los datos</Boton>
        <p className="ayuda cifra">Versión {__VERSION_APP__}, compilación {__COMPILACION__}</p>
      </div>
    </Dialogo>
  )
}
