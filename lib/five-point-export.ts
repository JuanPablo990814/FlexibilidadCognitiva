const validMarks = ['unico', 'repetido', 'infraccion']

function classifySavedDesigns(designs: unknown, completed: number): string[] | null {
  if (!Array.isArray(designs) || designs.length !== completed) return null

  const seen = new Set<string>()
  const marks: string[] = []
  for (const design of designs) {
    const lines: unknown = design?.lines
    if (!Array.isArray(lines)) return null
    const segments = new Set<string>()
    let invalid = lines.length === 0
    for (const line of lines) {
      if (!Array.isArray(line) || line.length !== 2 ||
        !line.every(point => Number.isInteger(point) && point >= 0 && point <= 4) || line[0] === line[1]) {
        invalid = true
        break
      }
      const a = Math.min(line[0], line[1])
      const b = Math.max(line[0], line[1])
      // A full diagonal has the same visible segments as two strokes through the centre.
      if ((a === 0 && b === 4) || (a === 1 && b === 3)) {
        segments.add(`${a}-2`)
        segments.add(`2-${b}`)
      } else {
        segments.add(`${a}-${b}`)
      }
    }
    if (invalid) {
      marks.push('infraccion')
      continue
    }
    const key = Array.from(segments).sort().join(',')
    marks.push(seen.has(key) ? 'repetido' : 'unico')
    seen.add(key)
  }
  return marks
}

export function fivePointExportFields(evaluation: unknown, completed: unknown, designs?: unknown) {
  const marks = Array.isArray(evaluation) ? evaluation : []
  const total = typeof completed === 'number' ? completed : NaN
  const reviewComplete = Number.isInteger(total) && marks.length === total && marks.every(mark => validMarks.includes(mark))
  const scores = reviewComplete ? marks : classifySavedDesigns(designs, total)

  return {
    Dibujos_unicos: scores?.filter(mark => mark === 'unico').length ?? '',
    Dibujos_repetidos: scores?.filter(mark => mark === 'repetido').length ?? '',
    Violaciones_regla: scores?.filter(mark => mark === 'infraccion').length ?? '',
    Estado_revision: reviewComplete ? 'Completa' : 'Pendiente',
    Fuente_conteo: reviewComplete ? 'Revisión docente' : scores ? 'Automático provisional' : 'Trazos insuficientes',
  }
}
