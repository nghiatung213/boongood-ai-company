# Hướng dẫn thêm nhạc nền Friends (`central_perk.mp3`)

Văn phòng 3D **Boongood × Friends** đã tích hợp sẵn bộ phát nhạc nền 2 kênh trong [`AudioManager.js`](../../../src/audio/AudioManager.js).

## Cách thay nhạc nền riêng của bạn (cực nhanh)
1. Chuẩn bị 1 file nhạc nhẹ dạng `.mp3` (ví dụ: bản nhạc acoustic / piano / lofi chủ đề phim *Friends* hoặc nhạc quán cà phê chill).
2. Đổi tên file thành đúng: **`central_perk.mp3`**
3. Thả file vào đúng thư mục này:
   ```text
   frontend/public/audio/bgm/central_perk.mp3
   ```
4. Khởi động lại `npm run dev` (hoặc push lên GitHub để Vercel tự cập nhật) — hệ thống sẽ tự nhận file `.mp3` của bạn, phát lặp mượt với hiệu ứng **fade-in / fade-out** êm ái và hỗ trợ nút bật/tắt + thanh trượt âm lượng ngay trong thanh điều hướng!

## Chế độ dự phòng tự động (0 lỗi 404)
- Nếu chưa thả file `central_perk.mp3` vào đây, ứng dụng sẽ tự động phát vòng hợp âm **acoustic lofi quán cà phê** tổng hợp bằng Web Audio API (tốn 0 KB tải mạng và tuyệt đối không báo lỗi 404 trong Console).
