# Bản dự phòng trước khi tối ưu layout

`layout-before-2026-12-10.zip` lưu `index.html` và toàn bộ `src/` ngay sau khi thêm popup hướng dẫn, trước các thay đổi layout responsive. File ZIP có SHA-256:

`28773E33AC10835649146170F48253BA0484F3295C778D6D0953684B58800BBE`

Khi muốn quay về bản demo này, chạy từ thư mục gốc dự án trong PowerShell:

```powershell
Expand-Archive -LiteralPath 'backups/layout-before-2026-12-10.zip' -DestinationPath . -Force
npm run build
```

Lệnh sẽ ghi đè `index.html` và các file trong `src/`; chỉ chạy khi đã quyết định khôi phục.
