const AuthService = require("../services/AuthService");
const asyncHandler = require("../utils/asyncHandler");

class AuthController {
  constructor() {
    this.authService = new AuthService();
  }

  register = asyncHandler(async (req, res) => {
    const user = await this.authService.register(req.body);
    res.status(201).json({
      success: true,
      data: { user },
    });
  });

  login = asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const result = await this.authService.login(email, password);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  refresh = asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;
    const result = await this.authService.refresh(refreshToken);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  logout = asyncHandler(async (req, res) => {
    const authHeader = req.headers.authorization;
    const accessToken = authHeader ? authHeader.substring(7) : "";
    const { refreshToken } = req.body;
    const userId = req.user.userId; // JWT'den alınan userId

    await this.authService.logout(accessToken, refreshToken, userId);
    res.status(200).json({
      success: true,
      data: { message: "Logged out successfully" },
    });
  });

  getMe = asyncHandler(async (req, res) => {
    const user = await this.authService.getUserProfile(req.user.userId);

    res.status(200).json({
      success: true,
      data: { user },
    });
  });

  updateMe = asyncHandler(async (req, res) => {
    const user = await this.authService.updateProfile(
      req.user.userId,
      req.body
    );
    res.status(200).json({
      success: true,
      data: { user },
    });
  });
}

module.exports = AuthController;
