# Sơ đồ Quản lý người dùng và Bảo mật tài khoản ZFLIX

Sơ đồ dưới đây mô tả **nhánh MongoDB đang được cấu hình trong `docker-compose.yml`** (`DATA_STORE=mongodb`). Đọc mỗi hàng từ trái sang phải: **giao diện → API → kiểm tra ở backend → hàm xử lý → dữ liệu**. Các hàng được tách riêng để dễ lần theo source; đường trả response được giải thích sau sơ đồ.

```mermaid
flowchart TB
  subgraph R["1. Đăng ký tài khoản"]
    direction LR
    R_F["RegisterPage.jsx<br/>submit()"] --> R_A["POST /api/v1/auth/register<br/>auth.routes.js"] --> R_M["requireFrontendOrigin<br/>registrationRateLimiter"] --> R_S["registerLocalAccount()<br/>auth.mongo.service.js"] --> R_B["bcrypt.hash() · cost 12<br/>auth.mongo.service.js"] --> R_D[("users<br/>unique email, username")]
  end

  subgraph L["2. Đăng nhập, cấp JWT và Refresh Token"]
    direction LR
    L_F["LoginPage.jsx → AuthContext.jsx<br/>login()"] --> L_A["POST /api/v1/auth/login<br/>auth.routes.js"] --> L_M["loginRateLimiter"] --> L_S["login() · bcrypt.compare()<br/>auth.mongo.service.js"] --> L_U[("users<br/>status, khóa tạm, role")]
    L_S --> L_C["Không bật MFA: createSession()<br/>signAccessToken() · HS256"] --> L_H["SHA-256 refresh token<br/>cookie HttpOnly cho token gốc"] --> L_D[("auth_sessions<br/>refresh_token_hash, hạn, revoked_at")]
  end

  subgraph J["3. Dùng JWT và làm mới phiên"]
    direction LR
    J_F["services/api.js<br/>apiRequest() · refreshSession()"] --> J_A["GET /api/v1/auth/me<br/>POST /api/v1/auth/refresh-token<br/>auth.routes.js"] --> J_M["requireAuth: jwt.verify()<br/>Origin + refreshRateLimiter cho refresh"] --> J_S["loadSessionUser() · auth.middleware.js<br/>refresh() · auth.mongo.service.js"] --> J_H["SHA-256 + so hash cũ khi xoay token"] --> J_D[("auth_sessions + users<br/>phiên còn hạn, user active, role hiện tại")]
  end

  subgraph M["4. Cài đặt và sử dụng MFA"]
    direction LR
    M_F["AccountSecurityPage.jsx<br/>LoginPage.jsx → verifyMfa()"] --> M_A["POST /mfa/setup, /mfa/enable, /mfa/verify<br/>POST /mfa/disable, /mfa/recovery-codes/regenerate<br/>GET /mfa/status · tiền tố /api/v1/auth"] --> M_G["Origin + mfaRateLimiter cho POST<br/>requireAuth trừ /mfa/verify"] --> M_S["beginMfaSetup(), enableMfa()<br/>completeMfaChallenge(), disableMfa()<br/>regenerateMfaRecoveryCodes() · auth.mongo.service.js"] --> M_T["mfa.js: TOTP 30 giây<br/>AES-256-GCM mã hóa secret<br/>SHA-256 challenge/recovery code"] --> M_D[("users · auth_mfa_challenges<br/>auth_mfa_recovery_codes · auth_sessions")]
  end

  subgraph S["5. Quản lý phiên đăng nhập"]
    direction LR
    S_F["AccountSecurityPage.jsx<br/>AuthContext.jsx · getSessions()/logout..."] --> S_A["GET /sessions · DELETE /sessions/:sessionId<br/>POST /logout, /logout-others, /logout-all<br/>tiền tố /api/v1/auth"] --> S_G["requireAuth cho sessions, others, all<br/>Origin cho các request ghi"] --> S_B["listActiveSessions(), revokeOwnedSession()<br/>revokeOtherSessions(), revokeAllSessions()<br/>revokeSession() · auth.mongo.service.js"] --> S_D[("auth_sessions<br/>lọc user_id, đánh dấu revoked_at")]
  end

  subgraph P["6. Đổi mật khẩu và quên mật khẩu"]
    direction LR
    P_F["AccountSecurityPage.jsx<br/>ForgotPasswordPage.jsx · ResetPasswordPage.jsx"] --> P_A["POST /change-password, /forgot-password<br/>POST /reset-password · tiền tố /api/v1/auth"] --> P_G["Đổi: requireAuth + Origin<br/>Quên/reset: Rate Limit"] --> P_S["changePassword(), requestPasswordReset()<br/>resetPassword() · auth.mongo.service.js"] --> P_T["bcrypt so/băm mật khẩu<br/>SHA-256 reset token một lần"] --> P_D[("users · password_reset_tokens<br/>auth_sessions · notifications")]
  end

  subgraph U["7. Hồ sơ và quản lý người dùng"]
    direction LR
    U_F["ProfilePage.jsx · UsersAdminPage.jsx<br/>ProtectedRoute.jsx điều hướng UI"] --> U_A["PUT /api/v1/profile/avatar<br/>GET /api/v1/admin/stats<br/>GET /api/v1/admin/users<br/>PATCH /api/v1/admin/users/:id"] --> U_G["Avatar: requireAuth + Origin<br/>Stats: requireStaff · users: requireAdmin<br/>RBAC user / moderator / admin"] --> U_S["avatar.routes.js: kiểm ảnh, tải R2<br/>admin.routes.js: tìm/lọc, đổi role/status"] --> U_D[("users · moderation_audit<br/>avatar_url và role trong users")]
  end

  subgraph C["8. Hồ sơ cộng đồng của người dùng"]
    direction LR
    C_F["CommunityProfilePage.jsx<br/>xem/sửa hồ sơ cộng đồng"] --> C_A["GET /api/v1/community/users/:id<br/>PATCH /api/v1/community/users/me"] --> C_G["GET: optionalAuth<br/>PATCH: requireAuth + Origin"] --> C_S["profiles.routes.js: lọc trường công khai<br/>chỉ chủ tài khoản sửa bio/displayName"] --> C_D[("users<br/>trường hồ sơ công khai")]
  end

  subgraph E["9. Nhật ký bảo mật"]
    direction LR
    E_F["SecurityAdminPage.jsx<br/>xem/lọc sự kiện"] --> E_A["GET /api/v1/admin/security-events<br/>admin.system.routes.js"] --> E_G["requireAuth + requireAdmin<br/>RBAC"] --> E_Q["admin.system.routes.js<br/>lọc event, phân trang"] --> E_D[("security_events<br/>event, user_id, session_id, IP, thời gian")]
    E_W["auth.routes.js · auth.mongo.service.js<br/>auth.middleware.js: sự kiện"] --> E_S["securityLog() · security-logger.js<br/>setSecurityLogSink() · server.js"] --> E_D
  end

  classDef frontend fill:#dbeafe,stroke:#2563eb,color:#102a56;
  classDef api fill:#e9d5ff,stroke:#7e22ce,color:#3b0764;
  classDef backend fill:#dcfce7,stroke:#15803d,color:#14532d;
  classDef security fill:#fef3c7,stroke:#d97706,color:#78350f;
  classDef database fill:#f1f5f9,stroke:#475569,color:#0f172a;
  class R_F,L_F,J_F,M_F,S_F,P_F,U_F,C_F,E_F frontend;
  class R_A,L_A,J_A,M_A,S_A,P_A,U_A,C_A,E_A api;
  class R_S,L_S,L_C,J_S,M_S,S_B,P_S,U_S,C_S,E_Q,E_W,E_S backend;
  class R_M,L_M,L_H,J_M,J_H,M_G,M_T,S_G,P_G,P_T,U_G,C_G,E_G,R_B security;
  class R_D,L_U,L_D,J_D,M_D,S_D,P_D,U_D,C_D,E_D database;
```

**Cách đọc response:** Đăng ký trả kết quả tạo tài khoản nhưng chưa đăng nhập. Login không bật MFA trả access JWT cho `AuthContext` giữ trong bộ nhớ và refresh token trong cookie HttpOnly; bật MFA thì chỉ trả challenge, `POST /mfa/verify` thành công mới tạo phiên. `apiRequest()` gắn Bearer JWT và khi gặp 401 sẽ thử `refreshSession()` rồi gửi lại một lần. `requireAuth` luôn kiểm chữ ký JWT **và** đọc lại `auth_sessions` cùng `users`; role trong JWT không quyết định quyền cuối cùng.

**Phạm vi từng chốt bảo mật:** `Origin` và Rate Limit chỉ áp dụng tại các route có gắn middleware; ví dụ `/login` có `loginRateLimiter` nhưng không gắn `requireFrontendOrigin`. `ProtectedRoute.jsx` chỉ điều hướng giao diện. RBAC thật nằm ở `requireAuth`/`requireRole` hoặc `requireAdmin` của router Admin. Việc đổi role trong MongoDB có hiệu lực ở request tiếp theo vì middleware đọc lại `users.role`.

**Ba vai trò:** `user` dùng các API tài khoản của chính mình; `moderator` và `admin` qua `requireStaff` có thể xem `GET /api/v1/admin/stats` (trường nhạy cảm của dashboard chỉ trả cho Admin). Chỉ `admin` vượt qua `requireAdmin` để gọi API quản lý `users` và đọc `security_events`. Vai trò lưu ở `users.role`, không lấy từ form hoặc từ role cũ trong JWT.

**Lưu ý luồng quên mật khẩu:** `password-reset-delivery.js` hiện chỉ bắt token vào bộ nhớ trong development/test; không có dịch vụ gửi email production. API `/forgot-password` vẫn trả thông báo chung để không lộ email có tài khoản. `securityLog()` lọc metadata trước khi `server.js` ghi bất đồng bộ vào `security_events`; đây là nhánh ghi riêng, không phải điều kiện để auth thành công.

## Đọc source theo chức năng

| Muốn học | Thứ tự mở file |
| --- | --- |
| Đăng ký, đăng nhập, JWT, refresh | `frontend/src/modules/auth/RegisterPage.jsx`, `LoginPage.jsx` → `frontend/src/context/AuthContext.jsx`, `services/api.js` → `backend-node/src/modules/auth/auth.routes.js` → `auth.mongo.service.js` → `core/middleware/auth.middleware.js` |
| MFA, phiên, mật khẩu | `frontend/src/modules/auth/AccountSecurityPage.jsx`, `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx` → `auth.routes.js` → `auth.mongo.service.js` → `modules/auth/mfa.js`, `password-reset-delivery.js` |
| Role, người dùng, nhật ký | `frontend/src/admin/users/UsersAdminPage.jsx`, `frontend/src/admin/security/SecurityAdminPage.jsx` → `frontend/src/routes/ProtectedRoute.jsx` → `backend-node/src/modules/admin/admin.routes.js`, `admin.system.routes.js` → `core/middleware/auth.middleware.js` → `core/security/security-logger.js`, `server.js` |
| Hồ sơ cá nhân/cộng đồng | `frontend/src/modules/auth/ProfilePage.jsx`, `frontend/src/modules/community/CommunityProfilePage.jsx` → `backend-node/src/modules/profile/avatar.routes.js`, `modules/community/profiles.routes.js` → `users` trong MongoDB; ảnh avatar được tải lên R2 |
| Cấu hình và dữ liệu | `backend-node/src/config/security.config.js` → `core/middleware/origin.middleware.js`, `rate-limit.middleware.js` → `core/database/mongo.js` → các collection ghi trong sơ đồ |

Đường dẫn API trong hàng MFA, phiên và mật khẩu dùng tiền tố `/api/v1/auth`. Sơ đồ mô tả quan hệ source và truy vấn MongoDB, không khẳng định đã chạy kiểm thử runtime.
