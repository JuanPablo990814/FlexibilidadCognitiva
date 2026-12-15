import { createClient } from '@/lib/supabase/server'
import { isAdmin } from '@/lib/authUtils'
import { revalidatePath } from 'next/cache'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => null)
  const id = body?.id_consentimiento
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) {
    return Response.json({ success: false, error: 'Identificador de estudiante no válido.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !isAdmin(user.email)) return Response.json({ success: false, error: 'No tienes permiso para eliminar estudiantes.' }, { status: 401 })

  const tables = ['resultados_wcst', 'resultados_cinco_puntos', 'resultados_af5', 'resultados_conners_docente'] as const
  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq('id_consentimiento', id)
    if (error) return Response.json({ success: false, error: `No se pudieron eliminar todos los resultados (${table}): ${error.message}` }, { status: 500 })
  }
  const { data, error } = await supabase.from('consentimientos').delete().eq('id_consentimiento', id).select('id_consentimiento').maybeSingle()
  if (error) return Response.json({ success: false, error: `No se pudo eliminar la ficha del estudiante: ${error.message}` }, { status: 500 })
  if (!data) return Response.json({ success: false, error: 'No se eliminó la ficha. Verifica los permisos de eliminación en Supabase.' }, { status: 403 })

  revalidatePath('/admin')
  revalidatePath('/admin/[id_usuario]', 'page')
  return Response.json({ success: true })
}
