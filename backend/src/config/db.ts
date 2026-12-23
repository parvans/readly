import mongoose from 'mongoose';

const globalForMongoose = globalThis as typeof globalThis & {
  __readlyMongoosePromise?: Promise<typeof mongoose> | null;
};

/**
 * Connect to MongoDB and cache the connection promise across serverless invocations.
 */
export async function connectDB(uri: string): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (!globalForMongoose.__readlyMongoosePromise) {
    globalForMongoose.__readlyMongoosePromise = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 5000 })
      .catch((err) => {
        globalForMongoose.__readlyMongoosePromise = null;
        throw err;
      });
  }
  return globalForMongoose.__readlyMongoosePromise;
}

export async function disconnectDB(): Promise<void> {
  globalForMongoose.__readlyMongoosePromise = null;
  await mongoose.disconnect();
}
