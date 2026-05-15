import { getComparisonReports, ReportFilters } from '../../services/DatabaseService'

export default defineEventHandler(async (event) => {
  const query = getQuery(event) as Record<string, string>

  const filters: ReportFilters = {
    channelUrl: query.channelUrl,
    zipName: query.zipName,
    appType: query.appType as 'customer' | 'carer' | undefined,
    startDate: query.startDate,
    endDate: query.endDate,
  }

  try {
    const reports = getComparisonReports(filters)
    return { reports }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to fetch reports: ${errorMessage}`,
    })
  }
})
