/** Efectos sintetizados con Web Audio. No hay archivos: cada receta construye su sonido al vuelo. */
export interface Cuadro { ctx: AudioContext; salida: GainNode; t: number; ruido: AudioBuffer }

const alea = (a: number, b: number) => a + Math.random() * (b - a)

function envolvente(c: Cuadro, t: number, ataque: number, pico: number, caida: number) {
  const g = c.ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pico), t + ataque)
  g.gain.exponentialRampToValueAtTime(0.0001, t + ataque + caida)
  g.connect(c.salida)
  return g
}
function tono(c: Cuadro, f: number, o: { t?: number; tipo?: OscillatorType; pico?: number; ataque?: number; caida?: number; hasta?: number } = {}) {
  const t = c.t + (o.t ?? 0), a = o.ataque ?? 0.004, d = o.caida ?? 0.3, osc = c.ctx.createOscillator()
  osc.type = o.tipo ?? 'sine'
  osc.frequency.setValueAtTime(f, t)
  if (o.hasta) osc.frequency.exponentialRampToValueAtTime(o.hasta, t + a + d)
  osc.connect(envolvente(c, t, a, o.pico ?? 0.3, d))
  osc.start(t)
  osc.stop(t + a + d + 0.05)
}
function soplo(c: Cuadro, o: { t?: number; tipo?: BiquadFilterType; f?: number; hasta?: number; q?: number; pico?: number; ataque?: number; caida?: number }) {
  const t = c.t + (o.t ?? 0), a = o.ataque ?? 0.002, d = o.caida ?? 0.15, s = c.ctx.createBufferSource(), q = c.ctx.createBiquadFilter()
  s.buffer = c.ruido
  q.type = o.tipo ?? 'bandpass'
  q.frequency.setValueAtTime(o.f ?? 1200, t)
  if (o.hasta) q.frequency.exponentialRampToValueAtTime(o.hasta, t + a + d)
  q.Q.value = o.q ?? 1
  s.connect(q).connect(envolvente(c, t, a, o.pico ?? 0.4, d))
  s.start(t, Math.random())
  s.stop(t + a + d + 0.05)
}
/** Golpe metálico: parciales inarmónicos que se apagan a distinto ritmo. */
function metal(c: Cuadro, base: number, o: { t?: number; pico?: number; caida?: number; parciales?: number[] } = {}) {
  ;(o.parciales ?? [1, 2.76, 5.4, 8.93]).forEach((p, i) => tono(c, base * p * alea(0.995, 1.005), { t: o.t, pico: (o.pico ?? 0.2) / (i + 1), caida: (o.caida ?? 0.5) / (1 + i * 0.6) }))
}

export const recetas: Record<string, (c: Cuadro) => void> = {
  remache: (c) => { soplo(c, { f: 2600, q: 3, pico: 0.3, caida: 0.03 }); metal(c, 640, { pico: 0.12, caida: 0.07 }) },
  medallon: (c) => { metal(c, 880, { pico: 0.16, caida: 0.4 }); soplo(c, { f: 5200, q: 4, pico: 0.12, caida: 0.04 }) },
  cerrojo: (c) => { soplo(c, { f: 1500, q: 5, pico: 0.5, caida: 0.04 }); metal(c, 310, { t: 0.01, pico: 0.16, caida: 0.12 }); soplo(c, { t: 0.11, f: 900, q: 4, pico: 0.6, caida: 0.06 }); metal(c, 210, { t: 0.115, pico: 0.22, caida: 0.18 }) },
  botas: (c) => { for (let i = 0; i < 3; i++) { const t = i * 0.17; tono(c, 95, { t, hasta: 48, pico: 0.5, caida: 0.09 }); soplo(c, { t, f: alea(500, 900), q: 0.8, pico: 0.22, caida: 0.07 }); metal(c, alea(1100, 1500), { t: t + 0.02, pico: 0.035, caida: 0.08 }) } },
  descarga: (c) => { for (let i = 0; i < 3; i++) { const t = i * 0.095; soplo(c, { t, tipo: 'lowpass', f: 5200, hasta: 260, q: 0.7, pico: 0.95, caida: 0.13 }); tono(c, 150, { t, hasta: 42, pico: 0.65, caida: 0.13, tipo: 'triangle' }) } soplo(c, { t: 0.2, tipo: 'lowpass', f: 900, hasta: 140, pico: 0.28, caida: 0.7 }) },
  aceros: (c) => { for (const [t, f] of [[0, 520], [0.13, 690], [0.3, 430]]) { metal(c, f, { t, pico: 0.24, caida: 0.42, parciales: [1, 1.51, 2.63, 4.17, 6.3] }); soplo(c, { t, f: 4200, q: 1.5, pico: 0.42, caida: 0.05 }) } },
  dados: (c) => { let t = 0; for (let i = 0; i < 11; i++) { t += alea(0.02, 0.075) * (1 + i * 0.1); const f = alea(1400, 3100); soplo(c, { t, f, q: 7, pico: 0.75 / (1 + i * 0.12), caida: 0.028 }); tono(c, f * 0.32, { t, pico: 0.16 / (1 + i * 0.15), caida: 0.035, tipo: 'triangle' }) } },
  hueso: (c) => { const f = alea(1500, 2900); soplo(c, { f, q: 6, pico: 0.8, caida: 0.024 }); tono(c, f * 0.3, { pico: 0.2, caida: 0.04, tipo: 'triangle' }); tono(c, 150, { hasta: 70, pico: 0.22, caida: 0.05 }) },
  fragua: (c) => { metal(c, 740, { pico: 0.24, caida: 0.55, parciales: [1, 1.5, 2.01, 3.03] }); tono(c, 1480, { t: 0.05, pico: 0.08, caida: 0.5 }); soplo(c, { f: 6200, q: 2, pico: 0.14, caida: 0.09 }) },
  clavo: (c) => { metal(c, 520, { pico: 0.13, caida: 0.12, parciales: [1, 2.4] }); soplo(c, { f: 3000, q: 4, pico: 0.14, caida: 0.02 }) },
  impacto: (c) => { tono(c, 130, { hasta: 34, pico: 0.9, caida: 0.24 }); soplo(c, { tipo: 'lowpass', f: 2200, hasta: 180, pico: 0.75, caida: 0.18 }); metal(c, 240, { pico: 0.1, caida: 0.2 }) },
  campana: (c) => { tono(c, 90, { hasta: 30, pico: 0.8, caida: 0.35 }); metal(c, 131, { t: 0.05, pico: 0.42, caida: 2.6, parciales: [0.5, 1, 1.19, 1.5, 2, 2.74, 4.1] }) },
  aliento: (c) => { soplo(c, { f: 700, hasta: 1900, q: 1.2, ataque: 0.16, pico: 0.2, caida: 0.35 }); [294, 370, 440].forEach((f, i) => tono(c, f, { t: i * 0.07, ataque: 0.05, pico: 0.12, caida: 0.5 })) },
  sello: (c) => { tono(c, 110, { hasta: 55, pico: 0.7, caida: 0.12 }); soplo(c, { tipo: 'lowpass', f: 1300, pico: 0.45, caida: 0.08 }); metal(c, 392, { t: 0.09, pico: 0.17, caida: 0.6 }) },
  metales: (c) => { [[0, 220], [0.12, 277], [0.24, 330], [0.38, 440]].forEach(([t, f]) => { tono(c, f, { t, tipo: 'sawtooth', ataque: 0.02, pico: 0.07, caida: 0.42 }); tono(c, f, { t, ataque: 0.01, pico: 0.17, caida: 0.5 }) }) },
  engranaje: (c) => { for (let i = 0; i < 6; i++) { soplo(c, { t: i * 0.055, f: 1900 - i * 120, q: 6, pico: 0.4, caida: 0.025 }); metal(c, 270 - i * 12, { t: i * 0.055, pico: 0.07, caida: 0.06 }) } metal(c, 98, { t: 0.37, pico: 0.4, caida: 1, parciales: [1, 2, 2.76, 4.2] }); tono(c, 70, { t: 0.37, hasta: 40, pico: 0.6, caida: 0.25 }) },
  reverso: (c) => { soplo(c, { f: 500, hasta: 2600, q: 2, ataque: 0.2, pico: 0.3, caida: 0.04 }); metal(c, 420, { t: 0.2, pico: 0.12, caida: 0.1 }) },
  lacre: (c) => { soplo(c, { tipo: 'lowpass', f: 800, pico: 0.5, caida: 0.09 }); tono(c, 160, { hasta: 80, pico: 0.4, caida: 0.1 }); metal(c, 523, { t: 0.14, pico: 0.11, caida: 0.5 }) },
  traba: (c) => { tono(c, 104, { tipo: 'square', pico: 0.13, caida: 0.09 }); tono(c, 88, { t: 0.12, tipo: 'square', pico: 0.13, caida: 0.14 }); soplo(c, { f: 500, q: 2, pico: 0.25, caida: 0.05 }) },
  porton: (c) => { soplo(c, { tipo: 'lowpass', f: 170, hasta: 420, ataque: 0.4, pico: 0.7, caida: 1.7 }); for (let i = 0; i < 9; i++) metal(c, alea(75, 125), { t: 0.1 + i * alea(0.13, 0.19), pico: 0.1, caida: 0.2 }); tono(c, 62, { ataque: 0.5, hasta: 41, pico: 0.55, caida: 1.7 }); metal(c, 65.4, { t: 1.55, pico: 0.55, caida: 2.8, parciales: [1, 1.5, 2, 2.76, 4.07] }) },
  coral: (c) => { [130.8, 196, 261.6, 311.1, 392].forEach((f, i) => { for (const d of [-4, 5]) { const t = i * 0.12; tono(c, f * Math.pow(2, d / 1200), { t, tipo: 'sawtooth', ataque: 0.6, pico: 0.035, caida: 2.6 }) } tono(c, f, { t: i * 0.12, ataque: 0.5, pico: 0.11, caida: 2.8 }) }); metal(c, 65.4, { pico: 0.45, caida: 3.2, parciales: [1, 2, 2.76, 4.07] }) },
}

/** Ambiente continuo: aire en una nave enorme, un zumbido grave y golpes lejanos. Devuelve cómo pararlo. */
export function nave(c: Cuadro): () => void {
  const { ctx, ruido } = c, m = ctx.createGain()
  m.gain.setValueAtTime(0.0001, ctx.currentTime)
  m.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 4)
  m.connect(c.salida)
  const viento = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain()
  viento.buffer = ruido; viento.loop = true
  f.type = 'lowpass'; f.frequency.value = 260
  g.gain.value = 0.16
  lfo.frequency.value = 0.07; lg.gain.value = 120
  lfo.connect(lg).connect(f.frequency)
  viento.connect(f).connect(g).connect(m)
  const graves = [41.2, 61.9, 82.1].map((h, i) => { const o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.value = h; v.gain.value = 0.11 / (i + 1); o.connect(v).connect(m); o.start(); return o })
  viento.start(); lfo.start()
  const golpe = window.setInterval(() => { if (Math.random() < 0.55) metal({ ...c, salida: m, t: ctx.currentTime }, alea(48, 96), { pico: 0.13, caida: 3, parciales: [1, 2.1, 2.76] }) }, 7000)
  return () => {
    clearInterval(golpe)
    m.gain.cancelScheduledValues(ctx.currentTime)
    m.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4)
    setTimeout(() => { viento.stop(); lfo.stop(); graves.forEach((o) => o.stop()); m.disconnect() }, 2200)
  }
}
