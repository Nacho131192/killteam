import { parentPort } from 'node:worker_threads'
import { jugar, type Encargo } from './partidas'
parentPort!.on('message', (e: { id: number; x: Encargo }) => parentPort!.postMessage({ id: e.id, r: jugar(e.x) }))
