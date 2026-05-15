// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxtjs/tailwindcss'],
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  runtimeConfig: {
    adkAgentUrl: process.env.ADK_AGENT_URL || 'http://127.0.0.1:8501',
    adkAgentAppName: process.env.ADK_AGENT_APP_NAME || 'agent',
    adkAgentToken: process.env.ADK_AGENT_TOKEN || '',
    public: {
      sendbirdOrgId: process.env.SENDBIRD_ORG_ID || '',
    }
  }
})
