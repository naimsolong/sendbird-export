/**
 * ADK Agent Service for CLI
 * Standalone version that doesn't depend on Nuxt runtime config
 */

const ADK_AGENT_URL = process.env.ADK_AGENT_URL || 'http://127.0.0.1:8501'
const ADK_AGENT_APP_NAME = process.env.ADK_AGENT_APP_NAME || 'app'
const ADK_AGENT_TOKEN = process.env.ADK_AGENT_TOKEN || ''

export class AdkAgentServiceCli {
  async createSession(sessionId, userId) {
    const response = await fetch(`${ADK_AGENT_URL}/apps/${ADK_AGENT_APP_NAME}/users/${userId}/sessions/${sessionId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ADK_AGENT_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    })
    if (!response.ok) {
      throw new Error(`Failed to create session: ${response.statusText}`)
    }
    return response.json()
  }

  async sendMessage(sessionId, message, userId) {
    await this.createSession(sessionId, userId)

    const response = await fetch(`${ADK_AGENT_URL}/run`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ADK_AGENT_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        app_name: ADK_AGENT_APP_NAME,
        user_id: userId,
        session_id: sessionId,
        new_message: {
          role: 'user',
          parts: [{ text: message }],
        },
        streaming: false,
      }),
    })

    if (!response.ok) {
      throw new Error(`Failed to send message: ${response.statusText}`)
    }

    return response.json()
  }

  extractTextFromResponse(events) {
    if (!Array.isArray(events) || events.length === 0) {
      return null
    }

    for (const event of events) {
      if (event?.text) return event.text
      if (event?.response) return event.response
      if (event?.output?.text) return event.output.text
      if (event?.output?.content) return event.output.content

      if (event?.content?.parts && Array.isArray(event.content.parts)) {
        for (const part of event.content.parts) {
          if (part?.text) return part.text
          if (part?.function_response?.response?.result) {
            const result = part.function_response.response.result
            return typeof result === 'string' ? result : JSON.stringify(result)
          }
        }
      }
    }

    return null
  }

  buildPromptWithRolePrefix(message, appType) {
    if (appType === 'customer') {
      return `I need query from customer app perspective only. Important, do not mention that 'you will help me with any enquiry related Kiddocare Customer App', just mention that you are happy to help me. Here is my enquiry.\n\n${message}`
    }
    if (appType === 'carer') {
      return `I need query from carer app perspective only. Important, do not mention that 'you will help me with any enquiry related Kiddocare Carer App', just mention that you are happy to help me. Here is my enquiry.\n\n${message}`
    }
    return message
  }
}