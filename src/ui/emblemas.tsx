import temas from '../data/temas.json'

/** Heráldica propia. Cada carga se dibuja en un lienzo de 64 × 64 sobre uno de cuatro escudos. */
const cargas: Record<string, string> = {
  torre: 'M18 52V30h-3V18h6v5h5v-5h12v5h5v-5h6v12h-3v22H37V41a5 5 0 0 0-10 0v11Z',
  espada: 'M32 8l5 7v23h9v5h-9v3l3 9H24l3-9v-3h-9v-5h9V15Z',
  engranaje: 'M28 9h8l1 6 5 2 5-4 5 6-4 5 2 5 6 1v7l-6 1-2 5 4 5-6 5-5-3-5 2-1 6h-7l-1-6-5-2-5 3-5-5 4-5-3-5-6-1v-7l6-1 3-5-4-5 5-6 5 4 5-2ZM32 25a8 8 0 1 0 .1 0Z',
  cresta: 'M32 7c9 8 14 17 12 28 5-3 8-8 8-14 6 14-2 28-14 32l-6 5-6-5C14 49 6 35 12 21c0 6 3 11 8 14C18 24 23 15 32 7Zm0 21c-4 6-5 11 0 17 5-6 4-11 0-17Z',
  clavos: 'M29 8h6v6l-1 34-2 9-2-9-1-34ZM14 14l6-2 2 5 5 31 0 6-4-5-8-30ZM50 14l-6-2-2 5-5 31 0 6 4-5 8-30Z',
  mano: 'M22 55V41l-9-12 5-4 7 8V13h5v17h2V9h5v21h2V13h5v19l3-4 5 3-7 14v10Z',
  escarabajo: 'M26 13a7 7 0 0 1 12 0l6-3 2 4-6 5 2 5 9-3 2 4-10 5v5l10 3-1 5-10-3-2 6 7 7-4 4-7-6-4 4-4-4-7 6-4-4 7-7-2-6-10 3-1-5 10-3v-5l-10-5 2-4 9 3 2-5-6-5 2-4Zm5 13v22h2V26Z',
  caliz: 'M15 10h34c0 15-5 24-14 26v9c6 1 10 3 11 8H18c1-5 5-7 11-8v-9C20 34 15 25 15 10Zm6 5c1 7 4 12 8 14-2-5-3-9-3-14Z',
  ojo: 'M6 32C14 20 22 14 32 14s18 6 26 18C50 44 42 50 32 50S14 44 6 32Zm26-11a11 11 0 1 0 .1 0Zm0 5c3 4 3 8 0 12-3-4-3-8 0-12Z',
  luna: 'M40 8a24 24 0 1 0 14 34A20 20 0 1 1 40 8Zm4 13 2 6 6 1-5 4 2 6-5-4-5 4 2-6-5-4 6-1Z',
  pala: 'M29 8h6v24h9v12c0 7-6 11-12 14-6-3-12-7-12-14V32h9ZM24 8h16v5H24Z',
  farol: 'M27 6h10v5h5l4 8v26l-4 8H22l-4-8V19l4-8h5Zm-3 15v22h16V21Zm8 3c5 6 6 9 6 12a6 6 0 0 1-12 0c0-3 1-6 6-12Z',
  ancla: 'M32 6a7 7 0 0 1 3 13v4h9v5h-9v20c6-1 11-5 12-11l-4 1 6-10 6 10-3-1c-2 11-10 18-20 21C22 55 14 48 12 37l-3 1 6-10 6 10-4-1c1 6 6 10 12 11V28h-9v-5h9v-4a7 7 0 0 1 3-13Zm0 5a2 2 0 1 0 .1 0Z',
  llave: 'M32 6a12 12 0 0 1 3 23v11h8v6h-8v3h6v6h-9l-3 3V29A12 12 0 0 1 32 6Zm0 6a6 6 0 1 0 .1 0Z',
  serpiente: 'M44 10c-14-6-30 0-30 11 0 12 24 9 24 17 0 6-10 7-19 1l-4 7c13 9 33 6 33-8 0-14-24-10-24-17 0-4 9-5 17-1l7 2 6-6-4-7Z',
  colmillo: 'M12 12c10 5 16 5 20 5s10 0 20-5c1 16-3 30-9 42-2-9-4-16-7-22h-8c-3 6-5 13-7 22C15 42 11 28 12 12Z',
  cuernos: 'M10 9c1 13 6 18 13 20 2-3 5-4 9-4s7 1 9 4c7-2 12-7 13-20 6 14 3 27-9 32 0 8-6 14-13 17-7-3-13-9-13-17C7 36 4 23 10 9Zm15 28 5 5h-7Zm14 0-5 5h7Z',
  campana: 'M32 6a5 5 0 0 1 4 8c8 3 11 10 11 20 0 6 2 9 6 12v4H11v-4c4-3 6-6 6-12 0-10 3-17 11-20a5 5 0 0 1 4-8Zm-6 46h12a6 6 0 0 1-12 0Z',
  hacha: 'M29 6h6v6c9-5 17-2 20 6-3 9-11 13-20 9v31h-6V27c-9 4-17 0-20-9 3-8 11-11 20-6Z',
  garra: 'M10 10c10 6 15 16 16 28l-3 16C15 42 9 28 10 10Zm16-3c7 9 9 19 8 30l-2 21C27 45 24 25 26 7Zm17 1c4 11 3 21-1 31l-7 16c1-16 2-32 8-47Zm12 8c1 12-3 21-9 28l-8 9c3-14 7-28 17-37Z',
  yunque: 'M8 16h36c1 5 5 8 12 8v4c-9 1-14 5-15 11h5v9H18v-9h5c-1-7-6-10-15-12ZM14 50h36v6H14Z',
  martillo: 'M13 10h38v18H36v30h-8V28H13Zm5 5v8h28v-8Z',
  obelisco: 'M32 5l8 9 5 38h-7l-2-14h-8l-2 14h-7l5-38Zm0 12-3 14h6ZM15 54h34v5H15Z',
  rueda: 'M32 7a25 25 0 1 0 .1 0Zm-3 7v12l-8-8a19 19 0 0 1 8-4Zm6 0a19 19 0 0 1 8 4l-8 8Zm-18 8 8 8H13a19 19 0 0 1 4-8Zm30 0a19 19 0 0 1 4 8H39ZM13 35h12l-8 8a19 19 0 0 1-4-8Zm26 0h12a19 19 0 0 1-4 8Zm-10 4v11a19 19 0 0 1-8-4Zm6 0 8 7a19 19 0 0 1-8 4Z',
  antorcha: 'M32 4c3 7 11 10 11 19 0 4-2 7-5 9h5v5l-5 3-3 18h-6l-3-18-5-3v-5h5c-3-2-5-5-5-9 0-5 3-7 5-11 1 3 2 4 4 5 1-4 0-8 2-13Z',
  corona: 'M8 18l11 9 5-15 8 14 8-14 5 15 11-9-5 26H13Zm5 30h38v6H13Zm19-14-4 5 4 5 4-5Z',
  polilla: 'M30 14 24 6l4-1 4 8 4-8 4 1-6 8v4c8-8 18-9 24-6 0 12-5 20-15 22 5 6 6 13 3 20-7-1-11-6-13-14l-1 16h-2l-1-16c-2 8-6 13-13 14-3-7-2-14 3-20C10 32 5 24 5 12c6-3 16-2 25 6Zm-15 5a4 4 0 1 0 .1 0Zm34 0a4 4 0 1 0 .1 0Z',
  vela: 'M32 5c4 6 6 8 6 12a6 6 0 0 1-12 0c0-4 2-6 6-12ZM24 25h16v22h8v5l-6 6H22l-6-6v-5h8Zm4 4v9l4 3v-9Z',
  escudo: 'M32 6c7 5 14 7 21 7 1 20-5 35-21 45C16 48 10 33 11 13c7 0 14-2 21-7Zm0 8c-4 3-9 5-14 5 0 14 4 24 14 31Z',
}
const escudos: Record<string, string> = {
  recto: 'M8 6h84v50c0 22-18 38-42 50C26 94 8 78 8 56Z',
  ojiva: 'M50 3c14 8 28 14 42 15v36c0 22-18 40-42 53C26 94 8 76 8 54V18C22 17 36 11 50 3Z',
  octogono: 'M30 4h40l24 22v54L70 104H30L6 80V26Z',
  pico: 'M8 4l20 8L50 4l22 8 20-8-4 58c-3 16-18 30-38 45C30 92 15 78 12 62Z',
}
export type Tema = (typeof temas)['leal']
/** Librea neutra para el segundo bando cuando los dos comparten colores. No es una facción: solo evita confundirlos. */
const ACERO: Tema = { nombre: 'Acero', acento: '#6f9cc4', vivo: '#cfe6fb', fondo: '#27415a', tela: '#1d242b', filo: '#e6eef5', escudo: 'recto' }
export const temaDe = (familia?: string): Tema => (familia === 'acero' ? ACERO : (temas as Record<string, Tema>)[familia ?? ''] ?? temas.leal)
/** Colores con los que se ve cada bando en el tablero */
export const libreaDe = (equipos: { familia: string }[], l: 0 | 1) => (l && equipos[0].familia === equipos[1].familia ? 'acero' : equipos[l].familia)
/** Variables CSS con los colores del bando; se colocan en cualquier contenedor. */
export const estiloTema = (familia?: string) => {
  const t = temaDe(familia)
  return { '--acento': t.acento, '--vivo': t.vivo, '--hondo': t.fondo, '--tela': t.tela, '--filo': t.filo } as React.CSSProperties
}

export function Emblema({ familia, carga, tam = 56, titulo }: { familia: string; carga: string; tam?: number; titulo?: string }) {
  const t = temaDe(familia), id = `e-${familia}-${carga}`, s = escudos[t.escudo] ?? escudos.recto
  return (
    <svg className="emblema" viewBox="0 0 100 112" width={tam} height={tam * 1.12} role={titulo ? 'img' : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      <defs>
        <linearGradient id={`${id}-m`} x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stopColor={t.filo} /><stop offset=".45" stopColor={t.acento} /><stop offset="1" stopColor="#1c1712" /></linearGradient>
        <linearGradient id={`${id}-c`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={t.vivo} /><stop offset="1" stopColor={t.acento} /></linearGradient>
        <pattern id={`${id}-r`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 0V4" stroke="#000" strokeWidth="1.3" opacity=".34" /></pattern>
      </defs>
      <path d={s} fill="#0b0a09" transform="translate(0 2.5)" opacity=".7" />
      <path d={s} fill={`url(#${id}-m)`} />
      <g transform="translate(5.5 6) scale(.89)"><path d={s} fill={t.fondo} /><path d={s} fill={`url(#${id}-r)`} /><path d={s} fill="none" stroke="#000" strokeOpacity=".55" strokeWidth="2" /></g>
      <g transform="translate(21 20) scale(.91)" fillRule="evenodd"><path d={cargas[carga] ?? cargas.torre} fill="#000" opacity=".6" transform="translate(1 1.8)" /><path d={cargas[carga] ?? cargas.torre} fill={`url(#${id}-c)`} stroke={t.filo} strokeWidth=".7" strokeOpacity=".7" /></g>
    </svg>
  )
}
