export const AF5_DIMENSIONS = {
  academico: [1, 11, 16, 21, 26, 6],
  emocional: [13, 18, 23, 28, 3, 8],
  familiar: [14, 19, 24, 29, 4, 9],
  fisico: [10, 15, 20, 25, 30, 5],
  social: [12, 17, 2, 22, 27, 7],
} as const

export const AF5_INVERTED_ITEMS = [3, 4, 8, 12, 13, 14, 18, 22, 23, 28] as const
const inverseItems = new Set<number>(AF5_INVERTED_ITEMS)

export function correctedAf5Item(item: number, value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 99) return null
  return inverseItems.has(item) ? 100 - value : value
}

export function scoreAf5(answers: Record<number, unknown>) {
  const dimension = (items: readonly number[]) => {
    const scores = items.map(item => correctedAf5Item(item, answers[item]))
    if (!scores.every((value): value is number => value !== null)) return null
    return Number((scores.reduce((sum, value) => sum + value, 0) / scores.length).toFixed(2))
  }
  return {
    academico: dimension(AF5_DIMENSIONS.academico),
    emocional: dimension(AF5_DIMENSIONS.emocional),
    familiar: dimension(AF5_DIMENSIONS.familiar),
    fisico: dimension(AF5_DIMENSIONS.fisico),
    social: dimension(AF5_DIMENSIONS.social),
  }
}
