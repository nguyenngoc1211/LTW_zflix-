# Học source ZFLIX về quản lý người dùng và hồ sơ

Tài liệu giúp bạn giải thích được một tài khoản được tạo ra thế nào, giao diện biết ai đang đăng nhập từ đâu, ảnh đại diện được lưu ở đâu, và vì sao hồ sơ công khai không được trả cùng dữ liệu với hồ sơ của chính mình. Học xong, bạn cần tự lần được đường đi từ thao tác trên React đến câu truy vấn MongoDB và dữ liệu trả về.

Phạm vi đối chiếu là working tree `D:\LTW`, nhánh `Du`, HEAD `67e205e`, ngày 08/12/2026. Working tree có các thay đổi chưa commit; nội dung và số dòng dẫn theo source hiện tại, không chỉ theo HEAD. Compose khai báo `DATA_STORE=mongodb`; đây là cấu hình trong file, chưa xác minh cấu hình tiến trình đang chạy. Lần biên soạn này chỉ đọc source và kiểm tra tài liệu, không chạy API, khởi động server, upload R2 hoặc ghi MongoDB.

Nhóm này bao gồm đăng ký, danh tính và hồ sơ. Cách login, JWT, refresh, MFA và thu hồi phiên được giải thích sâu trong [nhóm bảo mật](02_XAC_THUC_VA_BAO_MAT.md). Theo hai tài liệu nhiệm vụ do bạn cung cấp, các file quản trị và hạ tầng có phần dùng chung; không nhận toàn bộ file là đóng góp cá nhân. Hero Banner không thuộc phạm vi.

## 1 Kiến thức nền cần hiểu trước khi mở code

**React state** là dữ liệu giao diện đang giữ trong bộ nhớ. `user` trong AuthContext giúp React hiện tên, avatar và nút phù hợp. Đổi state không tự ghi vào database. Muốn lưu thay đổi lâu dài phải gửi HTTP request và được backend chấp nhận.

**Context** là cách chia sẻ state và thao tác cho nhiều component. `AuthProvider` giữ `user/loading`; `useAuth()` giúp các trang lấy các giá trị này. `ProfilePage` vì thế không cần tự tạo một hệ thống đăng nhập riêng. Tuy nhiên, thông tin React đang giữ có thể cũ hơn DB sau khi Admin đổi role hoặc trạng thái.

**Router và middleware** chạy phía backend. Router gắn URL với handler; middleware kiểm tra trước handler. `requireAuth` xác minh JWT, phiên và tài khoản để tạo `req.user`. Khi route dùng `req.user.id`, danh tính đó đã được server kiểm chứng; gửi một `userId` tùy ý từ form không thay thế được danh tính này.

**Document, projection và DTO** cần phân biệt. Document `users` chứa cả mật khẩu băm, role và MFA. Projection chọn trường nào được đọc từ DB; DTO chọn cấu trúc trả cho người gọi. Dữ liệu thật có trong DB không có nghĩa mọi người được đọc qua API.

**R2 và MongoDB** giữ hai loại dữ liệu khác nhau. Ảnh là object trong storage; document user giữ URL ảnh. MongoDB transaction không bao gồm thao tác upload R2, vì vậy code phải xử lý trường hợp một bên thành công và bên kia lỗi.

## 2 Bản đồ source và thứ tự đọc

| Mức | Điểm mở source | Bạn cần tìm gì |
| --- | --- | --- |
| Chính | [RegisterPage.jsx:19](../../frontend/src/modules/auth/RegisterPage.jsx#L19) | Form kiểm nhập lại mật khẩu và gọi register. |
| Chính | [auth.routes.js:59](../../backend-node/src/modules/auth/auth.routes.js#L59) | Chuẩn hóa email, validate, Origin, limiter, mã lỗi. |
| Chính | [auth.mongo.service.js:97](../../backend-node/src/modules/auth/auth.mongo.service.js#L97) | ID số, bcrypt cost 12 và document user mặc định. |
| Chính | [AuthContext.jsx:12](../../frontend/src/context/AuthContext.jsx#L12) | Bootstrap user từ refresh, state dùng chung và updateAvatar. |
| Chính | [ProfilePage.jsx:7](../../frontend/src/modules/auth/ProfilePage.jsx#L7) | Chọn file, preview, submit và đọc user. |
| Chính | [avatar.routes.js:21](../../backend-node/src/modules/profile/avatar.routes.js#L21) | Auth, Origin, Multer, Sharp, R2 và cập nhật đúng user. |
| Quan trọng | [profiles.routes.js:35](../../backend-node/src/modules/community/profiles.routes.js#L35) | Projection hồ sơ công khai và thống kê. |
| Quan trọng | [profiles.routes.js:50](../../backend-node/src/modules/community/profiles.routes.js#L50) | Chỉ sửa displayName và bio của chính mình. |
| Quan trọng | [CommunityProfilePage.jsx:63](../../frontend/src/modules/community/CommunityProfilePage.jsx#L63) | Cách frontend đổi trường camelCase thành request rồi nhận snake_case. |
| Tích hợp | [UsersAdminPage.jsx:49](../../frontend/src/admin/users/UsersAdminPage.jsx#L49), [admin.routes.js:151](../../backend-node/src/modules/admin/admin.routes.js#L151) | UI và API quản trị role/status; không phải tự sửa hồ sơ. |
| Hạ tầng | [auth.middleware.js:19](../../backend-node/src/core/middleware/auth.middleware.js#L19), [mongo.js:54](../../backend-node/src/core/database/mongo.js#L54) | Danh tính server và cấp ID số. |

Khi học, mở một đường đi hoàn chỉnh trước: `RegisterPage.submit → auth.routes → registerLocalAccount → users`. Sau đó mới học đường avatar và hồ sơ công khai. Không đọc toàn bộ router Admin từ đầu đến cuối vì phần lớn nội dung thuộc module khác.

## 3 Ba loại hồ sơ và một danh tính dùng chung

| Luồng | Ai được dùng | Dữ liệu chính | Không nên hiểu nhầm |
| --- | --- | --- | --- |
| `/auth/me` và ProfilePage | Chủ phiên hợp lệ | ID, username, email, avatar, role, hạn VIP từ middleware | Đây là danh tính người đang gọi, không phải endpoint tra tùy ý người khác. |
| `/community/users/:id` | Khách hoặc người đăng nhập | ID, username, display_name, bio, avatar, ngày tham gia, hạn VIP, thống kê và trạng thái follow | Không trả email, password hay secret MFA. |
| `/admin/users` | Admin | Danh sách tài khoản với role/status và metadata quản trị | Moderator không mặc nhiên có quyền quản lý user vì vào được khu staff. |

Ba luồng cùng dùng tài khoản trong `users`, nhưng mục đích và quyền khác nhau. Trong source, `publicUser` của service auth là DTO trả cho chủ phiên; tên “public” ở hàm này không có nghĩa được cung cấp cho khách. DTO đó có email. Endpoint hồ sơ cộng đồng dùng projection riêng.

Đối chiếu [auth.mongo.service.js:27](../../backend-node/src/modules/auth/auth.mongo.service.js#L27), [auth.middleware.js:19](../../backend-node/src/core/middleware/auth.middleware.js#L19) và [profiles.routes.js:14](../../backend-node/src/modules/community/profiles.routes.js#L14). `GET /auth/me` trả `req.user`; cấu trúc này cũng không hoàn toàn giống `publicUser` của login, chẳng hạn middleware hiện không thêm `isVip` như DTO login.

## 4 Đọc kỹ luồng đăng ký

### 4.1 Người dùng gửi gì

`RegisterPage.submit(event)` gọi `event.preventDefault()` để trình duyệt không tự tải lại trang. Nó so mật khẩu và xác nhận, dùng `TextEncoder` kiểm số byte UTF-8 không quá 72, bật `submitting`, rồi gửi JSON `{username,email,password}`. Xác nhận mật khẩu chỉ phục vụ UI, không được gửi sang API. Sau thành công, form xóa mật khẩu và điều hướng `/login` với state `registered:true`.

Ở [auth.routes.js:59](../../backend-node/src/modules/auth/auth.routes.js#L59), middleware kiểm Origin và rate limit trước khi handler tạo tài khoản. Handler trim username, chuẩn hóa email thành chữ thường, kiểm username ASCII chữ/số/gạch dưới dài 3–50, email không quá 100 ký tự, mật khẩu 8–128 ký tự và không bị bcrypt cắt sau 72 byte. Frontend bị bỏ qua thì backend vẫn kiểm lại.

### 4.2 Backend tạo những gì

[auth.mongo.service.js:97](../../backend-node/src/modules/auth/auth.mongo.service.js#L97) gọi `ensureAuthIndexes()`, xin ID bằng `nextNumericId('users')`, băm password bằng bcrypt cost 12 rồi insert. Các giá trị nhạy cảm được server tự đặt: `role:'user'`, `provider:'local'`, `status:'active'`, MFA tắt, VIP chưa có và avatar mặc định. Form không được chọn role Admin.

Unique index email và username là chốt chống trùng khi nhiều request đến gần nhau. Trong đường register hiện đọc, không có truy vấn kiểm email tồn tại trước insert; route bắt lỗi duplicate key `11000` để trả 409. Không nên nói “đã kiểm trùng trước nên chắc chắn không có race”. Xem [auth.mongo.service.js:49](../../backend-node/src/modules/auth/auth.mongo.service.js#L49).

`nextNumericId` đọc ID lớn nhất để khởi tạo counter khi cần, rồi tăng counter bằng `findOneAndUpdate/$inc`. Đây là cách giữ ID số tương thích dữ liệu đã nhập từ hệ trước. ID có thể bị bỏ trống khi một lần đăng ký lỗi sau lúc cấp số; không cần coi ID là dãy liên tục không có khoảng trống.

### 4.3 Response và trạng thái sau đăng ký

Thành công trả **201** với message, không có JWT, refresh cookie hay session mới. Đăng ký và đăng nhập là hai thao tác khác nhau. Lỗi validate trả **400**, trùng username/email trả **409**, vượt limiter trả **429**, Origin không hợp lệ trả **403**. Lỗi DB khác được chuyển cho error handler, không được tự diễn giải là trùng tài khoản.

```mermaid
sequenceDiagram
  actor U as Người dùng
  participant R as RegisterPage
  participant A as auth.routes
  participant S as auth.mongo.service
  participant D as MongoDB
  U->>R: Nhập username email và mật khẩu
  R->>R: Kiểm xác nhận và số byte
  R->>A: POST register
  A->>A: Origin rate limit và validate
  A->>S: registerLocalAccount
  S->>D: Chuẩn bị index và cấp ID
  S->>S: bcrypt.hash cost 12
  S->>D: Insert users với role user
  A-->>R: 201 hoặc lỗi tương ứng
  R-->>U: Chuyển sang login
```

## 5 Đọc kỹ luồng avatar

[ProfilePage.jsx:15](../../frontend/src/modules/auth/ProfilePage.jsx#L15) lọc nhanh MIME/kích thước và tạo preview bằng `URL.createObjectURL`. Preview chỉ là URL tạm trong browser, chưa phải ảnh đã lưu. `submit` gọi `updateAvatar(file)` trong context. [AuthContext.jsx:44](../../frontend/src/context/AuthContext.jsx#L44) tạo FormData với field **avatar**, gọi `PUT /api/v1/profile/avatar`, rồi cập nhật `user.avatarUrl` từ response.

Không tự đặt `Content-Type: application/json` cho FormData. `apiRequest` đã nhận biết FormData và để browser tạo multipart boundary. Tên field upload avatar là `avatar`; ảnh bình luận dùng `image`, ảnh bài viết dùng `images`. Nhầm tên field có thể khiến backend không nhận được file dù UI chọn ảnh thành công.

[avatar.routes.js:21](../../backend-node/src/modules/profile/avatar.routes.js#L21) thực hiện theo thứ tự:

1. Kiểm phiên, Origin và rate limit 20 request trong 15 phút.
2. Multer chỉ nhận một file, tối đa 5 MiB, không nhận field văn bản.
3. Yêu cầu MongoDB và đủ cấu hình R2; thiếu cấu hình trả 503.
4. So MIME khai báo với magic bytes PNG/JPEG/WebP. Dùng Sharp giải mã, giới hạn 16 triệu pixel và từ chối ảnh nhiều trang.
5. Xoay theo metadata, resize theo khung 512×512 với `fit:'cover'`, `withoutEnlargement:true`, xuất WebP quality 85. Vì không phóng lớn, không khẳng định mọi ảnh kết quả đều đúng 512×512.
6. Sinh key `avatars/<req.user.id>/<UUID>.webp`, upload R2 rồi update `users` theo `id:req.user.id,status:'active'`.
7. Trả `{avatarUrl}` để context cập nhật giao diện.

Nếu upload xong nhưng cập nhật DB lỗi, catch đọc lại xem có user nào đang tham chiếu URL vừa tạo không. Chỉ khi xác nhận không có tham chiếu mới xóa object. Lý do: mất acknowledgement không đồng nghĩa thao tác ghi đã thất bại. Không được xóa ảnh mà DB đã trỏ tới chỉ vì client nhận lỗi.

Route hiện không có đoạn xóa avatar cũ sau mỗi lần thay thành công. Đây là điểm cần nghĩ đến về vòng đời storage, không phải kết luận đã có job dọn tự động. Avatar không dùng local fallback giống ảnh bài viết: thiếu R2 vẫn trả 503.

## 6 Hồ sơ cộng đồng và follow

[profiles.routes.js:35](../../backend-node/src/modules/community/profiles.routes.js#L35) nhận ID dương, đọc projection cho phép rồi tính số bài có quyền xem, số follower/following và quan hệ của viewer với chủ hồ sơ. `isSelf` xác định đang xem chính mình; `canFollow` phụ thuộc trạng thái tài khoản đích và không tự follow. Khách vẫn có thể thấy `canFollow:true`; API follow tiếp tục yêu cầu đăng nhập, vì vậy cờ này không tự là giấy phép backend.

[profiles.routes.js:50](../../backend-node/src/modules/community/profiles.routes.js#L50) chỉ chấp nhận object có `bio` và/hoặc `displayName`, không nhận field lạ. Bio tối đa 500 ký tự, displayName tối đa 80, đều trim trước khi lưu. Filter update dùng `req.user.id` và `status:'active'`; người gửi không được truyền ID tài khoản khác hoặc role để sửa hộ.

`displayName` là tên hiển thị, lưu vào `display_name`; nó không thay username dùng cho mention/đăng ký. Khi đọc code, chú ý camelCase ở request và snake_case ở DB. [CommunityProfilePage.jsx:63](../../frontend/src/modules/community/CommunityProfilePage.jsx#L63) ghép kết quả trả về vào state hồ sơ.

Follow/unfollow dùng `PUT/DELETE /community/users/:id/follow`, có Origin và limiter riêng. `_id` của quan hệ là `followerId:followedId`, kèm unique index theo cặp. Gửi lại follow không tạo thêm quan hệ. Follow mới có thể tạo notification; lỗi notification được catch riêng nên quan hệ follow vẫn có thể được ghi thành công. Unfollow không có nghĩa xóa mọi notification cũ.

Trang hoạt động có `posts/reviews/comments/liked`; `liked` chỉ chủ hồ sơ được xem. Các bài hiển thị vẫn phải xét `visibleTo(viewer)`. Hồ sơ công khai không làm toàn bộ nội dung của tác giả trở thành công khai. Chi tiết quyền xem và một lỗi filter quan sát được nằm ở [nhóm Cộng đồng](06_CONG_DONG_POINTS_QUESTS_KIEM_DUYET.md).

## 7 API và dữ liệu cần nhớ

| API | Input chính | Output và quyền |
| --- | --- | --- |
| `POST /api/v1/auth/register` | `{username,email,password}` | 201 message; công khai nhưng có Origin và limiter. |
| `GET /api/v1/auth/me` | Bearer JWT | `{user}` của chính phiên hợp lệ. |
| `PUT /api/v1/profile/avatar` | Multipart field `avatar` | `{avatarUrl}`; chủ phiên, Origin, MongoDB và R2. |
| `GET /api/v1/community/users/:id` | ID trên path | Hồ sơ công khai và counts; optionalAuth. |
| `PATCH /api/v1/community/users/me` | `{displayName?,bio?}` | Hồ sơ sau update; chủ phiên và Origin. |
| `PUT/DELETE /api/v1/community/users/:id/follow` | ID đích | `{isFollowing,followers}`; chủ phiên và Origin. |
| `GET /api/v1/admin/users` | `search,page,limit` | `{items,page,limit,total,pages}`; chỉ Admin. |
| `PATCH /api/v1/admin/users/:id` | `{role?,status?,reason?}` | User DTO; chỉ Admin, chặn tự hạ quyền/tự khóa. |

Đường Admin ở [admin.routes.js:104](../../backend-node/src/modules/admin/admin.routes.js#L104) và [admin.routes.js:151](../../backend-node/src/modules/admin/admin.routes.js#L151). Đổi status thực sự mới ghi `moderation_audit` trong transaction. Trong handler này, thay role không tự tạo cùng bản ghi audit status. `reason` hiện tùy chọn ở API; nếu có phải dài 10–500 ký tự. Không khẳng định mọi thao tác Admin đều bắt buộc lý do.

| Collection | Quan hệ và trường nên kiểm tra |
| --- | --- |
| `users` | `id`, username/email, password hash, avatar_url, role/status, display_name/bio, vip_expires_at; các trường auth được giải thích ở nhóm 2. |
| `_id_counters` | `_id` là tên collection, `value` là số đã cấp. |
| `community_follows` | follower_id/followed_id nối `users.id`, created_at. |
| `community_groups`, `community_members` | Căn cứ quyền xem bài members trong thống kê/hoạt động. |
| `moderation_audit` | Lịch sử đổi status tài khoản qua API Admin. |
| R2 object | Giữ bytes ảnh; URL của object được ghi ở users.avatar_url. |

Đây là trường/index thấy trong source, không phải kết quả kiểm schema DB đang chạy. Xem [community.schema.js:36](../../backend-node/src/modules/community/community.schema.js#L36) và [auth.mongo.service.js:49](../../backend-node/src/modules/auth/auth.mongo.service.js#L49).

## 8 Những điều dễ bỏ sót khi đọc code

**Phân biệt ba kiểu khóa.** `status:'disabled'` là vô hiệu tài khoản; `locked_until` là khóa do đăng nhập sai; `moderation_locked_until` là khóa kiểm duyệt có thời hạn. Chúng không đồng nghĩa xóa user hoặc xóa ảnh/nội dung/đơn VIP.

**Mở khóa không luôn khôi phục mọi phiên.** Middleware sẽ từ chối user disabled; refresh có thể revoke session khi gặp user không hợp lệ. Bật lại status chỉ khôi phục điều kiện tài khoản, không đảo ngược mọi lần revoke trước đó. Phải xem session thực tế hoặc đăng nhập lại.

**UI và API có thể lọc khác phạm vi.** Dropdown `statusFilter` ở UsersAdminPage lọc trên trang dữ liệu đang có; request GET chỉ gửi page/limit/search. Không nói đây là filter status toàn bộ DB. Xem [UsersAdminPage.jsx:27](../../frontend/src/admin/users/UsersAdminPage.jsx#L27).

**Ảnh hiện được trên một nơi chưa chứng minh mọi nơi đã đồng bộ.** Context cập nhật avatar trong phiên hiện tại; dữ liệu tác giả ở bài/comment được API trả theo query riêng. Trang đang mở có thể cần tải lại.

**Cấu hình không phải bí mật để đưa vào báo cáo.** Có thể giải thích tên biến R2/JWT, không chép giá trị access key, token, password hoặc cookie thật. Khi chụp Network tab để học, dùng fixture và ẩn dữ liệu bí mật.

## 9 Ví dụ lần theo một tài khoản

Giả sử fixture A đăng ký username `du_demo`, email `du_demo@example.test`. Đây là dữ liệu minh họa, không khẳng định đã có trong DB.

1. Register thành công tạo user role `user`, status `active`; chưa có session.
2. Sau login, AuthProvider giữ DTO của A. ProfilePage đọc state này để hiện email/avatar.
3. A upload ảnh. Preview xuất hiện trước; backend chấp nhận ảnh và cập nhật DB mới là lúc lưu thành công.
4. A sửa `displayName` thành “Dư Demo”. Username `du_demo` vẫn giữ nguyên.
5. B mở hồ sơ A: thấy tên hiển thị/bio/ảnh và thống kê, không được nhận email của A.
6. B follow A: ghi một quan hệ và có thể phát notification. Gửi lại cùng follow vẫn một quan hệ.
7. Moderator gọi thẳng `/admin/users`: bị guard Admin từ chối; UI staff không mở thêm quyền này.

Hãy tự chỉ được file/hàm cho mỗi bước và phân biệt dữ liệu đang nằm ở state, HTTP body, document hoặc storage.

## 10 Cách tìm lỗi theo triệu chứng

| Triệu chứng | Điểm kiểm tra trước | Cách phân biệt |
| --- | --- | --- |
| Register 403 | Header Origin và frontendOrigins | Có thể bị guard chặn trước khi service chạy. |
| Register 409 | Unique email/username và dữ liệu fixture | Không xử lý bằng đổi role hoặc bỏ index. |
| Avatar 400 | Tên field avatar, bytes ảnh, MIME, dung lượng/pixel | Một file đổi đuôi chưa trở thành ảnh hợp lệ. |
| Avatar 503 | DATA_STORE và các biến R2 | Nút upload xuất hiện không chứng minh cấu hình storage đầy đủ. |
| Đổi tên nhưng mention vẫn dùng tên cũ | username so với display_name | Đây là hai trường có mục đích khác nhau. |
| User Admin không thấy dữ liệu mới | Request GET, state và filter trang | Tách lỗi tải API khỏi state cũ hoặc filter UI. |

## 11 Bài tập đọc source và câu hỏi bảo vệ

1. Đặt breakpoint ở RegisterPage.submit, route register và registerLocalAccount; ghi đầu vào/đầu ra của từng điểm bằng dữ liệu giả lập. Giải thích vì sao không breakpoint nào phía frontend thay thế validation backend.
2. Tìm nơi đặt role mặc định. Nếu client gửi thêm `role:'admin'` vào register, service có dùng không? Chỉ đúng destructuring và document insert.
3. Vì sao password có giới hạn cả ký tự lẫn byte? UTF-8 có ký tự nhiều byte và bcrypt có ngưỡng đầu vào 72 byte.
4. Vì sao không nhét ảnh vào users? Source chọn object storage và lưu URL; giải thích hệ quả về cache, upload và dọn ảnh lỗi.
5. Nếu PUT R2 thành công nhưng response DB mất, xóa ngay object có an toàn không? Chỉ đúng bước đọc kiểm tham chiếu.
6. Display name khác username thế nào? Field nào dùng cho mention và unique index?
7. Admin đổi status có phải xóa lịch sử xem, VIP và bài không? Chỉ ra handler cập nhật những trường nào, không suy diễn thêm.
8. Cùng users.id liên kết với comments, notifications, transactions ra sao? Nêu quan hệ ID, không nhận toàn bộ các module đó là phần quản lý user.

## 12 Đọc đoạn code tạo danh tính và quyền mặc định

Trong [auth.mongo.service.js:102](../../backend-node/src/modules/auth/auth.mongo.service.js#L102), document tạo mới có phần sau:

```js
_id: id, id, username, email, password: await bcrypt.hash(password, bcryptCost),
avatar_url: "/default-avatar.png", role: "user", provider: "local", provider_id: null,
status: "active", disabled_at: null, vip_expires_at: null, auto_renew: 0,
```

`_id` là khóa document MongoDB; source đồng thời giữ `id` số để các collection và frontend dùng. Username/email lấy từ dữ liệu route đã chuẩn hóa, password được thay bằng kết quả băm trước khi insert. Role/status/provider do server gán, không trải toàn bộ request body vào document. `vip_expires_at:null` cho biết đăng ký không kèm cấp VIP. Đây là cách đọc một đoạn ngắn để chứng minh hành vi, thay vì chỉ nói chung “backend xử lý tài khoản”.

## 13 Kịch bản kiểm chứng và giới hạn

Demo đề xuất gồm register hợp lệ/trùng/sai byte, xem `/auth/me`, upload ảnh thật/giả MIME, sửa bio/displayName, xem hồ sơ bằng guest và B, follow lặp và thử API Admin bằng User/Moderator/Admin. Tất cả là **kỳ vọng từ source, chưa chạy trong lần biên soạn**. Trước test ghi phải xác nhận tên database thử nghiệm thật; không suy ra isolation chỉ từ tên biến URI.

Để kiểm chứng kết quả, xem cả response và document/projection bằng fixture đã kiểm soát. HTTP 200 không tự chứng minh UI mọi kích thước đúng, upload production chạy được hay không lộ dữ liệu ở route khác. Xem nhóm 2 cho auth và nhóm 6 cho visibility/report.

Một bài nói 90 giây có thể đi theo mạch: “Em tách tạo tài khoản, danh tính phiên và hồ sơ công khai. Backend validate và tự đặt role, DB chặn trùng, ảnh qua storage rồi lưu URL. Các thao tác của tôi lấy ID từ phiên, còn Admin có guard riêng. Em chỉ nhận phần thay đổi và tích hợp có căn cứ, không nhận toàn bộ giao diện quản trị chung.”
