// @ts-ignore: herramienta en JavaScript
import { comoUsuario, preparar } from '../../herramientas/nube-simulada.mjs'

/** Postgres real en memoria con las migraciones del repositorio y lo mínimo de Supabase que usan. */
export async function base() {
  const db = await preparar()
  const como = <T = Record<string, unknown>>(uid: string | null, sql: string, args: unknown[] = []): Promise<T[]> => comoUsuario(db, uid, sql, args)
  const alta = async (email: string, meta: object = { app: 'hierro-y-ceniza', alias: email.split('@')[0] }): Promise<string> => (await db.query('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [email, JSON.stringify(meta)])).rows[0].id
  return { db, como, alta }
}
