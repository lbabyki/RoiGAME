# M01 design draft — Combat system Kiếm Rối

Trạng thái: **PROPOSED**, 2026-12-11. Nguồn yêu cầu: [OWNER_REQUEST.md](OWNER_REQUEST.md). Các nhận định về code nằm trong [audit](CURRENT_SYSTEM_AUDIT.md). Thiết kế này chưa được kiểm chứng bằng webcam hoặc playtest; các ngưỡng ở cuối là giá trị khởi đầu để thử, không phải cân bằng đã chốt.

## 1. Vòng lặp chiến đấu

Người chơi chủ động tạo thế kiếm qua khớp tay, chọn khoảng cách bằng chân và quyết định khi nào cam kết một nhát đánh. Một đòn tốt cần có quỹ đạo, vận tốc tiếp xúc và góc phù hợp; đối thủ có thể tránh bằng khoảng cách hoặc đỡ bằng lưỡi kiếm đặt đúng chỗ. Chặn/gạt tạo khoảng trống để tự phản công, không tự phát chiêu. Giữ luật 60 giây/hiệp, thắng 2 hiệp và mỹ thuật rối dây.

Thứ tự core: input đáng tin → khớp liên tục → vận tốc kiếm → collision theo thời gian → kết quả phòng thủ/sát thương. Lunge, feint, stamina và AI nâng cao chỉ thêm khi core cho người chơi đọc được nguyên nhân thắng/thua.

## 2. Mapping điều khiển

| Nguồn | Thao tác | Đầu ra dự kiến | Điều kiện/rearm |
|---|---|---|---|
| Tay trái webcam | Lòng bàn tay gần neutral | Đứng/giảm tốc | Dead zone có hysteresis; neutral được hiệu chỉnh |
| Tay trái webcam | Lệch ngang ít / nhiều | Đi / chạy | Vận tốc mục tiêu liên tục, acceleration/deceleration, giới hạn vận tốc |
| Tay trái webcam | Hất lên nhanh | Nhảy | Sườn vận tốc dương theo trục lên, phải chạm đất và quay về vùng rearm |
| Tay trái webcam | Giữ thấp | Cúi | Giữ có hysteresis; không cần duy trì tay quá thấp |
| Ngón cái tay trái | Gập nhanh kèm dịch ngang **so với lòng bàn tay** | Đá | READY → CANDIDATE → FIRED → COOLDOWN → RELEASE; chuyển động cả tay không đủ |
| Ngón cái tay phải | Độ gập/duỗi và hướng trong hệ tọa độ lòng bàn tay | Góc vai, nâng/hạ cánh tay trên | Giới hạn góc, hiệu chỉnh biên độ riêng |
| Ngón trỏ tay phải | Độ gập/duỗi | Góc khuỷu, thu/duỗi tầm kiếm | Coupling compensation, không nhảy pose khi che khuất |
| Ngón giữa tay phải | Độ gập và hướng đoạn ngón | Góc cổ tay/bàn tay cầm kiếm | Giới hạn góc và vận tốc góc |
| Phối hợp ba ngón + thân | Nâng/thu/vung/chặn/đổi hướng | Quỹ đạo kiếm vật lý | Không classifier chiêu thức; strike state chỉ chặn spam damage |
| Chuột + bàn phím hiện có | A/D/←/→, W/↑, S/↓, Space/J, R, chuột | Di chuyển/nhảy/cúi/đá/đấu lại, hướng kiếm | Giữ fallback khả dụng qua mọi milestone |
| Chuột + bàn phím đề xuất ở M01 | Chuột định hướng cổ tay; Q/E nâng/hạ vai; cuộn chuột co/duỗi khuỷu | Cùng joint contract của webcam | **Chưa chốt UX**; thử độ dễ học và tránh cuộn trang. Không cắt mapping hiện tại trước khi thay thế dùng được |

MediaPipe landmark ứng viên: cổ tay `0`; gốc/ngón cái `1–4`; ngón trỏ `5–8`; ngón giữa `9–12`; cạnh lòng bàn tay `5, 9, 17`. Tạo trục cục bộ từ `0→9` và `5→17`, chuẩn hóa độ dài theo bề ngang lòng bàn tay. Với mỗi ngón đo góc ở hai đốt liên tiếp bằng `atan2(cross, dot)` và độ cong tổng, không chỉ lấy tọa độ đầu ngón. Dùng dấu hướng đã hiệu chỉnh theo mirror/handedness; đánh giá riêng độ tin cậy 2D khi lòng bàn tay xoay nghiêng. Ngón cái đá thuộc **tay trái**, ngón cái vai thuộc **tay phải**.

Không giả định ba ngón di chuyển độc lập hoàn toàn. M01 phải đo tương quan khi gập từng ngón, thử ma trận bù coupling và giới hạn dải hợp lệ. Nếu tracking che khuất ngón, giữ khớp trong thời gian ngắn rồi hòa về thế an toàn; không tạo xung vận tốc từ landmark mới xuất hiện.

## 3. State machine và ưu tiên input

| Máy trạng thái | State/transition chính | Quy tắc ưu tiên |
|---|---|---|
| Tracking mỗi tay | VALID → DEGRADED (landmark thiếu/rung) → LOST; LOST → REACQUIRING → VALID sau chuỗi frame ổn định | LOST không phát hành attack/kick/jump mới. Reacquire reset velocity/history và blend pose |
| Match | WAITING → INTRO → FIGHT → KO → MATCH_OVER; PAUSED_TRACKING trong FIGHT | Khi mất tay bắt buộc quá ngưỡng grace, dừng đồng hồ và AI; resume sau rearm và countdown ngắn |
| Locomotion | IDLE ↔ WALK ↔ RUN; CROUCH, AIRBORNE, LANDING | Knockback/KO áp vật lý; không teleport khi đổi facing |
| Strike | READY → WINDUP → ACTIVE → RECOVERY → READY | ACTIVE có một `strikeId`; một target nhận tối đa một damage/strike. Feint chỉ khi chưa commitment |
| Guard | HIGH/MID/LOW suy ra từ pose + kiếm; không phải bất tử theo vùng | Collision hợp lệ và năng lực phòng thủ mới tạo block |
| Impact | HITSTUN/GUARD_BREAK/STAGGER/KO | KO cao nhất; sau đó impact; chỉ khi không bị ngắt mới có strike/guard hợp lệ |
| Kick | READY → CANDIDATE → FIRED → COOLDOWN → RELEASE → READY | Một xung cho mỗi lần gập; mất tracking trả về trạng thái an toàn |

Pipeline theo thứ tự: timestamped video/mouse → nhận diện và assignment → quality gate → physical hand frame → calibration/normalization → lọc thích ứng → joint/body intent → fixed-step simulation → constrained FK → sword motion → contacts theo thời điểm → resolver → HP/state → render/audio/HUD. Input của AI đi vào cùng joint/body intent contract; AI chỉ được xem pose/state biểu hiện ở frame trước cùng reaction delay.

Giữ render 60 FPS nếu thiết bị đạt, tracking có cadence riêng. Simulation nên dùng fixed step (ứng viên 1/120 s, max substeps và clamp lag) **sau** khi so với baseline hiệu năng. Khi thiếu frame, không nhân vận tốc bằng `1/dt` quá nhỏ; telemetry ghi frame dài và substep bị bỏ.

## 4. Động học và vật lý kiếm

Đặt độ dài xương trên `L_upper`, `L_forearm` cố định. Từ root vai gắn thân và góc `θ_s`, tính `E = S + L_upper·u(θ_s)`. Từ góc khuỷu tương đối `θ_e`, tính `W = E + L_forearm·u(θ_s+θ_e)`. Kiếm bắt đầu tại tay `W`; góc lưỡi `θ_b = θ_s+θ_e+θ_w+offset_grip`. Đầu kiếm `T = W + L_blade·u(θ_b)`. Mỗi góc có min/max, vận tốc và gia tốc góc giới hạn; góc ở một khớp tác động các khớp sau. Pose hiện tại trong `fighter.ts` là baseline kích thước, cần đo cảm giác trước khi đổi chiều dài.

Từ hai pose liên tiếp, lưu vị trí chuôi/mũi, góc và timestamp. Vận tốc tại tỷ lệ `s∈[0,1]` của lưỡi: `v_blade(s) = v_hilt + ω × (s·L_blade·u(θ_b))`; vận tốc tiếp xúc tương đối trừ vận tốc target tại điểm chạm. Sử dụng quỹ đạo quét của capsule lưỡi để tìm **time of impact** sớm nhất với kiếm, thân và cú đá; substep là phương án phụ khi CCD phức tạp/đắt. Reset lịch sử khi round reset, teleport, đổi nguồn hoặc tracking reacquire.

Damage thử nghiệm: `clamp(D_base × M_speed × M_incidence × M_zone × M_stamina, D_min, D_max)`. `M_speed` lấy thành phần vận tốc **hướng vào** mục tiêu, không chỉ độ lớn tốc độ đầu kiếm; `M_incidence` phân biệt chém sượt và chém ăn góc, còn đâm dùng luật hướng dọc kiếm riêng. `M_zone` chỉ xét khi vùng đầu/thân/chân có hit geometry thật. Không có bonus chỉ vì lùi rồi đổi chiều. Tấn công hụt vẫn vào recovery; nhát đỡ thành công có thể mở thời gian phản công nhưng không tự tạo input.

Contact cache gồm `strikeId`, attacker, target, loại contact, thời điểm và điểm dọc lưỡi. Khi hai kiếm chạm trước thân, resolver xét clash/block/parry theo trạng thái và hướng chuyển động rồi chỉ cho blade–body tiếp tục nếu thực sự xuyên phòng thủ. Không cho cùng một nhát vừa hiển thị block hợp lệ vừa gây full damage.

## 5. Ma trận chiến đấu

Mọi ô dưới đây vẫn cần lưỡi kiếm **chặn được quỹ đạo thật** trước contact thân. Vùng guard chỉ mô tả nơi người chơi đang đặt kiếm; chọn đúng vùng nhưng không giao kiếm thì vẫn trúng.

| Đòn đến \ Guard | High | Mid | Low | Không chắn |
|---|---|---|---|---|
| Chém cao | Block/parry nếu góc và timing tốt; weak block nếu leverage kém | Có thể gạt nếu quỹ đạo giao, cửa sổ nhỏ | Thường hở đầu | Hit hoặc né bằng chân |
| Chém ngang thân | Chuyển guard kịp mới chắn | Block/parry thuận lợi | Chuyển guard kịp mới chắn | Hit hoặc backstep |
| Chém thấp | Thường hở chân/thân dưới | Có thể gạt nếu lưỡi thực sự đi xuống | Block/parry thuận lợi | Hit hoặc nhảy đúng lúc |
| Đâm | Xét hướng đâm và lệch mũi kiếm; guard vùng đơn thuần không đủ | Xét parry ngang/thoát tuyến, có thể weak block | Xét tuyến mũi kiếm | Hit hoặc dịch khỏi tuyến |
| Đá | Kiếm không tự động chặn; xét khoảng cách và trạng thái thân | Guard break nếu trúng và đủ điều kiện | Cúi/né có thể tránh tùy hitbox | Đẩy lùi, sát thương thấp |

Outcome ưu tiên tại contact: perfect parry (đúng hướng, chủ động trong cửa sổ thời gian) → block → weak block → clash hai đòn ACTIVE → body hit → miss. Perfect parry tạo recovery ngắn và cơ hội riposte; weak block hao stamina/ổn định thế, có chip damage giới hạn; clash phân giải động lượng tương đối, không luôn đẩy hai bên giống nhau. Guard break mở sơ hở ngắn; kick hụt có recovery. Tất cả có telegraph/âm thanh riêng để người chơi hiểu lý do.

Tương tác chiến thuật chỉ phát triển khi core ổn: lùi né làm đối thủ hụt rồi tự tiến phản công; backstep/lunge đổi khoảng cách nhưng tiêu stamina/để lại recovery; nhảy né thấp nhưng mất ổn định khi đáp; cúi né cao nhưng hở với thấp/đá; feint hủy WINDUP có chi phí và không hủy sau ACTIVE; blade bind chỉ thêm khi contact kéo dài được xử lý ổn định.

## 6. Camera và công thái học

`Physical Hand Space` là landmark camera thực; `Virtual Hand Space` là tư thế và dây rối hiển thị. Lúc bắt đầu, yêu cầu người chơi đặt cẳng tay/khuỷu có điểm tựa, hai tay ở độ cao thoải mái **nhưng vẫn nằm trong khung camera**. Neutral calibration lấy trung vị trong khoảng ngắn khi tracking ổn; range calibration lấy biên độ nhỏ người chơi thấy thoải mái; finger calibration lấy min/max có kiểm tra độ phân biệt. Có sensitivity, dead zone từng tay/ngón và nút recenter có countdown không gây input gameplay. Chuyển đổi physical → virtual có scale/offset riêng, clamp và hiển thị ghost-hand/zone giúp thấy biên.

Camera preview phải cho biết tay nào và ngón nào đang thấy; crop/scale chỉ thay đổi hiển thị, không cứu landmark mà camera không ghi được. Nếu webcam laptop đặt cao không nhìn thấy tay thấp, thử điều chỉnh góc/xa gần và ánh sáng; camera ngoài là lựa chọn, không phải tiền đề mặc định. Không ghi hay lưu video/landmark người chơi trong kiểm thử khi chưa có đồng ý rõ ràng và quy định nội dung/thời gian giữ.

Mất một ngón: giữ giá trị khớp cực ngắn rồi giảm về guard an toàn; mất một tay: dừng các hành động phụ thuộc tay đó và tạm dừng trận sau grace; mất cả hai: tạm dừng nhanh. Khi thấy lại, cần N frame ổn định, reset vận tốc kiếm và gesture detector trước khi resume. Mốc thời gian là ứng viên tuning trong test plan.

## 7. Trường hợp ngoại biên cần xử lý

| Tình huống | Quy tắc an toàn/kiểm chứng |
|---|---|
| Tay chéo nhau/nhầm vai, mirror đổi giữa trận | Assignment dùng continuity + handedness confidence; đổi mirror chỉ khi pause/recenter; không đảo vai trong một frame |
| Nhiều ngón gập, bàn tay xoay/che khuất | Quality gate từng feature; không bịa vận tốc cao từ điểm thiếu; test coupling |
| Đá nhầm khi di chuyển cả tay | Vận tốc ngón tương đối lòng bàn tay và thay đổi góc gập đều phải đạt; negative fixtures |
| Rung kiếm, giữ contact, spam | Strike ID, minimum commitment/recovery, contact cache; input jitter không tự cấp attack |
| Đổi hướng giữa chừng/feint | Cho đổi khi WINDUP, không reset recovery sau ACTIVE/contact |
| Hai đòn cùng lúc, va chạm liên tục | Sắp contact theo TOI, tie-break ổn định; một outcome nhất quán mỗi contact |
| Nhảy/cúi/biên sân | Hit geometry từ pose thực; không invulnerability; clamp biên và knockback hợp lý |
| FPS thấp, tab nền, round reset, đổi webcam/chuột | Clamp/substep, reset motion history, không dùng input stale; pause/rearm khi chuyển nguồn |
| Hết stamina giữa phòng thủ | Weak block/guard break theo rule rõ; không âm stamina, không auto-parry |

## 8. Thông số thử nghiệm ban đầu

| Tham số | Giá trị khởi đầu **PROPOSED** | Cách điều chỉnh |
|---|---:|---|
| Tracking grace một tay / hai tay | 0.6 s / 0.25 s | Giảm pause giả nhưng không để AI đánh người mất tracking |
| Reacquire trước resume | 8 frame tracking hợp lệ + countdown 0.8 s | Reset vận tốc, đo false action |
| Neutral calibration | 2 s ổn định | Kiểm tra supported-arm pose và camera nhìn thấy tay |
| Dead zone tay trái | 8% range đã hiệu chỉnh | Hysteresis 2–3% để tránh rung |
| Walk/run | 120 / 240 px/s | Chuẩn hóa theo kích thước sân và playtest |
| Cửa sổ perfect parry | 120 ms quanh contact | Phải xét hướng/điểm chạm, không chỉ thời gian |
| Recovery strike hụt / đá hụt | 0.25 / 0.35 s | Giữ khả năng phản ứng, chống spam |
| Damage kiếm / đá | 5–18 / 4–7 HP | Chỉ sau khi contact và stamina model ổn |
| Stamina (nếu qua gate) | 100 điểm, hồi 12/s khi nghỉ | Chạy/đòn mạnh/block tốn khác nhau; không thêm balance trước |

Các giá trị này cần quyết định lại bằng dữ liệu latency, tracking và playtest; thay đổi phải được ghi Decision Log trong harness.
