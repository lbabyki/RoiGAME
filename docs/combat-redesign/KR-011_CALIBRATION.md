# KR-011 — hiệu chỉnh tay và không gian điều khiển

**Trạng thái hiện tại: DEFERRED — đã fallback theo yêu cầu owner ngày 2026-12-11.** Phần triển khai và bằng chứng dưới đây là lịch sử của phiên bản đã gỡ khỏi source đang chạy. Mã KR-011 được lưu tại `baseline/source-kr011-deferred-2026-12-11.zip` (SHA-256 `C5DE3AD57C93E1398F175E179AAA80FFC7B006A67991C3530138DE2B65048BB8`).

**Xác minh fallback:** Bốn file source/UI khớp SHA-256 của từng entry trong snapshot pre-KR011; hai file chỉ thuộc KR-011 không còn trong source/test; `npm test` PASS 12/12; keyboard headless smoke PASS hai viewport; `git diff --check` PASS. Webcam thật NOT RUN.

## Phạm vi và mốc khôi phục

Mục tiêu: cho phép đặt hai tay ở vị trí nghỉ thoải mái **nằm trong khung camera**, đo biên độ di chuyển nhỏ, và ánh xạ sang vòng điều khiển ảo. Không đổi luật sát thương, AI hoặc mapping ngón của KR-012. Trước khi sửa đã tạo `baseline/source-pre-kr011-2026-12-11.zip`, SHA-256 `1948E04E37584A860DD8AC0F8A05FA5B3673F2F784F418E261E97349D2089030`. ZIP chứa source, test, script, HTML, package và harness/GDD ở thời điểm đó. Muốn quay lại: lưu riêng công việc mới hơn, giải nén ZIP vào root `D:\Projects\MuaRoiCombat`, rồi chạy `npm test` và keyboard smoke. Giải nén sẽ ghi đè file trùng tên.

## Triển khai

- `src/handCalibration.ts`: hai tay phải ổn định và thấy rõ trong 1,5 s để lấy trung vị vị trí nghỉ; sau đó di chuyển nhẹ 2 s để đo biên độ trục X/Y. Mẫu chỉ giữ trong RAM; mất tay làm bắt đầu lại giai đoạn đang đo. Biên độ giới hạn `0.07–0.28` camera space, là giá trị tạm chờ thử webcam.
- `src/handTracker.ts`: tọa độ camera thật vẫn dùng cho skeleton; gameplay lấy tọa độ ảo theo offset/range/sensitivity đã hiệu chỉnh. Vòng điều khiển và chấm nhỏ biểu diễn tay ảo; vòng nét đứt biểu diễn vị trí nghỉ thật. Khi recenter, xóa slot/gesture cũ.
- `index.html`, `src/style.css`, `src/main.ts`: nút hiệu chỉnh lại, chỉnh biên độ `0.70–1.60`, hướng dẫn từng giai đoạn. Trận/timer/AI/combat tạm dừng khi hiệu chỉnh. Khi hoàn tất, reset velocity/gesture và quay lại gate reacquire trước khi cho điều khiển.

## Bằng chứng

| Kiểm tra | Kết quả |
|---|---|
| `npm test` | PASS 15/15, gồm 3 fixture calibration và 12 test trước đó |
| `node scripts/keyboard-baseline.mjs` | PASS headless keyboard, 390×844 và 1440×900, 60 FPS, p95 16.7/16.8 ms, không overflow |
| `git diff --check` | PASS |
| ZIP listing/hash | PASS |
| Webcam thật: tay thấp có nhìn thấy, neutral/range, recenter, cảm giác mỏi sau chơi | NOT RUN — cần thiết bị và phiên người chơi |

Kết quả trên chỉ thuộc phiên bản KR-011 đã lưu trữ, không mô tả source hiện tại. Sau fallback, KR-011 là DEFERRED, G01 vẫn PENDING. Không suy ra công thái học hoặc tracking thật từ headless/fixture. Nếu tay thấp ra ngoài khung, cần chỉnh góc/khung camera hoặc tư thế tay; phép ánh xạ không cứu được landmark không nhìn thấy.
