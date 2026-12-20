import { createGeminiClient } from './ai/geminiClient';
import { buildApp } from './app';
import { loadConfig, loadLocalEnv } from './config';
import { connectMongo } from './db/mongo';

async function main(): Promise<void> {
  loadLocalEnv();
  const config = loadConfig();

  const { client, db } = await connectMongo(config.mongodbUri);
  const gemini = createGeminiClient(config.geminiApiKey, config.geminiModel);
  const app = buildApp({
    db,
    token: config.apiToken,
    gemini,
  });

  const shutdown = async () => {
    await app.close();
    await client.close();
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown();
  });
  process.once('SIGTERM', () => {
    void shutdown();
  });

  await app.listen({ host: config.host, port: config.port });
  console.log(
    `anti-recipes server listening on http://${config.host}:${config.port}`,
  );
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
