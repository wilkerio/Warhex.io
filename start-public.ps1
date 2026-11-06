# Sobe Warhex na sua maquina e publica via Cloudflare Quick Tunnels.
# Uso: powershell -ExecutionPolicy Bypass -File .\start-public.ps1
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$cf   = Join-Path $env:USERPROFILE 'cloudflared\cloudflared.exe'
$logs = Join-Path $env:TEMP 'warhex-public'
New-Item -ItemType Directory -Force $logs | Out-Null

function Stop-Port($port) {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}

function Start-Tunnel($name, $port) {
    $log = Join-Path $logs "$name.log"
    Remove-Item $log -ErrorAction SilentlyContinue
    Start-Process $cf -ArgumentList "tunnel --url http://localhost:$port" -RedirectStandardError $log -WindowStyle Hidden | Out-Null
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 750
        if (Test-Path $log) {
            $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
            if ($m) { return $m.Matches[0].Value }
        }
    }
    throw "Tunel '$name' nao gerou URL. Veja $log"
}

if (-not (Test-Path $cf)) { throw "cloudflared nao encontrado em $cf" }

# limpa execucao anterior (tuneis, LB, site/proxy)
Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
foreach ($p in 3000, 3002, 9099) { Stop-Port $p }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -match 'loadbalancer|public-serve|server\.js' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1

# 1) game servers (9090 = overdrive, 9091 = ffa; reaproveita se ja estiverem rodando)
foreach ($port in 9090, 9091) {
    if (-not (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) {
        Write-Host "Subindo game server $port..."
        Start-Process powershell -ArgumentList "-NoExit -Command `"`$env:PORT='$port'; cd '$root\server\main'; go run .`""
    }
}
Start-Sleep -Seconds 8

# 2) tuneis
Write-Host 'Abrindo tuneis...'
$lbUrl   = Start-Tunnel 'lb'   3002
$gameUrl = Start-Tunnel 'game' 9099
$siteUrl = Start-Tunnel 'site' 3000
$gameHost = ([uri]$gameUrl).Host

# 3) .env do load balancer
@"
DIRECTORY_PORT=3002
SERVER_ADDRESS=$gameHost
CORS_ALLOWED_ORIGINS=$siteUrl,http://localhost:3000
FFA_SERVER_PORTS=9091
OVERDRIVE_SERVER_PORTS=9090
MAX_SERVER_COUNT=2
MAX_PLAYER_COUNT=24
SERVER_PORT_START=9090
AUTO_SPAWN_SERVERS=false
"@ | Set-Content -Path (Join-Path $root 'loadbalancer\.env') -Encoding ascii

# 4) LB + site/proxy (le o .env via variaveis de ambiente)
$envLine = "`$env:DIRECTORY_PORT='3002'; `$env:SERVER_ADDRESS='$gameHost'; `$env:CORS_ALLOWED_ORIGINS='$siteUrl,http://localhost:3000'; `$env:FFA_SERVER_PORTS='9091'; `$env:OVERDRIVE_SERVER_PORTS='9090'; `$env:MAX_SERVER_COUNT='2'"
Start-Process powershell -ArgumentList "-NoExit -Command `"$envLine; cd '$root\loadbalancer'; node server.js`""
Start-Process powershell -ArgumentList "-NoExit -Command `"`$env:PUBLIC_LB_URL='$lbUrl'; cd '$root'; node scripts\public-serve.js`""

Start-Sleep -Seconds 4
try {
    $chk = Invoke-RestMethod "http://localhost:3002/get-server?mode=overdrive" -TimeoutSec 8
    if ($chk.server_address -like '127.0.0.1*') { Write-Host "ATENCAO: LB devolveu $($chk.server_address) (LB antigo ainda rodando?)" -ForegroundColor Red }
    else { Write-Host "LB ok: $($chk.server_address)" -ForegroundColor Cyan }
} catch { Write-Host "ATENCAO: LB nao respondeu: $($_.Exception.Message)" -ForegroundColor Red }

Write-Host ''
Write-Host '=============================================' -ForegroundColor Green
Write-Host " LINK PARA COMPARTILHAR: $siteUrl" -ForegroundColor Green
Write-Host '=============================================' -ForegroundColor Green
Write-Host 'Para encerrar: feche as janelas abertas e rode: Get-Process cloudflared | Stop-Process'
