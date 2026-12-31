import { useId } from 'react'
import type { Atributo, Cabeza } from '../tipos'
import { temaDe } from './emblemas'
import { cabezas } from './Retrato'

/** Lienzo de la figura de cuerpo entero: x, y, ancho y alto. Los pies tocan la línea de abajo. */
export const LIENZO = [-10, -24, 120, 176] as const
const PESADOS: Cabeza[] = ['casco', 'yelmo', 'bestia']

/** Arma y equipo de cada oficio. `atras` va detrás del cuerpo; `delante`, sobre el pecho. */
interface Equipo { atras?: string; brillo?: string; delante: string; canto?: string; luz?: string; manos: [number, number][] }
const FUSIL = 'M8 90l3-9 17-4 4-6 20-5 3 3 26-7 1-4 5-1 1 4 13-3 1 4-13 4 1 3-28 8-3 5-9 3 3 13-8 2-5-13-12 3-2 5Z'
const equipos: Record<Atributo, Equipo> = {
  fusil: { delante: FUSIL, canto: 'M30 74l22-6M56 68l25-7M40 79l4 10', luz: 'M46 69l5-1 1 3-5 1Z', manos: [[33, 83], [66, 72]] },
  mira: { delante: 'M0 92l4-10 18-4 6-7 22-6 34-9 1-4 6-1 1 3 16-4 1 3-16 5 1 3-39 11-4 5-9 3 2 10-7 2-4-11-12 3-6 7Z', canto: 'M34 63l-1-7 24-6 2 7ZM30 73l24-7M58 64l30-8', luz: 'M56 50l5-1 1 7-5 1Z', manos: [[30, 82], [68, 68]] },
  fuego: { atras: 'M20 44h14v44H20ZM66 44h14v44H66Z', delante: 'M12 92l2-12 16-5 24-6 3-6 24-6 2 4 8-2 3 8-8 4 1 4-24 7-4 5-12 3 2 12-9 2-3-13-12 4-3 4Z', canto: 'M26 76c10 14 24 14 36 0M58 66l22-6', luz: 'M91 55c6-6 4-10 12-14-1 6 6 8 1 15 1 4-6 8-10 6Z', manos: [[34, 86], [66, 74]] },
  bomba: { delante: 'M10 92l3-11 17-5 4-7 14-4a9 9 0 0 1 17-4l17-4 3 13-18 5a9 9 0 0 1-16 4l-8 2 2 12-8 2-3-12-13 4-4 6Z', canto: 'M57 58v16M51 60l12 11M50 70l14-8M68 60l14-4', luz: 'M80 55l5-1 2 11-4 1Z', manos: [[33, 85], [72, 74]] },
  mando: { delante: 'M84 78l-3-5 4-3 5 1 17-83 3-6 1 7-14 82 5 3-1 4-6 0-2 9-6-1 1-9ZM4 92l2-8 20-4 1-5 6-1 2 9-9 4-1 9-6 1-2-8-9 4Z', canto: 'M93 66L107-8M8 86l22-5', luz: 'M89 73l7 2-1 4-7-2Z', manos: [[24, 90], [90, 82]] },
  medico: { atras: 'M22 40h56v42H22Z', delante: 'M4 90l2-8 20-4 1-5 6-1 2 9-9 4-1 9-6 1-2-8-9 4ZM66 72h30v24H66Z', canto: 'M8 84l22-5M70 76h22v16H70Z', luz: 'M78 77h6v5h5v5h-5v5h-6v-5h-5v-5h5Z', manos: [[24, 88], [80, 71]] },
  hoja: { delante: 'M20 104l-6-6 8-7-5-7 5-4 6 6L92 8l9-10-5 14-60 77 7 6-4 5-7-5-7 8Z', canto: 'M34 84L95 5M22 94l8 8', luz: 'M27 87l4 4-3 3-4-4Z', manos: [[24, 96], [38, 82]] },
  estandarte: { atras: 'M84-20h5V146h-5ZM60-14h50v6H60ZM63-8h44v50l-11 9-11-7-11 7-11-9Z', brillo: 'M85-2l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z', delante: 'M4 90l2-8 20-4 1-5 6-1 2 9-9 4-1 9-6 1-2-8-9 4Z', canto: 'M8 84l22-5', manos: [[24, 88], [86, 76]] },
  voz: { atras: 'M24 36h52v44H24ZM70 36l4-54h2l1 54ZM30 36l-2-34h2l3 34Z', brillo: 'M28 42h12v5H28ZM60 42h12v5H60Z', delante: FUSIL, canto: 'M30 74l22-6M56 68l25-7', luz: 'M46 69l5-1 1 3-5 1Z', manos: [[33, 83], [66, 72]] },
  ojo: { atras: 'M86 8a13 13 0 1 0 .1 0ZM84-4h4v13h-4ZM72 19l-12 3 1 4 12-3Z', brillo: 'M86 15a6 6 0 1 0 .1 0Z', delante: FUSIL, canto: 'M30 74l22-6M56 68l25-7', luz: 'M46 69l5-1 1 3-5 1Z', manos: [[33, 83], [66, 72]] },
  arcano: { atras: 'M82-6h5V146h-5Z', brillo: 'M84.500-22l9 13-9 14-9-14Z', delante: 'M68 2c-4-14 6-22 6-22-2 9 2 17 8 22h5c6-5 10-13 8-22 0 0 10 8 6 22-2 7-8 10-14 10h-5c-6 0-12-3-14-10Z', luz: 'M18 68a9 9 0 1 0 .1 0Z', manos: [[22, 86], [84, 74]] },
  escudo: { delante: 'M-6 58c14-1 24-4 32-9 8 5 18 8 30 9 1 36-8 62-30 76C4 120-7 94-6 58ZM74 88l-2-8 20-5 1-4 5-1 2 8-10 5 1 8-6 2-3-8Z', canto: 'M2 65c10-1 17-3 24-7 7 4 13 6 22 7 0 28-7 48-22 59C10 112 2 94 2 65ZM26 58v66M4 84h42', luz: 'M26 74l5 8-5 9-5-9Z', manos: [[82, 86]] },
  garra: { delante: 'M8 92c-8 8-12 20-10 36l5-16 1 22 5-20 5 20 1-23 5 15c1-14-2-26-6-34ZM92 92c8 8 12 20 10 36l-5-16-1 22-5-20-5 20-1-23-5 15c-1-14 2-26 6-34Z', canto: 'M6 98l-3 14M10 98v18M14 98l2 12M94 98l3 14M90 98v18M86 98l-2 12', manos: [[13, 88], [87, 88]] },
  engranaje: { atras: 'M20 42L2 26l3-4L-4 10l8-4 5 9 6-2 15 22Z', delante: 'M83 128L79 18l5-1 4 111ZM80 14c-14-2-20-12-19-24 8 4 14 4 18 2l2-7 6 0 2 7c5 1 10 0 16-5 3 12-3 25-17 27Z', canto: 'M64-5c3 10 9 14 16 14M102-7c-1 9-6 14-15 16', luz: 'M81-3a4 4 0 1 0 .1 0Z', manos: [[22, 88], [82, 80]] },
}

/**
 * Agente de cuerpo entero para el standee, dibujado con los colores de su bando. Es la figura que se
 * recorta cuando no hay retrato propio; comparte cabeza, oficio y trazo con el busto del medallón.
 */
export function Figura({ cabeza, oficio, familia, semilla = 0 }: { cabeza: Cabeza; oficio: Atributo; familia: string; semilla?: number }) {
  const t = temaDe(familia), id = useId().replace(/[^a-zA-Z0-9]/g, ''), c = cabezas[cabeza] ?? cabezas.casco, e = equipos[oficio] ?? equipos.fusil, P = PESADOS.includes(cabeza), capa = ['capucha', 'yelmo', 'cresta'].includes(cabeza) || oficio === 'mando' || oficio === 'arcano'
  const u = (n: string) => `url(#${id}${n})`, L = { stroke: '#070707', strokeWidth: 1.5, strokeLinejoin: 'round' as const }
  const pieza = (d: string, f: string, k: string | number, sombra = 0.34) => <g key={k}><path d={d} fill={f} {...L} /><path d={d} fill={u('r')} opacity={sombra} /></g>
  // Media figura; la otra mitad es su espejo, con la luz recalculada por el degradado.
  const pierna = P
    ? [['M34 92l15-3-1 25-15 2Z', 't'], ['M30 147l2-10 1-23c5-4 11-4 15 0l1 23 1 10Z', 'a'], ['M31 118l5-9h11l3 9-5 7H35Z', 'a'], ['M27 149l3-9h18l2 9Z', 'm']]
    : [['M38 92l11-2v30l-10 1Z', 't'], ['M36 147l1-29c4-3 9-3 12 0l1 29Z', 't'], ['M36 120l3-7h8l3 7-3 6h-8Z', 'a'], ['M33 149l3-8h13l1 8Z', 'm']]
  const hombro = P ? 'M9 63C6 44 17 35 29 36c9 1 14 7 14 14l-5 15c-9-5-20-5-29-2Z' : 'M19 62c-3-13 4-20 13-20 7 0 11 5 11 10l-4 11c-7-3-14-3-20-1Z', brazo = P ? 'M13 62l16-2 2 17-5 12-13-1-3-12Z' : 'M21 61l12-2 1 16-5 12-9-1-2-11Z'
  const torso = P ? 'M30 47c13-7 27-7 40 0l4 17-7 26H33l-7-26Z' : 'M35 48c10-5 20-5 30 0l2 15-4 28H37l-4-28Z', peto = P ? 'M33 50c5-3 11-4 16-4v23l-9 5-9-8Z' : 'M37 51c4-2 8-3 12-3v19l-7 4-7-7Z'
  return (
    <g>
      <defs>
        <linearGradient id={`${id}a`} gradientUnits="userSpaceOnUse" x1="14" y1="20" x2="86" y2="140"><stop offset="0" stopColor={t.vivo} /><stop offset=".3" stopColor={t.acento} /><stop offset=".62" stopColor={t.acento} stopOpacity=".82" /><stop offset="1" stopColor={t.fondo} /></linearGradient>
        <linearGradient id={`${id}t`} gradientUnits="userSpaceOnUse" x1="20" y1="20" x2="80" y2="150"><stop offset="0" stopColor="#a5a29c" /><stop offset=".38" stopColor="#6e6c6d" /><stop offset=".75" stopColor="#45454a" /><stop offset="1" stopColor={t.tela} /></linearGradient>
        <linearGradient id={`${id}m`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="70" y2="130"><stop offset="0" stopColor="#f4f6f7" /><stop offset=".35" stopColor="#c3c9ce" /><stop offset=".7" stopColor="#858c94" /><stop offset="1" stopColor="#3d4249" /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={t.fondo} /><stop offset="1" stopColor="#0e0a0a" /></linearGradient>
        <radialGradient id={`${id}g`}><stop offset="0" stopColor="#fff" /><stop offset=".4" stopColor={t.vivo} /><stop offset="1" stopColor={t.acento} /></radialGradient>
        <pattern id={`${id}r`} width="2.400" height="2.400" patternUnits="userSpaceOnUse" patternTransform="rotate(48)"><path d="M0 0V2.400" stroke="#000" strokeWidth=".9" /></pattern>
      </defs>
      {capa && <g><path d={P ? 'M22 46C8 80 4 116 6 146l14-7 10 9 20-6 20 6 10-9 14 7C96 116 92 80 78 46Z' : 'M30 46C18 82 16 118 18 145l12-6 10 8 10-5 10 5 10-8 12 6C84 118 82 82 70 46Z'} fill={u('c')} {...L} /><path d="M24 70c-6 24-8 48-7 66M36 80c-4 22-4 42-2 60M76 70c6 24 8 48 7 66M64 80c4 22 4 42 2 60" fill="none" stroke={t.acento} strokeOpacity=".5" strokeWidth="1" /></g>}
      {e.atras && pieza(e.atras, u(oficio === 'estandarte' ? 'c' : 'm'), 'atras')}
      {oficio === 'estandarte' && <path d="M65-6h40v47l-9 7-11-7-11 7-9-7Z" fill="none" stroke={t.filo} strokeWidth="1.200" />}
      {e.brillo && <path d={e.brillo} fill={u('g')} stroke="#070707" strokeWidth="1" />}
      {/* Mochila con toberas: asoma tras los hombros de la armadura pesada. */}
      {P && pieza('M22 44c0-12 8-16 14-14l2 10h24l2-10c6-2 14 2 14 14l-6 10H28Z', u('m'), 'mochila')}
      {[0, 1].map((m) => <g key={m} transform={m ? 'translate(100 0) scale(-1 1)' : undefined}>
        {pierna.map(([d, f], i) => pieza(d, u(f), i, m ? 0.6 : 0.26))}
        <path d={P ? 'M35 122h9M33 134h13M36 113l4-3' : 'M39 122h6M38 134h9'} stroke={t.filo} strokeOpacity=".75" strokeWidth="1.100" fill="none" />
        {pieza(brazo, u('t'), 'brazo', m ? 0.6 : 0.26)}
      </g>)}
      {pieza(torso, u('t'), 'torso')}
      {[0, 1].map((m) => <g key={m} transform={m ? 'translate(100 0) scale(-1 1)' : undefined}>{pieza(peto, u('a'), 'peto', m ? 0.62 : 0.2)}<path d={P ? 'M34 52c4-2 8-3 13-3' : 'M38 53c3-2 6-2 9-2'} stroke={t.vivo} strokeWidth="1.300" fill="none" /></g>)}
      <path d="M41 74c3 3 15 3 18 0M40 79c4 3 16 3 20 0M39 84c5 3 17 3 22 0" fill="none" stroke="#0a0a0a" strokeWidth="1.600" />
      {/* Emblema del peto: distinto entre agentes del mismo comando. */}
      <path d={['M50 54l5 5-5 9-5-9Z', 'M43 57l7 3 7-3-3 6-4 6-4-6Z', 'M50 53l2 5 5 1-4 4 1 5-4-3-4 3 1-5-4-4 5-1Z'][semilla % 3]} fill={t.filo} stroke="#070707" strokeWidth=".9" />
      {pieza('M32 87h36l1 8H31Z', u('m'), 'cinto')}
      <path d="M46 86h8v10h-8Z" fill={u('g')} stroke="#070707" strokeWidth="1.200" />
      {pieza(P ? 'M42 95h16l3 28-11 6-11-6Z' : 'M43 95h14l3 32-10-5-10 5Z', u('c'), 'faldon', 0.2)}
      <path d={P ? 'M44 97h12l2 24-8 5-8-5Z' : 'M45 97h10l2 25-7-4-7 4Z'} fill="none" stroke={t.filo} strokeOpacity=".8" strokeWidth="1" />
      {[[33, 96], [61, 96]].map(([x, y]) => pieza(`M${x} ${y}h7v9h-7Z`, u('t'), x))}
      {[0, 1].map((m) => <g key={m} transform={m ? 'translate(100 0) scale(-1 1)' : undefined}>{pieza(hombro, u('a'), 'hombro', m ? 0.6 : 0.16)}<path d={P ? 'M12 60C10 47 18 39 29 39c7 0 11 4 11 10' : 'M22 59c-2-9 3-14 10-14 5 0 8 3 8 7'} fill="none" stroke={t.filo} strokeWidth="2" strokeOpacity=".9" />{P && [[15, 52], [20, 44], [30, 41]].map(([x, y]) => <circle key={x} cx={x} cy={y + 3} r="1" fill="#0a0a0a" />)}</g>)}
      <g transform={P ? 'translate(23 4) scale(.54)' : 'translate(25.500 6) scale(.49)'}>
        <path d={c.sombra} fill={u(cabeza === 'capucha' ? 'c' : P ? 'a' : 'm')} stroke="#070707" strokeWidth="3" strokeLinejoin="round" />
        <clipPath id={`${id}k`}><path d={c.sombra} /></clipPath>
        <path d="M50 2H92V90H50Z" fill="#000" opacity=".38" clipPath={u('k')} /><path d={c.luz} fill={t.filo} opacity=".72" />
        <path d={c.ojos} fill={u('g')} stroke="#070707" strokeWidth="2" />
      </g>
      {pieza(e.delante, u('m'), 'arma', 0.2)}
      {e.canto && <path d={e.canto} fill="none" stroke="#0b0c0d" strokeWidth="1.500" strokeLinecap="round" />}
      {e.luz && <path d={e.luz} fill={u('g')} stroke="#070707" strokeWidth=".9" />}
      {e.manos.map(([x, y], i) => <g key={i}><path d={`M${x - 6} ${y - 5}l9-2 4 4-1 7-9 2-4-4Z`} fill={u('t')} {...L} /><path d={`M${x - 3} ${y - 4}l1 8M${x} ${y - 5}l1 8M${x + 3} ${y - 5}l1 7`} stroke="#0a0a0a" strokeWidth="1" /></g>)}
    </g>
  )
}
