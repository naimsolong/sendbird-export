import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'csv-parse/sync'

export default defineEventHandler(async (event) => {
  const zipName = getRouterParam(event, 'zipName')
  const query = getQuery(event)
  const hideBots = query.hideBots !== 'false'
  const minMessages = query.minMessages ? parseInt(query.minMessages as string) : 0
  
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
    
    const botChannelUrls = new Set<string>()
    for (const msg of messages) {
      if (msg.sender_id && msg.sender_id.startsWith('bot_')) {
        botChannelUrls.add(msg.channel_url)
      }
    }
    
    let channelList = messages.reduce((acc: { channel_url: string }[], msg) => {
      if (!acc.find(c => c.channel_url === msg.channel_url)) {
        acc.push({ channel_url: msg.channel_url })
      }
      return acc
    }, []).map(item => ({
      channel_url: item.channel_url,
      channel_name: channelObj[item.channel_url]?.channel_name || item.channel_url,
      message_count: channelObj[item.channel_url]?.message_count || '0',
      channel_member_count: channelObj[item.channel_url]?.channel_member_count || '0',
      hasBot: botChannelUrls.has(item.channel_url)
    }))
    
    if (minMessages > 0) {
      channelList = channelList.filter(c => parseInt(c.message_count) >= minMessages)
    }
    
    const totalCount = channelList.length
    const botChannelCount = channelList.filter(c => c.hasBot).length
    
    if (hideBots) {
      return {
        zipName,
        channels: channelList.filter(c => !c.hasBot),
        botChannelCount,
        totalCount
      }
    }
    
    return {
      zipName,
      channels: channelList,
      botChannelCount,
      totalCount
    }
  } catch (e) {
    throw createError({
      statusCode: 404,
      statusMessage: 'CSV files not found'
    })
  }
})