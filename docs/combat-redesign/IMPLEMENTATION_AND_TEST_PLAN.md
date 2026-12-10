# KR-002 — Kiến trúc, lộ trình và kiểm chứng

Trạng thái: **PROPOSED**, 2026-12-11. Không có code gameplay được đổi trong bước tài liệu. Các module dưới đây là ranh giới trách nhiệm dự kiến; tên file mới chỉ tạo khi milestone tương ứng bắt đầu. Không cài dependency lớn trước khi đo hiệu năng và xác nhận nhu cầu.

## 1. Kiến trúc và refactor theo module hiện có

| Hiện tại | Trách nhiệm sau refactor | Mốc | Cách chuyển an toàn |
|---|---|---|---|
| `src/handTracker.ts` | MediaPipe adapter, assignment, quality gate và feature extraction; tách calibration/gesture nếu file quá lớn | M01 | Giữ đầu ra cũ qua adapter trong quá trình chuyển; fixtures landmark kiểm chứng từng feature |
| `src/types.ts` | Contract `TimestampedInput`, `JointIntent`, `BodyIntent`, tracking quality, contact/strike outcome | M01–M02 | Thêm kiểu trước, chuyển webcam và chuột qua cùng contract; tránh union quá rộng che lỗi |
| `src/fighter.ts` | Body/locomotion, constrained FK, sword pose; AI ra intent qua interface chung | M02–M05 | Đối chiếu pose/luật cũ bằng fixture; thay từng phần sau gate, không viết lại hình vẽ rối |
| `src/main.ts` | Match state, input routing và gọi simulation; chuyển resolver ra module độc lập | M01–M03 | Bóc hàm thuần cho collision/combat trước; giữ UI/camera lifecycle |
| `src/arena.ts`, `src/audio.ts` | Presentation đọc outcome/event, không quyết định hit/damage | M03/M06 | Giữ asset/callout hiện tại, bổ sung phân biệt block/parry/weak hit |
| `index.html`, `src/style.css` | Calibration flow, tracking/pause feedback, guard/HUD, virtual hand overlay | M01/M06 | Chỉ đổi UI cần cho từng gate, kiểm tra desktop/mobile |
| Mới: `input`, `calibration`, `kinematics`, `collision`, `combat`, `replay` (tên tạm) | Hàm thuần và state rõ để test | Theo milestone | Tạo khi có contract/test; không tạo framework rỗng |

Trật tự update trong một simulation step: (1) nhận input timestamped, (2) xác định pause/quality, (3) cập nhật locomotion và joint targets, (4) tính FK/sword motion, (5) tìm contact sớm nhất, (6) giải combat, (7) phát events, (8) render. Dùng một clock mô phỏng cho người chơi và AI. `arena`/audio chỉ tiêu thụ events sau resolver. Replay fixture nên chứa input/pose/contact kỳ vọng, không chứa video thật của người dùng.

## 2. Test harness dự kiến

KR-002 đã thêm `npm run test:baseline`: build TypeScript rồi chạy `node:test` với fixture JSON versioned, timestamped cho `PuppetDuelist` hiện tại. [Kết quả KR-002](KR-002_FIXTURES.md) ghi 4/4 PASS. M01/M02 mở rộng fixture cho input, tracking và collision; không coi test baseline hay build là gameplay acceptance.

| Nhóm | Fixture/test thiết yếu | Gate |
|---|---|---|
| Tracking/feature | Neutral, flex riêng ba ngón, gập nhiều ngón, xoay/scale palm, che khuất, swap/mirror, low confidence, reacquire | G01 |
| Kick | Thumb flex nhanh có lateral relative motion; whole-hand translation; giữ ngón gập; lặp trong cooldown; mất tracking | G01 |
| FK/filter | Chiều dài xương, giới hạn góc/tốc độ/gia tốc, step response, rung và frame time biến thiên | G02 |
| Collision | Kiếm quét qua thân giữa hai frame, kiếm–kiếm trước thân, hai strike cùng lúc, contact gần chuôi/mũi, thrust vs slash | G02/G03 |
| Combat | Một damage/strike, hit sau block hợp lệ = 0, wrong guard bị trúng, parry đúng/sai thời điểm, weak block, kick hụt, recovery | G02/G03 |
| Movement | Lùi khiến đối thủ hụt, đổi hướng, lunge/backstep, nhảy/cúi, edge clamp, facing swap | G04 |
| AI/whole match | Cùng luật khớp/va chạm/stamina, reaction delay, 60 giây, hòa HP, thắng hai hiệp, reset, đổi input source | G05/G06 |

**Manual webcam gate**: người thử đặt cẳng tay có điểm tựa, hiệu chỉnh neutral/range/fingers, thực hiện mỗi thao tác nhiều lần, chơi 15–20 phút và ghi mỏi tay 0–10 trước/sau, lỗi nhận diện, false kick, số lần pause tracking. Ghi thiết bị, browser, camera, ánh sáng, vị trí tay/camera, N và kết quả từng người; không nâng mock/screenshot/build lên thành webcam acceptance. Cần đồng ý rõ ràng trước khi ghi video hoặc landmark có thể nhận dạng; telemetry mặc định không ghi dữ liệu này.

## 3. Acceptance criteria theo mốc

| Mốc | Điều kiện đạt để đi tiếp | Trạng thái hiện tại |
|---|---|---|
| M00 / G00 | Audit code và giới hạn đo; snapshot/rollback; design, module map, test plan; baseline camera có phương pháp và khoảng trống rõ | **PASS cho công việc offline M01** sau KR-002; KR-001 webcam vẫn VERIFY_PENDING và không được dùng làm nghiệm thu camera/G01 |
| M01 / G01 | Ba khớp chủ động khác biệt qua từng ngón; neutral/range/recenter; đá không kích hoạt bởi chuyển động cả tay; mất tay không phát action; fallback chạy | NOT STARTED |
| M02 / G02 | Xương cố định; joint limits; CCD bắt fixture vung nhanh ở nhiều Δt; không duplicate damage; latency/filter đo | NOT STARTED |
| M03 / G03 | Ba guard có lợi thế/hở thực; block/parry/weak/clash/kick/riposte outcome nhất quán và giải thích được; không auto-counter | NOT STARTED |
| M04 / G04 | Retreat counter, reversal, lunge/backstep, jump/crouch/edge có trade-off và recovery, không exploit | NOT STARTED |
| M05 / G05 | Stamina chỉ thêm nếu tăng chiều sâu; AI ba mức có reaction delay, không đọc input thô; whole-match regression | NOT STARTED |
| M06 / G06 | HUD/tutorial, performance, 15–20 phút webcam ergonomics, thiết bị/browser mục tiêu, lỗi còn lại và handoff | NOT STARTED |

Các metric 60 FPS, ≥24 tracking FPS, <100 ms input-to-visible, kick true-positive ≥95%, false activation <2% là **target đề xuất** trong harness, chưa có baseline và N. Chốt cách đo, cỡ mẫu và ngưỡng phù hợp trước khi dùng làm pass/fail; không hạ ngưỡng âm thầm sau failure. Nếu webcam chưa có, task phụ thuộc webcam dùng `VERIFY_PENDING`, gate không được ghi PASS.

## 4. Lộ trình task đầu tiên và rollback

1. **KR-001** — đo baseline thật theo [protocol](KR-001_BASELINE.md) khi có webcam/người thử; đến lúc đó giữ `VERIFY_PENDING`. Không cần video lưu trữ nếu có quan sát trực tiếp hoặc telemetry không định danh.
2. **KR-010** — DONE offline: contract input/state, tracking loss và fixture [đã triển khai](KR-010_INPUT_AND_TRACKING.md); G01 vẫn cần webcam thật.
3. **KR-011–014** — KR-011 đã fallback và **DEFERRED** theo yêu cầu owner; KR-012/KR-013 đang ON HOLD vì phụ thuộc KR-011. Chỉ tiếp tục nhóm này khi dependency được giải quyết và chỉ chuyển default sau khi G01 qua. Trạng thái mới nhất nằm trong harness.
4. **KR-020–022** — FK, sword motion/CCD/damage theo strike ID, đồng bộ AI qua contract, kiểm tra performance.
5. **KR-030 trở đi** — guard/resolver, movement/tactics, stamina/AI, presentation theo task registry trong harness.

Trước mỗi task ghi baseline hash, file dự kiến sửa, acceptance, test command, kết quả và cách rollback trong harness. Snapshot [source-pre-combat-2026-12-11.zip](baseline/source-pre-combat-2026-12-11.zip) là điểm quay về toàn bộ mã trước redesign; mỗi milestone nên có checkpoint riêng sau khi test. Khôi phục snapshot theo [baseline/README.md](baseline/README.md) và build lại; không dùng `git reset --hard` vì working tree hiện có thay đổi chưa commit.

## 5. Danh sách đầu ra theo yêu cầu

| # | Đầu ra | Vị trí |
|---:|---|---|
| 1–2 | Audit gameplay, vấn đề/giới hạn | [CURRENT_SYSTEM_AUDIT.md](CURRENT_SYSTEM_AUDIT.md) |
| 3–9 | GDD, mapping, FSM/pipeline, động học, ma trận, camera, edge cases | [GAMEPLAY_DESIGN.md](GAMEPLAY_DESIGN.md) |
| 10–13 | Kiến trúc/refactor, thông số thử, tests/acceptance, milestones | File này và [harness](KIEM_ROI_COMBAT_HARNESS.md) |

Phân loại `VERIFIED`/`PROPOSED`/`OWNER REQUIREMENT` và trạng thái thực thi được quản lý trong harness. Tài liệu là thiết kế trước code, không phải thông báo đã hoàn thành hệ thống combat mới.
