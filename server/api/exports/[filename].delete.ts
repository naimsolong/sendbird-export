import { rm } from 'node:fs/promises'
import { join } from 'node:path'

export default defineEventHandler(async (event) => {
  const filename = getRouterParam(event, 'filename')
  
  if (!filename || !filename.endsWith('.zip')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid file'
    })
  }
  
  const exportedDir = join(process.cwd(), 'exported')
  const zipPath = join(exportedDir, filename)
  const zipName = filename.replace('.zip', '')
  
  const extractedFiles = [
    join(exportedDir, 'extracted', `channel_members_${zipName}.csv`),
    join(exportedDir, 'extracted', `channels_${zipName}.csv`),
    join(exportedDir, 'extracted', `messages_${zipName}.csv`)
  ]
  
  try {
    for (const filePath of extractedFiles) {
      try {
        await rm(filePath, { force: true })
      } catch {
        // File may not exist
      }
    }
    
    await rm(zipPath, { force: true })
    
    console.log(`Deleted: ${filename} and extracted files`)
    
    return {
      success: true,
      filename,
      deleted: extractedFiles.length + 1
    }
  } catch (e) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to delete files'
    })
  }
})