require('dotenv').config();

const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/gym_management',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  tzOffsetHours: parseInt(process.env.TZ_OFFSET_HOURS || '3', 10),
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
};

if (config.nodeEnv === 'production' && config.jwtSecret === 'dev-secret-change-me') {
  console.warn('WARNING: using default JWT secret in production. Set JWT_SECRET!');
}

module.exports = config;
