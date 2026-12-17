# Tài liệu học vấn đáp: các module Đỗ Công Dư thực hiện trong ZFLIX

> Đối chiếu tĩnh với nhánh `Du`, HEAD `67e205e`, ngày 23/11/2026. Sáu mảng dưới đây là phạm vi Dư đã xác nhận. Tài liệu giải thích **phần việc và phần tích hợp**, không nhận toàn bộ file dùng chung là mã do một người viết. Hero Banner là phần Dư giúp thành viên khác, không tính là nhiệm vụ cá nhân. Chưa chạy lại API, database hoặc giao diện trong lượt biên soạn này.

## 0. Cách học và kiến trúc chung

### 0.1. Trước khi học từng module

Nhớ một đường đi chung: **React page/component → `apiRequest` → Express router → middleware → service → MongoDB → response → cập nhật state/UI**. Với thông báo có thêm **Socket.IO**; với ảnh có thêm **Cloudflare R2**. [Frontend API helper](../frontend/src/services/api.js) gắn access token và thử refresh khi gặp 401. [Backend app](../backend-node/src/app.js) ghép router vào các tiền tố `/api/v1/...`. [Mongo helper](../backend-node/src/core/database/mongo.js) cung cấp collection, ID số và transaction.

```mermaid
flowchart LR
  UI[React UI] --> API[apiRequest]
  API --> Router[Express router]
  Router --> Guard[Auth / Origin / role / rate limit]
  Guard --> Service[Service nghiệp vụ]
  Service --> DB[(MongoDB)]
  Service --> R2[(R2: ảnh)]
  Service --> Socket[Socket.IO: báo thay đổi]
  Router --> API
```

Compose chọn `DATA_STORE=mongodb`; [auth.routes.js](../backend-node/src/modules/auth/auth.routes.js) vẫn chọn giữa service MongoDB và MySQL theo biến này. Các module Community, Points, Quests, VIP payment và avatar ở đây yêu cầu MongoDB. Khi vấn đáp, nói rõ **môi trường/cấu hình đang xét**; không suy luận từ một migration MySQL rằng dữ liệu MongoDB đã có cấu trúc giống hệt.

### 0.2. Từ vựng cần giải thích được

| Khái niệm | Ý nghĩa trong project |
| --- | --- |
| Access token | JWT ngắn hạn gửi qua `Authorization: Bearer`; frontend giữ trong bộ nhớ. |
| Refresh token | Chuỗi bí mật trong cookie, DB chỉ lưu hash; dùng để xoay phiên và cấp access token mới. |
| Session | Bản ghi `auth_sessions` phía server; JWT hợp lệ vẫn bị từ chối nếu session bị thu hồi/hết hạn. |
| Middleware | Lớp kiểm tra trước route: đăng nhập, Origin, vai trò, rate limit. |
| Transaction | Gom nhiều ghi MongoDB thành một thao tác nhất quán, ví dụ duyệt VIP và tạo subscription. |
| Idempotency | Gửi lại cùng một hành động không tạo hiệu quả kép; dùng khóa duy nhất hoặc điều kiện trạng thái. |
| DTO/projection | Chỉ trả các trường cần cho giao diện, tránh lộ password, secret MFA hoặc dữ liệu riêng tư. |
| Socket event | Tín hiệu báo có thay đổi; UI vẫn đọc API/DB làm nguồn trạng thái chuẩn. |

### 0.3. Ranh giới tác quyền

Các checkpoint của Git identity `23tmln` cho auth/security, Community, notification và VIP có trong [bản đồ file nhiệm vụ](DU_NHIEM_VU_VA_FILE.md). Commit lớn `8135d71` gồm nhiều file dùng chung; chỉ nhận phần thay đổi cụ thể về bình luận, kiểm duyệt, điểm/nhiệm vụ và giao diện liên quan. Commit `6680b9c` bổ sung quyền Moderator theo use case. AI Chatbot, player/HLS, catalog/phim tập và quản trị phim nói chung thuộc phạm vi thành viên khác; có chỗ Dư tích hợp nhưng không nhận cả module. Khi thầy hỏi “em làm file này à?”, trả lời ở **mức luồng hoặc phần sửa cụ thể**, không lấy tên file làm bằng chứng sở hữu toàn bộ.

## 1. Quản lý người dùng và hồ sơ

### 1.1. Bài toán và ranh giới

Người dùng cần đăng ký, xem danh tính đang đăng nhập, cập nhật ảnh đại diện và dùng cùng danh tính trong Community/VIP/thông báo. Đây là nhiệm vụ về **vòng đời tài khoản và hồ sơ**. Trang quản trị người dùng có lịch sử của thành viên khác; phần Dư tham gia gần đây là điều chỉnh quyền Moderator, không phải xây toàn bộ giao diện quản trị.

### 1.2. File và luồng chính

| Vai trò | File nên mở khi học |
| --- | --- |
| Form đăng ký, hồ sơ, settings | [RegisterPage.jsx](../frontend/src/modules/auth/RegisterPage.jsx), [ProfilePage.jsx](../frontend/src/modules/auth/ProfilePage.jsx), [SettingsPage.jsx](../frontend/src/modules/auth/SettingsPage.jsx) |
| State danh tính | [AuthContext.jsx](../frontend/src/context/AuthContext.jsx), [api.js](../frontend/src/services/api.js) |
| API đăng ký và `GET /me` | [auth.routes.js](../backend-node/src/modules/auth/auth.routes.js), [auth.mongo.service.js](../backend-node/src/modules/auth/auth.mongo.service.js) |
| Avatar và hồ sơ công khai | [avatar.routes.js](../backend-node/src/modules/profile/avatar.routes.js), [profiles.routes.js](../backend-node/src/modules/community/profiles.routes.js), [CommunityProfilePage.jsx](../frontend/src/modules/community/CommunityProfilePage.jsx) |

**Đăng ký:** `RegisterPage` lấy username/email/password → `POST /api/v1/auth/register` → route chuẩn hóa email, kiểm định dạng, Origin và rate limit → Mongo service băm password bằng bcrypt, ghi `users`; unique index email/username chặn trùng ở DB. Thành công trả 201 rồi UI hướng sang login. Đăng ký **không đồng nghĩa đã có session**.

**Xem tài khoản:** `GET /api/v1/auth/me` đi qua `requireAuth`; route trả `req.user` đã được middleware lấy từ session và tài khoản hiện tại. Frontend `AuthContext` giữ user để các trang biết ai đang đăng nhập. Hồ sơ Community dùng `GET /api/v1/community/users/:id` và projection công khai; người khác không nhận email, password hoặc dữ liệu MFA. Chủ tài khoản sửa `displayName`/`bio` qua `PATCH /community/users/me`, không phải tự sửa mọi trường `users`.

**Avatar:** `PUT /api/v1/profile/avatar` yêu cầu session, Origin, một file tối đa 5 MB. Backend đối chiếu MIME với nội dung PNG/JPEG/WebP, đọc bằng Sharp, xoay/cắt tối đa 512×512 và xuất WebP. Sau đó upload R2, cập nhật `users.avatar_url`; khi ghi DB lỗi, route kiểm lại xem URL đã được tham chiếu chưa trước khi dọn object. Thiếu cấu hình R2 thì route trả 503. Không khẳng định upload hoạt động ở mọi môi trường chỉ vì UI hiện nút chọn ảnh.

**Điểm thiết kế cần nhớ:** frontend có thể validate để người dùng biết lỗi sớm, nhưng backend/DB vẫn phải validate vì client có thể bị bỏ qua. ID người dùng cho thao tác “của tôi” lấy từ `req.user.id`, không tin ID do client gửi. Việc dùng cùng `users.id` nối hồ sơ với bình luận, bài viết, đơn VIP và thông báo.

### 1.3. Câu hỏi vấn đáp

1. **Đăng ký xong đã đăng nhập chưa?** Chưa. Register tạo tài khoản; login mới cấp session/access token hoặc challenge MFA.
2. **Vì sao vừa kiểm trùng trước khi ghi vừa cần unique index?** Hai request đồng thời vẫn có thể cùng vượt qua kiểm tra trước; unique index là chốt chặn tại DB.
3. **Avatar lưu ở đâu?** Ảnh được upload R2, `users.avatar_url` giữ URL; không nhét ảnh vào document user.
4. **Hồ sơ công khai khác `/auth/me` thế nào?** Hồ sơ công khai chỉ chiếu trường cho người xem; `/auth/me` yêu cầu phiên và trả danh tính của chính người gọi.
5. **Em có làm toàn bộ admin Users không?** Không. Nêu rõ các thay đổi Moderator ở commit `6680b9c` và phần tích hợp, còn module quản trị có đóng góp của thành viên khác.

## 2. Xác thực, phiên và bảo mật tài khoản

### 2.1. Các lớp bảo vệ

[LoginPage.jsx](../frontend/src/modules/auth/LoginPage.jsx) và [AccountSecurityPage.jsx](../frontend/src/modules/auth/AccountSecurityPage.jsx) là lớp giao diện. [auth.routes.js](../backend-node/src/modules/auth/auth.routes.js) validate input, đặt/xóa cookie và gọi service. [auth.mongo.service.js](../backend-node/src/modules/auth/auth.mongo.service.js) quản lý password, session, reset/MFA ở MongoDB. [auth.middleware.js](../backend-node/src/core/middleware/auth.middleware.js) xác minh request bảo vệ. [security.config.js](../backend-node/src/config/security.config.js), [origin.middleware.js](../backend-node/src/core/middleware/origin.middleware.js) và [rate-limit.middleware.js](../backend-node/src/core/middleware/rate-limit.middleware.js) là cấu hình/guard dùng chung.

**Login thường:** `POST /auth/login` chuẩn hóa email → tìm user active, kiểm khóa và so bcrypt → tạo `auth_sessions` → trả JWT access, đặt refresh cookie. Access JWT có `sub` và `sid`; DB lưu **hash** refresh token. Cookie được cấu hình phía server. Khi gọi API bảo vệ, middleware kiểm chữ ký/thuật toán JWT, tìm `auth_sessions` chưa thu hồi và còn hạn, rồi đọc lại `users` đang active, chưa bị khóa kiểm duyệt. Vai trò ở `req.user` là vai trò DB hiện tại, không tin claim role cũ trong JWT.

**Refresh:** frontend khởi tạo phiên bằng `POST /auth/refresh-token`; nếu một API trả 401, `api.js` thử refresh một lần rồi gửi lại request. Backend tìm hash token cũ, xác nhận session và user, thay bằng hash token mới trong cùng session, cấp access token mới và cookie mới. Đăng xuất/đổi mật khẩu/thu hồi phiên khiến refresh hoặc request sau thất bại. `ProtectedRoute` chỉ giúp điều hướng UX; quyền thực thi là ở API.

**MFA:** Khi tài khoản bật MFA, login đúng password trả `mfaRequired` và challenge ngắn hạn, **chưa cấp session**. `POST /auth/mfa/verify` kiểm TOTP hoặc recovery code; chỉ sau đó mới tạo session. [mfa.js](../backend-node/src/modules/auth/mfa.js) xử lý TOTP, recovery và mã hóa secret; service quản lý challenge, số lần thử và dữ liệu lưu. Bật/tắt MFA và tạo lại recovery code yêu cầu kiểm chứng thích hợp; một số thao tác thu hồi session cũ.

**Quên mật khẩu:** `POST /auth/forgot-password` dùng phản hồi chung để tránh tiết lộ email có tồn tại không. Token reset được lưu dạng hash, có hạn và chỉ dùng một lần; `POST /auth/reset-password` đặt password mới rồi thu hồi các session liên quan. [password-reset-delivery.js](../backend-node/src/modules/auth/password-reset-delivery.js) có đường giao token theo cấu hình; không lấy source làm bằng chứng rằng email production đã gửi thành công.

**Quyền Moderator mới:** commit `6680b9c` chỉnh đường quản trị vai trò và quyền của Moderator. Admin có thể cấp/thu hồi role; Moderator được xử lý những nội dung/report/VIP được phép, nhưng không quản lý role, giá gói VIP hoặc các thao tác chỉ Admin. Middleware đọc role từ DB mỗi request, nên thay đổi role có hiệu lực với phiên còn tồn tại. Xem [admin.routes.js](../backend-node/src/modules/admin/admin.routes.js), [moderation.routes.js](../backend-node/src/modules/community/moderation.routes.js) và [ghi chép auth](AUTH_SECURITY_PROGRESS.md) để chỉ đúng từng route. Tài liệu tiến độ auth hiện có dấu merge conflict lịch sử; khi đọc phải ưu tiên source.

### 2.2. Những lỗi thiết kế cần giải thích

- Chỉ kiểm vai trò trên React là không an toàn: người gọi có thể tự gửi HTTP request. API phải gọi `requireAuth` rồi kiểm role.
- JWT ký đúng vẫn có thể bị từ chối: session bị revoke, hết idle/absolute expiry, user disabled hoặc bị khóa.
- Refresh token lưu nguyên văn trong DB làm lộ phiên nếu DB bị đọc; source lưu hash.
- Một access token trên máy người dùng có thể hết hạn; refresh xoay token để duy trì phiên, không cấp quyền mới từ claim cũ.
- Origin/rate limit giảm một số kiểu lạm dụng; không thay thế xác thực và kiểm quyền.

### 2.3. Câu hỏi vấn đáp

1. **JWT khác session trong hệ này?** JWT là chứng thư ngắn hạn; session DB là trạng thái server có thể thu hồi. Cần cả hai để request được chấp nhận.
2. **Vì sao role trong JWT không quyết định quyền?** Role có thể đã đổi. Middleware đọc user hiện tại trong DB rồi mới kiểm quyền.
3. **MFA bật thì khi nào có session?** Sau khi challenge MFA được xác minh, không phải ngay sau khi đúng password.
4. **Refresh token cũ dùng lại được không?** Luồng refresh thay hash bằng token mới; token cũ không còn khớp session.
5. **Quên mật khẩu có báo email không tồn tại?** Không; response chung giảm lộ danh sách tài khoản.
6. **`ProtectedRoute` có bảo vệ API không?** Không. Đây là điều hướng frontend; middleware backend là ranh giới bảo mật.
7. **Moderator có đổi role user hoặc giá VIP không?** Không theo quyền hiện tại; các route này yêu cầu Admin.

## 3. Bình luận phim

### 3.1. Phân biệt đúng hệ dữ liệu

Bình luận bên phim/tập nằm trong `comments` và vote trong `movie_comment_votes`. Bình luận dưới bài Cộng đồng nằm trong `community_post_comments` và các collection vote riêng. Hai nơi có thể dùng chung [UnifiedComment.jsx](../frontend/src/components/community/UnifiedComment.jsx) để hiển thị, nhưng **không dùng chung API hay collection**. Rating/review phim là nghiệp vụ lân cận, không nhận toàn bộ module rating.

### 3.2. Luồng nghiệp vụ

[CommentSection.jsx](../frontend/src/components/streamingPage/CommentSection.jsx) tải danh sách theo phim/tập, phân trang và xử lý deep link; [MovieCommentItem.jsx](../frontend/src/components/streamingPage/MovieCommentItem.jsx) hiển thị reply, vote, sửa/xóa/báo cáo. [commentRequest.js](../frontend/src/utils/commentRequest.js) chọn JSON hoặc `FormData` khi có ảnh và gắn danh tính request để tránh tạo trùng khi gửi lại.

[community.routes.js](../backend-node/src/modules/community/community.routes.js) chứa `POST /api/v1/productions/:productionId/comments`, `PUT /api/v1/comments/:commentId/vote`, `POST /api/v1/comments/:commentId/reports`, `PATCH` và `DELETE /api/v1/comments/:commentId`. Route ghi yêu cầu đăng nhập; backend kiểm ngữ cảnh phim/tập, quyền sửa/xóa của chủ bình luận hoặc staff, nội dung, ảnh và chống gửi trùng. [comment-media.js](../backend-node/src/modules/community/comment-media.js) cùng [post-images.js](../backend-node/src/modules/community/post-images.js) xử lý ảnh. Những thay đổi bình luận của Dư gồm reply/vote/report, ảnh và UI dùng chung; không nhận toàn bộ trang xem phim có từ trước.

Trong thao tác phù hợp, comment/vote có thể gọi [points.service.js](../backend-node/src/modules/community/points.service.js), reply có thể gọi [notification.service.js](../backend-node/src/modules/community/notification.service.js). Khi xóa/kiểm duyệt, điểm tương ứng có thể được hoàn bằng giao dịch âm. Deep link thông báo mang `commentId`; trang đích mở đúng phim/tập rồi tìm bình luận, còn dữ liệu bình luận vẫn do API bình luận cấp.

### 3.3. Câu hỏi vấn đáp

1. **Tại sao hai loại bình luận không gộp?** Chúng có cha và quyền xem khác nhau: phim/tập so với bài Community. UI chung chỉ là tái sử dụng cách hiển thị.
2. **Người dùng sửa bình luận của người khác được không?** Route ghi kiểm danh tính/tác giả hoặc quyền staff theo thao tác, không tin nút ẩn trên UI.
3. **Gửi lại cùng bình luận vì mạng chập chờn thì sao?** Client tạo danh tính request; backend dùng [comment-idempotency.js](../backend-node/src/modules/community/comment-idempotency.js) để tránh tạo bản ghi kép.
4. **Ảnh bình luận được kiểm ở đâu?** Backend kiểm loại/kích thước và nội dung ảnh trước khi lưu; `FormData` chỉ là cách truyền từ frontend.
5. **Reply tới người nào được thông báo?** Service xác định người nhận theo bình luận cha/ngữ cảnh và bỏ trường hợp tự thông báo.

## 4. Hệ thống thông báo

### 4.1. Nguồn phát, lưu và nhận

Các nguồn sự kiện là reply, mention, like/follow, auth, VIP và tập mới. [notification.service.js](../backend-node/src/modules/community/notification.service.js) tạo `notifications` với `user_id`, loại, nội dung, `redirect_url`, `is_read`, `deduplication_key`; unique index trên khóa chống trùng. [notification-preferences.js](../backend-node/src/modules/community/notification-preferences.js) quyết định loại nào được nhận. [mention.service.js](../backend-node/src/modules/community/mention.service.js) và [like-notification.service.js](../backend-node/src/modules/community/like-notification.service.js) xử lý nhắc tên/like. Job tập mới và VIP hết hạn nằm ở [episode-notification.job.js](../backend-node/src/modules/community/episode-notification.job.js) và [vip-expiration.job.js](../backend-node/src/modules/community/vip-expiration.job.js).

**Thứ tự quan trọng:** tạo bản ghi trong DB → transaction hoàn tất nếu có → phát `notification:new` vào room người nhận. Nếu không có socket hoặc bị mất kết nối, [NotificationBell.jsx](../frontend/src/components/NotificationBell.jsx) vẫn tải lại từ API khi kết nối lại hoặc khi cửa sổ được focus. Socket là tín hiệu để tải trạng thái mới, không phải nguồn dữ liệu duy nhất.

[server.js](../backend-node/src/server.js) tạo namespace `/notifications`, xác thực socket, đưa kết nối vào room `user:<id>`. [community.routes.js](../backend-node/src/modules/community/community.routes.js) cung cấp `/api/v1/notifications`, `/unread-count`, `/preferences`, đánh dấu đã đọc và xóa. Tất cả truy vấn dùng `req.user.id`, vì client không được chọn hộp thư của người khác. [NotificationsPage.jsx](../frontend/src/modules/community/NotificationsPage.jsx) là hộp thư đầy đủ; Bell chỉ hiển thị vài mục gần nhất.

### 4.2. Tình huống cần luyện

- Một reply được gửi hai lần: khóa dedup giúp tránh hai thông báo cho cùng sự kiện/người nhận.
- Người nhận đang offline: bản ghi vẫn còn trong MongoDB để tải khi online.
- Socket báo có thay đổi nhưng UI chậm: Bell gọi API lấy số chưa đọc và danh sách chuẩn.
- Link từ reply ở tập phim: `redirect_url` có đường tới tập cùng `commentId`; UI trang đích xử lý vị trí bình luận.
- Người dùng tắt một loại thông báo: service kiểm preference trước khi tạo bản ghi.

### 4.3. Câu hỏi vấn đáp

1. **Vì sao phải lưu DB trước khi emit?** Để người nhận tải lại được và không nhận sự kiện cho dữ liệu chưa commit.
2. **Socket mất thì có mất thông báo không?** Không, nếu bản ghi đã lưu; UI tải lại qua API.
3. **Làm sao không đọc hộp thư người khác?** Backend lọc `notifications.user_id` theo `req.user.id` đã xác thực.
4. **Vì sao có deduplication key?** Một sự kiện bị retry không tạo hai thông báo giống nhau.
5. **Em có làm chức năng phát hành tập phim không?** Không; job thông báo chỉ nhận sự kiện/dữ liệu từ module tập phim.

## 5. VIP và thanh toán chuyển khoản duyệt thủ công

### 5.1. Trạng thái đơn và quyền

[VipPage.jsx](../frontend/src/modules/vip/VipPage.jsx) cho người dùng xem gói và đơn. [VipPaymentsAdminPage.jsx](../frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx) cho staff xem và xét duyệt. [vip-payment.routes.js](../backend-node/src/modules/payments/vip-payment.routes.js) chứa nghiệp vụ; [vip-payment.service.js](../backend-node/src/modules/payments/vip-payment.service.js) tính tháng lịch, mã đơn, cấu hình ngân hàng và QR. Route chỉ hoạt động trong chế độ MongoDB.

```mermaid
stateDiagram-v2
  [*] --> PENDING: Người dùng tạo đơn
  PENDING --> WAITING_REVIEW: Người dùng báo đã chuyển
  WAITING_REVIEW --> PAID: Staff duyệt
  WAITING_REVIEW --> REJECTED: Staff từ chối
```

`GET /api/v1/vip/plans` trả gói đang bán; `POST /vip/orders` tạo đơn `PENDING` trong `transactions` với **snapshot** tên gói, giá và ngân hàng. Snapshot giữ giá đơn cũ nếu giá gói về sau đổi. User chỉ xem/gửi đơn của mình; `POST /vip/orders/:id/submit` dùng điều kiện `user_id` và trạng thái `PENDING` để chuyển `WAITING_REVIEW`. Nút “đã chuyển” là lời báo của user, **không phải xác minh tiền đã về ngân hàng**.

Staff gọi `POST /api/v1/admin/vip-payments/orders/:id/review`. Backend chỉ nhận đơn `WAITING_REVIEW`. Khi duyệt, transaction đổi trạng thái `PAID`, cập nhật `users.vip_expires_at`, tạo `user_subscriptions`, ghi lịch sử và thông báo. Nếu user còn VIP, thời hạn mới cộng từ hạn cũ; nếu đã hết, cộng từ hiện tại. Từ chối chuyển `REJECTED` và lưu lý do. Điều kiện trạng thái trong update giúp hai lượt duyệt không cùng có hiệu lực. Sau commit mới, Admin và Moderator được xét duyệt; chỉ Admin sửa gói/giá qua `PUT /admin/vip-payments/plans/:id`.

QR `DEMO` xuất hiện khi không đủ cấu hình ngân hàng thật; QR hỗ trợ điền thông tin chuyển khoản, không có webhook xác nhận tiền tự động. Quyền xem nội dung VIP dựa trên thời hạn user, nhưng phần playback/entitlement là phụ thuộc của thành viên khác. **VIP thưởng bảng xếp hạng** là luồng riêng ở module 6, không phải một đơn chuyển khoản được duyệt.

### 5.2. Câu hỏi vấn đáp

1. **`PAID` do ai xác nhận?** Staff duyệt thủ công sau khi kiểm tra giao dịch ngoài hệ thống; không phải ngân hàng gửi webhook.
2. **Tại sao lưu giá snapshot?** Đơn cần giữ giá/chi tiết tại thời điểm tạo dù admin đổi gói sau đó.
3. **Hai staff cùng duyệt một đơn thì sao?** Route lọc `WAITING_REVIEW` trong transaction và update có điều kiện trạng thái; lượt sau không còn đơn chờ và nhận 409.
4. **Gia hạn VIP tính từ đâu?** Từ hạn cũ nếu còn hiệu lực, ngược lại từ thời điểm duyệt.
5. **Moderator sửa giá gói được không?** Không. Staff duyệt đơn; route sửa gói yêu cầu Admin.

## 6. Cộng đồng: bài viết, điểm, nhiệm vụ và kiểm duyệt

### 6.1. Bài viết và tương tác

[CommunityPage.jsx](../frontend/src/modules/community/CommunityPage.jsx) hiển thị feed/chi tiết/bài đã lưu; [CommunityComposer.jsx](../frontend/src/modules/community/CommunityComposer.jsx) tạo bài; [PostComments.jsx](../frontend/src/modules/community/PostComments.jsx) xử lý bình luận bài. [posts.routes.js](../backend-node/src/modules/community/posts.routes.js) phục vụ `GET/POST /api/v1/community/posts`, chi tiết/sửa/xóa, `with-images`, vote, poll-vote, save, bình luận và report. Cùng router được ghép vào `/api/v1/scene-questions`; trường `content_type='scene_question'` tách câu hỏi cảnh phim khỏi feed bài thường. Câu hỏi cảnh giữ một field câu hỏi, không dùng spoiler control cho phần trả lời.

`community_posts` là dữ liệu gốc; bình luận ở `community_post_comments`, vote/saved/poll ở collection phụ. Route đọc có thể dùng `optionalAuth` để biết người xem; route ghi dùng `requireAuth`, kiểm visibility/trạng thái/chủ sở hữu hoặc staff. Những cập nhật nhiều collection hoặc bộ đếm dùng transaction. [community.schema.js](../backend-node/src/modules/community/community.schema.js) khai báo validator/index; không suy từ schema rằng mọi chức năng nhóm đã hoàn thiện. Ảnh đi qua [post-images.js](../backend-node/src/modules/community/post-images.js) và [ContentImages.jsx](../frontend/src/components/community/ContentImages.jsx); URL R2 công khai khiến route hạn chế dùng ảnh cho bài chỉ dành cho thành viên nhóm.

Hồ sơ và follow ở [profiles.routes.js](../backend-node/src/modules/community/profiles.routes.js): chủ tài khoản sửa `/me`, người xem đọc DTO công khai, follow/unfollow kiểm phiên/tài khoản đích và chống tự follow. Feed theo dõi và hoạt động cần áp dụng lại quyền xem bài; có hồ sơ công khai không có nghĩa tất cả bài của tác giả đều công khai.

### 6.2. Điểm và nhiệm vụ

[points.service.js](../backend-node/src/modules/community/points.service.js) chứa quy tắc mặc định và `awardPoint`/`reversePoints`; [points.routes.js](../backend-node/src/modules/community/points.routes.js) có điểm cá nhân, lịch sử, leaderboard và API Admin. Route bài/bình luận/vote gọi cộng điểm theo loại và ID nguồn. `point_transactions` là sổ giao dịch; khóa idempotency chặn cộng lặp, `point_daily_quotas` giới hạn theo ngày. Khi nội dung bị xóa/kiểm duyệt, `reversePoints` tạo giao dịch âm tham chiếu sự kiện gốc, giữ lịch sử thay vì xóa điểm cũ.

[quests.service.js](../backend-node/src/modules/community/quests.service.js) tính tiến độ nhiệm vụ ngày/tuần từ giao dịch điểm hợp lệ; [quests.routes.js](../backend-node/src/modules/community/quests.routes.js) trả `/quests/me` và `POST /quests/:id/claim`. Claim kiểm lại điều kiện trong transaction rồi ghi `quest_claims` và điểm thưởng; UI không tự quyết định đã đạt. Admin có thể sửa định nghĩa nhiệm vụ. [QuestsPage.jsx](../frontend/src/modules/community/QuestsPage.jsx) và [LeaderboardPage.jsx](../frontend/src/modules/community/LeaderboardPage.jsx) trình bày tiến độ, lịch sử và xếp hạng.

Leaderboard dùng tháng theo múi giờ `Asia/Ho_Chi_Minh`. `closeMonth` chỉ chốt sau khi tháng kết thúc và tạo bản ghi `monthly_leaderboards`/`monthly_vip_rewards` ở trạng thái chờ. Admin duyệt hoặc loại phần thưởng; chỉ khi duyệt hợp lệ mới cấp VIP/huy hiệu. `POINTS_MONTH_CLOSE_ENABLED` điều khiển job tự chốt ở [server.js](../backend-node/src/server.js); không nên nói chức năng tự động đã chạy ở production chỉ vì có source. Admin cũng có các API điều chỉnh điểm, cờ gian lận và audit; Moderator không được tự quyết định phần thưởng/điểm Admin.

### 6.3. Report và kiểm duyệt

[moderation.routes.js](../backend-node/src/modules/community/moderation.routes.js) nhận báo cáo và cung cấp hàng chờ cho staff; [moderation.service.js](../backend-node/src/modules/community/moderation.service.js) kiểm target/reason, chống báo cáo trùng và xử lý `dismiss`, `hide`, `delete`, `warn`, `lock`. Khi xử lý, transaction cập nhật report/nội dung hoặc tài khoản, `moderation_audit`, hoàn điểm thích hợp và tạo thông báo. Sau commit `6680b9c`, Moderator có quyền xử lý nội dung theo use case nhưng không xử lý tài khoản Admin/Moderator qua report; cờ gian lận Points vẫn là quyền Admin. [ModerationAdminPage.jsx](../frontend/src/admin/community/ModerationAdminPage.jsx) là UI hàng chờ, còn các file admin nội dung tích hợp vào hệ quản trị dùng chung.

`moderation_locked_until` được middleware auth đọc ở request sau; khóa tạm không đồng nghĩa xóa user hoặc tự hủy hạn VIP. Báo cáo bình luận phim có `comment_source='movie'`, báo cáo bình luận bài có nguồn Community/scene; service tìm đúng collection. Với bài riêng tư, không được mở dữ liệu chỉ vì có một report ID.

### 6.4. Câu hỏi vấn đáp

1. **Feed bài thường và câu hỏi cảnh phim khác nhau thế nào?** Cùng nền dữ liệu/router nhưng phân loại bằng `content_type` và route/UX riêng; câu hỏi cảnh không lẫn vào feed thường.
2. **Một vote gửi lại có cộng điểm hai lần không?** Khóa định danh vote/điểm và điều kiện cập nhật ngăn hiệu quả kép; phải giải thích theo hành động cụ thể, không chỉ dựa vào nút UI.
3. **Xóa bài thì điểm mất thế nào?** Ghi transaction âm tham chiếu điểm trước, giữ lịch sử để audit.
4. **Tại sao claim quest kiểm lại trên server?** Tiến độ UI có thể cũ hoặc bị giả; server tính lại và ghi claim trong transaction.
5. **Đứng hạng nhất có tự có VIP không?** Không. Chốt tháng tạo hồ sơ thưởng chờ Admin xét duyệt.
6. **Chốt tháng nào?** Tháng theo giờ Việt Nam và chỉ sau khi tháng đó kết thúc; job còn tùy cờ cấu hình.
7. **Moderator có khóa tài khoản Admin qua report không?** Không; service chặn xử lý tài khoản staff theo quyền hiện tại.
8. **Report bình luận phim và report bình luận bài khác nhau ở đâu?** `comment_source` xác định collection và ngữ cảnh/quyền xem tương ứng.

## 7. Ba bài trình bày miệng để tự luyện

**Bài 1 — “Em làm bảo mật như thế nào?”** Nói trong 90 giây: frontend gửi credential; backend validate/rate limit; bcrypt xác minh password; MFA tạo challenge nếu bật; session DB và refresh cookie; access JWT ngắn hạn; mỗi request kiểm session/user/role hiện tại; đổi mật khẩu hoặc logout thu hồi session. Kết lại bằng một trường hợp: JWT còn hạn nhưng session bị thu hồi thì API trả 401.

**Bài 2 — “Bình luận, điểm và thông báo liên hệ ra sao?”** Nói trong 90 giây: route xác thực và kiểm quyền/ngữ cảnh → ghi comment → cộng điểm bằng khóa nguồn/chống trùng → chọn người nhận và ghi notification → commit rồi mới emit socket → UI đọc API để hiển thị. Xóa/kiểm duyệt thì hoàn điểm bằng giao dịch âm. Nhấn mạnh bình luận phim và bài Cộng đồng là hai collection.

**Bài 3 — “VIP thanh toán và VIP thưởng khác nhau thế nào?”** Nói trong 90 giây: thanh toán tạo `transactions` `PENDING`, user gửi thành `WAITING_REVIEW`, staff duyệt trong transaction mới thành `PAID` và gia hạn; QR không xác nhận tiền. VIP thưởng xuất phát từ leaderboard tháng đã chốt, Admin duyệt hồ sơ thưởng rồi cấp. Cả hai có thể cập nhật hạn VIP nhưng nguồn và audit khác nhau.

## 8. Thứ tự đọc source khi ôn

1. Đọc [app.js](../backend-node/src/app.js) và [route.jsx](../frontend/src/routes/route.jsx) để biết URL nào ghép vào đâu.
2. Đọc [api.js](../frontend/src/services/api.js), [AuthContext.jsx](../frontend/src/context/AuthContext.jsx), [auth.middleware.js](../backend-node/src/core/middleware/auth.middleware.js) để hiểu session xuyên suốt.
3. Với mỗi module, mở UI → route → service theo bảng file trong [DU_NHIEM_VU_VA_FILE.md](DU_NHIEM_VU_VA_FILE.md); tự vẽ lại dữ liệu vào/ra.
4. Tự trả lời các câu hỏi phía trên **không nhìn tài liệu**, rồi mở đúng file kiểm lại câu còn mơ hồ.
5. Trước ngày vấn đáp, kiểm tra `git status`/HEAD và những thay đổi mới; tài liệu này là ảnh chụp source ở `67e205e`, không tự cập nhật theo nhánh.

## 9. Giới hạn của tài liệu

Đây là tài liệu học dựa trên source/Git và phạm vi nhiệm vụ Dư đã xác nhận. Không có kết quả chạy API, database, upload R2, email, socket hoặc trình duyệt mới trong lượt soạn. Các integration smoke ở repo là bằng chứng kiểm tra tại môi trường/lần chạy tương ứng, không tự chứng minh production. Khi thầy hỏi “đã triển khai thật chưa?”, cần tách rõ **có mã nguồn**, **đã test trong môi trường cụ thể**, **đã chạy Docker**, và **đã xác nhận production**.
