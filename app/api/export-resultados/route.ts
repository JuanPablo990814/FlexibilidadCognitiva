import * as XLSX from 'xlsx'
import { createClient } from '@/lib/supabase/server'
import { readAllRows } from '@/lib/supabase/read-all'
import { fivePointExportFields } from '@/lib/five-point-export'
import { AF5_INVERTED_ITEMS, correctedAf5Item } from '@/lib/af5-scoring'
import { af5ExportScores, connersTotal, processedStudentRows } from '@/lib/processed-evaluations'

const AF5_QUESTIONS = [
  'Hago bien los trabajos escolares.', 'Hago fácilmente amigos.', 'Tengo miedo de algunas cosas.', 'Soy criticado en casa.', 'Me cuido físicamente.', 'Mis profesores me consideran un buen trabajador.', 'Soy una persona amigable.', 'Muchas cosas me ponen nervioso.', 'Me siento feliz en casa.', 'Me buscan para realizar actividades deportivas.', 'Trabajo mucho en clase.', 'Es difícil para mí hacer amigos.', 'Me asusto con facilidad.', 'Mi familia está decepcionada de mí.', 'Me considero elegante.', 'Mis profesores me estiman.', 'Soy una persona alegre.', 'Cuando los mayores me dicen algo me pongo muy nervioso.', 'Mi familia me ayudaría en cualquier tipo de problemas.', 'Me gusta cómo soy físicamente.', 'Soy un buen trabajador.', 'Me cuesta hablar con desconocidos.', 'Me pongo muy nervioso cuando me pregunta el profesor.', 'Mis padres me dan confianza.', 'Soy bueno haciendo deporte.', 'Mis profesores me consideran inteligente y trabajador.', 'Tengo muchos amigos.', 'Me siento nervioso.', 'Me siento querido por mis padres.', 'Soy una persona atractiva.',
]

const CONNERS_QUESTIONS = [
  'Tiene excesiva inquietud motora.', 'Tiene explosiones impredecibles de mal genio.', 'Se distrae fácilmente, tiene escasa atención.', 'Molesta frecuentemente a otros niños.', 'Tiene aspecto enfadado, huraño.', 'Cambia bruscamente sus estados de ánimo.', 'Intranquilo, siempre en movimiento.', 'Es impulsivo e irritable.', 'No termina las tareas que empieza.', 'Sus esfuerzos se frustran fácilmente.',
]

const questionColumn = (number: number, question: string) => `Pregunta ${number}: ${question}`

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('No autorizado', { status: 401 })

  try {
    const mode = new URL(request.url).searchParams.get('modo')
    const processed = mode === 'procesado'
    const [students, ...results] = await Promise.all([
      readAllRows(supabase, 'consentimientos', 'id_consentimiento', {
        columns: processed ? '*' : 'id_consentimiento,nombre_estudiante,grado_estudiante,grupo_estudiante',
      }),
      ...['resultados_wcst', 'resultados_cinco_puntos', 'resultados_af5', 'resultados_conners_docente']
        .map(table => readAllRows(supabase, table, 'id_resultado')),
    ])
    const ordered = results.map(rows => rows.sort((a, b) => Date.parse(b.fecha_evaluacion) - Date.parse(a.fecha_evaluacion)))
    return exportWorkbook(students, ordered, mode)
  } catch (error) {
    console.error('Error exportando evaluaciones:', error)
    return Response.json({ error: 'No fue posible generar el Excel.' }, { status: 500 })
  }
}

function exportWorkbook(students: Record<string, any>[], results: Record<string, any>[][], mode: string | null) {
  const [wcst, fivePoints, af5, conners] = results
  const processed = mode === 'procesado'
  const studentsById = new Map((students || []).map(student => [student.id_consentimiento, student]))
  const studentFields = (id: string) => {
    const student = studentsById.get(id)
    return { Estudiante: student?.nombre_estudiante ?? 'Sin estudiante', Grado: student?.grado_estudiante ?? '', Grupo: student?.grupo_estudiante ?? '' }
  }
  const records = (values: any[] | null) => values || []
  const workbook = XLSX.utils.book_new()
  const addSheet = (name: string, rows: any[]) => XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), name)
  const sourceFields = (record: Record<string, any>) => ({
    ...studentFields(record.id_consentimiento),
    Fecha: record.fecha_evaluacion,
    Id_intento: record.id_resultado,
  })
  const answerFields = (questions: string[], answers: Record<number, unknown>) => Object.fromEntries(
    questions.map((question, index) => [questionColumn(index + 1, question), answers[index + 1] ?? '']),
  )

  if (mode === 'original') {
    addSheet('Wisconsin', wcst.map(record => ({
      ...sourceFields(record),
      ...Object.fromEntries(Array.from({ length: 64 }, (_, index) => [
        `Ensayo_${index + 1}_opción_elegida_índice_0_a_3`, record.historial?.[index]?.estimuloElegidoIdx ?? '',
      ])),
    })))
    addSheet('Cinco puntos', fivePoints.map(record => ({
      ...sourceFields(record),
      ...Object.fromEntries(Array.from({ length: 30 }, (_, index) => [
        `Figura_${index + 1}_trazos`,
        record.disenos?.[index] == null ? '' : JSON.stringify(record.disenos[index]),
      ])),
    })))
    addSheet('AF5', af5.map(record => ({
      ...sourceFields(record),
      ...answerFields(AF5_QUESTIONS, record.respuestas ?? {}),
    })))
    addSheet('Conners docente', conners.map(record => ({
      ...sourceFields(record),
      Docente: record.nombre_docente,
      Curso: record.curso_observado,
      Observaciones: record.observaciones,
      ...answerFields(CONNERS_QUESTIONS, record.respuestas ?? {}),
    })))
    return downloadWorkbook(workbook, 'Respuestas_originales.xlsx')
  }

  const wcstRows = records(wcst).map(record => {
    const trials = Array.isArray(record.historial) ? record.historial : []
    return { ...studentFields(record.id_consentimiento), Fecha: record.fecha_evaluacion, Categorias: record.categorias_completadas, Aciertos: record.total_aciertos, Errores_perseverativos: record.errores_perseverativos, Errores_no_perseverativos: record.errores_no_perseverativos, Fallos_mantenimiento: record.fallos_al_mantener, ...Object.fromEntries(Array.from({ length: 64 }, (_, index) => [`Ensayo_${index + 1}`, trials[index] ? (trials[index].correcto ? 'Acierto' : trials[index].esPersonerativo ? 'Error perseverativo' : 'Error') : ''])) }
  })
  const fivePointRows = records(fivePoints).map(record => {
    const evaluation = Array.isArray(record.evaluacion) ? record.evaluacion : []
    return {
      ...studentFields(record.id_consentimiento),
      Fecha: record.fecha_evaluacion,
      Figuras_completadas: record.figuras_completadas,
      Tiempo_segundos: record.tiempo_segundos,
      Comprendio_instruccion: record.comprendio_instruccion,
      Repitio_instruccion: record.repitio_instruccion,
      ...fivePointExportFields(evaluation, record.figuras_completadas, record.disenos),
      ...Object.fromEntries(Array.from({ length: 30 }, (_, index) => [
        `Figura_${index + 1}_clasificacion`, evaluation[index] ?? '',
      ])),
    }
  })
  const af5Rows = records(af5).map(record => {
    const answers = record.respuestas || {}
    if (processed) return {
      ...sourceFields(record),
      ...af5ExportScores(answers),
      ...Object.fromEntries(AF5_QUESTIONS.map((question, index) => [
        questionColumn(index + 1, question), correctedAf5Item(index + 1, answers[index + 1]) ?? '',
      ])),
    }
    return { ...studentFields(record.id_consentimiento), Fecha: record.fecha_evaluacion, Academico_laboral: record.academico_laboral, Social: record.social, Emocional: record.emocional, Familiar: record.familiar, Fisico: record.fisico, ...Object.fromEntries(AF5_QUESTIONS.map((question, index) => [questionColumn(index + 1, question), answers[index + 1] ?? ''])) }
  })
  const connersRows = records(conners).map(record => {
    const answers = record.respuestas || {}
    return { ...studentFields(record.id_consentimiento), Fecha: record.fecha_evaluacion, Docente: record.nombre_docente, Curso: record.curso_observado, Total: processed ? connersTotal(answers) ?? '' : record.total, Observaciones: record.observaciones, ...answerFields(CONNERS_QUESTIONS, answers) }
  })
  const summaryRows = [...wcstRows.map(row => ({ ...row, Prueba: 'Wisconsin' })), ...fivePointRows.map(row => ({ ...row, Prueba: 'Cinco puntos' })), ...af5Rows.map(row => ({ ...row, Prueba: 'AF5' })), ...connersRows.map(row => ({ ...row, Prueba: 'Conners docente' }))]

  if (processed) {
    const matrix = XLSX.utils.json_to_sheet(processedStudentRows(students, results, AF5_QUESTIONS, CONNERS_QUESTIONS))
    if (matrix['!ref']) matrix['!autofilter'] = { ref: matrix['!ref'] }
    matrix['!cols'] = [{ wch: 36 }, ...Array.from({ length: 38 }, () => ({ wch: 16 })), { wch: 26 }, { wch: 29 }, ...Array.from({ length: 40 }, () => ({ wch: 42 }))]
    XLSX.utils.book_append_sheet(workbook, matrix, 'Datos procesados')
  } else {
    addSheet('Resumen', summaryRows)
  }
  addSheet('Wisconsin', wcstRows)
  addSheet('Cinco puntos', fivePointRows)
  addSheet('AF5', af5Rows)
  addSheet('Conners docente', connersRows)

  if (processed) {
    addSheet('Criterios', [
      { Campo: 'Matriz por estudiante', Método: 'Último intento guardado de cada prueba por ID de ficha. Las hojas individuales conservan los intentos.' },
      { Campo: 'AF5', Método: `100 menos la respuesta original para los ítems ${AF5_INVERTED_ITEMS.join(', ')}. Promedio de seis ítems por dimensión y de cinco dimensiones para el promedio global.` },
      { Campo: 'Cinco Puntos', Método: 'DUC = diseños totales menos repetidos e infracciones. Se prioriza la revisión docente completa. El conteo automático provisional compara segmentos visibles sin importar el orden o sentido de los trazos y marca como infracción figuras vacías o conexiones inválidas. Si faltan trazos, el conteo queda vacío.' },
      { Campo: 'Conners', Método: 'Suma de diez respuestas de 0 a 3. La lista del archivo de referencia usa etiquetas 1 a 4.' },
      { Campo: 'Campos externos', Método: 'Las notas y el TDAH documentado quedan vacíos para completar con fuentes verificadas. Sexo y estrato se incluyen si figuran en la ficha.' },
      { Campo: 'Datos faltantes', Método: 'Las celdas vacías representan datos ausentes o cálculos pendientes. El cero es un valor registrado o calculado.' },
    ])
  }
  return downloadWorkbook(workbook, processed ? 'Datos_procesados.xlsx' : 'Resultados_evaluaciones.xlsx')
}

function downloadWorkbook(workbook: XLSX.WorkBook, filename: string) {
  const bytes = new Uint8Array(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }))
  return new Response(bytes, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store' } })
}
