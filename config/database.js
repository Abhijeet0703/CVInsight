import mongoose from 'mongoose';

const connectDB = async () => {
  // Use Mongoose's own readyState instead of a manual flag.
  // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting.
  if (mongoose.connection.readyState >= 1) {
    return;
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connected successfully!');
  } catch (error) {
    console.error('Error connecting to MongoDB:', error);
    throw error;
  }
};

export default connectDB;
