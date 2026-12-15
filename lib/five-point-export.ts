export function fivePointExportFields(evaluation: unknown, completed: unknown) {
  const marks = Array.isArray(evaluation) ? evaluation : []
  const classified = marks.filter(mark => ['unico', 'repetido', 'infraccion'].includes(mark)).length
  const reviewComplete = completed != null && marks.length === Number(completed) && classified === marks.length

  return {
    Dibujos_unicos: reviewComplete ? marks.filter(mark => mark === 'unico').length : '',
    Dibujos_repetidos: reviewComplete ? marks.filter(mark => mark === 'repetido').length : '',
    Violaciones_regla: reviewComplete ? marks.filter(mark => mark === 'infraccion').length : '',
    Estado_revision: reviewComplete ? 'Completa' : 'Pendiente',
  }
}
