import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'csv-parse/sync'

export default defineEventHandler(async (event) => {
  const zipName = getRouterParam(event, 'zipName')
  
  if (!zipName) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing zipName'
    })
  }
  
  const extractDir = join(process.cwd(), 'exported', 'extracted')
  const messagesFile = join(extractDir, `messages_${zipName}.csv`)
  const channelsFile = join(extractDir, `channels_${zipName}.csv`)
  
  try {
    const messagesRaw = readFileSync(messagesFile, 'utf-8').replace(/^\uFEFF/, '')
    const channelsRaw = readFileSync(channelsFile, 'utf-8').replace(/^\uFEFF/, '')
    
    const messages = parse(messagesRaw, { columns: true, skip_empty_lines: true })
    const channels = parse(channelsRaw, { columns: true, skip_empty_lines: true })
    
    const channelObj: Record<string, Record<string, string>> = {}
    for (const c of channels) {
      channelObj[c.channel_url] = c
    }
    
    return {
      zipName,
      messages,
      channels: channelObj
    }
  } catch (e) {
    throw createError({
      statusCode: 404,
      statusMessage: 'CSV files not found'
    })
  }
})