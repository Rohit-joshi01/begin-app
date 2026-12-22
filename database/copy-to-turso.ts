import mongoose from "mongoose";
import { sql } from "drizzle-orm";
import config from "../src/config/env.ts";
import { connectDB, disconnectDB, requireTables } from "../src/database/client.ts";
import { COLLECTIONS, copyRows, prepareRows, type MongoData } from "../src/database/copy-from-mongo.ts";

/**
 * Copies MongoDB into Turso once. Stop the app first, so nothing changes
 * while the data is being read.
 */

const dryRun = process.argv.includes("--dry-run");

async function readMongo(): Promise<MongoData> {
  // A separate connection without models, so MongoDB is only ever read
  const connection = await mongoose
    .createConnection(config.database.mongoUri, { serverSelectionTimeoutMS: 5000 })
    .asPromise();
  try {
    const data: MongoData = {};
    for (const name of COLLECTIONS) {
      data[name] = await connection.collection(name).find({}).toArray();
    }
    for (const { name } of await connection.listCollections()) {
      if (!COLLECTIONS.includes(name)) console.log(`Collection "${name}" is not used by the app, left out.`);
    }
    return data;
  } finally {
    await connection.close();
  }
}

async function run(): Promise<void> {
  const data = await readMongo();
  console.log("Found in MongoDB:");
  for (const name of COLLECTIONS) console.log(`  ${name}: ${data[name].length}`);

  const { rows, notes } = prepareRows(data);
  console.log("Rows for Turso:");
  for (const [name, list] of Object.entries(rows)) console.log(`  ${name}: ${list.length}`);
  if (notes.length > 0) {
    console.log("Please check:");
    for (const note of notes) console.log(`  - ${note}`);
  }

  if (rows.users.length === 0) throw new Error("MongoDB has no accounts. Is MONGO_URI correct?");
  if (dryRun) {
    console.log("Dry run, nothing was written.");
    return;
  }

  const db = await connectDB();
  await requireTables();

  await copyRows(db, rows);
  console.log("Copy finished, and all counts match.");

  const [setting] = await db.all<{ foreign_keys: number }>(sql`PRAGMA foreign_keys`);
  if (setting?.foreign_keys !== 1) console.log("Please check: this database does not enforce foreign keys.");
}

run()
  .catch((error: any) => {
    console.error(`Copy failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
