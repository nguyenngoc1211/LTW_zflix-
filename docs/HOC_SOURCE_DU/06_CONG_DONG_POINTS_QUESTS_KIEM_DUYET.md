# Học source ZFLIX về Cộng đồng điểm nhiệm vụ và kiểm duyệt

Nhóm này giải thích chuỗi nghiệp vụ: người dùng tạo bài và tương tác → backend ghi nội dung và điểm hợp lệ → nhiệm vụ tính tiến độ từ điểm → người dùng nhận thưởng → bảng xếp hạng chốt tháng → Admin quyết định thưởng VIP hoặc huy hiệu. Khi nội dung vi phạm hoặc bị xóa, hệ thống phải thu hồi các điểm và phần thưởng nhiệm vụ phụ thuộc, đồng thời giữ lịch sử.

Đây là nhóm rộng nhất trong sáu nhiệm vụ, nên tài liệu chia thành bốn phần A, B, C, D nhưng vẫn giữ trong một file để bạn nhìn được các điểm nối. Đọc lần đầu theo thứ tự A → B → C → D; lần sau chọn API cụ thể rồi lần từ UI xuống DB.

Phạm vi là working tree `D:\LTW`, nhánh `Du`, HEAD `67e205e`, ngày 08/12/2026, có thay đổi chưa commit. Cấu hình Compose khai báo MongoDB; chưa kiểm cấu hình tiến trình chạy hay schema DB thật. Lần viết này chỉ đọc source, không chạy API/test nghiệp vụ, job chốt tháng, cấp VIP hoặc ghi database. Các mức điểm dưới đây là mặc định source, không phải truy vấn cấu hình đang lưu ở DB.

Theo [bản đồ nhiệm vụ](../DU_NHIEM_VU_VA_FILE.md) và [tài liệu ôn vấn đáp](../ON_TAP_VAN_DAP_CAC_MODULE_DU.md), nhóm này có phần tích hợp với hệ quản trị, bình luận phim, danh tính, thông báo và entitlement. Không nhận toàn bộ file dùng chung, player/catalog hoặc admin shell là đóng góp cá nhân. Hero Banner không thuộc phạm vi.

## 1 Kiến thức nền và bản đồ tổng thể

**Nội dung gốc và dữ liệu tương tác** được tách. `community_posts` giữ bài; comment, vote, poll, saved và follow có collection riêng. Một người đổi vote không cần chèn một bản bài mới, còn projection có thể ghép trạng thái người xem vào bài trả về.

**Transaction** gom các ghi có quan hệ, ví dụ thêm comment, tăng comment_count, cộng điểm và ghi notification. Nếu một ghi thất bại, MongoDB có thể rollback cả giao dịch. Storage ảnh và Socket.IO nằm ngoài transaction DB; chúng cần bước dọn bù hoặc emit sau commit.

**Ledger** là sổ giao dịch điểm. Tổng điểm là phép cộng các dòng dương và âm, không phải một con số tùy ý frontend gửi. **Reversal** là dòng âm tham chiếu điểm gốc, giúp giữ được nguyên nhân và lịch sử. **Idempotency key** giữ một sự kiện không được cộng nhiều lần khi retry.

**Snapshot** là kết quả đã chốt để đọc lại ổn định. Bảng xếp hạng tháng đang mở được tính từ ledger; tháng đã chốt đọc rows trong monthly_leaderboards. Điểm bị thay đổi sau đó không tự viết lại snapshot.

**Evidence** của Quest là các key điểm hợp lệ làm bằng chứng đạt nhiệm vụ. Khi bằng chứng bị đảo, claim phụ thuộc có thể bị thu hồi. Do đó Quest không chỉ là UI đếm số lần bấm hoặc số bài đang nhìn thấy.

```mermaid
flowchart TD
  U[React tạo bài bình luận và vote] --> R[Router kiểm danh tính dữ liệu và ngữ cảnh]
  R --> P[MongoDB lưu nội dung và tương tác]
  P --> L[Points ghi ledger với khóa và quota]
  L --> Q[Quests đọc sự kiện chưa bị đảo]
  Q --> C[Claim ghi bằng chứng và điểm thưởng]
  L --> B[Bảng xếp hạng tháng]
  B --> S[Chốt snapshot và hồ sơ thưởng chờ]
  S --> A[Admin duyệt hoặc loại]
  A --> V[VIP hoặc huy hiệu cùng notification]
  P --> M[Report và kiểm duyệt]
  M --> X[Ẩn xóa cảnh cáo hoặc khóa]
  X --> Z[Đảo điểm và thu hồi claim phụ thuộc]
  Z --> L
```

| Phần | Backend nên mở trước | Frontend tương ứng |
| --- | --- | --- |
| A Bài viết và tương tác | [posts.routes.js:17](../../backend-node/src/modules/community/posts.routes.js#L17), [profiles.routes.js:35](../../backend-node/src/modules/community/profiles.routes.js#L35) | [CommunityComposer.jsx:16](../../frontend/src/modules/community/CommunityComposer.jsx#L16), [CommunityPage.jsx:132](../../frontend/src/modules/community/CommunityPage.jsx#L132), [PostComments.jsx:111](../../frontend/src/modules/community/PostComments.jsx#L111) |
| B Points và thưởng tháng | [points.service.js:35](../../backend-node/src/modules/community/points.service.js#L35), [points.routes.js:8](../../backend-node/src/modules/community/points.routes.js#L8) | [LeaderboardPage.jsx:8](../../frontend/src/modules/community/LeaderboardPage.jsx#L8), [PointsAdminPage.jsx:10](../../frontend/src/admin/community/PointsAdminPage.jsx#L10) |
| C Quests và thành tích | [quests.service.js:69](../../backend-node/src/modules/community/quests.service.js#L69), [quests.routes.js:8](../../backend-node/src/modules/community/quests.routes.js#L8) | [QuestsPage.jsx:7](../../frontend/src/modules/community/QuestsPage.jsx#L7), [QuestsAdminPage.jsx:9](../../frontend/src/admin/community/QuestsAdminPage.jsx#L9) |
| D Report và kiểm duyệt | [moderation.service.js:9](../../backend-node/src/modules/community/moderation.service.js#L9), [moderation.routes.js:10](../../backend-node/src/modules/community/moderation.routes.js#L10) | [ModerationAdminPage.jsx:10](../../frontend/src/admin/community/ModerationAdminPage.jsx#L10) |
| Hạ tầng | [mongo.js:77](../../backend-node/src/core/database/mongo.js#L77), [community.schema.js:12](../../backend-node/src/modules/community/community.schema.js#L12), [notification.service.js:21](../../backend-node/src/modules/community/notification.service.js#L21) | [api.js:79](../../frontend/src/services/api.js#L79) |

## 2 Phần A Bài viết câu hỏi cảnh phim và tương tác

### 2.1 Một router nhưng hai loại nội dung

`app.js` mount postsRouter vào `/api/v1/community/posts` và `/api/v1/scene-questions`. [posts.routes.js:111](../../backend-node/src/modules/community/posts.routes.js#L111) kiểm req.baseUrl. `contentFilter(req)` tách `community_post` khỏi `scene_question`, có điều kiện tương thích một số dữ liệu cũ chưa có content_type. `postsRouter.param('id',...)` kiểm ID tồn tại theo loại nội dung trước handler có tham số đó.

Đừng chỉ nhìn category. `category:'question'` là bài hỏi đáp thường trong feed; `content_type:'scene_question'` là câu hỏi gắn một khung hình và thời điểm tập phim. Chúng có UX/API khác nhau dù dùng chung collection và một số component.

| Thuộc tính | Bài Community | Câu hỏi cảnh phim |
| --- | --- | --- |
| Root API | `/community/posts` | `/scene-questions` |
| Phân loại | community_post, category review/discussion/question/news/meme/poll | scene_question, type screenshot |
| Tạo | JSON hoặc with-images | with-images, đúng một ảnh và ngữ cảnh tập/thời điểm |
| Form nội dung | Tiêu đề, nội dung và trường theo category | UI dùng một trường câu hỏi, gửi title và content rỗng |
| Bình luận | community_post_comments, type điểm comment | Cùng collection theo post_id, type điểm answer |
| Lưu bài và poll | Có route cho bài thường | Route từ chối các thao tác này |

Source tạo câu hỏi ở [ScreenshotComposer.jsx](../../frontend/src/components/streamingPage/ScreenshotComposer.jsx), phần chụp và hỏi cảnh. Nó lấy frame từ video bằng canvas, giữ episode/timestamp, gửi `post` JSON và field `images` sang `/scene-questions/with-images`. Phần này là tích hợp với player, không phải xây lại hệ phát video. ScreenshotComposer hiện không truyền khóa idempotency như CommunityComposer, nên không khẳng định mọi đường tạo đều chống retry trùng giống nhau.

### 2.2 Hàm validate kiểm điều gì

[posts.routes.js:41](../../backend-node/src/modules/community/posts.routes.js#L41) chỉ nhận các trường allowlist. Title trim và dài tối đa 200, content tối đa 10000. ID liên quan phải dương; tags tối đa 20, loại trùng; isSpoiler phải boolean; visibility là public hoặc members. Rating đi theo bước 0.5 trong khoảng 0.5–5. Poll có 2–10 lựa chọn không trùng sau so sánh chữ thường, mỗi lựa chọn tối đa 120.

Review cần production và rating; poll cần poll_options; members cần community_id. Hàm đọc production/episode để kiểm tồn tại và quan hệ, gồm đường season. Bài có gắn group cần `requireMembership`: cả group lẫn membership active. Có schema collection group không chứng minh toàn bộ CRUD/quản lý nhóm đã hoàn thiện.

Khi sửa, handler truyền previous để merge trường không đổi. Không cho đổi category; screenshot không được đổi phim/tập; poll đã có lựa chọn không được sửa options. Filter `updated_at` bảo vệ khỏi ghi đè thay đổi xảy ra sau lần đọc, lỗi xung đột trả 409. [posts.routes.js:303](../../backend-node/src/modules/community/posts.routes.js#L303).

### 2.3 Tạo bài thường theo từng bước

[CommunityComposer.jsx:82](../../frontend/src/modules/community/CommunityComposer.jsx#L82) lấy kind, title/content, movie/episode và trường review/poll. Có ảnh thì tạo FormData với `post` là JSON string và nhiều `images`; không ảnh thì JSON. `commentRequestHeaders` giữ request key cho cùng lần gửi. Thành công clear key và điều hướng chi tiết bài.

[posts.routes.js:270](../../backend-node/src/modules/community/posts.routes.js#L270) kiểm auth/limiter, validate, membership và request identity, cấp ID và resolve mention. Transaction insert post, xét đủ điều kiện nội dung để gọi awardPoint, ghi mention notification. Sau commit mới emit; `presentMany` ghép tác giả, phim, vote/saved/poll cho viewer trước response 201. Replay cùng khóa/cùng dữ liệu có thể trả 200 với idempotent:true; dùng khóa cũ cho dữ liệu khác trả 409.

Điều kiện có điểm ở đường tạo bài thường là title ít nhất 8 ký tự và meaningfulContent(content,30,5). Nghĩa là bài vẫn có thể lưu hợp lệ mà không đủ điều kiện nhận điểm. Review dùng type `review`; các category bài thường khác dùng type `post`. Poll không có đường thưởng riêng chỉ vì người dùng chọn option.

`presentMany(posts,userId)` ở [posts.routes.js:21](../../backend-node/src/modules/community/posts.routes.js#L21) gom tác giả theo ID, đọc saved/vote viewer, đếm hai chiều vote và poll theo batch, ghép productions. Đây là phép trình bày dữ liệu, không là nơi cấp quyền đọc bài: query chọn posts trước đó phải lọc quyền đúng.

### 2.4 Tạo bài có ảnh và câu hỏi cảnh

[posts.routes.js:125](../../backend-node/src/modules/community/posts.routes.js#L125) dùng Multer tối đa 5 file, 5 MiB mỗi file và một field `post`. Với screenshot, bắt đúng một ảnh, production_id, episode_id và timestamp số không âm; nếu có duration dương, timestamp không được vượt duration. Nhánh scene cấm một số trường category/rating/poll/community và cần câu hỏi ở title.

[post-images.js:22](../../backend-node/src/modules/community/post-images.js#L22) so magic bytes với MIME, Sharp giải mã giới hạn 16 triệu pixel, từ chối nhiều trang và tái mã hóa. Key UUID được server sinh. Có R2 đầy đủ thì dùng R2; thiếu R2 chỉ có local fallback khi NODE_ENV đúng development. Ảnh bài không nhất thiết được chuyển WebP hoặc resize 512 như avatar; hai route xử lý khác nhau.

Trước network PUT, service ghi `community_upload_cleanup` pending. Nếu insert bài lỗi, caller kiểm lại bản ghi trước khi dọn để tránh xóa ảnh mà DB đã tham chiếu khi acknowledgement bị mất. Sau thành công xóa marker pending. Marker và script reconciler là căn cứ vận hành, không bằng chứng job đối soát đã được cài lịch.

Bài/ảnh bình luận members bị chặn vì URL storage là công khai. Kiểm quyền ở API bài không làm URL ảnh công khai tự có ACL theo group. Route PATCH cũng chặn chuyển bài có ảnh sang members.

### 2.5 Feed tìm kiếm và quyền xem

[posts.routes.js:103](../../backend-node/src/modules/community/posts.routes.js#L103) trả filter public cho guest; Admin/Moderator được filter rỗng; user thường được public hoặc members ở group active mà họ là thành viên active. Các GET chi tiết, saved và nhiều thao tác ghi tái kiểm quyền qua filter này.

GET feed có sort newest/popular/hot/trending, phân trang mặc định 12, tối đa 50 và page tối đa 1000. Hot lọc bảy ngày rồi sort score; popular sort score toàn khoảng; trending thêm comment_count×2 và thành phần ưu tiên độ mới `10/(1+tuổi theo ngày)` vào `upvotes-downvotes`. Đây là công thức source, không là mô hình AI xếp hạng.

Following yêu cầu session, lấy tối đa 5000 quan hệ theo dõi để lọc author_id và không hỗ trợ scene. Saved chỉ trả bài active còn được phép xem, tối đa 100 quan hệ lưu trước khi lọc. Hồ sơ và activity được giải thích thêm trong nhóm 1.

**Khác biệt quan trọng quan sát được ở nhánh search:** GET feed ban đầu đặt `$and:[contentFilter(req),visibleTo(req.user)]`, nhưng khi có search không rỗng lại gán `filter.$and` thành điều kiện tìm kiếm mới. Theo phân tích tĩnh, hai filter loại nội dung/quyền xem trước đó bị thay thế ở nhánh này. Vì vậy không khẳng định “mọi feed tìm kiếm đều giữ visibility và loại scene” ở source hiện tại. Chưa chạy fixture để xác nhận response và tác động; không chỉnh code trong nhiệm vụ viết tài liệu. Xem [posts.routes.js:226](../../backend-node/src/modules/community/posts.routes.js#L226).

### 2.6 Vote poll save và bình luận bài

[posts.routes.js:334](../../backend-node/src/modules/community/posts.routes.js#L334) nhận value `-1/0/1`, kiểm bài active và visible. `0` bỏ phiếu, `1/-1` upsert. `old` là phiếu trước; counter tăng theo `Number(value===1)-Number(old===1)`, downvotes tương tự, score tăng `value-old`. Self upvote bị 400. Points và like notification chỉ xử lý khi trạng thái thay đổi phù hợp.

Khi một upvote bị bỏ/đổi chiều, reversePoints lọc thêm actor để chỉ đảo phần điểm của actor đó. Đủ 10 upvote và bài có giao dịch điểm gốc thì có thể gọi milestone. Đây là điều kiện tại route; chưa khẳng định milestone sẽ tự phục hồi sau mọi lần tụt và đạt lại mốc, vì khóa award và reversal giữ lịch sử.

[posts.routes.js:251](../../backend-node/src/modules/community/posts.routes.js#L251) nhận option là **chỉ số từ 0**, không phải chuỗi label. Upsert theo post_id/user_id với `_id` ổn định; user có thể đổi lựa chọn, vẫn một phiếu. Response `{poll_counts,viewer_poll_option}`. UI lấy kết quả này cập nhật ngay; không tự cộng thêm tổng mỗi lần bấm.

PUT save kiểm quyền xem và upsert cặp user/post; DELETE save xóa đúng quan hệ của user, trả 204. Các unique index vote/save nằm trong schema; muốn bảo đảm môi trường áp dụng phải kiểm migration/schema init thực tế, không chỉ nhìn định nghĩa.

[PostComments.jsx:20](../../frontend/src/modules/community/PostComments.jsx#L20) chọn prefix scene hoặc bài thường. GET comment bài lấy từng nhánh theo parentId, 20 mục và một mục thừa, thứ tự cũ trước. GET context đi ngược tối đa bốn nút, tính số mục trước đó để xác định trang từng nhánh. UI dùng path mở đúng reply thay vì tải tất cả bình luận.

[posts.routes.js:470](../../backend-node/src/modules/community/posts.routes.js#L470) chỉ nhận content/parentId/isSpoiler, text tối đa 3000 hoặc ảnh. Transaction kiểm post visible, cha active cùng post, depth tối đa 3, insert comment, tăng count và xét điểm/notification. Root có depth 0; tối đa ba cấp reply. Bình luận câu hỏi cảnh có type điểm `answer`, bình luận bài thường là `comment`; meaningfulContent cần ít nhất 12 ký tự và 3 từ phân biệt theo helper.

PATCH chỉ chủ comment, dùng updated_at để tránh mất cập nhật. DELETE cho chủ hoặc staff, soft delete thành `[Đã xóa]`, bỏ ảnh, đảo điểm và giảm count. GET bài trả cả deleted để giữ đường nhánh và phân biệt reply_count active với thread_count gồm tombstone. Đây là khác biệt so với GET bình luận phim chỉ active.

### 2.7 API phần bài viết

Tiền tố **P** là `/api/v1/community/posts`. Với scene dùng `/api/v1/scene-questions` ở những handler được hỗ trợ; không suy mọi route con đều khả dụng.

| API | Input chính | Quyền và kết quả |
| --- | --- | --- |
| `GET P` | sort, page, limit, category, search, following, movieId/episodeId/communityId | optionalAuth; `{items,page,hasMore}`. Scene cần movieId. |
| `GET P/:id` | ID | optionalAuth, post active và visible; DTO bài. |
| `POST P` | JSON các trường validate | Auth, limiter 120/15 phút; 201 DTO hoặc replay 200. Không hỗ trợ scene JSON. |
| `POST P/with-images` | Multipart post và images | Auth và limiter; 201 DTO, sai ảnh/field 400, thiếu storage phù hợp 503. |
| `PATCH P/:id` | Trường cho sửa | Owner active, 200 DTO, xung đột 409. |
| `DELETE P/:id` | ID | Owner, staff hoặc quyền moderator/owner group phù hợp; 204, không được phép thường 404. |
| `PUT P/:id/vote` | `{value:-1 hoặc 0 hoặc 1}` | Auth và quyền xem; `{score,upvotes,downvotes,value}`. |
| `PUT P/:id/poll-vote` | `{option:0}` | Auth, quyền xem và poll; trả counts. Không scene. |
| `GET P/saved` | Không body | Auth; `{items}`. Không scene. |
| `PUT/DELETE P/:id/save` | Không body | Auth; 204. Không scene. |
| `GET/POST P/:id/comments` | GET page/parentId, POST content/parentId/isSpoiler hoặc multipart image | Đọc xét quyền bài; ghi Auth, 201 hoặc replay 200. |
| `GET P/:id/comments/:commentId/context` | ID đích | Đọc xét quyền bài; `{path}` chứa id/page. |
| `PATCH/DELETE P/:id/comments/:commentId` | PATCH text/ảnh/flags | Sửa owner; xóa owner/staff; 200 DTO hoặc 204. |
| `PUT P/:id/comments/:commentId/vote` | `{value}` | Auth/quyền xem, cấm tự upvote; trả hai tổng. |
| `POST P/:id/reports` và `.../comments/:commentId/reports` | `{reason,description?}` | Auth, limiter report; 201, tự báo cáo/không thấy 404, trùng 409. |

Các handler khai báo ở [posts.routes.js:205](../../backend-node/src/modules/community/posts.routes.js#L205), [posts.routes.js:380](../../backend-node/src/modules/community/posts.routes.js#L380) và [posts.routes.js:581](../../backend-node/src/modules/community/posts.routes.js#L581). Không tự thêm API admin cho một hành động chỉ vì UI có nút; lần theo method/path thật từ component.

## 3 Phần B Points bảng xếp hạng và thưởng tháng

### 3.1 Quy tắc mặc định và nơi cấu hình

[points.service.js:5](../../backend-node/src/modules/community/points.service.js#L5) định nghĩa mặc định; `pointConfig(session)` ưu tiên document `_id:'current'` trong point_settings. Client đọc config, không tự quyết định điểm cần cộng. Không có API user “cộng cho tôi N điểm” trong router đang đọc.

| Type | Điểm mỗi sự kiện mặc định | Số lần có điểm tối đa trong ngày mặc định |
| --- | --- | --- |
| post | 10 | 3 |
| review | 15 | 2 |
| comment | 3 | 10 |
| answer | 5 | 5 |
| upvote | 2 | 30 |
| milestone | 20 | Không đặt daily cap |
| report | 5 | 3 |

Quota là số **lần nhận điểm** theo type/ngày, không phải tổng số điểm hoặc số lần được quyền đăng nội dung. Một comment thứ 11 vẫn có thể lưu nhưng không được điểm comment trong ngày đó theo mặc định. Upvote point dành cho người **nhận** upvote hợp lệ, không phải người bấm.

`meaningfulContent(content,minLength,minWords)` yêu cầu trim đủ độ dài và đủ số từ phân biệt sau lower-case/regex chữ số Unicode; từ một ký tự bị loại. Đây là heuristic chống nội dung quá ngắn/lặp từ, không chứng minh hiểu ý nghĩa hay phát hiện mọi spam.

### 3.2 Đọc awardPoint như một giao dịch

[points.service.js:35](../../backend-node/src/modules/community/points.service.js#L35) nhận userId người hưởng, type, sourceType/sourceId, actorId tùy chọn, content, thời điểm và **session từ caller**. Hàm không tự bọc withMongoTransaction; tính nguyên tử với nội dung phụ thuộc route gọi truyền cùng session.

1. Kiểm type/ID, xây key `type:sourceType:sourceId:actorId hoặc userId`.
2. Nếu ledger đã có key, trả false, không ghi thêm.
3. Đọc config, tính day/month theo Asia/Ho_Chi_Minh.
4. Nếu có content, normalize lowercase/trim/collapse whitespace, băm fingerprint theo user/type/ngày/nội dung. Nội dung lặp cùng phạm vi không được award tiếp.
5. Nếu có daily cap, upsert quota document theo user/type/ngày, rồi tăng count chỉ khi count nhỏ hơn cap. Không tăng được thì false.
6. Insert ledger với points, source, month/day và createdAt.
7. Với upvote, đếm lặp cùng actor/người nhận trong ngày hoặc lượng upvote một giờ để tạo cờ gợi ý kiểm tra.

Đạt từ 5 upvote cùng actor/người nhận trong ngày hoặc 15 upvote trong một giờ có thể tạo flag theo điều kiện source. Flag không tự là kết luận fraud_confirmed; quyền xử lý được giải thích ở phần D. Các lượt đếm này xuất phát từ ledger, không mặc định bằng mọi phiếu đang tồn tại.

### 3.3 Đảo điểm và thu hồi dây chuyền

[points.service.js:76](../../backend-node/src/modules/community/points.service.js#L76) tìm các giao dịch dương theo sourceType/sourceId, có thể lọc actor. Mỗi điểm gốc tạo tối đa một dòng âm `reverse:<idempotencyKey>` bằng upsert; `reverses` trỏ về key gốc. Dòng âm dùng **month của giao dịch gốc**, createdAt là thời điểm đảo và day là ngày đảo.

Nếu điểm gốc không phải Quest và vừa được đảo lần đầu, service tìm claim status claimed chứa evidenceKey đó, chuyển revoked, rồi đệ quy đảo điểm Quest. `questSerial` được tăng trên event để tạo điểm ghi chung với claim đồng thời. Mục đích là serialize các transaction cạnh tranh trên bằng chứng, không chỉ dựa vào việc đã đọc evidence trước đó.

Quota đã tiêu thụ không được giảm trong reversePoints. Key award gốc vẫn tồn tại, nên bỏ upvote rồi upvote lại không tự tạo điểm mới cho cùng nguồn/actor. Tương tự, một nội dung từng mất điểm không mặc nhiên được tính như mới sau khi sửa lại.

### 3.4 Bảng xếp hạng đang mở

[points.service.js:94](../../backend-node/src/modules/community/points.service.js#L94) đọc snapshot trước. Nếu chưa chốt thì aggregate ledger theo month/userId, chỉ giữ tổng dương, đi qua lịch sử để xác định reachedAt lần đầu tổng chạy đạt tổng điểm cuối cùng. Sau đó ghép user active và sắp:

1. Points cao hơn đứng trước.
2. Bằng điểm thì reachedAt sớm hơn.
3. Vẫn bằng thì userId nhỏ hơn.

reachedAt không đơn giản là thời điểm giao dịch cuối cùng, đặc biệt khi có dòng âm. Source lọc user disabled khỏi board đang mở, nhưng user có fraud_confirmed hoặc đang khóa moderation vẫn có thể xuất hiện với rewardEligible=false. “Hiện trên board” và “đủ điều kiện nhận thưởng” là hai trạng thái riêng.

`LeaderboardPage` tải board khi đổi tháng; bộ đếm thời gian chỉ cập nhật đồng hồ mỗi phút, không tự polling board mỗi phút. Lịch sử cá nhân UI hiện lấy 20 mục; API có phân trang nhưng UI không mặc nhiên có điều khiển xem mọi trang. [LeaderboardPage.jsx:8](../../frontend/src/modules/community/LeaderboardPage.jsx#L8).

### 3.5 Chốt tháng và quyết định thưởng

[points.service.js:114](../../backend-node/src/modules/community/points.service.js#L114) dùng monthBounds để kiểm tháng đã kết thúc theo Việt Nam. Snapshot chứa rows, rewardRules, closedAt và status pending_review. Hồ sơ monthly_vip_rewards được tạo theo top 10; top 1–3 phải đạt ngưỡng tương ứng mới có VIP, thiếu ngưỡng thì nhánh này bỏ qua, không tự chuyển thành badge. Top 4–10 dùng badge khi không có rule VIP tương ứng.

Mặc định top 1 VIP 30 ngày từ 800 điểm, top 2 15 ngày từ 500, top 3 7 ngày từ 300. Config có thể đổi. Hồ sơ đủ điều kiện là pending_review, không đủ thì excluded. Chốt tháng không cập nhật users.vip_expires_at.

[server.js:75](../../backend-node/src/server.js#L75) tính tháng trước; nếu `POINTS_MONTH_CLOSE_ENABLED` không bằng chuỗi false, server gọi khi bootstrap và đặt lịch mỗi giờ. Source có timer không chứng minh job đã chạy tại production. Không chạy job DB chính chỉ để học.

[points.service.js:132](../../backend-node/src/modules/community/points.service.js#L132) chỉ tìm reward pending_review. Decision exclude ghi trạng thái/history; approve kiểm lại user active, chưa fraud và chưa khóa moderation. Thưởng VIP cộng **ngày** từ hạn còn hiệu lực hoặc now, tạo subscription source monthly_reward, cập nhật user và reward/notification trong transaction. Nếu cần, tạo plan thưởng không active giá 0; nó không được coi là gói bán thông thường.

Thưởng badge không gia hạn VIP nhưng vẫn có reward granted và notification. Lỗi approval được ghi vào monthly_vip_reward_logs ngoài giao dịch nếu ghi log được, rồi lỗi được ném tiếp. Emit sau commit. Duyệt lặp không tìm được pending và route trả 409.

```mermaid
sequenceDiagram
  participant UI as PointsAdminPage
  participant API as points.routes
  participant S as points.service
  participant DB as MongoDB
  UI->>API: POST months tháng close
  API->>S: closeMonth
  S->>S: Kiểm cuối tháng theo Việt Nam
  S->>DB: Lưu snapshot và reward chờ
  API-->>UI: closed true
  UI->>API: POST rewards user với approve và reason
  API->>S: approveReward
  S->>DB: Kiểm reward pending và user hiện tại
  S->>DB: Transaction subscription VIP reward notification
  S-->>UI: granted qua API
  Note over S,DB: Chốt tháng chưa cấp VIP
```

### 3.6 API Points và quyền

Tiền tố **U** là `/api/v1/points`, **A** là `/api/v1/admin/points`. Guard store trả 503 nếu không MongoDB; toàn router A cần Auth và Admin. [points.routes.js:16](../../backend-node/src/modules/community/points.routes.js#L16).

| API | Input | Response và điều kiện |
| --- | --- | --- |
| `GET U/config` | Không body | rules, rewards, autoApprove:false, timezone; công khai. |
| `GET U/months` | Không body | `{months}` tối đa 36 snapshot mới nhất; công khai. |
| `GET U/leaderboard` | month YYYY-MM tùy chọn | month, closed, top, me, rewards, closesAt; optionalAuth. |
| `GET U/me` | Phiên | totalPoints, monthlyPoints, rank, badges; của chính mình. |
| `GET U/me/history` | page, limit | items, total, page, hasMore; filter theo user phiên. |
| `GET A/transactions` | page, limit, userId tùy chọn | Ledger phục vụ Admin, thêm actor/key. |
| `PUT A/config` | rules đầy đủ, 3 rewards và reason | Config chuẩn hóa, audit cùng transaction; reason 10–500. |
| `POST A/adjustments` | userId, points, reason, requestId | 201 lần đầu, replay 200 idempotent; points nguyên khác 0, trị tuyệt đối tối đa 1000. |
| `GET A/months/:month` | Tháng | rows và rewards; board động hoặc snapshot. |
| `POST A/months/:month/close` | Tháng trên path | month, closed, count; chưa hết tháng 400. Handler hiện không dùng reason dù UI có gửi. |
| `POST A/months/:month/rewards/:userId` | decision approve/exclude, reason | `{status}`; repeat hoặc không eligible 409. |
| `PUT A/fraud/:userId` | confirmed boolean, reason | `{userId,fraudConfirmed}`, audit; chỉ Admin. |
| `GET A/reports`, `GET A/review-flags` | page, limit | Hàng chờ tương thích ở module điểm. |
| `POST A/reports/:id/confirm` | reason | Gọi resolveModerationReport với hide; không là bộ xử lý report thứ hai độc lập. |

Adjustment dùng key theo Admin và requestId; replay cùng key trả giao dịch đã có, không kiểm payload mới giống payload đầu. UI hiện tạo UUID mỗi lần gọi adjust, nên cơ chế backend không tự bảo đảm một lần submit mới sau lỗi mạng sẽ dùng lại UUID cũ. Phải phân biệt API idempotent theo key với trải nghiệm retry của component. [points.routes.js:64](../../backend-node/src/modules/community/points.routes.js#L64), [PointsAdminPage.jsx:27](../../frontend/src/admin/community/PointsAdminPage.jsx#L27).

## 4 Phần C Quests và thành tích

### 4.1 Định nghĩa không phải tiến độ

[quests.service.js:7](../../backend-node/src/modules/community/quests.service.js#L7) có 8 nhiệm vụ mặc định ngày/tuần: post, review, comment, nhận upvote. Cấu hình override nằm ở quest_definitions; `activeDefinitions` merge defaults theo ID và bỏ enabled=false. Achievement là bộ định nghĩa khác, không có claim endpoint riêng giống Quest.

| Quest mặc định | Target | Điểm thưởng |
| --- | --- | --- |
| daily_post | 1 post | 5 |
| daily_review | 1 review | 8 |
| daily_comments | 3 comment | 5 |
| daily_upvotes | 5 upvote hợp lệ nhận được | 7 |
| weekly_posts | 3 post | 15 |
| weekly_reviews | 4 review | 20 |
| weekly_comments | 15 comment | 15 |
| weekly_upvotes | 20 upvote hợp lệ nhận được | 20 |

Đây là defaults, DB có thể thay đổi hoặc thêm định nghĩa hợp lệ. START là 21/11/2026 theo giờ Việt Nam, biểu diễn bằng UTC `2026-11-20T17:00:00.000Z`. Không tính hoạt động trước mốc triển khai mặc định như cùng chính sách mới.

### 4.2 Tính kỳ ngày tuần và sự kiện hợp lệ

[quests.service.js:41](../../backend-node/src/modules/community/quests.service.js#L41) dùng dayKey Việt Nam. Daily bắt đầu 00:00 +07, kết thúc sau 24 giờ. Weekly bắt đầu thứ Hai 00:00 +07, kết thúc sau 7 ngày. Key của kỳ là ngày bắt đầu, không phải số tuần tùy locale.

[quests.service.js:56](../../backend-node/src/modules/community/quests.service.js#L56) lấy ledger points>0 thuộc type được nhận, trong khoảng thời gian, lookup theo idempotencyKey tới trường reverses, chỉ giữ event chưa có reversal. Query không đơn giản là đếm số bài/comment trong collection nội dung.

questStatus tính progress sau period.start và activeFrom của định nghĩa; response clamp progress tới target, đồng thời có completed/claimed/revoked và period. Một user có nhiều comment lưu nhưng không có điểm vì quota, lặp nội dung hoặc không đạt chuẩn sẽ không có đủ event để tăng tiến độ tương ứng.

Type answer của câu hỏi cảnh **không nằm trong ACTIONS mặc định** của Quests; nó có thể có điểm Points nhưng không tự tăng quest comment. Award từ quest cũng không tự trở thành hoạt động comment/post để claim vòng lặp. [quests.service.js:5](../../backend-node/src/modules/community/quests.service.js#L5).

### 4.3 Claim bằng chứng và chống nhận lặp

[QuestsPage.jsx:13](../../frontend/src/modules/community/QuestsPage.jsx#L13) gửi POST rồi load lại dữ liệu, không gửi số điểm hay progress để server tin. [quests.service.js:86](../../backend-node/src/modules/community/quests.service.js#L86) thực hiện trong transaction:

1. User phải active và không fraud_confirmed; khóa moderation được middleware route kiểm ở request.
2. Đọc definition enabled và tìm kỳ hiện tại.
3. Tạo claimId `quest:<questId>:<period>:<userId>`. Có bất kỳ claim cùng ID thì 409, kể cả claim từng bị revoked.
4. Tính lại validEvents trong transaction, lọc activeFrom, lấy đủ target bằng chứng. Chưa đủ trả 409.
5. Tăng questSerial trên evidence để phối hợp cạnh tranh với reversal.
6. Insert claim có evidenceKeys/status claimed, ghi awardQuestPoint với key ổn định và notification cùng transaction.
7. Commit rồi emit; response 201 chỉ trả questId/period/points.

Khi một evidence bị thu hồi, reversePoints chuyển claim sang revoked và đảo toàn bộ reward của claim đó. Source không tự chọn một event hợp lệ khác để thay bằng chứng sau khi claim đã tạo. Không nói người dùng có thể claim lại ngay cùng quest/kỳ sau revocation, vì claimId còn tồn tại.

```mermaid
sequenceDiagram
  participant UI as QuestsPage
  participant API as quests.routes
  participant S as quests.service
  participant DB as MongoDB
  UI->>API: GET quests me
  API->>S: questStatus và achievementStatus
  S->>DB: Đọc event dương chưa reversal và claim
  API-->>UI: progress completed claimed revoked
  UI->>API: POST quest id claim
  API->>S: claimQuest với user phiên
  S->>DB: Tính lại evidence trong transaction
  S->>DB: Claim evidence và ledger thưởng notification
  API-->>UI: 201 points
  Note over S,DB: Điểm nguồn bị đảo có thể thu hồi claim phụ thuộc
```

### 4.4 Achievement và sửa định nghĩa

[quests.service.js:113](../../backend-node/src/modules/community/quests.service.js#L113) tính từ validEvents và reward tháng đã granted. Các defaults gồm bài đầu tiên, 10 review, 100 upvote và Top 10 tháng. Huy hiệu theo hoạt động được tính lại từ evidence hợp lệ; đây không phải collection “đã nhận vĩnh viễn” cho mọi badge. Top 10 dựa trên hồ sơ thưởng granted, không chỉ đứng tạm hạng 10.

[quests.routes.js:48](../../backend-node/src/modules/community/quests.routes.js#L48) chỉ Admin, nhận kind quests hoặc achievements, validate ID/title/action/target/points/boolean enabled và reason 10–500. Nếu cấu trúc record thay đổi, activeFrom đặt từ thời điểm sửa. Hoạt động cũ không mặc nhiên đáp ứng định nghĩa mới. Transaction lưu definition và point_admin_audit.

`GET /admin/quests/community-posts` là endpoint danh sách nội dung cho staff dù tên nằm trong router Quests. Không phải API cấu hình nhiệm vụ được mở cho Moderator; definitions vẫn guard Admin.

| API | Quyền và input | Output chính |
| --- | --- | --- |
| `GET /api/v1/quests/me` | Auth | timezone, dailyEndsAt, weeklyEndsAt, quests, achievements, history tối đa 30 claim. |
| `POST /api/v1/quests/:id/claim` | Auth, limiter 20/15 phút | 201 questId/period/points; 403 không eligible, 404 quest không có, 409 chưa đủ/đã claim. |
| `GET /api/v1/quests/achievements/:userId` | Công khai, user đích active | `{items}` chỉ achievement earned. |
| `GET /api/v1/admin/quests/definitions` | Admin | quests và achievements merge default/override. |
| `PUT /api/v1/admin/quests/definitions/:kind/:id` | Admin, definition và reason | Record sau chuẩn hóa. |
| `GET /api/v1/admin/quests/community-posts` | Admin/Moderator, search/category/sort/page | items,total,page,hasMore; dữ liệu quản trị bài. |

## 5 Phần D Report và kiểm duyệt

### 5.1 Phân biệt nơi tạo report và nơi xử lý

Có các route report gắn bài/comment, route report phim trong community.routes và route chung `/api/v1/moderation/reports`. Chúng cùng tạo community_reports nhưng format/source/key và điều kiện quyền xem không hoàn toàn giống nhau. Xử lý tập trung ở resolveModerationReport hoặc đường admin nội dung tương ứng; không được suy mọi route submit có cùng validation chỉ vì chung collection.

[moderation.service.js:9](../../backend-node/src/modules/community/moderation.service.js#L9) nhận targetType post/comment/rating/user, targetId số dương, reason trong spam/harassment/inappropriate/spoiler/fraud/other và description tối đa 1000. Với comment cần commentSource community/scene/movie; rating cần authorId và productionId phù hợp. Service kiểm target, chủ sở hữu, chặn tự báo cáo bằng 404, sinh key ổn định và trả 409 khi duplicate.

Đường submit chung chỉ nhận post public, comment bài phải có cha public. Route report gắn post trong postsRouter lại dùng visibleTo, vì vậy có thể nhận report từ member có quyền đọc bài members. Phải giải thích đúng đường gọi của UI, không khẳng định một quy tắc public cho mọi report.

Rating report được lưu target_type post để tương thích validator, thêm review_source rating và review_author_id. Không có nghĩa nó là bài community_posts. Comment movie dùng comments, community/scene dùng community_post_comments; comment_source quyết định nơi tìm và nơi đảo điểm.

### 5.2 Staff đọc hàng chờ

[moderation.routes.js:14](../../backend-node/src/modules/community/moderation.routes.js#L14) yêu cầu MongoDB, Auth và role Admin/Moderator. GET reports nhận status open/resolved/dismissed/all và page, 20 mục mỗi trang. Projection gồm excerpt/source/status/reason/metadata review; có fallback đọc lại comment để bổ sung excerpt và đích. stats gom số theo status, còn flagsOpen chỉ tính cho Admin.

[ModerationAdminPage.jsx:9](../../frontend/src/admin/community/ModerationAdminPage.jsx#L9) tạo URL theo loại: bài thường/scene, movie comment với production_id/commentId, rating tới phim, user tới hồ sơ. ID report chứa dấu hai chấm nên frontend encodeURIComponent khi đưa vào path resolve. Không dùng ID numeric target thay cho `_id` chuỗi report.

### 5.3 Một quyết định thay đổi những gì

[moderation.service.js:80](../../backend-node/src/modules/community/moderation.service.js#L80) nhận reportId, actorId, action/reason/durationHours và role. Reason 10–500; lock cần durationHours nguyên 1–720. Chỉ lấy report status open trong transaction; đã xử lý thì route trả 409.

| Action | Report nội dung | Report tài khoản |
| --- | --- | --- |
| dismiss | Chuyển dismissed, không xử lý nội dung, báo kết quả người gửi | Tương tự. |
| hide | Nội dung hidden, hoàn điểm liên quan | Không hợp lệ. |
| delete | Post/comment soft delete; rating có thể delete document | Không hợp lệ. |
| warn | Nội dung vẫn đi qua moderateContent và bị hidden, kèm cảnh cáo | Cảnh cáo tài khoản, không có nội dung để ẩn. |
| lock | Nội dung hidden rồi khóa tài khoản tác giả nếu hợp lệ | Đặt khóa tạm cho tài khoản user đủ điều kiện. |

UI hiện đã ghi “Cảnh cáo và ẩn”, “Khóa tài khoản và ẩn” cho nội dung. Không hiểu warn là luôn giữ nguyên bài. Với rating, hide đặt moderation_hidden=true, delete xóa rating và tính lại rating_count/rating_avg của production từ rating chưa ẩn.

moderateContent đảo điểm post, post_vote, milestone và điểm comment/vote phụ thuộc khi xử lý bài; khi xử lý comment thì đảo đúng source movie hay post. reversePoints tiếp tục thu hồi Quest dựa trên bằng chứng. Reporter có thể được award type report nếu action không dismiss, còn đủ quota/chưa trùng. Không có bảo đảm mọi report được xác nhận đều chắc chắn nhận thêm 5 điểm.

Report resolved/dismissed, audit, thay đổi nội dung/tài khoản và notification được ghi cùng transaction. Sau commit mới phát notification. Lỗi giữa transaction không được tự diễn giải là report đã xử lý thành công chỉ vì UI bấm Xác nhận.

### 5.4 Giới hạn vai trò và ba loại trạng thái tài khoản

Moderator không xử lý report tài khoản staff bằng action khác dismiss. Khi lock, service cấm khóa staff qua report cho cả actor Admin. Tự xử lý dẫn tới targetUserId bằng actor cũng bị chặn ở nhánh tương ứng. Không diễn giải các ràng buộc này thành “mọi nội dung do staff viết đều tuyệt đối không được kiểm duyệt”; source phân biệt target tài khoản và content.

Lock cộng duration từ max(now,moderation_locked_until hiện tại), không thay status active/disabled hoặc vip_expires_at. Nhiều lần khóa có thể nối dài hạn. Hết thời gian thì middleware so timestamp cho phép lại; không cần một job đổi status để hết khóa. Auth source ở [auth.middleware.js:19](../../backend-node/src/core/middleware/auth.middleware.js#L19) kiểm lại khi request HTTP protected tới.

Status disabled do API Admin user là luồng khác, cần xem nhóm 1. Khóa đăng nhập sai locked_until là luồng khác nữa, xem nhóm 2. Không dùng ba từ khóa này như cùng một trạng thái.

### 5.5 Cờ điểm và quyết định gian lận

`GET /admin/moderation/flags` và POST flags/:id/review có requireRole Admin riêng sau guard staff. Decision confirm chỉ cập nhật user active role user, đặt fraud_confirmed=true, đánh dấu flag reviewed, ghi audit và notification. Decision clear đánh dấu flag reviewed nhưng không tự xóa fraud_confirmed của user trong handler này.

Muốn gỡ trạng thái fraud có đường `PUT /admin/points/fraud/:userId` với confirmed=false và audit riêng. Vì vậy “bỏ một cờ” không đồng nghĩa “gỡ mọi kết luận gian lận”. Leaderboard có thể hiển thị user bị fraud nhưng rewardEligible=false; approveReward kiểm lại trước cấp thưởng.

| API | Input | Quyền và response |
| --- | --- | --- |
| `POST /api/v1/moderation/reports` | targetType,targetId,reason,description?, source/rating fields phù hợp | Auth, limiter 10/15 phút; 201 `{id,status}`. |
| `GET /api/v1/admin/moderation/reports` | status,page | Staff; items,total,page,hasMore,stats. |
| `POST /api/v1/admin/moderation/reports/:id/resolve` | action,reason,durationHours nếu lock | Staff theo giới hạn; `{status,action}`, repeat 409. |
| `GET /api/v1/admin/moderation/flags` | status,page | Chỉ Admin; items,total,page,hasMore. |
| `POST /api/v1/admin/moderation/flags/:id/review` | decision clear/confirm,reason | Chỉ Admin; `{status:'reviewed'}`, repeat 409. |

## 6 Dữ liệu MongoDB và index quan trọng

Các trường dưới đây lấy từ nơi đọc/ghi trong source; không khẳng định schema production đã có đủ hoặc mọi index đã được tạo. community.schema là định nghĩa; script init/update mới là bước áp dụng. Points/Quests có helper tạo index theo nhu cầu, không có nghĩa lần viết tài liệu đã chạy chúng.

| Collection | Quan hệ hoặc trường chính | Ràng buộc đáng chú ý |
| --- | --- | --- |
| community_posts | author_id, content_type/type/category, title/content, phim/tập/group, images, visibility/status, counters/timestamps | Index feed/status/phim; screenshot một ảnh và ngữ cảnh bắt buộc theo schema. |
| community_post_comments | post_id, author_id, parent_id/depth, content/images/status, request identity | Query theo post/parent/time; request_key partial unique khi helper được gọi. |
| community_post_votes | post_id,user_id,value | Unique cặp post/user trong schema. |
| community_comment_votes | comment_id,user_id,value | Unique cặp comment/user trong schema; route hiện có ID ổn định cho vote mới. |
| community_poll_votes | post_id,user_id,option,created_at | Unique cặp và `_id` ổn định. |
| community_saved_posts | user_id,post_id,created_at | Unique cặp, index user/time. |
| community_follows | follower_id,followed_id,created_at | Unique cặp, index hai phía/time. |
| community_groups/community_members | group trạng thái, user membership role/status | Unique cặp membership; không là role staff hệ thống. |
| point_transactions | idempotencyKey,userId,type,sourceType/sourceId,actorId,points,month/day,createdAt,reverses?,questSerial? | Unique idempotencyKey, index user/time, month/user/time, source và reverses. |
| point_daily_quotas | `_id=user:type:day`, count | Update có điều kiện dưới daily cap. |
| point_content_fingerprints | `_id` hash user/type/day/normalized text | Chống nội dung lặp cùng phạm vi nhận điểm. |
| point_settings | `_id:current`, rules,rewards,updatedBy/At | Config override, autoApprove luôn false trong DTO service. |
| point_admin_audit | actor,reason,before/after hoặc nội dung điều chỉnh | Audit cấu hình, adjustment, fraud, definition. |
| quest_definitions/achievement_definitions | id,action,target,title,enabled,activeFrom và trường theo loại | Override default theo ID, có validator ở route. |
| quest_claims | userId,questId,period,points,evidenceKeys,status,claimedAt,revokedAt? | `_id` cố định quest/kỳ/user, index theo evidence để tìm claim phụ thuộc. |
| monthly_leaderboards | month,rows,rewardRules,closedAt,status | Unique month, snapshot đọc lại. |
| monthly_vip_rewards | month,userId,rank,points,kind,days,status,history | Unique month/user; pending_review/granted/excluded. |
| monthly_vip_reward_logs | month,userId,actorId,decision,error,status,createdAt | Log lỗi approval cố gắng ghi ngoài transaction. |
| point_review_flags | userId,actorId/day/reason,status và quyết định | `_id` định danh tín hiệu bất thường. |
| community_reports | `_id` chuỗi, reporter_id,target_type/target_id, source fields, excerpt,reason,status,review metadata | `_id` chống trùng theo đường submit; index status/time và target. |
| moderation_audit | actor/report/target/action/reason/duration/time | Dấu vết quyết định, khác sổ điểm. |
| users/user_subscriptions/notifications | Hạn VIP, fraud/moderation lock, subscription nguồn reward, thông báo | Được nối trong transaction cụ thể; không gộp thành một document. |

Index/định nghĩa đối chiếu tại [community.schema.js:12](../../backend-node/src/modules/community/community.schema.js#L12), [points.service.js:20](../../backend-node/src/modules/community/points.service.js#L20) và [quests.service.js:25](../../backend-node/src/modules/community/quests.service.js#L25).

## 7 Bốn ví dụ đọc code liên hoàn

### 7.1 Tạo một bài đủ điều kiện và nhận quest

Giả sử fixture A tạo bài title đủ 8 ký tự và nội dung đủ 30 ký tự/5 từ phân biệt, chưa hết quota. Route lưu post và award type post +10 mặc định. quest daily_post đọc ledger thấy một event hợp lệ, UI hiện completed nhưng chưa có +5 thưởng. A gọi claim thì server tính lại, ghi claim/evidence và awardQuestPoint +5. Tổng thay đổi của ví dụ là +15, không phải UI tự cộng ngay khi nhìn thấy nút nhận.

Nếu bài bị xóa sau đó, reversePoints tạo -10, tìm claim dùng event đó và tạo -5. Ledger giữ bốn dòng để giải thích lịch sử; quota không được hoàn và claim cùng kỳ giữ trạng thái revoked. Đây là ví dụ theo defaults, không phải dữ liệu DB được tạo trong lần biên soạn.

### 7.2 Đổi vote từ ủng hộ sang không ủng hộ

B đang vote +1 bài của A, sau đó chọn -1. Delta score = -1-1 = -2, upvotes giảm 1, downvotes tăng 1. Route đảo điểm upvote A đã nhận từ B, cập nhật like notification bằng syncLikeCount và xét milestone nếu cần. Lưu vote là một việc; quyền nhận điểm phụ thuộc khóa/quota/điều kiện riêng.

### 7.3 Report bình luận phim qua service chung

Fixture C báo comment movie của A, targetId là ID comment và commentSource movie. Service tìm comments, không community_post_comments. Staff chọn warn: nội dung bị hidden, điểm movie_comment/movie_comment_vote bị đảo, claim Quest liên quan có thể revoked, report resolved và audit/notification được ghi. Nếu chọn lock thì còn đặt moderation_locked_until, không tự đổi hạn VIP.

### 7.4 Top một nhưng chưa được cấp VIP

Fixture A có 900 điểm và hạng 1 khi cuối tháng. closeMonth tạo snapshot và reward pending_review theo defaults, hạn VIP vẫn giữ. Nếu sau snapshot A bị xác nhận fraud hoặc khóa moderation, approveReward từ chối theo trạng thái hiện tại dù ảnh chụp hạng vẫn cao. Admin loại hoặc xử lý điều kiện theo quy trình; không có luồng tự cấp VIP chỉ vì UI hiện huy chương.

## 8 Các giới hạn và câu hỏi chính sách cần biết

**Filter tìm kiếm feed có chỗ ghi đè điều kiện.** Đã nêu ở phần A. Đây là vấn đề quan sát tĩnh cần test quyền và content_type bằng fixture, không chỉ test search ra đúng bài.

**Snapshot được tính trước transaction lưu snapshot.** closeMonth gọi leaderboard trước withMongoTransaction. Nếu ledger tháng cũ có thay đổi trong khoảng đó hoặc reversal sau chốt, snapshot không tự phản ánh lại. Không diễn giải transaction lưu thành “đóng băng mọi phép đọc ledger đồng thời”.

**Tổng điểm và board đã chốt có thể khác.** Reversal dùng month gốc nên truy vấn tổng cá nhân vẫn thay đổi theo ledger; board đã chốt đọc rows cũ. Đây là khác nguồn dữ liệu cần giải thích, chưa thấy route tự mở lại/tái chốt hoặc thu hồi VIP đã granted vì nội dung bị xử lý sau đó.

**Milestone và fingerprint có lịch sử không phục hồi tự động.** Helper giữ award/reversal/fingerprint và quota; các route PATCH không tạo lại mọi loại điểm. Nếu muốn chính sách phục hồi điểm cần thiết kế riêng, không hứa đã có.

**Claim revoked không được nhận lại cùng kỳ.** completed có thể lại true từ hoạt động mới nhưng claimId đã tồn tại vẫn 409. Hãy phân biệt progress, completed, claimed, revoked và quyền claim thực tế.

**Thông báo là điểm nối có điều kiện.** Preference có thể làm createNotification trả null; emitStoredNotification bỏ qua null. Đọc group 4 để hiểu vì sao không có notification không luôn có nghĩa mutation rollback.

**Moderation comment không cập nhật mọi counter giống DELETE thường.** moderateContent nhánh comment đổi status và đảo điểm nhưng không có đoạn giảm community_posts.comment_count như route DELETE comment thường. Counter hiển thị và query active có thể lệch sau xử lý report; cần test riêng trước khi khẳng định đồng bộ hoàn toàn.

**Xóa cha và xóa cả cây không đồng nghĩa nhau.** Xóa một comment bài giữ tombstone và có thể còn reply; xóa cả post khiến các GET theo post active không thấy bài và service đảo các nguồn điểm liên quan. Không tự suy database đã xóa vật lý tất cả con/ảnh.

**Mạng lỗi và ID cấp trước transaction.** nextNumericId có thể chạy ngoài session nghiệp vụ, vì vậy ID bỏ trống là bình thường. Response 500 không đủ kết luận không có ghi; đọc điều kiện replay/lookup xác minh trước khi dọn hoặc gửi lại hành động mới.

**Không suy quyền từ tên module.** Endpoint community-posts nằm trong Quests nhưng staff đọc; definition và điểm/thưởng vẫn Admin. Moderator của group trong community_members cũng khác moderator toàn hệ ở users.role.

## 9 Bảng debug theo triệu chứng

| Triệu chứng | Đường cần kiểm tra |
| --- | --- |
| Đăng bài thành công nhưng 0 điểm | Title/content heuristic, quota, content fingerprint, award key, source type. |
| Points tăng mà Quest comment không tăng | Type answer/quest/upvote khác comment; activeFrom, kỳ Việt Nam, reversal. |
| Quest completed nhưng claim 409 | Claim cũ/revoked, evidence thay đổi sau GET, kỳ đã chuyển hoặc definition vừa sửa. |
| Điểm không về lại sau upvote lại | Award key gốc và reversal còn, không là event mới. |
| Snapshot top vẫn cao dù ledger bị đảo | Closed board dùng snapshot, tổng cá nhân đọc ledger. |
| Duyệt VIP thưởng 409 | Reward pending không còn, user disabled/fraud/moderation lock; xem failure log. |
| Người dùng thấy bài members khi search | Kiểm nhánh gán lại `$and`, fixture guest/member và response thực. |
| Report trùng | `_id` chuỗi theo target/source/reporter; so đường submit đang dùng. |
| Warn làm mất bài | Nội dung đi qua moderateContent và hidden theo source/UI hiện tại. |
| Bỏ cờ nhưng vẫn không được thưởng | clear flag khác confirmed=false trên user; kiểm fraud_confirmed. |
| Xóa comment mà số bình luận chưa đổi | Phân biệt route DELETE và moderation report, counter so active query. |
| Chưa có nhóm nhưng schema có collection | Schema hỗ trợ dữ liệu, không chứng minh đầy đủ UI/API nhóm. |

Chỉ dùng log an toàn và fixture. Không sửa trực tiếp counter, reward hoặc VIP trong DB chính để “cho khớp màn hình” khi đang học. Trước test ghi, xác nhận database thực tế; test URI có tên phù hợp chưa đủ chứng minh tách biệt.

## 10 Câu hỏi bảo vệ theo từng phần

### 10.1 Bài viết và dữ liệu

1. Vì sao bài hỏi đáp thường khác câu hỏi cảnh phim? Chỉ đúng content_type, req.baseUrl, payload ảnh/tập/timestamp và root API.
2. Vì sao không cho ảnh ở bài members? API private không bảo vệ bytes ảnh có URL công khai.
3. UI dùng chung PostCard/UnifiedComment có nghĩa dữ liệu chung không? Chỉ tái sử dụng trình bày; comment phim khác collection, owner field và API.
4. Poll đổi lựa chọn có tăng tổng số người bỏ phiếu không? Không, upsert một quan hệ user/post rồi aggregate counts.
5. Vì sao read filter và write filter đều cần kiểm quyền? Quyền/UI có thể thay đổi và HTTP có thể được gửi trực tiếp.

### 10.2 Points và xếp hạng

1. Vì sao ledger thay vì chỉ update users.points? Có thể giải thích nguồn, replay, reversal và tháng của từng giao dịch.
2. Giới hạn daily là điểm hay sự kiện? Là số lần award theo type/ngày.
3. Vì sao reverse dùng month gốc? Đảo đúng phần điểm của kỳ nguồn, nhưng hệ quả với snapshot cần nói riêng.
4. Cùng điểm xếp thế nào? Points, reachedAt rồi userId theo comparator source.
5. Top 1 có tự VIP không? Không; snapshot/reward chờ rồi Admin approve kiểm lại điều kiện.
6. Điều chỉnh điểm có idempotent không? Có theo key Admin/requestId; payload replay và việc UI tạo key mới là các giới hạn cần phân biệt.

### 10.3 Quests và thành tích

1. Tại sao đếm ledger thay vì số post? Chỉ hoạt động đã được Points chấp nhận và chưa bị đảo là evidence hợp lệ.
2. Thưởng Quest có làm tăng quest post khác không? Type quest không nằm trong ACTIONS hoạt động được đếm.
3. Evidence bị xóa sau claim thì sao? Claim phụ thuộc revoked và reward ledger bị đảo.
4. Sửa target có tính lại toàn bộ lịch sử không? activeFrom đặt lại khi record thay đổi theo handler.
5. Huy hiệu Top 10 từ đâu? monthly_vip_rewards granted với rank phù hợp, không phải hạng đang mở.

### 10.4 Kiểm duyệt và quyền

1. Report rating tại sao target_type post? Cấu trúc tương thích validator, review_source phân biệt với bài.
2. Warn có chỉ gửi tin không? Với nội dung còn ẩn; với user thì không có bài để ẩn.
3. Moderator được xử lý staff account không? Report target user staff bị giới hạn; lock qua report chỉ user thường.
4. Lock có trừ thời hạn VIP không? Không; middleware chặn theo timestamp lock, expiry VIP giữ nguyên.
5. Cờ upvote có là gian lận được xác nhận không? Chỉ gợi ý, Admin quyết định và ghi audit.

## 11 Bài tập đọc code và demo đề xuất

1. Chọn một POST bài, ghi lại input từng hàm và collection bị ghi. Chỉ ra boundary giữa validate, transaction, storage và emit.
2. Vẽ ledger của một bài +10 và Quest +5 rồi xóa bài. Xác định key của hai dòng âm và claim revoked.
3. Dùng hai actor vote cùng tác giả; bỏ phiếu của một actor. Giải thích actorId filter tránh đảo điểm người còn lại.
4. Chọn một thời điểm 23:59 Việt Nam và sau 00:00. Tính day/month/weekly key, không dùng timezone browser làm nguồn tính server.
5. Xem GET quest completed, sau đó giả định evidence bị kiểm duyệt trước POST claim. Trace lần tính lại trong transaction.
6. Xem ba user có cùng điểm nhưng reachedAt/ID khác nhau. Tự sắp xếp rồi đối chiếu comparator.
7. Đề xuất fixture guest, group member, nonmember, moderator cho GET detail/feed/search/saved. Nhánh search cần kiểm riêng do filter overwrite.
8. Demo report bài/comment phim/comment bài/rating/user bằng fixture rồi resolve/dismiss/repeat, đối chiếu audit, trạng thái và các ledger liên quan.
9. Demo chốt một tháng đã kết thúc trên DB test riêng; kiểm VIP trước/sau close và trước/sau approve. Không chạy job/approve trên DB chính chỉ để trình diễn.

Các script có sẵn để **đọc kịch bản**, chưa được chạy mới trong lần biên soạn: [community-posts-smoke](../../backend-node/integration/community-posts-smoke.js), [community-poll-vote-smoke](../../backend-node/integration/community-poll-vote-smoke.js), [community-profile-follow-smoke](../../backend-node/integration/community-profile-follow-smoke.js), [points-smoke](../../backend-node/integration/points-smoke.js), [points-api-smoke](../../backend-node/integration/points-api-smoke.js), [quests-smoke](../../backend-node/integration/quests-smoke.js), [moderation-smoke](../../backend-node/integration/moderation-smoke.js). Không coi tên script hoặc báo cáo test cũ là kết quả đạt của checkout hiện tại.

## 12 Thứ tự học và bài trình bày ngắn

Buổi đầu đọc postsRouter validate/tạo/vote và CommunityComposer/PostCard. Buổi tiếp đọc awardPoint/reversePoints với một ví dụ ledger. Sau đó đọc validEvents/questStatus/claimQuest, rồi closeMonth/approveReward. Cuối cùng đọc submit/resolve report và trace một vòng đảo điểm/thu hồi claim.

Tự luyện bài nói: “Em tách nội dung, tương tác và sổ điểm. Route xác thực và kiểm ngữ cảnh rồi ghi nội dung cùng điểm hợp lệ trong transaction. Quest dựa trên evidence từ ledger và kiểm lại lúc claim. Xóa hoặc kiểm duyệt ghi reversal, có thể thu hồi thưởng nhiệm vụ phụ thuộc. Bảng xếp hạng chốt snapshot theo tháng Việt Nam; VIP chỉ cấp sau khi Admin duyệt, còn Moderator chỉ có các quyền nội dung được mở. Em phân biệt source đã có, test trên môi trường cụ thể và production chưa kiểm chứng.”

Khi giải thích một chức năng, luôn chỉ đúng file/hàm và một request cụ thể. Khi gặp vấn đề chưa kiểm thử như cạnh tranh, topology, storage private hoặc filter search, nói rõ điều đã quan sát từ source và điều còn cần fixture xác nhận.

## 13 Đọc các đoạn code ngắn có ảnh hưởng lớn

### 13.1 Quota được giữ bằng điều kiện ghi

Trích từ [points.service.js](../../backend-node/src/modules/community/points.service.js), bên trong awardPoint:

```js
const quotaId = `${userId}:${type}:${day}`;
await quotas.updateOne({ _id: quotaId }, { $setOnInsert: { userId, type, day, count: 0 } }, { upsert: true, session });
const quota = await quotas.findOneAndUpdate({ _id: quotaId, count: { $lt: rule.daily } }, { $inc: { count: 1 } }, { session, returnDocument: 'after' });
if (!quota) return false;
```

Khóa quota gom đúng người, loại và ngày. `$setOnInsert` tạo ban đầu mà không reset bộ đếm đã tồn tại. Điều kiện `count < daily` được kiểm ngay khi tăng count, không chỉ là câu lệnh if ở Node trước đó. Session phải được caller truyền cùng transaction với source và ledger; đây là điều kiện để nội dung/điểm/quota nhất quán như luồng mô tả.

### 13.2 Bằng chứng Quest phải chưa có reversal

Trong [quests.service.js](../../backend-node/src/modules/community/quests.service.js), validEvents có hai stage liên tiếp:

```js
{ $lookup: { from: 'point_transactions', localField: 'idempotencyKey', foreignField: 'reverses', as: 'reversal' } },
{ $match: { reversal: { $size: 0 } } },
```

Stage đầu nối mỗi event với các dòng đảo tham chiếu nó. Stage sau chỉ giữ event không có dòng đảo. Nếu chỉ đọc `$match points>0` trước đó, bạn sẽ bỏ sót việc một giao dịch dương vẫn ở ledger nhưng không còn hợp lệ cho Quest.

### 13.3 Vì sao warn nội dung cũng bị ẩn

Trong [moderation.service.js](../../backend-node/src/modules/community/moderation.service.js), moderateContent của post dùng giá trị:

```js
status: action === 'delete' ? 'deleted' : 'hidden'
```

resolveModerationReport gọi moderateContent cho report nội dung ở các action khác dismiss, nên cả warn/lock cũng đi vào nhánh hidden. Muốn biết một nút làm gì phải đọc caller và callee cùng nhau; chỉ nhìn nhãn “cảnh cáo” hoặc một hàm riêng lẻ chưa đủ hiểu flow.
