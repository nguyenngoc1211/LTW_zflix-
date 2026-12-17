# Học source ZFLIX về bình luận phim và tập


## Cách sử dụng tài liệu này

Đọc phần khái niệm trước, sau đó mở UI rồi lần theo request tới route, middleware, service và collection. Mỗi khi gặp một hàm, tự trả lời: ai gọi, nhận gì, kiểm gì, đọc/ghi đâu, trả gì, lỗi nào có thể xảy ra và hiệu quả nào được giữ nếu request bị gửi lại. Bảng tên hàm giúp tìm source; phần giải thích luồng giúp hiểu vì sao có các bước đó.

Ảnh chụp source là working tree nhánh `Du`, HEAD `67e205e`, ngày 08/12/2026, có thay đổi chưa commit. Compose khai báo MongoDB; chưa kiểm cấu hình tiến trình chạy. Ví dụ ID, tài khoản và số tiền là minh họa có ghi rõ, không phải dữ liệu được truy vấn từ DB. Các kịch bản demo là kỳ vọng theo source. Lần biên soạn này không chạy API, test nghiệp vụ, Docker, job nền hoặc ghi database.

Theo hai tài liệu nhiệm vụ đã cung cấp, đây là phạm vi học phần việc và tích hợp của Dư. Một file dùng chung có thể có mã của nhiều thành viên. Không lấy tên file, commit tích hợp hoặc việc đọc được source làm bằng chứng sở hữu toàn bộ module; Hero Banner không thuộc phạm vi nhiệm vụ cá nhân.


## Kiến thức nền về cây bình luận và request

Bình luận gốc là nút có parent_id null; reply là nút trỏ tới bình luận cha. Source lưu quan hệ kề, không nhét mọi con vào một document. Điều này cho phép phân trang từng nhánh, nhưng muốn đi tới một reply sâu phải xác định đường tổ tiên và trang chứa từng nút.

productionId chỉ phim hoặc series, episodeId chỉ ngữ cảnh tập. Một reply phải cùng phim với cha; nếu cả hai khai báo tập thì không được mâu thuẫn. Với phim bộ có season, code có đường kiểm quan hệ episodes.production_id tới seasons.id rồi seasons.series_id. Không suy mọi episode.production_id đều trực tiếp là ID series.

React component giữ danh sách và trạng thái mở nhánh; props truyền dữ liệu/callback xuống con. Callback onChanged yêu cầu tải lại phần bị ảnh hưởng sau mutation. Backend trả các tổng vote chuẩn; ẩn nút hay khóa busy chỉ là UX, không là ràng buộc dữ liệu.

Idempotency xử lý cùng một lần gửi bị retry vì mạng. Một UUID giữ nguyên cho cùng payload giúp server trả bản ghi đã tạo thay vì tạo thêm. Nó khác việc cấm người dùng cố tình gửi hai bình luận mới giống nhau; fingerprint của Points còn là lớp quyết định tính điểm, không đồng nghĩa cấm lưu nội dung.

Ảnh đi bằng multipart và được đưa vào object storage. JSON/multipart là cách truyền request, không quyết định ảnh có an toàn hay không. Magic bytes, MIME và giải mã Sharp ở backend mới kiểm nội dung thật. Transaction MongoDB bao gồm comment/điểm/notification phù hợp, không bao gồm bytes ở R2.

## 1. Bản đồ file

| Mức | File và dòng | Đọc để hiểu |
|---|---|---|
| Chính | [community.routes.js:233](../../backend-node/src/modules/community/community.routes.js#L233), [vote:381](../../backend-node/src/modules/community/community.routes.js#L381), [report:424](../../backend-node/src/modules/community/community.routes.js#L424) | Danh sách, tạo, reply, vote, báo cáo, sửa và xóa trong cùng router. |
| Chính | [CommentSection.jsx:10](../../frontend/src/components/streamingPage/CommentSection.jsx#L10), [MovieCommentItem.jsx:10](../../frontend/src/components/streamingPage/MovieCommentItem.jsx#L10) | Quản lý bình luận gốc, nhánh reply, thao tác theo từng mục và đích từ thông báo. |
| Quan trọng | [UnifiedComment.jsx:11](../../frontend/src/components/community/UnifiedComment.jsx#L11), [ToxicComment.jsx](../../frontend/src/components/community/ToxicComment.jsx), [CommunityActionDialogs.jsx](../../frontend/src/components/community/CommunityActionDialogs.jsx) | Khung tác giả/VIP, spoiler, che nội dung độc hại, đính ảnh, menu và hộp thoại. |
| Quan trọng | [commentRequest.js:1](../../frontend/src/utils/commentRequest.js#L1), [comment-idempotency.js:5](../../backend-node/src/modules/community/comment-idempotency.js#L5), [comment-media.js:7](../../backend-node/src/modules/community/comment-media.js#L7), [post-images.js:13](../../backend-node/src/modules/community/post-images.js#L13) | Định dạng gửi, chống tạo trùng, kiểm tra ảnh và dọn storage. |
| Quan trọng | [toxic-comment.filter.js:32](../../backend-node/src/modules/community/toxic-comment.filter.js#L32), [moderation.service.js](../../backend-node/src/modules/community/moderation.service.js), [admin.content.routes.js](../../backend-node/src/modules/admin/admin.content.routes.js) | Lọc từ theo từ điển và các điểm tiếp nhận kiểm duyệt. |
| Tích hợp | [mongo.js:54](../../backend-node/src/core/database/mongo.js#L54), [notification.service.js:44](../../backend-node/src/modules/community/notification.service.js#L44), [points.service.js](../../backend-node/src/modules/community/points.service.js) | Bộ đếm ID, transaction, thông báo và giao dịch điểm dựa trên hành động. |

## 2. Hàm, tham số và logic

### 2.1 React và định dạng request

| Hàm | Đầu vào, đầu ra và xử lý |
|---|---|
| `CommentSection({productionId, episodeId, showLegacy})` và `load()` tại [dòng 10–71](../../frontend/src/components/streamingPage/CommentSection.jsx#L10) | Lấy `commentId` từ URL. Tải trang bình luận gốc theo phim và tập, cập nhật `items`, trang và `hasMore`. Khi có đích, lấy danh sách bình luận để đi ngược `parent_id`, định vị trang gốc và trang từng nhánh. State đường dẫn được truyền cho từng item để tự mở nhánh. `showLegacy` bật phần hiển thị nội dung Cộng đồng cũ qua API riêng. |
| `submit(event)` tại [dòng 72](../../frontend/src/components/streamingPage/CommentSection.jsx#L72) | Chặn submit mặc định và gửi khi có nội dung/ảnh. Gửi payload cùng khóa lần gửi, dọn form và tải lại sau thành công. `removeScene(id)` ở dòng 84 chuyển việc xóa nội dung legacy sang router Cộng đồng tương ứng. |
| `MovieCommentItem({comment,productionId,episodeId,depth,onChanged,onRepliesChanged,targetPath,targetPages})` tại [dòng 10](../../frontend/src/components/streamingPage/MovieCommentItem.jsx#L10) | Render một nút cây. Xây `branchUrl` từ ID hiện tại, điều khiển trạng thái mở/form/ảnh/phiếu/lỗi. Khi mở nhánh, `load()` ở dòng 38 lấy reply của cha hiện tại. Render đệ quy item con với depth tăng và callback cập nhật. |
| `saveVote(value)`, `submitReply(event)`, `saveEdit(event)` tại [dòng 40–65](../../frontend/src/components/streamingPage/MovieCommentItem.jsx#L40) | Vote gửi 0 khi nhấn lại cùng chiều và dùng kết quả API cập nhật hai tổng. Reply truyền `parentId` và ngữ cảnh tập, dùng khóa chống trùng. Edit gửi text/ảnh/flag qua PATCH, trả về nội dung đã lưu và kích hoạt tải lại. |
| `remove()`, `report({reason,description})` tại [dòng 66–67](../../frontend/src/components/streamingPage/MovieCommentItem.jsx#L66) | Xóa rồi chạy callback tải lại. Báo cáo POST body JSON, hiển thị trạng thái gửi thành công. |
| `CommentFrame`, `SpoilerContent`, `CommentMedia`, `CommentForm` tại [dòng 11–44](../../frontend/src/components/community/UnifiedComment.jsx#L11) | Nhận dữ liệu tác giả, file hoặc URL, callback text/spoiler, trạng thái bận và callback bỏ ảnh. Hiển thị khung có badge, nút mở nội dung spoiler, media và preview. `choose(file)` lọc file phía giao diện, backend xác thực lại. |
| `CommentPagination`, `ActionMenu`, `CommentActions` tại [dòng 45–86](../../frontend/src/components/community/UnifiedComment.jsx#L45) | Phân trang theo `page/more`, menu items với callback, nút vote/reply theo state. Quyền hiển thị nút và quyền thực thi API là hai lớp. |
| `commentPayload({content,imageFile,...fields})`, `commentRequestHeaders(pending,signature)`, `clearCommentRequest(pending)` tại [dòng 1–15](../../frontend/src/utils/commentRequest.js#L1) | Trả `{body,signature}`, JSON khi không có file, `FormData` có trường `image` khi có file. Chữ ký UI của ảnh dùng tên/kích cỡ/lastModified. Ref giữ UUID cho cùng payload khi retry và xóa sau khi thành công. |

### 2.2 Backend

| Handler hoặc hàm | Đầu vào, đầu ra và quyết định xử lý |
|---|---|
| GET bình luận tại [dòng 233–279](../../backend-node/src/modules/community/community.routes.js#L233) | Phân trang khi có `page` hoặc `limit`. Lọc comment `active` theo phim, ngữ cảnh tập có cả `episode_id:null`, `parentId=root` là cha null. `$lookup` và `$unwind` ghép tác giả. Lấy thừa một item để tính `hasMore`, gom `reply_count`, phiếu người xem và hai tổng qua các query theo cả trang. Đường đọc không phân trang trả `{items}` và phục vụ dò đường đến comment đích. |
| POST bình luận tại [dòng 288–369](../../backend-node/src/modules/community/community.routes.js#L288) | Trim text, chấp nhận ảnh đứng riêng qua placeholder `[Ảnh]`, kiểm tra phim và tập trực thuộc phim hoặc season của phim. Duyệt tối đa ba tổ tiên, dùng `Set` để phát hiện chu trình, yêu cầu cha cùng phim và không mâu thuẫn tập. Đọc lại cha trong transaction, kế thừa tập của cha nếu có, resolve mention, insert comment, xét điểm, ghi thông báo reply/mention. Sau commit finalize ảnh và phát thông báo. |
| PUT vote tại [dòng 381–420](../../backend-node/src/modules/community/community.routes.js#L381) | Nhận số `-1/0/1`, đọc vote cũ từ `_id=commentId:userId`. `0` xóa vote, hai giá trị còn lại upsert. Transaction cập nhật `score` theo chênh lệch, đếm hai chiều và điều chỉnh điểm tác giả với upvote của người khác; thông báo like được gộp theo mục tiêu. |
| POST report tại [dòng 423–435](../../backend-node/src/modules/community/community.routes.js#L423) | Tìm mục tiêu còn active, từ chối tự báo cáo bằng 404. Ghi snapshot excerpt tối đa 500 ký tự và nguồn `movie`. Khóa theo mục tiêu và người gửi để chuyển duplicate-key thành 409. |
| PATCH tại [dòng 437–465](../../backend-node/src/modules/community/community.routes.js#L437) | Đọc comment active của chính user. Có thể giữ, thay hoặc bỏ ảnh. Điều kiện write thêm `updated_at` đã đọc để tránh ghi đè phiên sửa mới. Nếu thành công và text không đạt chuẩn/toxic, ghi đảo điểm nội dung. Dọn ảnh mới khi transaction lỗi, dọn ảnh cũ sau commit. Response có isToxic và URL ảnh; is_spoiler đã lưu được đọc lại qua GET. |
| DELETE tại [dòng 477–493](../../backend-node/src/modules/community/community.routes.js#L477) | Chủ comment hoặc Admin, kiểm tra trong điều kiện MongoDB. Soft delete `status=deleted`, thay nội dung bằng `[Đã xóa]`, bỏ ảnh và đảo điểm comment lẫn vote. Trả 204 sau khi dọn ảnh. |
| `commentRequestIdentity(req,payload)`, `ensureCommentRequestIndex(collection,name)`, `existingCommentForRequest(collection,identity)` tại [dòng 5–38](../../backend-node/src/modules/community/comment-idempotency.js#L5) | Header tùy chọn. Kiểm tra 8–128 ký tự chữ/số/gạch, ghép user với khóa, SHA-256 JSON của payload đã chuẩn hóa. Tạo partial unique index theo tên collection, cache promise và bỏ cache nếu lỗi. Tra lại document cùng fingerprint, ném 409 nếu cùng khóa với nội dung khác. Route cũng tra lại sau duplicate-key để xử lý đua giữa hai request. |
| `commentImageUpload`, `commentImageHash`, `commentImageUrls`, `saveCommentImage`, `cleanupCommentImages`, `finalizeCommentImages`, `commentBool` tại [dòng 7–18](../../backend-node/src/modules/community/comment-media.js#L7) | Multer memory nhận một trường `image` tối đa 5 MiB và tối đa năm field. Hash buffer, biến storage key thành URL, chuyển lưu/xóa qua storage dùng chung, xóa record pending sau commit, chuyển boolean từ JSON/multipart. |
| `imageType(buffer)`, `uploadPostImages(files)`, `cleanupPostImages(keys)` tại [dòng 13–69](../../backend-node/src/modules/community/post-images.js#L13) | So magic bytes PNG/JPEG/WebP với MIME, Sharp giải mã và tái mã hóa, giới hạn 16 triệu pixel và từ chối đa khung. Sinh key UUID, ghi ý định dọn trước PUT. R2 nếu đủ cấu hình, local fallback chỉ development. Cleanup giới hạn mẫu key, xóa object rồi xóa record theo dõi. |
| `normalizeForToxicFilter(value)`, `buildAhoCorasick(terms)`, `findToxicTerms(automaton,value)`, `getToxicAutomaton()`, `detectToxicContent(value)` tại [dòng 32–145](../../backend-node/src/modules/community/toxic-comment.filter.js#L32) | Chuẩn hóa chuỗi và nạp từ điển, dựng trie cùng failure links, quét nhiều mẫu trong một lần duyệt, kiểm tra biên từ. Cache automaton và trả kết quả nhận diện cho route ghi `is_toxic`. |

## 3. Hợp đồng API MongoDB

| Method và path sau `/api/v1` | Quyền | Request | Response |
|---|---|---|---|
| `GET /productions/:productionId/comments` | Công khai, phiên tùy chọn | `page,limit,parentId=root\|ID,episodeId`. Trang tối đa 1000, limit tối đa 50. | 200 `{items,page,hasMore}` hoặc `{items}` nếu không phân trang. Item có `id,content,image_urls,parent_id,episode_id,user_id,username,avatar_url,vip_expires_at,is_spoiler,is_toxic`; đường paged thêm tổng vote, reply và phiếu viewer. |
| `POST /productions/:productionId/comments` | Đăng nhập, limiter ghi 120/15 phút | JSON hoặc multipart `content,parentId?,episodeId?,isSpoiler?,image?`, header `Idempotency-Key?`. Text tối đa 3000. | 201 `{id,content,image_urls,parentId,isToxic,warning}`. Retry trùng 200 thêm `idempotent:true`, khóa đổi dữ liệu 409, sai tập/cha/dữ liệu 400. |
| `PUT /comments/:commentId/vote` | Đăng nhập, limiter ghi | `{"value":1}`, `-1` hoặc `0` | 200 `{score,value,upvotes,downvotes}`, 400 phiếu ngoài enum, 404 mục tiêu không active. |
| `POST /comments/:commentId/reports` | Đăng nhập, 10/15 phút | `{reason,description?}`. Reason `spam/harassment/inappropriate/spoiler/other`; mô tả tối đa 1000. | 201 `{message}`, trùng 409, tự báo cáo hoặc mục tiêu không tồn tại 404. |
| `PATCH /comments/:commentId` | Chủ comment | JSON hoặc multipart `content,isSpoiler?,removeImage?,image?`. Không dùng `removeImage:true` với file mới. | 200 `{id,content,image_urls,isToxic,warning}`, 409 nếu bản ghi đổi giữa đọc và ghi, 404 nếu không sở hữu. |
| `DELETE /comments/:commentId` | Chủ comment hoặc Admin | ID trên path | 204, 404 nếu không có mục tiêu theo scope. |

## 4. Luồng xử lý

```mermaid
sequenceDiagram
  participant R as React CommentSection và MovieCommentItem
  participant E as Express community.routes
  participant M as MongoDB
  participant S as Storage ảnh
  participant N as Socket.IO
  R->>E: GET phim, tập, trang, parentId
  E->>M: Match active, ghép users, đếm reply và vote
  M-->>R: items và hasMore qua Express
  R->>E: POST root hoặc reply với Idempotency-Key
  E->>M: Kiểm tra phim, tập, cha và khóa retry
  opt Có ảnh
    E->>S: Kiểm tra, tái mã hóa và upload
  end
  E->>M: Transaction insert, điểm và thông báo
  E->>N: Emit sau commit
  E-->>R: 201 hoặc replay 200
  R->>E: PUT vote, PATCH, DELETE hoặc POST report
  E->>M: Lọc scope và áp dụng cập nhật tương ứng
  E-->>R: Kết quả để tải lại nhánh hoặc tổng vote
```

Ở đường đọc, nhấn “Trả lời (N)” mở nhánh và yêu cầu đúng `parentId`, giúp tránh tải toàn bộ cây khi xem bình thường. Ở đường sửa/xóa, quyền owner được gắn vào filter của MongoDB; Admin xóa qua ngoại lệ riêng. Báo cáo chuyển sang hàng chờ `community_reports`, staff xử lý theo luồng trong [COMMUNITY_STUDY.md](06_CONG_DONG_POINTS_QUESTS_KIEM_DUYET.md).

## 5. Collections, trường và index

| Collection | Trường và quan hệ | Index kiểm chứng từ source |
|---|---|---|
| `comments` | `_id=id` số, `user_id → users.id`, `production_id → productions.id`, `episode_id → episodes.id` hoặc null, `parent_id → comments.id`, `depth,content,images,mention_user_ids,likes_count,score,is_spoiler,is_toxic,status,created_at,updated_at,request_key?,request_fingerprint?`. | Khóa mặc định `_id`; app chủ động tạo unique partial `request_key` khi dùng idempotency. Các bộ lọc phim/tập/cha được thấy trong query, chưa xác minh index triển khai cho các trường đó. |
| `movie_comment_votes` | `_id="commentId:userId"`, `comment_id,user_id,value`. | Khóa `_id` ngăn nhiều phiếu cho cùng cặp. Query count theo `comment_id,value`. |
| `community_reports` | `_id="movie-comment:id:reporterId"`, `reporter_id,target_type,target_id,comment_source,production_id,target_excerpt,reason,description,status,created_at`. | `_id` chống trùng, schema khai báo `{status:1,created_at:1}` và `{target_type:1,target_id:1}`. [community.schema.js:38](../../backend-node/src/modules/community/community.schema.js#L38) |
| `community_upload_cleanup` | `_id=storageKey,created_at,status`, key được tham chiếu trong `comments.images`. | Khóa `_id`. Có script đối soát riêng. [reconcile-community-uploads.js](../../backend-node/scripts/reconcile-community-uploads.js) |
| `users, productions, episodes, seasons, counters` | Tác giả, kiểm tra entity và quan hệ `episodes.production_id → seasons.id → seasons.series_id` khi phù hợp. ID sinh qua `nextNumericId(name)`. | Dẫn theo phép tìm trong route và bộ đếm Mongo. [mongo.js:54](../../backend-node/src/core/database/mongo.js#L54) |

## 6. Kỹ thuật và bảo mật

- **Cây kề bằng `parent_id`.** Mỗi mục chỉ lưu cha. Đọc nhánh bằng một filter, còn đường deep link xây cây từ dữ liệu trả về. Giới hạn depth cho phép root ở 0 và reply ở 1–3.
- **Conditional update.** Điều kiện `id + user_id + status + updated_at` chống sửa nhầm chủ và mất cập nhật giữa hai tab. Transaction đồng bộ bản ghi nội dung với điểm và thông báo, trong khi dọn object là hành động bù trừ ngoài transaction.
- **Aho–Corasick.** Failure link cho phép trở về tiền tố hợp lệ dài nhất khi gặp ký tự không khớp. Hợp lý khi dò nhiều từ điển trên mỗi bình luận. Cờ toxic dùng để cảnh báo, che ở UI và xét điểm. Spoiler là cờ tự khai báo riêng.
- **Rate limit và chống retry trùng.** Giới hạn tần suất giảm flood, khóa idempotency bảo đảm lần gửi lại cùng dữ liệu không tạo thêm bản ghi. ID người dùng trong cả khóa idempotency và filter owner lấy từ phiên.
- **Ảnh được giải mã thật.** Kiểm tra magic bytes và MIME để sớm loại sai định dạng, Sharp giới hạn kích thước giải mã, UUID tách tên file người dùng khỏi đường dẫn.

## 7. Ví dụ và đoạn code

Phim 41 có tập 412. User A tạo root 900 ở tập 412. User B gửi `{"content":"Đoạn kết này có chi tiết gì đáng chú ý?","parentId":900}` tới `POST /api/v1/productions/41/comments`. Server kế thừa tập 412. GET `?episodeId=412&parentId=900&page=1&limit=5` lấy reply. Gửi lại cùng khóa và body thu được cùng ID. Nếu B chuyển vote từ downvote sang upvote, cộng 2 vào score.

```js
if (value === 0) await votes.deleteOne({ _id: voteId }, { session });
else await votes.updateOne({ _id: voteId }, { $set: { value }, $setOnInsert: { comment_id: id, user_id: req.user.id } }, { upsert: true, session });
const updated = await comments.findOneAndUpdate({ id, status: 'active' }, { $inc: { score: value - (previous?.value || 0) } }, { session, returnDocument: 'after' });
```

[community.routes.js, dòng 395–397](../../backend-node/src/modules/community/community.routes.js#L395)

## 8. Câu hỏi bảo vệ

1. **Vì sao lưu phiếu riêng?** Cần mỗi người có một trạng thái phiếu trên một comment, tính hai tổng và đọc trạng thái cho viewer. `score` phục vụ tổng đại số còn hai tổng trả riêng cho giao diện.
2. **POST tạo thành công nhưng client mất mạng thì sao?** Nếu retry payload và khóa tương ứng, server trả lại ID đã có, không ghi vote/điểm/thông báo lần nữa. Nếu cùng khóa nhưng khác fingerprint, trả 409.
3. **Vì sao ảnh nằm ngoài transaction Mongo?** R2 hoặc filesystem là hệ riêng. Upload tạo dấu vết pending, lỗi ghi DB thì dọn ảnh; sau commit tài nguyên mới là tài nguyên được tham chiếu.
4. **Sửa toxic thành sạch có lập tức cấp điểm?** Handler PATCH chỉ xét đảo điểm khi text toxic hoặc không đủ chuẩn, không gọi cấp điểm mới.
5. **User sửa comment của người khác bằng DevTools được không?** API lọc `user_id` của phiên trong cả tìm và update. Nút UI chỉ tạo lối thao tác.
6. **Reply thuộc phim hay tập nào?** Phim phải trùng với toàn bộ chuỗi cha. Nếu cha đã có tập thì reply kế thừa, yêu cầu truyền tập xung đột bị từ chối.

## 9. Kịch bản demo và kiểm thử

| Bước | Dữ liệu và kỳ vọng |
|---|---|
| Tách phim/tập | Tạo root chung, root tập A và root tập B. Tại A thấy root chung và A. Trả lời cha A bằng `episodeId=B` nhận 400. |
| Cây reply và deep link | Dùng hai user, tạo đến depth 3 rồi thử depth 4; mở thông báo reply và đối chiếu highlight đúng mục tiêu qua `commentId`. |
| Vote | A vote B `-1 → 1 → 0`. So sánh `score`, hai tổng, document vote, ledger đảo điểm và thay đổi thông báo. |
| Ảnh và retry | Thử PNG thật, JPEG đổi đuôi chứa text, file quá 5 MiB. Với PNG dùng cùng khóa hai lần, chỉ có một comment. Đổi body giữ khóa phải 409. |
| Sửa/xóa | Chủ thay ảnh, thử removeImage với comment chỉ có ảnh, user khác PATCH phải 404, Admin xóa trả 204. So `status` và truy vấn điểm. |
| Báo cáo | B báo cáo A, gửi lặp nhận 409. Staff mở report và kiểm tra mục tiêu là bình luận phim, excerpt và nguồn. |

Các kịch bản nên dùng database kiểm thử đã xác minh tên thực tế. Đối chiếu các chương trình hiện có tại [comment-images-smoke.js](../../backend-node/integration/comment-images-smoke.js), [movie-comment-ui-smoke.mjs](../../frontend/tests/movie-comment-ui-smoke.mjs) và [toxic-comment-filter.test.js](../../backend-node/test/toxic-comment-filter.test.js). Tài liệu này dựa trên kiểm tra tĩnh.

## 10. Giới hạn quan sát được

- Đường đọc không phân trang dùng để dò deep link có thể tải nhiều bình luận cùng lúc. Đường list phân trang dùng `skip` nên chi phí tăng ở trang sâu.
- Xóa cha làm mất cha khỏi danh sách active; handler xóa một document, không cascade toàn bộ hậu duệ. Nhánh còn lại có thể không đi tới được từ danh sách root.
- Từ điển toxic có thể bỏ sót hoặc đánh dấu nhầm theo ngữ cảnh. Comment toxic vẫn được lưu với cờ và cơ chế hiển thị phù hợp.
- URL ảnh là URL công khai. Database transaction không bao phủ R2, và cleanup storage có thể cần đối soát.
- Direct DELETE của movie comment cho phép tác giả hoặc Admin; tác vụ staff qua màn hình report dùng guard và audit riêng.


## 11 Tự lần theo một reply từ đầu đến cuối

Với fixture phim P, tập E, root C của A, B nhập reply trong MovieCommentItem. submitReply đưa parentId=C và episodeId=E vào commentPayload. Nếu có file, helper gửi multipart; nếu không, gửi JSON. commentRequestHeaders giữ khóa cho lần gửi này.

Route POST kiểm P tồn tại, E thuộc P và đi ngược chuỗi cha để tính depth/kiểm chu trình. Sau đó detectToxicContent và kiểm request identity. Bản ghi đã tạo cùng khóa/cùng fingerprint được trả lại bằng 200 với idempotent:true. Payload mới hợp lệ đi tiếp tới cấp ID và chuẩn bị ảnh.

Trong transaction, route đọc lại cha để tránh dựa hoàn toàn vào kết quả kiểm trước đó, kế thừa tập của cha nếu có, insert comment, xét điều kiện điểm, lưu thông báo reply và mention. Người được reply đã nhận thông báo trực tiếp thì bị loại khỏi danh sách mention trùng. Commit xong mới finalize cleanup marker và emit socket. Response về UI, callback tải lại nhánh và cập nhật tổng.

Nếu response bị mất sau commit, form giữ nguyên khóa và gửi lại sẽ nhận cùng comment. Nếu người dùng sửa nội dung trước retry, signature thay đổi và client tạo request mới. Hãy chỉ được chỗ nào xử lý replay, chỗ nào chỉ xét điểm và chỗ nào chỉ cập nhật giao diện.

## 12 Các khác biệt cần nhớ khi so với bình luận Cộng đồng

| Nội dung | Bình luận phim | Bình luận bài |
| --- | --- | --- |
| Collection | comments | community_post_comments |
| Trường chủ sở hữu | user_id | author_id |
| Ngữ cảnh cha | production_id và episode_id | post_id và visibility của bài |
| Trang danh sách | Mới trước trong query paged | Cũ trước trong query nhánh |
| Comment bị xóa | GET phim lọc active | GET bài có active/deleted để giữ nhánh |
| Xóa người khác qua route comment thường | Admin | Admin hoặc Moderator |
| Self upvote | Route vẫn lưu vote, không cộng điểm/notification cho chính mình | Route từ chối self upvote bằng 400 |

Đối chiếu [community.routes.js:381](../../backend-node/src/modules/community/community.routes.js#L381), [posts.routes.js:425](../../backend-node/src/modules/community/posts.routes.js#L425) và các DELETE tương ứng. Không lấy hành vi của một hệ để giải thích cho hệ kia, dù cùng dùng UnifiedComment.

## 13 Những vấn đề nâng cao có thể bị hỏi

**Cờ toxic không phải dịch vụ AI hiểu ngữ cảnh.** Bộ lọc dùng từ điển và Aho–Corasick sau chuẩn hóa, có thể sai dương hoặc bỏ sót. Comment bị gắn cờ vẫn được lưu theo nhánh đang đọc; UI che/cảnh báo và điểm không được cộng ở điều kiện tương ứng. Phân biệt toxic với spoiler do người dùng khai báo.

**Xóa cha và khả năng tìm reply.** GET bình luận phim chỉ trả active; các con không nhất thiết bị xóa cùng. Vì root đã xóa không còn trong danh sách active, đường mở reply từ UI/deep link cần được kiểm chứng riêng. Không khẳng định xóa cha vẫn giữ nhánh hiển thị giống comment bài có tombstone.

**Deep link có chi phí riêng.** CommentSection hiện có đường đọc không phân trang để dựng đường tới mục tiêu. Đó là điều cần cân nhắc khi số bình luận rất lớn, không phải bằng chứng đã có API context tối ưu giống hệ bình luận bài.

**Điểm không tự phục hồi vì sửa lại câu chữ.** PATCH đảo điểm khi text không còn đạt chuẩn hoặc toxic; không thấy cùng handler tự cộng lại khi sửa thành hợp lệ. Đọc awardPoint/reversePoints để hiểu khóa sự kiện và không hứa mọi edit được tính như tạo mới.

**Tổng score và tổng hai chiều là hai dạng dữ liệu.** score được tăng theo delta vote, còn API đếm upvotes/downvotes từ votes. Nếu dữ liệu lịch sử lệch, cần so cả hai thay vì tự đặt score là số likes. Không tự sửa DB trong quá trình đọc tài liệu.

**Ảnh và rollback khác hệ.** Một transaction lỗi cần dọn file mới; file cũ chỉ được dọn sau ghi thành công. Mất acknowledgement và cleanup thất bại tạo tình huống cần reconciler. Có marker pending không chứng minh job dọn đã được triển khai hoặc chạy.

## 14 Cách debug và bài tập đọc code

| Triệu chứng | Kiểm tra theo thứ tự |
| --- | --- |
| Reply 400 | productionId, episodeId, parentId, cha active, depth và nội dung/ảnh. |
| POST trả 200 thay vì 201 | Xem idempotent, ID cũ và khóa request; có thể là replay đúng thiết kế. |
| Cùng khóa bị 409 | So fingerprint payload trước/sau, đặc biệt ảnh và episodeId. |
| Comment lưu nhưng không có điểm | Toxic, meaningfulContent, quota, fingerprint lặp và khóa award. |
| Sửa 409 | updated_at đã đổi; tải lại dữ liệu trước khi sửa tiếp. |
| Không thấy reply từ thông báo | Đích movie/tập, commentId, trạng thái cha và trang chứa nhánh. |
| Ảnh lỗi | Field image, MIME/bytes/dung lượng/pixel, cấu hình storage và marker cleanup. |

Bài tập: vẽ cây root A → reply B → reply C → reply D. Tự tính depth 0–3 và chỉ ra request tiếp theo sẽ bị chặn ở đâu. Sau đó vẽ trường hợp cha ở tập E1 nhưng reply gửi E2. Cuối cùng thử giải thích bằng source vì sao cùng khóa retry không tạo thêm comment, nhưng hai khóa khác vẫn có thể lưu hai comment và chỉ một nội dung được xét điểm.

Các bước kiểm thử ở phần trước chưa được thực thi trong lần viết này. Không chạy smoke script trước khi đọc điều kiện bảo vệ tên DB. Không lấy việc API comment trả 200 làm bằng chứng player, streaming, R2 production hoặc kiểm duyệt toàn hệ đã được kiểm chứng.
