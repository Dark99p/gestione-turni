# Crea gestione-turni-linux-build.zip con i sorgenti, escluso node_modules/dist/release
$exclude = @('node_modules', 'dist', 'release', '.git', '*.zip')
$root    = $PSScriptRoot
$out     = Join-Path $root 'gestione-turni-linux-build.zip'

if (Test-Path $out) { Remove-Item $out -Force }

$items = Get-ChildItem -Path $root -Force |
  Where-Object { $name = $_.Name; -not ($exclude | Where-Object { $name -like $_ }) }

Compress-Archive -Path ($items.FullName) -DestinationPath $out -CompressionLevel Optimal

Write-Host "Creato: $out  ($([Math]::Round((Get-Item $out).Length/1MB,1)) MB)"
Write-Host ""
Write-Host "Trasferisci il file sulla macchina Linux, poi:"
Write-Host "  unzip gestione-turni-linux-build.zip -d gestione-turni"
Write-Host "  cd gestione-turni"
Write-Host "  chmod +x build-linux.sh && ./build-linux.sh"
