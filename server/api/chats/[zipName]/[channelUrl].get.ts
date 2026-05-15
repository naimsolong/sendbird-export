import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'csv-parse/sync'

export default defineEventHandler(async (event) => {
  const zipName = getRouterParam(event, 'zipName')
  const channelUrl = getRouterParam(event, 'channelUrl')
  
  if (!zipName || !channelUrl) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing zipName or channelUrl'
    })
  }
  
  const extractDir = join(process.cwd(), 'exported', 'extracted')
  const messagesFile = join(extractDir, `messages_${zipName}.csv`)
  const channelsFile = join(extractDir, `channels_${zipName}.csv`)
  const membersFile = join(extractDir, `channel_members_${zipName}.csv`)
  
  try {
    const messagesRaw = readFileSync(messagesFile, 'utf-8').replace(/^\uFEFF/, '')
    const channelsRaw = readFileSync(channelsFile, 'utf-8').replace(/^\uFEFF/, '')
    
    let members: Record<string, string>[] = []
    try {
      const membersRaw = readFileSync(membersFile, 'utf-8').replace(/^\uFEFF/, '')
      members = parse(membersRaw, { columns: true, skip_empty_lines: true })
    } catch {
      // Members file might not exist
    }
    
    const allMessages = parse(messagesRaw, { columns: true, skip_empty_lines: true })
    const channels = parse(channelsRaw, { columns: true, skip_empty_lines: true })
    
    const messages = allMessages.filter((m: Record<string, string>) => m.channel_url === channelUrl)
    const channelInfo = channels.find((c: Record<string, string>) => c.channel_url === channelUrl)
    const channelMembers = members.filter((m: Record<string, string>) => m.channel_url === channelUrl)
    
    return {
      zipName,
      channelUrl,
      channel: channelInfo,
      messages,
      members: channelMembers
    }
  } catch (e) {
    throw createError({
      statusCode: 404,
      statusMessage: 'CSV files not found'
    })
  }
})