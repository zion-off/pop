import { z } from 'zod';
import { DEFAULT_RETENTION_DAYS } from '../../shared/limits.ts';
import { retentionDaysSchema } from '../../shared/schemas.ts';
import { execute, queryFirst } from '../db/query.ts';

const SETTING_KEYS = {
  defaultRetentionDays: 'default_retention_days',
} as const;

const settingSchema = z.object({ value: z.coerce.number().pipe(retentionDaysSchema) });

export class SettingsRepository {
  private readonly db: D1Database;
  private defaultRetentionDays: Promise<number> | undefined;

  constructor(db: D1Database) {
    this.db = db;
  }

  getDefaultRetentionDays(): Promise<number> {
    this.defaultRetentionDays ??= this.loadDefaultRetentionDays().catch((error: unknown) => {
      this.defaultRetentionDays = undefined;
      throw error;
    });
    return this.defaultRetentionDays;
  }

  async setDefaultRetentionDays(days: number): Promise<void> {
    await execute(
      this.db
        .prepare(
          `INSERT INTO settings (key, value) VALUES (?, ?)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        )
        .bind(SETTING_KEYS.defaultRetentionDays, String(days)),
    );
    this.defaultRetentionDays = Promise.resolve(days);
  }

  private async loadDefaultRetentionDays(): Promise<number> {
    const row = await queryFirst(
      this.db
        .prepare('SELECT value FROM settings WHERE key = ?')
        .bind(SETTING_KEYS.defaultRetentionDays),
      settingSchema,
    );
    return row?.value ?? DEFAULT_RETENTION_DAYS;
  }
}
