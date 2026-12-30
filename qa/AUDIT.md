# UniQuizz — Kết quả audit và sửa lỗi, 30/12/2026

## Tóm tắt
Audit thực hiện trên nhánh riêng `fix/uniquizz-audit-dec30`, xuất phát từ main `4b4800bbe63e5b0445444bdedccdab621c56f324`. Không merge main, không ghi dữ liệu production, không dùng tài khoản thật hoặc API key AI. Phiên Codex dừng do workspace hết credits ở phần RAG; những commit đã làm và phần RAG còn trong working tree được khôi phục, kiểm thử lại và lưu thành commit riêng. Đây chưa phải audit toàn bộ mọi chức năng.

| Ưu tiên | Vấn đề / tác động | Hướng sửa đã hiện thực | Nơi kiểm tra |
| --- | --- | --- | --- |
| Cao | Guest mất câu trả lời khi kết nối lại; trả lời đồng thời có thể mất điểm, trả lời trễ vào câu tiếp theo; host nhảy qua câu, kết quả cũ tồn tại | Trạng thái phòng được cập nhật có thứ tự; lưu định danh và lượt trả lời; chặn lần gửi trùng/trễ; lưu kết quả và reset vòng mới | `server/services/roomState.js`, `server/socketHandler.js`, `qa/room-state.cjs`, `qa/rooms.py` |
| Cao | Phiên đăng nhập cũ còn dùng được sau đổi mật khẩu, đăng ký đồng thời dễ sai dữ liệu | Xác thực JWT, phiên bản phiên, xoay token, kiểm tra dữ liệu, cập nhật đúng profile | `server/middleware/auth.js`, `server/routes/profileRoutes.js`, `qa/auth.cjs` |
| Cao | Câu trả lời và lượt điểm học tập không nhất quán, quyền xem flashcard/link chia sẻ không đúng | Kiểm tra dữ liệu câu hỏi/đáp án, quyền riêng tư, chống lượt gửi trùng, sửa link chia sẻ | `server/apiRoutes.js`, `server/routes/publicSearch.js`, `client/src/components/ShareButton.jsx`, `qa/study.cjs` |
| Cao | Upload hoặc nguồn bài học không hợp lệ, timeout AI, nguy cơ server tải URL không phù hợp | Giới hạn loại/kích thước nguồn, kiểm tra URL và đích mạng, thời hạn xử lý và trạng thái lỗi; không lưu tài liệu khi thất bại | `server/services/lessonSource.js`, `server/utils/publicWeb.js`, `server/services/aiProvider.js`, `qa/uploads.cjs` |
| Cao | RAG vẫn trả tài liệu khi chủ sở hữu đã đổi về riêng tư; context dài không lấy được đoạn cần thiết | Kiểm tra quyền xem hiện tại, sửa việc dùng dữ liệu tìm kiếm cũ, giới hạn excerpt theo truy vấn | `server/services/ragService.js`, `server/models/Document.js`, `qa/rag.cjs` |
| Trung bình | Thư viện chỉ hiện 12 tài liệu, không có phân trang; bộ lọc và lịch sử tìm kiếm sai | Kết nối phân trang, tổng kết quả, bộ lọc, lịch sử và xóa tài liệu | `client/src/components/RAGDocuments.jsx`, `qa/library.py` |

## Kết quả độc lập
- Build Vite: đạt; cảnh báo kích thước chunk có sẵn.
- 50 bài kiểm thử API/Socket.IO (MongoDB tạm, fixture AI): đạt, 0 lỗi. 9 phòng đấu, 5 xác thực, 8 học tập, 18 nguồn nội dung/AI, 10 RAG.
- 7 bài unit cho JWT, giới hạn tác vụ AI và URL công khai: đạt.
- 10 ca trình duyệt thư viện tài liệu (1366px và 360px): đạt, gồm phân trang, lọc, tìm, lịch sử, xóa.
- 7/7 kịch bản phòng đấu hai browser context: tự động, thủ công, khôi phục, chuyển câu theo thời gian, reconnect thực Socket.IO, host và timeout. Điểm host/guest trùng, không tràn ngang mobile.
- 8/8 ca UI học tập/chia sẻ, đăng nhập hết hạn và profile.
- 22/22 ca UI tạo quiz và Mentor (11 ca ở 1366px và 360px): PDF, DOCX, PPTX, URL, YouTube metadata, văn bản, thủ công, giới hạn, thử lại, timeout, Mentor.
- Tổng 47 kịch bản UI qua trình duyệt; 50 tích hợp, 7 unit. Không có lỗi trong các ca chạy lại.
- Các bài test hoàn toàn độc lập với production; không đánh giá chất lượng đầu ra mô hình thật hoặc thiết bị điện thoại thật.

## Còn lại / giới hạn
- Chưa có xác thực email thật ở đăng ký, màn quên mật khẩu vẫn mô phỏng. Không khẳng định đã sửa.
- Nút kick người tham gia vẫn thiếu handler Socket.IO ở cả main và nhánh này; không đưa vào demo như tính năng đã kiểm chứng. Cần sửa riêng để không ảnh hưởng logic phòng đấu.
- Nhánh có thay đổi đáng kể cả frontend/backend, đặc biệt trạng thái phòng và phiên. Không coi passing local test là đủ điều kiện tự động deploy. Cần kiểm tra config backend, dữ liệu cũ và commit/preview; tránh merge gấp trước buổi báo cáo nếu không có điều kiện thử hai thiết bị thật.
- YouTube hiện lấy thông tin nguồn/metadata; không khẳng định lấy được transcript video.
- Dịch vụ AI, email, DB production, độ trễ mạng và thiết bị thật chưa được thử.

## Rehearsal demo
1. Trên laptop, mở sẵn một quiz mẫu rồi tạo phòng.
2. Trên điện thoại ở chế độ khách, mở `/join-room?code=CODE` và nhập tên hiển thị.
3. Chơi hết hai câu, kiểm tra điểm và nếu an toàn thử reconnect.
4. Kiểm tra tính khả dụng của mạng/AI trước khi trình diễn; có thể dùng quiz tạo sẵn thay vì phụ thuộc việc sinh quiz trực tiếp.
5. Nếu mạng phòng gặp sự cố, dùng mini quiz và flashcard có sẵn ở landing như bản preview UI, không gọi là multiplayer/AI đang chạy.
