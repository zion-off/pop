// Starts a subscription, then stops it, for a test that times how long this process takes to
// exit. `backoff` stops it while it waits to reconnect after the server dropped the connection.
import { Subscription } from '../../src/cli/subscription.ts';
import { fakeApi } from './fakeStream.ts';

const { api, sockets } = fakeApi();
const subscription = new Subscription(api, { catchUp: async () => [], receive: () => {} });
process.stderr.write = () => true;
subscription.start();
await subscription.connected;
if (process.argv[2] === 'backoff') {
  sockets[0]?.close(1006);
  await new Promise((resolve) => setTimeout(resolve, 50));
}
subscription.stop();
