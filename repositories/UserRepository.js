const User = require("../models/User");

class UserRepository {
  async createUser(userData) {
    const user = new User(userData);
    return await user.save();
  }

  async findUserByEmail(email, includePassword = false) {
    const query = User.findOne({ email: email.toLowerCase().trim() });
    if (includePassword) {
      query.select("+password");
    }
    return await query.lean({ virtuals: true });
  }

  async findUserByUsername(username) {
    return await User.findOne({ username: username.trim() }).lean({
      virtuals: true,
    });
  }

  async findUserById(id) {
    const user = await User.findById(id).lean({ virtuals: true });
    return user;
  }

  async getAllUsers({ onlyActive = false } = {}) {
    const query = onlyActive ? { isActive: true } : {};
    const users = await User.find(query).lean({ virtuals: true });
    return users;
  }

  async findUsersByIds(userIds) {
    const mongoose = require("mongoose");
    const objectIds = userIds.map((id) => new mongoose.Types.ObjectId(id));
    const users = await User.find({ _id: { $in: objectIds } })
      .select("id username email messageSettings")
      .lean({ virtuals: true });

    return users;
  }

  async updateUserProfile(userId, updateData) {
    const allowedFields = ["username", "email", "isActive"];
    const filteredData = {};

    Object.keys(updateData).forEach((key) => {
      if (allowedFields.includes(key)) {
        filteredData[key] = updateData[key];
      }
    });

    if (filteredData.email) {
      filteredData.email = filteredData.email.toLowerCase().trim();
    }

    const user = await User.findByIdAndUpdate(userId, filteredData, {
      new: true,
      runValidators: true,
    }).lean({ virtuals: true });

    return user;
  }

  async getMessageSettings(userId) {
    const user = await User.findById(userId)
      .select("messageSettings")
      .lean({ virtuals: true });
    if (!user) {
      return null;
    }
    return this._cleanMessageSettings(user.messageSettings);
  }

  async updateMessageSettings(userId, messageSettings) {
    const user = await User.findByIdAndUpdate(
      userId,
      { messageSettings },
      {
        new: true,
        runValidators: true,
      }
    )
      .select("messageSettings")
      .lean({ virtuals: true });

    return user;
  }

  async getActiveUserIds() {
    // Using .lean() and .select('_id') ensures minimal memory usage (approx 25MB for 1M users).
    return await User.find({ isActive: true }).select("_id").lean();
  }
}

module.exports = UserRepository;
