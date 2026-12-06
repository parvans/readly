import { connectDB } from './config/db.js';
import { assertServerEnv, env } from './config/env.js';
import { createApp } from './app.js';

async function start() {
  assertServerEnv();
  await connectDB(env.mongodbUri);
  console.log('Connected to MongoDB');

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`Readly backend listening on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start Readly backend:', err);
  process.exit(1);
});
