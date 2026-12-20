import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';

export interface TestMongoContext {
  readonly server: MongoMemoryServer;
  readonly client: MongoClient;
  readonly db: Db;
  readonly close: () => Promise<void>;
}

export async function startTestMongo(
  dbName = 'anti_recipes_test',
): Promise<TestMongoContext> {
  const server = await MongoMemoryServer.create();
  const client = new MongoClient(server.getUri());
  await client.connect();
  const db = client.db(dbName);
  return {
    server,
    client,
    db,
    close: async () => {
      await client.close();
      await server.stop();
    },
  };
}
