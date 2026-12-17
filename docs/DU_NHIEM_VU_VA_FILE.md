# Các nhiệm vụ của Đỗ Công Dư trong ZFLIX: vai trò file và luồng phối hợp

> Khảo sát mã nguồn trên nhánh `Du`, HEAD `0bc2732` (22/11/2026). Tài liệu này giải thích **sáu nhiệm vụ đã được Dư xác nhận**. Tên Git `23tmln` và commit giúp xác định thay đổi, nhưng không có nghĩa toàn bộ nội dung một file dùng chung đều do Dư viết. Hero Banner không thuộc nhiệm vụ của Dư. Đây là phân tích mã nguồn, không phải kết quả chạy thử toàn bộ hệ thống.

## Cách đọc chung

Giao diện React đi qua [`frontend/src/services/api.js`](../frontend/src/services/api.js) để gắn access token, refresh phiên và gửi request. [`backend-node/src/app.js`](../backend-node/src/app.js) ghép các router vào tiền tố `/api/v1`. [`backend-node/src/core/middleware/auth.middleware.js`](../backend-node/src/core/middleware/auth.middleware.js) đọc JWT, kiểm tra phiên và tài khoản hiện tại trong cơ sở dữ liệu; `requireRole` kiểm vai trò từ tài khoản đã đọc. Cấu hình Compose hiện chọn `DATA_STORE=mongodb`; một số nhánh MySQL cũ vẫn có trong source. Những file chung này là **điểm phối hợp**, không phải nhận công toàn bộ hệ thống.

Các trang quản trị, trang xem phim và dịch vụ catalog có phần của thành viên khác. Bảng dưới đây mô tả vai trò file trong sáu nhiệm vụ; khi cần chứng minh tác giả của một dòng cụ thể, phải xem `git blame`/`git show` của dòng đó.

## 1. Quản lý người dùng

**Mục tiêu:** tạo tài khoản, đọc thông tin tài khoản đang đăng nhập, quản lý hồ sơ và ảnh đại diện; kết nối danh tính đó với bình luận, Cộng đồng, thông báo và VIP.

| File | Làm gì và làm thế nào |
| --- | --- |
| [`frontend/src/modules/auth/RegisterPage.jsx`](../frontend/src/modules/auth/RegisterPage.jsx) | Nhận username, email, mật khẩu; kiểm tra form và gọi `POST /api/v1/auth/register`. Sau khi thành công, hướng người dùng sang đăng nhập. |
| [`frontend/src/modules/auth/ProfilePage.jsx`](../frontend/src/modules/auth/ProfilePage.jsx) | Hiển thị thông tin `user` từ AuthContext; chọn ảnh và gọi `updateAvatar`. Đây không phải màn hình tự sửa email/username. |
| [`frontend/src/modules/auth/SettingsPage.jsx`](../frontend/src/modules/auth/SettingsPage.jsx) | Ghép các phần hồ sơ, bảo mật và tùy chọn thông báo vào trang cài đặt; là lớp điều hướng giao diện. |
| [`frontend/src/context/AuthContext.jsx`](../frontend/src/context/AuthContext.jsx), [`auth-context.js`](../frontend/src/context/auth-context.js), [`hooks/useAuth.js`](../frontend/src/hooks/useAuth.js) | Giữ user và trạng thái tải trong React; cung cấp `updateAvatar`, login/logout, quản lý phiên cho các trang. `updateAvatar` gửi `FormData` rồi cập nhật `avatarUrl` trong state. Hai file sau cung cấp context/hook để các component dùng. |
| [`backend-node/src/modules/auth/auth.routes.js`](../backend-node/src/modules/auth/auth.routes.js) | Route đăng ký chuẩn hóa email, kiểm tra username/email/mật khẩu, giới hạn tần suất, kiểm Origin, gọi service tạo tài khoản. `GET /me` trả người dùng từ `requireAuth`. |
| [`backend-node/src/modules/auth/auth.mongo.service.js`](../backend-node/src/modules/auth/auth.mongo.service.js) | Ở chế độ MongoDB, băm mật khẩu, tạo `users`, kiểm trùng qua index và chỉ đưa trường công khai vào kết quả auth. [`auth.service.js`](../backend-node/src/modules/auth/auth.service.js) là nhánh MySQL tương ứng, không nên mô tả nó như đường dữ liệu MongoDB hiện tại. |
| [`backend-node/src/modules/profile/avatar.routes.js`](../backend-node/src/modules/profile/avatar.routes.js) | `PUT /api/v1/profile/avatar`: yêu cầu phiên và Origin hợp lệ, giới hạn file 5 MB, xác minh PNG/JPEG/WebP, xử lý ảnh bằng Sharp, lưu lên R2 rồi cập nhật `users.avatar_url`. Thiếu cấu hình R2 thì trả lỗi. |
| [`backend-node/src/modules/community/profiles.routes.js`](../backend-node/src/modules/community/profiles.routes.js), [`frontend/src/modules/community/CommunityProfilePage.jsx`](../frontend/src/modules/community/CommunityProfilePage.jsx) | Hồ sơ **cộng đồng**: đọc thông tin công khai và thống kê; chủ tài khoản sửa `displayName`/`bio` qua `PATCH /community/users/me`, xem hoạt động và follow. Không trả email hay dữ liệu xác thực cho người xem hồ sơ. Chi tiết tương tác thuộc nhiệm vụ 6. |
| [`frontend/src/admin/users/UsersAdminPage.jsx`](../frontend/src/admin/users/UsersAdminPage.jsx), [`backend-node/src/modules/admin/admin.routes.js`](../backend-node/src/modules/admin/admin.routes.js) | Điểm tích hợp với quản trị trạng thái/vai trò người dùng. Các file quản trị có lịch sử thành viên khác; chỉ quy các sửa đổi cụ thể của Dư khi trích báo cáo cá nhân. |

**Luồng phối hợp:** `RegisterPage` → `apiRequest` → `auth.routes.js` → service theo `DATA_STORE` → `users`. Khi đăng nhập, `AuthContext` giữ DTO user. `ProfilePage` gọi `avatar.routes.js`; route lưu ảnh và cập nhật `users`, rồi context cập nhật avatar trên giao diện. `profiles.routes.js` đọc cùng tài khoản để tạo hồ sơ công khai, nhưng chỉ chiếu các trường được phép.

**Dữ liệu chính:** `users`. Avatar phụ thuộc cấu hình R2 thật. Trạng thái tài khoản và vai trò còn ảnh hưởng mọi API có `requireAuth`/`requireRole`.

## 2. Xác thực và bảo mật tài khoản

**Mục tiêu:** xác minh danh tính, giữ/thu hồi phiên, khôi phục mật khẩu, MFA và bảo vệ API ở phía server.

| File | Làm gì và làm thế nào |
| --- | --- |
| [`frontend/src/modules/auth/LoginPage.jsx`](../frontend/src/modules/auth/LoginPage.jsx), [`RegisterPage.jsx`](../frontend/src/modules/auth/RegisterPage.jsx) | Form đăng nhập/đăng ký. Login có bước nhập mã khi API trả `mfaRequired`; sau MFA thành công mới có phiên. |
| [`frontend/src/modules/auth/ForgotPasswordPage.jsx`](../frontend/src/modules/auth/ForgotPasswordPage.jsx), [`ResetPasswordPage.jsx`](../frontend/src/modules/auth/ResetPasswordPage.jsx) | Gửi email yêu cầu đặt lại mật khẩu và gửi token cùng mật khẩu mới. Giao diện chỉ nhận kết quả API; không tự xác minh token. |
| [`frontend/src/modules/auth/AccountSecurityPage.jsx`](../frontend/src/modules/auth/AccountSecurityPage.jsx) | Trang đổi mật khẩu, thiết lập/bật/tắt MFA, tạo lại mã khôi phục và quản lý các phiên đăng nhập. Gọi các phương thức context hoặc endpoint MFA. |
| [`frontend/src/context/AuthContext.jsx`](../frontend/src/context/AuthContext.jsx), [`frontend/src/services/api.js`](../frontend/src/services/api.js) | Context khởi tạo bằng refresh, lưu user; API helper giữ access token trong bộ nhớ, gửi Bearer token, thử refresh một lần khi nhận 401 và xóa state khi phiên không hợp lệ. Refresh token nằm trong cookie do backend cấp. |
| [`frontend/src/routes/ProtectedRoute.jsx`](../frontend/src/routes/ProtectedRoute.jsx), [`frontend/src/routes/route.jsx`](../frontend/src/routes/route.jsx) | Chặn/điều hướng trang theo trạng thái đăng nhập và vai trò để người dùng có UX phù hợp. Quyền thực sự vẫn do backend kiểm tra. |
| [`backend-node/src/modules/auth/auth.routes.js`](../backend-node/src/modules/auth/auth.routes.js) | Công bố route register/login/refresh/logout, đổi/quên/đặt lại mật khẩu, MFA, danh sách và thu hồi phiên. Tại đây kiểm đầu vào, rate limit, Origin, đặt/xóa cookie và gọi service theo `DATA_STORE`. |
| [`backend-node/src/modules/auth/auth.mongo.service.js`](../backend-node/src/modules/auth/auth.mongo.service.js) | Nhánh MongoDB: so mật khẩu bcrypt, trạng thái/khóa tài khoản, tạo access JWT và refresh token, lưu hash refresh trong `auth_sessions`, xoay token khi refresh, thu hồi phiên, challenge MFA, đổi/reset mật khẩu và index liên quan. |
| [`backend-node/src/modules/auth/auth.service.js`](../backend-node/src/modules/auth/auth.service.js) | Nhánh MySQL/Prisma cũ với hợp đồng auth tương ứng. Route chọn một nhánh theo cấu hình; không trộn dữ liệu hai nhánh. |
| [`backend-node/src/modules/auth/mfa.js`](../backend-node/src/modules/auth/mfa.js) | Hàm TOTP: tạo enrollment, mã challenge, mã khôi phục, mã hóa/giải mã secret bằng AES-GCM và xác minh mã theo cửa sổ thời gian. Service chịu trách nhiệm lưu và quản lý vòng đời. |
| [`backend-node/src/modules/auth/password-reset-delivery.js`](../backend-node/src/modules/auth/password-reset-delivery.js) | Giao token đặt lại mật khẩu theo cấu hình môi trường; có cơ chế phục vụ development. Không suy ra email production đã gửi thành công chỉ từ file này. |
| [`backend-node/src/modules/auth/auth-cleanup.js`](../backend-node/src/modules/auth/auth-cleanup.js) | Dọn dữ liệu auth quá hạn; hỗ trợ vòng đời phiên/challenge/token. |
| [`backend-node/src/core/middleware/auth.middleware.js`](../backend-node/src/core/middleware/auth.middleware.js) | `requireAuth` kiểm chữ ký JWT, session chưa thu hồi/chưa hết hạn, user đang active và không bị khóa kiểm duyệt; tạo `req.user`. `optionalAuth` cho API đọc công khai; `requireRole` kiểm vai trò lấy từ DB. |
| [`backend-node/src/config/security.config.js`](../backend-node/src/config/security.config.js), [`backend-node/src/core/middleware/origin.middleware.js`](../backend-node/src/core/middleware/origin.middleware.js), [`backend-node/src/core/security/security-logger.js`](../backend-node/src/core/security/security-logger.js) | Tập trung secret, Origin, thời hạn/giới hạn bảo mật; chặn request ghi từ Origin không được phép; ghi sự kiện an ninh đã lọc dữ liệu nhạy cảm. Đây là hạ tầng dùng chung cho các module. |

**Luồng đăng nhập:** `LoginPage` → `POST /auth/login` → service đọc `users`, so bcrypt, kiểm khóa/trạng thái. Nếu bật MFA, API chỉ trả challenge; `POST /auth/mfa/verify` mới tạo phiên. Nếu không bật, service tạo `auth_sessions`, access JWT và refresh cookie. `AuthContext` dùng access token cho API; `requireAuth` đọc lại session/user ở mỗi request. Khi access token hết hạn, `api.js` gọi `/auth/refresh-token` để xoay refresh token.

**Luồng bảo mật tiếp theo:** `AccountSecurityPage` → route tương ứng → service kiểm lại mật khẩu/MFA/quyền sở hữu phiên → cập nhật `users`, `auth_sessions`, challenge/recovery/reset token. Đổi hoặc đặt lại mật khẩu thu hồi các phiên phù hợp. Dữ liệu auth chính: `users`, `auth_sessions`, `password_reset_tokens`, `auth_mfa_challenges`, `auth_mfa_recovery_codes`. `security-logger.js` mặc định ghi log qua sink console; không coi `security_events` là nơi mọi sự kiện auth MongoDB được lưu.

## 3. Bình luận phim

**Mục tiêu:** thảo luận dưới phim/tập bằng bình luận nhiều cấp, ảnh, vote và báo cáo. Hệ này lưu trong `comments`; bình luận bài diễn đàn lưu trong `community_post_comments`.

| File | Làm gì và làm thế nào |
| --- | --- |
| [`frontend/src/components/streamingPage/CommentSection.jsx`](../frontend/src/components/streamingPage/CommentSection.jsx) | Tải danh sách theo phim/tập, phân trang, gửi bình luận gốc, xử lý deep link đến reply. Có thể hiển thị câu hỏi cảnh phim cũ trong cùng khu vực, nhưng gọi API Cộng đồng riêng cho dữ liệu cũ đó. |
| [`frontend/src/components/streamingPage/MovieCommentItem.jsx`](../frontend/src/components/streamingPage/MovieCommentItem.jsx) | Hiển thị một bình luận và nhánh reply; gọi API vote, trả lời, sửa, xóa, báo cáo; tải reply khi mở nhánh. |
| [`frontend/src/components/community/UnifiedComment.jsx`](../frontend/src/components/community/UnifiedComment.jsx) | Các thành phần hình thức dùng chung: khung tác giả/avatar/VIP, form nội dung/ảnh, spoiler, menu thao tác, vote, phân trang. Dùng chung UI không có nghĩa dùng chung API hay collection. |
| [`frontend/src/utils/commentRequest.js`](../frontend/src/utils/commentRequest.js) | Đóng gói JSON hoặc `FormData` khi có ảnh; tạo header nhận diện request để tránh tạo bình luận trùng khi gửi lại. |
| [`backend-node/src/modules/community/community.routes.js`](../backend-node/src/modules/community/community.routes.js) | Phần `/productions/:productionId/comments` và `/comments/:commentId`: đọc theo phim/tập và quyền xem, tạo/reply, vote, báo cáo, sửa/xóa. Các route yêu cầu đăng nhập dùng `req.user.id`, kiểm chủ bình luận hoặc quyền admin theo thao tác. File này còn chứa favorites/ratings thuộc phạm vi khác; chỉ tính phần comment và tích hợp liên quan. |
| [`backend-node/src/modules/community/comment-media.js`](../backend-node/src/modules/community/comment-media.js), [`post-images.js`](../backend-node/src/modules/community/post-images.js) | Giới hạn/kiểm tra ảnh bình luận, lưu ảnh qua hạ tầng upload bài, tạo URL công khai và dọn ảnh khi lỗi. Phần upload bài cũng phục vụ nhiệm vụ 6. |
| [`backend-node/src/modules/community/comment-idempotency.js`](../backend-node/src/modules/community/comment-idempotency.js) | Tạo danh tính request và index để một lần gửi lại cùng bình luận không tạo bản ghi trùng. |
| [`backend-node/src/modules/community/notification.service.js`](../backend-node/src/modules/community/notification.service.js), [`points.service.js`](../backend-node/src/modules/community/points.service.js) | Khi tạo reply có thể gửi thông báo cho đúng người nhận; bình luận/vote hợp lệ có thể cộng điểm, sửa/xóa/kiểm duyệt có thể hoàn điểm. Đây là các kết nối sang nhiệm vụ 4 và 6. |
| [`backend-node/src/modules/community/moderation.service.js`](../backend-node/src/modules/community/moderation.service.js) | Báo cáo bình luận phim mang `comment_source='movie'`; người có quyền xem xét báo cáo và ghi audit/xử lý nội dung. |

**Luồng phối hợp:** `CommentSection`/`MovieCommentItem` → `commentRequest.js` → `community.routes.js` → `comments` và `movie_comment_votes`. Khi có ảnh, route gọi `comment-media.js`/`post-images.js`. Trong luồng ghi phù hợp, route gọi `points.service.js` và `notification.service.js`; danh sách trả về được `UnifiedComment` trình bày. Dữ liệu phim/tập là ngữ cảnh từ catalog, không phải logic xây dựng player.

**Ranh giới tác quyền:** file bình luận đã tồn tại trước các đợt mở rộng của Dư và có commit của thành viên khác. Có bằng chứng rõ cho các thay đổi của Dư về phân tách câu hỏi cảnh phim, reply/vote/báo cáo, ảnh, giao diện thống nhất và tích hợp thông báo/điểm; không nhận mọi dòng cũ trong trang xem phim, ratings hoặc bộ lọc bình luận.

## 4. Hệ thống thông báo

**Mục tiêu:** tạo bản ghi thông báo bền vững, gửi cập nhật thời gian thực và cho người nhận kiểm soát hộp thư.

| File | Làm gì và làm thế nào |
| --- | --- |
| [`backend-node/src/modules/community/notification.service.js`](../backend-node/src/modules/community/notification.service.js) | Tạo `notifications`, index theo user/thời gian/trạng thái và khóa chống trùng; xác định người nhận bình luận, tạo URL đích; phát `notification:new` hoặc yêu cầu tải lại sau khi bản ghi đã lưu. Danh sách luôn lọc theo `user_id`. |
| [`backend-node/src/modules/community/notification-preferences.js`](../backend-node/src/modules/community/notification-preferences.js) | Chuẩn hóa tùy chọn thông báo và quyết định loại sự kiện nào được gửi cho một user. |
| [`backend-node/src/modules/community/mention.service.js`](../backend-node/src/modules/community/mention.service.js), [`like-notification.service.js`](../backend-node/src/modules/community/like-notification.service.js) | Tìm tài khoản được nhắc tới từ nội dung ở server; gộp/giới hạn thông báo like để giảm trùng và spam. |
| [`backend-node/src/modules/community/episode-notification.job.js`](../backend-node/src/modules/community/episode-notification.job.js), [`vip-expiration.job.js`](../backend-node/src/modules/community/vip-expiration.job.js) | Tác vụ nền thông báo tập mới và mốc VIP hết hạn. Tác vụ tập mới dựa trên dữ liệu xem của module khác; file job chỉ làm phần phát thông báo. |
| [`backend-node/src/modules/community/community.routes.js`](../backend-node/src/modules/community/community.routes.js) | Endpoint `/notifications`: phân trang/lọc, số chưa đọc, đánh dấu một hoặc tất cả đã đọc, xóa, xem/sửa preferences. Mọi thao tác dùng user từ phiên server. |
| [`backend-node/src/server.js`](../backend-node/src/server.js) | Tạo namespace Socket.IO `/notifications`; xác thực kết nối và ghép socket vào room `user:<id>` để chỉ đẩy tới người nhận. |
| [`frontend/src/components/NotificationBell.jsx`](../frontend/src/components/NotificationBell.jsx) | Chuông trên giao diện: tải 8 thông báo gần nhất/số chưa đọc, kết nối socket, tải lại khi reconnect/focus, mở đích và đánh dấu đã đọc. |
| [`frontend/src/modules/community/NotificationsPage.jsx`](../frontend/src/modules/community/NotificationsPage.jsx) | Trang hộp thư đầy đủ với lọc, phân trang, đọc/xóa và deep link. |
| [`frontend/src/modules/auth/NotificationPreferencesSection.jsx`](../frontend/src/modules/auth/NotificationPreferencesSection.jsx) | Các công tắc tùy chọn trong Settings; gọi GET/PATCH preferences. |

**Luồng phối hợp:** bình luận/follow/vote/auth/VIP/tập mới → service xác định người nhận và preference → ghi `notifications` với khóa chống trùng → phát socket sau khi ghi hoặc sau transaction → Bell/trang thông báo gọi API để lấy trạng thái chuẩn → người dùng mở `redirect_url`. Các job và route nghiệp vụ chỉ là nguồn sự kiện; không nhận toàn bộ module tạo sự kiện đó là công việc thông báo.

**Dữ liệu chính:** `notifications`, `users.notification_preferences`, `notification_like_events`, `notification_jobs`. `req.user.id` quyết định hộp thư được đọc/sửa, không lấy user ID từ client.

## 5. VIP và thanh toán chuyển khoản xét duyệt thủ công

**Mục tiêu:** người dùng chọn gói và tạo đơn; nhân viên kiểm tra giao dịch ngoài hệ thống rồi duyệt hoặc từ chối. QR chỉ hỗ trợ điền thông tin chuyển khoản, không xác nhận tiền tự động.

| File | Làm gì và làm thế nào |
| --- | --- |
| [`frontend/src/modules/vip/VipPage.jsx`](../frontend/src/modules/vip/VipPage.jsx), [`vip.css`](../frontend/src/modules/vip/vip.css) | Hiển thị gói, hạn VIP, đơn và trạng thái; gọi `GET /vip/plans`, `GET /vip/orders`, `POST /vip/orders`, `POST /vip/orders/:id/submit`. |
| [`frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx`](../frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx) | Danh sách đơn cho admin/moderator, lọc/tìm kiếm và gửi quyết định review. |
| [`frontend/src/admin/subscriptions/SubscriptionsAdminPage.jsx`](../frontend/src/admin/subscriptions/SubscriptionsAdminPage.jsx) | Điểm tích hợp cấu hình gói/cấp VIP thủ công cũ; chỉ các sửa đổi cụ thể thuộc phạm vi này. |
| [`frontend/src/components/VipIdentity.jsx`](../frontend/src/components/VipIdentity.jsx), [`vipIdentity.js`](../frontend/src/components/vipIdentity.js) | Hiển thị nhãn VIP theo `vipExpiresAt` trong bài/bình luận/hồ sơ. Đây là nhận diện trên UI, không phải middleware cấp quyền xem phim. |
| [`backend-node/src/modules/payments/vip-payment.routes.js`](../backend-node/src/modules/payments/vip-payment.routes.js) | Route user và staff. Chỉ chạy khi `DATA_STORE=mongodb`; tạo đơn từ gói active, snapshot giá/ngân hàng, giới hạn số đơn mở; chủ đơn chuyển `PENDING` → `WAITING_REVIEW`. Admin/moderator review trong transaction; Admin mới được sửa gói. |
| [`backend-node/src/modules/payments/vip-payment.service.js`](../backend-node/src/modules/payments/vip-payment.service.js) | Tính tháng gói, ngày hết hạn theo tháng lịch, cấu hình ngân hàng, nội dung QR và mã đơn. Thiếu cấu hình ngân hàng thật thì chế độ DEMO. |
| [`backend-node/src/modules/community/notification.service.js`](../backend-node/src/modules/community/notification.service.js), [`vip-expiration.job.js`](../backend-node/src/modules/community/vip-expiration.job.js) | Tạo thông báo kết quả duyệt/từ chối và nhắc VIP hết hạn. |

**Luồng phối hợp:** `VipPage` → route đọc `subscription_plans` → tạo `transactions` trạng thái `PENDING` và snapshot giá/ngân hàng → user báo đã chuyển, đơn thành `WAITING_REVIEW` → `VipPaymentsAdminPage` gửi quyết định → route dùng transaction đổi đơn sang `PAID`/`REJECTED`; nếu duyệt thì cập nhật `users.vip_expires_at`, tạo `user_subscriptions`, ghi thông báo → UI tải lại. Quyền phát nội dung VIP dùng hạn trên `users` nhưng phần playback/token có tác giả khác.

**Dữ liệu chính:** `subscription_plans`, `transactions`, `user_subscriptions`, `users.vip_expires_at`. Giá snapshot của đơn giữ nguyên dù gói được sửa sau đó. Trạng thái `PAID` ở đây là kết quả **nhân viên duyệt**, không phải webhook ngân hàng.

## 6. Cộng đồng/Diễn đàn, kiểm duyệt và đóng góp

**Mục tiêu:** bài viết/review/câu hỏi/poll, tương tác, hồ sơ/follow, kiểm duyệt; ghi điểm, nhiệm vụ ngày/tuần, bảng xếp hạng tháng và duyệt thưởng. Bình luận phim ở nhiệm vụ 3 là hệ dữ liệu riêng.

### 6.1. Bài viết, tương tác và hồ sơ

| File | Làm gì và làm thế nào |
| --- | --- |
| [`frontend/src/modules/community/CommunityPage.jsx`](../frontend/src/modules/community/CommunityPage.jsx) | Bảng tin/chi tiết/bài đã lưu: tìm/lọc/sắp xếp/phân trang, card bài, poll, vote, lưu, sửa/xóa và báo cáo. |
| [`frontend/src/modules/community/CommunityComposer.jsx`](../frontend/src/modules/community/CommunityComposer.jsx) | Form tạo bài; chọn loại bài, phim/tập liên quan, ảnh/poll/spoiler; gửi JSON hoặc `FormData` tới `POST /community/posts` hoặc `/with-images`. |
| [`frontend/src/modules/community/PostComments.jsx`](../frontend/src/modules/community/PostComments.jsx) | Cây bình luận bài, reply, vote, ảnh, sửa/xóa, báo cáo và deep link. Dùng `UnifiedComment` cho phần hiển thị nhưng gọi API bài Cộng đồng. |
| [`frontend/src/modules/community/CommunityProfilePage.jsx`](../frontend/src/modules/community/CommunityProfilePage.jsx) | Hồ sơ công khai, hoạt động, followers/following, follow, chỉnh display name/bio của chính mình; cũng hiển thị điểm/huy hiệu qua API riêng. |
| [`backend-node/src/modules/community/posts.routes.js`](../backend-node/src/modules/community/posts.routes.js) | Route feed/chi tiết/tạo/sửa/xóa bài, upload ảnh, poll, vote, lưu, bình luận và báo cáo. Kiểm tra visibility/trạng thái, quyền tác giả và vai trò; dùng transaction ở các luồng cập nhật bộ đếm/điểm/thông báo. Cùng router được ghép vào `/community/posts` và `/scene-questions` cho loại nội dung khác nhau. |
| [`backend-node/src/modules/community/profiles.routes.js`](../backend-node/src/modules/community/profiles.routes.js) | DTO hồ sơ công khai; cập nhật hồ sơ của `req.user.id`; follow/unfollow, danh sách và hoạt động. Kiểm tra tài khoản đích và giới hạn thao tác. |
| [`backend-node/src/modules/community/community.schema.js`](../backend-node/src/modules/community/community.schema.js) | Validator/index cho posts, bình luận, vote, poll, follow, saved, reports và dữ liệu liên quan. Có khai báo nhóm nhưng chưa đủ cơ sở để coi chức năng tạo/quản lý nhóm đã hoàn chỉnh. |
| [`backend-node/src/modules/community/post-images.js`](../backend-node/src/modules/community/post-images.js), [`frontend/src/components/community/ContentImages.jsx`](../frontend/src/components/community/ContentImages.jsx) | Kiểm tra/lưu/dọn ảnh phía server; gallery/lightbox ảnh phía client. Ảnh R2 dùng URL công khai nên route hạn chế ảnh ở bài chỉ dành cho thành viên nhóm. |

**Luồng bài viết:** `CommunityComposer` → `posts.routes.js` validate nội dung/quyền/ảnh → `community_posts` → `CommunityPage` lấy feed theo visibility → vote/poll/save/comment ghi các collection phụ → bộ đếm và DTO được tải lại. `profiles.routes.js` nối `author_id` với hồ sơ, nhưng chỉ trả trường công khai. Câu hỏi cảnh phim dùng `content_type='scene_question'` và router riêng; nội dung cũ có thể xuất hiện ở trang phim.

### 6.2. Điểm, nhiệm vụ, bảng xếp hạng và thưởng

| File | Làm gì và làm thế nào |
| --- | --- |
| [`backend-node/src/modules/community/points.service.js`](../backend-node/src/modules/community/points.service.js) | Quy tắc điểm/hạn mức, kiểm nội dung có ý nghĩa, `awardPoint` theo nguồn và khóa chống trùng, `reversePoints` bằng giao dịch âm, tính bảng xếp hạng, chốt tháng và xét duyệt thưởng. |
| [`backend-node/src/modules/community/points.routes.js`](../backend-node/src/modules/community/points.routes.js) | API điểm cá nhân/lịch sử/bảng xếp hạng; API admin cấu hình, điều chỉnh, xem giao dịch, chốt tháng, duyệt thưởng và cờ bất thường. |
| [`backend-node/src/modules/community/quests.service.js`](../backend-node/src/modules/community/quests.service.js) | Định nghĩa nhiệm vụ/huy hiệu mặc định; tính tiến độ từ giao dịch điểm còn hiệu lực theo kỳ ngày/tuần; `claimQuest` xác nhận lại điều kiện trong transaction, ghi claim và điểm thưởng. |
| [`backend-node/src/modules/community/quests.routes.js`](../backend-node/src/modules/community/quests.routes.js) | API `/quests/me`, `/:id/claim`, huy hiệu; route admin đọc/sửa định nghĩa nhiệm vụ và danh sách bài liên quan. |
| [`frontend/src/modules/community/LeaderboardPage.jsx`](../frontend/src/modules/community/LeaderboardPage.jsx), [`QuestsPage.jsx`](../frontend/src/modules/community/QuestsPage.jsx) | Người dùng xem xếp hạng, điểm/lịch sử, nhiệm vụ, tiến độ và chủ động nhận thưởng khi đủ điều kiện. |
| [`frontend/src/admin/community/PointsAdminPage.jsx`](../frontend/src/admin/community/PointsAdminPage.jsx), [`QuestsAdminPage.jsx`](../frontend/src/admin/community/QuestsAdminPage.jsx) | Admin cấu hình điểm/nhiệm vụ, chốt tháng, xem kết quả và quyết định thưởng. |

**Luồng đóng góp:** route bài/bình luận/vote gọi `awardPoint` với loại hành động và ID nguồn → `point_transactions` lưu giao dịch dương, hạn mức ở `point_daily_quotas` → `quests.service.js` đọc các sự kiện hợp lệ để tính tiến độ → người dùng gọi `claim`, service ghi `quest_claims` và giao dịch thưởng → `points.service.js` tổng hợp xếp hạng tháng. Khi bài/bình luận bị xóa hoặc kiểm duyệt, `reversePoints` ghi giao dịch âm; không xóa lịch sử gốc. Chốt tháng tạo kết quả và hồ sơ thưởng; **admin duyệt** rồi mới cấp VIP/huy hiệu, không tự phát VIP khi đạt hạng.

**Dữ liệu chính:** `point_transactions`, `point_daily_quotas`, `point_settings`, `quest_definitions`, `quest_claims`, `achievement_definitions`, `monthly_leaderboards`, `monthly_vip_rewards`. Các mức điểm/ngưỡng trong code là mặc định và có thể được admin thay đổi.

### 6.3. Báo cáo và kiểm duyệt

| File | Làm gì và làm thế nào |
| --- | --- |
| [`backend-node/src/modules/community/moderation.routes.js`](../backend-node/src/modules/community/moderation.routes.js) | Route gửi báo cáo và route staff xem hàng chờ, xử lý báo cáo/cờ bất thường. |
| [`backend-node/src/modules/community/moderation.service.js`](../backend-node/src/modules/community/moderation.service.js) | Kiểm đối tượng/lý do, chống báo cáo trùng, xử lý bác/ẩn/xóa/cảnh cáo/khóa; ghi `moderation_audit`, hoàn điểm liên quan và gửi thông báo trong transaction. Phân biệt nguồn bình luận phim và bình luận bài. |
| [`frontend/src/admin/community/ModerationAdminPage.jsx`](../frontend/src/admin/community/ModerationAdminPage.jsx) | Giao diện hàng chờ báo cáo, chi tiết và quyết định xử lý. |
| [`frontend/src/admin/community/CommunityContentPage.jsx`](../frontend/src/admin/community/CommunityContentPage.jsx), [`AdminPostsPanel.jsx`](../frontend/src/admin/community/AdminPostsPanel.jsx), [`AdminPostDetail.jsx`](../frontend/src/admin/community/AdminPostDetail.jsx), [`AdminMoviePanel.jsx`](../frontend/src/admin/community/AdminMoviePanel.jsx), [`AdminCommentThread.jsx`](../frontend/src/admin/community/AdminCommentThread.jsx) | Màn hình admin tìm/xem bài, phim, cây bình luận và thao tác nội dung. Backend của một số thao tác nằm ở `admin.content.routes.js`/`admin.moderation.routes.js`; đây là các file tích hợp với hệ quản trị chung. |
| [`frontend/src/admin/community/CommunityHubLayout.jsx`](../frontend/src/admin/community/CommunityHubLayout.jsx), [`frontend/src/routes/route.jsx`](../frontend/src/routes/route.jsx) | Nhóm tab quản trị Cộng đồng/Points/Nhiệm vụ/VIP và điều hướng. Không xem toàn bộ admin shell hoặc các module cũ là phần việc cá nhân. |

**Luồng kiểm duyệt:** người dùng báo cáo bài/bình luận → `community_reports` ghi nguồn và đối tượng → staff mở trang Moderation → route/service kiểm quyền và trạng thái báo cáo → quyết định được ghi cùng thay đổi nội dung, audit, hoàn điểm và thông báo. `moderation_locked_until` trên `users` được `requireAuth` kiểm tra trong các request sau.

## Bằng chứng và giới hạn của tài liệu

- Các commit tiêu biểu: auth/security `a2a84cf`–`8988504`, `55430bf`; Cộng đồng `aa625a0`, `f3a1a2f`, `7e8416d`; thông báo `35ff656`, `61d240a`; VIP `862ef2f`; điểm/nhiệm vụ, kiểm duyệt và bình luận mở rộng `8135d71`. Commit tích hợp có thể chứa mã thành viên khác, nên không dùng commit tác giả duy nhất để nhận cả module.
- `docs/ZFLIX_PERSONAL_REPORT.md` là báo cáo cũ, có đoạn ngày 21/11 ghi thay đổi còn trong working tree. Tại mốc khảo sát này, thay đổi lớn đã có trong `8135d71`; diễn giải trạng thái theo `git status`/`git log` hiện tại.
- Chưa chạy lại toàn bộ API/UI trong lượt viết tài liệu. Kiểm tra ở đây là đọc source/Git; các smoke lịch sử trong [`AUTH_SECURITY_PROGRESS.md`](AUTH_SECURITY_PROGRESS.md), [`NOTIFICATION_P1.md`](NOTIFICATION_P1.md) và báo cáo cũ không được coi là kết quả test mới hay chứng cứ production.
