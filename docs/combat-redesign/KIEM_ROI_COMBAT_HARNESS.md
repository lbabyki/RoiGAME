# KIẾM RỐI — COMBAT REDESIGN HARNESS

> Living document · Single source of truth cho thiết kế, triển khai, kiểm thử và bàn giao.

| Thuộc tính | Giá trị |
|---|---|
| Document ID | KR-COMBAT-HARNESS |
| Version | 0.2.7 |
| Status | M01 KR-010 DONE offline / KR-015 VERIFY_PENDING / KR-011 DEFERRED / G01 PENDING |
| Ngày khởi tạo | 2026-12-11 |
| Owner | Project owner |
| Executor | AI Code / Gameplay Engineer |
| Phạm vi | Combat, hand tracking, camera ergonomics, AI đối thủ, game feel |
| Vị trí trong repository | `docs/combat-redesign/KIEM_ROI_COMBAT_HARNESS.md` |
| Current milestone | M01 — input/tracking KR-010 implemented offline; KR-011 reverted and deferred |
| Next action | KR-015 visible-browser/two-hand worker validation; KR-001 latency/ergonomics baseline; KR-011 remains deferred |

**Tài liệu liên kết:** [Yêu cầu gốc](OWNER_REQUEST.md) · [Audit](CURRENT_SYSTEM_AUDIT.md) · [GDD](GAMEPLAY_DESIGN.md) · [Kiến trúc/test plan](IMPLEMENTATION_AND_TEST_PLAN.md) · [Snapshot/rollback](baseline/README.md). Đây là bộ tài liệu nguồn trước khi sửa code gameplay. Root `KIEM_ROI_COMBAT_HARNESS.md` chỉ là đường dẫn tương thích.

## 0. START HERE — Agent operating contract

Mỗi agent, ở đầu phiên làm việc:

1. Đọc chỉ dẫn repository (`AGENTS.md`, `CLAUDE.md` hoặc tương đương nếu có), sau đó đọc file này, mục Current State, Task Registry, Decision Log và Handoff.
2. Kiểm tra Git status và code liên quan; bảo toàn thay đổi của người dùng. Không suy đoán framework, cấu trúc file, công nghệ tracking hay khả năng thiết bị khi chưa kiểm tra.
3. Chọn task chưa hoàn thành có dependency đã đạt gate. Mặc định chỉ thực hiện một task có phạm vi rõ ràng mỗi lượt; nếu dùng agent song song, phân vùng sở hữu file và tránh ghi đè.
4. Trước khi sửa code: ghi mục tiêu, phạm vi, file dự kiến sửa, baseline, acceptance criteria và phương án rollback; đổi task sang IN_PROGRESS. Nếu có xung đột thiết kế, ghi decision cần giải quyết thay vì tự đổi yêu cầu.
5. Thực hiện thay đổi nhỏ nhất đáp ứng task. Ưu tiên tái sử dụng code có sẵn, giữ tương thích với bàn phím/chuột. Không tự cài dependency lớn, sửa kiến trúc ngoài scope hay thay đổi hành vi không liên quan.
6. Chạy test phù hợp và ghi lệnh, kết quả thực tế, file thay đổi, bằng chứng, giới hạn và lỗi còn tồn tại. Test chưa chạy phải ghi NOT RUN; test giả lập không thay thế kiểm thử webcam thật.
7. Chỉ đánh dấu DONE khi acceptance criteria đã đạt bằng chứng. Nếu chỉ xong code mà thiếu kiểm thử, dùng VERIFY_PENDING. Nếu bị chặn, dùng BLOCKED, ghi lý do và cách mở khóa.
8. Cập nhật Task Registry, Current State, Verification Log và Handoff trước khi kết thúc. Agent sau phải tiếp tục được mà không cần đọc lại hội thoại.

**Quy tắc gate:** không vượt milestone nếu gate bắt buộc chưa đạt; có thể khảo sát task tương lai nhưng không tích hợp trước khi dependency sẵn sàng. Không tự xóa lịch sử, không ghi đè quyết định đã chốt. Nếu cần đổi thiết kế, tạo Decision Log mới, ghi trade-off và trạng thái phê duyệt.

**Trạng thái:** TODO → IN_PROGRESS → VERIFY_PENDING → DONE; BLOCKED khi thiếu điều kiện; DEFERRED khi hoãn có lý do. DONE có thể mở lại nếu phát hiện regression.

**Phân loại nội dung:** OWNER REQUIREMENT = yêu cầu trực tiếp; PROPOSED = thiết kế đề xuất chưa kiểm chứng; VERIFIED = có bằng chứng trong repository/kiểm thử. Không coi PROPOSED là kết quả thực nghiệm.

## 1. Product brief & design constraints

### 1.1 Bối cảnh

Kiếm Rối là game đấu kiếm 2D trên trình duyệt, một người chơi đấu với AI. Mỗi hiệp tối đa 60 giây, thắng hai hiệp trước thắng trận. Tay trái điều khiển cơ thể, tay phải điều khiển kiếm qua webcam. Có phương án bàn phím/chuột, ba mức độ khó, tùy chỉnh độ nhạy. Các điểm này đã được đối chiếu với `src/main.ts`, `src/handTracker.ts`, `src/fighter.ts` và `index.html` trong [audit](CURRENT_SYSTEM_AUDIT.md). Hành vi webcam thực tế chưa được kiểm thử.

### 1.2 Yêu cầu của owner

- Giữ bản sắc rối dây và nhân vật được điều khiển trực tiếp bằng hai tay.
- Tham khảo chiều sâu chiến đấu của Mount & Blade II: Bannerlord, thích ứng với game 2D, đặc biệt là ba hướng đỡ kiếm.
- Cho phép lùi né, đổi hướng nhanh, lao tới phản công, nhảy và tận dụng góc kiếm để đỡ/phản công.
- Tay phải: ngón cái → vai; ngón trỏ → khuỷu tay; ngón giữa → bàn tay cầm kiếm. Mỗi ngón phải có tác động thực đến khớp tương ứng và từ đó hình thành đường kiếm.
- Tay trái: bỏ nắm tay để đá; dùng thao tác gập nhanh ngón cái theo phương ngang.
- Chuyển động kiếm mượt, dựa trên vector; không chỉ phát hoạt ảnh định sẵn theo cử chỉ.
- Giảm mỏi tay: cho phép đặt tay thấp, tư thế thoải mái; hình ảnh hiển thị vẫn tạo cảm giác điều khiển rối từ phía trên.

### 1.3 Nguyên tắc thiết kế đề xuất

Skill-based, continuous joint control, physics-informed, readable combat. Người chơi điều khiển khớp; khớp tạo quỹ đạo kiếm; va chạm và trạng thái chiến đấu quyết định kết quả. Không tự động phản công, không auto-block chỉ vì hướng đúng, không thưởng sát thương chỉ vì đổi hướng di chuyển. Mọi lợi thế phải có đánh đổi. Physics-informed không đồng nghĩa phải mô phỏng vật lý kiếm thuật ngoài đời hoàn toàn chính xác.

### 1.4 Non-goals

Không sao chép Bannerlord nguyên bản; không viết lại toàn bộ game nếu không cần; không bỏ fallback bàn phím/chuột; không triển khai đồng thời toàn bộ cơ chế nâng cao; không thay đổi luật trận, phong cách nghệ thuật hoặc layout chính ngoài phạm vi cần thiết cho công thái học/HUD, trừ khi owner duyệt.

## 2. Target gameplay design

### 2.1 Tay phải — Chuỗi động học

| Input | Joint | Tác động dự kiến |
|---|---|---|
| Ngón cái | Shoulder | Nâng/hạ, định hướng cánh tay trên |
| Ngón trỏ | Elbow | Co/duỗi, kiểm soát tầm kiếm |
| Ngón giữa | Wrist / sword hand | Hướng bàn tay cầm kiếm, góc lưỡi |
| Ngón áp út / út | Reserved | Chưa gán hành động |

Dùng hệ tọa độ cục bộ lòng bàn tay, chuẩn hóa theo kích thước bàn tay và tư thế hiệu chỉnh. Nếu codebase dùng MediaPipe 21 landmark, khảo sát thumb 1–4, index 5–8, middle 9–12, palm anchors 0/5/9/17; không mặc định chỉ dùng đầu ngón. Thử nghiệm feature góc gập và vector đoạn ngón, đánh giá tương quan giữa ngón, khả năng điều khiển độc lập, che khuất và handedness/mirror. Nếu mapping khó điều khiển, ưu tiên sửa feature, calibration hoặc coupling compensation trước khi đề xuất thay đổi mapping owner.

Chuỗi Shoulder → Elbow → Wrist → Sword; fixed bone lengths, joint limits, angular velocity/acceleration limits. Góc mỗi khớp ảnh hưởng các khớp downstream. Vị trí kiếm được suy ra bằng forward kinematics; không map tọa độ đầu ngón trực tiếp thành đầu kiếm. Lọc input thích ứng; đánh giá độ trễ trước khi thêm spring-damper.

Thử nghiệm khả năng chủ động thực hiện chém cao, ngang, thấp, thu kiếm, duỗi tay, đổi thế, đòn giả và đâm nếu cơ chế va chạm hỗ trợ. Không cần classifier chiêu thức để điều khiển đường kiếm.

### 2.2 Tay trái — Footwork & kick

| Input | Output | Quy tắc |
|---|---|---|
| Palm neutral | Idle | Dead zone, hysteresis |
| Palm lệch ngang nhẹ | Walk | Vận tốc liên tục theo độ lệch |
| Palm lệch ngang lớn | Run | Giới hạn tốc độ, gia tốc, thể lực nếu có |
| Hất lên | Jump | Edge trigger, grounded check, rearm |
| Giữ thấp | Crouch | Hysteresis, kiểm tra trạng thái |
| Về trung tâm | Brake/idle | Giảm tốc có kiểm soát |
| Ngón cái gập nhanh và di chuyển ngang tương đối | Kick | Edge trigger, cooldown, rearm |

Quy ước tiến/lùi theo facing; xử lý khi đối thủ đổi phía, không đảo điều khiển đột ngột ngoài ý muốn. Kiểm tra phương án screen-relative nếu facing-relative gây khó học; ghi quyết định sau playtest.

Kick detector: đo thay đổi góc gập và vận tốc ngang của ngón cái trong hệ tọa độ lòng bàn tay, chuẩn hóa kích thước và dùng timestamp thực. Kiểm tra hướng ngang theo tư thế hiệu chỉnh; chuyển động cả bàn tay không được tạo kick. Trạng thái READY → CANDIDATE → FIRED/COOLDOWN → RELEASE/READY; reset an toàn khi mất tracking. Không kích hoạt lại khi giữ ngón gập. Kick sát thương thấp, phá thế thủ nếu đủ gần, có knockback và recovery khi hụt; không tự khóa di chuyển lâu nếu không cần.

### 2.3 Combat — Ba vùng phòng thủ

| Guard | Vùng bảo vệ | Lợi thế | Đánh đổi |
|---|---|---|---|
| High | Đầu/vai | Thuận lợi chống đòn cao | Hở vùng dưới |
| Mid | Thân | Linh hoạt chuyển thế | Không che toàn bộ đầu/chân |
| Low | Vùng dưới | Thuận lợi chống đòn thấp, chém ngược | Hở vùng trên |

Phân loại guard theo vị trí và hướng kiếm tương đối với cơ thể; guard chỉ là thông tin trạng thái/telegraph, không thay thế collision. Định nghĩa rõ hướng đòn, vùng mục tiêu, hitbox và quy tắc tương tác. Đỡ thành công khi kiếm thực sự chắn đường đánh trước khi đòn chạm mục tiêu, có góc tiếp xúc và điều kiện trạng thái hợp lệ. Đòn đâm nếu có cần rule riêng, không mặc định dùng hệ số của chém.

| Outcome | Điều kiện khái quát | Kết quả |
|---|---|---|
| Block | Chắn đúng đường, trạng thái hợp lệ | Chặn/giảm damage theo thiết kế, hao stamina khi áp dụng |
| Perfect parry | Gạt chủ động đúng timing/hướng | Lệch kiếm, tạo recovery ngắn cho đối thủ |
| Weak block | Góc hoặc leverage bất lợi | Phòng thủ yếu, hao tài nguyên hoặc bị lệch kiếm |
| Clash | Hai kiếm đang tấn công va chạm | Phân giải va chạm nhất quán, không nhân đôi damage |
| Guard break | Kick hợp lệ hoặc phòng thủ mất khả năng duy trì | Mở sơ hở ngắn |
| Riposte | Người chơi chủ động đánh trong sơ hở | Phản công dựa trên chuyển động thực |

Góc giữa hai kiếm, hướng vận tốc tương đối, vị trí chạm dọc lưỡi (gần chuôi/gần mũi) và trạng thái nhân vật là các feature ứng viên, không phải điều kiện đủ độc lập. Ưu tiên kết quả collision có thứ tự thời gian rõ ràng; không để một đòn vừa bị chặn hợp lệ vừa gây damage thân một cách vô lý.

### 2.4 Combat state & tactical movement

Tách state theo trách nhiệm thay vì một FSM khổng lồ:
- Tracking: VALID / DEGRADED / LOST / REACQUIRING (cho từng tay).
- Locomotion: IDLE / WALK / RUN / CROUCH / AIRBORNE / LANDING.
- Combat: READY / WINDUP / ACTIVE / RECOVERY; guard có thể là thuộc tính suy ra từ pose, không nhất thiết là state loại trừ.
- Interrupt/impact: STAGGER / GUARD_BREAK / DISABLED (quy tắc ưu tiên rõ ràng).
- Kick: FSM riêng như 2.2.

Tracking/input transition và input priority của bước đầu đã được đặc tả và kiểm thử offline tại [KR-010](KR-010_INPUT_AND_TRACKING.md). Combat phase chi tiết sẽ hoàn thiện ở M02/M03. Continuous control vẫn phải tồn tại; phase chiến đấu chỉ xác định cửa sổ gây damage, interrupt, giới hạn chuyển động và recovery, không ép phát animation chém sẵn.

Tactical scenarios:
- Retreat → địch đánh hụt → đảo hướng → advance/lunge → tự phản công vào sơ hở.
- Backstep và lunge hình thành từ input, acceleration, tầm kiếm, không có bonus đổi hướng tự động.
- Jump né đòn thấp, thay đổi góc đánh nhưng có air-control limit và landing recovery; không bất tử khi nhảy.
- Duck né đòn cao nếu hitbox thực sự tránh được; có đánh đổi về di chuyển.
- Feint: thu/đổi đường kiếm trước commitment, tránh spam hủy recovery sau va chạm.
- Tấn công hụt có recovery đủ để khai thác; AI không thể bỏ qua.

### 2.5 Sword kinematics, collision & damage

Luồng: Webcam → tracking → canonical hand coordinates → calibration → adaptive filtering → joint target angles → constrained kinematics → sword pose/velocity → continuous collision → combat resolver → render/audio/telemetry.

Sử dụng timestamp/Δt thực; không giả định mọi frame đều dài như nhau. Với điểm vật liệu trên lưỡi P: `v = (P(t) - P(t-dt)) / dt`. Tại tiếp xúc xét vận tốc tương đối `v_rel = v_blade - v_target` (tính cả chuyển động cơ thể và quay kiếm). Dùng angular wrap đúng, clamp tốc độ/gia tốc, cố định chiều dài xương. Ưu tiên adaptive filter (ví dụ One Euro) và đánh giá spring-damper nếu cần, tránh tích lũy smoothing gây input lag.

Kiểm tra swept blade/capsule hoặc CCD tương đương trên toàn đoạn kiếm, không chỉ tip; có thể dùng substep nếu phù hợp và được kiểm chứng. Xử lý blade–blade, blade–body, kick–body; thứ tự contact, contact cache và attack ID. Không damage lặp cùng mục tiêu trong cùng strike; giữ tiếp xúc tĩnh không gây damage định kỳ. Reset vận tốc/lịch sử khi tracking reacquire, teleport/reset round.

Mô hình sát thương thử nghiệm:
`D = clamp(D_base × M_speed × M_angle × M_zone × M_stamina, 0, D_max)`.

Các hệ số là ứng viên tuning. Xác định ngưỡng vận tốc, commitment, vùng chạm, hệ số bounded; không lấy raw landmark velocity làm damage. M_angle cần được định nghĩa theo loại đòn và hướng tiếp xúc; không áp công thức sin cho mọi đòn. Chống jitter, spam, frame-rate dependence và damage tăng vô hạn.

### 2.6 Camera & ergonomics

Tách Physical Hand Space (tracking thật) và Virtual Hand Space (hiển thị trên game). Cho phép tay ở thấp, cẳng tay/khuỷu có điểm tựa, giảm biên độ di chuyển; tay ảo hoặc landmark overlay vẫn ở phía trên sân đấu. Hình camera có thể crop/scale/offset hoặc dùng bàn tay ảo; không tuyên bố crop khôi phục dữ liệu bị che. Thử nghiệm camera laptop cố định trước, sau đó camera ngoài/góc thấp nếu landmark không đủ nhìn thấy. Không bắt buộc thay đổi phần cứng.

Calibration: neutral pose, range, finger flexion, sensitivity từng tay/ngón, dead zone, recenter, mirror/handedness. Xử lý tay rời khung, tracking confidence thấp, ngón che khuất, đổi tư thế, nhận diện nhầm tay. Trong mất tracking: không phát sinh attack/kick/jump/damage mới do dữ liệu lỗi; chuyển input về trạng thái an toàn có kiểm soát, đánh giá pause khi mất kéo dài. Khi reacquire: reset velocity, rearm gesture và blend hợp lý, không nhảy pose đột ngột. Luật pause/resume trận cần đặc tả.

### 2.7 Resources, AI & game feel

- HP giữ luật chiến thắng. Stamina triển khai trước balance: chạy, đá, nhảy, đòn mạnh, đỡ; hồi phục có điều kiện. Chỉ thêm balance nếu playtest chứng minh tạo chiều sâu thay vì trùng stamina.
- AI dùng cùng joint limits, collision, recovery, tài nguyên. Chỉ quan sát combat state/pose đã biểu hiện, không đọc raw hand input hoặc biết trước đòn. Độ khó dựa trên reaction delay, lỗi chọn guard, giữ khoảng cách, nhử/feint, phản công, quản lý stamina và thích nghi có giới hạn; không chủ yếu tăng HP/damage.
- HUD rõ guard/HP/stamina nếu áp dụng, feedback block/parry/hit/kick, trail kiếm phù hợp vận tốc, dây rối, âm thanh, hướng dẫn calibration và tutorial. Replay/debug overlay phục vụ kiểm thử, không bắt buộc phát hành ngay.
- Blade bind, balance, sweet spot, wall pressure, fighting styles là mở rộng có điều kiện. Disarm, slow motion, replay hoàn chỉnh hoãn đến khi core đã đạt gate.

## 3. Proposed architecture boundaries

Tên module dưới đây là trách nhiệm logic, chưa phải file đã tạo. [Kế hoạch refactor](IMPLEMENTATION_AND_TEST_PLAN.md) đã map sang `src/main.ts`, `src/handTracker.ts`, `src/fighter.ts`, `src/types.ts`, `src/arena.ts` và `src/audio.ts`; tránh tạo module mới nếu code hiện có đáp ứng.

| Boundary | Input → Output | Trách nhiệm |
|---|---|---|
| Input adapters | Webcam / keyboard / mouse → timestamped intent | Chuẩn hóa nguồn input, source switching |
| Hand tracking & calibration | Landmark → canonical features | Confidence, handedness, local frame, neutral/range |
| Gesture detector | Features → discrete events | Kick/jump/rearm, chống false trigger |
| Joint controller | Right-hand targets → joint state | Limits, smoothing, FK |
| Locomotion | Left-hand intent → body pose/velocity | Footwork, acceleration, ground/air |
| Sword simulation | Body + joint state → blade pose/velocity | Swept geometry, motion history |
| Combat resolver | Contacts + state → outcomes | Damage, block, parry, clash, kick, recovery |
| Opponent AI | Observable combat state → intents | Same rules, reaction timing |
| Presentation | Read-only gameplay state → visuals/audio | HUD, virtual hands, camera preview, feedback |
| Verification | Recorded input/state → test evidence | Replay traces, latency/FPS metrics, fixtures |

Dùng simulation time nhất quán, ưu tiên fixed step nếu engine hiện tại phù hợp; render và tracking có thể khác tần số. Input phải đi qua cùng contract cho người chơi và AI ở tầng intent phù hợp. Không để render quyết định hit/damage.

## 4. Task registry & milestone gates

Dependency là task ID, `—` nghĩa là không có dependency bắt buộc. Chỉ đổi trạng thái dựa trên bằng chứng. Acceptance chi tiết tại mục 5 và test matrix mục 6. Tài liệu thiết kế hoàn thành không tự động cho qua gate cần đo webcam.

| ID | Milestone | Task / deliverable | Depends on | Status |
|---|---|---|---|---|
| KR-000 | M00 | Audit repo, hiện trạng gameplay/input/physics, Git, test tooling; ghi path/symbol thật | — | DONE |
| KR-001 | M00 | Baseline FPS, tracking, latency, hành vi hiện tại; ghi cách đo và thiếu thiết bị | KR-000 | VERIFY_PENDING |
| KR-002 | M00 | Map module, quyết định scope/refactor, plan rollback và test fixtures | KR-000 | DONE |
| KR-010 | M01 | Input contract, state transitions, mirror/handedness, tracking-loss policy | KR-002 | DONE (offline; G01 webcam pending) |
| KR-015 | M01 | Worker inference, safe fallback, render/tracking measurement | KR-010 | VERIFY_PENDING (headless render improves after warmup; tracking varies; two-hand/browser pending) |
| KR-011 | M01 | Camera calibration, local hand space, virtual display, recenter | KR-010 | DEFERRED (owner; implementation rolled back) |
| KR-012 | M01 | Mapping 3 ngón, kiểm thử độc lập feature, joint targets | KR-011 | ON HOLD (dependency deferred) |
| KR-013 | M01 | Thumb kick detector, negative cases, jump/crouch intent | KR-011 | ON HOLD (dependency deferred) |
| KR-014 | M01 | Adaptive filter, confidence, keyboard fallback, tracking recovery | KR-012, KR-013 | TODO |
| KR-020 | M02 | Constrained FK, bone lengths, joint limits, sword pose/velocity | KR-014 | TODO |
| KR-021 | M02 | CCD blade–blade / blade–body, time of impact, contact handling | KR-020 | TODO |
| KR-022 | M02 | Damage model, strike ID, anti-jitter/spam, deterministic test fixtures | KR-021 | TODO |
| KR-030 | M03 | High/mid/low guard and collision-based block | KR-022 | TODO |
| KR-031 | M03 | Parry, weak block, clash, riposte opportunity, recovery | KR-030 | TODO |
| KR-032 | M03 | Kick combat, range, guard break, miss recovery | KR-013, KR-031 | TODO |
| KR-040 | M04 | Continuous movement, acceleration/deceleration, reversal, lunge/backstep | KR-032 | TODO |
| KR-041 | M04 | Jump, crouch, landing, air control, hitbox integration | KR-040 | TODO |
| KR-042 | M04 | Retreat counter, feint, edge pressure and scenario playtests | KR-041 | TODO |
| KR-050 | M05 | Stamina, combat tuning, evaluate balance/sweet spot | KR-042 | TODO |
| KR-051 | M05 | AI 3 difficulties, fair observation, reaction/recovery rules | KR-050 | TODO |
| KR-052 | M05 | Combat balance and regression tests; record deferred mechanics | KR-051 | TODO |
| KR-060 | M06 | HUD, camera preview, virtual strings, effects/audio, tutorial | KR-052 | TODO |
| KR-061 | M06 | Ergonomics playtest, performance and UX regression; release readiness | KR-060 | TODO |

| Gate | Required evidence before proceeding |
|---|---|
| G00 → M01 | Repo audit and baseline report; scope, module map, test plan, unresolved assumptions recorded; webcam-dependent baseline gaps explicitly identified. |
| G01 → M02 | Calibration and input reproducibility; three joints distinguishable; kick positive/negative tests; no unintended action on lost/reacquired tracking; keyboard fallback works. |
| G02 → M03 | Fixed bone lengths within tolerance; plausible joint limits; high-speed contact tests; no duplicate damage; frame-time/jitter tests. |
| G03 → M04 | Three guard scenarios and invalid guard; parry/clash/weak block/kick/riposte manually reproducible; no auto-counter or contradictory hit/block. |
| G04 → M05 | Retreat-counter, reversal, jump/crouch, edge and whiff recovery scenarios reproducible; no movement exploit. |
| G05 → M06 | AI fairness, difficulty behavior, stamina and combat regression; decisions about balance/extensions documented. |
| G06 → Release candidate | Whole-match regression, performance and real-webcam ergonomics evidence; critical bugs resolved; remaining limitations declared. |

**G00 review 2026-12-11:** PASS cho thiết kế/triển khai offline M01 dựa trên audit, keyboard/headless baseline, [fixture 4/4 PASS](KR-002_FIXTURES.md), scope/rollback và khoảng trống webcam đã ghi rõ. KR-001 giữ `VERIFY_PENDING`; G00 không xác nhận tracking, latency hay công thái học thật. G01 không được PASS nếu thiếu thử webcam ba ngón/đá/mất tay. Xem D009.

## 5. Acceptance & measurement protocol

Targets below are **proposed**, not measured. Audit establishes device/browser, camera FPS/resolution, dataset/fixtures, sample sizes, test method and thresholds before judging success. Any threshold revision needs Decision Log entry. Do not silently lower targets after failure.

| Metric | Initial target | Evidence / method |
|---|---|---|
| Render | 60 FPS on agreed reference device | Frame time trace; report median/p95, device and test scenario |
| Hand tracking | ≥24 FPS | Timestamped inference outputs, not render count |
| End-to-end latency | <100 ms target | Physical input → visible response measurement; if instrumented proxy only, label it separately; report distribution |
| Kick true positive | ≥95% | Labeled intentional kick attempts; report N and true positives |
| Kick false activation | <2% | Labeled non-kick trials (movement, flexing, tracking loss), report N and false activations; additionally report false kicks/minute when possible |
| Joint isolation | Repeatable intended joint movement | Per-finger trials, measure target vs unintended joint movement; numeric tolerance to set at M01 |
| Sword control | Three intentional repeatable strikes and guards | Each direction repeated; record per-direction success and failures, webcam playtest required |
| Bone length | No meaningful unintended deformation | Numeric tolerance agreed at M02; automated invariants |
| Duplicate damage | 0 per target per strike | Scripted multi-frame contact and collision regression |
| Tunneling | 0 misses for defined fixtures | High-speed swept collision tests, across variable frame intervals |
| Ergonomics | 15–20 min session in supported-arm posture | Compare fatigue rating before/after and baseline vs new mapping; document sample size and tracking issues |

Manual webcam evidence cannot be fabricated by an agent with no camera access. Mark VERIFY_PENDING and supply reproducible instructions for owner. Unit/integration tests and synthetic traces are still required where feasible. Exact test commands and fixtures must come from the repository audit.

## 6. Test matrix (minimum)

| Case ID | Scenario | Expected outcome |
|---|---|---|
| T01 | Neutral hold, jitter | Stable body/guard; no spontaneous attack/kick |
| T02 | Move only one right-hand finger | Intended joint responds; measured coupling bounded by agreed tolerance |
| T03 | Multiple fingers flex, hand rotate/scale | Valid skeleton, no stretching or discontinuity |
| T04 | Thumb kick vs entire palm horizontal motion | Valid kick fires once; palm translation alone never fires |
| T05 | Held/repeated thumb, cooldown, rearm | No duplicate; new valid gesture after rearm works |
| T06 | One/both hands lost, occlusion, mirror/hand swap, reacquire | Safe behavior, no spurious hit/kick/jump; recovery works |
| T07 | Recenter/change posture | No unintended action; calibration consistent |
| T08 | Fast sword motion between frames | Swept collision detects intended contact |
| T09 | Sustained contact, micro-jitter, spam | No duplicate damage; no stationary damage exploit |
| T10 | High/mid/low guard and wrong guard | Actual intercept resolves; incorrect/no intercept does not auto-block |
| T11 | Parry timing, weak block, simultaneous attacks, clash | Consistent outcome and ordering; no contradictory hit |
| T12 | Kick in/out of range, guard break and whiff | Correct range, interruption, cooldown/recovery |
| T13 | Retreat → enemy whiff → advance → counter | Opportunity exists; no automatic success or damage bonus |
| T14 | Jump/crouch, air attack, landing | Correct hitbox, limits, recovery; no invulnerability exploit |
| T15 | Feint, direction reversal, boundary/facing swap | No cancellation exploit, out-of-bounds or control flip bug |
| T16 | Stamina empty during attack/guard | Defined behavior, no negative resource/invalid state |
| T17 | Variable FPS, long frame, round reset | Consistent outcome within agreed tolerance; velocity history safe |
| T18 | Switch webcam to keyboard/mouse and back | No stale input; same combat rules; controls usable |
| T19 | AI at all difficulty levels | Same rules and no raw input access; reaction behavior verifiable |
| T20 | Round timeout, win two rounds, restart | Existing match rules preserved; define timeout tie handling from audit |
| T21 | 15–20 min real webcam playtest | Fatigue, usability, accuracy and false activation measured |

## 7. Decision register

| ID | Decision | Status | Rationale / revisit trigger |
|---|---|---|---|
| D001 | 3-finger mapping thumb–shoulder/index–elbow/middle–wrist | OWNER REQUIREMENT | Preserve mapping; validate feature independence. |
| D002 | Left thumb flex + relative horizontal velocity for kick | OWNER REQUIREMENT | Avoid whole-hand fist; verify false positives. |
| D003 | High/mid/low guard, geometric collision | OWNER REQUIREMENT (3 directions); PROPOSED (resolver) | Must provide distinct tactical options; validate in M03. |
| D004 | Separate physical/virtual hand space | DEFERRED BY OWNER 2026-12-11 | KR-011 code reverted; retain design and archived implementation for later review. |
| D005 | Constrained FK + adaptive filtering + swept collision | PROPOSED | Smooth continuous motion; select exact method after audit. |
| D006 | Stamina first; balance and advanced features conditional | PROPOSED | Avoid scope creep and redundant resource systems. |
| D007 | AI observes combat state, not raw input | PROPOSED | Fairness, feints, same rules. |
| D008 | Initial KPI thresholds and milestone gates | PROPOSED | Validate against baseline; record amendments explicitly. |
| D009 | G00 cho phép M01 offline khi baseline webcam gaps đã ghi; KR-001 còn VERIFY_PENDING và G01 giữ webcam gate | VERIFIED PROCESS DECISION | Đúng câu chữ G00: audit/baseline report + gaps; tránh biến build/headless thành camera acceptance. |
| D010 | Role thân/kiếm khởi tạo theo vị trí sau mirror; handedness score cao chỉ giữ identity, ambiguous thì trung tính/pause | PROVISIONAL / OFFLINE TESTED | Tránh giả định nhãn MediaPipe là vai trò giải phẫu; mở lại nếu webcam crossing/occlusion cho thấy swap hoặc pause giả. |
| D011 | Fallback KR-011 và hoãn triển khai | OWNER REQUEST 2026-12-11 | Restore pre-KR011 source/UI, archive KR-011 version; KR-012/KR-013 cannot proceed under current dependencies. |
| D012 | Thử inference trong classic worker, giữ fallback main thread | PROVISIONAL / HEADLESS TESTED | Module worker lỗi `ModuleFactory not set` với thư viện hiện cài; classic worker chạy được. G01 vẫn cần người chơi/browser hiển thị. |

New decision template: ID/date, problem, options, chosen approach, rationale/trade-offs, owner approval if changing requirement, impact on tasks/tests, superseded decision if any. Never delete previous entries.

## 8. Risks & unresolved questions

| Risk / unknown | Impact | Mitigation / owner |
|---|---|---|
| Webcam và thiết bị đích chưa được đo trong lượt audit | Không có baseline tracking/latency/ergonomics thực | KR-001: đo theo protocol, ghi browser/device/N; không thay bằng build hoặc ảnh. |
| Finger coupling and occlusion | Three-joint mapping may be hard to master | KR-012: feature isolation and real-user trials before combat integration. |
| Camera cannot see low hands | Tracking degradation | KR-011: supported-arm posture, framing, alternate camera angle if necessary. |
| Tracking noise vs filtering latency | Lag or unintended attacks | KR-014/KR-020: compare filters with traces and measurement. |
| Continuous collision cost | FPS regression | KR-021: profile, compare swept/substep implementations. |
| Unclear hit/block ordering | Unfair outcomes | KR-021/KR-030: contact timing, deterministic fixtures. |
| Recovery vs responsive input | Game feels restrictive or spammy | KR-031/KR-042: constrain combat effects rather than arbitrarily lock all control. |
| Desktop/touch/browser/device assumptions | Compatibility unknown | KR-000/KR-001: establish supported environment. |
| User fatigue / inaccessible camera for testing | Cannot validate usability by unit tests alone | Owner real-webcam playtest, VERIFY_PENDING until evidence exists. |

## 9. Current state & session handoff

- **Completed:** KR-000 audit, KR-002 fixture baseline và KR-010 contract/tracking-loss logic offline. Owner request, GDD, mapping, state/pipeline, combat matrix, architecture, test plan và snapshots nằm trong `docs/combat-redesign/`. Chưa đổi sát thương/AI core.
- **In progress:** không có gameplay task đang chạy.
- **VERIFY_PENDING:** KR-001 có số liệu keyboard/headless camera nhưng thiếu browser hiển thị, latency/ergonomics và phiên điều khiển hai tay. KR-015 worker có hai mẫu sau warmup đạt render/tracking target trong headless, nhưng cold start chậm và chưa có hai tay. KR-010 live mirror/crossing/pause UI chưa nghiệm thu; G01 chưa PASS.
- **Deferred:** KR-011 đã fallback theo yêu cầu owner; KR-012/KR-013 tạm giữ vì phụ thuộc KR-011. Bản KR-011 được lưu riêng trong baseline để xem lại, không hoạt động trong source hiện tại.
- **Next task:** Thử KR-015/KR-001 trong browser hiển thị với hai tay theo [protocol](KR-001_BASELINE.md); kiểm tra cold start, độ trễ và mỏi. Chỉ mở lại KR-011 khi owner yêu cầu.
- **Changed files:** lượt KR-010 thêm `src/inputContract.ts`, tích hợp `src/handTracker.ts`, `src/main.ts`, trạng thái UI trong `index.html`, `src/style.css`, fixture/test và `npm test`; snapshot trước KR-010 đã lưu.
- **Tests:** `npm test` PASS 12/12 (bao gồm build); `node scripts/keyboard-baseline.mjs` PASS desktop/mobile; `git diff --check` PASS; webcam/playtest/latency NOT RUN.
- **Last verified commit:** `457a4e3`, working tree có thay đổi chưa commit. SHA-256 baseline ZIP ở [baseline/README.md](baseline/README.md).

### Handoff template (append per session)

```text
Session/date/agent:
Task IDs:
Goal and scope:
Starting Git commit/status:
Actual changed files/symbols:
Implementation summary:
Tests run (command, result, evidence):
Tests NOT RUN and why:
Acceptance criteria met/not met:
Task status / gate status:
Decisions and assumptions:
Risks/blockers:
Rollback instructions:
Next exact action + task ID:
```

## 10. Verification log

| Date | Task | Test/command | Result | Evidence / notes |
|---|---|---|---|---|
| 2026-12-11 | KR-000 | `npm run build` | PASS | TypeScript biên dịch trên working tree hiện tại; không chứng minh webcam/gameplay. |
| 2026-12-11 | KR-000 | `git diff --check` | PASS | Kiểm tra whitespace trong thay đổi tracked. |
| 2026-12-11 | KR-000 | `tar -tf docs/combat-redesign/baseline/source-pre-combat-2026-12-11.zip` | PASS | Đủ source, HTML, package/lock, config, README; SHA-256 ghi trong baseline README. |
| 2026-12-11 | KR-001 | Webcam, tracking FPS, end-to-end latency, fatigue playtest | NOT RUN | Không có phiên thiết bị/người chơi trong lượt tài liệu. |
| 2026-12-11 | KR-001 | `npm run build` | PASS | Chẩn đoán TypeScript biên dịch; không thay gameplay core. |
| 2026-12-11 | KR-001 | `node scripts/keyboard-baseline.mjs` | PASS | Headless Chrome 158, keyboard only: 390×844 60 FPS/p95 16.8 ms; 1440×900 60 FPS/p95 16.7 ms; track/inference `--`; không tràn ngang. Chi tiết trong KR-001_BASELINE.md. |
| 2026-12-11 | KR-001 | `git diff --check` | PASS | Không có whitespace error trong file tracked. |
| 2026-12-11 | KR-001 | Real webcam/tracking FPS/physical latency/fatigue | NOT RUN | Cần phiên thiết bị/người chơi; không suy từ headless. |
| 2026-12-11 | KR-002 | `npm run test:baseline` | PASS | Build + node:test, 4/4: movement/boundary, crouch, jump/landing, blade length/reset. |
| 2026-12-11 | KR-002 | `git diff --check` | PASS | Không có whitespace error trong file tracked. |
| 2026-12-11 | KR-002 | Webcam, main combat resolver, AI | NOT RUN | Fixture bước này chỉ khóa invariant fighter nền; coverage sẽ mở rộng M01/M02. |
| 2026-12-11 | KR-010 | `npm test` | PASS | 12/12, gồm input contract, role/mirror/handedness synthetic, invalid landmark, lost/reacquire/source switch và fighter baseline. |
| 2026-12-11 | KR-010 | `node scripts/keyboard-baseline.mjs` | PASS | Headless Chrome 158 keyboard: 390×844 60 FPS/p95 16.8 ms; 1440×900 60 FPS/p95 16.7 ms; no overflow. |
| 2026-12-11 | KR-010 | Real webcam mirror/crossing/tracking pause and physical latency | NOT RUN | Synthetic fixtures không phải webcam acceptance; G01 pending. |
| 2026-12-11 | KR-011 rollback | Compare four restored files to pre-KR011 ZIP SHA-256 | PASS | `index.html`, `src/handTracker.ts`, `src/main.ts`, `src/style.css` khớp byte; 2 file chỉ thuộc KR-011 đã gỡ. |
| 2026-12-11 | KR-011 rollback | `npm test` | PASS | 12/12, gồm build; trở về bộ test trước KR-011. |
| 2026-12-11 | KR-011 rollback | `node scripts/keyboard-baseline.mjs` | PASS | Headless keyboard 390×844 và 1440×900, không tràn ngang, 60/59 FPS; không phải webcam acceptance. |
| 2026-12-11 | KR-011 rollback | Real webcam / ergonomics | NOT RUN | Chưa có phiên webcam/người chơi; G01 pending. |
| 2026-12-11 | KR-001 follow-up | `node scripts/webcam-baseline.mjs` with real camera, headless GPU enabled | PARTIAL / BELOW TARGET | 640×360@30 stream; render 14–19 fps, track 13.8–19.5 fps, inference call 44.7–84.8 ms across 3 rolling samples; one earlier camera-open failure. See KR-001_BASELINE.md. |
| 2026-12-11 | KR-001 follow-up | Visible browser, two-hand control, physical latency, fatigue | NOT RUN | Headless metadata cannot validate gameplay/ergonomics; KR-001 VERIFY_PENDING, G01 PENDING. |
| 2026-12-11 | KR-015 | `npm test` | PASS | 13/13 gồm worker result/stale reset và test trước đó. |
| 2026-12-11 | KR-015 | Real camera via Chrome headless worker | PARTIAL PASS | Sau cold start, hai mẫu cuối render 57/60 fps, tracking 27.1/27.2 fps; lượt lặp lại render 60 fps, tracking 29.4/23.4 fps. Không thấy tay, không phải gameplay acceptance. |
| 2026-12-11 | KR-015 | Visible browser, two-hand control and cold-start UX | NOT RUN | Cần người thử; G01 PENDING. |

## 11. Change log

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-12-11 | Initial harness: product requirements, proposed design, task graph, gates, test matrix, decision register, handoff protocol. |
| 0.2.0 | 2026-12-11 | Chuyển vào docs chung; kiểm tra repository; lưu snapshot; bổ sung audit/GDD/test plan; cập nhật task/gate/verification/handoff theo bằng chứng. |
| 0.2.1 | 2026-12-11 | KR-001: thêm chẩn đoán render/inference không lưu dữ liệu hình ảnh, script baseline keyboard/headless và protocol đo webcam; task VERIFY_PENDING. |
| 0.2.2 | 2026-12-11 | KR-002: thêm fixture timestamped và node:test baseline 4/4; snapshot pre-KR002; G00 offline PASS theo D009, webcam vẫn pending. |
| 0.2.3 | 2026-12-11 | KR-010: input contract, role continuity, tracking gate/pause/reacquire, fallback reset; 12/12 offline tests; snapshot pre-KR010; G01 webcam pending. |
| 0.2.4 | 2026-12-11 | KR-011 từng được triển khai offline: neutral/range calibration, physical/virtual hand mapping, recenter, sensitivity, 15/15 tests; snapshot pre-KR011. Lịch sử, đã rollback ở 0.2.5. |
| 0.2.5 | 2026-12-11 | Theo yêu cầu owner: fallback source/UI về trước KR-011, lưu bản triển khai KR-011 riêng, đánh dấu KR-011 DEFERRED và KR-012/KR-013 ON HOLD; G01 vẫn pending. |
| 0.2.6 | 2026-12-11 | KR-001 follow-up: reproducible non-recording real-webcam metadata script; headless tracking/render below proposed targets; visible browser/two-hand evidence pending. |
| 0.2.7 | 2026-12-11 | KR-015 classic worker inference, safe main-thread fallback, stale generation guard; headless warm samples pass, cold start and two-hand browser validation pending. |

## 12. Definition of Done

A task is DONE only when implementation matches owner requirements and its scoped acceptance criteria, relevant tests actually pass, regressions are checked, evidence is recorded, and the next agent can resume. A milestone is DONE only when every required task and gate is satisfied; deferred optional features are explicit. A release candidate requires real-webcam validation, whole-match regression and transparent known limitations. This document must reflect actual state at all times, not just planned state.

## 13. Handoff — 2026-12-11

```text
Session/date/agent: 2026-12-11 / Codex
Task IDs: KR-000 DONE; KR-001 VERIFY_PENDING; KR-002 VERIFY_PENDING
Goal and scope: Prepare owner-requested redesign documentation, audit code, establish harness and pre-gameplay rollback; no gameplay code change.
Starting Git commit/status: 457a4e3; existing modified index.html, src/main.ts, src/style.css, src/handTracker.ts; untracked .cursor/, .mcp.json, root harness, backups/.
Actual changed files/symbols: docs/combat-redesign/* and root harness pointer only; no src symbol changed this session.
Implementation summary: Source request preserved; current code audited; GDD/control map/FSM/physics/combat matrix/ergonomics/edge cases and test/refactor plan written; source snapshot ZIP created.
Tests run (command, result, evidence): npm run build PASS; git diff --check PASS; tar -tf snapshot PASS; ZIP SHA-256 in baseline/README.md.
Tests NOT RUN and why: Real webcam, tracking FPS, end-to-end latency, finger isolation, fatigue playtest; no device/user session in this documentation turn.
Acceptance criteria met/not met: 13 pre-code outputs documented; no gameplay milestone accepted. KR-001 lacks measured baseline; KR-002 lacks executable fixtures; G00 PENDING.
Task status / gate status: M00 documentation ready; G00 PENDING. Do not promote build or documentation to webcam acceptance.
Decisions and assumptions: Owner 3-finger/kick/three-guard mapping preserved; numeric values remain PROPOSED; no new dependency chosen.
Risks/blockers: Camera may not see supported low-hand posture; finger coupling and occlusion unmeasured; loss-of-tracking policy requires real validation.
Rollback instructions: See baseline/README.md; ZIP captures source before gameplay redesign, including existing popup/layout working-tree changes.
Next exact action + task ID: KR-001 measure or explicitly collect device/browser/camera baseline, then KR-002 create reproducible fixtures; re-evaluate G00 before KR-010.
```

### Handoff KR-001 — 2026-12-11

```text
Session/date/agent: 2026-12-11 / Codex
Task IDs: KR-001 VERIFY_PENDING
Goal and scope: Establish measured baseline and non-recording diagnostics before gameplay refactor.
Starting Git commit/status: 457a4e3; popup/layout source already modified and uncommitted; source snapshot available.
Actual changed files/symbols: src/handTracker.ts getDiagnostics/inference counters; src/main.ts render rolling metrics; index.html/style.css tuning metrics; scripts/keyboard-baseline.mjs; KR-001_BASELINE.md; this harness.
Implementation summary: In-memory timing/counts only. No video/landmark persistence, no gameplay rule changes.
Tests run (command, result, evidence): npm run build PASS; node scripts/keyboard-baseline.mjs PASS, Headless Chrome 158 keyboard 390x844 and 1440x900 with 60 FPS, p95 16.8/16.7 ms, tracking --; git diff --check PASS.
Tests NOT RUN and why: Real webcam, actual tracking FPS, physical input-to-visible latency, 15-20 min fatigue; no webcam/user session.
Acceptance criteria met/not met: Keyboard/headless and diagnostic display pass; real-camera baseline incomplete.
Task status / gate status: KR-001 VERIFY_PENDING, G00 PENDING; no core combat refactor started.
Decisions and assumptions: Inference duration is call timing only, never end-to-end latency. Headless FPS is not device acceptance.
Risks/blockers: Supported low-hand camera framing and finger visibility remain unmeasured.
Rollback instructions: docs/combat-redesign/baseline/README.md; source ZIP predates KR-001.
Next exact action + task ID: KR-001 real webcam measurements per KR-001_BASELINE.md; then KR-002 executable fixtures and G00 review.
```

### Handoff KR-002 — 2026-12-11

```text
Session/date/agent: 2026-12-11 / Codex
Task IDs: KR-002 DONE; KR-001 VERIFY_PENDING; KR-010 TODO
Goal and scope: Create executable baseline fixtures for core fighter invariants without changing gameplay source.
Starting Git commit/status: 457a4e3; popup/layout and KR-001 diagnostics were uncommitted. Pre-KR002 snapshot SHA-256 in KR-002_FIXTURES.md.
Actual changed files/symbols: tests/fixtures/legacy-controls.json, tests/legacy-fighter.test.mjs, package.json test:baseline, KR-002 docs/harness; no src files changed this turn.
Implementation summary: Timestamped, deterministic 60 Hz cases for walk, boundary, crouch/release and jump; assertions include sword length and reset.
Tests run (command, result, evidence): npm run test:baseline PASS 4/4 including npm run build; git diff --check PASS. See KR-002_FIXTURES.md.
Tests NOT RUN and why: Webcam and full main combat/AI; fixtures deliberately limited to current PuppetDuelist invariants.
Acceptance criteria met/not met: All KR-002 criteria met. G00 offline PASS by D009; KR-001 real-camera acceptance remains pending and G01 needs webcam.
Task status / gate status: KR-002 DONE; G00 offline PASS; G01 NOT STARTED.
Decisions and assumptions: Tests preserve general fighter invariants, not legacy damage/cooldown or gesture rules.
Risks/blockers: main resolver remains DOM-coupled; future extraction requires separate M02 task/tests.
Rollback instructions: docs/combat-redesign/KR-002_FIXTURES.md; pre-KR002 ZIP restores code state before this test harness.
Next exact action + task ID: KR-010 input contract and tracking-loss policy with pure fixtures; measure KR-001 webcam when available.
```

### Handoff KR-010 — 2026-12-11

```text
Session/date/agent: 2026-12-11 / Codex
Task IDs: KR-010 DONE offline; KR-001 VERIFY_PENDING; KR-011 TODO
Goal and scope: Shared timestamped input contract, safe hand role assignment, tracking loss pause/reacquire; preserve legacy combat and keyboard fallback.
Starting Git commit/status: 457a4e3 with prior uncommitted popup/layout/KR-001/KR-002; pre-KR010 ZIP SHA-256 in KR-010_INPUT_AND_TRACKING.md.
Actual changed files/symbols: src/inputContract.ts new; src/handTracker.ts role assignment/observation; src/main.ts tracking gate/input adapters; index.html/style.css tracking pause; tests/input-contract.test.mjs and fixture; package.json npm test; KR-010 docs/harness.
Implementation summary: Camera begins paused until stable two-hand observations; one/both loss pauses timer/AI/combat after grace; reacquire needs 8 inference frames and 0.8 s, with 0.3 s combat grace. Handedness labels are identity hints, not anatomical role selection.
Tests run (command, result, evidence): npm test PASS 12/12 including build; node scripts/keyboard-baseline.mjs PASS desktop/mobile Headless Chrome; git diff --check PASS. See KR-010_INPUT_AND_TRACKING.md.
Tests NOT RUN and why: Real webcam role crossing/mirror/pause/reacquire, true latency and fatigue; no device/user session.
Acceptance criteria met/not met: Offline contract/state/pause/fallback criteria met; G01 webcam gate still pending.
Task status / gate status: KR-010 DONE for offline scope; G01 PENDING.
Decisions and assumptions: D010 provisional role semantics; thresholds 0.6/0.25/0.8/0.3 s from proposed GDD, not tuned with real users.
Risks/blockers: MediaPipe handedness stability, occlusion and pause false positives unknown until live webcam; open KR-010 again if failures occur.
Rollback instructions: docs/combat-redesign/baseline/source-pre-kr010-2026-12-11.zip; extraction overwrites newer source, preserve current work first.
Next exact action + task ID: KR-011 calibration/physical-to-virtual hand mapping with synthetic fixtures; KR-001 webcam baseline when available.
```

### Handoff KR-011 — 2026-12-11

```text
Task IDs: KR-011 DONE offline; KR-001 VERIFY_PENDING; KR-012 TODO.
Goal/scope: Neutral/range calibration, physical-to-virtual palm mapping, recenter and visible guidance; no finger/combat rule change.
Starting state: 457a4e3 plus prior uncommitted popup/layout/KR-001/KR-002/KR-010; pre-KR011 ZIP SHA-256 in KR-011_CALIBRATION.md.
Changed files: src/handCalibration.ts, src/handTracker.ts, src/main.ts, index.html, src/style.css, tests/hand-calibration.test.mjs, KR-011_CALIBRATION.md and harness.
Implementation: 1.5 s stable two-hand neutral median, 2 s comfortable range capture, per-hand local transform to virtual control rings, sensitivity/recenter; gameplay paused through calibration and reacquire.
Tests: npm test PASS 15/15; headless keyboard smoke PASS at 390x844 and 1440x900; git diff --check PASS; ZIP hash/list PASS.
NOT RUN: Real webcam framing, tracking calibration, recenter and 15-20 min fatigue. G01 remains PENDING.
Risks: Low hand placement may be outside camera; range/sensitivity thresholds are provisional. No landmark or video persistence.
Rollback: baseline/source-pre-kr011-2026-12-11.zip; preserve later changes before extraction.
Next exact action: KR-012 finger features/joint targets with fixtures; perform KR-001 webcam baseline when device available.
```

### Handoff fallback KR-011 — 2026-12-11

```text
Owner direction: fallback KR-011 and defer implementation.
Source action: restored index.html, src/handTracker.ts, src/main.ts, src/style.css from verified pre-KR011 ZIP; removed KR-011-only module and test.
Historical KR-011 code archived in baseline/source-kr011-deferred-2026-12-11.zip; pre-KR011 snapshot retained.
Verification: SHA-256 contents match for all four restored files; npm test PASS 12/12; headless keyboard smoke PASS at mobile/desktop; git diff --check PASS. Real webcam NOT RUN.
Task status: KR-011 DEFERRED; KR-012/KR-013 ON HOLD by dependency; KR-010 remains DONE offline; G01 remains PENDING.
Next action: KR-001 real webcam baseline when available, or revisit KR-011 only after owner direction.
```

### Handoff KR-001 headless webcam — 2026-12-11

```text
Task ID: KR-001 VERIFY_PENDING; KR-011 DEFERRED; KR-012/KR-013 ON HOLD.
Goal/scope: Collect actual camera stream metadata and existing diagnostic counters without saving image/video/landmarks. No gameplay source change.
Changed files: scripts/webcam-baseline.mjs, KR-001_BASELINE.md and this harness.
Result: Integrated Camera recognized by Windows; 640x360@30 stream opened. Headless no-disable-gpu samples: render 14/16/19 fps, track 13.8/16.2/19.5 fps, inference calls 44.7-84.8 ms; below proposed targets. CPU-only run much slower. One transient camera-open failure.
NOT RUN: Visible browser with user, two-hand actions, physical input-to-visible latency, fatigue. No G01 acceptance.
Risk: Synchronous MediaPipe inference on main thread may block render; inference bottleneck requires profiling in target browser/device.
Rollback: Remove only scripts/webcam-baseline.mjs and this follow-up documentation if withdrawing this diagnostic; KR-011 rollback remains intact.
Next: KR-001 visible-browser/two-hand baseline and performance investigation; preserve KR-011 deferred status.
```

### Handoff KR-015 worker — 2026-12-11

```text
Task ID: KR-015 VERIFY_PENDING; KR-001 VERIFY_PENDING; KR-011 DEFERRED; G01 PENDING.
Goal: Move synchronous MediaPipe inference off the render thread without changing input mapping or combat rules.
Changed: src/handLandmarker.worker.mjs, src/handTracker.ts, src/main.ts diagnostics, scripts/webcam-baseline.mjs, tests/input-contract.test.mjs, KR-015_WORKER_PERFORMANCE.md and harness/baseline docs.
Fallback: baseline/source-pre-kr001-worker-2026-12-11.zip SHA-256 CB772D59465E9E612D534417C6ECC39395ACAB070011BE591CF03FD55CBECD2E.
Tests: npm test PASS 13/13; keyboard headless PASS; real camera headless worker final warm samples render 57/60 fps and tracking 27.1/27.2 fps; git diff --check PASS.
NOT RUN: Two-hand actions, visible browser, physical latency and 15-20 minute fatigue. Cold start initially 0 tracking and slow render.
Decision: Keep worker as current default trial with main-thread fallback; reopen if real browser/user trial fails.
Next: KR-015/KR-001 visible browser two-hand and cold-start validation; KR-011 remains deferred.
```
