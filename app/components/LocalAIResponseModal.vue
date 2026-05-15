<script setup lang="ts">
interface ChatMessage {
  message_id: string
  channel_url: string
  sender_id: string
  sender_nickname: string
  type: string
  message: string
  created_at: string
  is_removed: string
}

interface Props {
  show: boolean
  messages: ChatMessage[]
  selectedMessage: ChatMessage | null
  aiResponse: string | null
  loading: boolean
  error: string | null
  appType: 'customer' | 'carer'
  channelUrl?: string
  channelName?: string
  zipName?: string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'update:show', value: boolean): void
  (e: 'query', message: string, appType: 'customer' | 'carer'): void
  (e: 'update:appType', value: 'customer' | 'carer'): void
  (e: 'saved'): void
}>()

const saving = ref(false)
const saveError = ref<string | null>(null)
const saveSuccess = ref(false)

const appTypeOptions = [
  { value: 'customer', label: 'Customer App' },
  { value: 'carer', label: 'Carer App' },
]

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function isBotMessage(msg: ChatMessage): boolean {
  return msg.sender_id?.startsWith('bot_') || msg.type === 'ADMM'
}

function close() {
  emit('update:show', false)
}

function queryAgain() {
  if (props.selectedMessage) {
    emit('query', props.selectedMessage.message, props.appType)
  }
}

function copyResponse() {
  if (props.aiResponse) {
    navigator.clipboard.writeText(props.aiResponse)
  }
}

function findPrecedingBotMessage(): { messageId: string; response: string; timestamp: string } | null {
  if (!props.selectedMessage || props.messages.length === 0) return null

  const selectedIndex = props.messages.findIndex(m => m.message_id === props.selectedMessage?.message_id)
  if (selectedIndex < 0) return null

  // Look for the first bot message after the selected user message (chronologically the bot replies after user)
  for (let i = selectedIndex + 1; i < props.messages.length; i++) {
    const msg = props.messages[i]
    if (isBotMessage(msg)) {
      return {
        messageId: msg.message_id,
        response: msg.message,
        timestamp: msg.created_at,
      }
    }
  }
  return null
}

async function saveForReporting() {
  if (!props.selectedMessage || !props.aiResponse) return

  saving.value = true
  saveError.value = null
  saveSuccess.value = false

  try {
    const botMsg = findPrecedingBotMessage()

    const reportData = {
      channel_url: props.channelUrl || '',
      channel_name: props.channelName || '',
      message_id: props.selectedMessage.message_id,
      user_message: props.selectedMessage.message,
      sender_id: props.selectedMessage.sender_id,
      sender_nickname: props.selectedMessage.sender_nickname,
      message_timestamp: props.selectedMessage.created_at,
      bot_message_id: botMsg?.messageId,
      bot_response: botMsg?.response,
      bot_timestamp: botMsg?.timestamp,
      new_response: props.aiResponse,
      new_response_app_type: props.appType,
      zip_name: props.zipName,
    }

    const response = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reportData),
    })

    if (!response.ok) {
      const data = await response.json()
      throw new Error(data.statusMessage || 'Failed to save report')
    }

    saveSuccess.value = true
    emit('saved')
    setTimeout(() => {
      saveSuccess.value = false
    }, 2000)
  } catch (e: unknown) {
    saveError.value = e instanceof Error ? e.message : 'Unknown error occurred'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="show"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50"
      @click.self="close"
    >
      <div class="bg-white rounded-lg shadow-xl w-full max-w-6xl max-h-[90vh] flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b">
          <h2 class="text-xl font-semibold text-gray-800">Local AI Query Comparison</h2>
          <button
            @click="close"
            class="text-gray-500 hover:text-gray-700 p-1"
          >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- App Type Selector -->
        <div class="px-6 py-3 bg-gray-50 border-b">
          <div class="flex items-center gap-4">
            <label class="text-sm font-medium text-gray-700">App Perspective:</label>
            <select
              :value="appType"
              @change="emit('update:appType', ($event.target as HTMLSelectElement).value as 'customer' | 'carer')"
              class="border border-gray-300 rounded-md py-1.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option v-for="opt in appTypeOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </div>
        </div>

        <!-- Body - Split Panel -->
        <div class="flex-1 flex overflow-hidden min-h-0">
          <!-- Left Panel - Conversation History -->
          <div class="w-1/2 border-r flex flex-col">
            <div class="px-4 py-3 bg-gray-50 border-b">
              <h3 class="font-medium text-gray-700">Conversation History</h3>
            </div>
            <div class="flex-1 overflow-y-auto p-4">
              <div v-if="messages.length === 0" class="text-gray-500 text-center py-8">
                No messages in this channel
              </div>
              <div v-else class="space-y-4">
                <div
                  v-for="msg in messages"
                  :key="msg.message_id"
                  class="flex gap-3 p-3 rounded-lg"
                  :class="{
                    'bg-blue-50 border-2 border-blue-300': msg.message_id === selectedMessage?.message_id,
                    'hover:bg-gray-50': msg.message_id !== selectedMessage?.message_id
                  }"
                >
                  <div class="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center"
                    :class="isBotMessage(msg) ? 'bg-purple-100' : 'bg-blue-100'"
                  >
                    <span class="text-sm font-medium" :class="isBotMessage(msg) ? 'text-purple-600' : 'text-blue-600'">
                      {{ (msg.sender_nickname || 'System').charAt(0).toUpperCase() }}
                    </span>
                  </div>
                  <div class="flex-1 min-w-0">
                    <div class="flex items-baseline gap-2">
                      <span class="font-medium text-gray-900 text-sm">
                        {{ isBotMessage(msg) ? '🤖 ' : '👤 ' }}{{ msg.sender_nickname || 'System' }}
                      </span>
                      <span class="text-xs text-gray-500">{{ formatDate(msg.created_at) }}</span>
                    </div>
                    <p class="text-gray-700 mt-1 text-sm whitespace-pre-wrap">{{ msg.message }}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Right Panel - Query Result -->
          <div class="w-1/2 flex flex-col">
            <div class="px-4 py-3 bg-gray-50 border-b">
              <h3 class="font-medium text-gray-700">Query Result</h3>
            </div>
            <div class="flex-1 overflow-y-auto p-4">
              <!-- Selected Message -->
              <div class="mb-4">
                <h4 class="text-sm font-medium text-gray-600 mb-2">User Query:</h4>
                <div class="bg-blue-50 rounded-lg p-3 border border-blue-200">
                  <p class="text-gray-800 text-sm whitespace-pre-wrap">
                    {{ selectedMessage?.message || 'No message selected' }}
                  </p>
                </div>
                <p class="text-xs text-gray-500 mt-2 italic">
                  With prefix: "{{ appType === 'customer' 
                    ? 'I need query from customer app perspective only...' 
                    : 'I need query from carer app perspective...' }}"
                </p>
              </div>

              <!-- AI Response -->
              <div>
                <h4 class="text-sm font-medium text-gray-600 mb-2">Bot Response:</h4>
                
                <!-- Loading State -->
                <div v-if="loading" class="flex items-center justify-center py-8">
                  <div class="flex items-center gap-2 text-gray-500">
                    <svg class="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Querying AI...</span>
                  </div>
                </div>

                <!-- Error State -->
                <div v-else-if="error" class="bg-red-50 rounded-lg p-4 border border-red-200">
                  <p class="text-red-700 text-sm">{{ error }}</p>
                </div>

                <!-- Response -->
                <div v-else-if="aiResponse" class="bg-purple-50 rounded-lg p-4 border border-purple-200">
                  <p class="text-gray-800 text-sm whitespace-pre-wrap">{{ aiResponse }}</p>
                </div>

                <!-- Empty State -->
                <div v-else class="text-gray-400 text-center py-8 italic">
                  Click "Query" to send this message to Local AI
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="px-6 py-4 border-t bg-gray-50 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <button
              @click="queryAgain"
              :disabled="loading || !selectedMessage"
              class="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Query Again
            </button>
            <button
              @click="saveForReporting"
              :disabled="saving || !aiResponse"
              class="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg v-if="!saveSuccess" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
              </svg>
              <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
              {{ saveSuccess ? 'Saved!' : saving ? 'Saving...' : 'Save for Reporting' }}
            </button>
          </div>
          <div class="flex items-center gap-4">
            <span v-if="saveSuccess" class="text-green-600 text-sm font-medium">Report saved successfully</span>
            <span v-if="saveError" class="text-red-600 text-sm">{{ saveError }}</span>
            <button
              @click="copyResponse"
              :disabled="!aiResponse"
              class="flex items-center gap-2 px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              Copy Response
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
