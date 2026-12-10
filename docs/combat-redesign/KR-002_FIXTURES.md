# KR-002 — Fixture và test baseline trước refactor

Ngày: 2026-12-11. Trạng thái: **DONE**. KR-000 đã DONE; KR-001 còn VERIFY_PENDING vì chưa đo webcam thật. KR-002 độc lập với KR-001 và không đổi gameplay core.

## Trước khi sửa

- **Mục tiêu:** tạo fixture có timestamp và test chạy được cho các hành vi nền cần giữ: di chuyển theo input, cúi làm hurtbox thấp, nhảy/đáp đất, reset và giới hạn sân. Dữ liệu fixture không chứa video/landmark người thật.
- **Phạm vi/file dự kiến:** `tests/fixtures/legacy-controls.json`, `tests/legacy-fighter.test.mjs`, `package.json`, tài liệu KR-002 và harness. Không sửa `src/` trong task này.
- **Baseline:** `457a4e3` với working tree popup/layout và chẩn đoán KR-001 chưa commit. Snapshot ngay trước task: [source-pre-kr002-2026-12-11.zip](baseline/source-pre-kr002-2026-12-11.zip), SHA-256 `4CB20E119982D0C87B6D7E11B311712E540AFD22A7F845856BE2B6399C7CD531`.
- **Acceptance:** `npm run test:baseline` và `npm run build` PASS; fixture tái lập hành vi với đầu vào thời gian cố định; assert các invariant có ý nghĩa thay vì khóa bug cũ; không có dependency mới; không có file gameplay thay đổi.
- **Rollback:** khôi phục `package.json` từ snapshot hoặc bỏ script `test:baseline`, xóa `tests/` mới. Nếu cần quay lại toàn bộ trạng thái trước KR-002, giải nén ZIP từ root và build lại; lệnh này ghi đè source mới hơn.

## Kết quả

| Kiểm tra | Kết quả | Bằng chứng/giới hạn |
|---|---|---|
| `npm run test:baseline` | **PASS — 4/4** | `node:test` chạy fixture `legacy-controls.json`; build TypeScript chạy trước test. |
| Đi/lùi, biên sân | **PASS** | Hai hướng chuyển đúng và x luôn trong giới hạn; kịch bản sát biên phải chạm biên, không vượt. |
| Cúi và thả | **PASS** | Hurtbox giảm rõ rồi tăng lại so với tư thế trung tính. |
| Nhảy | **PASS** | Một xung tạo đúng một jump event, rời mặt đất rồi đáp lại. |
| Kiếm/reset | **PASS** | Độ dài đoạn kiếm giữ cố định qua các frame; reset phục hồi HP/vị trí/trạng thái. |
| `git diff --check` | **PASS** | Không có whitespace error ở file tracked. |
| Webcam, va chạm kiếm–thân, AI, sát thương | **NOT RUN** | Fixture này chỉ khóa invariant nền của `PuppetDuelist`; main resolver còn gắn DOM/canvas. Các fixture mới sẽ đến ở M01/M02. |

`package.json` chỉ thêm `test:baseline`; không có dependency mới. Test dùng input có `atMs` và bước 16.67 ms; không dùng video/landmark hoặc ngẫu nhiên AI. Các assert nhằm giữ hành vi nền đã xác nhận, không yêu cầu giữ cooldown/sát thương cũ trong redesign.

**Gate review:** KR-002 DONE. G00 có audit, baseline keyboard/headless, fixture chạy được, scope/rollback và ghi rõ khoảng trống webcam. Theo câu chữ G00 trong harness, phần offline M01 có thể bắt đầu; KR-001 vẫn VERIFY_PENDING và G01 không thể PASS nếu thiếu webcam/finger trials thật. Quyết định diễn giải gate được ghi ở D009.
