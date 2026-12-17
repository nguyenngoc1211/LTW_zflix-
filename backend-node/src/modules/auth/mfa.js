// Công cụ MFA: tạo TOTP/challenge/recovery code và bảo vệ secret trước khi lưu DB.
import crypto from "node:crypto";
import * as OTPAuth from "otpauth";
import { securityConfig } from "../../config/security.config.js";

const algorithm = "aes-256-gcm";
const totpPeriodSeconds = 30;

// Chỉ lưu hash của challenge/token, không lưu giá trị gốc có thể dùng để đăng nhập.
export const hashOpaqueToken = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

// Random 32 byte đủ khó đoán; token gốc chỉ trả về ở bước login cần MFA.
export const createMfaChallengeToken = () => crypto.randomBytes(32).toString("base64url");

// Tạo secret và otpauth URL cho app xác thực: 6 số, SHA1, đổi mỗi 30 giây.
export const createTotpEnrollment = (email) => {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: securityConfig.mfa.issuer,
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: totpPeriodSeconds,
    secret,
  });
  return { secret: secret.base32, otpauthUrl: totp.toString() };
};

// AES-256-GCM mã hóa secret trước khi lưu; IV ngẫu nhiên và auth tag phát hiện sửa dữ liệu.
export const encryptTotpSecret = (secret) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(algorithm, securityConfig.mfa.encryptionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return { ciphertext, iv, tag: cipher.getAuthTag() };
};

// Chỉ giải mã khi cần kiểm TOTP; sai tag/khóa sẽ làm giải mã thất bại.
export const decryptTotpSecret = ({ ciphertext, iv, tag }) => {
  const decipher = crypto.createDecipheriv(
    algorithm,
    securityConfig.mfa.encryptionKey,
    iv,
  );
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
};

// Kiểm mã 6 số trong cửa sổ thời gian cấu hình; trả step để service chặn dùng lại.
export const validateTotp = (secret, token, timestamp = Date.now()) => {
  if (typeof token !== "string" || !/^\d{6}$/u.test(token)) return null;
  const totp = new OTPAuth.TOTP({
    issuer: securityConfig.mfa.issuer,
    algorithm: "SHA1",
    digits: 6,
    period: totpPeriodSeconds,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
  const delta = totp.validate({
    token,
    timestamp,
    window: securityConfig.mfa.verificationWindow,
  });
  if (delta === null) return null;
  return Math.floor(timestamp / (totpPeriodSeconds * 1000)) + delta;
};

const normalizeRecoveryCode = (code) =>
  typeof code === "string" ? code.replace(/[^a-zA-Z0-9]/gu, "").toUpperCase() : "";

// Bỏ dấu phân nhóm, viết hoa rồi hash để so mã người dùng nhập mà không giữ mã gốc.
export const hashRecoveryCode = (code) => {
  const normalized = normalizeRecoveryCode(code);
  return normalized ? hashOpaqueToken(normalized) : null;
};

// Tạo 10 mã ngẫu nhiên; service chỉ lưu hash và hiển thị bản gốc một lần.
export const createRecoveryCodes = () =>
  Array.from({ length: securityConfig.mfa.recoveryCodeCount }, () => {
    const compact = crypto.randomBytes(16).toString("hex").toUpperCase();
    return compact.match(/.{1,8}/gu).join("-");
  });
