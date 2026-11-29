# Hướng dẫn Chạy cục bộ & Deploy Vercel — Boongood × Friends 3D Office (`frontend/`)

Ứng dụng web 3D chạy mượt 60fps trên máy tính, iPad và smartphone (ưu tiên màn hình nằm ngang, tự thích ứng dọc), hoạt động tốt ở cả **Demo Mode 0-token** (chưa cần Backend) lẫn **Live Mode** kết nối với Backend Giai đoạn 2 và Supabase Realtime.

---

## 1. Chạy thử trên máy tính cá nhân (Windows / macOS)

1. Đảm bảo đã cài [Node.js 20+](https://nodejs.org/).
2. Mở Terminal trong thư mục `frontend/`:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Mở trình duyệt vào `http://localhost:5173`.
   - Muốn kết nối Backend thật ngay trên máy, copy `.env.example` thành `.env` rồi điền biến môi trường (hoặc bấm trực tiếp nút **Demo 0-Token / ⚙️ Cài đặt API** ngay trên giao diện app để dán URL mà không cần build lại!).

---

## 2. Thêm nhạc nền Friends riêng của bạn (`central_perk.mp3`)

- Chỉ cần đặt 1 file nhạc `.mp3` yêu thích vào đúng đường dẫn:
  ```text
  frontend/public/audio/bgm/central_perk.mp3
  ```
- Hệ thống sẽ tự động phát lặp mượt có fade-in/fade-out. Nếu chưa thả file vào, app tự phát vòng hợp âm **acoustic lofi quán cà phê** tổng hợp bằng Web Audio API (0 lỗi 404).

---

## 3. Deploy miễn phí lên Vercel (mở thẳng trên iPhone / iPad)

1. Vào [vercel.com](https://vercel.com) → **Add New → Project** → chọn repo GitHub `boongood-ai-company`.
2. Ở mục **Root Directory**, nhấn **Edit** và chọn đúng thư mục **`frontend`**.
3. **Framework Preset**: Vercel tự nhận **Vite** (`Build Command: npm run build`, `Output Directory: dist`).
4. Ở mục **Environment Variables**, thêm các biến sau *(có thể để trống nếu muốn trải nghiệm Demo Mode trước)*:
   | Tên biến | Giá trị |
   | :--- | :--- |
   | `VITE_API_BASE_URL` | URL Cloud Run của Backend Giai đoạn 2 (ví dụ: `https://boongood-backend-xxxx.a.run.app`) |
   | `VITE_BACKEND_API_KEY` | Khóa `BACKEND_API_KEY` giống bên Backend *(bỏ trống nếu không bật)* |
   | `VITE_SUPABASE_URL` | Project URL trong Supabase → Settings → API *(tùy chọn cho Realtime)* |
   | `VITE_SUPABASE_ANON_KEY` | Khóa `anon public` của Supabase *(tùy chọn cho Realtime)* |
5. Nhấn **Deploy**. Đợi ~30 giây là có đường link `https://...vercel.app` dùng ngay!

> [!TIP]
> Nếu bạn muốn Backend Cloud Run chấp nhận truy cập từ link Vercel mới, hãy nhớ bổ sung domain `https://ten-app-cua-ban.vercel.app` (hoặc `*`) vào biến `CORS_ORIGINS` bên Backend Cloud Run.

---

## 4. Cài thành App toàn màn hình (PWA) trên iPhone / iPad

1. Mở link Vercel bằng trình duyệt **Safari** trên iPhone hoặc iPad.
2. Nhấn nút **Chia sẻ (Share)** → chọn **"Thêm vào MH chính" (Add to Home Screen)** → **Thêm**.
3. Mở biểu tượng **Boongood 3D** từ màn hình chính — ứng dụng chạy toàn màn hình không vướng thanh địa chỉ Safari, tự hỗ trợ xoay ngang (Side Drawer Chat) và xoay dọc (Bottom Sheet Chat), chạm lần đầu sẽ tự mở khóa nhạc nền & hiệu ứng âm thanh chuẩn iOS!
