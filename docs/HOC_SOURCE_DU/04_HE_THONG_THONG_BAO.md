# Học source ZFLIX về hệ thống thông báo


## Cách sử dụng tài liệu này

Đọc phần khái niệm trước, sau đó mở UI rồi lần theo request tới route, middleware, service và collection. Mỗi khi gặp một hàm, tự trả lời: ai gọi, nhận gì, kiểm gì, đọc/ghi đâu, trả gì, lỗi nào có thể xảy ra và hiệu quả nào được giữ nếu request bị gửi lại. Bảng tên hàm giúp tìm source; phần giải thích luồng giúp hiểu vì sao có các bước đó.

Ảnh chụp source là working tree nhánh `Du`, HEAD `67e205e`, ngày 08/12/2026, có thay đổi chưa commit. Compose khai báo MongoDB; chưa kiểm cấu hình tiến trình chạy. Ví dụ ID, tài khoản và số tiền là minh họa có ghi rõ, không phải dữ liệu được truy vấn từ DB. Các kịch bản demo là kỳ vọng theo source. Lần biên soạn này không chạy API, test nghiệp vụ, Docker, job nền hoặc ghi database.

Theo hai tài liệu nhiệm vụ đã cung cấp, đây là phạm vi học phần việc và tích hợp của Dư. Một file dùng chung có thể có mã của nhiều thành viên. Không lấy tên file, commit tích hợp hoặc việc đọc được source làm bằng chứng sở hữu toàn bộ module; Hero Banner không thuộc phạm vi nhiệm vụ cá nhân.


## Kiến thức nền về sự kiện và hộp thư

Thông báo có hai phần: dữ liệu bền vững trong MongoDB và tín hiệu realtime qua Socket.IO. Sự kiện socket có thể bị lỡ khi người dùng offline, vì vậy UI vẫn đọc REST API để lấy danh sách/số chưa đọc. Không dùng việc socket connect thành công làm bằng chứng notification đã được lưu.

Recipient là người nhận; actor là người gây ra sự kiện; entity là nội dung liên quan. Một comment của B trả lời A thì B là actor, A là recipient, comment là entity. Redirect URL quyết định khi bấm thông báo sẽ mở trang nào; nó không tự cấp quyền đọc nội dung đích.

Deduplication key là định danh nghiệp vụ của một lần thông báo. Cùng event/recipient bị retry phải dùng cùng khóa. Like lại cần gộp theo mục tiêu và có cooldown theo actor; không thể chỉ dùng một công thức key cho tất cả loại sự kiện.

Room `user:<id>` là kênh đẩy tới các kết nối của một tài khoản. Server lấy ID từ token/session, không nhận room tự chọn của client. Phân quyền REST vẫn chạy từng request; socket hiện kiểm ở handshake, không thể suy cơ chế kiểm lại giống HTTP cho mọi lần push.

Job là document theo dõi việc gửi nền. Lease là thời gian worker giữ quyền xử lý, claim_token phân biệt lượt xử lý mới với worker cũ, heartbeat gia hạn quyền và retry/backoff cho phép thử lại khi lỗi. Đây là các lớp phối hợp, không tự làm việc gửi tới mọi người thành một transaction duy nhất.

## 1. Bản đồ file

| Mức | File và dòng | Vai trò |
|---|---|---|
| Chính | [notification.service.js:5](../../backend-node/src/modules/community/notification.service.js#L5), [community.routes.js:502](../../backend-node/src/modules/community/community.routes.js#L502) | Ghi thông báo, emit theo room, đọc hộp thư và đổi trạng thái. |
| Chính | [NotificationBell.jsx:10](../../frontend/src/components/NotificationBell.jsx#L10), [NotificationsPage.jsx:10](../../frontend/src/modules/community/NotificationsPage.jsx#L10), [server.js:67](../../backend-node/src/server.js#L67) | Socket, danh sách nhanh, hộp thư đầy đủ và worker. |
| Quan trọng | [notification-preferences.js:3](../../backend-node/src/modules/community/notification-preferences.js#L3), [NotificationPreferencesSection.jsx:13](../../frontend/src/modules/auth/NotificationPreferencesSection.jsx#L13) | Mặc định, mapping type sang công tắc và lưu từng tùy chọn. |
| Quan trọng | [mention.service.js:6](../../backend-node/src/modules/community/mention.service.js#L6), [MentionTextarea.jsx:4](../../frontend/src/components/community/MentionTextarea.jsx#L4), [like-notification.service.js:8](../../backend-node/src/modules/community/like-notification.service.js#L8) | Định danh người được nhắc và gộp lượt thích. |
| Quan trọng | [episode-notification.job.js:6](../../backend-node/src/modules/community/episode-notification.job.js#L6), [vip-expiration.job.js:8](../../backend-node/src/modules/community/vip-expiration.job.js#L8) | Queue tập mới và mốc nhắc/hết hạn VIP. |
| Tích hợp | [authenticateSocket:52](../../backend-node/src/modules/watch-party/watch-party.socket.js#L52), [discovery.routes.js:262](../../backend-node/src/modules/discovery/discovery.routes.js#L262), [vip-payment.routes.js:134](../../backend-node/src/modules/payments/vip-payment.routes.js#L134), [auth.mongo.service.js:383](../../backend-node/src/modules/auth/auth.mongo.service.js#L383) | Xác thực bắt tay và nơi tạo sự kiện. |

## 2. Hàm và quyết định xử lý

### 2.1 Service và frontend

| Hàm | Tham số, đầu ra và logic |
|---|---|
| `setNotificationNamespace(namespace)`, `emitStoredNotification(record)`, `emitNotificationRefresh(userId)` tại [dòng 5–11](../../backend-node/src/modules/community/notification.service.js#L5) | Đăng ký namespace dùng chung. Với record hợp lệ, gửi `notification:new` (bỏ `_id`) đến room user. Refresh chỉ báo `notification:changed`, UI tự gọi HTTP. |
| `ensureNotificationIndexes()` tại [dòng 14–19](../../backend-node/src/modules/community/notification.service.js#L14) | Cache promise tạo ba index. Xóa cache nếu fail để lần sau có thể thử lại. Caller ghi kèm session cần chuẩn bị index trước khi vào transaction. |
| `createNotification({recipientId,actorId,type,title,message,entityType,entityId,redirectUrl,deduplicationKey,metadata,session,preferences})` tại [dòng 21–37](../../backend-node/src/modules/community/notification.service.js#L21) | Kiểm tra recipient ID và khóa, xét preference, cấp ID, ghi record unread. Trả record hoặc null khi tắt tùy chọn hay tìm thấy khóa trùng. Không có session thì tự emit ngay sau insert. Có session thì quyền emit ở caller sau khi commit. |
| `directCommentRecipient({parentId,parentAuthorId,postAuthorId,actorId})`, `notifyComment({...})` tại [dòng 39–55](../../backend-node/src/modules/community/notification.service.js#L39) | Ưu tiên chủ cha nếu reply, chủ bài nếu comment gốc của bài. Loại actor tự tương tác. `notifyComment` nhận actor, ID comment/cha/bài/phim/tập, title/text, scene và session. Tạo type `comment_reply` hoặc `post_comment`, excerpt 120 và đường dẫn đúng entity. |
| `listNotifications(userId,{page,limit,filter})` tại [dòng 57–69](../../backend-node/src/modules/community/notification.service.js#L57) | Đọc theo owner, phân loại tab, lấy item/total/unread song song. Tổng unread đếm cả hộp thư. Sort ngày và ID giảm dần, trả `{items,total,unread,page,limit,hasMore}`. |
| `notificationPreferenceKey(type)`, `getNotificationPreferences(userId,session)`, `allowsNotification(userId,type,session,knownPreferences)`, `validateNotificationPreferences(body)` tại [dòng 21–42](../../backend-node/src/modules/community/notification-preferences.js#L21) | Ánh xạ type, đọc user active và phủ giá trị đã lưu lên mặc định, kiểm tra bật/tắt hoặc dùng dữ liệu đã đọc. Validation trả object chỉ gồm key được phép với boolean thật, hoặc null. |
| `NotificationBell()` tại [dòng 10–56](../../frontend/src/components/NotificationBell.jsx#L10) | Khi user có ID, `refresh()` lấy 8 thông báo và unread count. Mở socket với token hiện tại. Connect, focus và event kích hoạt refresh. `connect_error` thử làm mới phiên theo logic tại dòng 34. `openItem(item)` đánh dấu đọc và mở đích nội bộ. Effect dọn socket và listener khi unmount hoặc đổi user. |
| `NotificationsPage()`, `load()`, `open(item)`, `remove(item)` tại [dòng 10–40](../../frontend/src/modules/community/NotificationsPage.jsx#L10) | Theo state filter/page lấy danh sách, xử lý lỗi, đọc/xóa target và tải lại. Nghe sự kiện trình duyệt do Bell chuyển tiếp, gửi `notifications:changed` để Bell làm mới sau thao tác. |
| `NotificationPreferencesSection()`, `toggle(key)` tại [dòng 13–55](../../frontend/src/modules/auth/NotificationPreferencesSection.jsx#L13) | GET khi mount, cập nhật lạc quan một công tắc, PATCH boolean đó, chốt bằng response server. Nếu lỗi, đọc lại server hoặc khôi phục giá trị trước. |

### 2.2 Mention, like và nguồn sự kiện

- `MentionText({text})` render phần khớp mention. `MentionTextarea({value,onChange,...props})` dùng `update(next,cursor)` để tìm phần username trước con trỏ, debounce GET gợi ý, rồi `choose(user)` để chèn tên vào đúng vị trí. Gợi ý hiển thị username/avatar, kết quả cuối do Backend tự resolve từ nội dung đã lưu. [MentionTextarea.jsx:4](../../frontend/src/components/community/MentionTextarea.jsx#L4)
- `mentionNames(content)` lấy handle ASCII 3–50 ký tự có biên, bỏ trùng và lấy tối đa 20. `resolveMentions(content,session)` tìm user active theo username chính xác, trả danh sách `{id,username}`. `notifyMentions({recipients,actor,contentId,contentType,redirectUrl,excerpt,excludedRecipientId,session})` bỏ actor và người đã là đối tượng direct reply, trả mảng records với khóa theo nội dung và người nhận. Các handler tạo nội dung lưu ID trong `mention_user_ids`. [mention.service.js:6](../../backend-node/src/modules/community/mention.service.js#L6)
- `notifyLike({recipientId,actor,targetType,targetId,redirectUrl,upvotes,session})` bỏ self-like, kiểm tra preference và đọc mốc actor/target. Trong 24 giờ từ lần phát trước thì dừng. Tạo hoặc cập nhật một item theo mục tiêu/người nhận; khi cập nhật, item trở về unread, timestamp mới. `syncLikeCount({recipientId,targetType,targetId,upvotes,session})` đồng bộ số sau bỏ upvote, xóa item nếu còn 0, giữ trạng thái đọc khi còn số dương. [like-notification.service.js:8](../../backend-node/src/modules/community/like-notification.service.js#L8)
- Đổi hoặc đặt lại mật khẩu tạo `security` trong cùng transaction nghiệp vụ. Duyệt/từ chối đơn và cấp VIP thủ công tạo `vip`. Theo dõi mới tạo `follow` sau upsert thành công, lỗi thông báo được tách khỏi kết quả follow. Kiểm duyệt cũng ghi thông báo `system`. [auth.mongo.service.js:383](../../backend-node/src/modules/auth/auth.mongo.service.js#L383), [auth.mongo.service.js:433](../../backend-node/src/modules/auth/auth.mongo.service.js#L433), [vip-payment.routes.js:134](../../backend-node/src/modules/payments/vip-payment.routes.js#L134), [admin.system.routes.js:230](../../backend-node/src/modules/admin/admin.system.routes.js#L230), [profiles.routes.js:80](../../backend-node/src/modules/community/profiles.routes.js#L80), [moderation.service.js:114](../../backend-node/src/modules/community/moderation.service.js#L114)
- `notification-preferences.js` có sáu nhóm đều mặc định true. `new_episode → episode_updates`, `comment_reply → comment_replies`, `post_comment → post_comments`, `mention → mentions`, `like → likes`, `vip_reminder → vip_reminders`. `security`, `vip`, `vip_expired`, `follow` và `system` đi theo nhánh không có preference key. [notification-preferences.js:3](../../backend-node/src/modules/community/notification-preferences.js#L3)

### 2.3 Worker

- `ensureEpisodeNotificationJobIndex()` tạo index cho query hàng đợi. `isPublishableEpisode(episode)` trả true nếu có `video_url` và status khác draft/hidden. `queueEpisodeNotification({episodeId,productionId,batchId,batchComplete,session})` dùng ID theo tập hoặc phim + batch, regex ID batch 8–80 ký tự, `$addToSet` chống lặp episode. Batch đang nhập ở `awaiting_batch`, tập kết thúc đưa sang `pending`. Batch đã đóng từ chối tập mới với 409. [episode-notification.job.js:6](../../backend-node/src/modules/community/episode-notification.job.js#L6)
- `processEpisodeNotificationJobs()` mỗi lần claim một job pending đến hạn hoặc running hết lease. `claim_token` bảo vệ update của worker cũ, lease 120 giây và heartbeat 30 giây. Tải tập phát hành được và phim, sắp số tập, lấy danh sách tập cũ. Pipeline hợp nhất `watch_history` của tập cũ, `bookmarks` và `production_interests` theo phim rồi group user ID. Hàm trong worker `deliver(userIds)` tải user active theo batch 200, kiểm tra preference, gửi tối đa một item mỗi job/người, đích tập mới nhất. Thành công đánh dấu done; lỗi chuyển pending, lưu lỗi và backoff tối đa một giờ. [episode-notification.job.js:33](../../backend-node/src/modules/community/episode-notification.job.js#L33)
- `processReminder(users,now,days,lowerBound)` quét tối đa 200 user active trong cửa sổ mốc 7 ngày hoặc 1 ngày, so marker với đúng ngày hết hạn hiện tại. Chỉ phát nhắc nếu nối được subscription active cùng user và cùng `end_date`. `processExpiredVipNotifications()` chạy cả hai mốc rồi tìm VIP hết hạn sau mốc rollout cố định `2026-11-08T00:00:00.000Z`; dùng khóa/marker theo expiry để mỗi hạn chỉ phát một lần. Worker chỉ ghi thông báo và marker. [vip-expiration.job.js:8](../../backend-node/src/modules/community/vip-expiration.job.js#L8), [vip-expiration.job.js:37](../../backend-node/src/modules/community/vip-expiration.job.js#L37)
- `server.js` chạy worker tập mỗi 5 giây và VIP mỗi giờ, có chạy nhắc VIP ngay khi bootstrap. Job tập được enqueue khi lưu tập có video trong transaction MongoDB. [server.js:85](../../backend-node/src/server.js#L85), [discovery.routes.js:262](../../backend-node/src/modules/discovery/discovery.routes.js#L262)

## 3. API và quyền

| API sau `/api/v1` | Quyền và request | Response MongoDB |
|---|---|---|
| `GET /notifications` | Phiên hợp lệ. Query `page=1,limit=20,filter=all`; trần 10000 và 100. Filter `all/unread/movie/comment/system`. | 200 `{items,total,unread,page,limit,hasMore}`, sai phân trang/filter 400. [route:502](../../backend-node/src/modules/community/community.routes.js#L502) |
| `GET /notifications/unread-count` | Đăng nhập. | 200 `{unread}`, tính cho owner. [route:531](../../backend-node/src/modules/community/community.routes.js#L531) |
| `PATCH /notifications/:notificationId/read` | Owner, không body. | 204, giữ `read_at` cũ bằng `$ifNull`, 404 với ID khác owner. [route:546](../../backend-node/src/modules/community/community.routes.js#L546) |
| `PATCH /notifications/read-all` | Đăng nhập, không body. | 204, updateMany theo owner và `is_read:0`. [route:560](../../backend-node/src/modules/community/community.routes.js#L560) |
| `DELETE /notifications/:notificationId` | Owner. | 204 hoặc 404. [route:537](../../backend-node/src/modules/community/community.routes.js#L537) |
| `GET /notifications/preferences`, `PATCH /notifications/preferences` | Đăng nhập. PATCH gửi object con như `{"likes":false}`. | 200 `{preferences}`, 400 nếu key/value sai, 404 nếu user active không tìm thấy. [route:514](../../backend-node/src/modules/community/community.routes.js#L514) |
| `GET /users/mention-suggestions?q=du` | Đăng nhập, 30/phút, q 1–30 ký tự ASCII cho phép. | 200 `{items:[{id,username,avatar_url}]}`, tối đa 8 theo prefix, 400 nếu sai. [route:21](../../backend-node/src/modules/community/community.routes.js#L21) |
| `POST /admin/notifications/broadcast` | Admin, `{title,message,redirectUrl?}`. | 201 `{sent}`, 400 thiếu title/message. Ghi thẳng vào Mongo cho user active. [route:211](../../backend-node/src/modules/admin/admin.moderation.routes.js#L211) |
| Namespace `/notifications` | Handshake `auth.token`, server gắn room `user:<ID>` từ phiên. | `notification:new` mang record, `notification:changed` báo tải lại. [server:67](../../backend-node/src/server.js#L67) |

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

- **Room theo user.** `authenticateSocket` xác minh JWT theo thuật toán cấu hình, lấy `sub/sid`, đối chiếu session chưa revoke và hai hạn, kiểm tra user active rồi gắn `socket.data.userId`. Client chỉ gửi token khi bắt tay. [watch-party.socket.js:52](../../backend-node/src/modules/watch-party/watch-party.socket.js#L52)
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

[notification.service.js, dòng 30–35](../../backend-node/src/modules/community/notification.service.js#L30)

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

Xem [notification-p0-smoke.js](../../backend-node/integration/notification-p0-smoke.js), [notification-p1-smoke.js](../../backend-node/integration/notification-p1-smoke.js), [notification-p1-rules.test.js](../../backend-node/test/notification-p1-rules.test.js). Kịch bản cần database kiểm thử riêng. Tài liệu dựa trên kiểm tra tĩnh.

## 10. Giới hạn quan sát được

- Namespace gắn room ở lúc kết nối. Đoạn đăng ký hiện tại không có bước kiểm lại session cho từng lần server push và không cấu hình adapter dùng chung nhiều tiến trình tại điểm khởi tạo.
- MongoDB đọc unread nhận cả `0/false`, còn read-all lọc đúng `0`. Fixture kiểu boolean `false` cần kiểm tra riêng.
- Batch `awaiting_batch` cần producer đánh dấu hoàn tất. Worker chỉ chọn pending và running hết lease.
- Bỏ và follow lại có thể tạo sự kiện mới vì khóa follow có timestamp. Follow hiện không có công tắc riêng hay cooldown như like.
- Broadcast Mongo ghi từng người trong vòng lặp, thiếu dedupe và emit theo room tại handler này. Một lỗi ở giữa có thể để lại phần đã ghi.
- Mention phim và thông báo reply có thể dùng đích khác nhau. Reply có tập dùng `/watch-episode/:id` còn đường mention phim đang truyền `/movies/:id?commentId=...`. Cần demo link của comment theo tập với cả hai loại thông báo.


## 11 Lần theo sự kiện từ nghiệp vụ đến thao tác mở

Giả sử B reply A và mention C. Route comment ghi nội dung, service chọn A cho reply và C cho mention. Mỗi notification có user_id riêng và key gắn comment/người nhận. Nếu A cũng bị mention, caller loại A khỏi mention để không có hai item cho cùng tương tác trực tiếp.

Trong transaction, createNotification nhận session nên chỉ insert, chưa emit. Caller giữ record tới khi transaction kết thúc rồi emitStoredNotification. Socket đẩy vào room của A/C; Bell nhận event, gọi lại danh sách và unread count. Nếu A offline, document đã lưu vẫn được REST trả khi A mở app sau này.

A bấm item: Bell gọi PATCH read trước, cập nhật state cục bộ rồi navigate đường nội bộ. Backend update theo cả id và user_id; B không thể đánh dấu hộ A bằng cách đổi ID trong URL. Trang đích vẫn tự kiểm quyền và tải nội dung. Khi bài đã bị xóa/ẩn, notification cũ có thể còn nhưng nội dung đích không còn truy cập được.

## 12 Những chi tiết không nên bỏ qua

**Không có preference key không đồng nghĩa service tự kiểm user active.** allowsNotification trả true ngay với type không được ánh xạ như system/security/vip/follow. Các caller có thể kiểm recipient trước đó; createNotification không tự xác nhận active cho tất cả type. Diễn giải đúng trách nhiệm tại caller và service.

**Dedup có vòng đời theo bản ghi.** Unique key trên notifications chống trùng khi bản ghi giữ key còn tồn tại. Nếu người nhận xóa item, cùng event được producer chạy lại sau đó có thể tạo lại item khi không còn khóa lưu độc lập. Job done thường không chạy lại bình thường; đây là câu hỏi cho replay/recovery, không phải kết luận mọi item bị xóa sẽ tự xuất hiện lại.

**Emit sau commit vẫn có khoảng trống lỗi.** Tiến trình có thể chết giữa commit và emit. Record bền vững còn để đọc bằng HTTP; không thấy outbox riêng bảo đảm phát socket lại đúng từng event. Nếu thầy hỏi exactly once, giải thích source dùng dedupe cùng REST recovery thay vì khẳng định vận chuyển không mất event.

**Handshake chưa kiểm khóa moderation như middleware HTTP.** authenticateSocket MongoDB kiểm session và user.status active, nhưng không có cùng điều kiện moderation_locked_until tại đó. Namespace thông báo cũng không revalidate mỗi push. Đây là khác biệt source, chưa chạy tình huống khóa giữa phiên để xác minh ảnh hưởng. [watch-party.socket.js:52](../../backend-node/src/modules/watch-party/watch-party.socket.js#L52), [server.js:69](../../backend-node/src/server.js#L69).

**Job tập mới có thể hoàn tất mà không gửi ai.** Không tìm được production hoặc tập publishable thì đánh dấu done. Publishable ở đây chỉ cần video_url và status không phải draft/hidden; không tự kiểm video đó thực sự phát được. Batch awaiting_batch cần producer hoàn tất, worker không tự suy batch đã xong theo thời gian.

**Nhắc VIP dùng cửa sổ và marker.** Không phải gửi chính xác tại thời điểm còn đúng 7×24 giờ. Job chạy định kỳ, chọn khoảng hơn 1 đến 7 ngày và hơn 0 đến 1 ngày; subscription phải có end_date khớp hạn hiện tại. Marker có thể được đặt dù không phát item vì không có subscription đáng tin hoặc preference tắt. Gia hạn tạo expiry mới thì marker cũ không ngăn mãi.

## 13 Quan sát hệ thống khi có lỗi

| Triệu chứng | Dấu vết cần kiểm tra |
| --- | --- |
| Có document nhưng không realtime | Socket URL/namespace, token handshake, room, listener, process emit và adapter khi nhiều instance. |
| Có socket event nhưng danh sách không đổi | GET response, owner/filter, read state, transaction đã commit, cache/state frontend. |
| Reply không tạo item | Self interaction, recipient cha, preference, key trùng, caller truyền session và emit sau commit. |
| Mention không nhận | Handle chính xác, user active, tối đa 20 tên, đã bị loại vì là actor/direct recipient. |
| Unread lệch sau read-all | Kiểu 0 so với false trong dữ liệu lịch sử, nhiều request UI và response thực. |
| Job không chạy | DATA_STORE, server timer, status awaiting_batch/pending/running, lease và next_retry_at. |
| Gửi được một phần rồi lỗi | attempts, last_error, dedup key từng recipient và việc retry; không coi cả batch rollback. |

Không tự kích hoạt job trên DB chính để kiểm một triệu chứng. Ưu tiên đọc log và document có sẵn, dựng fixture DB riêng nếu cần chứng minh. Index có trong helper không chứng minh môi trường đã chạy helper thành công.

## 14 Câu hỏi nâng cao và bài tập

1. Vẽ hai nhánh lỗi: commit thành công nhưng emit thất bại; emit tới client nhưng client mất mạng trước REST refresh. UI khôi phục trạng thái như thế nào?
2. So khóa reply, mention, like và job/người nhận. Chỉ ra vì sao like cần update item có sẵn còn reply thường insert một item mới.
3. Hai browser cùng A có thể cùng nhận không? Room theo user có nhiều socket; đánh dấu đọc qua một browser có được tự push sang browser kia tại tất cả route không? Trace handler và event thay vì suy diễn.
4. Tắt vip_reminders có tắt vip_expired hoặc quyết định thanh toán không? Chỉ đúng bảng ánh xạ typePreference.
5. Worker chết khi đang deliver batch 200 thì worker sau chọn job thế nào? Claim token bảo vệ bước update done ra sao, và unique key bảo vệ các item đã insert ra sao?
6. Muốn triển khai nhiều backend instance cần xem thêm adapter, scheduler và môi trường nào? Hiện không thấy cấu hình adapter tại khởi tạo namespace; đây là giới hạn triển khai cần kiểm chứng, không phải yêu cầu tự sửa module khác.
