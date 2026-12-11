import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import {
  answerFields,
  answerProblem,
  askAction,
  isAnswered,
  isAsk,
  isClosed,
} from '../src/shared/ask.ts';
import {
  answerBodySchema,
  sendBodySchema,
  type AskBody,
  type Channel,
  type StoredNotification,
} from '../src/shared/schemas.ts';

// In-memory fake of the worker API for previewing UI without wrangler, D1 or passkeys.
// Switch scenarios at runtime: http://localhost:5173/__mock?scenario=empty

const SCENARIOS = ['full', 'empty', 'signed-out', 'unregistered', 'error'] as const;
type Scenario = (typeof SCENARIOS)[number];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Store = { channels: Channel[]; notifications: StoredNotification[]; retention: number };

function seed(scenario: Scenario): Store {
  if (scenario === 'empty') return { channels: [], notifications: [], retention: 30 };
  const now = Date.now();
  const channels: Channel[] = [
    ['deploys', 12],
    ['backups', 4],
    ['alerts', 7],
    ['agent', 3],
  ].map(([name, notificationCount], index) => ({
    id: `ch_${index}`,
    name: String(name),
    retentionDays: index === 1 ? 7 : null,
    pushEnabled: index !== 1,
    createdAt: now - (index + 3) * DAY,
    notificationCount: Number(notificationCount),
    keys: [{ id: `key_${index}`, hint: `…a${index}f3`, createdAt: now - 2 * DAY, revokedAt: null }],
  }));
  const samples: [number, string, string, string?, AskBody?][] = [
    [
      3,
      'Deploy to production?',
      'v2.4 passed staging. Ship it?',
      'https://github.com/acme/app/pull/490',
      { options: ['Approve', 'Reject'], input: { label: 'Reason' }, closesIn: 600 },
    ],
    [
      3,
      'Which region first?',
      'Rollout order for the cache change.',
      undefined,
      {
        options: ['eu-west-1', 'us-east-1', 'ap-south-1'],
      },
    ],
    [
      3,
      'Which regions get the cache change?',
      'Pick every region to roll out to this week.',
      undefined,
      { options: ['eu-west-1', 'us-east-1', 'ap-south-1', 'sa-east-1'], multiple: true },
    ],
    [
      3,
      'Name the release',
      'Pick a codename for v2.5.',
      undefined,
      {
        input: { label: 'Codename' },
      },
    ],
    [
      3,
      'Rotate the staging key?',
      'It is 90 days old.',
      undefined,
      {
        options: ['Rotate', 'Later'],
        closesIn: 600,
      },
    ],
    [
      3,
      'Restart the queue workers?',
      'They have been stuck since the last deploy.',
      undefined,
      { options: ['Restart', 'Leave them'] },
    ],
    [
      0,
      'Deploy succeeded',
      'main @ 3f9c1ab is live on production.',
      'https://github.com/acme/app/actions/runs/1',
    ],
    [2, 'Backup finished', 'Nightly snapshot completed in 4m 12s (1.8 GB).'],
    [
      0,
      'Deploy failed',
      'Build step exited with code 1. Full log: https://ci.example.com/runs/812 (step 3).',
    ],
    [1, 'Backup finished', 'Nightly snapshot completed in 3m 58s (1.8 GB).'],
    [2, 'Disk usage high', 'Volume /data is at 91% capacity.'],
    [0, 'Deploy succeeded', 'main @ 77de02c is live on production.'],
    [
      3,
      'Review requested',
      'The agent opened a pull request for the retry fix and needs your review.',
      'https://github.com/acme/app/pull/482',
    ],
    [
      2,
      'Error rate above 5%',
      'checkout-api is returning 502s. Dashboard: https://grafana.example.com/d/checkout and runbook https://wiki.example.com/runbooks/checkout-502.',
      'https://grafana.example.com/d/checkout-api/overview?orgId=1&from=now-1h&to=now&var-env=production&var-region=eu-west-1',
    ],
    [
      3,
      'Agent blocked',
      'Migration 0042 drops a column that is still read (see https://en.wikipedia.org/wiki/Schema_migration_(software)).\nShould I keep it, or rewrite the reader first?',
    ],
    [
      0,
      'Release notes ready',
      'v1.5 notes are drafted:\n- faster cold starts\n- passkey sign-in on Android\nPreview: https://acme.example.com/releases/1.5?draft=true',
      'https://github.com/acme/app/releases/tag/v1.5',
    ],
  ];
  const notifications: StoredNotification[] = Array.from({ length: 40 }, (_, index) => {
    const [channelIndex, title, message, url, ask] = samples[index % samples.length]!;
    const createdAt = now - index * 47 * MINUTE;
    return {
      id: 1000 - index,
      channelId: `ch_${channelIndex}`,
      channelName: channels[channelIndex]!.name,
      title,
      message,
      url: url ?? null,
      replyTo: null,
      action: ask === undefined ? null : askAction(ask, createdAt),
      createdAt,
    };
  });
  // "Which region first?" has been answered, and so has "Restart the queue workers?", whose answer
  // has since been deleted.
  const markAnswered = (index: number, answeredAt: number) => {
    const ask = notifications[index]!;
    if (!isAsk(ask)) throw new Error(`Sample ${index} must be an ask`);
    const marked = { ...ask, action: { ...ask.action, answeredAt } };
    notifications[index] = marked;
    return marked;
  };
  const answered = markAnswered(1, now - MINUTE);
  markAnswered(5, now - 20 * MINUTE);
  notifications.unshift({
    id: 1001,
    channelName: answered.channelName,
    ...answerFields(answered, { options: ['eu-west-1'] }, now - MINUTE),
  });
  return { channels, notifications, retention: 30 };
}

let scenario: Scenario = SCENARIOS.includes(process.env.MOCK_SCENARIO as Scenario)
  ? (process.env.MOCK_SCENARIO as Scenario)
  : 'full';
let store = seed(scenario);
let signedIn = scenario !== 'signed-out' && scenario !== 'unregistered';
let nextId = 5000;

function json(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString();
  return text === '' ? {} : (JSON.parse(text) as Record<string, unknown>);
}

async function handle(method: string, url: URL, req: IncomingMessage, res: ServerResponse) {
  const path = url.pathname.replace(/^\/api/, '');
  const ok = () => json(res, 200, { ok: true });

  if (path === '/auth/state') {
    return json(res, 200, { registered: scenario !== 'unregistered', authenticated: signedIn });
  }
  if (path === '/auth/logout') {
    signedIn = false;
    return ok();
  }
  if (path.startsWith('/auth/')) {
    signedIn = true;
    return ok();
  }
  if (!signedIn) return json(res, 401, { error: 'Not signed in' });
  if (scenario === 'error') return json(res, 500, { error: 'Mock failure' });

  if (path === '/config') {
    return json(res, 200, { vapidPublicKey: 'mock', defaultRetentionDays: store.retention });
  }
  if (path === '/settings') {
    const body = await readBody(req);
    store.retention = Number(body.defaultRetentionDays);
    return ok();
  }
  if (path === '/passkeys') {
    return json(res, 200, { passkeys: [{ id: 'pk_1', createdAt: Date.now() - 9 * DAY }] });
  }
  if (path === '/push/test') return json(res, 200, { delivered: 1 });
  if (path.startsWith('/push/')) return ok();

  if (path === '/channels' && method === 'GET') return json(res, 200, { channels: store.channels });
  if (path === '/channels' && method === 'POST') {
    const body = await readBody(req);
    const channel: Channel = {
      id: `ch_${nextId++}`,
      name: String(body.name),
      retentionDays: null,
      pushEnabled: true,
      createdAt: Date.now(),
      notificationCount: 0,
      keys: [],
    };
    store.channels.unshift(channel);
    return json(res, 200, { channel, key: { id: `key_${nextId++}`, key: 'pop_mock_secret_key' } });
  }
  const channelMatch = /^\/channels\/([^/]+)(\/keys|\/notifications|\/messages)?$/.exec(path);
  if (channelMatch) {
    const [, id, sub] = channelMatch;
    const channel = store.channels.find((candidate) => candidate.id === id);
    if (channel === undefined) return json(res, 404, { error: 'Channel not found' });
    if (sub === '/keys') {
      const key = { id: `key_${nextId++}`, key: 'pop_mock_secret_key' };
      channel.keys.push({ id: key.id, hint: '…mock', createdAt: Date.now(), revokedAt: null });
      return json(res, 200, { key });
    }
    if (sub === '/messages') {
      if (method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
      const parsed = sendBodySchema.safeParse(await readBody(req));
      if (!parsed.success) {
        return json(res, 400, {
          error: parsed.error.issues.map((issue) => issue.message).join(', '),
        });
      }
      const id = nextId++;
      store.notifications.unshift({
        id,
        channelId: channel.id,
        channelName: channel.name,
        title: parsed.data.title ?? channel.name,
        message: parsed.data.message,
        url: parsed.data.url ?? null,
        // A reply to a message that is not in the channel is stored as no reply, as on the Worker.
        replyTo:
          store.notifications.find(
            (item) => item.id === parsed.data.replyTo && item.channelId === channel.id,
          )?.id ?? null,
        action: parsed.data.ask === undefined ? null : askAction(parsed.data.ask, Date.now()),
        createdAt: Date.now(),
      });
      channel.notificationCount += 1;
      return json(res, 201, { id, delivered: 0 });
    }
    if (sub === '/notifications') {
      store.notifications = store.notifications.filter((item) => item.channelId !== id);
      channel.notificationCount = 0;
      return ok();
    }
    if (method === 'PATCH') {
      Object.assign(channel, await readBody(req));
      return json(res, 200, { channel });
    }
    store.channels = store.channels.filter((candidate) => candidate.id !== id);
    return ok();
  }
  const keyMatch = /^\/keys\/([^/]+)$/.exec(path);
  if (keyMatch) {
    for (const channel of store.channels) {
      for (const key of channel.keys) if (key.id === keyMatch[1]) key.revokedAt = Date.now();
    }
    return ok();
  }

  if (path === '/notifications' && method === 'GET') {
    const channel = url.searchParams.get('channel');
    const before = Number(url.searchParams.get('before') ?? Infinity);
    const matching = store.notifications.filter(
      (item) => (channel === null || item.channelId === channel) && item.id < before,
    );
    const items = matching.slice(0, 30);
    const nextBefore = matching.length > 30 ? items[items.length - 1]!.id : null;
    return json(res, 200, { items, nextBefore });
  }
  const answerOf = (askId: number) =>
    store.notifications.find((item) => item.replyTo === askId && item.action?.type === 'answer') ??
    null;
  const answerMatch = /^\/notifications\/(\d+)\/answer$/.exec(path);
  if (answerMatch && method === 'POST') {
    const ask = store.notifications.find((item) => item.id === Number(answerMatch[1]));
    if (ask === undefined) return json(res, 404, { error: 'Notification not found' });
    if (!isAsk(ask)) return json(res, 400, { error: 'Only an ask can be answered' });
    if (isAnswered(ask.action)) {
      return json(res, 409, { error: 'This ask has already been answered' });
    }
    if (isClosed(ask.action, Date.now())) return json(res, 410, { error: 'This ask is closed' });
    const parsed = answerBodySchema.safeParse(await readBody(req));
    if (!parsed.success) return json(res, 400, { error: parsed.error.issues[0]!.message });
    const problem = answerProblem(ask.action, parsed.data);
    if (problem !== null) return json(res, 400, { error: problem });
    const answer: StoredNotification = {
      id: nextId++,
      channelName: ask.channelName,
      ...answerFields(ask, parsed.data, Date.now()),
    };
    // Marked on the ask, as the Worker does, so deleting the answer doesn't reopen it.
    ask.action = { ...ask.action, answeredAt: answer.createdAt };
    store.notifications.unshift(answer);
    return json(res, 201, { answer });
  }
  const notificationMatch = /^\/notifications\/(\d+)$/.exec(path);
  if (notificationMatch && method === 'GET') {
    const notification = store.notifications.find(
      (item) => item.id === Number(notificationMatch[1]),
    );
    if (notification === undefined) return json(res, 404, { error: 'Notification not found' });
    const answer = isAsk(notification) ? answerOf(notification.id) : null;
    return json(res, 200, { notification, answer });
  }
  if (notificationMatch) {
    const id = Number(notificationMatch[1]);
    store.notifications = store.notifications
      .filter((item) => item.id !== id)
      .map((item) => (item.replyTo === id ? { ...item, replyTo: null } : item));
    return ok();
  }
  return json(res, 404, { error: `No mock for ${method} ${path}` });
}

export function mockApi(): Plugin {
  return {
    name: 'pop-mock-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname === '/__mock') {
          const requested = url.searchParams.get('scenario') as Scenario | null;
          if (requested !== null && SCENARIOS.includes(requested)) {
            scenario = requested;
            store = seed(scenario);
            signedIn = scenario !== 'signed-out' && scenario !== 'unregistered';
          }
          res.setHeader('Content-Type', 'text/html');
          res.end(
            `<p>Scenario: <b>${scenario}</b></p>` +
              SCENARIOS.map((s) => `<a href="/__mock?scenario=${s}">${s}</a>`).join(' · ') +
              '<p><a href="/">Open app</a></p>',
          );
          return;
        }
        if (!url.pathname.startsWith('/api/')) return next();
        handle(req.method ?? 'GET', url, req, res).catch((error: Error) =>
          json(res, 500, { error: error.message }),
        );
      });
    },
  };
}
