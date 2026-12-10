# KR-015 — nhận diện tay ngoài luồng vẽ

**Trạng thái:** VERIFY_PENDING. KR-011 vẫn DEFERRED; thay đổi này độc lập với hiệu chỉnh tay.

## Mục tiêu, phạm vi, fallback

KR-001 ghi nhận `detectForVideo` đồng bộ có thể chặn render trong Chrome headless. KR-015 chuyển inference sang Web Worker, giữ mapping, gate tracking và fallback main thread như trước. Không đổi luật combat hoặc video/landmark persistence.

Snapshot trước bước: `baseline/source-pre-kr001-worker-2026-12-11.zip`, SHA-256 `CB772D59465E9E612D534417C6ECC39395ACAB070011BE591CF03FD55CBECD2E`. Nó chứa tracker, main, script đo và tài liệu trước bước. Muốn revert code: lưu công việc mới hơn, khôi phục `src/handTracker.ts` và `src/main.ts` từ ZIP, gỡ `src/handLandmarker.worker.mjs`, rồi `npm test` và chạy lại webcam/keyboard smoke. `scripts/webcam-baseline.mjs` có sửa phần đóng cây tiến trình Chrome; có thể giữ riêng phần này khi revert worker.

## Triển khai

- `src/handLandmarker.worker.mjs` dùng classic worker + dynamic import MediaPipe, nhận một `ImageBitmap` mỗi lượt, trả về landmark/handedness và thời gian inference. Đóng bitmap sau nhận diện. Module worker đã thử nhưng thư viện hiện cài báo `ModuleFactory not set`; classic worker giải quyết lỗi này. Cách worker dùng `ImageBitmap` dựa trên [mẫu chính thức của MediaPipe](https://github.com/google-ai-edge/mediapipe-samples-web/blob/main/src/workers/hand-landmarker.worker.ts).
- `src/handTracker.ts` giữ tối đa một frame đang xử lý, bỏ kết quả cũ sau reset/mirror/source switch bằng generation ID, giữ role assignment ở main thread. Nếu worker không khởi tạo hoặc lỗi liên tiếp, trả về đường inference main thread. Diagnostics cho biết backend.
- `scripts/webcam-baseline.mjs` thêm backend và năm mẫu mỗi 3 giây; `--expect-worker` yêu cầu hai mẫu ổn định cuối dùng worker. Script đóng cả cây tiến trình Chrome thử nghiệm trên Windows để không giữ camera sau khi kết thúc.

## Bằng chứng và giới hạn

| Kiểm tra | Kết quả |
|---|---|
| `npm test` | PASS 13/13, gồm fixture worker-result/stale-generation và 12 test trước |
| Keyboard headless 390×844, 1440×900 | PASS, 60 fps, không tràn ngang |
| Webcam thật qua Chrome headless 1440×900, 640×360@30 | Worker khởi tạo; hai mẫu cuối sau warmup: render 57/60 fps, p95 16,9/17,1 ms, tracking 27,1/27,2 fps |
| Giai đoạn cold start | 2 mẫu đầu tracking 0; render 11 hoặc `--`, p95 rất cao. Mẫu giữa render 35 fps, tracking 19 fps. Không coi là ổn định |
| Lặp lại `node scripts/webcam-baseline.mjs --expect-worker` | PASS worker backend ở hai mẫu cuối; render 60 fps, tracking 29,4 rồi 23,4 fps. Một mẫu dưới mục tiêu đề xuất 24 fps |
| Webcam với hai tay và browser hiển thị, độ trễ vật lý, mỏi tay | NOT RUN; G01 PENDING |

Số headless sau warmup cải thiện render rõ rệt, nhưng tracking dao động và một mẫu lặp lại dưới mục tiêu 24 fps; chưa chứng minh cả trận hoặc thiết bị demo. Khi mở webcam, cần quan sát cold start, vai trò tay, mất/reacquire và các hành động thực tế. KR-015 ở VERIFY_PENDING cho đến khi có phép thử đó. MediaPipe chạy local; script đo chỉ in metadata, không lưu ảnh/video/landmark.
