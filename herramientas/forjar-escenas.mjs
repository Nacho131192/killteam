// Fondos de cada lugar de la app, dibujados por código: `node herramientas/forjar-escenas.mjs`.
// Todo es original. Se construyen por planos, del fondo iluminado a las siluetas cercanas.
import sharp from 'sharp'

const W = 1600, H = 900, salida = new URL('../public/arte/', import.meta.url)
let semilla = 7
const az = (a = 1, b) => { semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0; const r = semilla / 4294967296; return b === undefined ? r * a : a + r * (b - a) }
const mezcla = (a, b, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`
/** Arco apuntado de base y0, ancho w y altura total h. */
const ojiva = (x, y0, w, h) => { const r = h - w * 0.95; return `M${x - w / 2} ${y0}V${y0 - r}Q${x - w / 2} ${y0 - h * 0.86} ${x} ${y0 - h}Q${x + w / 2} ${y0 - h * 0.86} ${x + w / 2} ${y0 - r}V${y0}Z` }
/** Ventanal con dos lancetas, rosetón y parteluces. */
function ventanal(x, y0, w, h, luz, piedra) {
  const l = w * 0.4, ry = y0 - h * 0.66
  let s = `<path d="${ojiva(x, y0 + 8, w * 1.16, h * 1.06)}" fill="${piedra}"/><path d="${ojiva(x, y0, w, h)}" fill="${mezcla(piedra, '#000000', 0.35)}"/>`
  for (const k of [-1, 1]) { const cx = x + k * w * 0.235; s += `<path d="${ojiva(cx, y0 - 4, l, h * 0.6)}" fill="url(#vidrio)"/>`; for (let i = 1; i < 7; i++) s += `<path d="M${cx - l / 2} ${y0 - 4 - (h * 0.6 * i) / 7}h${l}" stroke="${piedra}" stroke-width="${w * 0.012}"/>`; s += `<path d="M${cx} ${y0}V${y0 - h * 0.58}" stroke="${piedra}" stroke-width="${w * 0.02}"/>` }
  s += `<circle cx="${x}" cy="${ry}" r="${w * 0.2}" fill="url(#vidrio)"/>`
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; s += `<path d="M${x} ${ry}L${x + Math.cos(a) * w * 0.2} ${ry + Math.sin(a) * w * 0.2}" stroke="${piedra}" stroke-width="${w * 0.018}"/>` }
  return s + `<circle cx="${x}" cy="${ry}" r="${w * 0.055}" fill="${piedra}"/><circle cx="${x}" cy="${ry}" r="${w * 0.2}" fill="none" stroke="${piedra}" stroke-width="${w * 0.03}"/>`
}
/** Pilar fasciculado con basa, anillos y arranque de nervios. */
function pilar(x, w, c, luz, lado) {
  const claro = mezcla(c, luz, 0.3), n = 5; let s = `<rect x="${x - w / 2}" y="0" width="${w}" height="${H}" fill="${c}"/>`
  for (let i = 0; i < n; i++) { const cx = x - w / 2 + (w * (i + 0.5)) / n, k = lado > 0 ? 1 - i / n : (i + 1) / n; s += `<rect x="${cx - w / n / 2.4}" y="0" width="${w / n / 1.2}" height="${H}" fill="${mezcla(c, claro, k * 0.8)}"/><rect x="${cx + (lado > 0 ? -1 : 1) * w * 0.05 - w * 0.012}" y="0" width="${w * 0.024}" height="${H}" fill="${claro}" opacity="${0.55 * k}"/>` }
  for (const y of [210, 236, 640]) s += `<rect x="${x - w * 0.58}" y="${y}" width="${w * 1.16}" height="14" fill="${mezcla(c, claro, 0.7)}"/><rect x="${x - w * 0.58}" y="${y + 14}" width="${w * 1.16}" height="8" fill="#000" opacity=".5"/>`
  return s + `<path d="M${x - w * 0.6} 900V800l${w * 0.14}-44h${w * 0.92}l${w * 0.14} 44V900Z" fill="${mezcla(c, claro, 0.3)}"/><path d="M${x - w * 0.6} 800h${w * 1.2}" stroke="${claro}" stroke-width="4" opacity=".6"/>`
}
const suelo = (y, c, luz) => { let s = `<rect y="${y}" width="${W}" height="${H - y}" fill="url(#suelo)"/>`; for (let i = -14; i <= 14; i++) s += `<path d="M${800 + i * 46} ${y}L${800 + i * 250} ${H}" stroke="#000" stroke-width="3" opacity=".4"/>`; for (let i = 0; i < 8; i++) { const k = y + (H - y) * Math.pow(i / 8, 1.9); s += `<path d="M0 ${k}H${W}" stroke="#000" stroke-width="${1.5 + i * 0.6}" opacity=".4"/><path d="M0 ${k + 2}H${W}" stroke="${luz}" stroke-width="1" opacity=".09"/>` } return s }
const brillo = (x, y, r, c, o = 1) => { const n = `b${(semilla = (semilla + 1) >>> 0)}`; return `<radialGradient id="${n}"><stop stop-color="${c}" stop-opacity="${o}"/><stop offset=".35" stop-color="${c}" stop-opacity="${o * 0.36}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${n})"/>` }
const vela = (x, y, k, c = '#ffd79a') => `<rect x="${x - 3 * k}" y="${y}" width="${6 * k}" height="${24 * k}" fill="#a58f68"/><path d="M${x} ${y - 15 * k}q${5 * k} ${9 * k} 0 ${15 * k}q${-5 * k} ${-6 * k} 0 ${-15 * k}Z" fill="#fff1cf"/>${brillo(x, y - 6 * k, 70 * k, c, 0.6)}`
const cadena = (x, y, c) => `<path d="M${x} 0V${y}" stroke="${c}" stroke-width="5" stroke-dasharray="9 5"/>`
/** Lámpara colgante de aro con velas. */
const corona = (x, y, w, c, luz) => { let s = cadena(x - w * 0.34, y, c) + cadena(x + w * 0.34, y, c) + `<ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${w * 0.09}" fill="none" stroke="${c}" stroke-width="11"/><ellipse cx="${x}" cy="${y - 3}" rx="${w / 2}" ry="${w * 0.09}" fill="none" stroke="${mezcla(c, luz, 0.4)}" stroke-width="2"/>`; for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.3; s += vela(x + (Math.cos(a) * w) / 2, y - 22 + Math.sin(a) * w * 0.09, 0.85, luz) } return s }
const haces = (x, y, luz, n = 5) => Array.from({ length: n }, (_, i) => { const a = (i - (n - 1) / 2) * 170; return `<path d="M${x - 40 + a * 0.2} ${y}L${x + 40 + a * 0.2} ${y}L${x + 170 + a * 2.2} ${H}L${x - 170 + a * 2.2} ${H}Z" fill="url(#haz)" opacity="${0.35 + az(0.3)}"/>` }).join('')
const estandarte = (x, y, w, h, tela, c) => `<path d="M${x - w / 2} ${y}h${w}v${h}l${-w / 4} ${-w * 0.22}l${-w / 4} ${w * 0.3}l${-w / 4} ${-w * 0.3}l${-w / 4} ${w * 0.22}Z" fill="${tela}"/><path d="M${x} ${y + h * 0.2}l${w * 0.24} ${h * 0.12}v${h * 0.16}l${-w * 0.24} ${h * 0.14}l${-w * 0.24} ${-h * 0.14}v${-h * 0.16}Z" fill="none" stroke="${c}" stroke-width="5" opacity=".75"/><rect x="${x - w * 0.6}" y="${y - 10}" width="${w * 1.2}" height="12" fill="${mezcla(tela, '#000000', 0.5)}"/>`

const LUGARES = {
  // Sala del mando: mesa de mapas encendida bajo el gran ventanal.
  estrategia: { luz: '#ffc873', fondo: ['#6b4322', '#1a0f08'], piedra: '#3b2a1c', cerca: '#100b08', haz: true, pinta(p) {
    let s = ventanal(800, 560, 330, 520, p.luz, p.piedra) + ventanal(420, 560, 190, 380, p.luz, p.piedra) + ventanal(1180, 560, 190, 380, p.luz, p.piedra)
    s += estandarte(600, 90, 110, 300, '#4a1912', '#d8a95a') + estandarte(1000, 90, 110, 300, '#4a1912', '#d8a95a') + suelo(560, p.cerca, p.luz) + haces(800, 120, p.luz)
    let m = `<path d="M430 742L560 640H1040L1170 742Z" fill="#2a1a0d"/><path d="M462 734L574 648H1026L1138 734Z" fill="#c9852c"/><path d="M462 734L574 648H1026L1138 734Z" fill="url(#tactica)"/>`
    for (let i = 0; i < 9; i++) m += `<path d="M${574 + i * 56.5} 648L${462 + i * 84.5} 734" stroke="#5c3209" stroke-width="2"/>`
    for (let i = 1; i < 5; i++) m += `<path d="M${574 - 112 * Math.pow(i / 5, 1.2)} ${648 + 86 * Math.pow(i / 5, 1.2)}H${1026 + 112 * Math.pow(i / 5, 1.2)}" stroke="#5c3209" stroke-width="2"/>`
    for (const [x, y, k] of [[640, 676, 0.8], [724, 704, 1], [872, 668, 0.8], [936, 712, 1.05], [792, 690, 0.9], [1010, 684, 0.85]]) m += `<path d="M${x - 13 * k} ${y}h${26 * k}l${-6 * k} ${-13 * k}v${-15 * k}h${-14 * k}v${15 * k}Z" fill="#1c0f06"/>`
    s += brillo(800, 690, 520, p.luz, 0.62) + m + `<path d="M430 742H1170V800H1140V900H1060V800H540V900H460V800H430Z" fill="#150d08"/><path d="M430 742H1170" stroke="#e8a94e" stroke-width="4"/>`
    return s + corona(800, 170, 300, '#1a110a', p.luz) + pilar(110, 200, p.cerca, p.luz, -1) + pilar(1490, 200, p.cerca, p.luz, 1) } },
  // Armería: hornacinas con armas a los lados y una fragua al fondo.
  armeria: { luz: '#ff9a4d', fondo: ['#5a2411', '#150805'], piedra: '#35211a', cerca: '#0f0a09', pinta(p) {
    const fusil = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-7 0h14v150h-14zM-4-70h8V0h-8zM-13 150h26l6 74h-24ZM7 58h15v44H7zM-16 24h9v26h-9z" fill="#150f0d"/><path d="M-7 0v150M-4-70V0" stroke="${p.luz}" stroke-width="2.500" opacity=".75"/></g>`
    const espada = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-9 0L-7-190 0-214 7-190 9 0Z" fill="#241a17"/><path d="M-9 0L-7-190 0-214" fill="none" stroke="${p.luz}" stroke-width="3" opacity=".8"/><path d="M-42 0h84v13h-84zM-6 13h12v50H-6z" fill="#1b110c"/><circle cy="70" r="11" fill="#1b110c"/></g>`
    const escudo = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-58-80H58V10Q58 74 0 104Q-58 74-58 10Z" fill="#1c1311"/><path d="M-58-80H58V10Q58 74 0 104Q-58 74-58 10Z" fill="none" stroke="${p.luz}" stroke-width="4" opacity=".55"/><path d="M0-46L34-26V16L0 38-34 16V-26Z" fill="none" stroke="${p.luz}" stroke-width="6" opacity=".5"/></g>`
    let s = `<path d="${ojiva(800, 590, 420, 520)}" fill="#1d0f0a"/><path d="${ojiva(800, 590, 340, 440)}" fill="url(#fragua)"/>` + brillo(800, 520, 470, p.luz, 0.8) + `<path d="M690 590v-52l30-26h160l30 26v52Z" fill="#160b07"/><path d="M640 590h320v26H640z" fill="#120906"/>`
    for (let i = 0; i < 26; i++) s += `<circle cx="${800 + az(-150, 150)}" cy="${az(190, 500)}" r="${az(1.5, 4)}" fill="#ffd08a" opacity="${az(0.3, 0.9)}"/>`
    for (const [x, w, h] of [[430, 230, 430], [1170, 230, 430]]) { s += `<path d="${ojiva(x, 610, w * 1.14, h * 1.06)}" fill="${p.piedra}"/><path d="${ojiva(x, 604, w, h)}" fill="#1a100d"/>` + brillo(x, 330, 230, p.luz, 0.42) }
    for (const k of [-62, 0, 62]) s += fusil(430 + k, 370, 0.98); s += espada(1104, 566, 1.3) + espada(1236, 566, 1.3) + escudo(1170, 440, 0.62)
    s += suelo(604, p.cerca, p.luz) + brillo(800, 640, 560, p.luz, 0.3)
    return s + pilar(210, 150, '#160e0c', p.luz, -1) + pilar(1390, 150, '#160e0c', p.luz, 1) + pilar(20, 210, p.cerca, p.luz, -1) + pilar(1580, 210, p.cerca, p.luz, 1) + cadena(620, 150, '#120b09') + brillo(620, 172, 150, p.luz, 0.6) + `<path d="M592 150h56l-12 46h-32Z" fill="#1a100c"/>` + cadena(980, 150, '#120b09') + brillo(980, 172, 150, p.luz, 0.6) + `<path d="M952 150h56l-12 46h-32Z" fill="#1a100c"/>` } },
  // Capilla del vox: torre de transmisión fría con un solo piloto cálido.
  vox: { luz: '#9cc7e6', fondo: ['#27435a', '#081018'], piedra: '#1f3040', cerca: '#080c10', haz: true, pinta(p) {
    let s = ventanal(330, 570, 230, 440, p.luz, p.piedra) + ventanal(1270, 570, 230, 440, p.luz, p.piedra) + `<path d="${ojiva(800, 580, 460, 560)}" fill="#132230"/>` + brillo(800, 250, 460, p.luz, 0.75)
    s += `<path d="M770 580L788 120h24L830 580Z" fill="#0b141c"/>`
    for (let i = 0; i < 9; i++) { const y = 160 + i * 46, w = 190 - Math.abs(i - 2) * 16; s += `<ellipse cx="800" cy="${y}" rx="${w / 2}" ry="${w * 0.065}" fill="none" stroke="#0b141c" stroke-width="13"/><path d="M${800 - w / 2} ${y - 3}a${w / 2} ${w * 0.065} 0 0 1 ${w} 0" fill="none" stroke="${p.luz}" stroke-width="2.500" opacity=".7"/>` }
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s += `<path d="M${800 + k * 96} ${200 + i * 60}Q${800 + k * (230 + i * 46)} ${430 + i * 20} ${800 + k * (320 + i * 88)} ${200 + i * 26}" fill="none" stroke="#070c11" stroke-width="${9 - i}"/>`
    s += `<circle cx="800" cy="108" r="13" fill="#fff1d6"/>` + brillo(800, 108, 170, '#ffb45e', 0.95)
    for (let i = 1; i < 5; i++) s += `<path d="M${800 - i * 58} ${108 - i * 14}A${i * 60} ${i * 60} 0 0 1 ${800 + i * 58} ${108 - i * 14}" fill="none" stroke="#ffcf8f" stroke-width="3" opacity="${0.42 - i * 0.08}"/>`
    s += suelo(576, p.cerca, p.luz) + haces(800, 100, p.luz, 3)
    // Consolas a ambos lados, con esferas y palancas.
    for (const x of [470, 1130]) { s += `<path d="M${x - 130} 760V610l26-40h208l26 40V760Z" fill="#0a1117"/><path d="M${x - 130} 612l26-42h208l26 42" fill="none" stroke="${p.luz}" stroke-width="3" opacity=".6"/>`; for (let i = 0; i < 5; i++) s += `<circle cx="${x - 88 + i * 44}" cy="640" r="15" fill="${i === 3 ? '#ffb45e' : '#17324a'}"/><path d="M${x - 88 + i * 44} 640l${az(-9, 9)} -11" stroke="#dcecf7" stroke-width="2.500"/>`; s += brillo(x + 44, 640, 60, '#ffb45e', 0.6); for (let i = 0; i < 8; i++) s += `<rect x="${x - 96 + i * 26}" y="${682 + az(12)}" width="8" height="30" fill="#1b2c3a"/>` }
    return s + pilar(90, 200, p.cerca, p.luz, -1) + pilar(1510, 200, p.cerca, p.luz, 1) } },
  // Archivo: estanterías hasta la bóveda, escalera y velas.
  archivo: { luz: '#f3c77c', fondo: ['#4b3a1f', '#120d07'], piedra: '#33281a', cerca: '#0d0a07', pinta(p) {
    const estante = (x, w, y0, y1, c, k) => { let s = `<rect x="${x}" y="${y0}" width="${w}" height="${y1 - y0}" fill="${mezcla(c, '#000000', 0.45)}"/>`; const alto = 78 * k; for (let y = y0 + 8; y < y1 - alto; y += alto) { let q = x + 8; while (q < x + w - 14) { const a = az(9, 24) * k, h = az(0.6, 0.92) * alto; if (az() > 0.08) { const t = mezcla(['#4a2a18', '#5a4322', '#2c3126', '#4b1f1a', '#6b5a38'][Math.floor(az(5))], '#000000', 0.25); s += `<rect x="${q}" y="${y + alto - h - 6}" width="${a - 2}" height="${h}" fill="${t}"/><rect x="${q}" y="${y + alto - h * 0.8}" width="${a - 2}" height="${3 * k}" fill="${p.luz}" opacity=".38"/>` } q += a } s += `<rect x="${x}" y="${y + alto - 7}" width="${w}" height="${8 * k}" fill="${mezcla(c, p.luz, 0.22)}"/>` } return s + `<rect x="${x - 6}" y="${y0}" width="12" height="${y1 - y0}" fill="${c}"/><rect x="${x + w - 6}" y="${y0}" width="12" height="${y1 - y0}" fill="${c}"/>` }
    let s = ventanal(800, 560, 300, 500, p.luz, p.piedra) + estante(300, 170, 60, 560, '#2c2013', 0.82) + estante(480, 130, 110, 560, '#33261a', 0.7) + estante(990, 130, 110, 560, '#33261a', 0.7) + estante(1130, 170, 60, 560, '#2c2013', 0.82) + brillo(800, 330, 420, p.luz, 0.55) + suelo(560, p.cerca, p.luz) + haces(800, 130, p.luz, 3)
    s += estante(-20, 300, -20, 800, '#1d150d', 1.25) + estante(1320, 300, -20, 800, '#1d150d', 1.25)
    s += `<path d="M330 840L420 40M392 846L482 46" stroke="#120c07" stroke-width="13"/>`; for (let i = 0; i < 13; i++) s += `<path d="M${336 + i * 6.7} ${790 - i * 58}h62" stroke="#120c07" stroke-width="9"/>`
    s += `<path d="M590 760L640 690H960L1010 760Z" fill="#1b120a"/><path d="M590 760H1010V790H980V900H930V790H670V900H620V790H590Z" fill="#110b06"/><path d="M590 760H1010" stroke="${p.luz}" stroke-width="3" opacity=".7"/><path d="M724 742l22-34 54 9 54-9 22 34-76-8Z" fill="#d8c08c"/><path d="M800 717v17" stroke="#6d5630" stroke-width="3"/>`
    return s + vela(676, 690, 1.5, p.luz) + vela(700, 702, 1.1, p.luz) + vela(930, 694, 1.4, p.luz) + corona(800, 150, 250, '#150e08', p.luz) } },
  // Después de la batalla: nave en ruinas, ceniza y amanecer.
  ceniza: { luz: '#ffd9a0', fondo: ['#9a7a5a', '#2a2019'], piedra: '#4a3b2f', cerca: '#110d0a', haz: true, pinta(p) {
    let s = brillo(800, 400, 620, '#fff0d0', 0.95)
    const roto = (x, w, h, c) => `<path d="M${x - w / 2} 640V${640 - h * 0.62}Q${x - w / 2} ${640 - h * 0.9} ${x - w * 0.1} ${640 - h}l${w * 0.04} ${h * 0.1}Q${x - w * 0.3} ${640 - h * 0.82} ${x - w * 0.3} ${640 - h * 0.58}V640Z" fill="${c}"/><path d="M${x + w / 2} 640V${640 - h * 0.4}l${-w * 0.07} ${-h * 0.08}l${-w * 0.05} ${h * 0.05}l${-w * 0.08} ${-h * 0.03}V640Z" fill="${c}"/>`
    s += roto(800, 520, 520, '#7d6450') + roto(430, 300, 400, '#6a5341') + roto(1180, 320, 420, '#6a5341') + `<path d="M0 640Q180 560 330 616T700 612T1060 620T1360 596T1600 640V900H0Z" fill="#4b3b2f"/>` + haces(800, 200, p.luz, 5)
    s += `<path d="M0 720Q240 640 470 704T900 690T1290 712T1600 676V900H0Z" fill="#281f18"/>`
    for (let i = 0; i < 26; i++) { const x = az(W), y = az(660, 760), k = az(0.6, 1.7); s += `<path d="M${x} ${y}l${20 * k} ${-26 * k}l${26 * k} ${8 * k}l${12 * k} ${22 * k}Z" fill="${mezcla('#281f18', '#000000', az(0.6))}"/>` }
    // Lanzas y un estandarte rasgado que siguen en pie.
    for (const [x, a, h] of [[350, -9, 270], [402, 6, 220], [1236, 11, 280], [1180, -5, 200]]) s += `<g transform="translate(${x} 740) rotate(${a})"><path d="M-5 0V${-h}l5-34 5 34V0Z" fill="#120d0a"/></g>`
    s += `<g transform="translate(1040 760) rotate(4)"><path d="M-7 0V-430H7V0Z" fill="#120d0a"/><path d="M7-420h150l-16 60 22 46-34 40 14 52-46-22-34 34-22-42-34 18Z" fill="#5a1c14"/><path d="M70-372l34 18v26l-34 22-34-22v-26Z" fill="none" stroke="#c79a5a" stroke-width="5" opacity=".7"/></g>`
    s += `<path d="M0 830Q260 760 520 812T1010 806T1600 790V900H0Z" fill="${p.cerca}"/>`
    for (let i = 0; i < 150; i++) s += `<circle cx="${az(W)}" cy="${az(H)}" r="${az(0.8, 3.4)}" fill="#f3e4cb" opacity="${az(0.15, 0.6)}"/>`
    return s } },
}
for (const [nombre, p] of Object.entries(LUGARES)) {
  semilla = nombre.length * 977
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <linearGradient id="fondo" x2="0" y2="1"><stop stop-color="${p.fondo[1]}"/><stop offset=".5" stop-color="${p.fondo[0]}"/><stop offset="1" stop-color="${p.fondo[1]}"/></linearGradient>
    <linearGradient id="vidrio" x2="0" y2="1"><stop stop-color="${mezcla(p.luz, '#ffffff', 0.55)}"/><stop offset="1" stop-color="${mezcla(p.luz, p.fondo[0], 0.35)}"/></linearGradient>
    <linearGradient id="suelo" x2="0" y2="1"><stop stop-color="${mezcla(p.cerca, p.luz, 0.34)}"/><stop offset=".45" stop-color="${mezcla(p.cerca, p.luz, 0.1)}"/><stop offset="1" stop-color="${p.cerca}"/></linearGradient>
    <linearGradient id="haz" x2="0" y2="1"><stop stop-color="${p.luz}" stop-opacity=".34"/><stop offset="1" stop-color="${p.luz}" stop-opacity="0"/></linearGradient>
    <radialGradient id="fragua" cy=".85" r=".9"><stop stop-color="#ffe2a6"/><stop offset=".3" stop-color="#ff8f35"/><stop offset=".75" stop-color="#7a2209"/><stop offset="1" stop-color="#2a0c05"/></radialGradient>
    <radialGradient id="tactica"><stop stop-color="#fff0c4" stop-opacity=".9"/><stop offset="1" stop-color="#ff9a2e" stop-opacity="0"/></radialGradient>
    <radialGradient id="vineta" cx=".5" cy=".46" r=".78"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".82"/></radialGradient>
  </defs><rect width="${W}" height="${H}" fill="url(#fondo)"/>${p.pinta(p)}<rect width="${W}" height="${H}" fill="url(#vineta)"/></svg>`
  const base = await sharp(Buffer.from(svg)).png().toBuffer()
  // Halo: la luz se derrama sobre lo que la rodea. Grano: que no parezca un dibujo vectorial.
  const halo = await sharp(base).linear(1.5, -70).blur(26).png().toBuffer(), grano = await sharp({ create: { width: W, height: H, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 16 } } }).blur(0.6).png().toBuffer()
  const piedra = await sharp(new URL('../public/arte/hierro.webp', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/%20/g, ' ')).resize(560).toBuffer()
  const r = await sharp(base).blur(0.9).composite([{ input: piedra, tile: true, blend: 'soft-light' }, { input: halo, blend: 'screen' }, { input: grano, blend: 'soft-light' }]).webp({ quality: 74 }).toBuffer()
  await sharp(r).toFile(new URL(`lugar-${nombre}.webp`, salida).pathname.replace(/^\/(\w:)/, '$1').replace(/%20/g, ' '))
  console.log(nombre, Math.round(r.length / 1024), 'KB')
}
