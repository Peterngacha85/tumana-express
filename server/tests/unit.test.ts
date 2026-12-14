import { signInCookie } from '../src/lib/cookies';
import { haversineKm, pathKm, remainingOnRoute, type LngLat } from '../src/lib/geo';
import { phone } from '../src/lib/validation';
import { calculatePrice, paymentMethodFor } from '../src/services/pricing';
import { detectImageType } from '../src/services/uploads';

const settings = {
  pricing: {
    foot: { baseFee: 100, perKm: 30 },
    motorcycle: { baseFee: 150, perKm: 50 },
    car: { baseFee: 300, perKm: 80 },
  },
  minFare: 150,
  codMaxKm: 20,
};

describe('pricing', () => {
  it.each([
    ['foot', 5, 250],
    ['motorcycle', 10, 650],
    ['car', 12.5, 1300],
  ] as const)('%s over %d km costs %d', (vehicle, km, total) => {
    expect(calculatePrice(settings, vehicle, km).total).toBe(total);
  });

  it('never goes below the minimum fare', () => {
    expect(calculatePrice(settings, 'foot', 1).total).toBe(150); // 130 by formula
  });

  it('allows cash exactly at the cutoff and asks for prepayment above it', () => {
    expect(paymentMethodFor(settings, 20)).toBe('cash_on_delivery');
    expect(paymentMethodFor(settings, 20.01)).toBe('prepaid_manual');
  });
});

describe('geo', () => {
  const nairobi: LngLat = [36.8172, -1.2864];
  const mombasa: LngLat = [39.6682, -4.0435];

  it('measures real distances', () => {
    expect(haversineKm(nairobi, mombasa)).toBeGreaterThan(435);
    expect(haversineKm(nairobi, mombasa)).toBeLessThan(445);
  });

  it('ignores GPS jitter but keeps slow real movement', () => {
    const still: LngLat[] = [[36.8, -1.28], [36.80001, -1.28], [36.8, -1.28001], [36.8, -1.28]];
    expect(pathKm(still)).toBe(0);
    const creeping = Array.from({ length: 101 }, (_, i): LngLat => [36.8 + i * 0.00002, -1.28]); // ~2 m steps
    expect(pathKm(creeping)).toBeCloseTo(0.222, 1);
    expect(pathKm([])).toBe(0);
  });

  it('works out what is left of a route with a corner', () => {
    const route: LngLat[] = [[36.8, -1.3], [36.81, -1.3], [36.81, -1.29]];
    const half = remainingOnRoute(route, [36.805, -1.3])!;
    expect(half.offRouteKm).toBeCloseTo(0, 3);
    expect(half.remainingKm).toBeCloseTo(1.112 / 2 + 1.112, 1);
    expect(remainingOnRoute(route, [36.81, -1.29])!.remainingKm).toBeCloseTo(0, 3);
    expect(remainingOnRoute(route, [36.805, -1.35])!.offRouteKm).toBeGreaterThan(5);
    expect(remainingOnRoute([], nairobi)).toBeNull();
  });
});

describe('phone numbers', () => {
  it.each(['0712345678', '+254712345678', '254 712 345 678', '0712-345-678'])('stores %s in one format', (input) => {
    expect(phone.parse(input)).toBe('+254712345678');
  });
  it('accepts 01 numbers and foreign numbers', () => {
    expect(phone.parse('0110123456')).toBe('+254110123456');
    expect(phone.parse('+256701234567')).toBe('+256701234567');
  });
  it.each(['12345', '07123', 'hello', '+25471234567'])('rejects %s', (input) => {
    expect(phone.safeParse(input).success).toBe(false);
  });
});

it('recognises images by their bytes, not their name', () => {
  expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
  expect(detectImageType(Buffer.from('RIFF0000WEBP'))).toBe('image/webp');
  expect(detectImageType(Buffer.from('<script>alert(1)</script>'))).toBeNull();
});

describe('sign-in cookie', () => {
  it('is strict when website and API share a site, and still kept by browsers when they do not', () => {
    expect(signInCookie('https://app.tumanaexpress.com', 'https://api.tumanaexpress.com', true)).toEqual({
      httpOnly: true, path: '/auth', sameSite: 'lax', secure: true,
    });
    expect(signInCookie('http://localhost:5173', 'http://localhost:5000', false)).toMatchObject({ sameSite: 'lax', secure: false });
    expect(signInCookie('https://tumana-express.vercel.app', 'https://tumana-express.onrender.com', true)).toEqual({
      httpOnly: true, path: '/auth', sameSite: 'none', secure: true, partitioned: true,
    });
  });
});
