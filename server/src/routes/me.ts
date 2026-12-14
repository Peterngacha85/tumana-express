import { Router } from 'express';
import { z } from 'zod';
import { VEHICLE_TYPES } from '../constants';
import { conflict, forbidden } from '../lib/errors';
import { name, parse, password, phone } from '../lib/validation';
import { passwordLimiter } from '../middleware/rateLimit';
import { User } from '../models';
import { announceWaitingRider } from '../services/announce';
import { changePassword } from '../services/auth';
import { isPushEndpoint, pushKeys, removePush, savePush } from '../services/push';
import { isMainAdmin } from '../services/seed';
import { photoUpload, savePhoto } from '../services/uploads';
import { userView } from '../services/views';

const profileSchema = z.object({
  name: name.optional(),
  phone: phone.optional(),
  vehicleType: z.enum(VEHICLE_TYPES).optional(),
});

const endpoint = z.string().max(1000).refine(isPushEndpoint, 'This browser is not supported');
const key = z.string().regex(/^[\w-]{10,200}$/);
const subscriptionSchema = z.object({ endpoint, keys: z.object({ p256dh: key, auth: key }) });

export function meRoutes(): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json({ user: userView(req.user) });
  });

  /** Also completes a Google rider sign-up, and resubmits a rejected one. */
  router.patch('/', async (req, res) => {
    const { vehicleType, ...contact } = parse(profileSchema, req.body);
    if (vehicleType && req.user.role !== 'rider') throw forbidden('Only riders have a vehicle type');

    const pendingRider = req.user.role === 'rider' && req.user.status === 'pending_approval';
    if (vehicleType && !pendingRider) throw forbidden('Ask an admin to change your vehicle type');

    const user = await User.findOneAndUpdate(
      { _id: req.user._id, status: req.user.status },
      {
        $set: { ...contact, ...(vehicleType && { 'rider.vehicleType': vehicleType }) },
        ...(pendingRider && { $unset: { 'rider.rejectionReason': 1 } }),
      },
      { returnDocument: 'after' },
    ).lean();
    if (!user) throw conflict('INVALID_STATUS', 'Your account just changed. Please reload.');
    if (pendingRider) announceWaitingRider(user, req.user);
    res.json({ user: userView(user) });
  });

  router.post('/photo', photoUpload, async (req, res) => {
    const photoUrl = await savePhoto(req.file, 'profiles');
    const pendingRider = req.user.role === 'rider' && req.user.status === 'pending_approval';
    const user = await User.findByIdAndUpdate(
      req.user._id,
      // A new photo also answers a rejection, the same as new details do.
      { $set: { photoUrl }, ...(pendingRider && { $unset: { 'rider.rejectionReason': 1 } }) },
      { returnDocument: 'after' },
    )
      .orFail()
      .lean();
    if (pendingRider) announceWaitingRider(user, req.user);
    res.json({ user: userView(user) });
  });

  /** What a browser needs to switch notifications on. */
  router.get('/push', async (_req, res) => {
    res.json({ publicKey: (await pushKeys()).publicKey });
  });

  router.post('/push', async (req, res) => {
    await savePush(req.user._id, req.sessionId, parse(subscriptionSchema, req.body));
    res.status(204).end();
  });

  router.post('/push/off', async (req, res) => {
    await removePush(req.user._id, parse(z.object({ endpoint }), req.body).endpoint);
    res.status(204).end();
  });

  router.post('/password', passwordLimiter(), async (req, res) => {
    const isAdmin = req.user.role === 'admin';
    if (isAdmin && isMainAdmin(req.user.email)) {
      // The server would put the old one back on its next start.
      throw conflict('MAIN_ADMIN', 'Change the main admin password in the server settings (.env or Render)');
    }
    const input = parse(
      z.object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword: password(isAdmin ? 12 : 8) }),
      req.body,
    );
    await changePassword(req.user, req.sessionId, input.currentPassword, input.newPassword);
    res.status(204).end();
  });

  return router;
}
