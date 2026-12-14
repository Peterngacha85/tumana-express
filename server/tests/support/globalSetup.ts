import { existsSync } from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

const INSTALLED = 'C:/Program Files/MongoDB/Server/8.0/bin/mongod.exe';

// A throwaway MongoDB, so tests can never touch a real database. Uses the installed program when there
// is one (in its own temporary folder and port), otherwise downloads 8.0 once.
export default async function globalSetup() {
  const mongo = await MongoMemoryServer.create({
    instance: { launchTimeout: 90_000 }, // a cold start on a slow disk can take well over the default 10 s
    binary: { version: '8.0.4', ...(existsSync(INSTALLED) && { systemBinary: INSTALLED, checkMD5: false }) },
  });
  process.env.TEST_MONGO_URI = mongo.getUri();
  (globalThis as { __mongo?: MongoMemoryServer }).__mongo = mongo;
}
