# Backup & Restore MariaDB ENTRIX (PBD Pemulihan Bencana)
param(
  [string]$DbName = "entrix_dev",
  [string]$MysqlBin = "d:\xampp\mysql\bin",
  [string]$BackupDir = "database\backups"
)

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$BackupFile = Join-Path $BackupDir "${DbName}_${Timestamp}.sql"

Write-Host "[1/3] Menjalankan mysqldump untuk $DbName -> $BackupFile"
& "$MysqlBin\mysqldump.exe" -u root --routines --triggers --events --single-transaction $DbName | Out-File -Encoding utf8 $BackupFile

Write-Host "[2/3] Menguji restore ke database uji ${DbName}_restore"
& "$MysqlBin\mysql.exe" -u root -e "DROP DATABASE IF EXISTS ${DbName}_restore; CREATE DATABASE ${DbName}_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
Get-Content $BackupFile -Raw | & "$MysqlBin\mysql.exe" -u root "${DbName}_restore"

Write-Host "[3/3] Verifikasi jumlah tabel hasil restore:"
& "$MysqlBin\mysql.exe" -u root -e "SELECT COUNT(*) AS total_tables FROM information_schema.tables WHERE table_schema='${DbName}_restore';"
