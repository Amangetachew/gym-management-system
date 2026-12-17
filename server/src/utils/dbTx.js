/**
 * Runs `fn(session)` inside a MongoDB transaction when the server supports
 * it (replica set - required in production, e.g. Atlas), otherwise falls
 * back to sequential writes with a warning (dev only; NFR-10 atomicity).
 */
const mongoose = require('mongoose');

let warned = false;

async function withTx(fn) {
  try {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } finally {
      session.endSession();
    }
  } catch (err) {
    const msg = String(err && err.message || err);
    const noTx = /Transaction numbers|replica set|transactions are not supported|Encountered non-retryable/i.test(msg);
    if (noTx) {
      if (!warned) {
        warned = true;
        console.warn('MongoDB has no transaction support (standalone?). Falling back to sequential writes. Use a replica set in production.');
      }
      return fn(null);
    }
    throw err;
  }
}

module.exports = { withTx };
