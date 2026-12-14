import type { MongoMemoryServer } from 'mongodb-memory-server-core';

export default async function globalTeardown() {
  await (globalThis as { __mongo?: MongoMemoryServer }).__mongo?.stop();
}
