<script setup lang="ts">
import * as XLSX from 'xlsx'

useHead({
  title: 'Reports - Sendbird Tools'
})

interface ComparisonReport {
  id: number
  channel_url: string
  channel_name: string
  message_id: string
  user_message: string
  sender_id: string
  sender_nickname: string
  message_timestamp: string
  bot_message_id: string
  bot_response: string
  bot_timestamp: string
  new_response: string
  new_response_app_type: 'customer' | 'carer'
  new_response_timestamp: string
  zip_name: string
  created_at: string
  notes: string
}

const { data: reportsData, pending: loading, error, refresh } = await useFetch<{ reports: ComparisonReport[] }>('/api/reports')
const reports = computed(() => reportsData.value?.reports || [])

// Filters
const filterChannelUrl = ref('')
const filterZipName = ref('')
const filterAppType = ref<'all' | 'customer' | 'carer'>('all')
const filterNotes = ref('')

const uniqueChannelUrls = computed(() => [...new Set(reports.value.map(r => r.channel_url))])
const uniqueZipNames = computed(() => [...new Set(reports.value.map(r => r.zip_name).filter(Boolean))])
const uniqueNotes = computed(() => [...new Set(reports.value.map(r => r.notes).filter(Boolean))])

const filteredReports = computed(() => {
  return reports.value.filter(r => {
    if (filterChannelUrl.value && r.channel_url !== filterChannelUrl.value) return false
    if (filterZipName.value && r.zip_name !== filterZipName.value) return false
    if (filterAppType.value !== 'all' && r.new_response_app_type !== filterAppType.value) return false
    if (filterNotes.value && r.notes !== filterNotes.value) return false
    return true
  })
})

// Compare view
const selectedReportIds = ref<number[]>([])
const compareMode = ref(false)

function toggleCompareMode() {
  compareMode.value = !compareMode.value
  if (!compareMode.value) {
    selectedReportIds.value = []
  }
}

function toggleReportSelection(id: number) {
  const index = selectedReportIds.value.indexOf(id)
  if (index > -1) {
    selectedReportIds.value.splice(index, 1)
  } else if (selectedReportIds.value.length < 2) {
    selectedReportIds.value.push(id)
  } else {
    // Replace the oldest selection
    selectedReportIds.value.shift()
    selectedReportIds.value.push(id)
  }
}

const selectedReports = computed(() =>
  selectedReportIds.value.map(id => reports.value.find(r => r.id === id)).filter(Boolean) as ComparisonReport[]
)

// Delete
const deletingId = ref<number | null>(null)

const config = useRuntimeConfig()

function openSendbirdDashboard(channelUrl: string) {
  const orgId = config.public.sendbirdOrgId
  if (orgId) {
    window.open(`https://dashboard.sendbird.com/${orgId}/group-channels/${channelUrl}`, '_blank')
  } else {
    window.open(`https://dashboard.sendbird.com/group-channels/${channelUrl}`, '_blank')
  }
}

async function deleteReport(id: number) {
  if (!confirm('Are you sure you want to delete this report?')) return

  deletingId.value = id
  try {
    await fetch(`/api/reports/${id}`, { method: 'DELETE' })
    await refresh()
  } catch (e) {
    console.error('Failed to delete report:', e)
  } finally {
    deletingId.value = null
  }
}

// Format date
function formatDate(dateStr: string): string {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// Print
function printFilteredReports() {
  // Create a printable table with all filtered reports
  const printContent = generatePrintTable(filteredReports.value)
  const printWindow = window.open('', '_blank')
  if (printWindow) {
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>AI Query Reports - ${new Date().toLocaleDateString()}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          h1 { text-align: center; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; vertical-align: top; }
          th { background-color: #f5f5f5; font-weight: bold; }
          tr:nth-child(even) { background-color: #f9f9f9; }
          .badge { padding: 2px 6px; border-radius: 3px; font-size: 10px; }
          .badge-customer { background: #dbeafe; color: #1e40af; }
          .badge-carer { background: #dcfce7; color: #166534; }
          .section-label { font-size: 10px; color: #666; margin-bottom: 2px; }
          .message-content { white-space: pre-wrap; }
        </style>
      </head>
      <body>
        <h1>AI Query Reports</h1>
        <p style="text-align:center; color:#666;">Generated on ${new Date().toLocaleString()}</p>
        ${printContent}
      </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.print()
  }
}

function exportToExcel() {
  const reports = filteredReports.value
  if (reports.length === 0) {
    alert('No reports to export.')
    return
  }

  const data = reports.map(r => ({
    'Channel Name': r.channel_name || '-',
    'Channel URL': r.channel_url || '-',
    'App Type': r.new_response_app_type === 'customer' ? 'Customer App' : 'Carer App',
    'User Message': r.user_message || '-',
    'Original AI Agent Response': r.bot_response || 'No original response',
    'New AI Agent Response': r.new_response || '-',
    'Dashboard Link': getDashboardUrl(r.channel_url)
  }))

  const worksheet = XLSX.utils.json_to_sheet(data)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'AI Query Reports')

  const dateStr = new Date().toISOString().split('T')[0]
  XLSX.writeFile(workbook, `ai-query-reports-${dateStr}.xlsx`)
}

function getDashboardUrl(channelUrl: string): string {
  const orgId = config.public.sendbirdOrgId
  if (orgId) {
    return `https://dashboard.sendbird.com/${orgId}/group-channels/${channelUrl}`
  }
  return `https://dashboard.sendbird.com/group-channels/${channelUrl}`
}

function generatePrintTable(reports: ComparisonReport[]): string {
  if (reports.length === 0) {
    return '<p>No reports to print.</p>'
  }

  const escapeHtmlLocal = (text: string): string => {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;')
  }

  const rows = reports.map(r => `
    <tr>
      <td>${escapeHtmlLocal(r.channel_name || '-')}</td>
      <td>${escapeHtmlLocal(r.channel_url || '-')}</td>
      <td>
        <span class="badge ${r.new_response_app_type === 'customer' ? 'badge-customer' : 'badge-carer'}">
          ${r.new_response_app_type === 'customer' ? 'Customer App' : 'Carer App'}
        </span>
      </td>
      <td>
        <div class="message-content">${escapeHtmlLocal(r.user_message || '-')}</div>
      </td>
      <td>
        <div class="message-content">${escapeHtmlLocal(r.bot_response || 'No original response')}</div>
      </td>
      <td>
        <div class="message-content">${escapeHtmlLocal(r.new_response || '-')}</div>
      </td>
      <td><a href="${getDashboardUrl(r.channel_url)}" target="_blank">View in Dashboard</a></td>
    </tr>
  `).join('')

  return `
    <table>
      <thead>
        <tr>
          <th>Channel Name</th>
          <th>Channel URL</th>
          <th>App Type</th>
          <th>User Message</th>
          <th>Original AI Agent Response</th>
          <th>New AI Agent Response</th>
          <th>Dashboard</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  `
}

// Compare view
</script>

<template>
  <div class="p-6">
    <header class="mb-6 flex items-center justify-between">
      <h1 class="text-3xl font-bold text-gray-900">AI Query Reports</h1>
      <div class="flex items-center gap-3">
        <button
          v-if="filteredReports.length > 0"
          @click="exportToExcel"
          class="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Export to Excel
        </button>
        <button
          v-if="filteredReports.length > 0"
          @click="printFilteredReports"
          class="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          Print All
        </button>
      </div>
    </header>

    <!-- Filters -->
    <div class="bg-white shadow rounded-lg p-4 mb-6">
      <div class="flex flex-wrap gap-4">
        <div class="flex items-center gap-2">
          <label class="text-sm font-medium text-gray-700">Channel:</label>
          <select v-model="filterChannelUrl" class="border border-gray-300 rounded-md py-1.5 px-3 text-sm">
            <option value="">All Channels</option>
            <option v-for="url in uniqueChannelUrls" :key="url" :value="url">{{ url }}</option>
          </select>
        </div>
        <div class="flex items-center gap-2">
          <label class="text-sm font-medium text-gray-700">Export:</label>
          <select v-model="filterZipName" class="border border-gray-300 rounded-md py-1.5 px-3 text-sm">
            <option value="">All Exports</option>
            <option v-for="name in uniqueZipNames" :key="name" :value="name">{{ name }}</option>
          </select>
        </div>
        <div class="flex items-center gap-2">
          <label class="text-sm font-medium text-gray-700">App Type:</label>
          <select v-model="filterAppType" class="border border-gray-300 rounded-md py-1.5 px-3 text-sm">
            <option value="all">All</option>
            <option value="customer">Customer App</option>
            <option value="carer">Carer App</option>
          </select>
        </div>
        <div class="flex items-center gap-2">
          <label class="text-sm font-medium text-gray-700">Notes:</label>
          <select v-model="filterNotes" class="border border-gray-300 rounded-md py-1.5 px-3 text-sm">
            <option value="">All Notes</option>
            <option v-for="note in uniqueNotes" :key="note" :value="note">{{ note }}</option>
          </select>
        </div>
        <button @click="refresh" class="text-blue-600 hover:text-blue-800 text-sm font-medium">
          Refresh
        </button>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="text-gray-500">Loading reports...</div>

    <!-- Error State -->
    <div v-else-if="error" class="text-red-500">
      Failed to load reports. <button @click="refresh" class="underline">Retry</button>
    </div>

    <!-- Empty State -->
    <div v-else-if="reports.length === 0" class="bg-white shadow rounded-lg p-8 text-center">
      <p class="text-gray-500 mb-4">No reports found. Query messages and save them for reporting.</p>
      <NuxtLink to="/chats" class="text-blue-600 hover:text-blue-800 font-medium">
        Go to Chats →
      </NuxtLink>
    </div>

    <!-- Reports List -->
    <div v-else class="space-y-4">
      <div class="text-sm text-gray-500 mb-2">
        Showing {{ filteredReports.length }} of {{ reports.length }} reports
        <span v-if="compareMode" class="text-purple-600 font-medium">
          ({{ selectedReports.length }}/2 selected for comparison)
        </span>
      </div>

      <div v-for="report in filteredReports" :key="report.id"
        class="bg-white shadow rounded-lg p-4 relative"
        :class="{
          'ring-2 ring-purple-500': selectedReportIds.includes(report.id),
          'opacity-60': compareMode && !selectedReportIds.includes(report.id) && selectedReportIds.length >= 2
        }"
      >
        <!-- Compare Selection -->
        <div v-if="compareMode" class="absolute top-4 right-4">
          <input
            type="checkbox"
            :checked="selectedReportIds.includes(report.id)"
            @click.stop="toggleReportSelection(report.id)"
            class="w-5 h-5 rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
          />
        </div>

        <!-- Report Header -->
        <div class="flex items-start justify-between mb-3">
          <div>
            <h3 class="font-semibold text-gray-800 flex items-center gap-2">
              {{ report.channel_name || report.channel_url }}
              <span v-if="report.channel_name" class="text-sm text-gray-500">({{ report.channel_url }})</span>
              <button
                @click.stop="openSendbirdDashboard(report.channel_url)"
                class="ml-1 text-gray-400 hover:text-gray-600"
                title="Open in Sendbird Dashboard"
              >
                <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </button>
            </h3>
            <p class="text-sm text-gray-500">
              Saved {{ formatDate(report.created_at) }}
              <span v-if="report.zip_name" class="ml-2">• {{ report.zip_name }}</span>
              <span v-if="report.notes" class="ml-2 text-gray-600 font-medium">{{ report.notes }}</span>
              <span class="ml-2 px-2 py-0.5 rounded text-xs" :class="report.new_response_app_type === 'customer' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'">
                {{ report.new_response_app_type === 'customer' ? 'Customer App' : 'Carer App' }}
              </span>
            </p>
          </div>
          <button
            v-if="!compareMode"
            @click="deleteReport(report.id)"
            :disabled="deletingId === report.id"
            class="text-red-500 hover:text-red-700 p-1"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>

        <!-- Report Content -->
        <div class="space-y-4">
          <!-- User Message (full width) -->
          <div class="bg-blue-50 rounded-lg p-3 border border-blue-200">
            <h4 class="text-sm font-medium text-blue-800 mb-2">User Message</h4>
            <p class="text-gray-700 text-sm whitespace-pre-wrap">{{ report.user_message }}</p>
            <p class="text-xs text-gray-500 mt-2">
              {{ report.sender_nickname }} • {{ formatDate(report.message_timestamp) }}
            </p>
          </div>

          <!-- Original Bot Response & New AI Response (side by side) -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <!-- Original Bot Response -->
            <div v-if="report.bot_response" class="bg-amber-50 rounded-lg p-3 border border-amber-200">
              <h4 class="text-sm font-medium text-amber-800 mb-2">Original AI Agent Response</h4>
              <p class="text-gray-700 text-sm whitespace-pre-wrap">{{ report.bot_response }}</p>
              <p class="text-xs text-gray-500 mt-2">{{ formatDate(report.bot_timestamp) }}</p>
            </div>
            <div v-else class="bg-amber-50 rounded-lg p-3 border border-amber-200 opacity-50">
              <h4 class="text-sm font-medium text-amber-800 mb-2">Original AI Agent Response</h4>
              <p class="text-gray-400 text-sm italic">No original response found</p>
            </div>

            <!-- New AI Response -->
            <div class="bg-purple-50 rounded-lg p-3 border border-purple-200">
              <h4 class="text-sm font-medium text-purple-800 mb-2">New AI Response ({{ report.new_response_app_type === 'customer' ? 'Customer' : 'Carer' }} App)</h4>
              <p class="text-gray-700 text-sm whitespace-pre-wrap" :class="{ 'text-red-600': report.new_response?.startsWith('Error:') }">{{ report.new_response }}</p>
              <p class="text-xs text-gray-500 mt-2">{{ formatDate(report.new_response_timestamp) }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Comparison Panel -->
    <div v-if="compareMode && selectedReports.length === 2" class="fixed bottom-0 left-0 right-0 bg-gray-800 text-white p-4 shadow-lg">
      <div class="max-w-7xl mx-auto flex items-center justify-between">
        <div class="flex items-center gap-4">
          <span class="font-medium">Comparing:</span>
          <div class="flex gap-3">
            <span v-for="r in selectedReports" :key="r.id" class="bg-gray-700 px-3 py-1 rounded">
              {{ r.channel_name || r.channel_url }} ({{ r.new_response_app_type }})
            </span>
          </div>
        </div>
        <div class="flex gap-2">
          <button @click="toggleCompareMode" class="px-4 py-2 bg-gray-600 rounded hover:bg-gray-500">
            Cancel
          </button>
          <button @click="exportToExcel" class="px-4 py-2 bg-green-600 rounded hover:bg-green-500 flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Export to Excel
          </button>
          <button @click="printFilteredReports" class="px-4 py-2 bg-blue-600 rounded hover:bg-blue-500 flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            Print Comparison
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
