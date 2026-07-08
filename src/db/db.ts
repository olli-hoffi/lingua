import Dexie, { type Table } from 'dexie'
import type {
  CardRow,
  DayStatRow,
  ProfileRow,
  ReviewLogRow,
  SessionRow,
  SettingRow,
} from './schema'

export class LinguaDB extends Dexie {
  declare cards: Table<CardRow, string>
  declare reviewLog: Table<ReviewLogRow, number>
  declare sessions: Table<SessionRow, string>
  declare profiles: Table<ProfileRow, string>
  declare dayStats: Table<DayStatRow, [string, string]>
  declare settings: Table<SettingRow, string>

  constructor(name = 'lingua') {
    super(name)
    this.version(1).stores({
      cards: 'id, [lang+due], [lang+state], [lang+itemId], [lang+cardType]',
      reviewLog: '++id, [lang+ts], [cardId+ts], sessionId',
      sessions: 'id, [lang+status], [lang+startedAt]',
      profiles: 'lang',
      dayStats: '[lang+day]',
      settings: 'key',
    })
  }
}

export const db = new LinguaDB()
