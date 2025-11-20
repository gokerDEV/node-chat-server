const mongoose = require('mongoose');
const mongooseLeanVirtuals = require('mongoose-lean-virtuals');
const mongooseIdTransformPlugin = require('../utils/mongooseIdTransform');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    messageSettings: {
      type: {
        classNames: {
          type: String,
          default: '',
        },
      },
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

// Apply plugins
userSchema.plugin(mongooseIdTransformPlugin);
userSchema.plugin(mongooseLeanVirtuals);

const User = mongoose.model('User', userSchema);

module.exports = User;

