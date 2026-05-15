interface AdkEvent {
  modelVersion?: string
  content?: {
    parts?: Array<{ text?: string; function_response?: { response?: { result?: string } } }>
    role?: string
  }
  author?: string
  finishReason?: string
  text?: string
  response?: string
  output?: {
    text?: string
    content?: string
  }
}

export class AdkAgentService {
  private url: string
  private appName: string
  private token: string

  constructor() {
    const config = useRuntimeConfig()
    this.url = config.adkAgentUrl || 'http://127.0.0.1:8501'
    this.appName = config.adkAgentAppName || 'app'
    this.token = config.adkAgentToken || ''
  }

  async createSession(sessionId: string, userId: string): Promise<void> {
    await $fetch(`${this.url}/apps/${this.appName}/users/${userId}/sessions/${sessionId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: {},
    })
  }

  async sendMessage(sessionId: string, message: string, userId: string): Promise<AdkEvent[]> {
    await this.createSession(sessionId, userId)

    const response = await $fetch<AdkEvent[]>(`${this.url}/run`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: {
        app_name: this.appName,
        user_id: userId,
        session_id: sessionId,
        new_message: {
          role: 'user',
          parts: [{ text: message }],
        },
        streaming: false,
      },
    })

    return response
  }

  extractTextFromResponse(events: AdkEvent[]): string | null {
    if (!Array.isArray(events) || events.length === 0) {
      return null
    }

    for (const event of events) {
      if (event?.text) {
        return event.text
      }

      if (event?.response) {
        return event.response
      }

      if (event?.output?.text) {
        return event.output.text
      }

      if (event?.output?.content) {
        return event.output.content
      }

      if (event?.content?.parts && Array.isArray(event.content.parts)) {
        for (const part of event.content.parts) {
          if (part?.text) {
            return part.text
          }
          if (part?.function_response?.response?.result) {
            const result = part.function_response.response.result
            return typeof result === 'string' ? result : JSON.stringify(result)
          }
        }
      }
    }

    return null
  }

  buildPromptWithRolePrefix(message: string, appType: 'customer' | 'carer'): string {
    if (appType === 'customer') {
      return `I need query from customer app perspective only. Important, do not mention that 'you will help me with any enquiry related Kiddocare Customer App', just mention that you are happy to help me. Here is my enquiry.\n\n${message}`
    }

    if (appType === 'carer') {
      return `I need query from carer app perspective only. Important, do not mention that 'you will help me with any enquiry related Kiddocare Carer App', just mention that you are happy to help me. Here is my enquiry.\n\n${message}`
    }

    return message
  }
}
