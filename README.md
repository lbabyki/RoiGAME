# Kiếm Rối (MuaRoiCombat)

Game đối kháng đấu kiếm 1v1 điều khiển khớp nhân vật trực tiếp bằng 2 bàn tay qua Webcam (MediaPipe Hands + HTML5 Canvas + TypeScript).

## Tính năng chính
- **Điều khiển khớp 2 tay trực tiếp như rối dây:**
  - **Vòng Trái (Thân & Chân):** Dịch trái/phải để tiến lùi, nâng cao để nhảy, hạ thấp để cúi né đòn, nắm tay để đá phá thế.
  - **Vòng Phải (Tay Kiếm):** Đưa tay & vung kiếm trực tiếp theo quỹ đạo thật (sát thương tính theo tốc độ vung); giữ tay giữa vòng để chắn & gạt kiếm (Parry/Clash) bắn tia lửa.
- **Tối ưu mượt 60 FPS:** Webcam `640×360`, MediaPipe 30 Hz kết hợp nội suy khớp 60 FPS, nền võ đường cache offscreen.
- **Chế độ dự phòng Chuột + WASD:** `A/D` tiến lùi, `W` nhảy, `S` cúi né, di chuột vung kiếm trực tiếp, `Space` đá, `R` đấu lại.

## Chạy cục bộ
```bash
npm install
npm run dev
```
Sau đó mở trình duyệt tại `http://localhost:5173`.
