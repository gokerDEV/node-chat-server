const mongoose = require('mongoose');
const mongooseLeanVirtuals = require('mongoose-lean-virtuals');
const mongooseIdTransformPlugin = require('../utils/mongooseIdTransform');

const autoMessageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    sendDate: {
      type: Date,
      required: true,
      index: true,
    },
    isQueued: {
      type: Boolean,
      default: false,
      index: true,
    },
    isSent: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

autoMessageSchema.index({ sendDate: 1, isQueued: 1 });

// Apply plugins
autoMessageSchema.plugin(mongooseIdTransformPlugin);
autoMessageSchema.plugin(mongooseLeanVirtuals);

const AutoMessage = mongoose.model('AutoMessage', autoMessageSchema);

module.exports = AutoMessage;

