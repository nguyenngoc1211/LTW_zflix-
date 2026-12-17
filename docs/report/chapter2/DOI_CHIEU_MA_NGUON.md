# Đối chiếu mã nguồn cho Chương 2 ZFLIX

## Mốc khảo sát và phạm vi

- Nhánh cục bộ: `Du`; commit tại lúc khảo sát: `0bc2732` (`thich`). Chưa thực hiện `git fetch`, vì vậy chỉ xác minh bản checkout cục bộ, không khẳng định đây là HEAD mới nhất trên remote.
- `docker-compose.yml` đặt `DATA_STORE=mongodb`; `backend-node/src/core/database/mongo.js` dùng MongoDB Node driver. Các đường SQL cũ còn trong repository không được coi là kho dữ liệu đang chạy theo cấu hình này.
- Không tìm thấy DOCX mẫu của trường hoặc Chương 1 đầy đủ trong repository. `docs/ZFLIX_PERSONAL_REPORT.md` có phần Chương 1 cá nhân và được dùng để thống nhất một số thuật ngữ; mô tả kỹ thuật luôn đối chiếu lại mã nguồn.
- Chỉ đọc mã nguồn, không sửa ứng dụng; các thay đổi có sẵn trước tác vụ được giữ nguyên.

## Tuyến mã nguồn theo nhóm

| Nhóm | Backend/API | Frontend/dữ liệu |
|---|---|---|
| Người dùng | `backend-node/src/modules/auth/auth.routes.js`, `backend-node/src/modules/admin/admin.routes.js`, `backend-node/src/modules/profile/avatar.routes.js` | `frontend/src/modules/auth/RegisterPage.jsx`, `ProfilePage.jsx`, `frontend/src/admin/users/UsersAdminPage.jsx`; `users` |
| Bảo mật | `backend-node/src/modules/auth/auth.mongo.service.js`, `mfa.js`, `backend-node/src/core/middleware/auth.middleware.js`, `backend-node/src/config/security.config.js` | `frontend/src/modules/auth/AccountSecurityPage.jsx`, `LoginPage.jsx`, `frontend/src/context/auth-context.js`; `auth_sessions`, `password_reset_tokens`, `auth_mfa_challenges`, `auth_mfa_recovery_codes`, `security_events` |
| Bình luận phim | `backend-node/src/modules/community/community.routes.js`, `comment-media.js`, `comment-idempotency.js` | `frontend/src/components/community/UnifiedComment.jsx`; `comments`, `movie_comment_votes`, báo cáo có `comment_source='movie'` |
| Thông báo | `backend-node/src/modules/community/notification.service.js`, `community.routes.js`, `episode-notification.job.js`, `backend-node/src/server.js` | `frontend/src/modules/community/NotificationsPage.jsx`, `frontend/src/modules/auth/NotificationPreferencesSection.jsx`; `notifications`, `notification_jobs` |
| VIP | `backend-node/src/modules/payments/vip-payment.routes.js`, `vip-payment.service.js`, `backend-node/src/modules/community/vip-expiration.job.js` | `frontend/src/modules/vip/VipPage.jsx`, `frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx`; `subscription_plans`, `transactions`, `user_subscriptions` |
| Bài và hồ sơ cộng đồng | `backend-node/src/modules/community/posts.routes.js`, `profiles.routes.js`, `post-images.js`, `community.schema.js` | `frontend/src/modules/community/CommunityPage.jsx`, `CommunityComposer.jsx`, `PostComments.jsx`, `CommunityProfilePage.jsx`; `community_posts`, `community_post_comments`, các collection vote/follow/save |
| Điểm, nhiệm vụ, hạng | `backend-node/src/modules/community/points.service.js`, `points.routes.js`, `quests.service.js`, `quests.routes.js` | `frontend/src/modules/community/QuestsPage.jsx`, `LeaderboardPage.jsx`, `frontend/src/admin/community/PointsAdminPage.jsx`, `QuestsAdminPage.jsx`; `point_transactions`, `quest_claims`, `monthly_leaderboards`, `monthly_vip_rewards` |
| Kiểm duyệt | `backend-node/src/modules/community/moderation.service.js`, `moderation.routes.js` | `frontend/src/admin/community/ModerationAdminPage.jsx`; `community_reports`, `moderation_audit` |

## API và quy tắc được xác minh

- Tiền tố route xem ở `backend-node/src/app.js`. Auth: `/api/v1/auth/register`, `/login`, `/refresh-token`, `/logout`, `/sessions`, `/forgot-password`, `/reset-password`, `/me`; các tuyến MFA trong `auth.routes.js`.
- Hồ sơ cá nhân hiện có hiển thị username/email và cho đổi avatar qua `PUT /api/v1/profile/avatar`; route này cần cấu hình R2 đầy đủ. Hồ sơ cộng đồng sửa `displayName`/`bio` qua `PATCH /api/v1/community/users/me`. Chưa thấy giao diện/API cho người dùng tự sửa username/email trong luồng này.
- Bình luận phim: `GET/POST /api/v1/productions/:productionId/comments`, `PATCH/DELETE /api/v1/comments/:commentId`, `PUT /api/v1/comments/:commentId/vote`, `POST /api/v1/comments/:commentId/reports`.
- Thông báo: `/api/v1/notifications`, `/unread-count`, `/:notificationId/read`, `/read-all`, `/preferences` trong `community.routes.js`; namespace Socket.IO `/notifications` ở `server.js`.
- VIP: `/api/v1/vip/plans`, `/orders`, `/orders/:id/submit`; admin `/api/v1/admin/vip-payments/orders`, `/orders/:id/review`, `/plans/:id`. `vip-payment.routes.js` cho admin/moderator duyệt đơn, chỉ admin cập nhật gói. Trạng thái chuyển `PENDING → WAITING_REVIEW → PAID/REJECTED`, không có xác nhận ngân hàng tự động.
- Cộng đồng: `/api/v1/community/posts` có feed, bài, bình luận, vote, poll, lưu bài, ảnh và báo cáo trong `posts.routes.js`; hồ sơ/follow ở `/api/v1/community/users` trong `profiles.routes.js`. Bình luận phim và bình luận bài sử dụng collection/vote khác nhau.
- Điểm: `points.service.js` có quy tắc mặc định, hạn mức ngày, fingerprint, idempotency key, giao dịch hoàn; `points.routes.js` có bảng xếp hạng, lịch sử, cấu hình, chốt tháng, duyệt thưởng. Top 1/2/3 mặc định yêu cầu 800/500/300 điểm cho 30/15/7 ngày VIP; Top 4–10 là huy hiệu. `autoApprove: false`; Admin xét duyệt trước khi cấp.
- Nhiệm vụ: `quests.service.js` dùng giao dịch điểm còn hiệu lực để tính tiến độ và transaction để nhận thưởng; `quests.routes.js` có `/me`, `/:id/claim`, achievements và tuyến admin.

## Giới hạn xác minh

- Các sơ đồ được suy ra từ đường gọi và cấu trúc dữ liệu, không phải ảnh đo đạc của runtime. Chưa chạy toàn bộ end-to-end trên MongoDB cho sáu nhóm chức năng trong lượt biên soạn này; Chương 2 không tuyên bố tất cả đã kiểm thử thành công.
- Chưa kiểm chứng cấu hình R2 và dịch vụ email production trên môi trường triển khai. Mã có nhánh local/dev cho ảnh và token reset.
- Không coi schema `community_groups`/`community_members` là bằng chứng của chức năng tạo/quản lý nhóm hoàn chỉnh. Tính năng chụp khung hình trong lúc xem phim đã bị loại khỏi luồng hiện tại theo xác nhận của người dùng; mã schema/route cũ không được trình bày là chức năng đang hoạt động.
- Tên thành viên và phạm vi phân công theo yêu cầu trực tiếp của người dùng; repository không phải nguồn xác minh quyền tác giả của mọi dòng mã.
- Mọi con số điểm/ngưỡng được nêu là giá trị mặc định ở commit khảo sát; `point_settings` cho phép thay đổi.
