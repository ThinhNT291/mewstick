# Xoá cache icon của Windows để taskbar / khay / Explorer nạp lại icon mới của Mtask.
# Chạy:  powershell -ExecutionPolicy Bypass -File scripts\reset-icon-cache.ps1
# Nếu icon cũ vẫn còn ở taskbar: bỏ ghim (Unpin) nút cũ rồi mở lại app và ghim lại — nút ghim giữ icon của lối tắt cũ.
$ErrorActionPreference = "SilentlyContinue"
Get-Process Mtask | Stop-Process -Force
Stop-Process -Name explorer -Force
$explorerDir = Join-Path $env:LOCALAPPDATA "Microsoft\Windows\Explorer"
Remove-Item (Join-Path $env:LOCALAPPDATA "IconCache.db") -Force
Remove-Item (Join-Path $explorerDir "iconcache_*.db") -Force
Remove-Item (Join-Path $explorerDir "thumbcache_*.db") -Force
Start-Process explorer
Write-Host "Đã xoá cache icon. Nếu đang chạy bản dev, build lại icon bằng: cd src-tauri; cargo clean -p mewstick"
