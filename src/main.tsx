import { createRoot } from 'react-dom/client'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/500.css'
import '@fontsource/alegreya-sans/700.css'
import '@fontsource/saira-semi-condensed/600.css'
import '@fontsource-variable/grenze-gotisch/wght.css'
import './estilos/base.css'
import './estilos/pantallas.css'
import './estilos/lugares.css'
import './estilos/partida.css'
import './estilos/visor.css'
import { App } from './App'
import { iniciarIA } from './ia/piloto'
import { iniciarCuenta } from './cuenta/cuenta'
import { vigilarMesa } from './estado/historial'
import { iniciarSonido } from './audio/sonido'
import { cargarEquipos } from './estado/equipos'
import { cargarRetratos } from './estado/retratos'

iniciarSonido()
iniciarIA()
vigilarMesa()
void iniciarCuenta()
void cargarEquipos()
void cargarRetratos()
createRoot(document.getElementById('raiz')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
