const mongoose = require('mongoose');
const mongooseLeanVirtuals = require('mongoose-lean-virtuals');
const mongooseIdTransformPlugin = require('../utils/mongooseIdTransform');

const outboxSchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      required: true,
      index: true,
    },
    queueName: {
      type: String,
      required: true,
      index: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    options: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed'],
      default: 'pending',
      index: true,
    },
    processedAt: {
      type: Date,
    },
    error: {
      type: String,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient polling of pending events
outboxSchema.index({ status: 1, createdAt: 1 });
outboxSchema.index({ status: 1, eventType: 1 });

// Apply plugins
outboxSchema.plugin(mongooseIdTransformPlugin);
outboxSchema.plugin(mongooseLeanVirtuals);

const Outbox = mongoose.model('Outbox', outboxSchema);

module.exports = Outbox;


