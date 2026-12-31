import { memo, useId, useState } from 'react'
import type { Atributo, Cabeza } from '../tipos'
import { useRetrato } from '../estado/retratos'
import { temaDe } from './emblemas'

/**
 * Busto grabado original para cada agente: una cabeza, unos hombros y el atributo de su oficio.
 * Si cargas una imagen propia, esa sustituye al busto en toda la app.
 */
export const cabezas: Record<Cabeza, { sombra: string; luz: string; ojos: string }> = {
  casco: { sombra: 'M33 48C32 28 40 17 50 17s18 11 17 31l3 5-4 3-1 12-8 9H43l-8-9-1-12-4-3Z', luz: 'M37 46c0-15 5-24 13-25-4 6-6 14-6 25Zm-1 5h28v3H36Zm8 17h12v2H44Zm1 4h10v2H45Z', ojos: 'M38 57h10l-2 5h-6Zm14 0h10l-2 5h-6Z' },
  mascara: { sombra: 'M32 46c0-18 8-28 18-28s18 10 18 28l2 10-6 7 1 8-7 9-8 3-8-3-7-9 1-8-6-7Z', luz: 'M36 44c1-12 6-20 13-21-4 6-6 13-6 21Zm9 24h10v9l-5 3-5-3Zm-9-2 5 3-1 6-4-4Zm28 0-5 3 1 6 4-4Z', ojos: 'M36 51a6 6 0 0 1 12 0v2a6 6 0 0 1-12 0Zm16 0a6 6 0 0 1 12 0v2a6 6 0 0 1-12 0Z' },
  yelmo: { sombra: 'M50 12l5 7c9 3 14 11 14 24v22l-9 15H40l-9-15V43c0-13 5-21 14-24Z', luz: 'M48 20h4v26h-4ZM36 42c0-9 3-15 9-18-3 6-4 12-4 18Zm6 26h2v7h-2Zm5 0h2v9h-2Zm5 0h2v9h-2Zm5 0h2v7h-2Z', ojos: 'M35 50l13 4v5l-13-4Zm30 0-13 4v5l13-4Z' },
  capucha: { sombra: 'M50 11c15 7 25 22 26 44l-6 23H30l-6-23c1-22 11-37 26-44Z', luz: 'M50 17c-9 6-16 18-18 35l-3 4c0-18 8-32 21-39Zm0 11c9 6 13 15 13 27l-6 15H43l-6-15c0-12 4-21 13-27Z', ojos: 'M41 53l7 2-1 4-6-2Zm18 0-7 2 1 4 6-2Z' },
  bestia: { sombra: 'M30 34 17 24l4 22 9 6-1 16 9 12h24l9-12-1-16 9-6 4-22-13 10c-5-9-11-13-20-13s-15 4-20 13Z', luz: 'M35 37c4-7 9-11 14-11-4 4-7 8-8 13Zm2 33 3-12 3 12Zm20 0 3-12 3 12Zm-13 1h12v3H44Z', ojos: 'M36 45l12 5-2 4-10-4Zm28 0-12 5 2 4 10-4Z' },
  cresta: { sombra: 'M50 3c5 9 8 17 8 24 7 6 9 15 8 27l-7 21-9 7-9-7-7-21c-1-12 1-21 8-27 0-7 3-15 8-24Z', luz: 'M49 9v24h2V9c3 8 4 16 3 24l4 6c-5-3-11-3-16 0l4-6c-1-8 0-16 3-24Zm1 57 4 3-4 9-4-9Z', ojos: 'M37 48l11 6-2 4-8-5Zm26 0-11 6 2 4 8-5Z' },
  automata: { sombra: 'M36 20h28l7 11v25l-7 7v15H36V63l-7-7V31Z', luz: 'M39 24h12l-3 5H37Zm1 42h20v2H40Zm0 5h20v2H40ZM31 36h3v16h-3Zm35 0h3v16h-3Z', ojos: 'M44 43a8 8 0 1 0 .1 0Zm17 2a4 4 0 1 0 .1 0Z' },
  enjambre: { sombra: 'M50 13c14 0 22 12 22 26 0 9-3 14-7 18l1 14-7 11H41l-7-11 1-14c-4-4-7-9-7-18 0-14 8-26 22-26Z', luz: 'M41 21c-5 4-8 11-8 19 3-7 6-13 11-18Zm8-3h2v24h-2Zm9 3c5 4 8 11 8 19-3-7-6-13-11-18ZM43 69h2v8h-2Zm6 0h2v10h-2Zm6 0h2v8h-2Z', ojos: 'M34 47l12 4-1 5c-6 0-10-3-11-9Zm32 0-12 4 1 5c6 0 10-3 11-9Z' },
}
const hombros: Record<Cabeza, string> = {
  casco: 'M6 100V88c2-10 12-15 26-18l6 8h24l6-8c14 3 24 8 26 18v12Z', mascara: 'M4 100V86c4-9 14-13 27-16l7 10h24l7-10c13 3 23 7 27 16v14Z',
  yelmo: 'M0 100V82c1-12 13-18 27-17l12 13h22l12-13c14-1 26 5 27 17v18Z', capucha: 'M10 100c0-13 8-22 20-27l20 9 20-9c12 5 20 14 20 27Z',
  bestia: 'M0 100V80c4-10 14-14 26-14l12 13h24l12-13c12 0 22 4 26 14v20Z', cresta: 'M10 100V90l-6-20 28 4 8 6h20l8-6 28-4-6 20v10Z',
  automata: 'M8 100V80l22-8h40l22 8v20Z', enjambre: 'M2 100c0-8 4-20 14-26l-6-10 22 9 6 7h24l6-7 22-9-6 10c10 6 14 18 14 26Z',
}
const oficios: Record<Atributo, string> = {
  mando: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.700 19.400l1.200-6L3.400 9.300l6-.7Z', medico: 'M9.500 3h5v6.500H21v5h-6.500V21h-5v-6.500H3v-5h6.500Z',
  bomba: 'M15 3l2 2 2-1 1 1-2 3a7.500 7.500 0 1 1-4-3Zm-5 6a4.500 4.500 0 0 0-3 4h2a2.500 2.500 0 0 1 2-2Z', mira: 'M11 2h2v3a7 7 0 0 1 6 6h3v2h-3a7 7 0 0 1-6 6v3h-2v-3a7 7 0 0 1-6-6H2v-2h3a7 7 0 0 1 6-6Zm1 5a5 5 0 1 0 .1 0Zm-1 3h2v1h1v2h-1v1h-2v-1h-1v-2h1Z',
  fuego: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.500-4.500 2.500-6.500.5 1.500 1 2 2 2.500C11 7 10.500 5 12 2Zm0 11c-2 2-2 5 0 5s2-3 0-5Z', ojo: 'M1.500 12C5 7 8 5 12 5s7 2 10.500 7C19 17 16 19 12 19s-7-2-10.500-7ZM12 8a4 4 0 1 0 .1 0Z',
  voz: 'M4 9h4l6-5v16l-6-5H4Zm12.500-1.500 1.500-1.500a8 8 0 0 1 0 12l-1.500-1.500a6 6 0 0 0 0-9Z', estandarte: 'M5 2h2v1h12l-3 4.500L19 12H7v10H5Z',
  hoja: 'M20 3c-1 6-4 10-9 13l2 2-1.500 1.500L9 17l-4 4-2-2 4-4-2.500-2.500L6 11l2 2c3-5 6-8 12-10Z', arcano: 'M12 2 21 18H3Zm0 5-5 9h10Zm0 4a2 2 0 1 0 .1 0Z',
  escudo: 'M12 2c3 2 6 3 9 3 0 8-3 14-9 17-6-3-9-9-9-17 3 0 6-1 9-3Zm0 4c-1.500 1-3 1.500-5 2 0 5 2 8 5 10Z', garra: 'M4 3c5 4 6 9 5 16C5 15 3 9 4 3Zm6-1c4 5 4 12 2 20-2-7-3-13-2-20Zm9 1c1 6-1 12-5 16-1-7 0-12 5-16Z',
  engranaje: 'M10 2h4l.5 3 2 1L19 4.500l2.500 3L20 10l.5 2 2 1-1 4-3-.5-1.500 1.500.5 3-4 1-1.500-2.500h-1.500L9 22l-4-1.500.5-3L4 16l-3 .5L.5 13l2.500-1.500.5-2L1.500 7 4 4.500 7 6l2.500-1Zm2 6.500a3.500 3.500 0 1 0 .1 0Z', fusil: 'M2 9h12V7h2v2h6v2h-5l-1 2h-4l-2 6H6l1.500-6H5l-3 2Z',
}

export function IconoOficio({ oficio, tam = 18 }: { oficio: Atributo; tam?: number }) {
  return <svg viewBox="0 0 24 24" width={tam} height={tam} fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d={oficios[oficio] ?? oficios.fusil} /></svg>
}

/** Contenido SVG del busto en un lienzo de 100 × 100. Sirve igual dentro del tablero. */
export function Busto({ cabeza, familia, semilla = 0 }: { cabeza: Cabeza; familia: string; semilla?: number }) {
  const t = temaDe(familia), id = useId().replace(/[^a-zA-Z0-9]/g, ''), c = cabezas[cabeza] ?? cabezas.casco
  return (
    <g>
      <defs>
        <radialGradient id={`${id}f`} cx=".5" cy=".36" r=".72"><stop offset="0" stopColor={t.acento} stopOpacity=".78" /><stop offset=".5" stopColor={t.fondo} /><stop offset="1" stopColor="#0c0b0b" /></radialGradient>
        <linearGradient id={`${id}p`} x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stopColor="#6d6a66" /><stop offset=".4" stopColor={t.tela} /><stop offset="1" stopColor="#0b0b0c" /></linearGradient>
        <pattern id={`${id}h`} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(52)"><path d="M0 0V3" stroke="#000" strokeWidth="1.100" /></pattern>
      </defs>
      <rect width="100" height="100" fill={`url(#${id}f)`} />
      {/* Rayos grabados: giran un poco en cada agente para que no haya dos fondos iguales. */}
      <g stroke={t.vivo} strokeOpacity=".26" strokeWidth="1" transform={`rotate(${(semilla * 37) % 15} 50 46)`}>
        {Array.from({ length: 24 }, (_, i) => <path key={i} d={`M50 ${i % 2 ? 6 : 1}V${i % 2 ? 12 : 13}`} transform={`rotate(${i * 15} 50 46)`} />)}
      </g>
      <circle cx="50" cy="46" r="35" fill="none" stroke={t.vivo} strokeOpacity=".32" strokeWidth="1.200" />
      <path d={hombros[cabeza]} fill={`url(#${id}p)`} stroke="#050505" strokeWidth="1.600" />
      <path d={hombros[cabeza]} fill={`url(#${id}h)`} opacity=".24" />
      <path d={c.sombra} fill="#050505" transform="translate(1.500 2.500)" opacity=".6" />
      <path d={c.sombra} fill={`url(#${id}p)`} stroke="#050505" strokeWidth="1.600" strokeLinejoin="round" />
      <path d="M50 8H84V86H50Z" fill={`url(#${id}h)`} opacity=".38" clipPath={`url(#${id}k)`} />
      <clipPath id={`${id}k`}><path d={c.sombra} /></clipPath>
      <path d={c.luz} fill={t.filo} opacity=".5" />
      <path d={c.ojos} fill="#050505" stroke="#050505" strokeWidth="2" />
      <path d={c.ojos} fill={t.vivo} />
    </g>
  )
}

export interface DatosRetrato { equipo: string; agente: string; familia: string; cabeza: Cabeza; semilla?: number }

/** Imagen cargada por el usuario o, si falta o no se puede leer, el busto grabado. */
export const ContenidoRetrato = memo(function ContenidoRetrato({ equipo, agente, familia, cabeza, semilla }: DatosRetrato) {
  const url = useRetrato(equipo, agente)
  const [rota, setRota] = useState<string | null>(null)
  if (url && rota !== url) return <image href={url} width="100" height="100" preserveAspectRatio="xMidYMid slice" onError={() => setRota(url)} />
  return <Busto cabeza={cabeza} familia={familia} semilla={semilla} />
})

/** Medallón relicario: el mismo retrato en fichas, turnos, paneles y tablero. */
export function Medallon({ tam = 56, oficio, caida, orden, usado, ...d }: DatosRetrato & { tam?: number; oficio?: Atributo; caida?: boolean; orden?: 'ocultar' | 'trabar'; usado?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''), t = temaDe(d.familia)
  return (
    <span className="medallon" data-caida={caida || undefined} data-usado={usado || undefined} style={{ width: tam, height: tam, ['--acento' as string]: t.acento }}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><clipPath id={id}><circle cx="50" cy="50" r="49" /></clipPath><g clipPath={`url(#${id})`}><ContenidoRetrato {...d} /></g></svg>
      <span className="medallon-aro" />
      {oficio && tam >= 44 && <span className="medallon-oficio"><IconoOficio oficio={oficio} tam={Math.round(tam * 0.22)} /></span>}
      {orden && <span className="medallon-orden" data-orden={orden} />}
      {caida && <svg className="medallon-tachado" viewBox="0 0 100 100" aria-hidden="true"><path d="M18 18 82 82M82 18 18 82" /></svg>}
    </span>
  )
}
