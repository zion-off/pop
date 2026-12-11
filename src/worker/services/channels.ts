import { LIMITS } from '../../shared/limits.ts';
import type { Channel, UpdateChannelBody } from '../../shared/schemas.ts';
import { HttpError } from '../errors.ts';
import type { ChannelRepository, RetentionContext } from '../repositories/channels.ts';
import type { SettingsRepository } from '../repositories/settings.ts';
import type { ApiKeyService, IssuedKey } from './apiKeys.ts';
import type { ListenerDisconnector } from './hub.ts';

export class ChannelService {
  private readonly channels: ChannelRepository;
  private readonly keys: ApiKeyService;
  private readonly settings: SettingsRepository;
  private readonly listeners: ListenerDisconnector;

  constructor(
    channels: ChannelRepository,
    keys: ApiKeyService,
    settings: SettingsRepository,
    listeners: ListenerDisconnector,
  ) {
    this.channels = channels;
    this.keys = keys;
    this.settings = settings;
    this.listeners = listeners;
  }

  async list(): Promise<Channel[]> {
    const [rows, keys] = await Promise.all([
      this.retentionContext().then((context) => this.channels.list(context)),
      this.keys.groupedByChannel(),
    ]);
    return rows.map((row) => ({ ...row, keys: keys.get(row.id) ?? [] }));
  }

  async create(
    name: string,
    retentionDays: number | null,
  ): Promise<{ channel: Channel; key: IssuedKey }> {
    if ((await this.channels.count()) >= LIMITS.maxChannels) {
      throw new HttpError(409, `At most ${LIMITS.maxChannels} channels are allowed`);
    }
    const id = crypto.randomUUID();
    if (!(await this.channels.create({ id, name, retentionDays, createdAt: Date.now() }))) {
      throw new HttpError(409, 'A channel with that name already exists');
    }
    const key = await this.keys.issue(id);
    return { channel: await this.get(id), key };
  }

  async update(id: string, changes: UpdateChannelBody): Promise<Channel> {
    const current = await this.channels.findSettings(id);
    if (current === null) throw new HttpError(404, 'Channel not found');
    const settings = {
      name: changes.name ?? current.name,
      retentionDays:
        changes.retentionDays === undefined ? current.retentionDays : changes.retentionDays,
      pushEnabled: changes.pushEnabled ?? current.pushEnabled,
    };
    if (!(await this.channels.update(id, settings))) {
      throw new HttpError(409, 'A channel with that name already exists');
    }
    console.log('channel updated', { channelId: id, ...settings });
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    if (!(await this.channels.delete(id))) throw new HttpError(404, 'Channel not found');
    await this.listeners.disconnect(id, null);
  }

  async createKey(channelId: string): Promise<IssuedKey> {
    if ((await this.channels.findRef(channelId)) === null) {
      throw new HttpError(404, 'Channel not found');
    }
    return this.keys.issue(channelId);
  }

  private async retentionContext(): Promise<RetentionContext> {
    return { now: Date.now(), defaultRetentionDays: await this.settings.getDefaultRetentionDays() };
  }

  private async get(id: string): Promise<Channel> {
    const [row, keys] = await Promise.all([
      this.retentionContext().then((context) => this.channels.find(id, context)),
      this.keys.listByChannel(id),
    ]);
    if (row === null) throw new HttpError(404, 'Channel not found');
    return { ...row, keys };
  }
}
