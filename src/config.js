// All settings come from environment variables, so nothing secret lives in the code.
const crypto = require('crypto');

const env = process.env;
const useMemory = env.STORE === 'memory' || !env.MONGODB_URI;
if (!env.MONGODB_URI && env.STORE !== 'memory') {
  console.warn('MONGODB_URI is not set. Running with a temporary in-memory store: nothing will be saved.');
}
if (!env.SESSION_SECRET && env.NODE_ENV === 'production') {
  console.error('SESSION_SECRET is required in production.');
  process.exit(1);
}

module.exports = {
  port: parseInt(env.PORT, 10) || 3000,
  mongoUri: env.MONGODB_URI || '',
  dbName: env.DB_NAME || 'unfiltered',
  useMemory,
  // Used to sign login cookies. In development a random one is made each start.
  sessionSecret: env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  adminEmail: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: env.ADMIN_PASSWORD || '',
  siteUrl: (env.SITE_URL || '').trim().replace(/\/+$/, ''),
  production: env.NODE_ENV === 'production',
};
