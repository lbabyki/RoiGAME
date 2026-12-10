# KR-010 — Hợp đồng input và chính sách mất tracking

Ngày bắt đầu: 2026-12-11. Trạng thái: **DONE cho phạm vi offline**; G01 webcam vẫn PENDING. G00 đã cho phép làm offline; KR-001 webcam còn VERIFY_PENDING. Đây là task M01 đầu tiên, không thay cơ chế sát thương/AI.

## Trước khi sửa code

- **Mục tiêu:** định nghĩa input có timestamp/source/quality, chuẩn hóa role tay khi mirror/handedness, tạm dừng trận khi mất tay và rearm an toàn sau reacquire. Giữ chế độ chuột/bàn phím hoạt động.
- **File dự kiến:** `src/types.ts`, `src/inputContract.ts` (mới), `src/handTracker.ts`, `src/main.ts`, `index.html`, `src/style.css`, fixture/test `tests/`, `package.json`, tài liệu/harness.
- **Baseline:** HEAD `457a4e3`; popup/layout, KR-001 diagnostics và KR-002 tests đang chưa commit. Snapshot ngay trước KR-010: [source-pre-kr010-2026-12-11.zip](baseline/source-pre-kr010-2026-12-11.zip), SHA-256 `009D1E3BEF502173FF70D5F8B1963E9B3B536A16363E816060F26CF451822DC3`.
- **Acceptance offline:** fixture cho mất 1/2 tay, stale inference, reacquire, source switch, mirror/handedness; khi pause timer/AI/va chạm không tiến; không phát jump/kick từ frame reacquire; keyboard fallback không bị pause bởi camera cũ; `npm run test:baseline` và test mới PASS; browser smoke keyboard PASS.
- **Rollback:** giải nén snapshot từ root rồi `npm run build` sau khi đã giữ lại thay đổi mới hơn. ZIP có cả `tests/` và `scripts/` trước KR-010; file mới KR-010 cần xóa riêng nếu rollback hoàn toàn.

## Quyết định thiết kế cần kiểm chứng

Role `body`/`sword` là lane điều khiển sau mirror, không mặc định tương đương nhãn giải phẫu Left/Right của MediaPipe. Handedness dùng như định danh xuyên frame khi score đủ cao, không tự quyết định role ban đầu. Khi không đủ chắc, ưu tiên continuity có ngưỡng và chuyển DEGRADED nếu mơ hồ. Webcam thật vẫn cần xác nhận mirror/hand crossing và thời gian reacquire.

## Kết quả triển khai

- `src/inputContract.ts` định nghĩa source/timestamp/body/weapon/actions/tracking, adapter giữ `DirectPuppetInput` hiện tại, resolver role và tracking state machine. Role khởi tạo theo vùng ảnh **sau mirror**; nhãn handedness có score ≥0.75 chỉ dùng giữ identity qua frame. Khi crossing không phân giải được, observation `ambiguous` khiến input tay không được dùng.
- `src/handTracker.ts` kiểm tra đủ 21 landmark hữu hạn, dùng role resolver, xuất observation theo mỗi inference; mirror đổi giữa trận reset lịch sử. Không ghi video hay landmark.
- `src/main.ts` tạm dừng đồng hồ, AI và combat khi mất tracking; một tay mất 0.6 s hoặc cả hai 0.25 s thì pause. Khi có lại, cần ≥8 inference hợp lệ và ≥0.8 s ổn định; cấm jump/kick ở frame resume, chặn combat 0.3 s để pose ổn định. Trong grace, tay thiếu nhận input trung tính. Đổi sang bàn phím reset gate, không giữ pause cũ. Camera init thất bại dừng media tracks.
- `index.html`/`src/style.css` hiển thị trạng thái tạm dừng và hướng đưa tay trở lại. Các ngưỡng là giá trị thử nghiệm từ GDD, chưa có webcam cân bằng.

| Kiểm tra | Kết quả | Giới hạn |
|---|---|---|
| `npm test` | **PASS 12/12**, gồm build | Fixture input/role/mirror/invalid landmark/lost/reacquire/source switch và 4 test võ sĩ cũ. |
| `node scripts/keyboard-baseline.mjs` | **PASS** | Headless Chrome 158; 390×844 60 FPS/p95 16.8 ms, 1440×900 60 FPS/p95 16.7 ms; không tràn ngang, camera off. Không phải webcam acceptance. |
| `git diff --check` | **PASS** | Không có whitespace error trên tracked changes. |
| Webcam thật: mirror, crossing, mất/reacquire, pause UI, độ trễ | **NOT RUN** | Cần thiết bị/người chơi; fake landmark và Headless Chrome không thay thế. |

**Acceptance offline:** đạt. **KR-010 DONE** theo scope contract/state machine và fixture; **G01 chưa PASS**. KR-011 tiếp tục calibration/physical hand space; KR-001 vẫn VERIFY_PENDING cho phép đo webcam baseline. Nếu điều khiển tay trên thiết bị thật có role swap, pause giả hoặc input lag, mở lại KR-010 trước khi nghiệm thu G01.
