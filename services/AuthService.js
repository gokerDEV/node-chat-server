const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const UserRepository = require("../repositories/UserRepository");
const RedisService = require("./RedisService");
const SocketService = require("./SocketService");
const logger = require("../config/logger");
const crypto = require("crypto");

class AuthService {
  constructor(socketService = null) {
    this.jwtSecret = process.env.JWT_SECRET;
    this.accessTokenExpiry = process.env.JWT_ACCESS_EXPIRY;
    this.refreshTokenExpiry = process.env.JWT_REFRESH_EXPIRY;
    this.userRepository = new UserRepository();
    this.redisService = new RedisService();
    this.socketService = socketService;
  }

  async register(userData) {
    const { email, password, username } = userData;

    const existingUser = await this.userRepository.findUserByEmail(email);
    if (existingUser) {
      const error = new Error("User with this email already exists");
      error.statusCode = 409;
      throw error;
    }

    const existingUserByUsername = await this.userRepository.findUserByUsername(
      username
    );
    if (existingUserByUsername) {
      const error = new Error("Username already taken");
      error.statusCode = 409;
      throw error;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await this.userRepository.createUser({
      email,
      username,
      password: hashedPassword,
    });

    const userObject = user.toObject ? user.toObject() : user;
    delete userObject.password;
    return userObject;
  }

  async login(email, password) {
    const user = await this.userRepository.findUserByEmail(email, true);
    if (!user) {
      const error = new Error("Invalid credentials");
      error.statusCode = 401;
      throw error;
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      const error = new Error("Invalid credentials");
      error.statusCode = 401;
      throw error;
    }

    if (!user.isActive) {
      const error = new Error("Account is inactive");
      error.statusCode = 403;
      throw error;
    }

    const accessToken = this.generateAccessToken(user);
    const refreshToken = this.generateRefreshToken(user.id);

    // Transform user to standardized format
    const userObject = {
      id: user.id,
      username: user.username,
      email: user.email,
      isActive: user.isActive,
      messageSettings: user.messageSettings || {},
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    return {
      user: userObject,
      accessToken,
      refreshToken,
    };
  }

  async refresh(refreshToken) {
    try {
      const decoded = jwt.verify(refreshToken, this.jwtSecret);

      const isBlacklisted = await this.redisService.isTokenBlacklisted(
        refreshToken
      );
      if (isBlacklisted) {
        const error = new Error("Token has been revoked");
        error.statusCode = 401;
        throw error;
      }

      const user = await this.userRepository.findUserById(decoded.userId);
      if (!user || !user.isActive) {
        const error = new Error("User not found or inactive");
        error.statusCode = 401;
        throw error;
      }

      const newAccessToken = this.generateAccessToken(user);
      const newRefreshToken = this.generateRefreshToken(user.id);

      // Reuse detection: Check if token was recently used (within 10 seconds)
      // This prevents logout when user has multiple tabs open
      const GRACE_PERIOD_SECONDS = 10;
      const isFirstUse = await this.redisService.markRefreshTokenAsUsed(
        refreshToken,
        GRACE_PERIOD_SECONDS
      );

      if (isFirstUse) {
        // First use: blacklist the old token immediately
        await this.redisService.blacklistToken(
          refreshToken,
          this.getTokenExpirySeconds(this.refreshTokenExpiry)
        );
      } else {
        // Token was recently used (within grace period): allow refresh but log warning
        // Don't blacklist to prevent logout of other tabs
        logger.warn(
          `Refresh token reuse detected for user ${decoded.userId} - allowing refresh within grace period`
        );
      }

      return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      };
    } catch (error) {
      if (
        error.name === "JsonWebTokenError" ||
        error.name === "TokenExpiredError"
      ) {
        error.statusCode = 401;
        error.message = "Invalid or expired refresh token";
      }
      throw error;
    }
  }

  async logout(accessToken, refreshToken, userId) {
    const accessTokenExpiry = this.getTokenExpirySeconds(
      this.accessTokenExpiry
    );
    const refreshTokenExpiry = this.getTokenExpirySeconds(
      this.refreshTokenExpiry
    );

    await Promise.all([
      this.redisService.blacklistToken(accessToken, accessTokenExpiry),
      this.redisService.blacklistToken(refreshToken, refreshTokenExpiry),
    ]);

    if (userId) {
      try {
        // SocketService is optional - only available when initialized in server.js
        // If not available, we still remove user from Redis but skip socket operations
        if (this.socketService) {
          const io = this.socketService.getIO();

          if (io) {
            const sockets = await io.fetchSockets();
            const userSockets = sockets.filter(
              (socket) => socket.userId === userId
            );

            if (userSockets.length > 0) {
              /** @type {import('../types/asyncapi-types/UserOfflinePayload').UserOfflinePayload} */
              const userOfflinePayload = { userId };
              io.emit("user_offline", userOfflinePayload);
            }

            await this.redisService.removeUserFromOnline(userId);

            userSockets.forEach((socket) => {
              socket.disconnect(true);
            });

            logger.info(
              `Removed user ${userId} from Redis and disconnected ${userSockets.length} socket(s) on logout`
            );
          } else {
            await this.redisService.removeUserFromOnline(userId);
            logger.info(`Removed user ${userId} from Redis on logout`);
          }
        } else {
          // SocketService not available (e.g., in tests or when not initialized)
          await this.redisService.removeUserFromOnline(userId);
          logger.info(
            `Removed user ${userId} from Redis on logout (SocketService not available)`
          );
        }
      } catch (socketError) {
        logger.error("Error during logout cleanup:", socketError);
        // Still try to remove from Redis even if socket operations fail
        try {
          await this.redisService.removeUserFromOnline(userId);
        } catch (redisError) {
          logger.error("Error removing user from Redis:", redisError);
        }
      }
    }

    return { message: "Logged out successfully" };
  }

  async getUserProfile(userId) {
    const user = await this.userRepository.findUserById(userId);
    if (!user) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }

    return user;
  }

  async updateProfile(userId, updateData) {
    const user = await this.userRepository.updateUserProfile(
      userId,
      updateData
    );
    if (!user) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }

    const userObject = user.toObject ? user.toObject() : user;
    delete userObject.password;
    return userObject;
  }

  generateAccessToken(user) {
    return jwt.sign(
      {
        userId: user.id,
        email: user.email,
        isActive: user.isActive !== undefined ? user.isActive : true,
      },
      this.jwtSecret,
      {
        expiresIn: this.accessTokenExpiry,
      }
    );
  }

  generateRefreshToken(userId) {
    const jti = crypto.randomUUID();
    return jwt.sign({ userId, jti }, this.jwtSecret, {
      expiresIn: this.refreshTokenExpiry,
    });
  }

  verifyToken(token) {
    return jwt.verify(token, this.jwtSecret);
  }

  getTokenExpirySeconds(expiry) {
    const match = expiry.match(/(\d+)([smhd])/);
    if (!match) return 3600;

    const value = parseInt(match[1], 10);
    const unit = match[2];

    const multipliers = {
      s: 1,
      m: 60,
      h: 3600,
      d: 86400,
    };

    return value * (multipliers[unit] || 1);
  }
}

module.exports = AuthService;
