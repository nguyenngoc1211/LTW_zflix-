# CHƯƠNG 2. PHÂN TÍCH, THIẾT KẾ VÀ XÂY DỰNG CÁC CHỨC NĂNG CHÍNH

Chương này trình bày yêu cầu, mô hình dữ liệu và cách hiện thực các chức năng của ZFLIX trên nhánh `Du`, tại commit `0bc2732`. Trọng tâm là năm nhóm chức năng chính do Đỗ Công Dư phụ trách: quản lý người dùng, bảo mật tài khoản, bình luận phim, thông báo và VIP; tiếp đó là hệ thống Cộng đồng/Diễn đàn mở rộng. Những thành phần của các thành viên khác được giới thiệu ở mức đủ để giải thích quan hệ tích hợp. Các đường dẫn mã nguồn và giới hạn xác minh được tập hợp ở tài liệu đối chiếu đi kèm.

## 2.1. Phân tích yêu cầu hệ thống

### 2.1.1. Yêu cầu chức năng

ZFLIX tổ chức trải nghiệm quanh nội dung phim. Khách có thể xem danh mục và thông tin phim; tài khoản đã đăng nhập mới có thể lưu lịch sử, tham gia bình luận hoặc tương tác cộng đồng. Các tác vụ quản trị phải kiểm tra quyền tại máy chủ. Bảng 2.1 tóm lược yêu cầu theo nhóm nghiệp vụ, không coi mỗi dòng là một endpoint.

**Bảng 2.1. Yêu cầu chức năng tổng quát**

| Mã | Nhóm chức năng | Yêu cầu nghiệp vụ |
|---|---|---|
| F01 | Nội dung phim | Tra cứu phim, mùa và tập; quản trị nội dung và nguồn phát. |
| F02 | Phát video | Cấp đường phát hợp lệ và phát nội dung HLS theo quyền truy cập. |
| F03 | Khám phá | Tìm kiếm, lọc, lưu yêu thích và đánh giá phim. |
| F04 | Tiến độ xem | Ghi lịch sử, vị trí phát và hỗ trợ tiếp tục xem. |
| F05 | Người dùng | Đăng ký, cập nhật hồ sơ, avatar; quản trị trạng thái và vai trò. |
| F06 | Bảo mật | Đăng nhập, phiên, mật khẩu, MFA và bảo vệ API theo vai trò. |
| F07 | Bình luận phim | Bình luận, trả lời, sửa, xóa, ảnh, biểu quyết và báo cáo. |
| F08 | Thông báo | Lưu, hiển thị, đánh dấu đã đọc và đẩy sự kiện thời gian thực. |
| F09 | VIP | Tạo đơn đăng ký, chuyển trạng thái, xét duyệt và quản lý thời hạn. |
| F10 | Cộng đồng | Bài viết, bình luận, biểu quyết, poll, hồ sơ, theo dõi và kiểm duyệt. |
| F11 | Đóng góp | Ghi điểm, nhiệm vụ ngày/tuần, xếp hạng tháng và xét duyệt thưởng. |
| F12 | Quản trị | Quản lý người dùng, nội dung, báo cáo, giao dịch và cấu hình liên quan. |

Các yêu cầu F05–F11 liên hệ chặt chẽ với nhau. Một bình luận hay bài viết phải gắn với tài khoản đã xác thực; sự kiện trả lời có thể tạo thông báo; hành động hợp lệ có thể sinh giao dịch điểm; trạng thái VIP tác động lên quyền sử dụng nội dung và cách hiển thị danh tính. Đánh giá phim là dữ liệu `ratings`, tách khỏi bình luận phim ở `comments`. Chức năng lọc bình luận do Hải phụ trách được xem là một thành phần hỗ trợ, không thay đổi trách nhiệm xây dựng hệ thống bình luận của Đỗ Công Dư.

### 2.1.2. Yêu cầu phi chức năng

**Bảo mật và quyền truy cập.** API ghi dữ liệu cần xác thực bằng access token, kiểm tra phiên còn hiệu lực và lấy vai trò hiện hành từ cơ sở dữ liệu. Tác vụ nhạy cảm như đổi mật khẩu, quản trị tài khoản, xét duyệt VIP hay kiểm duyệt nội dung phải giới hạn theo quyền. Mật khẩu được băm, refresh token được lưu dạng băm phía máy chủ, cookie mang thuộc tính bảo vệ; frontend chỉ hỗ trợ điều hướng, còn quyết định cấp quyền nằm ở backend.

**Tính nhất quán dữ liệu.** Những thao tác trải qua nhiều document như tạo tương tác và tăng bộ đếm, ghi điểm và cập nhật hạn mức, xét duyệt VIP và gia hạn quyền được đặt trong MongoDB transaction khi mã nguồn yêu cầu. Khóa duy nhất và idempotency key hạn chế tính trùng khi người dùng gửi lại yêu cầu hoặc khi hai thao tác xảy ra gần nhau. Tính nhất quán này phụ thuộc hạ tầng MongoDB hỗ trợ transaction.

**Hiệu năng và ổn định.** Danh sách bài viết, bình luận, đơn và thông báo được phân trang; chỉ mục phục vụ truy vấn theo người dùng, trạng thái và thời gian. Một số tác vụ thông báo tập mới hoặc hết hạn VIP chạy nền. Các cơ chế này cho thấy chủ đích giới hạn tải nhưng không phải bằng chứng về thông lượng hay thời gian đáp ứng ở môi trường triển khai thực tế.

**Khả năng sử dụng.** Người dùng tiếp cận hồ sơ, bảo mật, thông báo, VIP và cộng đồng từ giao diện React. Dữ liệu hiển thị sau mỗi thao tác cần đồng bộ với kết quả API; trạng thái chờ duyệt và lý do từ chối phải được trình bày rõ. Các lỗi 401, 403, 404 hoặc 409 giúp giao diện phân biệt yêu cầu thiếu đăng nhập, thiếu quyền, không tìm thấy và xung đột trạng thái.

**Bảo trì và tích hợp.** Backend phân route/service theo nghiệp vụ, frontend tổ chức theo `modules` và `admin`. Cơ chế REST phục vụ thao tác và Socket.IO phục vụ cập nhật tức thời, trong khi cùng một bản ghi thông báo vẫn được lưu bền vững trong MongoDB. Thiết kế này cho phép bổ sung nguồn sự kiện mới mà không buộc người dùng phải trực tuyến đúng lúc thông báo phát sinh.

### 2.1.3. Biểu đồ Use Case tổng quát

![Hình 2.1. Use Case tổng quát của ZFLIX](figures/use-case.png)

**Hình 2.1. Biểu đồ Use Case tổng quát của hệ thống ZFLIX.**

Khách được truy cập dữ liệu công khai như danh mục phim và bài viết công khai. Người dùng đã đăng nhập có thêm quyền quản lý tài khoản, tham gia bình luận, theo dõi thông báo, đăng ký VIP và tham gia nhiệm vụ cộng đồng. Moderator xử lý các nội dung hoặc đơn VIP trong phạm vi route được cấp. Admin có thêm quyền quản lý cấu hình, người dùng, gói VIP, điểm và kết quả thưởng. Quyền của moderator không đồng nhất với quyền admin: ví dụ route cập nhật gói VIP yêu cầu admin, trong khi xét duyệt đơn cho phép cả hai vai trò.

## 2.2. Thiết kế hệ thống

### 2.2.1. Tổ chức các module

Ứng dụng web dùng React để kết hợp các trang chức năng và gọi REST API qua lớp `frontend/src/services/api.js`. Backend Express gắn router theo tiền tố nghiệp vụ trong `backend-node/src/app.js`; các service thực hiện kiểm tra nghiệp vụ và truy cập MongoDB qua `mongoCollection`/`withMongoTransaction`. Điểm quan trọng của thiết kế là một tài khoản `users` được dùng chung cho xác thực, hồ sơ cộng đồng, bình luận, VIP và điểm đóng góp; các module không tự lập hệ người dùng riêng.

Module bảo mật tạo và kiểm tra `auth_sessions`. Middleware gắn `req.user` sau khi xác minh JWT, phiên và trạng thái tài khoản. Bình luận phim và diễn đàn cùng dùng người dùng, thông báo, điểm và kiểm duyệt nhưng có bộ route và collection riêng. Thông báo nhận sự kiện từ bình luận, theo dõi, bảo mật, VIP và điểm, sau đó ghi MongoDB rồi phát tín hiệu Socket.IO. VIP thông thường đi theo quy trình tạo đơn–xét duyệt; VIP từ bảng xếp hạng được xét duyệt ở nhánh phần thưởng tháng và ghi nguồn cấp tương ứng vào lịch sử thuê bao.

Hệ điểm là thành phần tích hợp đặc biệt: route tạo bài, bình luận hoặc tương tác gọi service ghi điểm trong giao dịch; nhiệm vụ đọc các giao dịch hợp lệ để tính tiến độ; bảng xếp hạng cộng tổng điểm theo tháng. Vì vậy sửa/xóa nội dung, hoàn điểm và trạng thái gian lận đều có thể ảnh hưởng kết quả xếp hạng. Giao diện bảng tin, trang nhiệm vụ và bảng xếp hạng chỉ trình bày kết quả do backend tính, không tự quyết định điểm thưởng.

### 2.2.2. Thiết kế cơ sở dữ liệu MongoDB

MongoDB đang được chọn qua `DATA_STORE=mongodb` trong cấu hình Compose. Backend dùng MongoDB Node driver trực tiếp; khóa tham chiếu chủ yếu là các trường id số hoặc khóa định danh nghiệp vụ, không phải khóa ngoại do cơ sở dữ liệu áp đặt. Bảng 2.2 nêu các collection đã được route/service hoặc schema hiện hành sử dụng. Một số collection có schema mô tả nhưng vòng đời đầy đủ cần đối chiếu route, vì chỉ có schema không đủ chứng minh tính năng hoàn thành.

**Bảng 2.2. Các collection trọng tâm và vai trò**

| Nhóm | Collection | Trường liên kết hoặc trạng thái tiêu biểu | Vai trò |
|---|---|---|---|
| Tài khoản | `users` | `id`, `email`, `role`, `status`, `vip_expires_at` | Hồ sơ và quyền hiện hành. |
| Bảo mật | `auth_sessions`, `password_reset_tokens` | `user_id`, `refresh_token_hash`, `expires_at` | Phiên và đặt lại mật khẩu. |
| Bảo mật | `auth_mfa_challenges`, `auth_mfa_recovery_codes`, `security_events` | `user_id`, mã băm, thời gian | Thử thách MFA, mã dự phòng, nhật ký. |
| Phim | `comments`, `movie_comment_votes` | `production_id`, `parent_id`, `user_id`, `comment_id` | Bình luận phim và biểu quyết riêng. |
| Thông báo | `notifications`, `notification_jobs` | `user_id`, `is_read`, `deduplication_key`, `status` | Hộp thư và tác vụ phát sinh. |
| VIP | `subscription_plans`, `transactions`, `user_subscriptions` | `plan_id`, `user_id`, `status`, `end_date` | Gói, đơn, quyền sử dụng theo thời hạn. |
| Diễn đàn | `community_posts`, `community_post_comments` | `author_id`, `post_id`, `parent_id`, `status` | Bài viết và cây thảo luận. |
| Tương tác | `community_post_votes`, `community_comment_votes`, `community_poll_votes` | `post_id`, `comment_id`, `user_id` | Phiếu tương tác và poll. |
| Cá nhân | `community_saved_posts`, `community_follows` | `user_id`, `follower_id`, `followed_id` | Lưu bài và theo dõi thành viên. |
| Kiểm duyệt | `community_reports`, `moderation_audit` | `reporter_id`, `target_type`, `status`, `action` | Báo cáo và lịch sử xử lý. |
| Điểm | `point_transactions`, `point_daily_quotas`, `point_content_fingerprints`, `point_review_flags` | `userId`, `idempotencyKey`, `day`, `points` | Sổ điểm, hạn mức, chống trùng, cờ xem xét. |
| Nhiệm vụ | `quest_definitions`, `quest_claims`, `achievement_definitions` | `questId`, `period`, `status`, `evidenceKeys` | Cấu hình, nhận thưởng và huy hiệu. |
| Xếp hạng | `monthly_leaderboards`, `monthly_vip_rewards` | `month`, `rows`, `rank`, `status` | Bản chốt và hồ sơ xét thưởng. |

![Hình 2.2. Quan hệ logic dữ liệu MongoDB](figures/data-model.png)

**Hình 2.2. Quan hệ logic giữa các nhóm dữ liệu MongoDB.**

Sơ đồ biểu diễn quan hệ logic, không phải sơ đồ khóa ngoại vật lý. `users.id` xuất hiện ở tài khoản sở hữu bình luận, bài viết, điểm, thông báo và đơn VIP. `community_posts._id` là trục của bình luận, vote, poll và lưu bài; `comments.id` thuộc luồng bình luận phim, không dùng chung `community_post_comments`. Điểm lưu theo giao dịch, vì vậy trạng thái điểm hiện tại được tính từ các bản ghi cộng và hoàn, còn `monthly_leaderboards` giữ ảnh chụp kết quả sau khi chốt tháng.

### 2.2.3. Thiết kế và tổ chức API

REST API dùng các method GET để truy vấn, POST để tạo hoặc gửi xử lý, PATCH để sửa một phần, PUT cho thao tác đặt trạng thái như vote/follow, DELETE cho xóa hoặc bỏ theo dõi. Các router được gắn dưới `/api/v1`; ví dụ `/auth`, `/vip`, `/community/posts`, `/points` và `/quests`. Request ghi dữ liệu nhận JSON hoặc multipart khi có ảnh; response chủ yếu là JSON với dữ liệu, phân trang hoặc thông điệp lỗi. Các API ảnh có giới hạn số tệp, loại và dung lượng ở middleware riêng.

Lớp `api.js` ở frontend gắn Bearer access token, gửi cookie cho luồng refresh và xử lý làm mới khi cần. Backend xác minh lại mọi yêu cầu nhạy cảm bằng middleware; các route quản trị còn áp dụng role hoặc middleware riêng của module. Với cập nhật nội dung cá nhân, backend kiểm tra id người dùng trong phiên đối với tác giả hoặc chủ sở hữu, thay vì tin id gửi trong body. Các route có rate limit như đăng nhập, tạo đơn VIP, báo cáo hoặc hành động điểm hạn chế lạm dụng. Các lỗi nghiệp vụ về trạng thái đã duyệt, nhận thưởng trùng hoặc không sở hữu tài nguyên được phản ánh bằng status HTTP phù hợp.

## 2.3. Xây dựng các chức năng chính

### 2.3.1. Tổng quan chức năng của các thành viên khác

Nguyễn Hoàng Nam phụ trách thông tin phim, mùa và tập, công cụ quản trị nội dung và luồng phát video. Danh mục phim trong MongoDB là nguồn để các trang bình luận, bài cộng đồng có liên kết phim và thông báo tập mới tham chiếu. Phần phát trực tuyến sử dụng dữ liệu nguồn và tuyến HLS; với nguồn R2, backend có tuyến proxy HLS được cấu hình để kiểm soát truy cập. AI Chatbot là chức năng mở rộng triển khai ở dịch vụ Python riêng, phục vụ tư vấn và gợi ý phim. Chương này chỉ sử dụng những quan hệ tích hợp đó; chi tiết xử lý video và mô hình gợi ý thuộc phạm vi của Nam.

Hải phụ trách tìm kiếm/lọc, phim yêu thích, đánh giá phim và phần gợi ý xem tiếp trên giao diện trang chủ. `ratings` thể hiện đánh giá phim; bình luận phim dùng `comments` và thuộc phạm vi của Đỗ Công Dư. Bộ lọc bình luận là chức năng mở rộng hỗ trợ xử lý nội dung. Cấu hình có thành phần Elasticsearch nhưng tuyến khám phá khi chọn MongoDB cần được đọc theo nhánh chạy thực tế; vì vậy báo cáo không xem Elasticsearch là nguồn dữ liệu bắt buộc của mọi truy vấn tìm kiếm. Những trang do Hải xây dựng cung cấp ngữ cảnh phim để người dùng chuyển sang xem, bình luận hoặc tạo bài liên kết phim.

Khoa phụ trách lịch sử và tiến độ xem, lưu vị trí để tiếp tục phát. Dữ liệu `watch_history` còn giúp tác vụ nền xác định người quan tâm khi thông báo tập mới. Watch Party, đồng bộ trạng thái phát và camera/voice là phạm vi mở rộng của Khoa; phần tích hợp dùng các route và namespace riêng, không trộn với Socket.IO thông báo cá nhân. Ngọc thực hiện quản lý phiên bản, merge, tích hợp module và phối hợp với Nam ở giao diện quản trị. Đóng góp tích hợp của Ngọc được trình bày theo vai trò kết nối các phần của nhóm, không gán các module nghiệp vụ của thành viên khác cho Ngọc.

### 2.3.2. Quản lý người dùng

Đăng ký là điểm vào của tài khoản nội bộ. Giao diện `RegisterPage.jsx` nhận thông tin, gọi `POST /api/v1/auth/register`; backend chuẩn hóa và kiểm tra dữ liệu, bảo vệ tần suất yêu cầu và lưu document vào `users`. Các ràng buộc duy nhất trên email và username ngăn hai tài khoản cùng định danh. Người dùng đã có tài khoản xem thông tin bằng `/auth/me`, thay avatar qua module ảnh riêng và có thể sửa tên hiển thị/mô tả ở hồ sơ cộng đồng. Trang hồ sơ cá nhân hiện tại hiển thị username, email và form avatar; mã nguồn chưa cho thấy form sửa username hoặc email trên trang này.

Document `users` gồm định danh, tên, email, ảnh đại diện, trạng thái, vai trò và các trường liên quan VIP/bảo mật. Không nên hiểu đây là một mô hình hồ sơ thuần túy: `status` quyết định tài khoản có thể dùng phiên; `role` được backend dùng để áp quyền; `vip_expires_at` phản ánh quyền VIP hiện thời. Khi hiển thị công khai trong Cộng đồng, API hồ sơ chỉ chọn các trường được phép công bố. Điều này tránh đưa password hash hay dữ liệu MFA vào response của bảng tin.

Ở phía quản trị, `UsersAdminPage.jsx` lấy danh sách người dùng từ route admin. Admin có thể điều chỉnh trạng thái và vai trò theo quy tắc route thực tế; thay đổi trạng thái tài khoản còn tạo dấu vết kiểm duyệt trong một số luồng. Việc khóa tài khoản không chỉ ẩn một nút giao diện: middleware xác thực kiểm tra trạng thái hiện hành trên MongoDB, nên yêu cầu tiếp theo từ phiên cũ cũng phải tuân theo trạng thái mới. Các thao tác quản trị có validation và không nên được thực hiện bằng cách sửa trực tiếp trường role từ frontend thông thường.

**Bảng 2.3. API tiêu biểu của quản lý người dùng**

| Method và đường dẫn | Vai trò | Xử lý chính |
|---|---|---|
| `POST /api/v1/auth/register` | Khách | Tạo tài khoản nội bộ sau kiểm tra dữ liệu. |
| `GET /api/v1/auth/me` | Người dùng | Trả tài khoản hiện hành từ phiên hợp lệ. |
| `PUT /api/v1/profile/avatar` | Người dùng | Tải ảnh đại diện lên R2 khi cấu hình đủ. |
| `PATCH /api/v1/community/users/me` | Người dùng | Cập nhật tên hiển thị và mô tả cộng đồng. |
| `GET /api/v1/admin/users` | Admin | Truy vấn danh sách tài khoản. |
| `PATCH /api/v1/admin/users/:id` | Admin | Thay đổi dữ liệu quản trị theo trường cho phép. |

Luồng quản lý người dùng bắt đầu ở UI, qua API rồi tới `users`; mọi hành động sau đăng ký đều dựa vào id từ phiên đã xác thực. Ảnh đại diện do `avatar.routes.js` tiếp nhận, xử lý và ghi lên R2; nếu thiếu cấu hình R2, route trả lỗi thay vì coi upload đã thành công. Tên hiển thị/mô tả do `profiles.routes.js` cập nhật. Sự thay đổi hồ sơ cần được phản ánh ở bình luận và cộng đồng thông qua dữ liệu tác giả được truy vấn hoặc DTO trả về, chứ không sao chép toàn bộ hồ sơ vào từng document tương tác.

**[CHÈN HÌNH 2.3: Giao diện quản lý người dùng và hồ sơ cá nhân thực tế]**

### 2.3.3. Bảo mật tài khoản

Luồng đăng nhập của ZFLIX có hai tầng: mật khẩu và, nếu bật, mã MFA. `POST /api/v1/auth/login` kiểm tra tài khoản đang hoạt động, khóa tạm thời do nhập sai và password hash bằng bcrypt. Khi không bật MFA, backend tạo `auth_sessions`, access JWT thời hạn ngắn và refresh token trong cookie. Khi bật MFA, response mới chỉ chứa challenge; sau khi `mfa/verify` chấp nhận TOTP hoặc recovery code, phiên và token mới được cấp. Vì vậy việc nhập đúng mật khẩu không tự động hoàn tất đăng nhập đối với tài khoản bật MFA.

![Hình 2.4. Luồng đăng nhập và quản lý phiên](figures/auth-flow.png)

**Hình 2.4. Luồng đăng nhập, MFA và kiểm tra phiên.**

Access JWT dùng thuật toán HS256 và chứa định danh người dùng, phiên. Middleware kiểm tra chữ ký, thuật toán được cho phép, sau đó đối chiếu session chưa bị thu hồi và tài khoản còn hoạt động. Quyền truy cập được lấy từ dữ liệu người dùng hiện tại thay vì tin vai trò cũ trong token. Refresh token chỉ lưu bản băm SHA-256 ở `auth_sessions`; khi refresh, token được xoay vòng. Đăng xuất thu hồi phiên liên quan và xóa cookie; đăng xuất tất cả hoặc đổi/đặt lại mật khẩu cũng làm vô hiệu các phiên theo quy trình bảo mật.

Đổi mật khẩu yêu cầu phiên hợp lệ và mật khẩu cũ. Quên mật khẩu trả kết quả không tiết lộ email có tồn tại hay không; reset dùng mã ngẫu nhiên, lưu hash và hạn dùng trong `password_reset_tokens`, chỉ cho sử dụng một lần. Mã nguồn có cơ chế giao token trong môi trường phát triển/kiểm thử; báo cáo không khẳng định đã có nhà cung cấp email production. MFA/TOTP lưu secret được mã hóa, recovery code dạng băm và dùng một lần; challenge có thời hạn và giới hạn số lần thử. Frontend `AccountSecurityPage.jsx`, `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx` thể hiện các thao tác tương ứng.

Ở biên HTTP, ứng dụng dùng Helmet, CORS giới hạn origin, giới hạn payload và rate limit cho các endpoint bảo mật. Các route thay đổi cookie/trạng thái yêu cầu kiểm tra frontend origin. `ProtectedRoute` ở React cải thiện điều hướng, nhưng backend mới là nơi quyết định 401/403. Đây là điểm thiết kế quan trọng vì việc ẩn một trang admin không ngăn được người dùng gọi API trực tiếp. `security_events` và giao diện admin bảo mật hỗ trợ quan sát sự kiện; các chỉ số vận hành thực tế không được suy ra chỉ từ mã nguồn.

**Bảng 2.4. API tiêu biểu của bảo mật tài khoản**

| Method và đường dẫn | Dữ liệu/điều kiện | Kết quả nghiệp vụ |
|---|---|---|
| `POST /api/v1/auth/login` | Email, mật khẩu | Phiên hoặc challenge MFA. |
| `POST /api/v1/auth/refresh-token` | Refresh cookie hợp lệ | Xoay vòng refresh, cấp access token. |
| `POST /api/v1/auth/logout` | Cookie/phiên hiện tại | Thu hồi phiên và xóa cookie. |
| `GET /api/v1/auth/sessions` | Access token | Danh sách phiên để quản lý. |
| `POST /api/v1/auth/forgot-password` | Email | Khởi tạo luồng reset không lộ tài khoản. |
| `POST /api/v1/auth/reset-password` | Mã reset, mật khẩu mới | Đổi mật khẩu, vô hiệu phiên cũ. |

**[CHÈN HÌNH 2.5: Giao diện cài đặt bảo mật và quản lý phiên thực tế]**

### 2.3.4. Hệ thống bình luận

Bình luận phim gắn với `production_id` và có thể gắn `episode_id`, cho phép trao đổi tại trang phim hoặc tập. API `GET /api/v1/productions/:productionId/comments` trả danh sách phân trang kèm thông tin tác giả, số trả lời và biểu quyết; khách đọc được nội dung hiện hữu, còn đăng bình luận yêu cầu đăng nhập. `POST` nhận nội dung và ảnh qua middleware; dữ liệu được kiểm tra độ dài, quyền truy cập, id tập thuộc phim và khóa idempotency cho yêu cầu lặp. Mối quan hệ `parent_id` tạo cây trả lời; backend trả số lượng để frontend tải từng tầng, tránh phải đưa cả cây vào một response lớn.

![Hình 2.6. Luồng xử lý bình luận phim](figures/comment-flow.png)

**Hình 2.6. Luồng thêm bình luận, trả lời và phát sinh thông báo.**

Người viết sửa bình luận qua `PATCH /api/v1/comments/:commentId`, xóa qua `DELETE`; backend kiểm tra tác giả và trạng thái trước khi thay đổi. Bình luận có ảnh dùng module xử lý ảnh riêng và khóa lưu trữ; khi xóa/sửa phải quản lý ảnh còn được tham chiếu. Vote dùng `movie_comment_votes`, tính tổng upvote/downvote và phiếu của người xem; `PUT /api/v1/comments/:commentId/vote` bảo đảm mỗi tài khoản có trạng thái biểu quyết phù hợp. Báo cáo bình luận ghi vào `community_reports` với `comment_source='movie'`, nhờ đó giao diện kiểm duyệt chung vẫn biết phải tác động tới `comments` chứ không phải bình luận diễn đàn.

Trả lời trực tiếp có thể tạo thông báo cho tác giả bình luận cha; bình luận gốc có thể thông báo cho chủ nội dung theo quy tắc service. Các sự kiện tương tác còn có thể kích hoạt điểm nếu thỏa nội dung và hạn mức. Việc gửi thông báo hoặc cộng điểm được đặt theo luồng xử lý backend, không dựa vào frontend đoán trạng thái. Khi nội dung bị xóa hoặc kiểm duyệt, service điểm có cơ chế bù trừ để tránh giữ điểm của hoạt động không còn hợp lệ.

**Bảng 2.5. API tiêu biểu của bình luận phim**

| Method và đường dẫn | Vai trò | Tác động dữ liệu |
|---|---|---|
| `GET /api/v1/productions/:id/comments` | Mọi người | Đọc `comments` và tổng vote. |
| `POST /api/v1/productions/:id/comments` | Người dùng | Tạo bình luận/trả lời, ảnh và sự kiện liên quan. |
| `PATCH /api/v1/comments/:id` | Tác giả | Sửa nội dung/ảnh được phép. |
| `DELETE /api/v1/comments/:id` | Tác giả hoặc quyền phù hợp | Đổi trạng thái nội dung. |
| `PUT /api/v1/comments/:id/vote` | Người dùng | Cập nhật `movie_comment_votes`. |
| `POST /api/v1/comments/:id/reports` | Người dùng | Ghi báo cáo kiểm duyệt. |

**[CHÈN HÌNH 2.7: Bình luận phim, trả lời và báo cáo thực tế]**

### 2.3.5. Hệ thống thông báo

Thông báo có hai phần: bản ghi lưu trong `notifications` và tín hiệu Socket.IO tới người đang kết nối. Service tạo thông báo xác định người nhận, loại, tiêu đề, nội dung, thực thể nguồn, đường điều hướng và deduplication key. Sau khi ghi, service mới phát bản tin tới room `user:<id>` của namespace `/notifications`; socket được xác thực khi kết nối. Cách làm này giữ lại thông báo cho người dùng ngoại tuyến và giúp giao diện cập nhật gần thời gian thực khi đang mở trang.

![Hình 2.8. Luồng tạo và nhận thông báo](figures/notification-flow.png)

**Hình 2.8. Luồng lưu thông báo và phát Socket.IO.**

Nguồn thông báo gồm trả lời bình luận phim/bài viết, tương tác phù hợp, follow, kết quả kiểm duyệt, bảo mật tài khoản, đơn VIP, điểm/nhiệm vụ và tập phim mới. Tác vụ tập mới dùng `notification_jobs` để xử lý nền theo người có lịch sử xem. Danh sách tại `GET /api/v1/notifications` được phân trang; API số chưa đọc, đánh dấu từng thông báo hoặc tất cả, xóa và cài đặt tùy chọn nằm trong `community.routes.js`. Người dùng chỉ được truy vấn hoặc sửa thông báo có `user_id` của chính mình. Cơ chế chống trùng ở service và sự kiện tương tác giúp hạn chế thông báo lặp do gửi lại request.

Frontend `NotificationsPage.jsx` và thành phần cài đặt thông báo lấy dữ liệu REST để khôi phục trạng thái chính xác; Socket.IO chỉ kích hoạt cập nhật tức thời. Nếu kết nối socket gián đoạn, danh sách REST vẫn là nguồn dữ liệu. Các loại thông báo có thể tuân theo tùy chọn người nhận; thông báo hệ thống/bảo mật cần đọc đúng chính sách trong `notification-preferences.js`, không giả định mọi loại có thể tắt. Thời điểm phát và thời điểm đọc là thuộc tính của bản ghi, khác với trạng thái đã xem giao diện của trình duyệt.

**Bảng 2.6. API tiêu biểu của thông báo**

| Method và đường dẫn | Mục đích |
|---|---|
| `GET /api/v1/notifications` | Danh sách, lọc, phân trang. |
| `GET /api/v1/notifications/unread-count` | Đếm thông báo chưa đọc. |
| `PATCH /api/v1/notifications/:id/read` | Đánh dấu một bản ghi đã đọc. |
| `PATCH /api/v1/notifications/read-all` | Đánh dấu toàn bộ đã đọc. |
| `GET/PATCH /api/v1/notifications/preferences` | Đọc hoặc cập nhật tùy chọn. |

**[CHÈN HÌNH 2.9: Trang thông báo và tùy chọn nhận thông báo thực tế]**

### 2.3.6. VIP

VIP được mô hình bằng gói (`subscription_plans`), đơn (`transactions`) và lịch sử quyền (`user_subscriptions`). Route công khai cho người đã đăng nhập chỉ trả gói đang hoạt động; mã nguồn hỗ trợ cấu hình gói theo 1 hoặc 12 tháng. Khi đặt mua, backend lấy snapshot tên, giá và số tháng vào đơn, tạo mã chuyển khoản, số tiền và dữ liệu QR. Snapshot giữ thông tin tại thời điểm đặt, tránh thay đổi giá gói về sau làm sai một đơn đang chờ. Trạng thái đầu là `PENDING`; người dùng gửi xác nhận chuyển khoản để chuyển `WAITING_REVIEW`.

![Hình 2.10. Quy trình đăng ký và xét duyệt VIP](figures/vip-flow.png)

**Hình 2.10. Quy trình đơn VIP và cập nhật thời hạn.**

Admin hoặc moderator xem đơn và quyết định chấp thuận hoặc từ chối qua route quản trị; chỉ admin được sửa giá và thời hạn gói. Quyết định chỉ áp dụng cho đơn còn `WAITING_REVIEW`, nên thao tác lặp sau khi duyệt nhận lỗi xung đột. Khi chấp thuận, transaction MongoDB cập nhật đơn thành `PAID`, tính ngày bắt đầu từ thời điểm hiện tại hoặc ngày hết hạn VIP đang còn hiệu lực, cập nhật `users.vip_expires_at`, tạo `user_subscriptions` và ghi lịch sử xét duyệt. Khi từ chối, đơn thành `REJECTED`, lưu lý do. Hai kết quả đều tạo thông báo cho chủ đơn.

Đây là quy trình QR/chuyển khoản và xác nhận thủ công; việc người dùng bấm nút đã chuyển khoản không phải chứng cứ hệ thống tự đối soát giao dịch ngân hàng. Frontend `VipPage.jsx` cho xem gói, đơn và thời hạn; `VipPaymentsAdminPage.jsx` phục vụ hàng chờ xét duyệt. Có giới hạn số đơn chưa hoàn tất và rate limit tạo đơn. Job hết hạn VIP hỗ trợ gửi thông báo liên quan đến thời hạn; quyền hiện hành vẫn dựa trên mốc `vip_expires_at` và kiểm tra tại backend.

**Bảng 2.7. API tiêu biểu của VIP**

| Method và đường dẫn | Quyền | Tác động |
|---|---|---|
| `GET /api/v1/vip/plans` | Người dùng | Đọc gói đang bán. |
| `POST /api/v1/vip/orders` | Người dùng | Tạo đơn `PENDING`. |
| `POST /api/v1/vip/orders/:id/submit` | Chủ đơn | Chuyển sang `WAITING_REVIEW`. |
| `GET /api/v1/admin/vip-payments/orders` | Admin/Moderator | Xem hàng chờ. |
| `POST /api/v1/admin/vip-payments/orders/:id/review` | Admin/Moderator | Duyệt/từ chối và thông báo. |
| `PUT /api/v1/admin/vip-payments/plans/:id` | Admin | Chỉnh gói. |

**[CHÈN HÌNH 2.11: Giao diện đăng ký VIP và danh sách đơn chờ duyệt thực tế]**

### 2.3.7. Cộng đồng/Diễn đàn

Hệ thống Cộng đồng mở rộng trải nghiệm từ trang xem phim sang trao đổi giữa thành viên. Frontend có bảng tin, trình soạn bài, thảo luận, hồ sơ, nhiệm vụ và bảng xếp hạng; backend tách route bài viết, hồ sơ, kiểm duyệt, điểm và nhiệm vụ. Module dùng chung tài khoản, phim, thông báo và VIP nhưng dữ liệu bài viết nằm trong các collection riêng. Phần chụp khung hình khi xem phim từng xuất hiện trong mã cũ đã bị bỏ khỏi luồng giao diện hiện tại, vì vậy không được tính là một chức năng đang cung cấp. Một số field `community_id` và schema nhóm còn tồn tại, song chưa đủ căn cứ để coi hệ thống tạo/quản lý nhóm là hoàn chỉnh.

**A. Quản lý bài viết và bảng tin.** `CommunityComposer.jsx` gửi nội dung tới `POST /api/v1/community/posts` hoặc `/with-images` khi có ảnh. Backend kiểm tra loại bài, tiêu đề/nội dung, ảnh, thẻ, liên kết phim/tập, quyền hiển thị và trạng thái trước khi ghi `community_posts`. Category hỗ trợ thảo luận, review, hỏi đáp, tin tức, meme và poll; poll lưu phương án ở bài, phiếu lựa chọn nằm trong `community_poll_votes`. Review ở đây là loại bài thảo luận, còn `ratings` là đánh giá phim trong module khác; không thể thay thế lẫn nhau. Bài có liên kết `production_id` hoặc `episode_id` có thể dẫn người đọc về nội dung phim tương ứng. Ảnh được kiểm tra bằng module `post-images.js`, lưu qua R2 khi có cấu hình hoặc cơ chế local dành cho môi trường phát triển; không thể suy ra mọi môi trường đều đã cấu hình R2.

Bảng tin `GET /api/v1/community/posts` áp dụng tìm kiếm, category, sắp xếp và phân trang; lựa chọn theo dõi dựa trên `community_follows`. Phần tử response bổ sung tác giả, thông tin phim, tổng vote, số phiếu poll và trạng thái lưu của người xem. Dữ liệu này được tổng hợp cho màn hình thay vì để client gọi riêng từng collection. Chi tiết bài dùng `GET /:id`; sửa bằng `PATCH /:id` phải là tác giả, xóa bằng `DELETE /:id` theo quyền chủ bài hoặc quyền kiểm duyệt phù hợp. Lưu/bỏ lưu dùng `community_saved_posts`; tính duy nhất theo cặp người dùng–bài viết làm rõ trạng thái nút lưu. Quyền đọc của bài được kiểm tra ở backend, kể cả khi truy vấn từ trang cá nhân hoặc danh sách đã lưu.

**B. Tương tác cộng đồng.** Bình luận bài viết ở `community_post_comments` có `post_id`, `author_id`, `parent_id`, nội dung, ảnh, trạng thái và cờ spoiler. Route lấy bình luận phân trang theo bài và cha; route context hỗ trợ điều hướng trực tiếp vào một nhánh trả lời. Tạo, sửa, xóa đều kiểm tra quyền xem bài và quyền tác giả; cây trả lời được giới hạn độ sâu trong xử lý hiện hành. Các dấu `@mention` được phát hiện qua service, liên hệ với gợi ý tài khoản và thông báo. Cờ spoiler giúp giao diện che nội dung nhạy cảm về cốt truyện. Khi xóa, bản ghi có thể được giữ dạng đánh dấu xóa để không làm đứt mạch thảo luận; ảnh gắn với bản ghi được dọn theo luồng phù hợp.

Upvote/downvote bài lưu ở `community_post_votes`; biểu quyết bình luận lưu `community_comment_votes`. Mỗi thao tác cập nhật phiếu và bộ đếm trong transaction, sau đó response cho UI biết tổng và phiếu của người xem. Poll vote dùng cặp bài–người dùng để mỗi tài khoản chỉ có một lựa chọn hiện hành và có thể đổi lựa chọn theo route. Các tương tác hợp lệ có thể phát thông báo và điểm, nhưng quyền nhận điểm không đồng nghĩa với mọi lần bấm vote: service điểm kiểm tra loại sự kiện, khóa chống trùng, hạn mức và dấu hiệu thao túng. Bình luận phim và bình luận diễn đàn độc lập về collection, route và khóa liên kết: hệ phim dùng `comments`/`movie_comment_votes` cùng `production_id`; diễn đàn dùng `community_post_comments`/`community_comment_votes` cùng `post_id`. Chúng chỉ chia sẻ tài khoản, hạ tầng thông báo, tính điểm và giao diện kiểm duyệt có phân biệt nguồn.

**C. Hồ sơ cộng đồng.** `CommunityProfilePage.jsx` đọc hồ sơ công khai, bài và hoạt động phù hợp quyền xem từ `/api/v1/community/users/:id`. Người dùng chỉnh phần mô tả/tên hiển thị cộng đồng qua `PATCH /me`, không sửa vai trò hoặc trường bảo mật từ hồ sơ này. Route follow/unfollow ghi `community_follows`, từ đó tạo danh sách người theo dõi, đang theo dõi và tùy chọn bảng tin theo dõi. Sự kiện follow có thể tạo thông báo cho người được theo dõi. Danh sách hoạt động được chọn theo trạng thái công khai; các tương tác riêng tư không nên bị công khai chỉ vì người xem biết id tài khoản. Hồ sơ cộng đồng cùng dùng `users.id` với hồ sơ tài khoản, nhưng là bề mặt công khai có quy tắc chọn trường khác.

**D. Điểm đóng góp.** `points.service.js` định nghĩa các loại sự kiện `post`, `review`, `comment`, `answer`, `upvote`, `milestone`, `report`. Theo cấu hình mặc định tại commit được khảo sát, điểm lần lượt là 10, 15, 3, 5, 2, 20, 5; hạn mức ngày tương ứng 3, 2, 10, 5, 30, không áp hạn mức cho `milestone`, và 3. Admin có thể chỉnh cấu hình trong `point_settings`, vì vậy các con số mặc định không phải chính sách bất biến của hệ thống. Điểm chỉ sinh ở những lời gọi `awardPoint` được route nghiệp vụ thực sự kích hoạt và vượt qua kiểm tra hợp lệ; việc có tên loại điểm trong cấu hình chưa chứng minh mọi hành động trên giao diện đều được thưởng.

Mỗi giao dịch điểm ghi `userId`, loại, nguồn, số điểm, ngày/tháng và `idempotencyKey` vào `point_transactions`. Khóa duy nhất dựa trên loại hành động, nguồn và người tác động chặn cộng trùng do retry. Với nội dung có văn bản, fingerprint theo người dùng–loại–ngày–nội dung đã chuẩn hóa chặn sao chép lặp để lấy điểm. `point_daily_quotas` tăng trong cùng Mongo transaction với hành động và sổ điểm; khi đạt hạn mức, hành động nội dung vẫn có thể thành công nhưng không được cộng điểm. Tương tác upvote lặp từ một tác nhân hoặc tăng dồn trong một giờ tạo `point_review_flags` để admin xem xét; đây là cờ nghi vấn, không mặc định kết luận gian lận.

Khi bài hoặc bình luận bị xóa/ẩn theo điều kiện route, `reversePoints` ghi giao dịch âm liên kết bản ghi gốc. Sổ cái không xóa lịch sử cộng điểm, nhờ đó có thể giải thích số dư và kiểm tra tác động của kiểm duyệt. Phần điểm còn hỗ trợ điều chỉnh thủ công qua API admin có lý do và bản ghi. Người dùng xem tổng điểm, lịch sử và bảng xếp hạng bằng `/api/v1/points/me`, `/me/history`, `/leaderboard`. Những kiểm soát này giải quyết ba vấn đề nghiệp vụ: gửi lại request, spam nội dung tương tự và nội dung bị thu hồi sau khi đã được thưởng.

![Hình 2.12. Luồng ghi nhận và hoàn điểm](figures/points-flow.png)

**Hình 2.12. Luồng tính điểm, hạn mức và hoàn điểm cộng đồng.**

**E. Hệ thống nhiệm vụ.** `quests.service.js` tạo tập nhiệm vụ ngày và tuần mặc định cho đăng bài, review, bình luận và nhận upvote. Ví dụ mặc định: nhiệm vụ ngày cần một bài viết cho 5 điểm, một review cho 8 điểm, ba bình luận cho 5 điểm, năm upvote hợp lệ cho 7 điểm; nhiệm vụ tuần có ngưỡng cao hơn. Admin có thể bật/tắt hoặc điều chỉnh định nghĩa ở `quest_definitions`. Tiến độ không dựa trên một bộ đếm client: service đọc `point_transactions` dương theo khoảng ngày/tuần, loại hành động và thời điểm kích hoạt nhiệm vụ; giao dịch đã bị đảo được loại bằng phép nối theo `reverses`. Kỳ ngày/tuần được tính theo múi giờ Asia/Ho_Chi_Minh.

Khi tiến độ đạt ngưỡng, người dùng phải chủ động gọi `POST /api/v1/quests/:id/claim`. Trong transaction, backend xác nhận tài khoản đủ điều kiện, định nghĩa đang hoạt động, kỳ nhận và các evidence key còn hợp lệ; `_id` của `quest_claims` gồm nhiệm vụ, kỳ và user giúp chặn nhận lại. Service ghi claim, thêm giao dịch thưởng nhiệm vụ vào cùng sổ điểm và tạo thông báo. Nếu điều kiện sau đó bị thu hồi bởi hoàn điểm, trạng thái claim có thể bị đánh dấu thu hồi theo logic service. `achievement_definitions` và route achievements cung cấp huy hiệu dựa trên số sự kiện hoặc kết quả Top 10 đã được duyệt; huy hiệu hiển thị không thay cho việc cấp VIP.

![Hình 2.13. Luồng nhiệm vụ và nhận thưởng](figures/quest-flow.png)

**Hình 2.13. Luồng xác nhận nhiệm vụ và nhận điểm.**

Trang `QuestsPage.jsx` hiển thị tiến độ, điều kiện, trạng thái đã nhận và thao tác nhận thưởng; trang admin có thể quản lý định nghĩa. Việc tiến độ đạt mức yêu cầu khác với hoàn tất nhận thưởng, bởi `claim` là hành động riêng. Kết quả nhận trùng trả xung đột, còn nhiệm vụ chưa đạt điều kiện không thể nhận. Những bảo vệ đó nằm ở server, nên chỉnh sửa dữ liệu hiển thị trên trình duyệt không làm thay đổi số điểm.

**F. Bảng xếp hạng và phần thưởng.** `leaderboard(month)` cộng toàn bộ giao dịch điểm trong tháng, gồm bản ghi cộng và bản ghi hoàn. Service loại người dùng không còn hoạt động và điểm không dương. Thứ hạng xếp theo điểm giảm dần; khi bằng điểm, dùng thời điểm đạt tổng điểm trước hơn, rồi id người dùng để có thứ tự ổn định. Kết quả công khai lấy Top 100 và hạng của người xem; giao diện `LeaderboardPage.jsx` kèm lịch sử điểm cá nhân. Trong tháng đang mở, điểm có thể đổi do hoạt động mới hoặc hoàn điểm. Khi chốt, `monthly_leaderboards` lưu snapshot để kết quả tháng không bị tính lại theo dữ liệu về sau.

`closeMonth` có thể được admin gọi hoặc worker định kỳ gọi nếu bật `POINTS_MONTH_CLOSE_ENABLED`; thao tác chốt sinh các hồ sơ `monthly_vip_rewards` ở trạng thái `pending_review` hoặc `excluded`. Cấu hình mặc định nêu Top 1 đạt ít nhất 800 điểm có thể nhận 30 ngày VIP, Top 2 ít nhất 500 điểm nhận 15 ngày, Top 3 ít nhất 300 điểm nhận 7 ngày. Top 4–10 có thể nhận huy hiệu. Các ngưỡng này lấy từ mã nguồn và có thể được admin cấu hình lại. Thành viên có cờ gian lận đã xác nhận hoặc đang bị khóa kiểm duyệt không đủ điều kiện thưởng. Nếu Top 1–3 không đạt ngưỡng, hệ thống không tự chuyển phần thưởng VIP thành huy hiệu trong nhánh này.

![Hình 2.14. Chốt hạng và xét duyệt phần thưởng](figures/ranking-flow.png)

**Hình 2.14. Quy trình chốt bảng xếp hạng và xét duyệt thưởng.**

Chốt tháng không cấp VIP. Admin phải gọi route xét duyệt từng hồ sơ thưởng; quyết định có thể loại hoặc chấp thuận cùng lý do và lưu lịch sử. Khi thưởng VIP được chấp thuận, service cập nhật `users.vip_expires_at`, tạo `user_subscriptions` có `source='monthly_reward'`, ghi trạng thái `granted` và thông báo. Với huy hiệu, trạng thái chấp thuận và dữ liệu thành tích được dùng để hiển thị. Như vậy VIP mua qua đơn và VIP thưởng qua xếp hạng hội tụ tại quyền thời hạn của tài khoản nhưng có nguồn gốc khác nhau để đối chiếu. `PointsAdminPage.jsx` hỗ trợ cấu hình, chốt tháng, xem hồ sơ và duyệt; `QuestsAdminPage.jsx` quản lý nhiệm vụ.

**Bảng 2.8. Quy tắc mặc định của điểm và thưởng tháng**

| Sự kiện/Thứ hạng | Điểm hoặc ngưỡng | Hạn mức/Phần thưởng | Điều kiện chính |
|---|---|---|---|
| Bài / review | 10 / 15 | 3 / 2 lần ngày | Nội dung hợp lệ, không trùng. |
| Bình luận / trả lời | 3 / 5 | 10 / 5 lần ngày | Hành động đủ điều kiện. |
| Upvote / báo cáo | 2 / 5 | 30 / 3 lần ngày | Chống lạm dụng, theo route. |
| Top 1 | Từ 800 điểm | 30 ngày VIP | Chờ Admin duyệt. |
| Top 2 | Từ 500 điểm | 15 ngày VIP | Chờ Admin duyệt. |
| Top 3 | Từ 300 điểm | 7 ngày VIP | Chờ Admin duyệt. |
| Top 4–10 | Có thứ hạng | Huy hiệu | Chờ Admin duyệt. |

**G. Báo cáo và kiểm duyệt.** Người dùng có thể báo cáo bài hoặc bình luận với lý do như spam, quấy rối, nội dung không phù hợp, spoiler, gian lận hoặc lý do khác. Route lưu `community_reports` với người báo cáo, loại nguồn, đối tượng, trích đoạn, lý do và trạng thái `open`. Khóa theo người báo cáo–đối tượng hạn chế gửi trùng. Riêng bình luận phim được phân biệt bằng `comment_source='movie'`; bình luận diễn đàn dùng nguồn cộng đồng. Giao diện quản trị `ModerationAdminPage.jsx` hiển thị hàng chờ và kết quả xử lý; moderator/admin được phép thực hiện theo middleware thực tế của router.

Service kiểm duyệt hỗ trợ bác báo cáo, ẩn, xóa, cảnh cáo hoặc khóa theo thời hạn; tác động lên đúng collection và ghi `moderation_audit`. Việc xóa/ẩn nội dung có thể dẫn đến hoàn điểm và thu hồi điều kiện nhiệm vụ. Kết quả tạo thông báo cho người báo cáo, và khi phù hợp cho chủ nội dung. Ngoài báo cáo nội dung còn có cờ bất thường điểm để admin kiểm tra. Quy trình này tách việc phát hiện của cộng đồng khỏi quyết định xử lý; một báo cáo gửi lên không mặc nhiên làm nội dung biến mất hoặc khóa tài khoản.

**H. Thiết kế và hiện thực phối hợp.** Tại frontend, `CommunityPage.jsx` tổ chức bảng tin, `CommunityComposer.jsx` tạo bài, `PostComments.jsx` xử lý cây thảo luận, `CommunityProfilePage.jsx` cung cấp hồ sơ, còn `QuestsPage.jsx` và `LeaderboardPage.jsx` trình bày gamification. Backend chia `posts.routes.js`, `profiles.routes.js`, `moderation.routes.js`, `points.routes.js`, `quests.routes.js` và các service liên quan. Ranh giới module giúp một tương tác có thể ghi nhiều hệ dữ liệu: bài viết vào `community_posts`, vote vào collection riêng, điểm vào ledger, thông báo vào inbox, báo cáo vào hàng chờ kiểm duyệt. Luồng thay đổi nhiều document sử dụng transaction ở những điểm được service quy định.

**Bảng 2.9. API tiêu biểu của Cộng đồng/Diễn đàn**

| Nhóm | Endpoint tiêu biểu | Dữ liệu chính |
|---|---|---|
| Bài viết | `GET/POST /api/v1/community/posts`, `PATCH/DELETE /:id` | `community_posts` |
| Ảnh/tương tác | `POST /with-images`, `PUT /:id/vote`, `PUT /:id/poll-vote` | Bài, vote, poll |
| Bình luận | `GET/POST /:id/comments`, `PATCH/DELETE /:id/comments/:commentId` | `community_post_comments` |
| Hồ sơ | `GET /api/v1/community/users/:id`, `PUT/DELETE /:id/follow` | `users`, `community_follows` |
| Báo cáo | `POST /api/v1/community/posts/:id/reports`, `POST /api/v1/moderation/reports` | `community_reports` |
| Điểm | `GET /api/v1/points/me`, `/me/history`, `/leaderboard` | `point_transactions` |
| Nhiệm vụ | `GET /api/v1/quests/me`, `POST /:id/claim` | `quest_claims` |
| Quản trị | `/api/v1/admin/points`, `/admin/quests`, `/admin/moderation` | Cấu hình, chốt hạng, duyệt |

**[CHÈN HÌNH 2.15: Bảng tin Cộng đồng, trình tạo bài và hồ sơ thành viên thực tế]**

**[CHÈN HÌNH 2.16: Giao diện nhiệm vụ, bảng xếp hạng và kiểm duyệt thực tế]**

## 2.4. Tích hợp các chức năng trong hệ thống

Định danh người dùng là điểm nối đầu tiên. Đăng ký tạo `users`; đăng nhập tạo phiên, và mọi route ghi bình luận, bài, đơn VIP hay điểm đều dùng id từ middleware. Vai trò và trạng thái được kiểm tra lại trên backend. Khi một tài khoản bị vô hiệu, ảnh hưởng không chỉ ở trang đăng nhập mà cả những hành động đang mở qua phiên cũ. Hồ sơ công khai chỉ lấy trường cần thiết, bảo vệ dữ liệu bảo mật của tài khoản.

Bình luận phim và thảo luận diễn đàn độc lập về dữ liệu nội dung, song cùng gọi các service thông báo và kiểm duyệt. Một câu trả lời được ghi trước, sau đó bản ghi thông báo được tạo cho người nhận hợp lệ và phát tới socket. Khi người dùng quay lại sau thời gian ngoại tuyến, REST API vẫn trả thông báo lưu trong MongoDB. Cộng đồng còn dùng phim/tập làm tham chiếu để đặt ngữ cảnh cho bài viết mà không sao chép kho nội dung phim.

Điểm gắn với hành động có nguồn cụ thể; nhiệm vụ đọc sổ giao dịch điểm để chứng minh tiến độ, bảng xếp hạng tổng hợp cùng sổ theo tháng. Chốt hạng tạo hồ sơ thưởng chờ xét duyệt. Chỉ quyết định của admin mới cấp VIP thưởng, và lịch sử thuê bao ghi rõ nguồn `monthly_reward`; đơn VIP do người dùng mua có `transactions` và route xét duyệt riêng. Hai nguồn không được cộng lẫn thành một giao dịch thanh toán. Kiểm duyệt có thể đảo điểm và ảnh hưởng tiến độ nhiệm vụ hoặc hạng trong tháng chưa chốt, nên sổ cái và dấu vết quyết định cần được giữ.

Các module của Nam, Hải và Khoa cung cấp nội dung phim, khám phá và lịch sử xem để những chức năng trên hoạt động trong ngữ cảnh thực. Quản trị chung do nhóm phối hợp tích hợp các màn hình user, nội dung, VIP và kiểm duyệt. Cơ chế kết nối được thiết kế theo API và document tham chiếu, giúp từng trang nhận đúng phần dữ liệu cần hiển thị mà không biến frontend thành nơi quyết định nghiệp vụ.

## 2.5. Kết chương

Chương 2 đã đi từ yêu cầu tới mô hình MongoDB, tổ chức API và cách hiện thực năm nhóm chức năng chính của Đỗ Công Dư: quản lý người dùng, bảo mật, bình luận phim, thông báo và VIP. Hệ thống Cộng đồng/Diễn đàn được phân tích như một chức năng mở rộng độc lập với bình luận phim, bao gồm bài viết, tương tác, hồ sơ, kiểm duyệt, điểm, nhiệm vụ, bảng xếp hạng và xét duyệt phần thưởng. Những quy tắc chống trùng, giao dịch và phân quyền là các cơ sở kỹ thuật để phối hợp các module. Chương 3 tiếp tục đánh giá các luồng bằng kiểm thử và nêu rõ phạm vi kết quả đã có bằng chứng thực nghiệm.
