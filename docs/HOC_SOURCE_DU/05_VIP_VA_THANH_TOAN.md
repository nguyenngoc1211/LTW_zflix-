# Học source ZFLIX về VIP và thanh toán chuyển khoản


## Cách sử dụng tài liệu này

Đọc phần khái niệm trước, sau đó mở UI rồi lần theo request tới route, middleware, service và collection. Mỗi khi gặp một hàm, tự trả lời: ai gọi, nhận gì, kiểm gì, đọc/ghi đâu, trả gì, lỗi nào có thể xảy ra và hiệu quả nào được giữ nếu request bị gửi lại. Bảng tên hàm giúp tìm source; phần giải thích luồng giúp hiểu vì sao có các bước đó.

Ảnh chụp source là working tree nhánh `Du`, HEAD `67e205e`, ngày 08/12/2026, có thay đổi chưa commit. Compose khai báo MongoDB; chưa kiểm cấu hình tiến trình chạy. Ví dụ ID, tài khoản và số tiền là minh họa có ghi rõ, không phải dữ liệu được truy vấn từ DB. Các kịch bản demo là kỳ vọng theo source. Lần biên soạn này không chạy API, test nghiệp vụ, Docker, job nền hoặc ghi database.

Theo hai tài liệu nhiệm vụ đã cung cấp, đây là phạm vi học phần việc và tích hợp của Dư. Một file dùng chung có thể có mã của nhiều thành viên. Không lấy tên file, commit tích hợp hoặc việc đọc được source làm bằng chứng sở hữu toàn bộ module; Hero Banner không thuộc phạm vi nhiệm vụ cá nhân.


## Kiến thức nền về đơn hàng và quyền VIP

Gói là cấu hình đang bán, đơn là lần mua đã chốt thông tin, subscription là kỳ quyền lợi và users.vip_expires_at là mốc hạn dùng cho kiểm quyền/hiển thị. Chúng có liên quan nhưng không thay thế nhau. Sửa gói không được làm thay đổi giá snapshot của đơn đã tạo.

State machine là tập trạng thái và những chuyển đổi hợp lệ. Ở đây user tạo PENDING, báo chuyển khoản thành WAITING_REVIEW, staff quyết định PAID hoặc REJECTED. Frontend chỉ gửi ý định; backend lọc trạng thái và quyền sở hữu để quyết định chuyển được hay không.

QR là biểu diễn dữ liệu giúp app ngân hàng điền thông tin nhận/số tiền/nội dung. Nó không gọi ngân hàng để xác nhận đã có tiền. CRC là checksum kiểm chuỗi, không phải chữ ký số xác minh giao dịch. Source hiện dùng xét duyệt thủ công; có QR LIVE không có nghĩa đã tích hợp payment gateway.

Thời hạn gói mua tính theo tháng lịch UTC. Cộng một tháng từ ngày 31 cần chặn ngày cuối tháng đích. Thưởng Points hoặc cấp thủ công lại tính theo ngày; khi giải thích gia hạn phải nói nguồn nào và đơn vị nào, không gộp tất cả thành cộng 30 ngày.

Transaction duyệt đơn gom trạng thái giao dịch, hạn user, subscription và notification. Staff bấm hai lần hoặc hai staff cùng xử lý phải đi qua filter WAITING_REVIEW và transaction; việc vô hiệu nút busy trên UI chỉ hạn chế thao tác lặp trong một trang.

## 1. Bản đồ source

Các đường dẫn dưới đây dùng thư mục dự án `D:\LTW`. Bấm vào đường dẫn để mở đúng dòng trong source.

| Mức | Đường dẫn đầy đủ và số dòng | Vai trò |
|---|---|---|
| Chính | [D:/LTW/backend-node/src/modules/payments/vip-payment.routes.js:29](../../backend-node/src/modules/payments/vip-payment.routes.js#L29) | API gói, tạo đơn, báo đã chuyển, danh sách staff, duyệt/từ chối và chỉnh gói. |
| Chính | [D:/LTW/backend-node/src/modules/payments/vip-payment.service.js:4](../../backend-node/src/modules/payments/vip-payment.service.js#L4) | Quy đổi kỳ hạn, tính ngày, cấu hình ngân hàng, mã đối soát và QR. |
| Chính | [D:/LTW/frontend/src/modules/vip/VipPage.jsx:16](../../frontend/src/modules/vip/VipPage.jsx#L16) | Giao diện người mua tại `/vip`, gồm chọn gói, hiển thị QR và lịch sử đơn. |
| Chính | [D:/LTW/frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx:8](../../frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx#L8) | Giao diện Admin/Moderator xét duyệt tại `/admin/community-hub/vip?view=payments`. |
| Quan trọng | [D:/LTW/backend-node/src/modules/admin/admin.system.routes.js:132](../../backend-node/src/modules/admin/admin.system.routes.js#L132) | API tổng hợp gói và doanh thu. Cùng tệp có API cấp VIP trực tiếp và xuất giao dịch. |
| Quan trọng | [D:/LTW/frontend/src/admin/subscriptions/SubscriptionsAdminPage.jsx:146](../../frontend/src/admin/subscriptions/SubscriptionsAdminPage.jsx#L146) | Giao diện Admin chỉnh gói, cấp VIP và xem kỳ đăng ký, doanh thu. |
| Quan trọng | [D:/LTW/frontend/src/admin/community/VipHubPage.jsx:7](../../frontend/src/admin/community/VipHubPage.jsx#L7) | Chọn tab VIP theo quyền Admin hoặc Moderator. |
| Quan trọng | [D:/LTW/backend-node/src/modules/community/vip-expiration.job.js:40](../../backend-node/src/modules/community/vip-expiration.job.js#L40) | Quét mốc nhắc trước hạn và gửi thông báo khi VIP đã hết hạn. |
| Quan trọng | [D:/LTW/backend-node/src/modules/community/notification.service.js:21](../../backend-node/src/modules/community/notification.service.js#L21) | Lưu thông báo kết quả thanh toán, nhắc hạn và báo hết hạn. |
| Quan trọng | [D:/LTW/backend-node/src/server.js:87](../../backend-node/src/server.js#L87) | Khởi chạy job thông báo hết hạn VIP và đặt lịch chạy mỗi giờ. |
| Quan trọng | [D:/LTW/frontend/src/components/VipIdentity.jsx:5](../../frontend/src/components/VipIdentity.jsx#L5) | Hiển thị nhãn VIP và vương miện cạnh tên. |
| Quan trọng | [D:/LTW/frontend/src/components/vipIdentity.js:2](../../frontend/src/components/vipIdentity.js#L2) | Kiểm tra hạn VIP để hiển thị badge và viền avatar. |
| Tích hợp | [D:/LTW/backend-node/src/app.js:64](../../backend-node/src/app.js#L64) | Gắn router VIP và router duyệt thanh toán vào Express. |
| Tích hợp | [D:/LTW/backend-node/src/core/database/mongo.js:54](../../backend-node/src/core/database/mongo.js#L54) | Cấp ID số và cung cấp hàm transaction MongoDB. |
| Tích hợp | [D:/LTW/backend-node/src/core/security/entitlements.js:3](../../backend-node/src/core/security/entitlements.js#L3) | Kiểm tra VIP còn hiệu lực và quyền truy cập nội dung premium. |

## 2. Hàm quan trọng và cách đọc

### 2.1 Gói, số tiền và QR

| Hàm, dòng | Đầu vào → đầu ra và logic |
|---|---|
| [`billingMonths(plan)`, dòng 4](../../backend-node/src/modules/payments/vip-payment.service.js#L4) | Ưu tiên `billing_months` bằng 1 hoặc 12. Nếu thiếu giá trị hợp lệ, dùng `duration_days` 28–31 → 1, 365–366 → 12. Trường hợp còn lại trả `null`. |
| [`amountFor(plan)`, `availablePlans()`, `planDto(plan)`, dòng 23–27](../../backend-node/src/modules/payments/vip-payment.routes.js#L23) | Giá ưu đãi dương được dùng làm giá thu, còn lại dùng giá gốc. Lấy gói từ MongoDB theo `display_order`, giữ gói `is_active`, có kỳ hạn hợp lệ và số tiền nguyên dương. DTO trả `{id,name,months,price,discountPrice,amount}`. |
| [`bankSettings()`, dòng 37](../../backend-node/src/modules/payments/vip-payment.service.js#L37) | Đọc `VIP_BANK_BIN`, `VIP_BANK_ACCOUNT`, `VIP_BANK_NAME`, `VIP_BANK_ACCOUNT_NAME`. LIVE khi BIN đúng 6 chữ số, số tài khoản từ 4 đến 19 chữ số, hai tên có giá trị. Trả `{mode,bin,account,bankName,accountName}`, với trường ngân hàng null ở DEMO. |
| [`tlv(tag,value)` và `crc16(value)`, dòng 24–34](../../backend-node/src/modules/payments/vip-payment.service.js#L24) | TLV ghép mã trường + độ dài hai chữ số + giá trị. CRC xử lý byte UTF-8 với giá trị đầu `0xFFFF`, đa thức `0x1021`, trả 4 ký tự hex in hoa. CRC kiểm tra tính toàn vẹn chuỗi được quét. |
| [`transferPayload({bank,amount,code})`, dòng 49](../../backend-node/src/modules/payments/vip-payment.service.js#L49) | LIVE tạo chuỗi TLV có thông tin nhận trong tag `38`, tiền tệ `704`, số tiền ở `54` và mã đơn trong tag con `62/08`. Ghép `6304` trước khi tính CRC. DEMO trả chuỗi minh họa chứa mã đơn. |
| [`newOrderCode()`, dòng 59](../../backend-node/src/modules/payments/vip-payment.service.js#L59) | Ghép `ZVIP`, timestamp base36 viết hoa và 4 byte ngẫu nhiên dạng hex. Mã dùng để đối chiếu nội dung chuyển khoản. |
| [`addCalendarMonths(date,months)`, dòng 14](../../backend-node/src/modules/payments/vip-payment.service.js#L14) | Tạo mốc ngày 1 tháng đích theo UTC, lấy ngày cuối tháng, đặt ngày bằng `min(ngày gốc, ngày cuối tháng đích)`. Giữ giờ UTC. Ví dụ 31/01/2026 + 1 tháng → 28/02/2026. |

### 2.2 Tạo đơn và xét duyệt

1. **Handler POST tạo đơn.** Đọc `planId`, tìm trong các gói đang bán và lấy số tiền từ DB. Kiểm tra tối đa hai đơn `PENDING/WAITING_REVIEW` của user, cấp ID, sinh mã, lưu `plan_snapshot`, `bank_snapshot` và `history[CREATED]`. Trả DTO `orderFields(order)` với trạng thái `PENDING`. Snapshot giữ nguyên dữ liệu đã chốt nếu Admin sửa gói sau đó. [vip-payment.routes.js:16](../../backend-node/src/modules/payments/vip-payment.routes.js#L16), [handler:46](../../backend-node/src/modules/payments/vip-payment.routes.js#L46)
2. **Handler POST báo đã chuyển.** `findOneAndUpdate` có điều kiện `id + user_id + payment_method + status=PENDING`. Set `WAITING_REVIEW`, `submitted_at` và push `SUBMITTED` kèm người thực hiện. Trả DTO sau update; sai chủ hoặc sai trạng thái trả 409. [vip-payment.routes.js:76](../../backend-node/src/modules/payments/vip-payment.routes.js#L76)
3. **Handler GET danh sách staff.** Chỉ lấy chuyển khoản. Có lọc một trong bốn trạng thái. Search tối đa 80 ký tự, escape regex khi tìm username/email (tối đa 30 user khớp), hoặc tìm đúng mã đơn in hoa. Lấy 20 đơn/trang mới nhất, ghép dữ liệu user theo ID. [vip-payment.routes.js:90](../../backend-node/src/modules/payments/vip-payment.routes.js#L90)
4. **Handler POST duyệt/từ chối.** Validate decision và lý do từ chối. Tra đơn `WAITING_REVIEW` trong session. Khi `approve`, đọc user, chọn mốc bắt đầu là hạn cũ nếu còn hiệu lực hoặc `now`, cộng tháng từ snapshot, cập nhật user và tạo `user_subscriptions`. Khi `reject`, đánh dấu `REJECTED` và lưu lý do. Cả hai nhánh lưu quyết định, người duyệt và thông báo trong transaction; Socket.IO phát sau khi hoàn tất. [vip-payment.routes.js:111](../../backend-node/src/modules/payments/vip-payment.routes.js#L111)
5. **Handler PUT chỉnh gói.** Admin truyền `months` là 1 hoặc 12, `price` nguyên dương tối đa 100 triệu, `discountPrice` nguyên từ 0 đến giá gốc. Gói phải tồn tại và có kỳ hạn nhận diện được. Set giá, kỳ hạn, `duration_days` tương thích (30/365), người sửa và giờ sửa. [vip-payment.routes.js:162](../../backend-node/src/modules/payments/vip-payment.routes.js#L162)
6. **Handler Admin cấp VIP trực tiếp.** Nhận `days` mặc định 30, giới hạn 1–3650, `planId` tùy chọn và lý do 5–500 ký tự. Cộng theo ngày từ mốc còn hiệu lực hoặc `now`. Ghi transaction `manual_grant` giá 0, lịch sử `MANUAL_GRANT`, subscription và thông báo trong cùng session. [admin.system.routes.js:194](../../backend-node/src/modules/admin/admin.system.routes.js#L194)

### 2.3 Giao diện và trạng thái

| Hàm, dòng | Đầu vào → đầu ra và logic |
|---|---|
| [`VipPage()` và `load()`, dòng 16–33](../../frontend/src/modules/vip/VipPage.jsx#L16) | Gọi GET gói và đơn song song, lưu `plans/orders/expires`. Trang ưu tiên đơn được chọn, hoặc đơn chưa hoàn tất đầu tiên. So hạn trả về với đồng hồ để hiển thị trạng thái. |
| [`act(path,body)`, `copy(value)`, dòng 35–50](../../frontend/src/modules/vip/VipPage.jsx#L35) | POST tạo đơn hoặc submit, chọn ID từ response rồi tải lại; giữ `busy/error` trong lúc xử lý. `copy` đưa số tiền/tài khoản/mã đơn vào clipboard. [`QRCodeSVG`, dòng 88](../../frontend/src/modules/vip/VipPage.jsx#L88) hiển thị payload từ backend. |
| [`VipPaymentsAdminPage()`, `load()` và `review(decision)`, dòng 8–40](../../frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx#L8) | Mặc định lọc `WAITING_REVIEW`, cho mở chi tiết và xem audit theo `history`. Gửi `approve/reject`, chuyển lý do khi từ chối, rồi tải lại. [Lịch sử trong UI, dòng 54](../../frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx#L54) |
| [`VipHubPage()`, dòng 7](../../frontend/src/admin/community/VipHubPage.jsx#L7) | Dùng role và query `view` để chọn tab. Admin có tab gói/doanh thu; Moderator vào tab thanh toán. |
| [`PlanEditor({plans,onSaved})`, `GrantVipForm({onGranted})`, `SubscriptionsAdminPage()`](../../frontend/src/admin/subscriptions/SubscriptionsAdminPage.jsx#L10) | `save(plan)` gửi PUT giá/kỳ hạn; `grant(event)` ở dòng 72 gửi cấp theo ngày/lý do; `load()` ở dòng 153 lấy tổng hợp để vẽ phần doanh thu và kỳ đăng ký. |
| [`VipIdentity({username,vipExpiresAt,className})`, dòng 5](../../frontend/src/components/VipIdentity.jsx#L5), [`hasActiveVip(vipExpiresAt)` và `vipAvatarClass(vipExpiresAt)`](../../frontend/src/components/vipIdentity.js#L2) | Hiển thị tên, thêm icon và badge khi timestamp hợp lệ và còn ở tương lai. Hàm class avatar trả `vip-member-avatar` hoặc chuỗi rỗng. Dữ liệu hạn đi cùng tác giả ở [bình luận](../../frontend/src/components/community/UnifiedComment.jsx#L14), [bài viết](../../frontend/src/modules/community/CommunityPage.jsx#L99) và [hồ sơ](../../frontend/src/modules/community/CommunityProfilePage.jsx#L90). |

## 3. API thực tế, request, response và quyền

| API | Quyền | Request → Response |
|---|---|---|
| `GET /api/v1/vip/plans` | Đăng nhập | Không body → 200 `{plans,bankMode}`. [Dòng 33](../../backend-node/src/modules/payments/vip-payment.routes.js#L33) |
| `GET /api/v1/vip/orders` | Đăng nhập, chỉ đơn của chính mình | Không body → 200 `{orders,vipExpiresAt}`, tối đa 50 đơn chuyển khoản. [Dòng 38](../../backend-node/src/modules/payments/vip-payment.routes.js#L38) |
| `POST /api/v1/vip/orders` | Đăng nhập | `{planId}` → 201 `{order}`, sai ID 400, gói không có/không bán 404, quá số đơn hoặc tần suất 429. [Dòng 46](../../backend-node/src/modules/payments/vip-payment.routes.js#L46) |
| `POST /api/v1/vip/orders/:id/submit` | Chủ đơn `PENDING` | Không body → 200 `{order}`; ID sai kiểu 400; không khớp đơn hợp lệ 409. [Dòng 76](../../backend-node/src/modules/payments/vip-payment.routes.js#L76) |
| `GET /api/v1/admin/vip-payments/orders` | Admin/Moderator | Query `status?,search?,page?` → 200 `{orders,total,page}`, đơn có thêm `username,email`. [Dòng 90](../../backend-node/src/modules/payments/vip-payment.routes.js#L90) |
| `POST /api/v1/admin/vip-payments/orders/:id/review` | Admin/Moderator | `{decision:"approve"}` hoặc `{decision:"reject",reason}`, lý do từ chối 5–500 ký tự → 200 `{order}`, 400 dữ liệu sai, 409 đơn không còn chờ. [Dòng 111](../../backend-node/src/modules/payments/vip-payment.routes.js#L111) |
| `PUT /api/v1/admin/vip-payments/plans/:id` | Admin | `{months,price,discountPrice}` → 200 `{plan}`, 400 sai dữ liệu, 404 gói không hợp lệ. [Dòng 162](../../backend-node/src/modules/payments/vip-payment.routes.js#L162) |
| `GET /api/v1/admin/subscriptions` | Admin | → 200 `{monthly,subscriptions,plans}`. Mongo group doanh thu theo tháng UTC của `vip_end_date`. [Dòng 132](../../backend-node/src/modules/admin/admin.system.routes.js#L132) |
| `POST /api/v1/admin/users/:id/vip` | Admin | `{days?,planId?,reason}` → 200 `{userId,username,vipExpiresAt,days}`. 400 dữ liệu/lý do sai, 404 user không tồn tại. [Dòng 194](../../backend-node/src/modules/admin/admin.system.routes.js#L194) |
| `GET /api/v1/admin/export/transactions.csv` | Admin | → 200 CSV có mã đơn, username, gói, tiền, trạng thái, phương thức và ngày. [Dòng 369](../../backend-node/src/modules/admin/admin.system.routes.js#L369) |

Router thanh toán dùng `requireAuth` rồi áp guard MongoDB và guard staff riêng. Khi thiếu quyền theo role trả 403; nếu thanh toán VIP chạy ngoài MongoDB guard trả 501. `orderFields` trả ID, mã, trạng thái, chủ/gói, kỳ hạn, giá cuối, snapshot ngân hàng, các mốc xử lý, lý do từ chối, hạn VIP và lịch sử. [vip-payment.routes.js:12–30](../../backend-node/src/modules/payments/vip-payment.routes.js#L12)

## 4. Sơ đồ frontend → backend → MongoDB

```mermaid
sequenceDiagram
  actor U as User
  participant UI as VipPage
  participant API as Express VIP
  participant DB as MongoDB
  actor S as Admin hoặc Moderator
  participant N as Socket.IO
  U->>UI: Chọn gói
  UI->>API: POST orders với planId
  API->>DB: Đọc gói và insert giao dịch PENDING với snapshot
  API-->>UI: order có qrPayload và mã đơn
  U->>UI: Báo đã chuyển hoặc gửi đơn DEMO
  UI->>API: POST orders/id/submit
  API->>DB: PENDING thành WAITING_REVIEW
  S->>API: Đối chiếu rồi POST review
  alt Duyệt
    API->>DB: Transaction ghi PAID, hạn VIP, subscription và thông báo
  else Từ chối
    API->>DB: Transaction ghi REJECTED, lý do và thông báo
  end
  API->>N: Phát tới người mua sau commit
  UI->>API: GET orders khi tải lại hoặc mở trang
  API-->>UI: Trạng thái đơn và hạn VIP hiện tại
```

```mermaid
flowchart LR
  A["users.vip_expires_at"] --> B["Backend so hạn khi kiểm quyền"]
  A --> C["React render badge và viền avatar"]
  A --> D["Job VIP theo giờ"]
  E["user_subscriptions.end_date"] --> D
  D --> F["Nhắc trước 7 ngày hoặc 1 ngày"]
  D --> G["Báo hết hạn khi đến mốc"]
  F --> H["notifications và Socket.IO"]
  G --> H
```

## 5. MongoDB và quan hệ

| Collection | Các trường đang được dùng | Index/khóa nhìn thấy trong source |
|---|---|---|
| `subscription_plans` | `id,name,billing_months,duration_days,price,discount_price,is_active,display_order,updated_at,updated_by`. `transactions.plan_id` và `user_subscriptions.plan_id` tham chiếu `id`. | `_id` mặc định. Có unique partial `reward_duration_days` cho gói thưởng, khác đường mua QR. [points.service.js:29](../../backend-node/src/modules/community/points.service.js#L29) |
| `transactions` | `_id=id,transaction_code,user_id,plan_id,plan_snapshot,bank_snapshot,amount,discount_amount,final_amount,payment_method,status,created_at,submitted_at,reviewed_at,reviewed_by,rejection_reason,vip_start_date,vip_end_date,history[]`. Mỗi lịch sử gồm action, actor, at và lý do khi có. | `_id` mặc định. Route có query theo user, mã, loại, trạng thái và thời gian; chưa kiểm tra index bổ sung trên MongoDB đang chạy. |
| `user_subscriptions` | `_id=id,user_id,plan_id,transaction_id,start_date,end_date,status,auto_renew,created_at`. `transaction_id → transactions.id`, `user_id → users.id`. | `_id` mặc định. Index partial `{source:1,source_id:1}` chỉ áp cho `monthly_reward`. [points.service.js:30](../../backend-node/src/modules/community/points.service.js#L30) |
| `users` | `id,role,status,vip_expires_at,notification_preferences.vip_reminders,vip_reminder_7_expiry,vip_reminder_1_expiry,vip_expiry_notified_at`. Hạn của user dùng để xác định còn VIP. | Job tạo `{vip_expires_at:1,status:1}`. [vip-expiration.job.js:40](../../backend-node/src/modules/community/vip-expiration.job.js#L40) |
| `notifications`, `_id_counters` | Thông báo chứa `user_id,type,entity_type,entity_id,redirect_url,deduplication_key`, trong đó `entity_id` có thể là ID giao dịch. `_id_counters` lưu `_id=name` và tăng nguyên tử `value` để cấp ID số. | `notifications` có index theo user/ngày, user/unread/ngày và unique partial cho `deduplication_key`. [notification.service.js:14](../../backend-node/src/modules/community/notification.service.js#L14), [mongo.js:54](../../backend-node/src/core/database/mongo.js#L54) |

## 6. Transaction, bảo mật, quyền lợi và hết hạn

- **Chốt số tiền ở server.** Client chọn `planId`. Server lấy giá, lưu snapshot, sinh mã và payload QR. CRC và cấu hình LIVE chỉ phục vụ tạo QR. Việc xác nhận đã nhận tiền thuộc bước đối chiếu của staff.
- **Chặn xử lý lặp.** Submit có điều kiện owner và `PENDING`. Review đọc và cập nhật có điều kiện `WAITING_REVIEW`. `withMongoTransaction(work)` mở session, chạy `session.withTransaction` và đóng session. Các cập nhật VIP dùng chung session, nên một lỗi ném ra khi ghi sẽ rollback chúng. ID từ bộ đếm được cấp riêng, vì vậy có thể có khoảng trống khi retry/rollback. [mongo.js:54](../../backend-node/src/core/database/mongo.js#L54), [mongo.js:77](../../backend-node/src/core/database/mongo.js#L77), [vip-payment.routes.js:119](../../backend-node/src/modules/payments/vip-payment.routes.js#L119)
- **Thẩm quyền backend.** User xem và submit đơn của mình. Staff xem, duyệt và từ chối. Điều chỉnh gói, cấp VIP riêng và đọc báo cáo doanh thu là quyền Admin. Tạo đơn có rate limit 5 request/15 phút theo ID tài khoản và kiểm tra số đơn đang mở.
- **Quyền lợi.** Middleware lấy `vip_expires_at` vào `req.user.vipExpiresAt`. `isVipActive(vipExpiresAt,now)` yêu cầu hạn hợp lệ và lớn hơn `now`; `canAccessPremium(user,now)` cũng cho phép Admin/Moderator theo role. Đây là điểm kết nối với logic khóa nội dung premium và cấp playback token. Badge phụ thuộc vào hạn, nên quyền staff không tự tạo badge VIP. [auth.middleware.js:39](../../backend-node/src/core/middleware/auth.middleware.js#L39), [entitlements.js:3](../../backend-node/src/core/security/entitlements.js#L3), [playback-access.js:29](../../backend-node/src/modules/streaming/playback-access.js#L29), [playback-token.js:73](../../backend-node/src/core/security/playback-token.js#L73)
- **Thông báo kết quả.** Review ghi type `vip`, đích `/vip`, khóa `vip-payment:<id>:<action>`. Cấp trực tiếp ghi `vip-grant:<transactionId>`. Socket phát sau commit, hộp thư đọc lại MongoDB. [vip-payment.routes.js:148](../../backend-node/src/modules/payments/vip-payment.routes.js#L148), [admin.system.routes.js:234](../../backend-node/src/modules/admin/admin.system.routes.js#L234)
- **Nhắc và hết hạn.** `processReminder(users,now,days,lowerBound)` chọn tối đa 200 user active theo cửa sổ hơn 1 đến 7 ngày, hoặc hơn 0 đến 1 ngày. Đòi subscription active có cùng user và ngày kết thúc. Preference `vip_reminders` chi phối `vip_reminder`. `processExpiredVipNotifications()` chạy hai cửa sổ rồi phát `vip_expired` cho hạn đã qua từ mốc rollout 08/11/2026 UTC, mỗi mốc có khóa và marker theo ngày hết hạn. Type `vip_expired` và `vip` không bị công tắc nhắc hạn chi phối. Job chạy khi khởi động và mỗi giờ. Quyền hết theo phép so thời gian; job ghi thông báo và marker. [vip-expiration.job.js:9](../../backend-node/src/modules/community/vip-expiration.job.js#L9), [vip-expiration.job.js:40](../../backend-node/src/modules/community/vip-expiration.job.js#L40), [notification-preferences.js:12](../../backend-node/src/modules/community/notification-preferences.js#L12), [server.js:87](../../backend-node/src/server.js#L87)

## 7. Ví dụ đọc code khi bảo vệ

User gửi `{"planId":3}`. Giả sử gói 3 có 1 tháng, giá gốc 99.000 đồng và giá ưu đãi 79.000 đồng, đơn giữ `final_amount:79000` dù giá gói đổi sau khi tạo. Nếu lúc duyệt tài khoản còn VIP đến `31/01/2027 10:00 UTC`, thời hạn mới là `28/02/2027 10:00 UTC`. Nếu đã hết hạn, mốc tính là giờ duyệt.

```js
const existing = user.vip_expires_at ? new Date(user.vip_expires_at) : null;
const base = existing && existing > now ? existing : now;
endDate = addCalendarMonths(base, order.plan_snapshot.months);
await users.updateOne({ id: order.user_id }, { $set: { vip_expires_at: endDate } }, { session });
```

[vip-payment.routes.js, dòng 133–136](../../backend-node/src/modules/payments/vip-payment.routes.js#L133)

## 8. Câu hỏi bảo vệ

1. **Khi bấm “Tôi đã chuyển khoản”, hệ thống làm gì?** Đưa đơn từ `PENDING` sang `WAITING_REVIEW` bằng cập nhật có điều kiện. Approval của staff mới ghi VIP vào user.
2. **Moderator khác Admin ở đâu?** Moderator được xem đơn, duyệt và từ chối. Sửa gói, cấp trực tiếp, tổng hợp doanh thu và xuất CSV có guard Admin riêng.
3. **Vì sao chụp gói vào đơn?** Mức giá và kỳ hạn của lần mua được cố định, kể cả khi gói bị chỉnh trong lúc đơn chờ đối chiếu.
4. **Hai staff cùng duyệt thì sao?** Trạng thái chờ và ghi trong transaction ngăn cấp hai lần cho cùng đơn. Yêu cầu xử lý sau khi trạng thái đã đổi nhận 409.
5. **Vì sao dùng cộng tháng lịch?** Gói bán theo kỳ 1 hoặc 12 tháng. Tính theo tháng UTC và chặn ngày cuối tháng xử lý được ngày 29–31.
6. **UI sửa badge có cấp VIP thật không?** Badge là phần hiển thị. Server kiểm tra quyền nội dung từ hạn lấy trong MongoDB và role hiện tại.
7. **Job hết hạn chạy chậm một giờ thì sao?** Quyền theo timestamp hết ngay khi hạn không còn lớn hơn thời điểm kiểm tra. Job gửi thông báo trong lần quét tiếp theo.

## 9. Kịch bản demo và giới hạn

1. **Demo bằng QR DEMO.** Dùng user thường chọn gói, mở đơn và chỉ ra mã đơn, giá, snapshot và trạng thái `PENDING`. Gửi đơn lên `WAITING_REVIEW`, kiểm tra hạn user vẫn như cũ.
2. **Đóng vai Moderator.** Lọc theo mã đơn, duyệt một đơn và từ chối một đơn khác kèm lý do. Người mua tải lại `/vip`, xem lịch sử và hộp thư. Thử xét duyệt lại đơn cũ để minh họa 409.
3. **Minh họa gia hạn và badge.** Với fixture VIP còn hiệu lực, thảo luận phép cộng từ hạn cũ và trường hợp ngày cuối tháng. Mở bài/bình luận/hồ sơ có cùng tác giả để chỉ vị trí badge. Với fixture hết hạn, mở lại trang để so trạng thái UI với quyết định backend.
4. **Giới hạn theo source.** Luồng hiện tại đối chiếu thủ công, chưa thấy webhook ngân hàng, upload biên lai, auto-renew hay route hủy/hết hạn đơn `PENDING`. Giới hạn hai đơn là phép đếm trước insert, chưa phải ràng buộc nguyên tử khi nhiều yêu cầu đến cùng lúc. Review đẩy action vào lịch sử trong DB nhưng DTO trả trực tiếp được tạo bằng `{...order,...update}`, nên lần GET tiếp theo mới phản ánh đầy đủ action vừa ghi. Trang staff có query backend phân trang, còn `load()` hiện chỉ gửi status/search. [vip-payment.routes.js:46](../../backend-node/src/modules/payments/vip-payment.routes.js#L46), [vip-payment.routes.js:145](../../backend-node/src/modules/payments/vip-payment.routes.js#L145), [VipPaymentsAdminPage.jsx:18](../../frontend/src/admin/subscriptions/VipPaymentsAdminPage.jsx#L18)

Các bước trên là kịch bản dựa vào source. Lần soạn tài liệu chỉ đối chiếu tĩnh, không chạy demo, test, build hoặc ghi vào MongoDB.


## 10 Tự lần theo một đơn từ giao diện tới DB

Mở VipPage.load: hai GET lấy plans và orders chạy song song. User chọn gói thì act gửi chỉ planId, không gửi giá để backend tin theo. Backend đọc availablePlans, chọn amountFor, kiểm số đơn đang mở và insert snapshot. Response chứa order DTO để UI hiện giá, ngân hàng, code và qrPayload.

User bấm báo chuyển: route tìm id/user_id/payment_method/status=PENDING rồi đổi sang WAITING_REVIEW. Chưa có bước ghi users.vip_expires_at. Staff lọc đơn, đối chiếu tiền bên ngoài rồi POST review. approve đọc months từ snapshot và tính base từ hạn cũ còn hiệu lực hoặc now. Notification và subscription cùng session; sau transaction mới emit. UI user hiện không subscribe trực tiếp để tự gọi load khi đơn được review; VipPage tải khi mount hoặc sau act, nên cần tải lại để thấy kết quả mới.

Khi reject, không cấp kỳ VIP, có rejection_reason và history. API staff review trả order ghép từ document đọc trước và update, chưa ghép history vừa push; GET sau đó mới có lịch sử đầy đủ. Trang staff thực hiện load sau review, nên kiểm dữ liệu ở đúng response khi demo.

## 11 Ba nguồn cấp VIP cần phân biệt

| Nguồn | Ai thực hiện | Đơn vị thời gian | Dấu vết chính |
| --- | --- | --- | --- |
| Chuyển khoản | User tạo đơn, Admin/Moderator duyệt | 1 hoặc 12 tháng lịch theo snapshot | transactions bank_transfer, history và subscription có transaction_id. |
| Cấp trực tiếp | Chỉ Admin, có lý do | Theo days | transactions manual_grant giá 0, history MANUAL_GRANT và subscription. |
| Thưởng xếp hạng | Chốt tháng tạo hồ sơ, Admin duyệt | Theo days của reward | monthly_vip_rewards và subscription source monthly_reward; không là đơn chuyển khoản. |

[vip-payment.routes.js:111](../../backend-node/src/modules/payments/vip-payment.routes.js#L111), [admin.system.routes.js:195](../../backend-node/src/modules/admin/admin.system.routes.js#L195) và [points.service.js:132](../../backend-node/src/modules/community/points.service.js#L132). Badge trên UI chỉ đọc hạn; sửa CSS hoặc state không ghi quyền thật ở backend.

## 12 Tình huống lỗi và giới hạn cần hiểu

**Mua lại khi còn VIP.** base lấy hạn cũ nếu còn hiệu lực, tránh mất thời gian đã mua. Nếu hết hạn, dùng thời điểm review, không dùng ngày tạo đơn. Chờ staff một ngày không tự làm gói mất một ngày hiệu lực trong phép tính này.

**Giá ưu đãi bằng 0 không phải gói miễn phí trong amountFor.** Hàm chỉ dùng discount_price khi giá trị lớn hơn 0, còn lại dùng price gốc. Vì vậy khi đọc form Admin, phải đối chiếu quy tắc này; không suy discountPrice=0 là không thu tiền.

**Cấu hình ngân hàng đổi khi đơn đang chờ.** Đơn giữ bank_snapshot và qrPayload cũ. Điều này bảo toàn dữ liệu đối soát nhưng cần quy trình xử lý thông tin nhận tiền đã thay; hiện chưa thấy endpoint đổi snapshot đơn hoặc đối soát tự động. Không tự gửi lại tiền hoặc sửa DB để demo.

**Giới hạn hai đơn là count rồi insert.** Đây không phải phép giữ chỗ nguyên tử. Nhiều request đồng thời có thể cùng thấy số đơn dưới ngưỡng. Limiter giảm tần suất nhưng không thay ràng buộc quota trong DB. Source cũng chưa có đường user hủy đơn PENDING hay tự hết hạn đơn.

**Review và trạng thái tài khoản người mua.** Handler approve tìm users theo ID, không thêm status=active. Phiên staff phải hợp lệ, nhưng không nên khẳng định source tự cấm gia hạn tài khoản người mua disabled. Đây là câu hỏi chính sách cần thống nhất, không là yêu cầu sửa code trong tài liệu này.

**Báo cáo doanh thu có nghĩa cụ thể.** API subscriptions đang group theo tháng UTC của vip_end_date. Nó không tự tương đương doanh thu kế toán theo ngày nhận chuyển khoản hay ngày tạo đơn. Cần giải thích query đang dùng và tránh đặt nhãn tài chính vượt quá dữ liệu.

**Duyệt đồng thời khác với mọi hiệu ứng lỗi đều được loại bỏ.** Điều kiện trạng thái và transaction bảo vệ cùng một đơn; các mã lỗi cụ thể khi có write conflict còn tùy driver/retry và môi trường Mongo. Muốn khẳng định kịch bản concurrency đã đạt phải chạy test trên DB riêng, không dựa vào việc đọc source hoặc kết quả smoke cũ.

## 13 Debug và bài tập mở rộng

| Triệu chứng | Điểm kiểm tra |
| --- | --- |
| GET plans trả rỗng | is_active, billingMonths, giá nguyên dương và giá ưu đãi. |
| QR DEMO | Bốn biến VIP_BANK, BIN 6 số, account 4–19 số; đây là nhánh fallback thiết kế. |
| Tạo đơn 429 | Limiter theo user và số PENDING/WAITING_REVIEW. |
| Submit 409 | Owner, phương thức và trạng thái PENDING; 409 cũng có thể do sai owner. |
| Review 403 | Role staff từ DB hoặc guard Admin nếu sửa gói. |
| Review xong UI user chưa đổi | GET orders mới, state VipPage, context user có thể cũ. |
| Transaction lỗi | Topology Mongo hỗ trợ transaction, DB connectivity, user/order và index notification. |
| Badge còn hiện hoặc biến mất sai | Hạn timestamp, timezone hiển thị và dữ liệu props, không chỉ class CSS. |

Tự trace ngày 31/01 cộng một tháng, năm nhuận, gói năm từ 29/02 và trường hợp VIP còn 10 ngày. Sau đó so với phép cộng days trong reward để chỉ khác biệt. Dùng số tiền giả định, không coi ví dụ trong tài liệu là giá gói hiện tại từ DB.

Một bài nói 90 giây nên nêu: user tạo snapshot, QR chỉ hỗ trợ chuyển khoản, user submit chưa có VIP, staff đối chiếu rồi transaction cấp quyền, gia hạn theo tháng lịch và notification sau commit. Kết bằng ranh giới giữa code thanh toán của mình và điểm tích hợp entitlement/player của thành viên khác.
