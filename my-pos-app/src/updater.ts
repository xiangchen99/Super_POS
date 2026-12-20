import { relaunch } from '@tauri-apps/plugin-process'
import { check } from '@tauri-apps/plugin-updater'
import { backupBeforeUpdate, messageFor } from './register'

export interface AvailableUpdate {
  version: string
  date?: string
  body?: string
  install: (onStage: (stage: 'backingUp' | 'downloading' | 'installing', percent: number | null) => void) => Promise<void>
}

export class UpdaterNotConfiguredError extends Error {
  constructor() {
    super('Updater signing key is not configured yet.')
    this.name = 'UpdaterNotConfiguredError'
  }
}

function isConfigError(reason: unknown): boolean {
  const msg = messageFor(reason).toLowerCase()
  return msg.includes('pubkey') || msg.includes('public key') || msg.includes('decode') || msg.includes('signature')
}

export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  let update
  try {
    update = await check()
  } catch (reason) {
    if (isConfigError(reason)) throw new UpdaterNotConfiguredError()
    throw reason
  }
  if (!update) return null

  return {
    version: update.version,
    date: update.date,
    body: update.body,
    install: async (onStage) => {
      onStage('backingUp', null)
      await backupBeforeUpdate()

      let total: number | null = null
      let downloaded = 0
      onStage('downloading', 0)

      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          total = event.data.contentLength ?? null
          downloaded = 0
          onStage('downloading', total ? 0 : null)
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength
          if (total && total > 0) {
            onStage('downloading', Math.min(100, Math.round((downloaded / total) * 100)))
          }
        } else if (event.event === 'Finished') {
          onStage('installing', 100)
        }
      })

      onStage('installing', 100)
      await relaunch()
    }
  }
}
