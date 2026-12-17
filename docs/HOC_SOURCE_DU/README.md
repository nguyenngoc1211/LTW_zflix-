# Bộ tài liệu học source sáu nhóm nhiệm vụ của Dư

Bộ tài liệu dùng để tự đọc hiểu code và luyện vấn đáp ZFLIX. Mỗi nhóm có bản đồ file, giải thích khái niệm, hàm và API, luồng xử lý, dữ liệu MongoDB, quyền, lỗi, ví dụ, giới hạn và bài tập. Nội dung dựa trên source đang có, không suy từ tên chức năng rằng mọi hành vi đã được triển khai hoặc kiểm thử thành công.

## Sáu tài liệu

| Nhóm | Tài liệu | Nội dung trọng tâm |
| --- | --- | --- |
| 1 | [Quản lý người dùng và hồ sơ](01_QUAN_LY_NGUOI_DUNG.md) | Register, danh tính, avatar, hồ sơ công khai, follow và quản trị tài khoản liên quan. |
| 2 | [Xác thực phiên và bảo mật](02_XAC_THUC_VA_BAO_MAT.md) | Login, JWT/session, refresh rotation, MFA, mật khẩu, thu hồi phiên, role và log. |
| 3 | [Bình luận phim và tập](03_BINH_LUAN_PHIM.md) | Cây reply, tập/phim, vote, ảnh, toxic, idempotency, deep link và tích hợp điểm/thông báo. |
| 4 | [Hệ thống thông báo](04_HE_THONG_THONG_BAO.md) | Lưu DB, Socket.IO, hộp thư, preference, mention/like, job và khả năng khôi phục khi lỗi. |
| 5 | [VIP và thanh toán chuyển khoản](05_VIP_VA_THANH_TOAN.md) | Gói, snapshot, QR, trạng thái đơn, staff duyệt, gia hạn, badge và phân biệt nguồn cấp VIP. |
| 6 | [Cộng đồng Points Quests và kiểm duyệt](06_CONG_DONG_POINTS_QUESTS_KIEM_DUYET.md) | Feed/post/scene/poll, ledger/quota/reversal, claim/evidence, chốt tháng, thưởng và report/audit. |

Nhóm 6 được chia thành bốn phần A, B, C, D trong cùng tài liệu để giữ rõ quan hệ nghiệp vụ. Nhóm 2 nhắc các điểm nối với hồ sơ/Admin để giải thích quyền; phần chi tiết hồ sơ đọc ở nhóm 1. Đây là sáu nhóm nhiệm vụ đã xác định từ hai tài liệu bạn cung cấp, không phải toàn bộ ZFLIX.

## Cách học để tự lần theo source

1. Đọc nhóm 1 và phần kiến thức nền của nhóm 2 để hiểu danh tính, Context và request.
2. Chọn một thao tác nhỏ, chẳng hạn đăng ký hoặc gửi reply. Mở UI → apiRequest → router → middleware → service/helper → MongoDB → response.
3. Với từng hàm, tự ghi bảy ý: ai gọi, input, validation, query, mutation, output và nhánh lỗi. Sau đó thêm câu hỏi “gửi lại có tạo hiệu quả kép không”.
4. Vẽ luồng trên giấy trước khi nhìn Mermaid. Sơ đồ cho biết thứ tự và boundary, còn source mới quyết định điều kiện cụ thể.
5. Đọc nhóm 3–5, sau đó nhóm 6 theo A → B → C → D. Luyện một chuỗi liên module như comment → điểm → Quest → report → reversal.
6. Trả lời câu hỏi cuối mỗi nhóm bằng cách mở đúng file/hàm. Khi chưa chắc, nói “source hiện thể hiện…” và chỉ rõ phần còn cần test.

## Những điểm đã mở rộng ngoài mô tả chức năng

- Sự khác nhau giữa React state, response API, dữ liệu đã commit và object ảnh trong storage.
- Retry, idempotency, điều kiện cập nhật, cạnh tranh nhiều request và rollback khác hệ.
- Role ở DB so với JWT/UI, public projection, quyền của owner/staff và các kiểu khóa tài khoản.
- Kết quả động so với snapshot, thời gian Việt Nam so với UTC, tháng lịch so với số ngày.
- Evidence của Quest, thu hồi dây chuyền, quota không hoàn lại và các trạng thái không tự phục hồi.
- Khác biệt thực tế giữa các route cùng tên nghiệp vụ, hành vi source chưa đồng nhất và tình huống cần kiểm chứng riêng.
- Cách debug bằng status/log/query, kịch bản demo và ranh giới đóng góp cá nhân trong file dùng chung.

## Mốc source và giới hạn kiểm chứng

Đối chiếu working tree `D:\LTW`, nhánh `Du`, HEAD `67e205e`, ngày 08/12/2026. Có thay đổi chưa commit, nên tài liệu và liên kết số dòng theo file hiện có chứ không chỉ nội dung HEAD. Bản đồ nhiệm vụ cũ ghi HEAD khác; thông tin hiện tại được kiểm lại bằng Git và source. Không chỉnh code ứng dụng hoặc commit trong nhiệm vụ này.

Compose khai báo `DATA_STORE=mongodb`; chưa xác nhận cấu hình tiến trình chạy và database thực tế. API/module có nhánh SQL chỉ được mô tả khi có căn cứ từ source; không áp cấu trúc SQL cho MongoDB. Tài liệu không chứa secret thật hoặc dữ liệu người dùng được đọc trực tiếp từ DB.

Các ví dụ fixture và demo là minh họa/kỳ vọng theo source. Không chạy lại API, smoke test, UI, build, upload R2, email, Socket.IO, job chốt tháng hoặc cấp VIP trong lần biên soạn. Kiểm tra tài liệu gồm đối chiếu source, đường dẫn và cấu trúc Markdown; không phải chứng nhận runtime hay production. Các sơ đồ Mermaid được kiểm tra cấu trúc văn bản, chưa xác nhận render trên mọi trình đọc Markdown.

Theo [DU_NHIEM_VU_VA_FILE](../DU_NHIEM_VU_VA_FILE.md) và [ON_TAP_VAN_DAP_CAC_MODULE_DU](../ON_TAP_VAN_DAP_CAC_MODULE_DU.md), một số file là điểm tích hợp nhiều thành viên. Không coi mọi dòng trong file chung là của Dư; muốn chứng minh một phần thay đổi cụ thể phải xem git blame/git show. Hero Banner không thuộc phạm vi nhiệm vụ cá nhân.

Các tài liệu mẫu gốc ở thư mục root được giữ nguyên. Chỉ có bộ mới trong thư mục này; không tạo bản Word theo yêu cầu cập nhật của bạn.
