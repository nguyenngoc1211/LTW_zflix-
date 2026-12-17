// Delivery reset hiện chỉ bắt token trong bộ nhớ dev/test; chưa có email provider production.
import { securityConfig } from "../../config/security.config.js";

const developmentCaptures = new Map();
const runtimeEnvironment = process.env.NODE_ENV || "development";

// Trả true chỉ ở development/test để service quyết định có phát token mới hay không.
export const passwordResetDeliveryAvailable = () =>
  runtimeEnvironment === "development" || runtimeEnvironment === "test";

// Nhận email/token, lưu URL tạm cho test; không thực hiện gửi email thật.
export const deliverPasswordReset = async ({ email, token }) => {
  if (!passwordResetDeliveryAvailable()) {
    throw new Error("Password reset email delivery is not configured");
  }

  developmentCaptures.set(email, {
    token,
    resetUrl: `${securityConfig.frontendOrigin}/reset-password?token=${encodeURIComponent(token)}`,
  });
};

// Helper test đọc một lần token đã bắt; production luôn trả null.
export const consumeDevelopmentPasswordReset = (email) => {
  if (securityConfig.isProduction) return null;
  const normalizedEmail = email.trim().toLowerCase();
  const capture = developmentCaptures.get(normalizedEmail) || null;
  developmentCaptures.delete(normalizedEmail);
  return capture;
};
