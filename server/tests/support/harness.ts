import { randomUUID } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose, { type Types } from 'mongoose';
import type { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../../src/app';
import { connectDb, disconnectDb } from '../../src/config/db';
import type { Role, VehicleType } from '../../src/constants';
import { User } from '../../src/models';
import { createSocketServer } from '../../src/realtime/socket';
import { startSession } from '../../src/services/auth';

export const NAIROBI = { address: 'Kenyatta Avenue, Nairobi', lat: -1.2864, lng: 36.8172 };
export const WESTLANDS = { address: 'Westlands, Nairobi', lat: -1.2676, lng: 36.8108 };
export const THIKA = { address: 'Thika Town', lat: -1.0333, lng: 37.0693 };

export interface Account {
  id: Types.ObjectId;
  token: string;
}

let http: HttpServer;
let io: Server;
const sockets: Socket[] = [];

export async function start() {
  await connectDb(process.env.TEST_MONGO_URI!.replace(/\/?$/, `/t${randomUUID().slice(0, 8)}`));
  http = createServer(createApp());
  io = createSocketServer(http);
  await new Promise<void>((resolve) => http.listen(0, resolve));
}

export async function stop() {
  sockets.forEach((s) => s.disconnect());
  await io.close();
  await mongoose.connection.dropDatabase();
  await disconnectDb();
}

export async function clear() {
  sockets.splice(0).forEach((s) => s.disconnect());
  await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
}

/** Fresh app, so rate-limit counters start at zero. */
export const freshApi = () => request(createApp());

export const api = (account?: Account) => {
  const call = (method: 'get' | 'post' | 'patch') => (path: string, body?: object) => {
    const req = request(http)[method](path);
    if (account) req.set('Authorization', `Bearer ${account.token}`);
    return body ? req.send(body) : req;
  };
  return { get: call('get'), post: call('post'), patch: call('patch') };
};

async function account(role: Role, fields: object = {}): Promise<Account> {
  const user = await User.create({
    role,
    status: 'active',
    name: `Test ${role}`,
    email: `${randomUUID()}@example.com`,
    phone: '+254712345678',
    ...fields,
  });
  return { id: user._id, token: (await startSession(user.toObject())).accessToken };
}

export const customer = (fields?: object) => account('customer', fields);
export const admin = () => account('admin');

/** An approved rider, online at the given spot. */
export const rider = (at: { lat: number; lng: number } = NAIROBI, vehicleType: VehicleType = 'motorcycle', extra = {}) =>
  account('rider', {
    rider: {
      vehicleType,
      isOnline: true,
      location: { type: 'Point', coordinates: [at.lng, at.lat] },
      locationAt: new Date(),
      ...extra,
    },
  });

export async function socketFor(who: Account): Promise<Socket> {
  const socket = connect(`http://localhost:${(http.address() as AddressInfo).port}`, {
    auth: { token: who.token },
    transports: ['websocket'],
    reconnection: false,
  });
  sockets.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  return socket;
}

export const next = <T = any>(socket: Socket, event: string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event} received`)), 5000);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

/** Places an order the way the app does: estimate first, then confirm at the quoted price. */
export async function placeOrder(who: Account, dropoff = WESTLANDS, vehicleType: VehicleType = 'motorcycle') {
  const trip = { pickup: NAIROBI, dropoff, packageSize: 'medium', vehicleType };
  const estimate = await api(who).post('/orders/estimate', trip).expect(200);
  const created = await api(who)
    .post('/orders', {
      ...trip,
      receiver: { name: 'Jane Receiver', phone: '0722000111' },
      quotedTotal: estimate.body.price.total,
    })
    .expect(201);
  return created.body.order as { id: string; status: string; payment_method: string; price: { total: number } };
}
