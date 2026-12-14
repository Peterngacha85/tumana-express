import { connectDb, disconnectDb } from '../config/db';
import { envAdmins, seed } from '../services/seed';

async function main() {
  const admins = envAdmins();
  await connectDb();
  await seed(admins);
  console.log(`Settings ready. Admins seeded: ${admins.length}`);
  if (admins.length === 0) console.warn('No ADMIN_1_EMAIL in server/.env, so nobody can approve riders yet.');
}

main()
  .catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(disconnectDb);
