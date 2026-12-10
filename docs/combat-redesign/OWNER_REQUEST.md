# KIẾM RỐI — COMBAT SYSTEM REDESIGN

## 1. Vai trò

Bạn là Senior Gameplay Engineer, Game Designer và chuyên gia Computer Vision, chuyên xây dựng hệ thống chiến đấu thời gian thực, điều khiển nhân vật bằng cử chỉ, procedural animation và vật lý chuyển động.

Nhiệm vụ của bạn là phân tích toàn bộ hệ thống gameplay hiện tại của Kiếm Rối, sau đó thiết kế lại cơ chế chiến đấu theo hướng skill-based, physics-driven và joint-controlled combat.

## 2. Bối cảnh

Kiếm Rối là game đấu kiếm 2D trên trình duyệt, trong đó người chơi điều khiển nhân vật như một con rối dây bằng hai bàn tay thông qua webcam.

Giữ lại bản sắc hình ảnh rối dây, phong cách nghệ thuật, cấu trúc đấu kiếm 1v1, mỗi hiệp tối đa 60 giây và thể thức thắng hai hiệp.

Tham khảo hệ thống chiến đấu của Mount & Blade II: Bannerlord, đặc biệt là directional blocking, footwork, parry, riposte, feinting, momentum và weapon collision.

Không sao chép nguyên bản Bannerlord. Cần điều chỉnh các cơ chế phù hợp với không gian 2D và điều khiển bằng ngón tay.

## 3. Triết lý gameplay

Không xây dựng game theo hướng nhận diện cử chỉ rồi kích hoạt hoạt ảnh tấn công có sẵn.

Người chơi phải có khả năng trực tiếp điều khiển các khớp của nhân vật. Đường kiếm, tầm đánh, tốc độ, góc tấn công và phòng thủ phải được hình thành từ sự phối hợp giữa các khớp, chuyển động cơ thể và vật lý kiếm.

Hệ thống phải dễ tiếp cận nhưng có chiều sâu để người chơi có thể luyện tập và hình thành phong cách chiến đấu riêng.

## 4. Thiết kế lại tay phải

Thay đổi mapping hiện tại thành:

- Ngón cái điều khiển khớp vai.
- Ngón trỏ điều khiển khớp khuỷu tay.
- Ngón giữa điều khiển bàn tay cầm kiếm và góc cổ tay.

Phân tích cụ thể vai trò của từng ngón, các landmark cần sử dụng, cách tính góc gập, vector chuyển động và phương pháp chuẩn hóa theo lòng bàn tay.

Xây dựng chuỗi động học Shoulder → Elbow → Wrist → Sword.

Giữ chiều dài xương cố định, giới hạn góc khớp hợp lý, xử lý sự phụ thuộc chuyển động giữa các ngón tay và tránh tư thế bất khả thi.

Không ánh xạ trực tiếp tọa độ landmark thành vị trí đầu kiếm.

Cho phép người chơi thực hiện tự nhiên các động tác nâng kiếm, thu kiếm, duỗi tay, xoay cổ tay, chém cao, chém thấp, đâm, đổi hướng và đánh giả.

## 5. Thiết kế lại tay trái

Sử dụng vị trí tương đối của lòng bàn tay so với điểm trung tâm đã hiệu chỉnh để điều khiển cơ thể.

- Di chuyển ngang nhẹ: đi bộ.
- Di chuyển ngang xa: chạy.
- Hất lên nhanh: nhảy.
- Giữ phía dưới: cúi.
- Trở về điểm trung tâm: giảm tốc và đứng yên.

Xây dựng acceleration, deceleration, momentum, dead zone và giới hạn vận tốc.

Người chơi phải có khả năng lùi né đòn, đột ngột đảo hướng, lao tới phản công và phối hợp chuyển động cơ thể với đường kiếm.

Không tạo lợi thế phản công tự động chỉ vì người chơi đảo hướng. Lợi thế phải đến từ khoảng cách, vận tốc tiếp xúc và trạng thái hồi phục của đối thủ.

## 6. Cơ chế đá

Loại bỏ cơ chế nắm toàn bộ bàn tay để đá.

Thay bằng cử chỉ gập nhanh ngón cái kết hợp chuyển động tương đối theo phương ngang.

Nhận diện dựa trên góc gập, vận tốc tương đối với lòng bàn tay, hướng chuyển động và sự thay đổi trạng thái theo thời gian.

Phải phân biệt việc di chuyển toàn bộ bàn tay với việc chủ động gập ngón cái.

Xây dựng cơ chế debounce, cooldown, rearm và chống kích hoạt lặp.

Đòn đá có sát thương thấp, khả năng đẩy lùi và phá thế thủ. Nếu đá hụt, nhân vật phải có thời gian hồi phục.

## 7. Hệ thống phòng thủ ba hướng

Thiết kế ba vùng phòng thủ: cao, giữa và thấp.

Mỗi vùng có lợi thế, điểm yếu và khả năng chuyển tiếp sang phản công khác nhau.

Phân biệt Block, Perfect Parry, Weak Block, Sword Clash, Guard Break và Riposte.

Không chỉ kiểm tra hướng phòng thủ. Cần kết hợp vị trí kiếm, thời điểm va chạm, góc va chạm, điểm tiếp xúc trên lưỡi kiếm và trạng thái nhân vật.

Phòng thủ thành công tạo ra cơ hội phản công nhưng không tự động điều khiển đòn phản công cho người chơi.

## 8. Vật lý chuyển động kiếm

Xây dựng hệ thống sword kinematics và collision dựa trên vector.

Tính toán vị trí, hướng, vận tốc, vận tốc góc và vận tốc tương đối tại điểm va chạm.

Áp dụng adaptive filtering để loại bỏ rung landmark mà không làm tăng input lag quá mức.

Xem xét One Euro Filter, Spring-Damper, giới hạn vận tốc góc và giới hạn gia tốc góc.

Sử dụng swept collision detection hoặc phương pháp continuous collision detection tương đương để tránh tunneling.

Sát thương phụ thuộc vào tốc độ tiếp xúc, góc đánh, vùng trúng đòn, thể lực và các giới hạn cân bằng.

Ngăn việc rung tay để gây sát thương liên tục, tích lũy vận tốc bất thường hoặc tính nhiều lần sát thương trong cùng một đòn.

## 9. Thiết kế camera và công thái học

Tách Physical Hand Space và Virtual Hand Space.

Người chơi phải có thể giữ hai tay ở vị trí thấp và thoải mái, ưu tiên hỗ trợ khuỷu tay hoặc cẳng tay, không cần đưa tay lên ngang mặt.

Bàn tay ảo vẫn được hiển thị phía trên sân đấu để duy trì hình ảnh rối dây.

Xây dựng:

- Neutral pose calibration.
- Range calibration.
- Finger calibration.
- Sensitivity.
- Dead zone.
- Recenter.
- Adaptive tracking.
- Xử lý mất nhận diện và che khuất landmark.

Phân tích phương án camera thực tế, camera preview và virtual hand rendering. Không giả định rằng thay đổi góc hiển thị có thể khôi phục landmark mà camera không quan sát được.

## 10. Chiều sâu chiến đấu

Nghiên cứu và đề xuất cách triển khai:

- Retreat counter.
- Backstep.
- Lunge.
- Feint.
- Jump attack.
- Duck counter.
- Stamina.
- Balance.
- Recovery.
- Blade bind.
- Guard break.

Phân tích các cơ chế tương tác và khắc chế nhau.

Mọi hành động phải có lợi thế, hạn chế và cơ hội để đối phương phản ứng.

Không bổ sung cơ chế chỉ vì tăng số lượng tính năng.

## 11. AI đối thủ

AI phải sử dụng cùng hệ thống chiến đấu, giới hạn khớp, va chạm và thể lực với người chơi.

Phát triển ba mức độ khó dựa trên phản xạ, chiến thuật, khả năng giữ khoảng cách, phòng thủ, đánh giả và phản công.

AI không được đọc trực tiếp landmark hoặc input thô của người chơi để biết trước hành động.

## 12. Trường hợp ngoại biên

Phân tích đầy đủ:

- Mất tracking một hoặc hai tay.
- Landmark rung, bị che khuất hoặc nhận diện nhầm tay.
- Người chơi thay đổi tư thế giữa trận.
- Gập nhiều ngón cùng lúc.
- Kích hoạt nhầm đòn đá khi di chuyển.
- Spam vung kiếm.
- Đổi hướng đòn đánh giữa chừng.
- Hai kiếm va chạm liên tục.
- Hai nhân vật tấn công đồng thời.
- Di chuyển và tấn công trong lúc nhảy.
- Đòn đánh hụt.
- Hết thể lực khi đang phòng thủ.
- Nhân vật chạm biên sân đấu.
- FPS thấp và frame time không ổn định.
- Chuyển đổi giữa webcam và bàn phím/chuột.

## 13. Yêu cầu đầu ra

Trước khi thay đổi code, hãy kiểm tra codebase hiện tại và cung cấp:

1. Báo cáo phân tích gameplay hiện tại.
2. Những vấn đề và giới hạn kỹ thuật đã xác định.
3. Gameplay Design Document cho hệ thống mới.
4. Bảng mapping toàn bộ thao tác điều khiển.
5. Thiết kế state machine và luồng xử lý input.
6. Mô hình động học và vật lý kiếm.
7. Ma trận tương tác chiến đấu.
8. Phương án camera và công thái học.
9. Các trường hợp ngoại biên và giải pháp.
10. Kiến trúc module và kế hoạch refactor.
11. Thông số cân bằng thử nghiệm.
12. Test cases và acceptance criteria.
13. Lộ trình triển khai theo từng milestone.

Phân biệt rõ những gì đã tồn tại trong codebase, những gì cần refactor, những gì cần xây mới và những giả định chưa được kiểm chứng.

Không triển khai hàng loạt tính năng trước khi thiết kế hệ thống cốt lõi và đánh giá tác động giữa các cơ chế.