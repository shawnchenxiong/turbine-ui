# VoltWise deploy script for Windows PowerShell
# Usage:
#   First deploy:  .\deploy.ps1 init
#   Update:        .\deploy.ps1
#   Skip build:    .\deploy.ps1 -SkipBuild
#   Upload models: .\deploy.ps1 models

param(
    [string]$Action = "update",
    [switch]$SkipBuild = $false
)

$ServerIP   = "154.39.79.239"
$ServerUser = "root"
$Domain     = "water-purification.eu.cc"
$RemoteRoot = "/var/www/$Domain"
$BuildDir   = "dist"
$Archive    = "dist-app.tar.gz"
$ModelsArchive = "dist-models.tar.gz"
$ScriptDir  = if ($MyInvocation.MyCommand.Path) { Split-Path -Parent $MyInvocation.MyCommand.Path } else { $PWD.Path }

# SSH keepalive: configure via ~/.ssh/config (scp.exe on Windows doesn't support -o)
$sshConfig = "$env:USERPROFILE\.ssh\config"
$keepaliveBlock = @"
Host $ServerIP
    ServerAliveInterval 15
    ServerAliveCountMax 4
    ConnectTimeout 30
"@
if (-not (Test-Path $sshConfig)) {
    New-Item -ItemType File -Path $sshConfig -Force | Out-Null
}
if (-not (Select-String -Path $sshConfig -Pattern "Host $ServerIP" -Quiet)) {
    Add-Content -Path $sshConfig -Value "`n$keepaliveBlock"
    Write-Host "  Added keepalive config to $sshConfig" -ForegroundColor DarkGray
}

# ---- Header ----
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  VoltWise Deploy" -ForegroundColor Cyan
Write-Host "  Server: $ServerUser@$ServerIP" -ForegroundColor Cyan
Write-Host "  Domain: $Domain" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Helper: split large file into chunks using .NET
function Split-File($Path, $OutputDir, $ChunkMB = 50) {
    $chunkSize = $ChunkMB * 1MB
    $buffer = New-Object byte[] $chunkSize
    $reader = [System.IO.File]::OpenRead($Path)
    $index = 0
    try {
        while ($true) {
            $read = $reader.Read($buffer, 0, $chunkSize)
            if ($read -eq 0) { break }
            $partName = "part_{0:D3}" -f $index
            $partPath = Join-Path $OutputDir $partName
            $writer = [System.IO.File]::Create($partPath)
            try { $writer.Write($buffer, 0, $read) }
            finally { $writer.Close() }
            $index++
        }
    } finally { $reader.Close() }
    return $index
}

# ============================================================
# MODELS: Upload 3D models (large, one-time or when changed)
# ============================================================
if ($Action -eq "models") {
    $chunkDir = "$ScriptDir\_chunks"

    # Only pack if chunks don't already exist (supports resume)
    if (-not (Test-Path "$chunkDir\part_000")) {
        Write-Host "[MODELS] Packing models..." -ForegroundColor Green
        if (Test-Path "$ScriptDir\$ModelsArchive") { Remove-Item "$ScriptDir\$ModelsArchive" }
        tar -czf "$ScriptDir\$ModelsArchive" -C "$ScriptDir\$BuildDir" models
        $msize = [math]::Round((Get-Item "$ScriptDir\$ModelsArchive").Length / 1MB, 1)
        Write-Host "       Models archive: ${msize} MB" -ForegroundColor Green

        Write-Host "[MODELS] Splitting into 50MB chunks..." -ForegroundColor Green
        if (Test-Path $chunkDir) { Remove-Item $chunkDir -Recurse -Force }
        New-Item -ItemType Directory -Path $chunkDir | Out-Null
        $numChunks = Split-File "$ScriptDir\$ModelsArchive" $chunkDir 50
        Write-Host "       Split into $numChunks chunks" -ForegroundColor Green
    } else {
        Write-Host "[MODELS] Reusing existing chunks (resume mode)" -ForegroundColor Yellow
    }
    $chunks = Get-ChildItem "$chunkDir\part_*" | Sort-Object Name

    Write-Host "[MODELS] Uploading chunks..." -ForegroundColor Green
    ssh "${ServerUser}@${ServerIP}" "mkdir -p /tmp/models_chunks"
    $i = 0
    foreach ($chunk in $chunks) {
        $i++
        $chunkName = $chunk.Name
        Write-Host "       [$i/$($chunks.Count)] Uploading $chunkName ($([math]::Round($chunk.Length/1MB,1)) MB)..." -ForegroundColor Green

        $retry = 0
        $maxRetry = 3
        do {
            scp "$chunkDir\$chunkName" "${ServerUser}@${ServerIP}:/tmp/models_chunks/$chunkName"
            if ($LASTEXITCODE -eq 0) { break }
            $retry++
            if ($retry -lt $maxRetry) {
                Write-Host "       Retry $retry/$maxRetry in 10s..." -ForegroundColor Yellow
                Start-Sleep -Seconds 10
            }
        } while ($retry -lt $maxRetry)

        if ($LASTEXITCODE -ne 0) {
            Write-Host "[ERROR] Chunk upload failed at part $i after $maxRetry tries!" -ForegroundColor Red
            Write-Host "       Re-run to resume (skip already uploaded chunks)." -ForegroundColor Yellow
            exit 1
        }
        # Pause between uploads to avoid server rate-limiting
        if ($i -lt $chunks.Count) {
            Write-Host "       Waiting 5s..." -ForegroundColor DarkGray
            Start-Sleep -Seconds 5
        }
    }
    Write-Host "       All chunks uploaded." -ForegroundColor Green

    Write-Host "[MODELS] Assembling and extracting on server..." -ForegroundColor Green
    $remoteScript = @"
set -e
mkdir -p $RemoteRoot
cat /tmp/models_chunks/part_* > /tmp/$ModelsArchive
rm -rf /tmp/models_chunks
tar -xzf /tmp/$ModelsArchive -C $RemoteRoot/
rm -f /tmp/$ModelsArchive
chmod -R 755 $RemoteRoot/models
echo 'Models deployed!'
"@
    $remoteScript | ssh "${ServerUser}@${ServerIP}" "bash -s"

    Remove-Item $chunkDir -Recurse -ErrorAction SilentlyContinue
    Remove-Item "$ScriptDir\$ModelsArchive" -ErrorAction SilentlyContinue
    Write-Host "[MODELS] Done!" -ForegroundColor Green
    exit 0
}

# ============================================================
# INIT: First-time server setup
# ============================================================
if ($Action -eq "init") {
    Write-Host "[INIT] Setting up server..." -ForegroundColor Green

    # Write nginx config to local temp file (single-quoted to avoid PS variable expansion)
    $nginxConfFile = "$ScriptDir\_nginx_temp.conf"
    $nginxConf = @'
server {
    listen 80;
    server_name DOMAIN_PLACEHOLDER;

    root ROOT_PLACEHOLDER;
    index index.html;

    client_max_body_size 100m;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        add_header Pragma "no-cache";
        add_header Expires "0";
    }

    location /jeecg-boot/ {
        proxy_pass https://service.ccswkj.cn/jeecg-boot/;
        proxy_set_header Host service.ccswkj.cn;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_ssl_server_name on;
        proxy_connect_timeout 60s;
        proxy_read_timeout 120s;
        proxy_send_timeout 60s;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    location /rcscada/ {
        proxy_pass https://service.ccswkj.cn/rcscada/;
        proxy_set_header Host service.ccswkj.cn;
        proxy_ssl_server_name on;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2?)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    gzip on;
    gzip_types text/plain text/css application/json application/javascript
               text/xml application/xml application/xml+rss text/javascript
               image/svg+xml;
    gzip_min_length 1000;
    gzip_comp_level 6;
}
'@
    $nginxConf = $nginxConf -replace 'DOMAIN_PLACEHOLDER', $Domain
    $nginxConf = $nginxConf -replace 'ROOT_PLACEHOLDER', $RemoteRoot
    [System.IO.File]::WriteAllText($nginxConfFile, $nginxConf)

    # Step 1: Upload nginx config
    Write-Host "[INIT] Uploading Nginx config..." -ForegroundColor Green
    scp $nginxConfFile "${ServerUser}@${ServerIP}:/tmp/nginx_site.conf"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Config upload failed!" -ForegroundColor Red
        Remove-Item $nginxConfFile -ErrorAction SilentlyContinue
        exit 1
    }
    Remove-Item $nginxConfFile -ErrorAction SilentlyContinue

    # Step 2: Run setup commands (no here-doc, safe for piped bash)
    Write-Host "[INIT] Configuring server..." -ForegroundColor Green
    $setupScript = "set -e;" +
        "echo '[INIT] Installing Nginx...';" +
        "if ! command -v nginx >/dev/null 2>&1; then" +
        "  if command -v yum >/dev/null 2>&1; then yum install -y nginx;" +
        "  elif command -v apt >/dev/null 2>&1; then apt update && apt install -y nginx; fi; fi;" +
        "mkdir -p $RemoteRoot;" +
        "mv /tmp/nginx_site.conf /etc/nginx/conf.d/${Domain}.conf;" +
        "echo '[INIT] Starting Nginx...';" +
        "nginx -t && systemctl enable nginx && systemctl restart nginx;" +
        "echo '[INIT] Installing certbot...';" +
        "if ! command -v certbot >/dev/null 2>&1; then" +
        "  if command -v yum >/dev/null 2>&1; then yum install -y epel-release && yum install -y certbot python3-certbot-nginx;" +
        "  elif command -v apt >/dev/null 2>&1; then apt update && apt install -y certbot python3-certbot-nginx; fi; fi;" +
        "certbot --nginx -d $Domain --non-interactive --agree-tos --register-unsafely-without-email --redirect;" +
        "echo '[INIT] Server setup complete!'"

    ssh "${ServerUser}@${ServerIP}" $setupScript
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Init failed!" -ForegroundColor Red
        exit 1
    }
    Write-Host "[INIT] Server setup done!" -ForegroundColor Green

    Write-Host ""
    Write-Host "Server ready. Now deploy files:" -ForegroundColor Yellow
    Write-Host "  .\deploy.ps1 models    (upload 3D models, one-time)" -ForegroundColor Yellow
    Write-Host "  .\deploy.ps1           (upload app code)" -ForegroundColor Yellow
    exit 0
}

# ============================================================
# UPDATE: Build + deploy app (excludes models)
# ============================================================

# ---- [1] Build ----
if ($SkipBuild) {
    Write-Host "[1/4] Skipping build (using existing dist)" -ForegroundColor Yellow
} else {
    Write-Host "[1/4] Building project..." -ForegroundColor Green
    Set-Location $ScriptDir
    npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Build failed!" -ForegroundColor Red
        exit 1
    }
    Write-Host "       Build done." -ForegroundColor Green
}

# ---- [2] Pack (exclude models to keep archive small) ----
Write-Host "[2/4] Packing app (excluding models)..." -ForegroundColor Green
if (Test-Path "$ScriptDir\$Archive") { Remove-Item "$ScriptDir\$Archive" }
# List all items in dist except 'models' directory
$items = Get-ChildItem "$ScriptDir\$BuildDir" -Name | Where-Object { $_ -ne 'models' }
tar -czf "$ScriptDir\$Archive" -C "$ScriptDir\$BuildDir" $items
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Archive failed!" -ForegroundColor Red
    exit 1
}
$size = [math]::Round((Get-Item "$ScriptDir\$Archive").Length / 1MB, 1)
Write-Host "       App archive: ${size} MB" -ForegroundColor Green

# ---- [3] Upload (chunk if > 80MB) ----
Write-Host "[3/4] Uploading to server..." -ForegroundColor Green
$appSize = (Get-Item "$ScriptDir\$Archive").Length / 1MB

if ($appSize -gt 80) {
    Write-Host "       Archive is $([math]::Round($appSize,1)) MB, splitting into chunks..." -ForegroundColor Yellow
    $chunkDir = "$ScriptDir\_app_chunks"
    if (Test-Path $chunkDir) { Remove-Item $chunkDir -Recurse -Force }
    New-Item -ItemType Directory -Path $chunkDir | Out-Null
    Split-File "$ScriptDir\$Archive" $chunkDir 50 | Out-Null
    $chunks = Get-ChildItem "$chunkDir\part_*" | Sort-Object Name
    ssh "${ServerUser}@${ServerIP}" "mkdir -p /tmp/app_chunks"
    $i = 0
    foreach ($chunk in $chunks) {
        $i++
        Write-Host "       [$i/$($chunks.Count)] Uploading $($chunk.Name) ($([math]::Round($chunk.Length/1MB,1)) MB)..." -ForegroundColor Green
        $retry = 0; $maxRetry = 3
        do {
            scp "$chunkDir\$($chunk.Name)" "${ServerUser}@${ServerIP}:/tmp/app_chunks/$($chunk.Name)"
            if ($LASTEXITCODE -eq 0) { break }
            $retry++
            if ($retry -lt $maxRetry) {
                Write-Host "       Retry $retry/$maxRetry in 15s..." -ForegroundColor Yellow
                Start-Sleep -Seconds 15
            }
        } while ($retry -lt $maxRetry)
        if ($LASTEXITCODE -ne 0) { Write-Host "[ERROR] Upload failed at $($chunk.Name) after $maxRetry tries!" -ForegroundColor Red; exit 1 }
        # Pause between uploads to avoid server disconnects
        if ($i -lt $chunks.Count) {
            Write-Host "       Waiting 5s..." -ForegroundColor DarkGray
            Start-Sleep -Seconds 5
        }
    }
    Write-Host "       Assembling on server..." -ForegroundColor Green
    ssh "${ServerUser}@${ServerIP}" "cat /tmp/app_chunks/part_* > /tmp/$Archive && rm -rf /tmp/app_chunks"
    Remove-Item $chunkDir -Recurse -ErrorAction SilentlyContinue
} else {
    scp "$ScriptDir\$Archive" "${ServerUser}@${ServerIP}:/tmp/$Archive"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Upload failed!" -ForegroundColor Red
        exit 1
    }
}
Write-Host "       Upload done." -ForegroundColor Green

# ---- [4] Remote deploy (single SSH session) ----
Write-Host "[4/4] Deploying on server..." -ForegroundColor Green

$remoteScript = @"
set -e
REMOTE_ROOT='$RemoteRoot'

echo '[REMOTE] Extracting app...'
mkdir -p `$REMOTE_ROOT
# Remove old app files but keep models/
find `$REMOTE_ROOT -mindepth 1 -maxdepth 1 ! -name models -exec rm -rf {} +
tar -xzf /tmp/$Archive -C `$REMOTE_ROOT/
rm -f /tmp/$Archive

echo '[REMOTE] Setting permissions...'
chmod -R 755 `$REMOTE_ROOT

echo '[REMOTE] Reloading Nginx...'
nginx -t && systemctl reload nginx

echo '[REMOTE] Deploy complete!'
"@

$remoteScript | ssh "${ServerUser}@${ServerIP}" "bash -s"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Remote deploy failed!" -ForegroundColor Red
    exit 1
}

# Cleanup
Remove-Item "$ScriptDir\$Archive" -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  Deploy complete!" -ForegroundColor Green
Write-Host "  http://$Domain" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
