# KR-000 — Audit gameplay hiện tại

Ngày kiểm tra: 2026-12-11. Phạm vi: đọc mã nguồn trong working tree tại `D:\Projects\MuaRoiCombat`; không suy diễn từ bản build cũ. Git HEAD `457a4e3`; các thay đổi popup/layout đang chưa commit đã được chụp trong [baseline](baseline/README.md). `npm run build` PASS; `git diff --check` PASS. Không có script test tự động trong `package.json`. Webcam thật, tracking FPS, độ trễ và cảm giác mỏi tay: **NOT RUN**.

## 1. Luồng hiện tại và những gì đã tồn tại

| Thành phần | Bằng chứng mã nguồn | Hành vi hiện tại |
|---|---|---|
| Luật trận | `src/main.ts` — `roundTimer`, `roundPhase`, `startRound`, `triggerRoundEnd` | 60 giây/hiệp, ai đạt 2 hiệp trước thắng. Hết giờ dùng `p1.hp >= cpu.hp`, nên hòa HP được tính cho người chơi. |
| Input webcam | `src/handTracker.ts` — `TwoHandPuppetTracker.update` | MediaPipe HandLandmarker tối đa hai tay, suy luận cách nhau tối thiểu 32 ms; gán tay theo vị trí trái/phải trong ảnh sau mirror. Không dùng handedness/confidence trong logic phân vai. |
| Tay trái | `src/handTracker.ts` — `LEFT_ANCHOR`, `bodyMoveAxis`, `jumpTriggered`, `leftKickTriggered` | Anchor cố định `(0.25, 0.56)`; lệch ngang để đi, lên cao để nhảy, xuống thấp để cúi, nắm tay để đá. Jump/kick có cooldown. |
| Tay phải | `src/handTracker.ts` — `RIGHT_ANCHOR`, `swordTargetRel`, `swordAngle` | Anchor cố định `(0.75, 0.56)`; vị trí lòng bàn tay đặt đích tay kiếm, vận tốc và vị trí lòng bàn tay suy ra góc kiếm. Chưa có mapping ba ngón riêng. |
| Nhân vật/khớp | `src/fighter.ts` — `PuppetDuelist.update`, `computeJoints`, `solve2BoneIK` | Tay cầm kiếm đi theo đích liên tục; khuỷu giải IK hai xương để vẽ. Chiều dài 24/24 của cánh tay đã có ở IK, nhưng không có điều khiển góc vai/khuỷu/cổ tay độc lập từ ngón. |
| Di chuyển | `src/fighter.ts` — `PuppetDuelist.update` | Vận tốc ngang tiến tới đích `input.moveAxis * 330`, có quán tính/giảm tốc, nhảy và cúi. Chưa tách rõ walk/run/backstep/lunge với chi phí và recovery. |
| Kiếm | `src/fighter.ts` — `getBladeSegment`, `tipSpeed` | Đo vận tốc mũi kiếm bằng hiệu vị trí hai frame; `isDangerous` khi vượt `290/swingSensitivity`, không KO/hitstun/stagger và hết hit cooldown. Chuyển động thân cũng góp vào vận tốc mũi kiếm. |
| Va chạm | `src/main.ts` — `resolvePhysicalDuel`, `segmentIntersection`, `segmentHitsRect` | Kiếm–kiếm xét giao hai đoạn ở frame hiện tại; kiếm–thân thử 5 điểm trên đoạn vào hurtbox. Chưa swept/CCD, chưa phân vùng đầu/thân/chân, chưa có contact time hay attack ID. |
| Kết quả phòng thủ | `src/main.ts` — `resolvePhysicalDuel` | Kiếm giao nhau trong điều kiện nguy hiểm thì cả hai bị recoil, có hiệu ứng “GẠT KIẾM!”. Chưa phân biệt block đúng góc, weak block, perfect parry, guard break hay riposte. |
| Sát thương | `src/main.ts` — `checkBladeHit`; `src/fighter.ts` — `applyHit` | Kiếm gây khoảng 7–18 HP theo tốc độ mũi kiếm, cooldown 0.24 s. Cú đá gây 8 HP và knockback. Hurtbox là một hình chữ nhật co lại khi cúi. |
| AI | `src/fighter.ts` — `computeAIInput` | AI có stalk/guard/windup/strike/recover, chọn high/mid/low/thrust và telegraph. Độ khó đổi nhịp và thời gian windup; AI nhận trạng thái đối thủ `PuppetDuelist`, không đọc raw landmark. Va chạm/sát thương dùng chung resolver. |
| Fallback | `src/main.ts` — keyboard/mouse handlers | A/D hoặc mũi tên di chuyển, W/↑ nhảy, S/↓ cúi, Space/J đá, chuột hướng kiếm, R đấu lại. Fallback này phải giữ khi refactor. |
| Camera/UI | `src/main.ts`, `src/style.css`, `index.html` | Popup hướng dẫn lần đầu, nút mở lại, camera và đấu trường responsive; chế độ chuột thu vùng camera. Webcam thật và luồng đổi nguồn chưa được kiểm thử trong lượt audit này. |

## 2. Vấn đề xác định từ code

1. **Đường kiếm thiếu nguồn khớp độc lập.** Lòng bàn tay phải điều khiển đích tay kiếm và góc, khuỷu là kết quả IK; mapping thumb/index/middle trong yêu cầu chưa tồn tại.
2. **Vận tốc gây damage chưa tách chuyển động chủ động.** `tipSpeed` dùng biến thiên tọa độ thế giới, kể cả dịch thân, hồi phục/va chạm. Cooldown ngắn hạn không thay thế strike identity và trạng thái commitment.
3. **Va chạm bỏ sót giữa frame.** Năm điểm trên lưỡi và giao đoạn tại một thời điểm có thể tunneling khi vung nhanh hoặc FPS giảm. Resolver xử lý giao kiếm trước thân nhưng chưa xét thời điểm tiếp xúc.
4. **Phòng thủ thiếu chiến thuật góc.** Giao hai lưỡi gần như cùng một outcome; guard không có vùng cao/giữa/thấp, hướng vận tốc, leverage, điểm chạm hay timing.
5. **Tracking chưa có calibration theo tư thế người chơi.** Anchor cố định, không có physical/virtual hand transform; tay đổi nửa ảnh có thể đổi vai trò. Mất tracking trả input trung tính nhưng trận vẫn chạy nếu camera đang bật.
6. **Đá bằng nắm tay chưa đúng yêu cầu mới.** Không có detector gập ngón cái theo lòng bàn tay, rearm và negative cases.
7. **AI chưa được kiểm chứng về công bằng theo thời gian phản ứng.** AI có cùng va chạm, nhưng chưa có reaction delay quan sát được hay cùng hợp đồng khớp mới.
8. **Không có test harness mô phỏng/replay.** Chỉ có lệnh TypeScript build; chưa có fixture cho frame time, collision, lost tracking hay whole match.

## 3. Phân loại phạm vi

| Giữ/đã có | Refactor | Xây mới | Chưa xác minh |
|---|---|---|---|
| Artwork rối dây, arena, âm thanh, luật 60 giây/2 hiệp, popup/fallback, `PuppetDuelist`, tracker 21 điểm, AI telegraph | Input contract, tracking assignment, left locomotion, right arm mapping, sword velocity, hit resolver, AI observation, camera HUD | Calibration và recenter, finger features, constrained FK, strike/contact IDs, swept collision, ba guard, stamina nếu qua gate, replay fixtures | Ngón độc lập đủ ổn định, webcam nhìn thấy tay thấp, end-to-end latency, tracking FPS, mỏi tay sau 15–20 phút, hỗ trợ thiết bị/trình duyệt thực tế |

## 4. Giới hạn bằng chứng và baseline cần đo

- Build PASS chỉ xác nhận TypeScript biên dịch; không xác nhận cảm giác chơi, tốc độ webcam, hình ảnh trình duyệt trên máy người chơi hay điều khiển ngón.
- Ảnh webcam trước đó có trạng thái `CHƯA THẤY`; ảnh đơn lẻ không chứng minh lỗi tracking. Cần ghi điều kiện ánh sáng, vị trí camera, số landmark hợp lệ và thời gian mất tay.
- KR-001 cần ghi thiết bị, browser, camera resolution/FPS, render frame-time median/p95, inference cadence, input-to-screen latency đo thực, số lần mất tay, nhầm vai, nhầm đá, và mỏi tay trong phiên có cẳng tay được đỡ. Nếu thiếu thiết bị, đánh dấu `NOT RUN` và giữ gate đo thực ở trạng thái pending.
- Các thông số trong tài liệu thiết kế là **PROPOSED**, chưa phải kết quả cân bằng.
