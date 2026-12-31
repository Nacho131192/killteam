/**
 * Sitio de cada opción, en el sentido del reloj desde arriba. Con muchas, un círculo perfecto las amontona:
 * se reparten en dos columnas a los lados, con una arriba y otra abajo, y nunca se pisan.
 */
export function repartir(n: number): [number, number][] {
  if (n <= 4) return Array.from({ length: n }, (_, i) => { const g = (i / n) * Math.PI * 2 - Math.PI / 2; return [Math.cos(g) * 112, Math.sin(g) * 92] })
  const abajo = n % 2 === 0 ? 1 : 0, lado = (n - 1 - abajo) / 2, fila = 68, alto = Math.max(96, ((lado - 1) / 2) * fila + 14), y = (k: number) => (k - (lado - 1) / 2) * fila
  return [[0, -alto], ...Array.from({ length: lado }, (_, k): [number, number] => [112, y(k)]), ...(abajo ? [[0, alto] as [number, number]] : []), ...Array.from({ length: lado }, (_, k): [number, number] => [-112, y(lado - 1 - k)])]
}
