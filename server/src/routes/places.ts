import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../lib/validation';
import { placeAt, searchPlaces } from '../services/places';

const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);

export function placeRoutes(): Router {
  const router = Router();

  router.get('/search', async (req, res) => {
    const { q, ...near } = parse(
      z.object({ q: z.string().trim().min(2).max(100), lat: lat.optional(), lng: lng.optional() }),
      req.query,
    );
    const point = near.lat !== undefined && near.lng !== undefined ? { lat: near.lat, lng: near.lng } : undefined;
    res.json({ places: await searchPlaces(q, point) });
  });

  router.get('/at', async (req, res) => {
    const point = parse(z.object({ lat, lng }), req.query);
    res.json({ place: await placeAt(point.lat, point.lng) });
  });

  return router;
}
