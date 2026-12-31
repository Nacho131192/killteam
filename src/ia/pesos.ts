/**
 * Lo que le importa a la IA y cuánto. Los valores de `src/data/ia-pesos.json` no están puestos a mano: salen de entrenarla
 * jugando contra sí misma (`npm run entrenar`). Aquí están los de partida y qué significa cada uno.
 */
import aprendidos from '../data/ia-pesos.json'

export const BASE = {
  /** Objetivos: controlarlos, empatarlos, acercarse, a qué distancia tiran y cuánto estorba ir detrás de otro */
  objetivo: 6.5, empate: 0.45, tira: 0.75, alcance: 6.5, delante: 0.55, marcar: 5,
  /** Prisa: en el primer punto, en el último y al final de cada uno */
  urge1: 0.8, urge4: 1.35, tempo: 1.25,
  /** Daño: quitar heridas, incapacitar, subir el grado de bajas, una baja cualquiera y quitar una activación */
  danoUtil: 0.5, danoMata: 0.6, grado: 7, baja: 2, lista: 3,
  /** Miedo: tope, sin que lo vean, tras cobertura, al descubierto, a las cargas y a quien ya no puede actuar en este punto */
  amenaza: 1.15, sinVista: 0.14, tapado: 0.3, abierto: 0.45, carga: 0.45, espera: 0.45, juntos: 0.5,
  /** Cuerpo a cuerpo: lo que hago, lo que mato, lo que recibo y lo que caigo */
  luchaUtil: 0.5, luchaMata: 0.6, luchaRecibo: 0.5, luchaCaigo: 0.7,
  /** Quien solo pega de cerca: ganas de quedar a tiro de carga, a qué distancia, de ir en grupo, y cuánto menos teme el fuego */
  acecho: 2.2, acechoD: 4, manada: 0.5, arrojo: 0.75,
  /** Apoyo: LPA propia y ajena, curar, herir con una acción, fichas, marcas, estorbos, mando, puntos del equipo y marcadores */
  lpaMas: 2.6, lpaMenos: 2.6, cura: 0.9, dano: 1, ficha: 1.2, marca: 0.55, estorbo: 1.2, pm: 0.95, punto: 0.7, libre: 1, sitio: 0.7, proteger: 1,
  humo: 0.7, aturde: 1.8,
  /** Cuándo compensa gastar mando, y cuánto cuentan la prisa de quien peligra y la respuesta del rival */
  umbralPM: 0.35, gambito: 1.9, prisa: 0.12,
  /** Carácter: escalan a la vez todo el miedo, toda la misión y todo el ataque */
  miedo: 1, mision: 1, agresion: 1,
}
export type Pesos = typeof BASE
export const PESOS: Pesos = { ...BASE, ...(aprendidos.pesos as Partial<Pesos>) }
