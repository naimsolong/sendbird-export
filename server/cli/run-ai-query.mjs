#!/usr/bin/env node
/**
 * CLI tool for Sendbird Export
 *
 * Usage:
 *   node server/cli/run-ai-query.mjs --zip <zipFile> [--app-type customer|carer] [--limit N] [--save] [--notes <text>]
 *   node server/cli/run-ai-query.mjs --zip exported/my-export.zip --app-type customer --limit 10 --save
 */

import AdmZip from 'adm-zip'
import { parse } from 'csv-parse/sync'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'url'
import { AdkAgentServiceCli } from './AdkAgentServiceCli.js'
import { saveComparisonReport } from './DatabaseServiceCli.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = join(__dirname, '..', '..')
const EXPORTED_DIR = join(ROOT_DIR, 'exported')
const EXTRACT_DIR = join(EXPORTED_DIR, 'extracted')

// Parse CLI arguments
const args = process.argv.slice(2)
const options = {
  zip: null,
  appType: 'customer',
  limit: null,
  save: false,
  notes: null,
  channelUrls: null,
  help: false
}

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--zip' || args[i] === '-z') {
    options.zip = args[++i]
  } else if (args[i] === '--app-type' || args[i] === '-t') {
    options.appType = args[++i]
  } else if (args[i] === '--limit' || args[i] === '-l') {
    options.limit = parseInt(args[++i], 10)
  } else if (args[i] === '--save' || args[i] === '-s') {
    options.save = true
  } else if (args[i] === '--notes' || args[i] === '-n') {
    options.notes = args[++i]
  } else if (args[i] === '--channel-url' || args[i] === '-c') {
    options.channelUrls = args[++i].split(',').map(s => s.trim())
  } else if (args[i] === '--help' || args[i] === '-h') {
    options.help = true
  }
}

function printHelp() {
  console.log(`
Sendbird Export AI Query CLI

Usage:
  node server/cli/run-ai-query.mjs --zip <zipFile> [options]

Options:
  --zip, -z <file>        Path to the zip file (required)
  --app-type, -t <type>  App type: customer or carer (default: customer)
  --limit, -l <n>        Limit number of messages to process (default: all)
  --save, -s             Save results to database (default: false)
  --notes, -n <text>     Notes to add to all saved reports (optional)
  --channel-url, -c <urls>  Filter by channel URLs (comma-separated, multiple values)
  --help, -h             Show this help message

Examples:
  node server/cli/run-ai-query.mjs --zip exported/my-export.zip
  node server/cli/run-ai-query.mjs --zip exported/my-export.zip --channel-url channel-77707-support-592395
  node server/cli/run-ai-query.mjs --zip exported/my-export.zip --channel-url channel-77707-support-592395,channel-397782-support-592404 --save
`)
}

// Validate required options
if (options.help || !options.zip) {
  printHelp()
  process.exit(options.help ? 0 : 1)
}

if (!['customer', 'carer'].includes(options.appType)) {
  console.error(`Error: Invalid app-type "${options.appType}". Must be "customer" or "carer"`)
  process.exit(1)
}

/**
 * Extract zip file and return extracted file paths
 */
async function extractZip(zipPath) {
  if (!existsSync(zipPath)) {
    throw new Error(`Zip file not found: ${zipPath}`)
  }

  mkdirSync(EXTRACT_DIR, { recursive: true })

  const zip = new AdmZip(zipPath)
  const entries = zip.getEntries()
  const zipNameWithoutExt = basename(zipPath, '.zip')

  const folders = ['channel_members', 'channels', 'messages']
  const extracted = {}

  for (const folder of folders) {
    const folderEntry = entries.find(e => e.entryName === `${folder}/group_channels.csv`)
    if (!folderEntry) {
      console.warn(`Warning: ${folder}/group_channels.csv not found in zip`)
      continue
    }

    const targetFilename = `${folder}_${zipNameWithoutExt}.csv`
    const targetPath = join(EXTRACT_DIR, targetFilename)
    writeFileSync(targetPath, folderEntry.getData())
    extracted[folder] = targetFilename
    console.log(`  Extracted: ${targetFilename}`)
  }

  return { zipName: zipNameWithoutExt, extracted }
}

/**
 * Find first user messages from each channel and their bot responses
 */
function findFirstUserMessages(zipName, limit = null) {
  const extractDir = join(EXPORTED_DIR, 'extracted')
  const messagesFile = join(extractDir, `messages_${zipName}.csv`)
  const channelsFile = join(extractDir, `channels_${zipName}.csv`)

  if (!existsSync(messagesFile)) {
    throw new Error(`Messages file not found: ${messagesFile}`)
  }

  const messagesRaw = readFileSync(messagesFile, 'utf-8').replace(/^\uFEFF/, '')
  const messages = parse(messagesRaw, { columns: true, skip_empty_lines: true })

  // Load channels for channel_name lookup
  let channelInfo = {}
  if (existsSync(channelsFile)) {
    const channelsRaw = readFileSync(channelsFile, 'utf-8').replace(/^\uFEFF/, '')
    const channels = parse(channelsRaw, { columns: true, skip_empty_lines: true })
    for (const c of channels) {
      channelInfo[c.channel_url] = c
    }
  }

  // Sort messages by created_at timestamp (ascending)
  const sortedMessages = [...messages].sort((a, b) => {
    const timeA = new Date(a.created_at).getTime()
    const timeB = new Date(b.created_at).getTime()
    return timeA - timeB
  })

  // Track first user message and bot response for each channel
  const channelData = new Map()

  for (const msg of sortedMessages) {
    const { channel_url, message_id, sender_id, sender_nickname, type, message, created_at } = msg

    // Filter by channelUrls if provided
    if (options.channelUrls && !options.channelUrls.includes(channel_url)) {
      continue
    }

    // Check if this is a bot message
    const isBot = sender_nickname?.toLowerCase().includes('bot') || sender_nickname?.toLowerCase().includes('kiddocare')

    if (!channelData.has(channel_url)) {
      // First message in channel - could be user or bot
      if (!isBot) {
        channelData.set(channel_url, {
          channel_url,
          channel_name: channelInfo[channel_url]?.channel_name || null,
          message_id,
          sender_id,
          sender_nickname,
          type,
          message,
          created_at,
          bot_message_id: null,
          bot_response: null,
          bot_timestamp: null
        })
      }
    } else {
      // Subsequent messages - look for bot response after user message
      const channel = channelData.get(channel_url)
      if (channel && !channel.bot_response && isBot) {
        // This is the bot's response to the first user message
        channel.bot_message_id = message_id
        channel.bot_response = message
        channel.bot_timestamp = created_at
      }
    }
  }

  let result = Array.from(channelData.values())

  // Filter out messages that are too short or empty
  result = result.filter(m => m.message && m.message.trim().length > 10)

  // Check if all requested channelUrls were found
  if (options.channelUrls) {
    const foundChannelUrls = result.map(m => m.channel_url)
    const missingChannelUrls = options.channelUrls.filter(url => !foundChannelUrls.includes(url))
    if (missingChannelUrls.length > 0) {
      throw new Error(`Channel URL(s) not found: ${missingChannelUrls.join(', ')}`)
    }
  }

  if (limit) {
    result = result.slice(0, limit)
  }

  return result
}

/**
 * Run AI query for a single message
 */
async function queryAI(message, appType) {
  const adkService = new AdkAgentServiceCli()

  try {
    const prefixedMessage = adkService.buildPromptWithRolePrefix(message.message, appType)
    const sessionId = `cli_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const response = await adkService.sendMessage(sessionId, prefixedMessage, 'cli_user')
    const text = adkService.extractTextFromResponse(response)
    return text
  } catch (error) {
    return `Error: ${error.message}`
  }
}

/**
 * Save result to database
 */
function saveResult(result, zipName) {
  try {
    const id = saveComparisonReport({
      channel_url: result.channel_url,
      channel_name: result.channel_name,
      message_id: result.message_id,
      user_message: result.original_message,
      sender_id: result.sender_id,
      sender_nickname: result.sender_nickname,
      message_timestamp: result.created_at,
      bot_message_id: result.bot_message_id,
      bot_response: result.bot_response,
      bot_timestamp: result.bot_timestamp,
      new_response: result.ai_response,
      new_response_app_type: options.appType,
      zip_name: zipName,
      notes: options.notes
    })
    return id
  } catch (error) {
    console.error(`\n  Warning: Failed to save report: ${error.message}`)
    return null
  }
}

/**
 * Main execution
 */
async function main() {
  console.log('\n📦 Sendbird Export AI Query CLI\n')
  console.log(`ZIP: ${options.zip}`)
  console.log(`App Type: ${options.appType}`)
  console.log(`Limit: ${options.limit || 'all'}`)
  console.log(`Save: ${options.save ? 'yes' : 'no'}`)
  if (options.notes) console.log(`Notes: ${options.notes}`)
  console.log()

  try {
    // Step 1: Extract zip
    console.log('📂 Extracting zip file...')
    const { zipName, extracted } = await extractZip(options.zip)

    // Step 2: Find first user messages
    console.log('\n🔍 Finding first user messages from each channel...')
    const firstMessages = findFirstUserMessages(zipName, options.limit)
    console.log(`   Found ${firstMessages.length} first user messages\n`)

    if (firstMessages.length === 0) {
      console.log('❌ No user messages found in the export')
      return
    }

    // Step 3: Query AI for each message
    console.log('🤖 Running AI queries...\n')

    const results = []
    let savedCount = 0
    let savedIds = []

    for (let i = 0; i < firstMessages.length; i++) {
      const msg = firstMessages[i]
      process.stdout.write(`  [${i + 1}/${firstMessages.length}] ${msg.sender_nickname}: ${msg.message.substring(0, 50)}... `)

      const response = await queryAI(msg, options.appType)
      const isError = response && response.startsWith('Error')
      process.stdout.write(isError ? '❌' : '✅')
      if (isError) {
        process.stdout.write(` [${response}]`)
      }

      const result = {
        channel_url: msg.channel_url,
        channel_name: msg.channel_name,
        message_id: msg.message_id,
        sender_id: msg.sender_id,
        sender_nickname: msg.sender_nickname,
        original_message: msg.message,
        created_at: msg.created_at,
        bot_message_id: msg.bot_message_id,
        bot_response: msg.bot_response,
        bot_timestamp: msg.bot_timestamp,
        ai_response: response
      }

      // Save to database if --save flag is set
      if (options.save && response && !response.startsWith('Error')) {
        const id = saveResult(result, zipName)
        if (id) {
          savedCount++
          savedIds.push(id)
          process.stdout.write(` [saved:#${id}]`)
        }
      }

      process.stdout.write('\n')
      results.push(result)

      // Small delay to avoid overwhelming the ADK agent
      if (i < firstMessages.length - 1) {
        await new Promise(r => setTimeout(r, 100))
      }
    }

    // Step 4: Print summary
    console.log('\n' + '='.repeat(80))
    console.log('RESULTS SUMMARY')
    console.log('='.repeat(80))

    for (let i = 0; i < results.length; i++) {
      const r = results[i]
      console.log(`\n[${i + 1}] Channel: ${r.channel_url}`)
      console.log(`    From: ${r.sender_nickname}`)
      console.log(`    Message: ${r.original_message}`)
      console.log(`    Response: ${r.ai_response}`)
    }

    console.log('\n' + '='.repeat(80))
    console.log(`Total: ${results.length} queries processed`)
    if (options.save) {
      console.log(`Saved: ${savedCount} reports to database (IDs: ${savedIds.join(', ')})`)
      console.log(`View at: /reports`)
    }
    console.log()

  } catch (error) {
    console.error(`\n❌ Error: ${error.message}`)
    console.error(error.stack)
    process.exit(1)
  }
}

main()