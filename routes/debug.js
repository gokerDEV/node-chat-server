const express = require('express');
const router = express.Router();
const DebugService = require('../services/DebugService');

const debugService = new DebugService();

/**
 * @swagger
 * /api/debug/online-users:
 *   get:
 *     summary: Get list of online users
 *     tags: [Debug]
 *     parameters:
 *       - in: query
 *         name: cursor
 *         schema:
 *           type: string
 *           default: '0'
 *         description: Cursor for pagination (use '0' for first page)
 *       - in: query
 *         name: count
 *         schema:
 *           type: integer
 *           default: 100
 *         description: Number of users to return per page
 *     responses:
 *       200:
 *         description: Online users retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/OnlineUsersResponse'
 */
router.get('/online-users', async (req, res, next) => {
  try {
    const cursor = req.query.cursor || '0';
    const count = req.query.count ? parseInt(req.query.count, 10) : 100;
    
    const result = await debugService.getOnlineUserList(cursor, count);
    
    // Backward compatibility: return array when cursor is '0' (first page)
    if (cursor === '0' && Array.isArray(result)) {
      res.status(200).json({
        success: true,
        data: { users: result },
      });
    } else {
      // Paginated response with nextCursor
      res.status(200).json({
        success: true,
        data: {
          userIds: result.userIds || [],
          nextCursor: result.nextCursor || '0',
        },
      });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/debug/online-count:
 *   get:
 *     summary: Get count of online users
 *     tags: [Debug]
 *     responses:
 *       200:
 *         description: Online user count retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/OnlineCountResponse'
 */
router.get('/online-count', async (req, res, next) => {
  try {
    const count = await debugService.getOnlineUserCount();
    res.status(200).json({
      success: true,
      data: { count },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @swagger
 * /api/debug/online-status/{userId}:
 *   get:
 *     summary: Check if a specific user is online
 *     tags: [Debug]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID to check
 *     responses:
 *       200:
 *         description: User online status retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/OnlineStatusResponse'
 */
router.get('/online-status/:userId', async (req, res, next) => {
  try {
    const { userId } = req.params;
    const online = await debugService.checkUserOnline(userId);
    res.status(200).json({
      success: true,
      data: { userId, online },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

