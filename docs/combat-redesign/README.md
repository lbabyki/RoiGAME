# Kiếm Rối — Combat System Redesign

Đọc theo thứ tự:

1. [Yêu cầu gốc của owner](OWNER_REQUEST.md)
2. [Harness — trạng thái, quyết định, gate, handoff](KIEM_ROI_COMBAT_HARNESS.md)
3. [Audit gameplay hiện tại](CURRENT_SYSTEM_AUDIT.md)
4. [Gameplay Design Document](GAMEPLAY_DESIGN.md)
5. [Kiến trúc, test và lộ trình](IMPLEMENTATION_AND_TEST_PLAN.md)
6. [Snapshot trước redesign và cách rollback](baseline/README.md)
7. [KR-001 — baseline trình duyệt và protocol webcam](KR-001_BASELINE.md)
8. [KR-002 — fixture/test baseline và snapshot riêng](KR-002_FIXTURES.md)
9. [KR-010 — input contract và tracking loss](KR-010_INPUT_AND_TRACKING.md)

Ngày 2026-12-11: KR-010 đã tích hợp input/tracking gate và 12/12 test offline PASS. G00 cho phép làm M01 offline; [KR-001](KR-001_BASELINE.md) webcam/playtest/latency thực vẫn NOT RUN và G01 còn yêu cầu bằng chứng webcam.
