import { useState } from 'react'
import { avisar, guardarArchivo } from '../estado/partida'
import { resumenHTML, resumenTexto } from '../motor/resumen'
import type { Partida } from '../motor/partida'
import { sonar } from '../audio/sonido'
import { temaDe } from '../ui/emblemas'
import { Boton } from '../ui/piezas'

/** Resumen y registro para guardar, imprimir o pegar en un chat. */
export function BotonesResumen({ p }: { p: Partida }) {
  const [copiado, setCopiado] = useState(false)
  const copiar = async () => { try { await navigator.clipboard.writeText(resumenTexto(p)); setCopiado(true); sonar('guardar'); setTimeout(() => setCopiado(false), 2500) } catch { sonar('error'); avisar('El navegador no deja copiar. Descarga el texto en su lugar.') } }
  return (
    <div className="fila envuelve">
      <Boton chico mudo icono="exportar" onClick={() => { guardarArchivo(`${p.nombre} resumen`, 'html', 'text/html', resumenHTML(p, [temaDe(p.equipos[0].familia).filo, temaDe(p.equipos[1].familia).filo])); sonar('guardar') }}>Página HTML</Boton>
      <Boton chico mudo icono="exportar" onClick={() => { guardarArchivo(`${p.nombre} registro`, 'txt', 'text/plain', resumenTexto(p)); sonar('guardar') }}>Texto</Boton>
      <Boton chico mudo icono={copiado ? 'check' : undefined} onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar'}</Boton>
    </div>
  )
}
