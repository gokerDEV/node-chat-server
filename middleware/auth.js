const AuthService = require('../services/AuthService');
const RedisService = require('../services/RedisService');
const logger = require('../config/logger');

const authService = new AuthService();
const redisService = new RedisService();

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Authentication required',
        },
      });
    }

    const token = authHeader.substring(7);

    const isBlacklisted = await redisService.isTokenBlacklisted(token);
    if (isBlacklisted) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Token has been revoked',
        },
      });
    }

    const decoded = authService.verifyToken(token);
    req.user = {
      userId: decoded.userId,
      email: decoded.email || null,
      isActive: decoded.isActive !== undefined ? decoded.isActive : true,
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Invalid or expired token',
        },
      });
    }

    logger.error('Authentication error:', error);
    return res.status(500).json({
      success: false,
      error: {
        message: 'Authentication failed',
      },
    });
  }
};

module.exports = { authenticate };

