import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import ExportExcelButton from '@/components/ExportExcelButton'
import ResearchStudentsTable from '@/components/ResearchStudentsTable'
import { isAdmin } from '@/lib/authUtils'
import { readAllRows } from '@/lib/supabase/read-all'
import { LABELS, METRICS } from '@/lib/analysis'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export default async function AdminDashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  if (!isAdmin(user.email)) redirect('/')

  const [students, wcst, fivePoints, af5, conners, car] = await Promise.allSettled([
    readAllRows(supabase, 'consentimientos', 'id_consentimiento', { columns: 'id_consentimiento,nombre_estudiante,grado_estudiante,grupo_estudiante' }),
    readAllRows(supabase, 'resultados_wcst', 'id_resultado', { columns: 'id_resultado,id_consentimiento,fecha_evaluacion,categorias_completadas' }),
    readAllRows(supabase, 'resultados_cinco_puntos', 'id_resultado', { columns: 'id_resultado,id_consentimiento,fecha_evaluacion,evaluacion,figuras_completadas' }),
    readAllRows(supabase, 'resultados_af5', 'id_resultado', { columns: 'id_resultado,id_consentimiento,fecha_evaluacion,academico_laboral,social,emocional,familiar,fisico' }),
    readAllRows(supabase, 'resultados_conners_docente', 'id_resultado', { columns: 'id_resultado,id_consentimiento,fecha_evaluacion,total,nombre_docente' }),
    readAllRows(supabase, 'resultados_autorregulacion', 'id_resultado'),
  ])

  const queries = [students, wcst, fivePoints, af5, conners, car]
  const queryLabels = ['Estudiantes', LABELS.wcst, LABELS.cinco, LABELS.af5, LABELS.conners, LABELS.car]
  const missing = queryLabels.filter((_, index) => queries[index].status === 'rejected')
  const data = (result: typeof students) => result.status === 'fulfilled' ? result.value : []
  const dateOrder = (a: Record<string, any>, b: Record<string, any>) =>
    (Date.parse(b.fecha_evaluacion) || 0) - (Date.parse(a.fecha_evaluacion) || 0)
  const coreResults = [wcst, fivePoints, af5, conners]
  const indexed = coreResults.map(result => {
    const byStudent = new Map<string, Record<string, any>[]>()
    for (const attempt of data(result).sort(dateOrder)) {
      if (!attempt.id_consentimiento) continue
      const attempts = byStudent.get(attempt.id_consentimiento) ?? []
      attempts.push(attempt)
      byStudent.set(attempt.id_consentimiento, attempts)
    }
    return byStudent
  })
  const studentRows = data(students).map(student => {
    const attempts = indexed.map(index => index.get(student.id_consentimiento) ?? [])
    const [wcstResult, five, af5Result, connersResult] = attempts.map(rows => rows[0])
    const unique = Array.isArray(five?.evaluacion) ? five.evaluacion.filter((value: string) => value === 'unico').length : null
    const af5Mean = af5Result ? Math.round((Number(af5Result.academico_laboral) + Number(af5Result.social) + Number(af5Result.emocional) + Number(af5Result.familiar) + Number(af5Result.fisico)) / 5) : null
    const attemptCount = attempts.reduce((count, rows) => count + rows.length, 0)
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
  const studentIds = new Set(studentRows.map(student => student.id))
  const unlinked = coreResults.flatMap((result, index) => data(result)
    .filter(row => !studentIds.has(row.id_consentimiento))
    .map(row => ({ id_resultado: row.id_resultado, fecha_evaluacion: row.fecha_evaluacion, label: queryLabels[index + 1] })))
    .sort(dateOrder)

  return <main className="site-shell"><section className="site-hero px-6 pt-7 pb-24"><div className="max-w-7xl mx-auto"><header className="site-nav"><div className="brand-lockup"><span className="brand-dot" />Panel investigador</div><div className="nav-pills"><Link href="/" className="nav-pill">Cerrar panel</Link></div></header><div className="mt-16"><p className="site-eyebrow">Seguimiento de evaluaciones</p><h1 className="display-title display-title--small mt-3">Resultados que<br />sí se entienden.</h1><p className="site-copy text-lg max-w-2xl mt-6">Consulta el progreso de cada estudiante y las valoraciones realizadas por niños y docentes.</p></div></div></section>
    <section className="max-w-7xl mx-auto px-6 -mt-10 relative z-10 pb-12">
      {missing.length > 0 && <p role="alert" className="site-card mb-4 text-sm">Carga parcial. No se pudieron consultar {missing.join(', ')}.</p>}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">{queries.map((result, index) => <Kpi key={queryLabels[index]} label={queryLabels[index]} value={result.status === 'fulfilled' ? result.value.length : '—'} detail={index === 0 ? 'fichas registradas' : 'intentos registrados'} />)}</div>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mt-10 mb-5">
        <div><p className="site-eyebrow">Estudiantes</p><h2 className="text-3xl font-semibold tracking-tight mt-2">Panel de seguimiento</h2></div>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/analisis" className="site-button">Analizar resultados</Link>
          <ExportExcelButton />
          <ExportExcelButton raw />
          <ExportExcelButton processed />
        </div>
      </div>
      <ResearchStudentsTable students={studentRows} />
      {unlinked.length > 0 && <details className="site-card mt-6">
        <summary className="cursor-pointer font-semibold">Resultados sin una ficha visible ({unlinked.length})</summary>
        <ul className="mt-4 space-y-2 text-sm">{unlinked.map(record => (
          <li key={`${record.label}-${record.id_resultado}`}>{record.label} · {formatDate(record.fecha_evaluacion)} · {record.id_resultado}</li>
        ))}</ul>
      </details>}
      {data(car).length > 0 && <details className="site-card mt-6">
        <summary className="cursor-pointer font-semibold">Autorregulación Cognitiva (CAR) · {data(car).length} intentos</summary>
        <ul className="mt-4 space-y-3 text-sm">{data(car).sort(dateOrder).map(record => (
          <li key={record.id_resultado}>
            <strong>{formatDate(record.fecha_evaluacion)}</strong>
            <p>{METRICS.car.map(([key, label]) => `${label}: ${record[key] ?? 'Sin dato'}`).join(' · ')}</p>
            <p className="text-[#657078]">{record.id_resultado}</p>
          </li>
        ))}</ul>
      </details>}
    </section></main>
}

function formatDate(value: string) {
  return value ? new Date(value).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : 'Sin fecha'
}

function Kpi({ label, value, detail }: { label: string, value: number | string, detail: string }) { return <div className="site-card"><p className="site-eyebrow">{label}</p><p className="text-4xl font-semibold tracking-tight mt-3">{value}</p><p className="text-xs text-[#657078] mt-2">{detail}</p></div> }
