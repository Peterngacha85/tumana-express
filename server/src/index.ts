import { createServer } from 'node:http';
import { createApp } from './app';
import { connectDb, disconnectDb } from './config/db';
import { env } from './config/env';
import { logger } from './lib/logger';
import { createSocketServer } from './realtime/socket';
import { reconcileRiders, startDispatcher } from './services/dispatch';
import { envAdmins, seed } from './services/seed';

async function main() {
  await connectDb();
  // A typo in an admin password must not take the whole service down.
  await seed(envAdmins()).catch((err: Error) => logger.error(`Admin setup failed: ${err.message}`));
  await reconcileRiders();

  const http = createServer(createApp());
  const io = createSocketServer(http);
  const stopDispatcher = startDispatcher();
  http.listen(env.PORT, env.HOST, () => logger.info(`Tumana Express API on ${env.PUBLIC_API_URL}`));

  // Render sends SIGTERM on every deploy.
  const shutdown = async () => {
    stopDispatcher();
    await io.close();
    await disconnectDb();
    process.exit(0);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

main().catch((err) => {
  logger.fatal({ err }, 'server failed to start');
  process.exit(1);
});
