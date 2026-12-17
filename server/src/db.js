const mongoose = require('mongoose');
const config = require('./config');

async function connectDB() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(config.mongoUri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);

  // Sync indexes in the background — a conflict logs a warning but never crashes the server.
  setImmediate(async () => {
    try {
      const { Branch, User, Member, Plan, Subscription, Freeze, Payment, Attendance, Notification, AuditLog,
        Measurement, Message, MemberRequest } = require('./models');
      await Promise.all([
        Branch.syncIndexes().catch((e) => console.warn('[db] Branch index:', e.message)),
        User.syncIndexes().catch((e) => console.warn('[db] User index:', e.message)),
        Member.syncIndexes().catch((e) => console.warn('[db] Member index:', e.message)),
        Plan.syncIndexes().catch((e) => console.warn('[db] Plan index:', e.message)),
        Subscription.syncIndexes().catch((e) => console.warn('[db] Subscription index:', e.message)),
        Freeze.syncIndexes().catch((e) => console.warn('[db] Freeze index:', e.message)),
        Payment.syncIndexes().catch((e) => console.warn('[db] Payment index:', e.message)),
        Attendance.syncIndexes().catch((e) => console.warn('[db] Attendance index:', e.message)),
        Notification.syncIndexes().catch((e) => console.warn('[db] Notification index:', e.message)),
        AuditLog.syncIndexes().catch((e) => console.warn('[db] AuditLog index:', e.message)),
        Measurement.syncIndexes().catch((e) => console.warn('[db] Measurement index:', e.message)),
        Message.syncIndexes().catch((e) => console.warn('[db] Message index:', e.message)),
        MemberRequest.syncIndexes().catch((e) => console.warn('[db] MemberRequest index:', e.message)),
      ]);
      console.log('[db] indexes synced');
    } catch (e) {
      console.warn('[db] index sync skipped:', e.message);
    }
  });
}

module.exports = connectDB;
