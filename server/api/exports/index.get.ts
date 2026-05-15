import { readdir, stat, access } from 'node:fs/promises'
import { join } from 'node:path'
import { constants } from 'node:fs'

export default defineEventHandler(async () => {
  const exportedDir = join(process.cwd(), 'exported')
  const extractDir = join(exportedDir, 'extracted')
  
  const files = await readdir(exportedDir)
  const zipFiles = files.filter(f => f.endsWith('.zip'))
  
  const fileInfos = await Promise.all(
    zipFiles.map(async (filename) => {
      const filePath = join(exportedDir, filename)
      const stats = await stat(filePath)
      const zipName = filename.replace('.zip', '')
      
      let extracted = false
      try {
        await access(join(extractDir, `messages_${zipName}.csv`), constants.R_OK)
        extracted = true
      } catch {
        extracted = false
      }
      
      return {
        filename,
        size: stats.size,
        mtime: stats.mtime.toISOString(),
        extracted
      }
    })
  )
  
  return fileInfos.sort((a, b) => a.filename.localeCompare(b.filename))
})