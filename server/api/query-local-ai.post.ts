import { AdkAgentService } from '../services/AdkAgentService'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { message, appType = 'customer', senderId } = body

  if (!message) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Message is required',
    })
  }

  const sessionId = `export_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  const userId = senderId || 'export_user'

  try {
    const adkService = new AdkAgentService()

    const prefixedMessage = adkService.buildPromptWithRolePrefix(message, appType)

    const response = await adkService.sendMessage(sessionId, prefixedMessage, userId)
    const text = adkService.extractTextFromResponse(response)

    if (text === null) {
      throw createError({
        statusCode: 500,
        statusMessage: 'Failed to extract response from AI agent',
      })
    }

    return {
      response: text,
      sessionId,
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    throw createError({
      statusCode: 500,
      statusMessage: `AI agent request failed: ${errorMessage}`,
    })
  }
})
