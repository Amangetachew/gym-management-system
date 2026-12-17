const mongoose = require('mongoose');

// Direct messages between a member and their assigned trainer only.
const MessageSchema = new mongoose.Schema(
  {
    threadKey:    { type: String, required: true, index: true }, // 'trainerId:memberId'
    senderId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipientId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body:         { type: String, required: true, maxlength: 2000 },
    readAt:       { type: Date, default: null },
  },
  { timestamps: true }
);

MessageSchema.index({ threadKey: 1, createdAt: -1 });
MessageSchema.index({ recipientId: 1, readAt: 1 }); // unread count

module.exports = mongoose.model('Message', MessageSchema);
