const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

const config = require('./config');
const connectDB = require('./db');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// Rate limit login attempts (NFR-06, FR-AUTH-07 support).
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false }));

app.get('/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// Uploads dir must exist.
const uploadDir = path.join(__dirname, '..', config.uploadDir);
fs.mkdirSync(uploadDir, { recursive: true });

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/members', require('./routes/members'));
app.use('/api', require('./routes/billing')); // /plans, /subscriptions, /freezes
app.use('/api/payments', require('./routes/payments'));
app.use('/api/checkin', require('./routes/checkin'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api', require('./routes/admin')); // /branches, /users, /audit
app.use('/api/files', require('./routes/files'));

// Trainer modules
app.use('/api/trainer/dashboard', require('./routes/trainer/dashboard'));
app.use('/api/trainer/sessions',  require('./routes/trainer/sessions'));
app.use('/api/trainer/members',   require('./routes/trainer/members'));
app.use('/api/trainer/exercises', require('./routes/trainer/exercises'));
app.use('/api/trainer/plans',     require('./routes/trainer/plans'));

// Member portal — /api/me/*
app.use('/api/me',          require('./routes/me/core'));
app.use('/api/me/workout',  require('./routes/me/workout'));
app.use('/api/me/progress', require('./routes/me/progress'));
app.use('/api/me/sessions', require('./routes/me/sessions'));
// Requests: member submits, reception handles
const { memberRouter: reqMemberRouter, receptionRouter } = require('./routes/me/requests');
app.use('/api/me/requests',          reqMemberRouter);
app.use('/api/reception/requests',   receptionRouter);
// Messages: member ↔ trainer
const { memberRouter: msgMemberRouter, trainerRouter: msgTrainerRouter } = require('./routes/me/messages');
app.use('/api/me/messages',       msgMemberRouter);
app.use('/api/trainer/messages',  msgTrainerRouter);

// In production, serve the built React client from the same origin so the app
// runs under one URL and the client's relative `/api` calls work as-is.
if (config.nodeEnv === 'production') {
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    // SPA fallback for client-side routes (anything that isn't an API call).
    app.get(/^\/(?!api).*/, (req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }
}

app.use(notFound);
app.use(errorHandler);

async function start() {
  await connectDB();
  // Daily job: statuses, freeze ends, expiry notifications, purge (FR-SUB-06, FR-NOT-02).
  require('./jobs/daily').start();
  app.listen(config.port, () => {
    console.log(`Gym Management API listening on http://localhost:${config.port}`);
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start:', err.message);
    process.exit(1);
  });
}

module.exports = app;
