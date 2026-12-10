# Baseline trước Combat System Redesign — 2026-12-11

`source-pre-combat-2026-12-11.zip` là snapshot mã hiện tại trước mọi chỉnh sửa gameplay theo yêu cầu redesign. Nó gồm `index.html`, toàn bộ `src/`, `package.json`, `package-lock.json`, `tsconfig.json`, `dev-server.mjs`, `README.md` và `.gitignore`. Snapshot bao gồm popup hướng dẫn và thay đổi layout đang có trong working tree; không bao gồm `node_modules/`, `dist/`, `.cursor/`, `.mcp.json` hay tài liệu harness.

- Git HEAD khi chụp: `457a4e3` (`Initial commit: 2-hand marionette sword duel prototype`).
- Working tree khi chụp: `index.html`, `src/main.ts`, `src/style.css`, `src/handTracker.ts` đã thay đổi nhưng chưa commit. `KIEM_ROI_COMBAT_HARNESS.md`, `backups/`, `.cursor/`, `.mcp.json` là untracked. Snapshot bảo toàn nội dung mã đang chạy, không đồng nghĩa với một commit Git.
- SHA-256 của ZIP: `33D15A5C1DA3B41F5806A4D5E15548B55158860913176CF026F77F640B58EDAE`.
- Nội dung ZIP đã được liệt kê; bản này chưa được khôi phục thử vào checkout riêng.

Khi thực sự cần quay lại bản này, chạy từ thư mục gốc dự án trong PowerShell:

```powershell
tar -xf 'docs/combat-redesign/baseline/source-pre-combat-2026-12-11.zip'
npm run build
```

Lệnh giải nén sẽ ghi đè các file có trong ZIP. Sao lưu thay đổi mới hơn trước khi chạy. `backups/layout-before-2026-12-10.zip` là mốc cũ hơn, trước tối ưu layout; dùng ZIP trong thư mục này để quay về đúng trạng thái trước redesign gameplay.

`source-pre-kr002-2026-12-11.zip` là mốc mới hơn, ngay sau chẩn đoán KR-001 và trước khi thêm fixture/test KR-002. SHA-256 `4CB20E119982D0C87B6D7E11B311712E540AFD22A7F845856BE2B6399C7CD531`. Cách giải nén tương tự, thay tên ZIP trong lệnh trên; nó cũng chứa `scripts/keyboard-baseline.mjs`.

`source-pre-kr010-2026-12-11.zip` là mốc ngay trước input contract/tracking gate KR-010, gồm source, package, scripts và tests. SHA-256 `009D1E3BEF502173FF70D5F8B1963E9B3B536A16363E816060F26CF451822DC3`. Giải nén từ root như lệnh trên nếu cần fallback; xóa riêng các file mới của KR-010 (`src/inputContract.ts`, `tests/input-contract.test.mjs`, `tests/fixtures/tracking-sequences.json`) khi muốn khôi phục hoàn toàn, vì giải nén ZIP không xóa file không có trong archive.

`source-pre-kr011-2026-12-11.zip` là mốc ngay trước hiệu chỉnh tay KR-011. SHA-256 `1948E04E37584A860DD8AC0F8A05FA5B3673F2F784F418E261E97349D2089030`. Giải nén từ root như trên sau khi lưu công việc mới hơn; để quay lại đúng code trước KR-011, xóa riêng `src/handCalibration.ts` và `tests/hand-calibration.test.mjs` sau khi kiểm tra đúng đường dẫn trong workspace. Xem [báo cáo KR-011](../KR-011_CALIBRATION.md).

Ngày 2026-12-11, owner yêu cầu fallback và hoãn KR-011. Đã khôi phục đúng bốn file source/UI từ mốc trên và gỡ hai file chỉ thuộc KR-011. `source-kr011-deferred-2026-12-11.zip` giữ lại bản triển khai KR-011 để xem lại sau này, SHA-256 `C5DE3AD57C93E1398F175E179AAA80FFC7B006A67991C3530138DE2B65048BB8`. Archive này không được dùng bởi source đang chạy.

`source-pre-kr001-worker-2026-12-11.zip` là mốc trước KR-015 chuyển inference sang worker, SHA-256 `CB772D59465E9E612D534417C6ECC39395ACAB070011BE591CF03FD55CBECD2E`. Xem [KR-015_WORKER_PERFORMANCE.md](../KR-015_WORKER_PERFORMANCE.md) để revert đúng các file mã; KR-011 vẫn hoãn.
