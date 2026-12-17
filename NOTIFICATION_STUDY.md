# Học source ZFLIX — Hệ thống thông báo

Phân tích MongoDB trên working tree nhánh `Du` tại `67e205e`. Tài liệu theo dõi thông báo từ sự kiện nghiệp vụ đến hộp thư. Các route tạo tập, tài khoản và VIP được dẫn tại điểm phát sự kiện. `/api/v1` là tiền tố API HTTP.

## 1. Bản đồ file

| Mức | File và dòng | Vai trò |
|---|---|---|
| Chính | [notification.service.js:5](backend-node/src/modules/community/notification.service.js#L5), [community.routes.js:502](backend-node/src/modules/community/community.routes.js#L502) | Ghi thông báo, emit theo room, đọc hộp thư và đổi trạng thái. |
| Chính | [NotificationBell.jsx:10](frontend/src/components/NotificationBell.jsx#L10), [NotificationsPage.jsx:10](frontend/src/modules/community/NotificationsPage.jsx#L10), [server.js:67](backend-node/src/server.js#L67) | Socket, danh sách nhanh, hộp thư đầy đủ và worker. |
| Quan trọng | [notification-preferences.js:3](backend-node/src/modules/community/notification-preferences.js#L3), [NotificationPreferencesSection.jsx:13](frontend/src/modules/auth/NotificationPreferencesSection.jsx#L13) | Mặc định, mapping type sang công tắc và lưu từng tùy chọn. |
| Quan trọng | [mention.service.js:6](backend-node/src/modules/community/mention.service.js#L6), [MentionTextarea.jsx:4](frontend/src/components/community/MentionTextarea.jsx#L4), [like-notification.service.js:8](backend-node/src/modules/community/like-notification.service.js#L8) | Định danh người được nhắc và gộp lượt thích. |
| Quan trọng | [episode-notification.job.js:6](backend-node/src/modules/community/episode-notification.job.js#L6), [vip-expiration.job.js:8](backend-node/src/modules/community/vip-expiration.job.js#L8) | Queue tập mới và mốc nhắc/hết hạn VIP. |
| Tích hợp | [authenticateSocket:52](backend-node/src/modules/watch-party/watch-party.socket.js#L52), [discovery.routes.js:262](backend-node/src/modules/discovery/discovery.routes.js#L262), [vip-payment.routes.js:134](backend-node/src/modules/payments/vip-payment.routes.js#L134), [auth.mongo.service.js:383](backend-node/src/modules/auth/auth.mongo.service.js#L383) | Xác thực bắt tay và nơi tạo sự kiện. |

## 2. Hàm và quyết định xử lý

### 2.1 Service và frontend

| Hàm | Tham số, đầu ra và logic |
|---|---|
| `setNotificationNamespace(namespace)`, `emitStoredNotification(record)`, `emitNotificationRefresh(userId)` tại [dòng 5–11](backend-node/src/modules/community/notification.service.js#L5) | Đăng ký namespace dùng chung. Với record hợp lệ, gửi `notification:new` (bỏ `_id`) đến room user. Refresh chỉ báo `notification:changed`, UI tự gọi HTTP. |
| `ensureNotificationIndexes()` tại [dòng 14–19](backend-node/src/modules/community/notification.service.js#L14) | Cache promise tạo ba index. Xóa cache nếu fail để lần sau có thể thử lại. Caller ghi kèm session cần chuẩn bị index trước khi vào transaction. |
| `createNotification({recipientId,actorId,type,title,message,entityType,entityId,redirectUrl,deduplicationKey,metadata,session,preferences})` tại [dòng 21–37](backend-node/src/modules/community/notification.service.js#L21) | Kiểm tra recipient ID và khóa, xét preference, cấp ID, ghi record unread. Trả record hoặc null khi tắt tùy chọn hay tìm thấy khóa trùng. Không có session thì tự emit ngay sau insert. Có session thì quyền emit ở caller sau khi commit. |
| `directCommentRecipient({parentId,parentAuthorId,postAuthorId,actorId})`, `notifyComment({...})` tại [dòng 39–55](backend-node/src/modules/community/notification.service.js#L39) | Ưu tiên chủ cha nếu reply, chủ bài nếu comment gốc của bài. Loại actor tự tương tác. `notifyComment` nhận actor, ID comment/cha/bài/phim/tập, title/text, scene và session. Tạo type `comment_reply` hoặc `post_comment`, excerpt 120 và đường dẫn đúng entity. |
| `listNotifications(userId,{page,limit,filter})` tại [dòng 57–69](backend-node/src/modules/community/notification.service.js#L57) | Đọc theo owner, phân loại tab, lấy item/total/unread song song. Tổng unread đếm cả hộp thư. Sort ngày và ID giảm dần, trả `{items,total,unread,page,limit,hasMore}`. |
| `notificationPreferenceKey(type)`, `getNotificationPreferences(userId,session)`, `allowsNotification(userId,type,session,knownPreferences)`, `validateNotificationPreferences(body)` tại [dòng 21–42](backend-node/src/modules/community/notification-preferences.js#L21) | Ánh xạ type, đọc user active và phủ giá trị đã lưu lên mặc định, kiểm tra bật/tắt hoặc dùng dữ liệu đã đọc. Validation trả object chỉ gồm key được phép với boolean thật, hoặc null. |
| `NotificationBell()` tại [dòng 10–56](frontend/src/components/NotificationBell.jsx#L10) | Khi user có ID, `refresh()` lấy 8 thông báo và unread count. Mở socket với token hiện tại. Connect, focus và event kích hoạt refresh. `connect_error` thử làm mới phiên theo logic tại dòng 34. `openItem(item)` đánh dấu đọc và mở đích nội bộ. Effect dọn socket và listener khi unmount hoặc đổi user. |
| `NotificationsPage()`, `load()`, `open(item)`, `remove(item)` tại [dòng 10–40](frontend/src/modules/community/NotificationsPage.jsx#L10) | Theo state filter/page lấy danh sách, xử lý lỗi, đọc/xóa target và tải lại. Nghe sự kiện trình duyệt do Bell chuyển tiếp, gửi `notifications:changed` để Bell làm mới sau thao tác. |
| `NotificationPreferencesSection()`, `toggle(key)` tại [dòng 13–55](frontend/src/modules/auth/NotificationPreferencesSection.jsx#L13) | GET khi mount, cập nhật lạc quan một công tắc, PATCH boolean đó, chốt bằng response server. Nếu lỗi, đọc lại server hoặc khôi phục giá trị trước. |

### 2.2 Mention, like và nguồn sự kiện

- `MentionText({text})` render phần khớp mention. `MentionTextarea({value,onChange,...props})` dùng `update(next,cursor)` để tìm phần username trước con trỏ, debounce GET gợi ý, rồi `choose(user)` để chèn tên vào đúng vị trí. Gợi ý hiển thị username/avatar, kết quả cuối do Backend tự resolve từ nội dung đã lưu. [MentionTextarea.jsx:4](frontend/src/components/community/MentionTextarea.jsx#L4)
- `mentionNames(content)` lấy handle ASCII 3–50 ký tự có biên, bỏ trùng và lấy tối đa 20. `resolveMentions(content,session)` tìm user active theo username chính xác, trả danh sách `{id,username}`. `notifyMentions({recipients,actor,contentId,contentType,redirectUrl,excerpt,excludedRecipientId,session})` bỏ actor và người đã là đối tượng direct reply, trả mảng records với khóa theo nội dung và người nhận. Các handler tạo nội dung lưu ID trong `mention_user_ids`. [mention.service.js:6](backend-node/src/modules/community/mention.service.js#L6)
- `notifyLike({recipientId,actor,targetType,targetId,redirectUrl,upvotes,session})` bỏ self-like, kiểm tra preference và đọc mốc actor/target. Trong 24 giờ từ lần phát trước thì dừng. Tạo hoặc cập nhật một item theo mục tiêu/người nhận; khi cập nhật, item trở về unread, timestamp mới. `syncLikeCount({recipientId,targetType,targetId,upvotes,session})` đồng bộ số sau bỏ upvote, xóa item nếu còn 0, giữ trạng thái đọc khi còn số dương. [like-notification.service.js:8](backend-node/src/modules/community/like-notification.service.js#L8)
- Đổi hoặc đặt lại mật khẩu tạo `security` trong cùng transaction nghiệp vụ. Duyệt/từ chối đơn và cấp VIP thủ công tạo `vip`. Theo dõi mới tạo `follow` sau upsert thành công, lỗi thông báo được tách khỏi kết quả follow. Kiểm duyệt cũng ghi thông báo `system`. [auth.mongo.service.js:383](backend-node/src/modules/auth/auth.mongo.service.js#L383), [auth.mongo.service.js:433](backend-node/src/modules/auth/auth.mongo.service.js#L433), [vip-payment.routes.js:134](backend-node/src/modules/payments/vip-payment.routes.js#L134), [admin.system.routes.js:230](backend-node/src/modules/admin/admin.system.routes.js#L230), [profiles.routes.js:80](backend-node/src/modules/community/profiles.routes.js#L80), [moderation.service.js:114](backend-node/src/modules/community/moderation.service.js#L114)
- `notification-preferences.js` có sáu nhóm đều mặc định true. `new_episode → episode_updates`, `comment_reply → comment_replies`, `post_comment → post_comments`, `mention → mentions`, `like → likes`, `vip_reminder → vip_reminders`. `security`, `vip`, `vip_expired`, `follow` và `system` đi theo nhánh không có preference key. [notification-preferences.js:3](backend-node/src/modules/community/notification-preferences.js#L3)

### 2.3 Worker

- `ensureEpisodeNotificationJobIndex()` tạo index cho query hàng đợi. `isPublishableEpisode(episode)` trả true nếu có `video_url` và status khác draft/hidden. `queueEpisodeNotification({episodeId,productionId,batchId,batchComplete,session})` dùng ID theo tập hoặc phim + batch, regex ID batch 8–80 ký tự, `$addToSet` chống lặp episode. Batch đang nhập ở `awaiting_batch`, tập kết thúc đưa sang `pending`. Batch đã đóng từ chối tập mới với 409. [episode-notification.job.js:6](backend-node/src/modules/community/episode-notification.job.js#L6)
- `processEpisodeNotificationJobs()` mỗi lần claim một job pending đến hạn hoặc running hết lease. `claim_token` bảo vệ update của worker cũ, lease 120 giây và heartbeat 30 giây. Tải tập phát hành được và phim, sắp số tập, lấy danh sách tập cũ. Pipeline hợp nhất `watch_history` của tập cũ, `bookmarks` và `production_interests` theo phim rồi group user ID. Hàm trong worker `deliver(userIds)` tải user active theo batch 200, kiểm tra preference, gửi tối đa một item mỗi job/người, đích tập mới nhất. Thành công đánh dấu done; lỗi chuyển pending, lưu lỗi và backoff tối đa một giờ. [episode-notification.job.js:33](backend-node/src/modules/community/episode-notification.job.js#L33)
- `processReminder(users,now,days,lowerBound)` quét tối đa 200 user active trong cửa sổ mốc 7 ngày hoặc 1 ngày, so marker với đúng ngày hết hạn hiện tại. Chỉ phát nhắc nếu nối được subscription active cùng user và cùng `end_date`. `processExpiredVipNotifications()` chạy cả hai mốc rồi tìm VIP hết hạn sau mốc rollout cố định `2026-11-08T00:00:00.000Z`; dùng khóa/marker theo expiry để mỗi hạn chỉ phát một lần. Worker chỉ ghi thông báo và marker. [vip-expiration.job.js:8](backend-node/src/modules/community/vip-expiration.job.js#L8), [vip-expiration.job.js:37](backend-node/src/modules/community/vip-expiration.job.js#L37)
- `server.js` chạy worker tập mỗi 5 giây và VIP mỗi giờ, có chạy nhắc VIP ngay khi bootstrap. Job tập được enqueue khi lưu tập có video trong transaction MongoDB. [server.js:85](backend-node/src/server.js#L85), [discovery.routes.js:262](backend-node/src/modules/discovery/discovery.routes.js#L262)

## 3. API và quyền

| API sau `/api/v1` | Quyền và request | Response MongoDB |
|---|---|---|
| `GET /notifications` | Phiên hợp lệ. Query `page=1,limit=20,filter=all`; trần 10000 và 100. Filter `all/unread/movie/comment/system`. | 200 `{items,total,unread,page,limit,hasMore}`, sai phân trang/filter 400. [route:502](backend-node/src/modules/community/community.routes.js#L502) |
| `GET /notifications/unread-count` | Đăng nhập. | 200 `{unread}`, tính cho owner. [route:531](backend-node/src/modules/community/community.routes.js#L531) |
| `PATCH /notifications/:notificationId/read` | Owner, không body. | 204, giữ `read_at` cũ bằng `$ifNull`, 404 với ID khác owner. [route:546](backend-node/src/modules/community/community.routes.js#L546) |
| `PATCH /notifications/read-all` | Đăng nhập, không body. | 204, updateMany theo owner và `is_read:0`. [route:560](backend-node/src/modules/community/community.routes.js#L560) |
| `DELETE /notifications/:notificationId` | Owner. | 204 hoặc 404. [route:537](backend-node/src/modules/community/community.routes.js#L537) |
| `GET /notifications/preferences`, `PATCH /notifications/preferences` | Đăng nhập. PATCH gửi object con như `{"likes":false}`. | 200 `{preferences}`, 400 nếu key/value sai, 404 nếu user active không tìm thấy. [route:514](backend-node/src/modules/community/community.routes.js#L514) |
| `GET /users/mention-suggestions?q=du` | Đăng nhập, 30/phút, q 1–30 ký tự ASCII cho phép. | 200 `{items:[{id,username,avatar_url}]}`, tối đa 8 theo prefix, 400 nếu sai. [route:21](backend-node/src/modules/community/community.routes.js#L21) |
| `POST /admin/notifications/broadcast` | Admin, `{title,message,redirectUrl?}`. | 201 `{sent}`, 400 thiếu title/message. Ghi thẳng vào Mongo cho user active. [route:211](backend-node/src/modules/admin/admin.moderation.routes.js#L211) |
| Namespace `/notifications` | Handshake `auth.token`, server gắn room `user:<ID>` từ phiên. | `notification:new` mang record, `notification:changed` báo tải lại. [server:67](backend-node/src/server.js#L67) |

## 4. Sơ đồ và luồng

```mermaid
sequenceDiagram
  participant UI as React Chuông và Hộp thư
  participant WS as Socket.IO notifications
  participant API as Express và service
  participant DB as MongoDB
  UI->>WS: Kết nối với access token
  WS->>DB: So phiên và user active
  WS-->>UI: Room của user đã xác thực
  API->>DB: Ghi thay đổi nghiệp vụ và notification
  API->>WS: Emit sau khi ghi hoặc commit
  WS-->>UI: notification:new hoặc notification:changed
  UI->>API: GET items và unread
  API->>DB: Query theo user_id từ phiên
  API-->>UI: Trạng thái hộp thư
  UI->>API: PATCH read hoặc DELETE
  API->>DB: Đổi theo cả id và user_id
```

```mermaid
flowchart LR
  A["Lưu tập hoặc batch"] --> B["notification_jobs"]
  B --> C["Worker claim và chọn tập phát hành"]
  C --> D["watch_history + bookmarks + production_interests"]
  D --> E["Gộp user, xét preference"]
  F["Bình luận, @mention, vote, follow"] --> E
  G["Mốc VIP, bảo mật, quyết định VIP"] --> E
  E --> H["notifications"]
  H --> I["Socket báo UI đọc lại HTTP"]
```

## 5. Dữ liệu MongoDB

| Collection | Document và quan hệ | Index thấy trong source |
|---|---|---|
| `notifications` | `_id=id`, `user_id → users.id`, `actor_id → users.id` hoặc null, `type,title,message,entity_type,entity_id,redirect_url,metadata,is_read,read_at,created_at,deduplication_key`. `entity_type` xác định collection đích. | `{user_id:1,created_at:-1}`, `{user_id:1,is_read:1,created_at:-1}`, unique partial `deduplication_key` dạng string. |
| `notification_jobs` | `_id,type,status,episode_id,episode_ids,production_id,created_at,attempts,claim_token,lease_until,next_retry_at,last_error,completed_at` tùy trạng thái. | `{type:1,status:1,created_at:1}` và khóa `_id`. |
| `notification_like_events` | `_id=targetType:targetId:actor:actorId`, `actor_id,target_type,target_id,last_notified_at`. | Khóa `_id`; cooldown so timestamp, không dùng TTL tại đây. |
| `users`, `auth_sessions`, `user_subscriptions` | Preference lồng trong users, `vip_expires_at` và ba marker `vip_reminder_7_expiry,vip_reminder_1_expiry,vip_expiry_notified_at`. Session nối `user_id` và `sid`; nhắc VIP nối `user_id + end_date`. | Job tạo `{vip_expires_at:1,status:1}`. |
| `episodes,productions,watch_history,bookmarks,production_interests` | Xác định tập hợp phát, phim và đối tượng nhận theo quan hệ tập/phim/người. | Các join/filter dẫn theo worker, chưa kiểm tra index triển khai của collections nguồn. |

## 6. Kỹ thuật và bảo mật

- **Room theo user.** `authenticateSocket` xác minh JWT theo thuật toán cấu hình, lấy `sub/sid`, đối chiếu session chưa revoke và hai hạn, kiểm tra user active rồi gắn `socket.data.userId`. Client chỉ gửi token khi bắt tay. [watch-party.socket.js:52](backend-node/src/modules/watch-party/watch-party.socket.js#L52)
- **Ghi trước, báo sau.** Sự kiện socket làm mới giao diện nhanh. MongoDB cho phép lấy lại item khi mất kết nối; client refresh khi reconnect hoặc focus. Phiên HTTP vẫn kiểm owner, riêng từng request.
- **Ba lớp chống spam theo nghiệp vụ.** Unique key chống lặp cùng sự kiện, loại tự tương tác và loại người nhận trùng giữa reply/mention, gộp lượt thích với cooldown theo actor. Rate limit gợi ý username giảm quét endpoint, còn giới hạn 20 mention giảm độ mở rộng người nhận trên một nội dung.
- **Lease và retry.** Atomic claim cùng token tránh hai worker xử lý cùng quyền cập nhật job. Dedupe theo job/người giữ số lượng thông báo ổn định khi worker phát dở và retry.

## 7. Ví dụ và code

A bình luận bài của B và nhắc `@du @du @linh`. Nếu `du` là B, B nhận thông báo bình luận theo preference tương ứng, còn Linh nhận một mention nếu tài khoản active và bật mentions. Khi tắt mention, API lưu bài/bình luận vẫn có thể thành công vì `createNotification` trả null. Ví dụ sau tách ghi DB khỏi emit theo session.

```js
try { await collection.insertOne(record, session ? { session } : undefined); }
catch (error) {
  if (error.code === 11000 && await collection.findOne({ deduplication_key: deduplicationKey })) return null;
  throw error;
}
if (!session) emitStoredNotification(record);
```

[notification.service.js, dòng 30–35](backend-node/src/modules/community/notification.service.js#L30)

## 8. Câu hỏi bảo vệ

1. **Tại sao dùng cả Socket.IO và REST?** Socket giúp phản hồi sớm. REST truy vấn MongoDB cho nội dung, số unread và dữ liệu khi lỡ event.
2. **Tắt lượt thích có tắt thông báo bảo mật?** Không. Key `likes` chỉ áp cho `like`; `security` đi qua nhánh luôn cho gửi.
3. **Đổi tên hiển thị có làm mất mention đã gửi không?** ID người nhận được xác định lúc tạo và lưu trong dữ liệu, độc lập với tên hiển thị.
4. **Nếu tiến trình chết giữa batch tập mới?** Job running được claim lại khi lease hết. Job có thể gửi lại thử cho các user đã xử lý; unique key loại bản trùng còn trong hộp thư.
5. **Hai lượt thích thì có hai item?** Thông báo gom theo target/người nhận. Actor mới hợp lệ cập nhật item cũ và có thể biến item đã đọc thành unread.
6. **Job hết VIP thay đổi ngày hết hạn thế nào?** Đọc điều kiện thời gian và ghi marker cùng thông báo. Quyền VIP được tính từ thời hạn.

## 9. Demo và kiểm thử

| Demo | Kỳ vọng từ code |
|---|---|
| Hai phiên A/B | A reply B. B nhận socket và thấy item. A dùng ID item của B để read/delete nhận 404. |
| Mất kết nối | Tắt mạng B hoặc đóng tab, tạo sự kiện từ A rồi mở lại B. HTTP lấy item và unread đã lưu. |
| Tùy chọn và mention | Tắt `mentions` cho B, tạo mention mới; ghi nội dung thành công và không phát mention. Bật lại, thử mention hai lần trong cùng text, đếm một item. |
| Like | A upvote, B đọc item, C upvote, item gộp thành unread. A bỏ và bấm lại trong 24h để kiểm cooldown. |
| Tập mới | Một user có cả ba dấu hiệu theo dõi, user khác opt out. Đóng batch 2 tập, user đầu nhận một item dẫn tới tập mới nhất. |
| VIP và bảo mật | Dùng fixture trong cửa sổ 7/1 ngày và subscription tương ứng. Tắt nhắc VIP, xác nhận thông báo hết hạn/giao dịch/bảo mật vẫn theo type riêng. |

Xem [notification-p0-smoke.js](backend-node/integration/notification-p0-smoke.js), [notification-p1-smoke.js](backend-node/integration/notification-p1-smoke.js), [notification-p1-rules.test.js](backend-node/test/notification-p1-rules.test.js). Kịch bản cần database kiểm thử riêng. Tài liệu dựa trên kiểm tra tĩnh.

## 10. Giới hạn quan sát được

- Namespace gắn room ở lúc kết nối. Đoạn đăng ký hiện tại không có bước kiểm lại session cho từng lần server push và không cấu hình adapter dùng chung nhiều tiến trình tại điểm khởi tạo.
- MongoDB đọc unread nhận cả `0/false`, còn read-all lọc đúng `0`. Fixture kiểu boolean `false` cần kiểm tra riêng.
- Batch `awaiting_batch` cần producer đánh dấu hoàn tất. Worker chỉ chọn pending và running hết lease.
- Bỏ và follow lại có thể tạo sự kiện mới vì khóa follow có timestamp. Follow hiện không có công tắc riêng hay cooldown như like.
- Broadcast Mongo ghi từng người trong vòng lặp, thiếu dedupe và emit theo room tại handler này. Một lỗi ở giữa có thể để lại phần đã ghi.
- Mention phim và thông báo reply có thể dùng đích khác nhau. Reply có tập dùng `/watch-episode/:id` còn đường mention phim đang truyền `/movies/:id?commentId=...`. Cần demo link của comment theo tập với cả hai loại thông báo.
