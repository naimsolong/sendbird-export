<script setup lang="ts">
interface FileInfo {
  filename: string
  size: number
  mtime: string
  extracted: boolean
}

interface ExtractResult {
  success: boolean
  filename: string
  zipName: string
  extracted: Record<string, string>
}

interface UploadResult {
  success: boolean
  filename: string
  message: string
}

const { data: files, pending, error, refresh } = await useFetch<FileInfo[]>('/api/exports')
const extracting = ref<string | null>(null)
const extractResult = ref<ExtractResult | null>(null)
const uploading = ref(false)
const uploadError = ref<string | null>(null)
const uploadSuccess = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const deleting = ref<string | null>(null)
const pendingFile = ref<File | null>(null)
const showTypeModal = ref(false)
const uploadType = ref<'customer' | 'carer' | null>(null)

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
}

function formatDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}

async function extractFile(filename: string) {
  extracting.value = filename
  extractResult.value = null
  
  try {
    const response = await fetch(`/api/exports/${filename}`)
    const result = await response.json() as ExtractResult
    extractResult.value = result
    await refresh()
  } catch (e) {
    console.error('Extract failed:', e)
  } finally {
    extracting.value = null
  }
}

async function deleteFile(filename: string) {
  if (!confirm(`Delete ${filename} and its extracted files?`)) return
  
  deleting.value = filename
  
  try {
    const response = await fetch(`/api/exports/${filename}`, {
      method: 'DELETE'
    })
    
    if (!response.ok) {
      const data = await response.json()
      alert('Delete failed: ' + (data.message || 'Unknown error'))
    } else {
      await refresh()
    }
  } catch (e) {
    alert('Delete failed: ' + (e as Error).message)
  } finally {
    deleting.value = null
  }
}

function triggerUpload() {
  fileInput.value?.click()
}

function handleFileSelect(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  
  if (!file) return
  
  pendingFile.value = file
  showTypeModal.value = true
}

async function confirmUpload() {
  if (!pendingFile.value || !uploadType.value) return
  
  uploading.value = true
  uploadError.value = null
  uploadSuccess.value = null
  showTypeModal.value = false
  
  try {
    const formData = new FormData()
    formData.append('file', pendingFile.value)
    formData.append('type', uploadType.value)
    
    const response = await fetch('/api/exports/upload', {
      method: 'POST',
      body: formData
    })
    
    const result = await response.json() as UploadResult
    
    if (!response.ok) {
      uploadError.value = result.message || 'Upload failed'
    } else {
      uploadSuccess.value = result.filename + ' uploaded successfully'
      await refresh()
    }
  } catch (e) {
    uploadError.value = 'Upload failed: ' + (e as Error).message
  } finally {
    uploading.value = false
    pendingFile.value = null
    uploadType.value = null
    if (fileInput.value) fileInput.value.value = ''
  }
}

function cancelUpload() {
  pendingFile.value = null
  uploadType.value = null
  showTypeModal.value = false
  if (fileInput.value) fileInput.value.value = ''
}
</script>

<template>
  <div class="w-full max-w-4xl mx-auto">
    <input
      ref="fileInput"
      type="file"
      accept=".zip"
      class="hidden"
      @change="handleFileSelect"
    />
    
    <div class="flex justify-between items-center mb-4">
      <h2 class="text-lg font-semibold text-gray-800">Files ({{ files?.length || 0 }})</h2>
      <div class="flex items-center gap-2">
        <button
          @click="refresh"
          :disabled="pending"
          class="bg-gray-600 hover:bg-gray-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded transition-colors flex items-center gap-2"
        >
          <span v-if="pending">Refreshing...</span>
          <span v-else>Refresh</span>
        </button>
        <button
          @click="triggerUpload"
          :disabled="uploading"
          class="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2 px-4 rounded transition-colors flex items-center gap-2"
        >
          <span v-if="uploading">Uploading...</span>
          <span v-else>Upload ZIP</span>
        </button>
      </div>
    </div>
    
    <div v-if="uploadError" class="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
      <p class="text-red-700 text-sm">{{ uploadError }}</p>
    </div>
    
    <div v-if="uploadSuccess" class="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
      <p class="text-green-700 text-sm">{{ uploadSuccess }}</p>
    </div>
    
    <div v-if="pending" class="text-center py-12 text-gray-500">
      Loading...
    </div>
    
    <div v-else-if="error" class="text-center py-12 text-red-500">
      Failed to load files. <button @click="refresh" class="underline">Retry</button>
    </div>
    
    <div v-else-if="!files?.length" class="text-center py-12 text-gray-500">
      No export files found.
    </div>
    
    <table v-else class="w-full border-collapse">
      <thead>
        <tr class="border-b border-gray-200">
          <th class="text-left py-3 px-4 font-semibold text-gray-700">Filename</th>
          <th class="text-right py-3 px-4 font-semibold text-gray-700">Size</th>
          <th class="text-right py-3 px-4 font-semibold text-gray-700">Date</th>
          <th class="text-center py-3 px-4 font-semibold text-gray-700" colspan="2">Action</th>
        </tr>
      </thead>
      <tbody>
        <tr 
          v-for="file in files" 
          :key="file.filename"
          class="border-b border-gray-100 hover:bg-gray-50"
        >
          <td class="py-3 px-4 text-gray-800 font-mono text-sm">
            <span v-if="file.extracted" class="mr-2">✅</span>{{ file.filename }}
          </td>
          <td class="py-3 px-4 text-gray-600 text-right">{{ formatSize(file.size) }}</td>
          <td class="py-3 px-4 text-gray-600 text-right">{{ formatDate(file.mtime) }}</td>
          <td class="py-3 px-4 text-center">
            <button
              @click="extractFile(file.filename)"
              :disabled="extracting === file.filename"
              class="bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white font-medium py-1.5 px-4 rounded transition-colors"
            >
              {{ extracting === file.filename ? 'Extracting...' : 'Extract' }}
            </button>
          </td>
          <td class="py-3 px-4 text-center">
            <button
              @click="deleteFile(file.filename)"
              :disabled="deleting === file.filename"
              class="bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-medium py-1.5 px-4 rounded transition-colors"
            >
              {{ deleting === file.filename ? 'Deleting...' : 'Delete' }}
            </button>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="extractResult" class="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
      <p class="text-green-800 font-medium">Extraction complete!</p>
      <p class="text-green-700 text-sm mt-1">Extracted to: <code class="bg-green-100 px-2 py-0.5 rounded">exported/extracted/</code></p>
      <div class="mt-2">
        <p v-for="(csvFile, folder) in extractResult.extracted" :key="folder" class="text-green-700 text-sm font-mono">
          {{ csvFile }}
        </p>
      </div>
    </div>

    <div v-if="showTypeModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
        <h3 class="text-lg font-semibold text-gray-900 mb-4">Upload ZIP File</h3>
        <p class="text-gray-600 mb-4">Is this conversation export for customer or carer?</p>
        <div class="flex gap-3">
          <button
            @click="uploadType = 'customer'; confirmUpload()"
            class="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded transition-colors"
          >
            Customer
          </button>
          <button
            @click="uploadType = 'carer'; confirmUpload()"
            class="flex-1 bg-green-600 hover:bg-green-700 text-white font-medium py-3 px-4 rounded transition-colors"
          >
            Carer
          </button>
        </div>
        <button
          @click="cancelUpload"
          class="mt-3 w-full text-gray-500 hover:text-gray-700 text-sm py-2"
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
</template>