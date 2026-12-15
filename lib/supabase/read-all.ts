import type { createClient } from './server'

export async function readAllRows(
  supabase: Awaited<ReturnType<typeof createClient>>,
  table: string,
  key: string,
  options: { columns?: string; studentId?: string } = {},
) {
  const rows: Record<string, any>[] = []
  for (;;) {
    let query = supabase.from(table).select(options.columns ?? '*', { count: 'exact' })
    if (options.studentId) query = query.eq('id_consentimiento', options.studentId)
    const { data, error, count } = await query.order(key).range(rows.length, rows.length + 499)
    if (error) throw new Error(`No se pudo consultar ${table}.`)
    const page = (data ?? []) as unknown as Record<string, any>[]
    rows.push(...page)
    if (count !== null && rows.length >= count) return rows
    if (!page.length) {
      if (count !== null && rows.length < count) throw new Error(`Lectura incompleta de ${table}.`)
      return rows
    }
  }
}
