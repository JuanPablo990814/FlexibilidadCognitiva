import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import ExportExcelButton from '@/components/ExportExcelButton'
import ResearchStudentsTable from '@/components/ResearchStudentsTable'
import { isAdmin } from '@/lib/authUtils'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const studentKey = (student: any) => [student.nombre_estudiante, student.grado_estudiante, student.grupo_estudiante]
  .map(value => String(value ?? '').trim().toLocaleLowerCase()).join('|')

export default async function AdminDashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  if (!isAdmin(user.email)) redirect('/')

  const [{ data: rawStudents }, { data: wcst }, { data: fivePoints }, { data: af5 }, { data: conners }] = await Promise.all([
    supabase.from('consentimientos').select('*'),
    supabase.from('resultados_wcst').select('*').order('fecha_evaluacion', { ascending: false }),
    supabase.from('resultados_cinco_puntos').select('*').order('fecha_evaluacion', { ascending: false }),
    supabase.from('resultados_af5').select('*').order('fecha_evaluacion', { ascending: false }),
    supabase.from('resultados_conners_docente').select('*').order('fecha_evaluacion', { ascending: false }),
  ])

  const students = (rawStudents || []).filter((student, index, list) => list.findIndex(candidate => studentKey(candidate) === studentKey(student)) === index)
  const latest = (records: any[] | null, id: string) => (records || []).find(record => record.id_consentimiento === id)
  const studentRows = students.map(student => {
    const wcstResult = latest(wcst, student.id_consentimiento)
    const five = latest(fivePoints, student.id_consentimiento)
    const af5Result = latest(af5, student.id_consentimiento)
    const connersResult = latest(conners, student.id_consentimiento)
    const unique = Array.isArray(five?.evaluacion) ? five.evaluacion.filter((value: string) => value === 'unico').length : null
    const af5Mean = af5Result ? Math.round((Number(af5Result.academico_laboral) + Number(af5Result.social) + Number(af5Result.emocional) + Number(af5Result.familiar) + Number(af5Result.fisico)) / 5) : null
    const attemptCount = [wcst, fivePoints, af5, conners].reduce((count, records) => count + (records || []).filter(record => record.id_consentimiento === student.id_consentimiento).length, 0)
    return {
      id: student.id_consentimiento,
      name: student.nombre_estudiante,
      grade: student.grado_estudiante,
      group: student.grupo_estudiante,
      wcst: wcstResult ? `${wcstResult.categorias_completadas}/6 categorías` : null,
      fivePoints: five ? `${unique ?? 0} únicas · ${five.figuras_completadas}/30` : null,
      af5: af5Result ? `${af5Mean}/99 promedio` : null,
      conners: connersResult ? `${connersResult.total}/30 · ${connersResult.nombre_docente}` : null,
      completedTests: [wcstResult, five, af5Result, connersResult].filter(Boolean).length,
      attemptCount,
    }
  }).sort((a, b) => b.completedTests - a.completedTests || b.attemptCount - a.attemptCount || a.name.localeCompare(b.name, 'es'))

  return <main className="site-shell"><section className="site-hero px-6 pt-7 pb-24"><div className="max-w-7xl mx-auto"><header className="site-nav"><div className="brand-lockup"><span className="brand-dot" />Panel investigador</div><div className="nav-pills"><Link href="/" className="nav-pill">Cerrar panel</Link></div></header><div className="mt-16"><p className="site-eyebrow">Seguimiento de evaluaciones</p><h1 className="display-title display-title--small mt-3">Resultados que<br />sí se entienden.</h1><p className="site-copy text-lg max-w-2xl mt-6">Consulta el progreso de cada estudiante y las valoraciones realizadas por niños y docentes.</p></div></div></section>
    <section className="max-w-7xl mx-auto px-6 -mt-10 relative z-10 pb-12"><div className="grid grid-cols-2 lg:grid-cols-5 gap-4"><Kpi label="Estudiantes" value={students.length} detail="disponibles" /><Kpi label="Wisconsin" value={(wcst || []).length} detail="intentos registrados" /><Kpi label="Cinco puntos" value={(fivePoints || []).length} detail="ejecuciones registradas" /><Kpi label="AF5" value={(af5 || []).length} detail="cuestionarios registrados" /><Kpi label="Conners docente" value={(conners || []).length} detail="valoraciones registradas" /></div>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mt-10 mb-5"><div><p className="site-eyebrow">Estudiantes</p><h2 className="text-3xl font-semibold tracking-tight mt-2">Panel de seguimiento</h2><p className="site-copy text-sm mt-2">La descarga incluye una hoja por prueba y todos los intentos registrados.</p></div><div className="flex flex-wrap gap-3"><Link href="/admin/analisis" className="site-button">Analizar resultados</Link><ExportExcelButton /></div></div>
      <ResearchStudentsTable students={studentRows} />
    </section></main>
}

function Kpi({ label, value, detail }: { label: string, value: number, detail: string }) { return <div className="site-card"><p className="site-eyebrow">{label}</p><p className="text-4xl font-semibold tracking-tight mt-3">{value}</p><p className="text-xs text-[#657078] mt-2">{detail}</p></div> }
