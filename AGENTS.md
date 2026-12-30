# Đảo Mầm

Game pixel cảm ứng chạy trên Safari iPhone. Phản hồi người phát triển bằng tiếng Việt.

## Khởi tạo một lần trên GitHub

Dùng nhánh main. Chọn Settings → Pages → Source → GitHub Actions.
Nếu deploy.yml còn ở gốc, chuyển tệp đó thành .github/workflows/deploy.yml để bật triển khai.
Mỗi lần main thay đổi, quy trình Game sẽ chạy npm ci, kiểm tra TypeScript và triển khai dist lên GitHub Pages.

## Khi chỉnh sửa game

- Dùng Node.js 24 và npm ci. Chạy npm run build trước khi gửi thay đổi. Không commit node_modules hay dist.
- Khi ra phiên bản mới, đồng bộ package.json và package-lock.json bằng npm version patch --no-git-tag-version hoặc chỉ định phiên bản được yêu cầu.
- Giữ đường dẫn tương đối để game chạy được tại /dao-mam/. build.mjs tạo sw.js theo nội dung của bản build. Chỉ dùng tài nguyên có quyền phân phối.
- Giữ tiến độ người chơi. Khóa dao-mam:wood:v1 lưu các cây đã chặt dưới dạng bitmask. Nếu thay đổi cấu trúc lưu, thêm chuyển đổi dữ liệu.
- Kiểm tra điều khiển chạm, vùng an toàn và đổi hướng màn hình. Thử thu gỗ, tải lại ngoại tuyến và kiểm tra bản mới khi có mạng. Phân biệt kiểm thử mô phỏng và iPhone thật.
- Báo phiên bản, nội dung đã đổi và kết quả kiểm thử. Mở pull request để người dùng duyệt trước khi đưa vào main.
