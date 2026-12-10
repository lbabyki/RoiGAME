# KR-001 — Baseline trước thay đổi gameplay

Ngày bắt đầu: 2026-12-11. Trạng thái: **VERIFY_PENDING** — phần keyboard/headless đã đo; webcam, latency và ergonomics thật chưa đo. Đầu vào: [harness](KIEM_ROI_COMBAT_HARNESS.md), [audit](CURRENT_SYSTEM_AUDIT.md), [snapshot](baseline/README.md).

## Mục tiêu và phạm vi bước này

Đo hoặc chuẩn bị cách đo FPS render, cadence inference, thời gian gọi inference và trạng thái thấy tay trên mã hiện tại. Chỉ thêm chẩn đoán tổng hợp trong bộ nhớ và test smoke trình duyệt chuột/bàn phím; không ghi, tải lên hoặc lưu video/landmark. Không thay đổi va chạm, sát thương, AI, mapping tay hay luật trận.

**File đã sửa:** `src/handTracker.ts`, `src/main.ts`, `index.html`, `src/style.css`, `scripts/keyboard-baseline.mjs` và tài liệu KR-001/harness. `src/style.css` chỉ chia đều ô chẩn đoán; script đo dùng Node/Chrome CDP, không thêm dependency. **Baseline/rollback:** [source-pre-combat-2026-12-11.zip](baseline/source-pre-combat-2026-12-11.zip), SHA-256 ghi trong baseline README; source trong ZIP là trước task này. Trước khi rollback cần lưu các thay đổi mới hơn. Script mới có thể xóa riêng nếu không muốn dùng.

**Acceptance cho phần có thể tự kiểm:** build PASS; chẩn đoán không làm đổi input/output gameplay; số liệu render có cửa sổ/thời lượng rõ; khi camera tắt, tracking FPS phải bằng 0 hoặc `--`; smoke keyboard đạt và không tràn ngang ở kích thước kiểm tra; không có ảnh/landmark được lưu. Phần cần webcam: có ít nhất một phiên thiết bị thực với browser/camera/ánh sáng/tư thế, tracking FPS, độ trễ proxy và mỏi tay được ghi; nếu chưa có thì `NOT RUN` và task `VERIFY_PENDING`.

## Phương pháp đo

| Chỉ số | Phương pháp | Giới hạn |
|---|---|---|
| Render FPS / p95 frame interval | Đếm `requestAnimationFrame` và lấy các khoảng cách frame gần đây, bỏ khoảng pause/tab nền | Đo vòng render, không đo latency input thực |
| Inference FPS | Timestamp khi `detectForVideo` thực sự được gọi, không lấy từ FPS render | Không chứng minh số frame camera gốc |
| Inference duration | `performance.now()` trước/sau lời gọi `detectForVideo` | Chỉ thời gian CPU/GPU call quan sát được, không phải input-to-screen latency |
| Hands seen | Số bộ landmark detector trả về gần nhất (0–2) | Không đo độ chính xác hay phân vai đúng |
| Input-to-visible latency | Camera tốc độ cao quay đồng thời cử chỉ và màn hình hoặc phép đo tương đương đã mô tả | **NOT RUN** nếu không có thiết bị; timer trong code chỉ là proxy |
| Mỏi tay | 15–20 phút với cẳng tay được đỡ; tự đánh giá 0–10 trước/sau, ghi N | Không suy từ screenshot hay build |

## Kết quả 2026-12-11

| Kiểm tra | Kết quả | Bằng chứng và giới hạn |
|---|---|---|
| `npm run build` | **PASS** | TypeScript biên dịch; không xác nhận camera/gameplay thật |
| `node scripts/keyboard-baseline.mjs` | **PASS** | Headless Chrome 158 trên Windows, chuột/bàn phím, 390×844: 60 FPS, p95 16.8 ms; 1440×900: 60 FPS, p95 16.7 ms. Hai viewport không tràn ngang, vùng camera bằng 0 khi chọn keyboard. Đây là số gần cuối cửa sổ 2 s, mỗi viewport đợi khoảng 3 s; chưa phải phân phối phiên chơi dài hoặc thiết bị tham chiếu. |
| Tracking/Inference khi camera tắt | **PASS** | UI trả `--`, không tuyên bố tracking FPS từ render FPS |
| `git diff --check` | **PASS** | Kiểm tra whitespace trên file tracked; không thay cho test browser |
| Webcam thật, tracking FPS, số tay thấy | **NOT RUN** | Không có phiên webcam với tay người chơi trong lượt này |
| Input-to-visible latency thực | **NOT RUN** | Thời gian gọi inference trên panel chỉ là proxy; không có camera tốc độ cao/quay đồng thời |
| 15–20 phút mỏi tay và false action | **NOT RUN** | Cần người chơi, webcam và tư thế có đỡ cẳng tay |

## Bổ sung 2026-12-11 — thử camera thật qua Chrome headless

Máy Windows nhận `Integrated Camera` (Realtek, trạng thái Started). Script `scripts/webcam-baseline.mjs` mở camera thật trong Chrome headless với quyền camera tự động cho phiên thử, chỉ đọc metadata stream và các chỉ số UI; **không chụp, lưu hay tải lên frame/video/landmark**. Mỗi mẫu dưới đây là số trên panel sau khoảng 3 giây, dùng cửa sổ rolling khoảng 2 giây. Đây là thử kỹ thuật một trình duyệt, không phải phiên chơi của người dùng.

| Cấu hình / kết quả | Bằng chứng | Giới hạn |
|---|---|---|
| Camera | 640×360, stream báo 30 fps, video readyState 4 | FPS stream được cấp, không chứng minh 30 frame được xử lý mỗi giây |
| Headless với `--disable-gpu` | Tracking 2,3–2,4 fps; inference call 413,8–437,5 ms; render panel `--` | Chế độ CPU/headless không đại diện cho trình duyệt có GPU |
| Headless không tắt GPU, lần mở thứ nhất | `CAMERA_NOT_OPENED` | Lỗi nhất thời chưa xác định nguyên nhân; script sau đó ghi thêm lỗi console có lọc |
| Headless không tắt GPU, lần mở lại | Render 19/16/14 fps; p95 frame 83,7/83,3/100,0 ms; tracking 19,5/16,2/13,8 fps; inference call 44,7/63,1/84,8 ms; hands 1/2, 1/2, 2/2 | Ba số tức thời, không phải phân phối toàn phiên; chưa xác nhận phân vai hoặc cử chỉ đúng |

**Đánh giá:** Lượt headless không tắt GPU không đạt mục tiêu đề xuất 60 render FPS và ≥24 tracking FPS; cần đo lại ở browser hiển thị và thiết bị demo trước khi coi đây là kết luận hiệu năng. `detectForVideo` đang gọi đồng bộ trên main thread trong `src/handTracker.ts`; sự đồng thời giữa thời gian inference dài và render giảm gợi ý nghẽn main thread, **đây là suy luận cần profile thêm**. Input-to-visible latency vật lý, độ bền camera, false action, điều khiển hai tay và mỏi sau 15–20 phút vẫn **NOT RUN**. KR-001 giữ `VERIFY_PENDING`, G01 giữ `PENDING`.

Lệnh lặp phép thử metadata: `node scripts/webcam-baseline.mjs`. Script tự đóng stream khi tắt browser và xóa profile tạm; đầu ra console chỉ gồm kích thước/FPS/trạng thái/số tay, không có ảnh. Nếu camera đang được ứng dụng khác dùng, phép thử có thể thất bại và cần ghi đúng kết quả thất bại.

## Cách hoàn tất baseline trên thiết bị thật

1. Chạy `npm run dev`, mở trang trong browser định dùng demo, bật camera và mở **TINH CHỈNH**. Ghi model máy/CPU/GPU, browser version, camera resolution/FPS được cấp, ánh sáng, khoảng cách/góc camera và tư thế tay. Không cần lưu video.
2. Khi cả hai tay xuất hiện, giữ neutral 30 s; ghi Render FPS, P95 FRAME, TRACK FPS, INFERENCE, TAY THẤY ở đầu/giữa/cuối. Lặp một phiên di chuyển/chém 60 s. Ghi lần mất tay, nhận nhầm vai, đòn tự phát và cảm nhận trễ. Panel hiển thị rolling khoảng 2 s nên cần nhiều mẫu, không lấy một số duy nhất làm median/p95 toàn phiên.
3. Đo latency vật lý→hình bằng phương pháp quay đồng thời tay và màn hình nếu người tham gia đồng ý; tránh ghi mặt, không upload/giữ video nếu chưa thống nhất. Nếu không đo được, ghi `NOT RUN`, không dùng thời gian inference làm latency thực.
4. Chơi 15–20 phút với cẳng tay có điểm tựa; ghi mỏi 0–10 trước/sau, N người thử, số lần phải nghỉ hoặc recenter, false kick, cảm giác ở vai/cổ tay/ngón. Đây là baseline mapping cũ (nắm tay để đá), không phải nghiệm thu mapping mới.
5. Ghi từng kết quả vào Verification Log trong harness. Chỉ đánh dấu KR-001 DONE sau khi có bằng chứng đo thật hoặc quyết định rõ một phần baseline được hoãn mà vẫn giữ gate cần webcam ở trạng thái pending.
