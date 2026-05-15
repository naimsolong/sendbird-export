import AdmZip from 'adm-zip'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'

export default defineEventHandler(async (event) => {
  const filename = getRouterParam(event, 'filename')

  if (!filename || !filename.endsWith('.zip')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid file'
    })
  }

  const exportedDir = join(process.cwd(), 'exported')
  const extractDir = join(exportedDir, 'extracted')
  const filePath = join(exportedDir, filename)
  await stat(filePath)

  await mkdir(extractDir, { recursive: true })

  const zip = new AdmZip(filePath)
  const entries = zip.getEntries()
  const zipNameWithoutExt = filename.replace('.zip', '')

  const folders = ['channel_members', 'channels', 'messages']
  const results: Record<string, string> = {}

  for (const folder of folders) {
    const folderEntry = entries.find(e => e.entryName === `${folder}/group_channels.csv`)
    if (!folderEntry) continue

    const targetFilename = `${folder}_${zipNameWithoutExt}.csv`
    const targetPath = join(extractDir, targetFilename)

    const writeStream = createWriteStream(targetPath)
    writeStream.write(folderEntry.getData())
    writeStream.end()

    results[folder] = targetFilename
  }

  return {
    success: true,
    filename,
    zipName: zipNameWithoutExt,
    extracted: results
  }
})