# Học source ZFLIX về xác thực phiên và bảo mật tài khoản


## Cách sử dụng tài liệu này

Đọc phần khái niệm trước, sau đó mở UI rồi lần theo request tới route, middleware, service và collection. Mỗi khi gặp một hàm, tự trả lời: ai gọi, nhận gì, kiểm gì, đọc/ghi đâu, trả gì, lỗi nào có thể xảy ra và hiệu quả nào được giữ nếu request bị gửi lại. Bảng tên hàm giúp tìm source; phần giải thích luồng giúp hiểu vì sao có các bước đó.

Ảnh chụp source là working tree nhánh `Du`, HEAD `67e205e`, ngày 08/12/2026, có thay đổi chưa commit. Compose khai báo MongoDB; chưa kiểm cấu hình tiến trình chạy. Ví dụ ID, tài khoản và số tiền là minh họa có ghi rõ, không phải dữ liệu được truy vấn từ DB. Các kịch bản demo là kỳ vọng theo source. Lần biên soạn này không chạy API, test nghiệp vụ, Docker, job nền hoặc ghi database.

Theo hai tài liệu nhiệm vụ đã cung cấp, đây là phạm vi học phần việc và tích hợp của Dư. Một file dùng chung có thể có mã của nhiều thành viên. Không lấy tên file, commit tích hợp hoặc việc đọc được source làm bằng chứng sở hữu toàn bộ module; Hero Banner không thuộc phạm vi nhiệm vụ cá nhân.


## Kiến thức nền về xác thực và trạng thái phiên

**Authentication** trả lời ai đang gọi; **authorization** trả lời người đó được phép làm gì. Đăng nhập đúng mật khẩu chưa làm mọi API mở quyền. Mỗi request cần đi qua middleware và kiểm role hoặc quyền sở hữu riêng của thao tác.

**JWT** có payload chứa ID tài khoản và phiên, có chữ ký HS256 để server phát hiện token bị sửa. Chữ ký không mã hóa nội dung payload và không biến role thành nguồn sự thật mãi mãi. Middleware đọc role/status hiện tại từ users. JWT hết hạn và session hết hạn là hai điều kiện độc lập; chỉ cần một điều kiện không đạt thì request bị chặn.

**Access token** được frontend giữ trong biến module của api.js, gửi bằng Bearer. Reload làm mất biến đó. **Refresh token** là chuỗi ngẫu nhiên browser giữ trong cookie HttpOnly; bootstrap gọi refresh để lấy access token mới. HttpOnly ngăn JavaScript đọc cookie qua API thông thường, không ngăn mọi hành vi độc hại trong trang đã bị chiếm quyền. Secure chỉ bật ở production; SameSite=Lax và Origin guard là các lớp bổ sung tại nơi được gắn.

**Hash và mã hóa khác nhau.** bcrypt băm mật khẩu để so sánh mà không cần khôi phục bản gốc. SHA-256 băm token ngẫu nhiên để DB không giữ bearer secret gốc. Secret TOTP phải được đọc lại để tính mã nên source mã hóa AES-256-GCM, lưu ciphertext, IV và tag; key không nằm cùng trong document user.

**Session server-side** là bản ghi có thể revoke. User logout-all thì JWT ký đúng vẫn bị từ chối vì auth_sessions.revoked_at đã thay đổi. Refresh rotation thay hash cũ bằng hash mới với điều kiện hash cũ còn khớp; token cũ không tự được dùng lại. Idle expiry mặc định 7 ngày và absolute expiry 30 ngày có thể đổi qua env.

**Transaction và cập nhật có điều kiện** giải quyết hai việc. Transaction gom các ghi như đổi password, revoke phiên và lưu notification; filter có status/hash/used_at/updated_at ngăn một kết quả đã thay đổi bị sử dụng lại. Không được suy ra mọi thao tác auth đều nằm trong một transaction, hoặc mọi race đều đã được giải quyết chỉ vì có helper transaction.

## Thứ tự đọc một luồng login hoàn chỉnh

1. Mở LoginPage.handleSubmit để thấy khi nào gửi password và khi nào gửi challenge/code.
2. Mở AuthContext.login/verifyMfa để thấy thời điểm setAccessToken và setUser.
3. Mở auth.routes ở POST login để phân biệt 200, 202, 400, 401 và 429, cùng lúc cookie được đặt.
4. Mở auth.mongo.service.login rồi createSession để đọc điều kiện active, khóa, bcrypt, challenge và document session.
5. Mở apiRequest để thấy token được gửi ở request tiếp theo.
6. Mở loadSessionUser/requireAuth để thấy JWT hợp lệ chưa đủ, rồi mở guard role của endpoint đích.

Sau đó luyện đường refresh và đường revoke. Chỉ học hàm signAccessToken sẽ bỏ sót phần quan trọng nhất của thiết kế này là trạng thái phiên trong database.

## 1. Bản đồ file và mức độ quan trọng

**Rất cao** = cần đọc để giải thích đường đi chính hoặc quyền truy cập; **cao** = cần cho một chức năng cụ thể; **hỗ trợ** = hạ tầng/nhánh phụ cần nhận biết. Đường dẫn là liên kết trực tiếp đến file nguồn.

| File, vị trí và dòng chính | Trách nhiệm trong nhóm chức năng tài khoản liên quan | Mức |
| --- | --- | --- |
| [backend-node/src/modules/auth/auth.routes.js:L16](../../backend-node/src/modules/auth/auth.routes.js#L16) | Chọn service theo `DATA_STORE`; khai báo và kiểm đầu vào cho mọi API `/api/v1/auth` ([L37](../../backend-node/src/modules/auth/auth.routes.js#L37), [L59](../../backend-node/src/modules/auth/auth.routes.js#L59)). | Rất cao |
| [backend-node/src/modules/auth/auth.mongo.service.js:L27](../../backend-node/src/modules/auth/auth.mongo.service.js#L27) | Nghiệp vụ đăng ký, đăng nhập, session, MFA, mật khẩu và các ghi MongoDB; tạo index ([L49](../../backend-node/src/modules/auth/auth.mongo.service.js#L49)). | Rất cao |
| [backend-node/src/core/middleware/auth.middleware.js:L19](../../backend-node/src/core/middleware/auth.middleware.js#L19) | Xác minh JWT **và** đọc session/user hiện tại, gắn `req.user`; kiểm vai trò bằng `requireRole` ([L76](../../backend-node/src/core/middleware/auth.middleware.js#L76), [L121](../../backend-node/src/core/middleware/auth.middleware.js#L121)). | Rất cao |
| [backend-node/src/config/security.config.js:L65](../../backend-node/src/config/security.config.js#L65) | Kiểm secret, origin và khóa MFA; chứa thời hạn, ngưỡng khóa, rate limit ([L10](../../backend-node/src/config/security.config.js#L10), [L91](../../backend-node/src/config/security.config.js#L91)). | Rất cao |
| [backend-node/src/modules/auth/mfa.js:L10](../../backend-node/src/modules/auth/mfa.js#L10) | Tạo TOTP/challenge/recovery code, mã hóa secret AES-256-GCM, xác minh mã ([L17](../../backend-node/src/modules/auth/mfa.js#L17), [L31](../../backend-node/src/modules/auth/mfa.js#L31), [L50](../../backend-node/src/modules/auth/mfa.js#L50)). | Cao |
| [backend-node/src/core/middleware/origin.middleware.js:L5](../../backend-node/src/core/middleware/origin.middleware.js#L5), [rate-limit.middleware.js:L6](../../backend-node/src/core/middleware/rate-limit.middleware.js#L6) | Chặn Origin ngoài danh sách ở route có gắn middleware; giới hạn tần suất từng nhóm API. | Cao |
| [backend-node/src/core/security/security-logger.js:L2](../../backend-node/src/core/security/security-logger.js#L2), [backend-node/src/server.js:L16](../../backend-node/src/server.js#L16) | Lọc metadata an ninh và gửi console; server gắn thêm sink ghi `security_events` Mongo/SQL theo cấu hình. | Cao |
| [backend-node/src/modules/auth/password-reset-delivery.js:L8](../../backend-node/src/modules/auth/password-reset-delivery.js#L8) | Bắt token reset trong bộ nhớ ở development/test; production chưa có bộ gửi email trong file này. | Cao |
| [backend-node/src/modules/auth/auth-cleanup.js:L7](../../backend-node/src/modules/auth/auth-cleanup.js#L7), [backend-node/scripts/cleanup-auth-data.js:L10](../../backend-node/scripts/cleanup-auth-data.js#L10) | Dọn session/reset/challenge/recovery code cũ khi **chạy script**; không thấy server gọi tự động. | Hỗ trợ |
| [backend-node/src/modules/auth/auth.service.js:L31](../../backend-node/src/modules/auth/auth.service.js#L31) | Service MySQL qua `pool` được router chọn khi `DATA_STORE` khác `mongodb`; còn được nối trong code, không phải mã chết. | Hỗ trợ cho cấu hình Mongo |
| [backend-node/src/core/middleware/business-auth.bridge.js:L2](../../backend-node/src/core/middleware/business-auth.bridge.js#L2) | Cầu nối legacy cho route khác; hiện import được `auth.middleware.js`, fallback 503 chỉ xảy ra nếu module thiếu. | Hỗ trợ |
| [backend-node/src/modules/profile/avatar.routes.js:L21](../../backend-node/src/modules/profile/avatar.routes.js#L21) | API cập nhật avatar: kiểm tệp/ảnh, xử lý Sharp, upload R2, cập nhật `users.avatar_url`. | Cao |
| [backend-node/src/modules/admin/admin.routes.js:L21](../../backend-node/src/modules/admin/admin.routes.js#L21), [admin.system.routes.js:L301](../../backend-node/src/modules/admin/admin.system.routes.js#L301) | API Admin liệt kê/đổi role/trạng thái user và xem security events. Đây là điểm liên quan quản lý người dùng ngoài `modules/auth`. | Cao |
| [backend-node/src/modules/community/profiles.routes.js:L35](../../backend-node/src/modules/community/profiles.routes.js#L35) | Hồ sơ **công khai** và sửa `displayName`/`bio` của chính mình; tách khỏi thông tin auth và trang Admin user. | Hỗ trợ |
| [backend-node/src/app.js:L41](../../backend-node/src/app.js#L41), [backend-node/src/core/database/mongo.js:L30](../../backend-node/src/core/database/mongo.js#L30) | Ghép prefix route, parser/CORS/Helmet; lấy collection, cấp ID số và transaction. | Cao |
| [frontend/src/services/api.js:L10](../../frontend/src/services/api.js#L10), [frontend/src/context/AuthContext.jsx:L12](../../frontend/src/context/AuthContext.jsx#L12) | Gọi API, giữ access token trong bộ nhớ, refresh; giữ `user`, login/logout/MFA/avatar/session cho React. | Rất cao |
| [frontend/src/context/auth-context.js:L2](../../frontend/src/context/auth-context.js#L2), [frontend/src/hooks/useAuth.js:L6](../../frontend/src/hooks/useAuth.js#L6) | Tạo React Context và hook đọc context; hook báo lỗi nếu component nằm ngoài `AuthProvider`. | Hỗ trợ |
| [frontend/src/modules/auth/RegisterPage.jsx:L19](../../frontend/src/modules/auth/RegisterPage.jsx#L19), [LoginPage.jsx:L27](../../frontend/src/modules/auth/LoginPage.jsx#L27), [AdminLoginPage.jsx:L25](../../frontend/src/modules/auth/AdminLoginPage.jsx#L25) | Form đăng ký, login thường có bước MFA, và login vào khu staff. | Cao |
| [frontend/src/modules/auth/ForgotPasswordPage.jsx:L14](../../frontend/src/modules/auth/ForgotPasswordPage.jsx#L14), [ResetPasswordPage.jsx:L7](../../frontend/src/modules/auth/ResetPasswordPage.jsx#L7), [AccountSecurityPage.jsx:L133](../../frontend/src/modules/auth/AccountSecurityPage.jsx#L133) | Quên/đặt lại mật khẩu; đổi mật khẩu, bật/tắt MFA, xem/thu hồi phiên. | Cao |
| [frontend/src/modules/auth/ProfilePage.jsx:L7](../../frontend/src/modules/auth/ProfilePage.jsx#L7), [SettingsPage.jsx:L9](../../frontend/src/modules/auth/SettingsPage.jsx#L9) | Xem thông tin cá nhân và tải avatar; Settings ghép hồ sơ và bảo mật trên một trang cuộn. | Cao |
| [frontend/src/admin/users/UsersAdminPage.jsx:L27](../../frontend/src/admin/users/UsersAdminPage.jsx#L27), [frontend/src/admin/security/SecurityAdminPage.jsx:L49](../../frontend/src/admin/security/SecurityAdminPage.jsx#L49) | UI Admin gọi API danh sách user, đổi role/trạng thái và đọc log bảo mật. | Cao |
| [frontend/src/routes/ProtectedRoute.jsx:L6](../../frontend/src/routes/ProtectedRoute.jsx#L6), [route.jsx:L62](../../frontend/src/routes/route.jsx#L62), [frontend/src/main.jsx:L11](../../frontend/src/main.jsx#L11) | Chặn/điều hướng trang theo `user` ở UI, khai báo route và bọc app bằng `AuthProvider`; bảo mật API vẫn phải do backend thực hiện. | Cao |

`core/security/entitlements.js` và `playback-token.js` phục vụ quyền xem phim VIP/HLS, không phải nhóm chức năng tài khoản liên quan đang học; chỉ liên quan gián tiếp vì DTO auth có trạng thái VIP ([auth.mongo.service.js:L8](../../backend-node/src/modules/auth/auth.mongo.service.js#L8), [L27](../../backend-node/src/modules/auth/auth.mongo.service.js#L27)).

## 2. Hàm quan trọng: đầu vào, đầu ra và cách xử lý

### 2.1. Backend MongoDB và middleware

| Hàm (dòng) | Đầu vào → đầu ra | Logic cần nhớ |
| --- | --- | --- |
| [`registerLocalAccount`](../../backend-node/src/modules/auth/auth.mongo.service.js#L97) | `{username,email,password}` → ID số | `ensureAuthIndexes`, `nextNumericId`, bcrypt cost 12, tạo `users` với `role:user`, `status:active`, MFA tắt; unique index quyết định trùng email/username. Route trả 201, không tạo session. |
| [`login`](../../backend-node/src/modules/auth/auth.mongo.service.js#L114) | `email,password,metadata` → `null`, `{denied,...}`, `{mfaRequired,...}` hoặc bộ token/session | Chỉ local account active; kiểm `moderation_locked_until`/`locked_until`; sai mật khẩu tăng bộ đếm và đặt khóa theo ngưỡng; đúng thì xóa đếm. Nếu MFA bật, tạo challenge có hash/thời hạn và **chưa** tạo session. Nếu tắt, `createSession` và cập nhật `last_login`. |
| [`createSession`](../../backend-node/src/modules/auth/auth.mongo.service.js#L79), [`signAccessToken`](../../backend-node/src/modules/auth/auth.mongo.service.js#L34) | `user,metadata,session?` → `{sessionId,accessToken,refreshToken,user}` | UUID cho session, random 48 byte cho refresh token; DB chỉ lưu SHA-256 hash. JWT HS256 chứa `sub`, `sid`, `role` và hạn ngắn; DTO `publicUser` không trả password/MFA secret ([L27](../../backend-node/src/modules/auth/auth.mongo.service.js#L27)). |
| [`refresh`](../../backend-node/src/modules/auth/auth.mongo.service.js#L158) | refresh cookie thô → bộ token mới hoặc `null` | Tra hash, kiểm session chưa thu hồi, TTL idle + absolute và user active/chưa khóa kiểm duyệt. `updateOne` có điều kiện hash cũ để xoay token đúng một lần; cập nhật idle TTL nhưng không vượt absolute TTL. |
| [`loadSessionUser`](../../backend-node/src/core/middleware/auth.middleware.js#L19), [`requireAuth`](../../backend-node/src/core/middleware/auth.middleware.js#L76) | Bearer JWT trong request → `req.auth.sessionId`, `req.user` hoặc 401 | `jwt.verify` với thuật toán cho phép; tra `auth_sessions` còn hạn/chưa revoke và `users` active/chưa khóa kiểm duyệt. Quyền thật lấy từ DB hiện tại, không tin `role` cũ trong JWT. [`optionalAuth`](../../backend-node/src/core/middleware/auth.middleware.js#L102) cho phép khách nếu thiếu/token sai; [`requireRole`](../../backend-node/src/core/middleware/auth.middleware.js#L121) trả 403 nếu vai trò không thuộc danh sách. |
| [`listActiveSessions`](../../backend-node/src/modules/auth/auth.mongo.service.js#L192), [`revokeOwnedSession`](../../backend-node/src/modules/auth/auth.mongo.service.js#L205), [`revokeOtherSessions`](../../backend-node/src/modules/auth/auth.mongo.service.js#L213), [`revokeAllSessions`](../../backend-node/src/modules/auth/auth.mongo.service.js#L186) | user ID, session ID phù hợp → danh sách DTO, trạng thái hoặc số phiên thu hồi | Mọi truy vấn ghi/lấy có `user_id`; revoke một phiên dùng cặp `(id,user_id)` để không đụng phiên người khác. Danh sách không trả hash refresh. |
| [`beginMfaSetup`](../../backend-node/src/modules/auth/auth.mongo.service.js#L256), [`enableMfa`](../../backend-node/src/modules/auth/auth.mongo.service.js#L273) | user ID + mật khẩu hiện tại; sau đó mã TOTP → `{secret,otpauthUrl}`; rồi `{recoveryCodes}`/lỗi | Setup kiểm mật khẩu, tạo secret và lưu dạng mã hóa. Enable xác minh TOTP, tạo 10 recovery code chỉ trả lúc này và lưu hash; revoke mọi session/challenge cũ trong transaction. |
| [`completeMfaChallenge`](../../backend-node/src/modules/auth/auth.mongo.service.js#L295), [`verifyMfaFactor`](../../backend-node/src/modules/auth/auth.mongo.service.js#L236) | challenge token + TOTP/recovery code + metadata → session/token hoặc `null` | Challenge tra bằng hash, kiểm hạn/số lần; TOTP kiểm bước chưa dùng, recovery code đánh dấu đã dùng; claim challenge rồi mới tạo session trong transaction. |
| [`disableMfa`](../../backend-node/src/modules/auth/auth.mongo.service.js#L331), [`regenerateMfaRecoveryCodes`](../../backend-node/src/modules/auth/auth.mongo.service.js#L352) | user ID + mật khẩu + factor/TOTP → boolean hoặc `{recoveryCodes}` | Tắt cần mật khẩu và factor, xóa secret/recovery khả dụng, revoke phiên. Tạo lại mã cần mật khẩu **và TOTP**, thay toàn bộ hash recovery cũ. |
| [`changePassword`](../../backend-node/src/modules/auth/auth.mongo.service.js#L370), [`resetPassword`](../../backend-node/src/modules/auth/auth.mongo.service.js#L415) | user ID + mật khẩu cũ/mới; hoặc reset token + mật khẩu mới → kết quả/lỗi | So bcrypt, không cho mật khẩu mới trùng; ghi hash mới, `password_changed_at`, revoke mọi session và tạo security notification trong transaction; sau commit mới phát socket. Reset token bị claim một lần và vô hiệu token reset còn lại. |
| [`requestPasswordReset`](../../backend-node/src/modules/auth/auth.mongo.service.js#L393) | email → `{userId}` hoặc `null` | Chỉ local active; nếu bộ gửi không khả dụng thì đánh dấu token cũ đã dùng và không tạo token mới. Trong development/test tạo token random, DB lưu hash và hết hạn; gọi delivery bắt token trong bộ nhớ. API luôn trả thông báo chung cho email hợp lệ. |
| [`revokeSession`](../../backend-node/src/modules/auth/auth.mongo.service.js#L443) | `{refreshToken,accessToken}` → `{sessionId}` | Logout tìm theo hash cookie và/hoặc xác minh JWT (cho phép token đã hết hạn) để revoke session; token lỗi vẫn cho logout idempotent. |
| [`refreshCookieOptions`](../../backend-node/src/modules/auth/auth.mongo.service.js#L68) | không có → cấu hình cookie | `HttpOnly`, `SameSite=Lax`, `Secure` khi production, path `/api/v1/auth`, max age theo idle TTL. |
| [`requireFrontendOrigin`](../../backend-node/src/core/middleware/origin.middleware.js#L5), [`authenticationRateLimiter`](../../backend-node/src/core/middleware/rate-limit.middleware.js#L6) | HTTP request → `next()` hoặc 403/429 | So `Origin` với danh sách cấu hình; limiter dùng ngưỡng theo nhóm route. Middleware Origin chỉ có hiệu lực ở route được gắn. |
| [`securityLog`](../../backend-node/src/core/security/security-logger.js#L44) | event + metadata → ghi sink hoặc bỏ qua | Chỉ event trong allowlist; chỉ copy các trường đã chọn, giới hạn độ dài/kiểu; lỗi sink không làm hỏng request auth. Server gắn sink ghi DB bất đồng bộ ([server.js:L17](../../backend-node/src/server.js#L17)). |

`mfa.js` làm rõ thuật toán: [`createTotpEnrollment`](../../backend-node/src/modules/auth/mfa.js#L17) tạo secret 20 byte và URL `otpauth://`; [`encryptTotpSecret`](../../backend-node/src/modules/auth/mfa.js#L31)/[`decryptTotpSecret`](../../backend-node/src/modules/auth/mfa.js#L39) dùng AES-256-GCM với IV 12 byte và auth tag; [`validateTotp`](../../backend-node/src/modules/auth/mfa.js#L50) chấp nhận 6 chữ số, chu kỳ 30 giây, cửa sổ ±1 bước và trả bước thời gian để chống dùng lại; [`hashRecoveryCode`](../../backend-node/src/modules/auth/mfa.js#L72) chuẩn hóa rồi SHA-256. [`cleanupAuthData`](../../backend-node/src/modules/auth/auth-cleanup.js#L7) xóa bản ghi quá thời gian lưu giữ, **không** phải cơ chế vô hiệu hóa token tức thì: route/service đã kiểm `expires_at` và `revoked_at` khi dùng.

**Nhánh SQL vẫn có thể được chọn:** [`auth.service.js`](../../backend-node/src/modules/auth/auth.service.js#L1) dùng `pool.execute` với tham số SQL thay vì `mongoCollection`. Các hàm có cùng hợp đồng cho router: [`registerLocalAccount`](../../backend-node/src/modules/auth/auth.service.js#L31) insert `users`; [`login`](../../backend-node/src/modules/auth/auth.service.js#L99) kiểm tài khoản/mật khẩu, tăng số lần sai và tạo MFA challenge hoặc session; [`refresh`](../../backend-node/src/modules/auth/auth.service.js#L183) xoay refresh hash với `UPDATE` có điều kiện; [`beginMfaSetup`](../../backend-node/src/modules/auth/auth.service.js#L372), [`enableMfa`](../../backend-node/src/modules/auth/auth.service.js#L415), [`completeMfaChallenge`](../../backend-node/src/modules/auth/auth.service.js#L476) xử lý MFA; [`changePassword`](../../backend-node/src/modules/auth/auth.service.js#L678), [`requestPasswordReset`](../../backend-node/src/modules/auth/auth.service.js#L727), [`resetPassword`](../../backend-node/src/modules/auth/auth.service.js#L785) dùng SQL transaction/row lock khi cần. Khác biệt đáng kể: nhánh Mongo tạo security notification trong giao dịch đổi/reset mật khẩu ([auth.mongo.service.js:L383](../../backend-node/src/modules/auth/auth.mongo.service.js#L383), [L433](../../backend-node/src/modules/auth/auth.mongo.service.js#L433)); nhánh SQL `changePassword`/`resetPassword` đang đọc chỉ đổi hash và thu hồi phiên ([auth.service.js:L704](../../backend-node/src/modules/auth/auth.service.js#L704), [L821](../../backend-node/src/modules/auth/auth.service.js#L821)). Vì vậy không suy kết quả notification Mongo cho SQL.

### 2.2. Frontend và quản lý user

| Hàm (dòng) | Đầu vào → đầu ra | Vai trò |
| --- | --- | --- |
| [`apiRequest`](../../frontend/src/services/api.js#L79) | path, fetch options, retry → JSON/`null` hoặc throw error có `status` | Thêm Bearer token trong bộ nhớ, `credentials:include`; gặp 401 thì `refreshSession` một lần và thử lại. `parseResponse` xử lý 204 ([L37](../../frontend/src/services/api.js#L37)). |
| [`refreshSession`](../../frontend/src/services/api.js#L49) | refresh cookie do browser tự gửi → `{accessToken,user}` | Gộp request refresh đồng thời bằng `pendingRefresh`, set token hoặc xóa state khi thất bại. `AuthProvider` gọi lúc khởi tạo ([AuthContext.jsx:L16](../../frontend/src/context/AuthContext.jsx#L16)). |
| [`AuthProvider.login`](../../frontend/src/context/AuthContext.jsx#L52), [`verifyMfa`](../../frontend/src/context/AuthContext.jsx#L64), [`adminLogin`](../../frontend/src/context/AuthContext.jsx#L86) | email/password hoặc challenge/code → user, challenge, forbidden | Login thường chỉ set user khi có session; adminLogin dùng cùng API rồi kiểm role ở UI, từ chối và gọi logout nếu user thường. API bảo vệ cuối cùng vẫn ở backend. |
| [`AuthProvider.updateAvatar`](../../frontend/src/context/AuthContext.jsx#L44), [`ProfilePage.selectFile`](../../frontend/src/modules/auth/ProfilePage.jsx#L15) | `File` → `{avatarUrl}` | FormData gửi `PUT /profile/avatar`, cập nhật avatar trong state; UI kiểm MIME/kích thước trước, server kiểm lại. |
| [`AccountSecurityPage.beginSetup`](../../frontend/src/modules/auth/AccountSecurityPage.jsx#L268), [`confirmSetup`](../../frontend/src/modules/auth/AccountSecurityPage.jsx#L288), [`regenerate`](../../frontend/src/modules/auth/AccountSecurityPage.jsx#L310), [`disable`](../../frontend/src/modules/auth/AccountSecurityPage.jsx#L330) | form mật khẩu/mã → cập nhật UI hoặc báo lỗi | Gọi các route MFA tương ứng; sau enable/disable xóa auth state hoặc hướng đăng nhập lại theo phản hồi server. |
| [`UsersAdminPage.load`](../../frontend/src/admin/users/UsersAdminPage.jsx#L27), [`changeRole`](../../frontend/src/admin/users/UsersAdminPage.jsx#L49), [`toggleStatus`](../../frontend/src/admin/users/UsersAdminPage.jsx#L62) | trang/tìm kiếm/user đích → danh sách hoặc thông báo | UI Admin gọi `/api/v1/admin/users` và `PATCH /:id`; quyền do router backend quyết định. |

## 3. API thực tế: phương thức, quyền, request, response

Prefix auth được ghép ở [app.js:L63](../../backend-node/src/app.js#L63). Trong bảng: **C** = công khai, **ĐN** = cần Bearer hợp lệ (`requireAuth`), **A** = Admin. Các route ghi có `requireFrontendOrigin` được đánh **O**; không gắn **O** nghĩa là route không dùng middleware đó, dù CORS chung vẫn có ở [app.js:L50](../../backend-node/src/app.js#L50). `429` của limiter áp dụng theo nhóm. Response lỗi thường có `{message}`; bảng nêu kết quả chính, còn mã lỗi phụ được xác định trong route tương ứng.

| API và dòng route | Quyền | Request chính → response thành công |
| --- | --- | --- |
| `POST /api/v1/auth/register` ([L59](../../backend-node/src/modules/auth/auth.routes.js#L59)) | C,O | JSON `{username,email,password}` → **201** `{message}`; 400 dữ liệu sai, 409 trùng. |
| `POST /api/v1/auth/login` ([L91](../../backend-node/src/modules/auth/auth.routes.js#L91)) | C | `{email,password}` → **200** `{accessToken,user}` + refresh cookie; nếu MFA bật → **202** `{mfaRequired,challengeToken,expiresInSeconds}`; 401 sai/disabled, 429 khóa/tần suất. |
| `POST /api/v1/auth/mfa/setup` ([L159](../../backend-node/src/modules/auth/auth.routes.js#L159)) | ĐN,O | `{currentPassword}` → **200** `{secret,otpauthUrl}`; 400 sai mật khẩu, 409 đã bật. |
| `GET /api/v1/auth/mfa/status` ([L191](../../backend-node/src/modules/auth/auth.routes.js#L191)) | ĐN | Không body → `{enabled,enabledAt,recoveryCodesRemaining}`. |
| `POST /api/v1/auth/mfa/enable` ([L203](../../backend-node/src/modules/auth/auth.routes.js#L203)) | ĐN,O | `{code}` TOTP → `{message,recoveryCodes}`; thu hồi phiên/cookie, phải login lại. |
| `POST /api/v1/auth/mfa/verify` ([L236](../../backend-node/src/modules/auth/auth.routes.js#L236)) | C,O, cần challenge | `{challengeToken,code}` → `{accessToken,user}` + refresh cookie; 401 nếu challenge/factor sai hoặc hết hạn. |
| `POST /api/v1/auth/mfa/disable` ([L279](../../backend-node/src/modules/auth/auth.routes.js#L279)) | ĐN,O | `{currentPassword,code}` → `{message}` và xóa cookie; code có thể là TOTP hoặc recovery. |
| `POST /api/v1/auth/mfa/recovery-codes/regenerate` ([L318](../../backend-node/src/modules/auth/auth.routes.js#L318)) | ĐN,O | `{currentPassword,code}` với **TOTP** → `{recoveryCodes}`; mã cũ hết hiệu lực. |
| `POST /api/v1/auth/refresh-token` ([L353](../../backend-node/src/modules/auth/auth.routes.js#L353)) | C,O, cần refresh cookie | Không body → `{accessToken,user}` + cookie mới; 401 nếu thiếu/sai/hết hạn. |
| `POST /api/v1/auth/change-password` ([L392](../../backend-node/src/modules/auth/auth.routes.js#L392)) | ĐN,O | `{currentPassword,newPassword}` → `{message}`; revoke toàn bộ session; 400 nếu mật khẩu sai/trùng/không hợp lệ. |
| `POST /api/v1/auth/forgot-password` ([L427](../../backend-node/src/modules/auth/auth.routes.js#L427)) | C | `{email}` → **200** thông báo chung, không tiết lộ email có tài khoản hay không; 400 email sai. |
| `POST /api/v1/auth/reset-password` ([L446](../../backend-node/src/modules/auth/auth.routes.js#L446)) | C, cần reset token | `{token,newPassword}` → `{message}`; 400 token sai/hết hạn hoặc password sai; revoke session. |
| `POST /api/v1/auth/logout` ([L479](../../backend-node/src/modules/auth/auth.routes.js#L479)) | C,O; cookie và/hoặc Bearer nếu có | Không body → **204**; revoke session tìm được, xóa cookie. |
| `GET /api/v1/auth/sessions` ([L499](../../backend-node/src/modules/auth/auth.routes.js#L499)) | ĐN | Không body → `{sessions:[{id,createdAt,lastUsedAt,expiresAt,absoluteExpiresAt,userAgent,ipAddress,current}]}`. |
| `DELETE /api/v1/auth/sessions/:sessionId` ([L510](../../backend-node/src/modules/auth/auth.routes.js#L510)) | ĐN,O | ID phiên → **204**; 404 nếu không phải phiên của mình/không tồn tại; xóa cookie nếu thu hồi phiên hiện tại. |
| `POST /api/v1/auth/logout-others` ([L548](../../backend-node/src/modules/auth/auth.routes.js#L548)) | ĐN,O | Không body → **204**, giữ phiên hiện tại. |
| `POST /api/v1/auth/logout-all` ([L569](../../backend-node/src/modules/auth/auth.routes.js#L569)) | ĐN,O | Không body → **204**, xóa cookie và revoke tất cả. |
| `GET /api/v1/auth/me` ([L591](../../backend-node/src/modules/auth/auth.routes.js#L591)) | ĐN | Không body → `{user:req.user}` từ DB/session, không lấy ID người dùng từ client. |
| `PUT /api/v1/profile/avatar` ([avatar.routes.js:L21](../../backend-node/src/modules/profile/avatar.routes.js#L21)) | ĐN,O, Mongo + R2 | `multipart/form-data`, field `avatar` PNG/JPEG/WebP ≤5 MB → `{avatarUrl}`; 400 tệp sai, 503 thiếu Mongo/R2. Prefix ở [app.js:L77](../../backend-node/src/app.js#L77). |
| `GET /api/v1/admin/users` ([admin.routes.js:L100](../../backend-node/src/modules/admin/admin.routes.js#L100)) | A | Query `page,limit,search` → `{items,page,limit,total,pages}`; projection không chứa password/secret. |
| `PATCH /api/v1/admin/users/:id` ([admin.routes.js:L151](../../backend-node/src/modules/admin/admin.routes.js#L151)) | A | `{role?:user\|moderator\|admin,status?:active\|disabled,reason?}` → user DTO; chặn tự hạ quyền/khóa, đổi status ghi audit Mongo. Route này không gắn `requireFrontendOrigin` riêng. |
| `GET /api/v1/admin/security-events` ([admin.system.routes.js:L301](../../backend-node/src/modules/admin/admin.system.routes.js#L301)) | A | Query `page,limit,event` → `{items,page,limit,total,pages}`. |
| `GET /api/v1/community/users/:id`, `PATCH /api/v1/community/users/me` ([profiles.routes.js:L35](../../backend-node/src/modules/community/profiles.routes.js#L35), [L50](../../backend-node/src/modules/community/profiles.routes.js#L50)) | GET công khai; PATCH ĐN,O | Hồ sơ công khai có thống kê/follow; PATCH chỉ `{displayName?,bio?}` → hồ sơ cập nhật. Khác với `/auth/me` và Admin user. |

**Lưu ý quyền:** đăng nhập bằng tài khoản Admin/Moderator vẫn gọi **cùng** `/auth/login`; `/admin-login` chỉ là UI riêng ([AdminLoginPage.jsx:L25](../../frontend/src/modules/auth/AdminLoginPage.jsx#L25)). Trang này hiện báo người bật MFA sang luồng login thường để hoàn tất MFA, không có form MFA riêng ([L30](../../frontend/src/modules/auth/AdminLoginPage.jsx#L30)).

## 4. Luồng xử lý Frontend → Backend → MongoDB

1. **Đăng ký:** `RegisterPage.submit` kiểm nhập lại mật khẩu và giới hạn 72 byte ([RegisterPage.jsx:L19](../../frontend/src/modules/auth/RegisterPage.jsx#L19)); `apiRequest` gửi JSON → route chuẩn hóa email, validate username/email/password, Origin + limiter ([auth.routes.js:L43](../../backend-node/src/modules/auth/auth.routes.js#L43), [L59](../../backend-node/src/modules/auth/auth.routes.js#L59)) → service tạo ID, bcrypt hash, insert `users` ([auth.mongo.service.js:L97](../../backend-node/src/modules/auth/auth.mongo.service.js#L97)) → 201; UI chuyển `/login`, chưa có phiên.
2. **Đăng nhập và xem hồ sơ:** `LoginPage.handleSubmit` gọi `AuthContext.login` ([LoginPage.jsx:L27](../../frontend/src/modules/auth/LoginPage.jsx#L27), [AuthContext.jsx:L52](../../frontend/src/context/AuthContext.jsx#L52)) → route/service tra `users`, kiểm password/trạng thái/khóa → nếu không MFA thì ghi `auth_sessions`, cấp JWT + cookie; `AuthContext` giữ `user` và access token trong bộ nhớ → `ProfilePage` đọc user. `GET /auth/me` yêu cầu Bearer, `requireAuth` tra lại session/user DB ([auth.middleware.js:L19](../../backend-node/src/core/middleware/auth.middleware.js#L19)).
3. **Đăng nhập có MFA:** password đúng → service ghi `auth_mfa_challenges` với token hash, trả 202; UI giữ challenge tạm ([LoginPage.jsx:L32](../../frontend/src/modules/auth/LoginPage.jsx#L32)) → `POST /mfa/verify` với TOTP hoặc recovery → service kiểm factor, đánh dấu challenge/mã đã dùng và tạo `auth_sessions` trong transaction ([auth.mongo.service.js:L295](../../backend-node/src/modules/auth/auth.mongo.service.js#L295)) → JWT/cookie/user. Trước bước verify chưa có session.
4. **Khôi phục phiên:** khi tải app, `AuthProvider` gọi refresh ([AuthContext.jsx:L16](../../frontend/src/context/AuthContext.jsx#L16)); browser gửi refresh cookie → route kiểm Origin + limiter → service tra hash trong `auth_sessions`, xoay hash có điều kiện ([auth.mongo.service.js:L158](../../backend-node/src/modules/auth/auth.mongo.service.js#L158)) → JWT mới/user. `apiRequest` cũng refresh một lần sau 401 ([api.js:L100](../../frontend/src/services/api.js#L100)).
5. **Quản lý phiên:** `AccountSecurityPage` tải danh sách qua context ([AccountSecurityPage.jsx:L164](../../frontend/src/modules/auth/AccountSecurityPage.jsx#L164)); service chỉ tìm `user_id` hiện tại ([auth.mongo.service.js:L192](../../backend-node/src/modules/auth/auth.mongo.service.js#L192)); xóa một/phiên khác/toàn bộ đánh dấu `revoked_at`. Request sau bị `requireAuth` từ chối dù JWT cũ còn hạn.
6. **Đổi và đặt lại mật khẩu:** trang Security gửi mật khẩu cũ/mới ([AccountSecurityPage.jsx:L80](../../frontend/src/modules/auth/AccountSecurityPage.jsx#L80)); service đổi hash, revoke session và ghi security notification cùng transaction ([auth.mongo.service.js:L370](../../backend-node/src/modules/auth/auth.mongo.service.js#L370)). Luồng quên mật khẩu dùng `ForgotPasswordPage` → reset token hash trong `password_reset_tokens` nếu delivery dev/test có sẵn → `ResetPasswordPage` đọc token từ URL rồi xóa token khỏi URL hiển thị ([ResetPasswordPage.jsx:L9](../../frontend/src/modules/auth/ResetPasswordPage.jsx#L9)) → `/reset-password` claim token một lần, đổi hash và revoke session ([auth.mongo.service.js:L415](../../backend-node/src/modules/auth/auth.mongo.service.js#L415)). Production hiện không phát token mới vì thiếu delivery ([password-reset-delivery.js:L8](../../backend-node/src/modules/auth/password-reset-delivery.js#L8)).
7. **MFA và avatar:** `AccountSecurityPage` gọi setup → hiển thị QR/secret để nhập app TOTP → enable → nhận recovery codes một lần, session cũ bị revoke ([AccountSecurityPage.jsx:L268](../../frontend/src/modules/auth/AccountSecurityPage.jsx#L268), [auth.mongo.service.js:L273](../../backend-node/src/modules/auth/auth.mongo.service.js#L273)). `ProfilePage` chọn ảnh → `AuthContext.updateAvatar` gửi FormData → route kiểm session/Origin/file, Sharp và R2 → cập nhật `users.avatar_url`, trả URL để React cập nhật ([avatar.routes.js:L21](../../backend-node/src/modules/profile/avatar.routes.js#L21)).
8. **Admin quản lý user:** `UsersAdminPage` gọi GET/PATCH → `adminRouter.use(requireAuth)` rồi `requireAdmin` ([admin.routes.js:L21](../../backend-node/src/modules/admin/admin.routes.js#L21), [L100](../../backend-node/src/modules/admin/admin.routes.js#L100)) → Mongo `users` projection hoặc transaction cập nhật role/status; status đổi còn ghi `moderation_audit` ([L172](../../backend-node/src/modules/admin/admin.routes.js#L172)). `requireAuth` ở request sau đọc role/status mới từ DB, nên thay quyền/vô hiệu tài khoản có hiệu lực server-side.

### 4.1 Sơ đồ đăng nhập và hoàn tất MFA

```mermaid
sequenceDiagram
  participant UI as LoginPage và AuthContext
  participant API as auth.routes
  participant S as auth.mongo.service
  participant DB as MongoDB
  UI->>API: POST login với email password
  API->>S: login
  S->>DB: Đọc user và kiểm khóa trạng thái
  S->>S: bcrypt.compare
  alt MFA chưa bật
    S->>DB: Tạo auth_sessions
    API-->>UI: 200 JWT user và refresh cookie
  else MFA đã bật
    S->>DB: Tạo challenge lưu hash và hạn
    API-->>UI: 202 challengeToken chưa tạo phiên
    UI->>API: POST mfa verify với challenge và code
    API->>S: completeMfaChallenge
    S->>DB: Transaction kiểm factor claim challenge tạo session
    API-->>UI: 200 JWT user và refresh cookie
  end
  UI->>API: GET me với Bearer JWT
  API->>DB: Middleware kiểm session và user hiện tại
  API-->>UI: req.user hoặc 401
```

### 4.2 Sơ đồ khôi phục và thu hồi phiên

```mermaid
flowchart TD
  A[Reload hoặc request nhận 401] --> B[refreshSession gửi cookie]
  B --> C[Origin và refresh limiter]
  C --> D[Tra hash token và kiểm phiên user]
  D --> E[Xoay hash có điều kiện và cấp JWT mới]
  E --> F[Frontend dùng token trong bộ nhớ]
  G[Logout all hoặc đổi mật khẩu] --> H[Đặt revoked_at trong DB]
  H --> I[Request protected sau đó bị từ chối]
  D --> J[Từ chối nếu sai hết hạn hoặc bị revoke]
```

## 5. MongoDB: collection, trường và index thấy trong code

Đây là **các trường được tạo/đọc trong source**, không phải khẳng định schema production đầy đủ. `nextNumericId` dùng `_id_counters` để cấp ID cho một số collection ([mongo.js:L54](../../backend-node/src/core/database/mongo.js#L54)). Các index dưới đây do `ensureAuthIndexes` tạo theo code khi register/login gọi ([auth.mongo.service.js:L49](../../backend-node/src/modules/auth/auth.mongo.service.js#L49)); không khẳng định đã tồn tại ở mọi DB đang chạy.

| Collection | Trường có căn cứ | Index auth tạo / ghi chú |
| --- | --- | --- |
| `users` | `id,_id,username,email,password,avatar_url,role,provider,status,disabled_at,failed_login_attempts,locked_until,moderation_locked_until,mfa_enabled,mfa_secret_ciphertext,mfa_secret_iv,mfa_secret_tag,mfa_enabled_at,mfa_last_used_step,password_changed_at,last_login,created_at,updated_at` ([register:L101](../../backend-node/src/modules/auth/auth.mongo.service.js#L101), [login:L114](../../backend-node/src/modules/auth/auth.mongo.service.js#L114), [middleware:L31](../../backend-node/src/core/middleware/auth.middleware.js#L31)). | Unique `{email:1}`, `{username:1}` ([L54](../../backend-node/src/modules/auth/auth.mongo.service.js#L54)); `moderation_locked_until` do luồng kiểm duyệt/admin đặt, không được tạo trong register. |
| `auth_sessions` | `_id,id,user_id,refresh_token_hash,user_agent,ip_address,expires_at,absolute_expires_at,last_used_at,revoked_at,created_at` ([createSession:L79](../../backend-node/src/modules/auth/auth.mongo.service.js#L79)). | Unique `{refresh_token_hash:1}`; `{user_id:1,revoked_at:1}` ([L56](../../backend-node/src/modules/auth/auth.mongo.service.js#L56)). Không có TTL index được tạo trong `ensureAuthIndexes`; cleanup là script riêng. |
| `auth_mfa_challenges` | `_id,id,user_id,token_hash,attempts,max_attempts,expires_at,used_at,created_at` ([login:L140](../../backend-node/src/modules/auth/auth.mongo.service.js#L140)). | Unique `{token_hash:1}` ([L58](../../backend-node/src/modules/auth/auth.mongo.service.js#L58)). |
| `auth_mfa_recovery_codes` | `_id,id,user_id,code_hash,created_at,used_at` ([enableMfa:L280](../../backend-node/src/modules/auth/auth.mongo.service.js#L280)). | Unique `{code_hash:1}` ([L59](../../backend-node/src/modules/auth/auth.mongo.service.js#L59)). Chỉ hash lưu DB; mã gốc trả cho user khi tạo. |
| `password_reset_tokens` | `_id,id,user_id,token_hash,created_at,expires_at,used_at` ([requestPasswordReset:L401](../../backend-node/src/modules/auth/auth.mongo.service.js#L401)). | Unique `{token_hash:1}` ([L60](../../backend-node/src/modules/auth/auth.mongo.service.js#L60)). |
| `security_events` | `_id,id,event,user_id,session_id,ip,user_agent,reason,factor,created_at` ([server.js:L17](../../backend-node/src/server.js#L17)). | Sink server ghi bất đồng bộ; không thấy tạo index cho collection này trong các file auth/security đã đọc. Trang Admin đọc theo `event` và `created_at` ([admin.system.routes.js:L301](../../backend-node/src/modules/admin/admin.system.routes.js#L301)). |
| `moderation_audit` | `actorId,targetType,targetId,action,source,reason,createdAt` khi Admin đổi status user ([admin.routes.js:L185](../../backend-node/src/modules/admin/admin.routes.js#L185)). | Thuộc điểm nối quản trị; không phải bản ghi auth session. |
| `notifications` | Security notification sau đổi/reset password, gắn `recipientId`, loại `security`, đích `/settings?tab=security` ([auth.mongo.service.js:L383](../../backend-node/src/modules/auth/auth.mongo.service.js#L383), [L433](../../backend-node/src/modules/auth/auth.mongo.service.js#L433)). | Service notification quản lý schema/index riêng; không trình bày toàn bộ module thông báo trong phạm vi này. |

## 6. Kỹ thuật bảo mật đang thực sự triển khai

1. **Mật khẩu:** route yêu cầu 8–128 ký tự và tránh bcrypt cắt phần quá 72 byte qua `bcrypt.truncates`; service băm bcrypt cost 12, login so bằng `bcrypt.compare` ([auth.routes.js:L47](../../backend-node/src/modules/auth/auth.routes.js#L47), [auth.mongo.service.js:L17](../../backend-node/src/modules/auth/auth.mongo.service.js#L17), [L124](../../backend-node/src/modules/auth/auth.mongo.service.js#L124)). UI cũng kiểm 72 byte nhưng backend mới là chốt bắt buộc.
2. **JWT + session DB:** JWT HS256 hạn mặc định 15 phút có `sid/sub`; mỗi request bảo vệ tra session chưa revoke/chưa hết hạn và user active từ DB. Do đó đổi role, khóa user hoặc logout có hiệu lực không cần đợi JWT tự hết hạn ([auth.mongo.service.js:L34](../../backend-node/src/modules/auth/auth.mongo.service.js#L34), [auth.middleware.js:L19](../../backend-node/src/core/middleware/auth.middleware.js#L19)).
3. **Refresh rotation và cookie:** token random chỉ xuất hiện ở cookie `HttpOnly`, DB lưu hash; refresh dùng điều kiện hash cũ để ngăn hai lần xoay cùng token. Cookie `SameSite=Lax`, `Secure` khi production, path hẹp; có idle TTL mặc định 7 ngày và absolute TTL 30 ngày ([auth.mongo.service.js:L19](../../backend-node/src/modules/auth/auth.mongo.service.js#L19), [L68](../../backend-node/src/modules/auth/auth.mongo.service.js#L68), [L158](../../backend-node/src/modules/auth/auth.mongo.service.js#L158), [security.config.js:L95](../../backend-node/src/config/security.config.js#L95)).
4. **Rate limit và khóa sau đăng nhập sai:** limiter mặc định login 10/15 phút, register 5/15 phút; account lock mặc định 5 lần sai và khóa 5 phút, truy vấn Mongo cập nhật bộ đếm theo pipeline ([security.config.js:L71](../../backend-node/src/config/security.config.js#L71), [L91](../../backend-node/src/config/security.config.js#L91), [auth.mongo.service.js:L124](../../backend-node/src/modules/auth/auth.mongo.service.js#L124)). Limiter ở ứng dụng và khóa trong user là hai cơ chế khác nhau.
5. **Origin/CORS:** `requireFrontendOrigin` từ chối nếu header Origin vắng hoặc ngoài danh sách **ở các route có gắn** (ví dụ register, refresh, MFA, đổi mật khẩu, logout). `/login`, `/forgot-password`, `/reset-password` không gắn middleware này; vẫn có CORS chung. Origin không thay thế Bearer/role và không phải bằng chứng chống mọi loại client ngoài browser ([origin.middleware.js:L5](../../backend-node/src/core/middleware/origin.middleware.js#L5), [auth.routes.js:L59](../../backend-node/src/modules/auth/auth.routes.js#L59), [L91](../../backend-node/src/modules/auth/auth.routes.js#L91), [app.js:L50](../../backend-node/src/app.js#L50)).
6. **MFA TOTP/recovery:** secret mã hóa AES-256-GCM, key production bắt buộc là base64 32 byte; challenge token lưu hash, hết hạn mặc định 5 phút và tối đa 5 lần thử; TOTP có chống dùng lại theo `mfa_last_used_step`; recovery code lưu hash và đánh dấu dùng một lần ([security.config.js:L46](../../backend-node/src/config/security.config.js#L46), [L120](../../backend-node/src/config/security.config.js#L120), [mfa.js:L31](../../backend-node/src/modules/auth/mfa.js#L31), [auth.mongo.service.js:L225](../../backend-node/src/modules/auth/auth.mongo.service.js#L225), [L295](../../backend-node/src/modules/auth/auth.mongo.service.js#L295)).
7. **Reset password:** token random chỉ lưu hash, có hạn mặc định 30 phút, dùng một lần; route trả thông báo chung để giảm lộ sự tồn tại email. Nhưng source **chưa có email delivery production**: nếu delivery không sẵn, service không tạo token mới. Demo reset nên dùng môi trường dev/test được kiểm soát, không nói production đã gửi email ([auth.routes.js:L427](../../backend-node/src/modules/auth/auth.routes.js#L427), [auth.mongo.service.js:L393](../../backend-node/src/modules/auth/auth.mongo.service.js#L393), [password-reset-delivery.js:L8](../../backend-node/src/modules/auth/password-reset-delivery.js#L8)).
8. **Audit có lọc dữ liệu:** `securityLog` chỉ chấp nhận event/metadata cho phép, không ghi password, JWT, cookie, mã MFA; server ghi thêm `security_events` và bỏ qua lỗi ghi để không làm fail auth. Không thể khẳng định mọi event đã lưu DB nếu sink ghi lỗi; console vẫn là sink chính ([security-logger.js:L2](../../backend-node/src/core/security/security-logger.js#L2), [L44](../../backend-node/src/core/security/security-logger.js#L44), [server.js:L17](../../backend-node/src/server.js#L17)).
9. **Bảo vệ ảnh đại diện:** Multer tối đa 5 MB/một file, kiểm MIME **và** magic bytes, Sharp giới hạn 16 triệu pixel và chuyển WebP trước R2; cập nhật DB theo `req.user.id`. Thiếu Mongo/R2 trả 503 ([avatar.routes.js:L17](../../backend-node/src/modules/profile/avatar.routes.js#L17), [L28](../../backend-node/src/modules/profile/avatar.routes.js#L28), [L38](../../backend-node/src/modules/profile/avatar.routes.js#L38)).
10. **HTTP và dữ liệu trả về:** `helmet` được bật nhưng CSP/COEP/CORP bị tắt để tương thích streaming; không tuyên bố các header đó đang bảo vệ app. DTO auth/admin projection không trả password hoặc secret MFA ([app.js:L41](../../backend-node/src/app.js#L41), [auth.mongo.service.js:L27](../../backend-node/src/modules/auth/auth.mongo.service.js#L27), [admin.routes.js:L111](../../backend-node/src/modules/admin/admin.routes.js#L111)).

## 7. Phân quyền User, Moderator, Admin

`role` nằm trong `users`, mặc định `user` khi đăng ký ([auth.mongo.service.js:L101](../../backend-node/src/modules/auth/auth.mongo.service.js#L101)). `requireAuth` đọc role hiện tại từ DB rồi `requireRole`/middleware từng route xét quyền ([auth.middleware.js:L31](../../backend-node/src/core/middleware/auth.middleware.js#L31), [L121](../../backend-node/src/core/middleware/auth.middleware.js#L121)). Đây là ma trận **cho phạm vi người dùng và bảo mật**, không phải danh sách mọi quyền trong toàn ZFLIX.

| Hành động | User | Moderator | Admin | Bằng chứng |
| --- | --- | --- | --- | --- |
| Đăng ký/login; tự xem `/auth/me`, đổi mật khẩu, MFA, quản lý phiên/avatar | Có, theo chính tài khoản | Có, theo chính tài khoản | Có, theo chính tài khoản | [auth.routes.js:L59](../../backend-node/src/modules/auth/auth.routes.js#L59), [L392](../../backend-node/src/modules/auth/auth.routes.js#L392), [L499](../../backend-node/src/modules/auth/auth.routes.js#L499), [avatar.routes.js:L21](../../backend-node/src/modules/profile/avatar.routes.js#L21) |
| Vào khu admin UI | Không | Có ở các trang staff được mở | Có | [route.jsx:L103](../../frontend/src/routes/route.jsx#L103), [L126](../../frontend/src/routes/route.jsx#L126) |
| Xem/sửa role hoặc trạng thái tài khoản khác | Không | Không | Có | [admin.routes.js:L100](../../backend-node/src/modules/admin/admin.routes.js#L100), [L151](../../backend-node/src/modules/admin/admin.routes.js#L151) |
| Đọc `security_events` | Không | Không | Có | [admin.system.routes.js:L301](../../backend-node/src/modules/admin/admin.system.routes.js#L301) |
| Xử lý báo cáo nội dung | Không | Có theo route staff | Có | [moderation.routes.js:L14](../../backend-node/src/modules/community/moderation.routes.js#L14), [L44](../../backend-node/src/modules/community/moderation.routes.js#L44) |
| Xét duyệt đơn VIP thủ công | Không | Có | Có | [vip-payment.routes.js:L13](../../backend-node/src/modules/payments/vip-payment.routes.js#L13), [L30](../../backend-node/src/modules/payments/vip-payment.routes.js#L30) |
| Cấu hình/điều chỉnh điểm, xét thưởng tháng, đổi định nghĩa nhiệm vụ | Không | Không | Có | [points.routes.js:L16](../../backend-node/src/modules/community/points.routes.js#L16), [quests.routes.js:L35](../../backend-node/src/modules/community/quests.routes.js#L35) |

`ProtectedRoute` chỉ điều hướng UI ([ProtectedRoute.jsx:L6](../../frontend/src/routes/ProtectedRoute.jsx#L6)); gọi thẳng API bằng HTTP vẫn đi qua backend. `AdminLoginPage` và `AuthContext.adminLogin` còn kiểm role để tránh giữ session UI sai ([AdminLoginPage.jsx:L25](../../frontend/src/modules/auth/AdminLoginPage.jsx#L25), [AuthContext.jsx:L86](../../frontend/src/context/AuthContext.jsx#L86)). Admin không thể tự hạ role hoặc tự disable qua `PATCH /admin/users/:id` ([admin.routes.js:L167](../../backend-node/src/modules/admin/admin.routes.js#L167)).

## 8. Câu hỏi bảo vệ và câu trả lời dựa trên code

1. **Đăng ký xong đã đăng nhập chưa?** Chưa. `registerLocalAccount` chỉ insert `users`, route trả 201 message; `RegisterPage` chuyển `/login` ([auth.mongo.service.js:L97](../../backend-node/src/modules/auth/auth.mongo.service.js#L97), [auth.routes.js:L74](../../backend-node/src/modules/auth/auth.routes.js#L74), [RegisterPage.jsx:L32](../../frontend/src/modules/auth/RegisterPage.jsx#L32)).
2. **JWT hợp lệ có đủ để truy cập không?** Không. `requireAuth` còn tra session chưa thu hồi/còn hạn và user active/chưa khóa trong DB ([auth.middleware.js:L19](../../backend-node/src/core/middleware/auth.middleware.js#L19)).
3. **Đổi role của user thì JWT cũ có giữ quyền Admin không?** Middleware lấy `user.role` mới từ DB; JWT `role` không được dùng để gán `req.user.role` ([auth.middleware.js:L31](../../backend-node/src/core/middleware/auth.middleware.js#L31)).
4. **Refresh token lưu ở đâu và chống dùng lại thế nào?** Browser giữ cookie HttpOnly; DB lưu SHA-256 hash. `refresh` cập nhật theo hash cũ có điều kiện và thay bằng hash mới ([auth.mongo.service.js:L68](../../backend-node/src/modules/auth/auth.mongo.service.js#L68), [L158](../../backend-node/src/modules/auth/auth.mongo.service.js#L158)).
5. **Sai mật khẩu nhiều lần thì sao?** `failed_login_attempts` tăng; đạt ngưỡng thì `locked_until` đặt trong tương lai, route trả 429 khi locked. Còn có limiter theo IP/request ở route ([auth.mongo.service.js:L121](../../backend-node/src/modules/auth/auth.mongo.service.js#L121), [auth.routes.js:L91](../../backend-node/src/modules/auth/auth.routes.js#L91)).
6. **Bật MFA có tạo phiên ngay không?** Setup chỉ lưu secret mã hóa; enable xác minh TOTP và thu hồi các phiên. Lần login sau password đúng chỉ nhận challenge, verify MFA mới tạo session ([auth.mongo.service.js:L256](../../backend-node/src/modules/auth/auth.mongo.service.js#L256), [L273](../../backend-node/src/modules/auth/auth.mongo.service.js#L273), [L295](../../backend-node/src/modules/auth/auth.mongo.service.js#L295)).
7. **Recovery code có thể dùng nhiều lần không?** Không. DB giữ hash, `verifyMfaFactor` chỉ nhận `used_at:null` rồi đánh dấu đã dùng ([auth.mongo.service.js:L236](../../backend-node/src/modules/auth/auth.mongo.service.js#L236)).
8. **Người dùng có thể thu hồi phiên của người khác bằng ID không?** Không: `revokeOwnedSession` lọc cả `id` và `user_id` từ phiên đang xác thực ([auth.mongo.service.js:L205](../../backend-node/src/modules/auth/auth.mongo.service.js#L205)).
9. **Quên mật khẩu ở production đã gửi email thật chưa?** Chưa thấy provider production trong code; `passwordResetDeliveryAvailable` chỉ true ở development/test, service không phát token mới khi false ([password-reset-delivery.js:L8](../../backend-node/src/modules/auth/password-reset-delivery.js#L8), [auth.mongo.service.js:L393](../../backend-node/src/modules/auth/auth.mongo.service.js#L393)).
10. **Moderator có quản lý user hoặc xem security log không?** Không; hai route đều gắn `requireAdmin`. Moderator được xử lý nội dung/VIP ở các route riêng ([admin.routes.js:L100](../../backend-node/src/modules/admin/admin.routes.js#L100), [admin.system.routes.js:L301](../../backend-node/src/modules/admin/admin.system.routes.js#L301)).
11. **Ẩn nút Admin trên React có bảo vệ API không?** Không. `ProtectedRoute` chỉ UX; backend `requireAuth` và `requireAdmin` trả 401/403 cho request trực tiếp ([ProtectedRoute.jsx:L6](../../frontend/src/routes/ProtectedRoute.jsx#L6), [admin.routes.js:L21](../../backend-node/src/modules/admin/admin.routes.js#L21)).
12. **Security log có lưu toàn bộ vào Mongo bảo đảm không?** Không khẳng định được: `securityLog` dùng console sink; `server.js` gắn DB sink bất đồng bộ và `.catch(() => {})`, vì vậy lỗi ghi không chặn auth nhưng cũng có thể làm thiếu sự kiện DB ([security-logger.js:L32](../../backend-node/src/core/security/security-logger.js#L32), [server.js:L17](../../backend-node/src/server.js#L17)).

## 9. Kịch bản demo và kiểm chứng bảo mật

Các bước dưới đây là **kịch bản đề xuất từ route/UI**, chưa được thực thi trong lần viết tài liệu. Chỉ dùng tài khoản và database thử nghiệm đã xác nhận tên DB; không nhập mật khẩu/token thật vào ảnh chụp hoặc báo cáo. Kiểm chứng response bằng Network tab/HTTP client, nội dung collection bằng dữ liệu test, rồi dọn fixture theo quy trình test. Với `requireFrontendOrigin`, gửi Origin hợp lệ của môi trường; một request cố tình thiếu/sai Origin dùng để quan sát 403.

| Chức năng | Bước demo | Điều cần xác nhận |
| --- | --- | --- |
| Đăng ký/quản lý user | Mở `/register`, tạo user test; đăng nhập, mở `/settings`; Admin mở `/admin/community-hub/users` và tìm user. | Register 201 rồi phải login; `users.password` là hash, role mặc định `user`; Admin list không trả password ([auth.mongo.service.js:L101](../../backend-node/src/modules/auth/auth.mongo.service.js#L101), [admin.routes.js:L111](../../backend-node/src/modules/admin/admin.routes.js#L111)). |
| Kiểm trùng/validate | Đăng ký lại email/username; thử username sai và password quá 72 byte UTF-8. | 409 cho trùng, 400 cho đầu vào sai; unique index là lớp chặn cuối ([auth.routes.js:L59](../../backend-node/src/modules/auth/auth.routes.js#L59), [auth.mongo.service.js:L54](../../backend-node/src/modules/auth/auth.mongo.service.js#L54)). |
| Đăng nhập/khóa | Login sai nhiều lần trên **user test**; sau đó thử đúng trước/sau thời hạn khóa. | Lỗi 401/429 theo nhánh route, `failed_login_attempts`/`locked_until` thay đổi; limiter có thể trả 429 trước ngưỡng tài khoản ([auth.mongo.service.js:L114](../../backend-node/src/modules/auth/auth.mongo.service.js#L114)). |
| Session và quyền | Login ở hai trình duyệt test, mở danh sách phiên; thu hồi một phiên; dùng JWT cũ gọi `/auth/me`. | Chỉ thấy phiên của mình; phiên bị thu hồi nhận 401, phiên kia còn dùng được; logout-all thu hồi cả hai ([auth.mongo.service.js:L192](../../backend-node/src/modules/auth/auth.mongo.service.js#L192), [auth.middleware.js:L23](../../backend-node/src/core/middleware/auth.middleware.js#L23)). |
| MFA | Ở Settings bật MFA bằng app TOTP test, lưu recovery codes; logout/login lại; thử mã sai rồi đúng, dùng một recovery code hai lần. | Login password trả 202, chưa có cookie phiên; verify đúng mới 200; mã recovery đã dùng không thể dùng lại ([auth.routes.js:L137](../../backend-node/src/modules/auth/auth.routes.js#L137), [auth.mongo.service.js:L295](../../backend-node/src/modules/auth/auth.mongo.service.js#L295)). |
| Đổi mật khẩu | Trong Settings đổi mật khẩu test, dùng JWT cũ gọi `/auth/me`, login lại bằng mật khẩu mới. | Session cũ 401; mật khẩu cũ sai, mới đúng; security notification/log theo code ([auth.mongo.service.js:L370](../../backend-node/src/modules/auth/auth.mongo.service.js#L370)). |
| Reset password | Ở **development/test** gọi forgot-password, lấy token qua helper thử nghiệm, đặt lại một lần rồi thử token lần hai. | API forgot trả thông báo chung; token dùng lại bị 400. Không trình diễn là email production đang hoạt động ([password-reset-delivery.js:L24](../../backend-node/src/modules/auth/password-reset-delivery.js#L24), [auth.mongo.service.js:L415](../../backend-node/src/modules/auth/auth.mongo.service.js#L415)). |
| Avatar | Chọn PNG/JPEG/WebP test ≤5 MB và một file giả mạo MIME; chỉ làm khi R2 test đã cấu hình. | File hợp lệ trả `avatarUrl`, file sai 400; thiếu R2 503 là giới hạn cấu hình chứ không phải upload đạt ([avatar.routes.js:L21](../../backend-node/src/modules/profile/avatar.routes.js#L21)). |
| Phân quyền | Dùng User/Moderator/Admin test gọi trực tiếp `GET /admin/users`, `PATCH /admin/users/:id`, `GET /admin/security-events`; thử Admin tự disable. | User/Moderator 403, Admin có quyền; tự disable/hạ quyền bị 400; đổi role có hiệu lực trên request kế tiếp ([admin.routes.js:L24](../../backend-node/src/modules/admin/admin.routes.js#L24), [L167](../../backend-node/src/modules/admin/admin.routes.js#L167)). |
| Origin và audit | Gọi route có Origin guard với Origin sai; xem security events bằng Admin sau login sai/thành công. | Origin sai 403 ở route được bảo vệ; log có thể xuất hiện ở console/DB nhưng DB sink không bảo đảm khi ghi lỗi ([origin.middleware.js:L5](../../backend-node/src/core/middleware/origin.middleware.js#L5), [server.js:L17](../../backend-node/src/server.js#L17)). |

## 10. Code đang dùng, nhánh cũ và giới hạn cần nói đúng

- **Đang nối vào app:** `authRouter`/`avatarRouter` trong `app.js`; `AuthProvider` bọc `RouterProvider`; các trang login, register, settings, admin user/security có route React ([app.js:L63](../../backend-node/src/app.js#L63), [L77](../../backend-node/src/app.js#L77), [main.jsx:L11](../../frontend/src/main.jsx#L11), [route.jsx:L83](../../frontend/src/routes/route.jsx#L83)).
- **MongoDB là nhánh Compose hiện cấu hình:** `auth.routes.js` chọn `auth.mongo.service.js` khi `DATA_STORE=mongodb`; `auth.service.js` MySQL qua `pool` vẫn được chọn ở cấu hình khác, không thể gọi là xóa bỏ hoặc không bao giờ được gọi ([auth.routes.js:L16](../../backend-node/src/modules/auth/auth.routes.js#L16), [L37](../../backend-node/src/modules/auth/auth.routes.js#L37), [docker-compose.yml:L29](../../docker-compose.yml#L29)). `auth.middleware.js` cũng phân nhánh Mongo/SQL ([L23](../../backend-node/src/core/middleware/auth.middleware.js#L23), [L42](../../backend-node/src/core/middleware/auth.middleware.js#L42)).
- **Cầu nối legacy còn import thật:** `business-auth.bridge.js` đang được discovery, streaming, community/watch-party import; fallback 503 chỉ dành cho trường hợp không tìm thấy module auth, còn ở checkout hiện tại file auth tồn tại ([business-auth.bridge.js:L4](../../backend-node/src/core/middleware/business-auth.bridge.js#L4)).
- **Cleanup không chạy tự động từ server trong source đã đọc:** `cleanupAuthData` được script `npm run cleanup:auth` gọi; các route vẫn kiểm hạn ngay khi dùng token, nên việc chưa chạy cleanup không làm token hết hạn trở lại hợp lệ ([auth-cleanup.js:L7](../../backend-node/src/modules/auth/auth-cleanup.js#L7), [backend-node/package.json:L12](../../backend-node/package.json#L12)).
- **Reset production chưa hoàn chỉnh:** delivery chỉ bắt token trong bộ nhớ dev/test; `requestPasswordReset` không tạo token mới khi không có delivery. Giao diện hiển thị thông báo chung, không phải bằng chứng email thật đã gửi ([password-reset-delivery.js:L8](../../backend-node/src/modules/auth/password-reset-delivery.js#L8), [auth.mongo.service.js:L397](../../backend-node/src/modules/auth/auth.mongo.service.js#L397)).
- **`x-user-id` là helper cũ cho Watch Party, không phải danh tính auth:** `apiRequest` vẫn thêm header này từ `localStorage`, nhưng `requireAuth` lấy user qua JWT/session/DB, không dùng header đó ([api.js:L27](../../frontend/src/services/api.js#L27), [L90](../../frontend/src/services/api.js#L90), [auth.middleware.js:L76](../../backend-node/src/core/middleware/auth.middleware.js#L76)).
- **`/admin-login` có giới hạn MFA:** UI admin nhận `mfaRequired` nhưng hướng người dùng qua trang login thường; không gọi `verifyMfa` ngay trong trang Admin ([AdminLoginPage.jsx:L25](../../frontend/src/modules/auth/AdminLoginPage.jsx#L25), [AuthContext.jsx:L86](../../frontend/src/context/AuthContext.jsx#L86)).
- **Không đồng nhất hồ sơ:** `ProfilePage` cá nhân đọc AuthContext và đổi avatar; `profiles.routes.js`/`CommunityProfilePage` là hồ sơ công khai có `displayName`/`bio`; `UsersAdminPage` là quản trị role/status. Ba luồng dùng `users` nhưng có request/DTO/quyền khác nhau ([ProfilePage.jsx:L7](../../frontend/src/modules/auth/ProfilePage.jsx#L7), [profiles.routes.js:L35](../../backend-node/src/modules/community/profiles.routes.js#L35), [admin.routes.js:L100](../../backend-node/src/modules/admin/admin.routes.js#L100)).


## 11 Lần theo một phiên bằng dữ liệu minh họa

Giả sử user A có ID 101 và không bật MFA. Login trả access token có sub là chuỗi 101 và sid là UUID S. DB có auth_sessions.user_id=101, id=S, refresh_token_hash và hai hạn. Đây là ví dụ cấu trúc, không phải token hoặc tài khoản thật.

A gọi GET auth/me. Middleware verify HS256 và hạn JWT, tìm session có id=S và user_id=101 chưa revoke/còn hai hạn, đọc user active và không khóa kiểm duyệt, rồi tạo req.user. Nếu Admin đổi role từ user sang moderator, request mới dùng role DB mới ngay cả khi token cũ vẫn có role=user. State React có thể chưa đổi cùng lúc; backend đã là nguồn kiểm quyền.

Khi access token hết hạn, apiRequest gặp 401 và gọi refreshSession. Browser gửi cookie trong credentials:include; backend tra hash cũ, xoay hash trong chính S và cấp access token mới. pendingRefresh gộp các lần refresh đồng thời trong cùng instance module; hai tab khác nhau không dùng chung biến JavaScript đó.

Nếu A logout-all, revoked_at được đặt cho mọi phiên. Token cũ không được dùng tiếp. Nếu một request đã vượt qua middleware trước thời điểm revoke thì không thể khẳng định thao tác đang chạy tự bị hủy giữa chừng; hiệu lực kiểm tra được thấy ở request tiếp theo.

## 12 Những giới hạn phải diễn giải chính xác

**Khóa do login sai không phải bộ đếm cửa sổ trượt 5 phút.** Source tăng failed_login_attempts và đặt locked_until trong tương lai khi đủ ngưỡng. Mặc định 5 lần sai và khóa 5 phút; không thấy lưu timestamp từng lần sai để chỉ đếm 5 lần trong đúng 5 phút gần nhất. Middleware truy cập API và refresh không dùng locked_until như điều kiện khóa moderation. [auth.mongo.service.js:114](../../backend-node/src/modules/auth/auth.mongo.service.js#L114), [auth.middleware.js:19](../../backend-node/src/core/middleware/auth.middleware.js#L19).

**Kiểm moderation lock chưa giống nhau ở mọi đường.** Login, refresh và loadSessionUser có kiểm moderation_locked_until. completeMfaChallenge kiểm user active, MFA, hạn/số lần challenge, nhưng không có cùng điều kiện moderation_locked_until tại bước tạo session. Đó là khác biệt source cần nói đúng; chưa chạy kịch bản race để kết luận tác động thực tế, và request HTTP protected tiếp theo vẫn bị middleware kiểm. [auth.mongo.service.js:295](../../backend-node/src/modules/auth/auth.mongo.service.js#L295).

**Đổi/reset mật khẩu không tự có nghĩa tắt MFA.** Các hàm này ghi hash password, thời điểm thay đổi và revoke session. Không thấy chúng xóa secret MFA hay tất cả challenge MFA còn chờ như thao tác disableMfa. Khi đánh giá chính sách, cần kiểm thêm challenge cũ phát trước reset; không tuyên bố mọi loại credential đã bị hủy. [auth.mongo.service.js:370](../../backend-node/src/modules/auth/auth.mongo.service.js#L370), [auth.mongo.service.js:415](../../backend-node/src/modules/auth/auth.mongo.service.js#L415).

**Mã TOTP khi enable và mã TOTP khi login đi qua logic khác nhau.** enableMfa gọi validateTotp trực tiếp, còn verifyTotpFactor ghi mfa_last_used_step để chống dùng lại bước đã nhận. Do enable không ghi bước đó, không nói rằng mọi mã từng nhập ở bất kỳ thao tác MFA nào đều đã được ghi nhận chống replay giống nhau. [auth.mongo.service.js:273](../../backend-node/src/modules/auth/auth.mongo.service.js#L273), [auth.mongo.service.js:225](../../backend-node/src/modules/auth/auth.mongo.service.js#L225).

**JWT/session role và Origin là các cơ chế riêng.** Login/forgot/reset hiện có limiter nhưng không gắn requireFrontendOrigin; các POST MFA có Origin. Admin PATCH user không có Origin guard riêng trong handler. CORS là chính sách browser, không ngăn HTTP client tự tạo header Origin. Chỉ mô tả guard đúng route; không nói toàn bộ endpoint ghi được bảo vệ Origin như nhau.

**Auth log là đường ghi phụ.** securityLog lọc metadata, server thêm sink ghi DB bất đồng bộ và bỏ qua lỗi. Log console có targetSessionId/revokedCount nhưng sink DB hiện chỉ chọn một số trường; không mặc định mọi trường console đều có trong security_events. Chưa có bằng chứng audit là đường lưu bảo đảm tuyệt đối. [server.js:17](../../backend-node/src/server.js#L17).

## 13 Tự debug từ mã lỗi và dữ liệu tối thiểu

| Triệu chứng | Cần đọc và kiểm tra | Không nên kết luận vội |
| --- | --- | --- |
| Login trả 202 | LoginPage có lưu challengeToken và chuyển form code không | Không phải login lỗi hoặc đã có phiên hoàn chỉnh. |
| Đúng mật khẩu nhưng 429 | locked_until, moderation_locked_until, limiter và nhánh route | Không tự tăng ngưỡng để bỏ qua nguyên nhân. |
| Refresh 403 | Origin thực gửi và danh sách cấu hình | Không mặc định refresh token đã sai. |
| Refresh 401 | Cookie path, credentials, hash rotation, revoked_at và hai hạn | Cookie xuất hiện trong browser chưa chứng minh khớp DB. |
| API 403 | req.user.role và guard endpoint | Khác với 401 do chưa xác thực. |
| MFA code đúng theo app nhưng bị từ chối | Đồng hồ, secret, bước đã dùng, challenge hết hạn/số lần thử | Đợi bước mới có thể cần thiết, không gửi liên tục. |
| Đổi mật khẩu xong mất đăng nhập | Revocation backend và clearAuthState frontend | Đây là hành vi được thiết kế. |

Chỉ ghi nhận metadata an toàn khi debug: request path, status, event, thời điểm và ID fixture. Không chép password, raw JWT, cookie, reset token hoặc TOTP secret vào tài liệu. Đọc script test để hiểu kịch bản trước khi chạy; URI có chữ test vẫn phải xác nhận tên DB thật.

## 14 Câu hỏi mở rộng và bài tập tự học

1. Vì sao không lưu access token trong localStorage ở thiết kế này? Chỉ đúng biến module và bước bootstrap sau reload; phân tích đánh đổi về XSS, cookie và trải nghiệm mà không tuyên bố một cách lưu chống được mọi nguy cơ.
2. Nếu hai tab cùng refresh một cookie thì điều gì có thể xảy ra? Trace hash cũ, modifiedCount và cookie mới; phân biệt dedupe trong một tab với phối hợp liên tab chưa thấy trong source.
3. Nếu user disabled rồi mở lại, session nào còn hợp lệ? Xem nhánh refresh có revoke khi user không active; role/status không đồng nghĩa khôi phục revoked_at.
4. Khác nhau giữa dùng recovery code để login, disable MFA và regenerate recovery là gì? Regenerate yêu cầu TOTP, không nhận recovery như factor thay thế.
5. Khi token reset hết hạn vẫn còn document, tại sao không dùng lại được? Service lọc expires_at/used_at khi dùng, cleanup chỉ dọn dữ liệu.
6. Thao tác nào cần transaction thật trên MongoDB replica set hoặc topology hỗ trợ transaction? Chỉ đúng withMongoTransaction, không lấy việc MongoDB kết nối được làm bằng chứng transaction dùng được.

Đọc thêm nhóm 1 cho hồ sơ/role, nhóm 4 cho notification bảo mật và nhóm 6 cho khóa kiểm duyệt. Những điểm trên là phân tích source và câu hỏi cần kiểm chứng, không phải kết quả khai thác hay security audit production.

## 15 Đọc từng điều kiện của một truy vấn phiên

Đoạn sau trích từ [auth.middleware.js:26](../../backend-node/src/core/middleware/auth.middleware.js#L26):

```js
const session = await (await mongoCollection("auth_sessions")).findOne({
  id: payload.sid, user_id: Number(payload.sub), revoked_at: null,
  expires_at: { $gt: new Date() }, absolute_expires_at: { $gt: new Date() },
});
```

`id` ghép token với đúng phiên; `user_id` ghép phiên với đúng chủ token, tránh chỉ tìm theo sid. `revoked_at:null` loại phiên đã thu hồi. Hai `$gt` yêu cầu cả hạn idle lẫn hạn tuyệt đối ở tương lai; hạn JWT đã được jwt.verify kiểm trước truy vấn này. Không tìm được session thì `loadSessionUser` trả null và requireAuth trả 401. Tìm được session vẫn phải đọc users ở bước tiếp theo để kiểm status, khóa moderation và role hiện tại.

Hãy tự bỏ từng điều kiện trên giấy và giải thích điều gì không còn được bảo đảm. Không thực sự bỏ guard hoặc sửa dữ liệu của ứng dụng chỉ để thử câu hỏi.
