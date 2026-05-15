<script setup lang="ts">
const route = useRoute()

const menuItems = [
  { name: 'Zip Files', path: '/', icon: '📦' },
  { name: 'Chats', path: '/chats', icon: '💬' },
  { name: 'Reports', path: '/reports', icon: '📊' }
]
</script>

<template>
  <div class="flex min-h-screen bg-gray-100">
    <aside class="w-64 bg-gray-900 text-white">
      <div class="p-6">
        <h1 class="text-xl font-bold">Sendbird Tools</h1>
      </div>
      <nav class="mt-6">
        <ul>
          <li v-for="item in menuItems" :key="item.path">
            <NuxtLink
              :to="item.path"
              class="flex items-center gap-3 px-6 py-3 transition-colors"
              :class="route.path === item.path ? 'bg-gray-800 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-white'"
            >
              <span>{{ item.icon }}</span>
              <span>{{ item.name }}</span>
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </aside>
    
    <main class="flex-1">
      <slot />
    </main>
  </div>
</template>