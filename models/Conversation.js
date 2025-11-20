const mongoose = require('mongoose');
const mongooseLeanVirtuals = require('mongoose-lean-virtuals');
const mongooseIdTransformPlugin = require('../utils/mongooseIdTransform');

const conversationSchema = new mongoose.Schema(
  {
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    uniqueHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

conversationSchema.index({ participants: 1 });

// Apply plugins
conversationSchema.plugin(mongooseIdTransformPlugin);
conversationSchema.plugin(mongooseLeanVirtuals);

const Conversation = mongoose.model('Conversation', conversationSchema);

module.exports = Conversation;

