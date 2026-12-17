// Middleware Origin cho các request ghi có gắn nó; không thay thế xác thực hoặc phân quyền.
import { securityConfig } from "../../config/security.config.js";

// So header Origin với danh sách frontend được phép, kể cả khi request không gửi Origin.
export const requireFrontendOrigin = (req, res, next) => {
  const origin = req.get("origin");
  if (!securityConfig.frontendOrigins.includes(origin)) {
    return res.status(403).json({ message: "Request origin is not allowed" });
  }
  return next();
};
