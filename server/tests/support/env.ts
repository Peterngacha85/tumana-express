Object.assign(process.env, {
  NODE_ENV: 'test',
  MONGODB_URI: process.env.TEST_MONGO_URI,
  JWT_ACCESS_SECRET: 'test-access-secret',
  JWT_REFRESH_SECRET: 'test-refresh-secret',
  BCRYPT_ROUNDS: '4',
  ADMIN_1_EMAIL: 'Owner@example.com',
  ADMIN_1_PASSWORD: 'owner password 1',
  RATE_LIMIT_AUTH_MAX: '5',
  RATE_LIMIT_API_PER_MIN: '100',
});
