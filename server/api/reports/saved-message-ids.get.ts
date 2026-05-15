import { getComparisonReports } from '../../services/DatabaseService'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  
  const zipName = query.zipName as string | undefined
  const channelUrl = query.channelUrl as string | undefined
  
  if (!zipName) {
    throw createError({
      statusCode: 400,
      statusMessage: 'zipName is required'
    })
  }
  
  const reports = getComparisonReports({ zipName, channelUrl })
  
  if (channelUrl) {
    const savedMessageIds = reports.map(r => r.message_id)
    return { savedMessageIds }
  } else {
    const savedChannelUrls = [...new Set(reports.map(r => r.channel_url))]
    return { savedChannelUrls }
  }
})