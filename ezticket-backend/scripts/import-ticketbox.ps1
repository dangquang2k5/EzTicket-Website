param(
    [string]$DataFile = (Join-Path $PSScriptRoot '..\..\importDataTicketBox\ticketbox_merged.json'),
    [string]$JavaHome = $env:JAVA_HOME,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'

# TicketboxImportRunner / TicketboxImportService và các cột ticketbox_id đã được gỡ bỏ ở migration V7
# (commit d632933). Dừng sớm tại đây thay vì build JAR và khởi động backend không xử lý --app.import.ticketbox-file.
throw "Script import-ticketbox.ps1 đã ngừng hoạt động: luồng --app.import.ticketbox-file và các cột ticketbox_id đã bị gỡ bỏ từ migration V7. Hãy sử dụng trang Quản trị sự kiện (/admin/events) hoặc Flyway migration / DataSeeder để quản lý dữ liệu."
