'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export type ResearchStudent = {
  id: string
  name: string
  grade: string
  group: string
  wcst: string | null
  fivePoints: string | null
  af5: string | null
  conners: string | null
  completedTests: number
  attemptCount: number
}

export default function ResearchStudentsTable({ students }: { students: ResearchStudent[] }) {
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const visibleStudents = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    return students.filter(student => !normalized || `${student.name} ${student.grade} ${student.group}`.toLocaleLowerCase().includes(normalized))
  }, [students, query])

  const removeStudent = (student: ResearchStudent) => {
    const confirmed = window.confirm(`¿Eliminar a ${student.name} y todos sus resultados de evaluación? Esta acción no se puede deshacer.`)
    if (!confirmed) return
    setMessage('')
    startTransition(async () => {
      let result: { success?: boolean; error?: string }
      try {
        const response = await fetch('/api/admin/estudiantes', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ id_consentimiento: student.id }) })
        result = await response.json()
        if (!response.ok && !result.error) result.error = 'No se pudo eliminar el estudiante.'
      } catch {
        result = { error: 'No se pudo contactar el servidor. Inténtalo de nuevo.' }
      }
      if (!result.success) setMessage(result.error ?? 'No se pudo eliminar el estudiante.')
      else router.refresh()
    })
  }

  return <>
    <div className="site-card mb-4 flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
      <label className="block flex-1"><span className="clinical-label">Buscar estudiante</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nombre, grado o grupo" className="mt-2 w-full rounded-lg border border-[#c8d1d3] bg-white px-4 py-3 text-[#20232c] outline-none focus:border-[#302f4c]" /></label>
      <p className="text-sm text-[#657078]">{visibleStudents.length} de {students.length} estudiantes · Ordenados por pruebas completadas</p>
    </div>
    {message && <p role="alert" className="mb-4 rounded-lg bg-[#f9e8e5] p-4 text-sm text-[#9b3123]">{message}</p>}
    <div className="site-card !p-0 overflow-x-auto"><table className="w-full min-w-[1160px] text-left"><thead className="bg-[#eef3f2] text-[#50686c] text-xs uppercase tracking-[.12em]"><tr><th className="px-6 py-4">Estudiante</th><th className="px-5 py-4 text-center">Pruebas completas</th><th className="px-5 py-4 text-center">Wisconsin</th><th className="px-5 py-4 text-center">Cinco puntos</th><th className="px-5 py-4 text-center">AF5</th><th className="px-5 py-4 text-center">Conners</th><th className="px-4 py-4 text-center">Historial</th><th className="px-4 py-4 text-center">Acción</th></tr></thead><tbody className="divide-y divide-[#e1e5e4]">{visibleStudents.map(student => <tr key={student.id} className="hover:bg-[#fafbf9]"><td className="px-6 py-5"><strong className="block text-[#20232c]">{student.name}</strong><span className="text-xs text-[#657078]">Grado {student.grade} · Grupo {student.group}</span></td><td className="px-5 py-5 text-center"><span className={`inline-flex rounded-full px-3 py-1.5 text-xs font-bold ${student.completedTests === 4 ? 'bg-[#dcf5e6] text-[#17673d]' : 'bg-[#f1f0eb] text-[#657078]'}`}>{student.completedTests}/4</span></td><td className="px-5 py-5 text-center"><Status value={student.wcst} /></td><td className="px-5 py-5 text-center"><Status value={student.fivePoints} /></td><td className="px-5 py-5 text-center"><Status value={student.af5} /></td><td className="px-5 py-5 text-center"><Status value={student.conners} /></td><td className="px-4 py-5 text-center"><Link href={`/admin/${student.id}`} className="site-button site-button--light text-xs">Ver {student.attemptCount} →</Link></td><td className="px-4 py-5 text-center"><button type="button" disabled={isPending} onClick={() => removeStudent(student)} className="rounded-lg border border-[#d7aaa3] px-3 py-2 text-xs font-semibold text-[#9b3123] hover:bg-[#f9e8e5] disabled:opacity-50">{isPending ? '…' : 'Borrar'}</button></td></tr>)}</tbody></table>{visibleStudents.length === 0 && <p className="p-8 text-center text-sm text-[#657078]">No encontramos estudiantes con esa búsqueda.</p>}</div>
    <p className="mt-3 text-xs text-[#657078]">“Ver” abre el expediente con todos los intentos registrados en las cuatro pruebas.</p>
  </>
}

function Status({ value }: { value: string | null }) { return value ? <span className="inline-flex rounded-full bg-[#e8f1eb] px-3 py-1.5 text-xs font-semibold text-[#265a3b]">{value}</span> : <span className="text-sm text-[#8a9497]">Pendiente</span> }
