// Chỉ ghi loại sự kiện và metadata đã duyệt; tuyệt đối không ghi mật khẩu/token/MFA code.
const allowedEvents = new Set([
  "ACCESS_DENIED",
  "ACCOUNT_DISABLED_LOGIN_ATTEMPT",
  "ACCOUNT_LOCKED",
  "ADMIN_ACCESS_DENIED",
  "LOGIN_FAILED",
  "LOGIN_SUCCESS",
  "LOGOUT",
  "LOGOUT_ALL",
  "LOGOUT_OTHERS",
  "MFA_DISABLED",
  "MFA_ENABLED",
  "MFA_LOGIN_SUCCESS",
  "MFA_RECOVERY_REGENERATED",
  "MFA_RECOVERY_USED",
  "MFA_SETUP_STARTED",
  "MFA_VERIFY_FAILED",
  "PASSWORD_CHANGED",
  "PASSWORD_RESET_FAILED",
  "PASSWORD_RESET_REQUESTED",
  "PASSWORD_RESET_SUCCESS",
  "REFRESH_FAILED",
  "REFRESH_SUCCESS",
  "REGISTER_FAILED",
  "REGISTER_SUCCESS",
  "SESSION_REVOKED",
  "SESSION_REVOKE_FAILED",
]);

// Console là sink mặc định; server có thể gắn thêm sink DB.
const defaultSink = (line) => console.info(line);
let sink = defaultSink;

const safeString = (value, maxLength) =>
  typeof value === "string" && value.length > 0 ? value.slice(0, maxLength) : undefined;

const safeInteger = (value) => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : undefined;
};

// Nhận event/metadata, lọc kiểu và độ dài trước khi xuất JSON; lỗi sink không chặn auth.
export const securityLog = (event, metadata = {}) => {
  if (!allowedEvents.has(event)) return;
  const record = {
    event,
    timestamp: new Date().toISOString(),
  };

  const userId = safeInteger(metadata.userId);
  const revokedCount = safeInteger(metadata.revokedCount);
  const sessionId = safeString(metadata.sessionId, 64);
  const targetSessionId = safeString(metadata.targetSessionId, 64);
  const ip = safeString(metadata.ip, 45);
  const userAgent = safeString(metadata.userAgent, 255);
  const reason = safeString(metadata.reason, 64);
  const factor = safeString(metadata.factor, 16);

  if (userId !== undefined) record.userId = userId;
  if (sessionId !== undefined) record.sessionId = sessionId;
  if (targetSessionId !== undefined) record.targetSessionId = targetSessionId;
  if (ip !== undefined) record.ip = ip;
  if (userAgent !== undefined) record.userAgent = userAgent;
  if (reason !== undefined) record.reason = reason;
  if (factor !== undefined) record.factor = factor;
  if (revokedCount !== undefined) record.revokedCount = revokedCount;

  try {
    sink(JSON.stringify(record));
  } catch {
    // Authentication behavior must not depend on log transport availability.
  }
};

// Cho smoke test thu log vào bộ nhớ, không ảnh hưởng cách ghi production.
export const setSecurityLogSinkForTests = (testSink) => {
  sink = typeof testSink === "function" ? testSink : defaultSink;
};

// Gắn sink production: lưu log vào bảng security_events, vẫn giữ sink hiện tại (console)
export const setSecurityLogSink = (customSink) => {
  if (typeof customSink !== "function") throw new TypeError("sink must be a function");
  const previous = sink;
  sink = (line) => {
    previous(line);
    try {
      customSink(line);
    } catch {
      // log transport phụ không được làm gián đoạn auth
    }
  };
};
