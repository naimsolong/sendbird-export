<script setup lang="ts">
import LocalAIResponseModal from '@/components/LocalAIResponseModal.vue'

useHead({
  title: 'Chats - Sendbird Tools'
})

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

interface ChannelInfo {
  channel_url: string
  channel_name: string
  message_count: string
  channel_member_count: string
  hasBot: boolean
}

interface ChannelMember {
  channel_url: string
  member_id: string
  member_nickname: string
  user_id: string
  nickname: string
  state: string
}

const { data: zipNames, pending: loadingZips, error: errorZips, refresh: refreshZips } = await useFetch<string[]>('/api/chats')
const selectedZip = ref<string | null>(null)
const selectedChannel = ref<string | null>(null)
const channels = ref<ChannelInfo[]>([])
const messages = ref<ChatMessage[]>([])
const channelInfo = ref<ChannelInfo | null>(null)
const members = ref<ChannelMember[]>([])
const loadingChannels = ref(false)
const loadingMessages = ref(false)
const showBots = ref(false)
const botCount = ref(0)
const totalCount = ref(0)
const messageCountFilter = ref<number | null>(null)
const minMessages = ref(0)
const maxMessages = ref(0)

// Saved reports tracking
const savedChannelUrls = ref<Set<string>>(new Set())
const savedMessageIds = ref<Set<string>>(new Set())

// Local AI Query Modal State
const showLocalAIModal = ref(false)
const selectedMessageForQuery = ref<ChatMessage | null>(null)
const localAIResponse = ref<string | null>(null)
const localAILoading = ref(false)
const localAIError = ref<string | null>(null)
const selectedAppType = ref<'customer' | 'carer'>('customer')

onMounted(() => {
  const saved = localStorage.getItem('showBotChannels')
  if (saved !== null) {
    showBots.value = saved === 'true'
  }
})

watch(showBots, (val) => {
  localStorage.setItem('showBotChannels', String(val))
  if (selectedZip.value) {
    selectedChannel.value = null
    messages.value = []
    loadChannels()
  }
})

watch(selectedZip, async (zip) => {
  if (!zip) {
    channels.value = []
    selectedChannel.value = null
    messages.value = []
    savedChannelUrls.value = new Set()
    return
  }
  
  if (zip.endsWith('_carer')) {
    selectedAppType.value = 'carer'
  } else if (zip.endsWith('_customer')) {
    selectedAppType.value = 'customer'
  }
  
  loadChannels()
  await loadSavedChannelUrls()
})

async function loadSavedChannelUrls() {
  if (!selectedZip.value) return
  try {
    const response = await fetch(`/api/reports/saved-message-ids?zipName=${selectedZip.value}`)
    const data = await response.json()
    savedChannelUrls.value = new Set(data.savedChannelUrls || [])
  } catch (e) {
    console.error('Failed to load saved channel URLs:', e)
  }
}

async function loadChannels() {
  if (!selectedZip.value) return
  loadingChannels.value = true
  selectedChannel.value = null
  messages.value = []
  try {
    const hideBotsParam = showBots.value ? 'false' : 'true'
    const minMsgParam = messageCountFilter.value > 0 ? `&minMessages=${messageCountFilter.value}` : ''
    const response = await fetch(`/api/chats/${selectedZip.value}/channels?hideBots=${hideBotsParam}${minMsgParam}`)
    const data = await response.json()
    channels.value = data.channels
    botCount.value = data.botChannelCount || 0
    totalCount.value = data.totalCount || data.channels.length
    
    const counts = data.channels.map((c: ChannelInfo) => parseInt(c.message_count))
    minMessages.value = counts.length > 0 ? Math.min(...counts) : 0
    maxMessages.value = counts.length > 0 ? Math.max(...counts) : 0
  } catch (e) {
    console.error('Failed to load channels:', e)
  } finally {
    loadingChannels.value = false
  }
}

watch(selectedChannel, async (channel) => {
  if (!channel || !selectedZip.value) {
    messages.value = []
    channelInfo.value = null
    members.value = []
    savedMessageIds.value = new Set()
    return
  }
  loadingMessages.value = true
  try {
    const response = await fetch(`/api/chats/${selectedZip.value}/${channel}`)
    const data = await response.json()
    messages.value = data.messages
    channelInfo.value = data.channel
    members.value = data.members || []
    await loadSavedMessageIds(channel)
  } catch (e) {
    console.error('Failed to load messages:', e)
  } finally {
    loadingMessages.value = false
  }
})

async function loadSavedMessageIds(channelUrl: string) {
  if (!selectedZip.value) return
  try {
    const response = await fetch(`/api/reports/saved-message-ids?zipName=${selectedZip.value}&channelUrl=${channelUrl}`)
    const data = await response.json()
    savedMessageIds.value = new Set(data.savedMessageIds || [])
  } catch (e) {
    console.error('Failed to load saved message IDs:', e)
  }
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function openLocalAIQuery(msg: ChatMessage) {
  selectedMessageForQuery.value = msg
  localAIResponse.value = null
  localAIError.value = null
  showLocalAIModal.value = true
  queryLocalAI(msg.message, selectedAppType.value)
}

async function queryLocalAI(message: string, appType: 'customer' | 'carer') {
  localAILoading.value = true
  localAIError.value = null
  try {
    const response = await fetch('/api/query-local-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, appType }),
    })
    const data = await response.json()
    if (!response.ok) {
      throw new Error(data.statusMessage || 'Failed to query AI')
    }
    localAIResponse.value = data.response
  } catch (e: unknown) {
    localAIError.value = e instanceof Error ? e.message : 'Unknown error occurred'
  } finally {
    localAILoading.value = false
  }
}

function isBotMessage(msg: ChatMessage): boolean {
  return msg.sender_id?.startsWith('bot_') || msg.type === 'ADMM'
}

const config = useRuntimeConfig()

function openSendbirdDashboard(channelUrl: string) {
  const orgId = config.public.sendbirdOrgId
  if (orgId) {
    window.open(`https://dashboard.sendbird.com/${orgId}/group-channels/${channelUrl}`, '_blank')
  } else {
    window.open(`https://dashboard.sendbird.com/group-channels/${channelUrl}`, '_blank')
  }
}

function navigateChannel(direction: 'prev' | 'next') {
  if (!selectedChannel.value || channels.value.length === 0) return
  const currentIndex = channels.value.findIndex(c => c.channel_url === selectedChannel.value)
  if (currentIndex === -1) return

  let newIndex: number
  if (direction === 'prev') {
    newIndex = currentIndex > 0 ? currentIndex - 1 : channels.value.length - 1
  } else {
    newIndex = currentIndex < channels.value.length - 1 ? currentIndex + 1 : 0
  }
  selectedChannel.value = channels.value[newIndex].channel_url
}

async function onReportSaved() {
  showLocalAIModal.value = false
  if (selectedZip.value) {
    await loadSavedChannelUrls()
    if (selectedChannel.value) {
      await loadSavedMessageIds(selectedChannel.value)
    }
  }
}
</script>

<template>
  <div class="p-6">
    <header class="mb-6">
      <h1 class="text-3xl font-bold text-gray-900">Chats</h1>
    </header>

    <div v-if="loadingZips" class="text-gray-500">Loading...</div>
    <div v-else-if="errorZips" class="text-red-500">
      Failed to load chats. <button @click="refreshZips" class="underline">Retry</button>
    </div>
    <div v-else-if="!zipNames?.length" class="text-gray-500">
      No extracted chat data found. Extract zip files first.
    </div>
    <div v-else class="space-y-6">
      <div class="bg-white shadow rounded-lg p-4">
        <label class="block text-sm font-medium text-gray-700 mb-2">Select Chat Export</label>
        <select
          v-model="selectedZip"
          class="w-full max-w-xs border border-gray-300 rounded-md py-2 px-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option :value="null">-- Select --</option>
          <option v-for="zip in zipNames" :key="zip" :value="zip">{{ zip }}</option>
        </select>
      </div>

      <div v-if="loadingChannels" class="text-gray-500">Loading channels...</div>
      
      <div v-else-if="!selectedChannel">
        <div class="flex flex-wrap items-center gap-6 mb-4">
          <div class="flex items-center gap-3">
            <input 
              type="checkbox" 
              id="showBots" 
              v-model="showBots"
              class="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <label for="showBots" class="text-gray-700 cursor-pointer">
              Show AI Bot Channels
              <span v-if="botCount > 0" class="text-gray-500 text-sm">
                ({{ botCount }} bot channel{{ botCount !== 1 ? 's' : '' }})
              </span>
            </label>
          </div>
          
          <div class="flex items-center gap-2">
            <label for="msgFilter" class="text-gray-700 text-sm">Min messages:</label>
            <input 
              type="number" 
              id="msgFilter"
              v-model="messageCountFilter"
              :min="minMessages"
              :max="maxMessages"
              placeholder="0"
              class="w-24 border border-gray-300 rounded-md py-1 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              @keyup.enter="loadChannels"
            />
            <span v-if="minMessages > 0 || maxMessages > 0" class="text-gray-500 text-sm">
              ({{ minMessages }} - {{ maxMessages }})
            </span>
          </div>
        </div>


        <div v-if="channels.length === 0 && !selectedChannel" class="text-center py-12 text-gray-500">
          No channels available
        </div>
      
        <div v-else>
          <h2 class="text-lg font-semibold text-gray-800 mb-3">
            Channels ({{ channels.length }}{{ !showBots && botCount > 0 ? ` of ${totalCount}` : '' }})
          </h2>
          
          <div class="bg-white shadow rounded-lg overflow-hidden">
            <table class="w-full">
              <thead class="bg-gray-50">
                <tr>
                  <th class="text-left py-3 px-4 font-semibold text-gray-700">Channel</th>
                  <th class="text-center py-3 px-4 font-semibold text-gray-700">Messages</th>
                  <th class="text-center py-3 px-4 font-semibold text-gray-700">Members</th>
                  <th class="text-center py-3 px-4 font-semibold text-gray-700">Action</th>
                </tr>
              </thead>
              <tbody>
                <tr 
                  v-for="ch in channels" 
                  :key="ch.channel_url"
                  class="border-t border-gray-100 hover:bg-gray-50 cursor-pointer"
                  @click="selectedChannel = ch.channel_url"
                >
                  <td class="py-3 px-4 text-gray-800">
                    <span v-if="ch.hasBot" class="mr-2">🤖</span>
                    <span v-if="savedChannelUrls.has(ch.channel_url)" class="mr-2">📋</span>
                    {{ ch.channel_name || ch.channel_url }}
                    <button
                      @click.stop="openSendbirdDashboard(ch.channel_url)"
                      class="ml-2 text-gray-400 hover:text-gray-600"
                      title="Open in Sendbird Dashboard"
                    >
                      <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                    </button>
                  </td>
                  <td class="py-3 px-4 text-gray-600 text-center">{{ ch.message_count }}</td>
                  <td class="py-3 px-4 text-gray-600 text-center">{{ ch.channel_member_count }}</td>
                  <td class="py-3 px-4 text-center">
                    <button class="text-blue-600 hover:text-blue-800">View</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div v-if="selectedChannel">
        <div class="mb-4 flex items-center gap-2">
          <button
            @click="selectedChannel = null"
            class="text-blue-600 hover:text-blue-800 flex items-center gap-1"
          >
            ← Back to channels
          </button>
          <span class="text-gray-300">|</span>
          <button
            @click="navigateChannel('prev')"
            class="text-gray-600 hover:text-gray-800 p-1"
            title="Previous channel"
          >
            ←
          </button>
          <span class="text-sm text-gray-500">
            {{ channels.findIndex(c => c.channel_url === selectedChannel) + 1 }} / {{ channels.length }}
          </span>
          <button
            @click="navigateChannel('next')"
            class="text-gray-600 hover:text-gray-800 p-1"
            title="Next channel"
          >
            →
          </button>
        </div>
        
        <div v-if="loadingMessages" class="text-gray-500">Loading messages...</div>
        
        <div v-else-if="messages.length > 0" class="space-y-4">
          <div class="bg-white shadow rounded-lg p-4">
            <div class="border-b pb-3 mb-4">
              <h2 class="text-xl font-semibold text-gray-800 flex items-center gap-2">
                <span v-if="channelInfo?.hasBot">🤖</span>
                <span v-if="selectedChannel && savedChannelUrls.has(selectedChannel)">📋</span>
                {{ channelInfo?.channel_name || selectedChannel }}
                <button
                  v-if="selectedChannel"
                  @click="openSendbirdDashboard(selectedChannel)"
                  class="ml-2 text-gray-400 hover:text-gray-600"
                  title="Open in Sendbird Dashboard"
                >
                  <svg class="w-5 h-5 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                </button>
              </h2>
              <p class="text-sm text-gray-500">{{ messages.length }} messages</p>
            </div>
            
            <div v-if="members.length > 0" class="mb-4">
              <h3 class="text-sm font-medium text-gray-700 mb-2">Participants ({{ members.length }})</h3>
              <div class="flex flex-wrap gap-2">
                <div 
                  v-for="member in members" 
                  :key="member.member_id"
                  class="flex items-center gap-2 bg-gray-100 rounded-full px-3 py-1"
                >
                  <div class="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center">
                    <span class="text-blue-600 text-xs font-medium">
                      {{ (member.member_nickname || member.nickname || '?').charAt(0).toUpperCase() }}
                    </span>
                  </div>
                  <span class="text-sm text-gray-700">
                    {{ member.member_nickname || member.nickname || 'Unknown' }}
                    <span v-if="member.user_id.startsWith('bot_')" class="text-xs text-gray-500">🤖</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
          
          <div class="bg-white shadow rounded-lg p-4">
            <h3 class="text-sm font-medium text-gray-700 mb-3">Conversation</h3>
            <div class="space-y-4 max-h-[calc(100vh-500px)] overflow-y-auto">
              <div
                v-for="msg in messages"
                :key="msg.message_id"
                class="flex gap-3 p-3 rounded-lg hover:bg-gray-50 items-start"
              >
                <div class="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center"
                  :class="isBotMessage(msg) ? 'bg-purple-100' : 'bg-blue-100'"
                >
                  <span class="font-medium"
                    :class="isBotMessage(msg) ? 'text-purple-600' : 'text-blue-600'"
                  >
                    {{ (msg.sender_nickname || 'System').charAt(0).toUpperCase() }}
                  </span>
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-baseline gap-2">
                    <span class="font-medium text-gray-900">
                      {{ isBotMessage(msg) ? '🤖 ' : '' }}{{ msg.sender_nickname || 'System' }}
                      <span v-if="savedMessageIds.has(msg.message_id)" class="ml-1 text-green-600">📋</span>
                    </span>
                    <span class="text-xs text-gray-500">{{ formatDate(msg.created_at) }}</span>
                  </div>
                  <p class="text-gray-700 mt-1 whitespace-pre-wrap">{{ msg.message }}</p>
                </div>
                <button
                  v-if="!isBotMessage(msg) && msg.type !== 'ADMM'"
                  @click.stop="openLocalAIQuery(msg)"
                  class="flex-shrink-0 text-purple-600 hover:text-purple-800 text-sm font-medium px-2 py-1 rounded hover:bg-purple-50"
                  title="Query with Local AI"
                >
                  Query
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Local AI Query Modal -->
    <LocalAIResponseModal
      :show="showLocalAIModal"
      :messages="messages"
      :selected-message="selectedMessageForQuery"
      :ai-response="localAIResponse"
      :loading="localAILoading"
      :error="localAIError"
      :app-type="selectedAppType"
      :channel-url="selectedChannel ?? undefined"
      :channel-name="channelInfo?.channel_name ?? undefined"
      :zip-name="selectedZip ?? undefined"
      @update:show="showLocalAIModal = $event"
      @query="queryLocalAI"
      @update:app-type="selectedAppType = $event"
      @saved="onReportSaved"
    />
  </div>
</template>