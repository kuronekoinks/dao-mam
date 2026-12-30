# Bờ biển · Đảo Mầm v0.2.0

Chọn **Bản đồ** từ game hoặc mở `ban-do.html?seed=370`. Bản đồ là một màn hình khám phá địa hình riêng. Vào **Xem kho Asset → Về game** để tiếp tục thu thập gỗ trên đảo cũ. Màn hình bản đồ không ghi vào dữ liệu của người chơi.

## Điều khiển

- Vuốt một ngón hoặc kéo chuột để di chuyển. Chụm hai ngón hoặc lăn chuột để thay đổi độ phóng đại quanh điểm chạm.
- Nhấn kính lúp để chọn từ 1× đến 4× hoặc **Căn giữa** để xem toàn đảo. Bàn phím hỗ trợ các phím mũi tên, dấu cộng, dấu trừ và số 0.
- **Tạo đảo mới** giữ nguyên kho sprite. Tìm số seed ở cuối bảng **Xem kho Asset**. Nhập lại số từ 0 đến 4294967295 để dựng lại địa hình trong cùng phiên bản. Khi game chạy trên web, đường dẫn cũng chứa seed này.
- Chọn một sprite để lưu PNG đúng kích thước. Nút **Tải atlas PNG** xuất toàn bộ kho. Tải thêm **JSON** để biết vị trí và điểm neo. Bộ lọc chỉ ảnh hưởng danh sách đang xem.
- Nếu thiết bị bật chế độ giảm chuyển động, biển và cỏ hiển thị khung tĩnh. Camera vẫn hoạt động.

## Cấu trúc

| Tệp | Vai trò |
| --- | --- |
| `palette.ts` | 26 màu gốc. Nước trong có kênh alpha để lộ cát ướt. |
| `assetBuilder.ts` | Dựng 112 canvas riêng theo từng ID. Tọa độ gốc nằm ở giữa đáy sprite. |
| `noise.ts`, `mapGenerator.ts` | Tạo các trường Perlin, khoảng cách từ bờ, lối mòn, độ ẩm và vùng cỏ. |
| `mapBuilder.ts` | Chọn tile, lấy mẫu các mép và góc theo hướng, ghép bóng, phân bố cây và sắp thứ tự theo chân cây. |
| `renderer.ts` | Ghép lớp lên canvas hiển thị, điều khiển gió, sóng và camera theo bước pixel nguyên. |
| `atlas.ts` | Xếp atlas có khoảng đệm. Mỗi phần tử trong frames có frame, pivot, family, variant và group. |
| `main.ts` | Quản lý seed, giao diện kho, tải xuống và cập nhật PWA. |

ID tile kết thúc bằng số biến thể, hướng cạnh hoặc tên khung. Các hậu tố S, W, N, E chỉ hướng từ cỏ ra ngoài. OUT và IN chỉ góc lồi và lõm. Tỉ lệ cỏ nắng, rậm, râm và ô-liu được tính theo diện tích nền trước khi phủ lá và viền. Khi thêm loại nền hãy đồng bộ chỉ số trong `groundNames`, trường `terrain` và kiểm thử.

## Chạy và kiểm tra

Dùng Node.js 24, chạy `npm ci`, sau đó `npm run dev`. Mở `/tests/coast.html` trên máy chủ Vite để kiểm tra bảng màu, kích thước, ID, atlas, thứ tự Y, hoạt ảnh và tính lặp lại của seed. Trang kiểm tra chạy trên môi trường phát triển.

`npm run build` kiểm tra TypeScript và đóng gói cả hai màn hình trong `dist`. Service worker nhận diện từng trang và dùng lại bản đã lưu khi seed thay đổi. Dùng `npm run preview` để thử chế độ ngoại tuyến ở localhost.

`node portable.mjs` tạo `export/Dao-Mam-2.5D.html` độc lập. Tệp này chứa toàn bộ mã bản đồ, không tải tài nguyên bên ngoài và không đăng ký service worker.
