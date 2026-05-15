import { saveComparisonReport, ComparisonReport } from '../../services/DatabaseService'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  const report: ComparisonReport = {
    channel_url: body.channel_url,
    channel_name: body.channel_name,
    message_id: body.message_id,
    user_message: body.user_message,
    sender_id: body.sender_id,
    sender_nickname: body.sender_nickname,
    message_timestamp: body.message_timestamp,
    bot_message_id: body.bot_message_id,
    bot_response: body.bot_response,
    bot_timestamp: body.bot_timestamp,
    new_response: body.new_response,
    new_response_app_type: body.new_response_app_type,
    new_response_timestamp: new Date().toISOString(),
    zip_name: body.zip_name,
    notes: body.notes,
  }

  if (!report.channel_url || !report.message_id || !report.user_message || !report.new_response) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: channel_url, message_id, user_message, new_response',
    })
  }

  if (!report.new_response_app_type || !['customer', 'carer'].includes(report.new_response_app_type)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'new_response_app_type must be "customer" or "carer"',
    })
  }

  try {
    const id = saveComparisonReport(report)
    return { id, success: true }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to save report: ${errorMessage}`,
    })
  }
})
