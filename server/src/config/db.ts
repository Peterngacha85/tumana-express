import mongoose from 'mongoose';
import { env } from './env';
import '../models';

export async function connectDb(uri = env.MONGODB_URI): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  // Dispatch needs the geo index and sign-up needs the unique ones, so wait for them before serving.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
