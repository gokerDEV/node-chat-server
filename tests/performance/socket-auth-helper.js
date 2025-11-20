const jwt = require('jsonwebtoken');

/**
 * Generate JWT token for Socket.IO authentication
 * This function is called by Artillery before each connection
 * 
 * @param {Object} context - Artillery context
 * @param {Object} events - Artillery events
 * @param {Function} done - Callback function
 */
function generateToken(context, events, done) {
  // Get JWT_SECRET from environment variable
  // Artillery passes environment variables through $processEnvironment
  const jwtSecret = process.env.JWT_SECRET || context.vars.jwtSecret;
  
  if (!jwtSecret) {
    events.emit('counter', 'token_generation_error', 1);
    return done(new Error('JWT_SECRET is not set. Please set it in your environment or .env file.'));
  }

  // Generate a unique user ID for this virtual user
  const userId = `test_user_${Math.floor(Math.random() * 100000)}`;
  const email = `test_${userId}@example.com`;

  try {
    // Generate token with same structure as AuthService.generateAccessToken
    const token = jwt.sign(
      {
        userId,
        email,
        isActive: true,
      },
      jwtSecret,
      {
        expiresIn: '15m', // Match JWT_ACCESS_EXPIRY default
      }
    );

    // Store token in context for use in Artillery flow
    context.vars.token = token;
    context.vars.userId = userId;

    events.emit('counter', 'tokens_generated', 1);
    done();
  } catch (error) {
    events.emit('counter', 'token_generation_error', 1);
    done(error);
  }
}

module.exports = {
  generateToken,
};


