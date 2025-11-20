const UserService = require('../services/UserService');
const asyncHandler = require('../utils/asyncHandler');

class UserController {
  constructor() {
    this.userService = new UserService();
  }

  listUsers = asyncHandler(async (req, res) => {
    const { onlyActive } = req.query;
    const users = await this.userService.listUsers({
      onlyActive: onlyActive === 'true',
    });

    res.status(200).json({
      success: true,
      data: { users },
    });
  });

  getMessageSettings = asyncHandler(async (req, res) => {
    const userId = req.user.userId;
    const messageSettings = await this.userService.getMessageSettings(userId);

    if (messageSettings === null) {
      return res.status(404).json({
        success: false,
        error: { message: 'User not found' },
      });
    }

    res.status(200).json({
      success: true,
      data: { messageSettings },
    });
  });

  updateMessageSettings = asyncHandler(async (req, res) => {
    const userId = req.user.userId;
    const { messageSettings } = req.body;

    const updatedSettings = await this.userService.updateMessageSettings(userId, messageSettings);

    if (updatedSettings === null) {
      return res.status(404).json({
        success: false,
        error: { message: 'User not found' },
      });
    }

    res.status(200).json({
      success: true,
      data: { messageSettings: updatedSettings },
    });
  });
}

module.exports = UserController;

