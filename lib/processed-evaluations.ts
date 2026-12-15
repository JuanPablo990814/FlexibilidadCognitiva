import { AF5_DIMENSIONS, correctedAf5Item, scoreAf5 } from './af5-scoring'
import { fivePointExportFields } from './five-point-export'
import { schoolGroup } from './school-group'

type Row = Record<string, any>
export const AF5_EXPORT_ORDER = Object.values(AF5_DIMENSIONS).flat()

const subjects = ['C.NAT', 'HUMAN', 'MATEM', 'TECINF', 'INGLÉS', 'C.SOC', 'ARTIST', 'EDUFIS', 'ÉTICA', 'RELIG', 'EMPREN']
const gradeColumns = Object.fromEntries([1, 2, 3].flatMap(period => subjects.map(subject => [`P${period} ${subject}`, ''])))

export function connersTotal(answers: Record<number, unknown>) {
  const items = Array.from({ length: 10 }, (_, index) => answers[index + 1])
  return items.every((value): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3)
    ? items.reduce((sum, value) => sum + value, 0)
    : null
}

export function af5ExportScores(answers: Record<number, unknown>) {
  const scores = scoreAf5(answers)
  const values = Object.values(scores)
  return {
    Academico_laboral: scores.academico ?? '',
    Emocional: scores.emocional ?? '',
    Familiar: scores.familiar ?? '',
    Fisico: scores.fisico ?? '',
    Social: scores.social ?? '',
    Promedio_dimensiones_AF5: values.every((value): value is number => value !== null)
      ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2))
      : '',
  }
}

export function processedStudentRows(students: Row[], orderedResults: Row[][], af5Questions: string[], connersQuestions: string[]) {
  // Each result list is already ordered from newest to oldest.
  const [wcst, five, af5, conners] = orderedResults.map(rows => {
    const byStudent = new Map<string, Row>()
    for (const row of rows) {
      if (row.id_consentimiento && !byStudent.has(row.id_consentimiento)) byStudent.set(row.id_consentimiento, row)
    }
    return byStudent
  })

  return students.map(student => {
    const id = student.id_consentimiento
    const w = wcst.get(id)
    const f = five.get(id)
    const a = af5.get(id)
    const c = conners.get(id)
    const af5Answers = a?.respuestas ?? {}
    const connersAnswers = c?.respuestas ?? {}
    const drawingCounts = fivePointExportFields(f?.evaluacion, f?.figuras_completadas, f?.disenos)
    return {
      'Nombre del estudiante': student.nombre_estudiante,
      Grupo: schoolGroup(student.grado_estudiante, student.grupo_estudiante),
      Edad: student.edad_estudiante ?? '',
      Sexo: student.sexo ?? '',
      Estrato: student.estrato ?? '',
      'TDAH documentado': '',
      ...gradeColumns,
      'Errores perseverativos (WCST)': w?.errores_perseverativos ?? '',
      'Diseños únicos correctos (DUC)': drawingCounts.Dibujos_unicos,
      ...Object.fromEntries(connersQuestions.map((question, index) => [
        `Conners ${index + 1}. ${question}`, connersAnswers[index + 1] ?? '',
      ])),
      ...Object.fromEntries(AF5_EXPORT_ORDER.map(item => [
        `AF5 ${item}. ${af5Questions[item - 1]}`, correctedAf5Item(item, af5Answers[item]) ?? '',
      ])),
      'Total Conners (0–30)': connersTotal(connersAnswers) ?? '',
      ...af5ExportScores(af5Answers),
      'Diseños totales (DTP)': f?.figuras_completadas ?? '',
      'Diseños repetidos': drawingCounts.Dibujos_repetidos,
      'Infracciones': drawingCounts.Violaciones_regla,
      'Revisión de Cinco Puntos': f ? drawingCounts.Estado_revision : 'Sin intento',
      'Fuente conteo Cinco Puntos': f ? drawingCounts.Fuente_conteo : '',
      'Fecha Wisconsin': w?.fecha_evaluacion ?? '',
      'Fecha Cinco Puntos': f?.fecha_evaluacion ?? '',
      'Fecha Conners': c?.fecha_evaluacion ?? '',
      'Fecha AF5': a?.fecha_evaluacion ?? '',
      'ID ficha': id,
    }
  })
}
