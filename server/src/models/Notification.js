const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: [
        'expiring_soon', 'expired', 'daily_summary', 'payment_voided', 'high_discount',
        'freeze_started', 'freeze_ended', 'welcome', 'system',
        'message_new', 'request_new', 'request_handled', 'session_cancelled',
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    link: { type: String, default: '' },
    dedupeKey: { type: String },
    read: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Fast inbox load + unread count (Bell polls every 30s)
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, read: 1 });
NotificationSchema.index({ dedupeKey: 1 }, { sparse: true });

module.exports = mongoose.model('Notification', NotificationSchema);
