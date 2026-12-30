# Kiểm thử cục bộ UniQuizz

Dùng một bản checkout sạch không có file .env. Cần Node 22.12+ hoặc 24, Python 3.10+, MongoDB local có lệnh mongod và trình duyệt Chromium. Không dùng cơ sở dữ liệu có sẵn. Bộ test tự tạo rồi gỡ dữ liệu tạm. Để trống các cổng 5173, 5002 và 27359.

```sh
npm ci --prefix server
npm ci --prefix client
VITE_API_URL=http://localhost:5002 VITE_APP_URL=http://localhost:5173 npm run build --prefix client
python3 -m pip install playwright
python3 -m playwright install chromium --only-shell
# Nếu hệ thống đã có các binary, có thể chỉ định đường dẫn tuyệt đối qua MONGOD và CHROMIUM.
python3 -B qa/check.py room-state
python3 -B qa/rooms.py
```

Mỗi lần chạy dùng một database tạm, API Express, Socket.IO và bản build Vite. Tài khoản và bộ đề đều là fixture. Không chạy đồng thời nhiều lệnh kiểm thử tích hợp. Chạy một kịch bản với `python3 -B qa/rooms.py auto`. Các kịch bản khác gồm `manual`, `resume`, `interval`, `reconnect`, `host`, `timeout`. Bài kiểm tra dùng hai browser context riêng và nhập thông tin qua giao diện đăng nhập, tạo phòng và link mời. Đây là mô phỏng cảm ứng, chưa kiểm chứng trên máy thật.

## Các suite audit còn lại
Sau khi build với API local như trên, chạy lần lượt (không đồng thời vì dùng cùng cổng):
```sh
python3 -B qa/check.py
node --test server/tests/publicWeb.test.js server/tests/generationBudget.test.js client/src/utils/auth.test.js
python3 -B qa/library.py
python3 -B qa/study.py
python3 -B qa/create.py
```
Xem `qa/AUDIT.md` để biết phạm vi, kết quả độc lập và giới hạn.
