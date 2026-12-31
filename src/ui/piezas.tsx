import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Arma } from '../tipos'
import { leer, type Dado as DadoT } from '../motor/dados'
import type { Explicacion } from '../motor/glosario'
import { sonar } from '../audio/sonido'
import { Icono, type NombreIcono } from './iconos'
import { ReglasArma } from './reglas'

export function Boton({ icono, chico, tono, className = '', children, onClick, mudo, ...r }: { icono?: NombreIcono; chico?: boolean; tono?: 'fuerte' | 'peligro'; mudo?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`boton ${tono ?? ''} ${chico ? 'chico' : ''} ${icono && !children ? 'icono' : ''} ${className}`} onClick={(e) => { if (!mudo) sonar('pulsar'); onClick?.(e) }} {...r}>
      {icono && <Icono n={icono} tam={chico ? 18 : 22} />}{children}
    </button>
  )
}
export function Interruptor({ activo, onCambio, children, detalle, disabled }: { activo: boolean; onCambio: (v: boolean) => void; children: ReactNode; detalle?: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={activo} disabled={disabled} className="interruptor" onClick={() => { sonar('pulsar'); onCambio(!activo) }}><span>{children}{detalle && <small>{detalle}</small>}</span></button>
}
/** Diálogo nativo: atrapa el foco y se cierra con Escape. */
export function Dialogo({ titulo, onCerrar, children, estrecho, guia, fijo, sigue }: { /** Al cambiar, baja hasta el botón del paso siguiente si no se ve */ sigue?: unknown; titulo: ReactNode; onCerrar: () => void; children: ReactNode; estrecho?: boolean; guia?: string; /** No se puede cerrar sin terminar lo que contiene */ fijo?: boolean }) {
  const r = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = r.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  useEffect(() => { if (sigue === undefined) return; const t = setTimeout(() => { const xs = r.current?.querySelectorAll('.boton.fuerte:not(:disabled), .boton.peligro:not(:disabled)'); xs?.[xs.length - 1]?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, 60); return () => clearTimeout(t) }, [sigue])
  return (
    <dialog ref={r} className={`dialogo ${estrecho ? 'estrecho' : ''} ${fijo ? 'asalto' : ''}`} data-guia={guia} onCancel={(e) => { e.preventDefault(); onCerrar() }} onClick={(e) => { if (e.target === r.current) onCerrar() }}>
      <div className="plancha"><div className="dialogo-cab"><h2>{titulo}</h2>{!fijo && <Boton icono="cerrar" aria-label="Cerrar" onClick={onCerrar} />}</div>{children}</div>
    </dialog>
  )
}
const pips: Record<number, [number, number][]> = {
  1: [[12, 12]], 2: [[7, 7], [17, 17]], 3: [[6.5, 6.5], [12, 12], [17.5, 17.5]], 4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[6.5, 6.5], [17.500, 6.500], [12, 12], [6.500, 17.500], [17.500, 17.500]], 6: [[7, 5.500], [17, 5.500], [7, 12], [17, 12], [7, 18.500], [17, 18.500]],
}
export function Dado({ dado, objetivo, critico = 6, elegido, onClick, retraso = 0, tirada = 0, etiqueta }: { dado: DadoT; objetivo: number; critico?: number; elegido?: boolean; onClick?: () => void; retraso?: number; tirada?: number; etiqueta?: string }) {
  const r = leer(dado, objetivo, critico), texto = dado.valor === null ? 'Guardado sin tirar' : `${dado.valor}, ${r === 'critico' ? 'crítico' : r}`
  return (
    <button key={tirada} type="button" className="dado rueda" style={{ animationDelay: `${retraso}ms` }} data-r={r} data-auto={dado.valor === null || undefined} data-repetido={dado.repetido || undefined} data-elegido={elegido || undefined}
      aria-label={`${etiqueta ?? 'Dado'}: ${texto}`} aria-pressed={elegido} disabled={!onClick} onClick={onClick}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{dado.valor === null ? <path d="M12 2c3 2 6 3 9 3 0 8-3 14-9 17C6 19 3 13 3 5c3 0 6-1 9-3Z" /> : pips[dado.valor].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.500" />)}</svg>
    </button>
  )
}
export function Contador({ valor, onCambio, min = 0, max = 99, etiqueta }: { valor: number; onCambio: (v: number) => void; min?: number; max?: number; etiqueta: string }) {
  return (
    <span className="contador" role="group" aria-label={etiqueta}>
      <Boton chico icono="menos" aria-label={`Restar: ${etiqueta}`} disabled={valor <= min} onClick={() => onCambio(valor - 1)} />
      <output className="cifra">{valor}</output>
      <Boton chico icono="mas" aria-label={`Sumar: ${etiqueta}`} disabled={valor >= max} onClick={() => onCambio(valor + 1)} />
    </span>
  )
}
/** Tabla de armas. Si recibe onElegir, cada fila es seleccionable. */
export function Armas({ armas, elegida, onElegir, desactivada, propias, penaliza = 0 }: { armas: Arma[]; /** Textos de la ficha que explican las reglas únicas de estas armas */ propias?: Explicacion[]; elegida?: string; onElegir?: (a: Arma) => void; desactivada?: (a: Arma) => string | null; /** Cuánto empeora ahora su Impactar */ penaliza?: number }) {
  return (
    <table className="armas">
      <thead><tr><th scope="col">Arma</th><th scope="col"><abbr title="Ataques">Ata.</abbr></th><th scope="col"><abbr title="Impactar">Imp.</abbr></th><th scope="col">Daño</th></tr></thead>
      <tbody>{armas.map((a) => {
        const no = desactivada?.(a) ?? null
        return (
          <tr key={a.id} data-elegida={elegida === a.id || undefined} data-no={no ? true : undefined}>
            <th scope="row">
              <span className="arma-nombre"><Icono n={a.tipo === 'distancia' ? 'disparar' : 'combatir'} tam={18} />{onElegir ? <button type="button" disabled={!!no} aria-pressed={elegida === a.id} onClick={() => { sonar('seleccionar'); onElegir(a) }}>{a.nombre}</button> : a.nombre}</span>
              {(a.reglas.length > 0 || no) && <span className="arma-reglas"><ReglasArma reglas={a.reglas} propias={propias} />{no && <em> {no}</em>}</span>}
            </th>
            <td className="cifra">{a.ataques}</td><td className="cifra" data-peor={penaliza || undefined}>{Math.min(6, a.impactar + penaliza)}+</td><td className="cifra">{a.dano[0] || a.dano[1] ? `${a.dano[0]}/${a.dano[1]}` : <abbr title="Lo explica su regla">*</abbr>}</td>
          </tr>
        )
      })}</tbody>
    </table>
  )
}
/** Ceniza y chispas en suspensión. Se detiene con la pestaña oculta. */
export function Particulas({ cantidad = 46, chispas = 0.4 }: { cantidad?: number; chispas?: number }) {
  const r = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = r.current!, x = c.getContext('2d')!, k = Math.min(2, devicePixelRatio)
    let w = 0, h = 0, id = 0, antes = performance.now()
    const medir = () => { w = c.clientWidth; h = c.clientHeight; c.width = w * k; c.height = h * k; x.setTransform(k, 0, 0, k, 0, 0) }
    const nace = (todo: boolean) => { const brasa = Math.random() < chispas; return { x: Math.random() * w, y: todo ? Math.random() * h : brasa ? h + 8 : -8, v: brasa ? -(16 + Math.random() * 34) : 7 + Math.random() * 13, o: Math.random() * 7, r: brasa ? 0.7 + Math.random() * 1.300 : 0.8 + Math.random() * 1.900, brasa, a: 0.25 + Math.random() * 0.5 } }
    medir()
    const ps = Array.from({ length: cantidad }, () => nace(true))
    const pinta = (t: number) => {
      const dt = Math.min(0.05, (t - antes) / 1000); antes = t
      x.clearRect(0, 0, w, h)
      ps.forEach((p, i) => {
        p.y += p.v * dt; p.o += dt; p.x += Math.sin(p.o * (p.brasa ? 1.700 : 0.7)) * (p.brasa ? 13 : 9) * dt
        if (p.y < -12 || p.y > h + 12) ps[i] = nace(false)
        x.globalAlpha = p.a * (p.brasa ? 0.6 + Math.sin(p.o * 9) * 0.4 : 0.55)
        x.fillStyle = p.brasa ? '#ffb45e' : '#b9b2a4'
        x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill()
      })
      id = requestAnimationFrame(pinta)
    }
    const vista = () => { cancelAnimationFrame(id); if (!document.hidden) { antes = performance.now(); id = requestAnimationFrame(pinta) } }
    vista()
    const ro = new ResizeObserver(medir)
    ro.observe(c)
    document.addEventListener('visibilitychange', vista)
    return () => { cancelAnimationFrame(id); ro.disconnect(); document.removeEventListener('visibilitychange', vista) }
  }, [cantidad, chispas])
  return <canvas ref={r} className="particulas" aria-hidden="true" />
}
/** Pide confirmación en el propio botón: el segundo toque ejecuta. */
export function BotonSeguro({ children, seguro, onConfirmar, ...r }: { children: ReactNode; seguro: string; onConfirmar: () => void } & Omit<React.ComponentProps<typeof Boton>, 'onClick'>) {
  const [arma, setArma] = useState(false)
  useEffect(() => { if (!arma) return; const t = setTimeout(() => setArma(false), 4000); return () => clearTimeout(t) }, [arma])
  return <Boton {...r} tono={arma ? 'peligro' : r.tono} onClick={() => (arma ? (setArma(false), onConfirmar()) : setArma(true))}>{arma ? seguro : children}</Boton>
}
