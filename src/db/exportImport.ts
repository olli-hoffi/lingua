import pkg from '../../package.json'
import { db } from './db'
import type {
  CardRow,
  DayStatRow,
  ProfileRow,
  ReviewLogRow,
  SessionRow,
  SettingRow,
} from './schema'

export interface ExportFile {
  formatVersion: 1
  exportedAt: number
  appVersion: string
  tables: {
    cards: CardRow[]
    reviewLog: ReviewLogRow[]
    sessions: SessionRow[]
    profiles: ProfileRow[]
    dayStats: DayStatRow[]
    settings: SettingRow[]
  }
}

/** Full snapshot of every table; doubles as the backup format. */
export async function exportData(now: number): Promise<ExportFile> {
  const [cards, reviewLog, sessions, profiles, dayStats, settings] = await db.transaction(
    'r',
    [db.cards, db.reviewLog, db.sessions, db.profiles, db.dayStats, db.settings],
    () =>
      Promise.all([
        db.cards.toArray(),
        db.reviewLog.toArray(),
        db.sessions.toArray(),
        db.profiles.toArray(),
        db.dayStats.toArray(),
        db.settings.toArray(),
      ]),
  )
  return {
    formatVersion: 1,
    exportedAt: now,
    appVersion: pkg.version,
    tables: { cards, reviewLog, sessions, profiles, dayStats, settings },
  }
}

export function validateExportFile(data: unknown): data is ExportFile {
  if (typeof data !== 'object' || data === null) return false
  const file = data as Partial<ExportFile>
  if (file.formatVersion !== 1) return false
  const tables = file.tables
  if (typeof tables !== 'object' || tables === null) return false
  return (['cards', 'reviewLog', 'sessions', 'profiles', 'dayStats', 'settings'] as const).every(
    (name) => Array.isArray((tables as Record<string, unknown>)[name]),
  )
}

/** Full replace of all six tables in one transaction. Caller confirms first. */
export async function importData(file: ExportFile): Promise<void> {
  if (!validateExportFile(file)) {
    throw new Error('not a Lingua export file (or an unsupported formatVersion)')
  }
  await db.transaction(
    'rw',
    [db.cards, db.reviewLog, db.sessions, db.profiles, db.dayStats, db.settings],
    async () => {
      await Promise.all([
        db.cards.clear(),
        db.reviewLog.clear(),
        db.sessions.clear(),
        db.profiles.clear(),
        db.dayStats.clear(),
        db.settings.clear(),
      ])
      await Promise.all([
        db.cards.bulkPut(file.tables.cards),
        db.reviewLog.bulkPut(file.tables.reviewLog),
        db.sessions.bulkPut(file.tables.sessions),
        db.profiles.bulkPut(file.tables.profiles),
        db.dayStats.bulkPut(file.tables.dayStats),
        db.settings.bulkPut(file.tables.settings),
      ])
    },
  )
}
