import { deleteComparisonReport } from '../../services/DatabaseService'

export default defineEventHandler(async (event) => {
  const id = parseInt(event.context.params?.id || '0')

  if (!id || isNaN(id)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid report ID',
    })
  }

  try {
    const deleted = deleteComparisonReport(id)
    if (!deleted) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Report not found',
      })
    }
    return { success: true }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to delete report: ${errorMessage}`,
    })
  }
})
