<script setup lang="ts">
useHead({
  title: 'Zip Files - Sendbird Tools'
})
</script>

<template>
  <div class="p-6">
    <header class="mb-6">
      <h1 class="text-3xl font-bold text-gray-900">Zip Files</h1>
    </header>
    
    <div class="bg-white shadow rounded-lg p-6">
      <ExportList />
    </div>
  </div>
</template>