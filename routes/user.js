const express = require('express');
const router = express.Router();
const UserController = require('../controllers/UserController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validator');
const {
  getMessageSettingsSchema,
  updateMessageSettingsSchema,
} = require('../validators/user');

const userController = new UserController();

/**
 * @swagger
 * /api/user/list:
 *   get:
 *     summary: List all users
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: onlyActive
 *         schema:
 *           type: boolean
 *         description: Filter to only active users
 *     responses:
 *       200:
 *         description: Users retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     users:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/User'
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/list', authenticate, userController.listUsers.bind(userController));

/**
 * @swagger
 * /api/user/message-settings:
 *   get:
 *     summary: Get user's message settings
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Message settings retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     messageSettings:
 *                       type: object
 *                       properties:
 *                         classNames:
 *                           type: string
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: User not found
 */
router.get(
  '/message-settings',
  authenticate,
  validate(getMessageSettingsSchema),
  userController.getMessageSettings.bind(userController)
);

/**
 * @swagger
 * /api/user/message-settings:
 *   put:
 *     summary: Update user's message settings
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               messageSettings:
 *                 type: object
 *                 properties:
 *                   classNames:
 *                     type: string
 *     responses:
 *       200:
 *         description: Message settings updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     messageSettings:
 *                       type: object
 *                       properties:
 *                         classNames:
 *                           type: string
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: User not found
 */
router.put(
  '/message-settings',
  authenticate,
  validate(updateMessageSettingsSchema),
  userController.updateMessageSettings.bind(userController)
);

module.exports = router;

