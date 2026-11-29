#Requires -Version 7.2
param(
    [ValidateSet('capture','real')][string]$MailMode = 'capture',
    [string]$EnvFile,
    [ValidateRange(1024,65535)][int]$FrontendPort = 15278,
    [ValidateRange(1024,65535)][int]$BackendPort = 15288
)

$ErrorActionPreference = 'Stop'
$system = Split-Path $PSScriptRoot -Parent
$runtime = Join-Path $system 'runtime'
$frontend = Join-Path $system 'frontend'
$origin = "http://127.0.0.1:$FrontendPort"
$backend = "http://127.0.0.1:$BackendPort"
$mailSettings = @{}
$mailKeys = @('CS_MAIL_MODE','CS_MAIL_FROM','CS_MAIL_FROM_NAME','CS_MAIL_HOST','CS_MAIL_PORT',
    'CS_MAIL_USERNAME','CS_MAIL_PASSWORD','CS_MAIL_API_URL','CS_MAIL_API_TOKEN')
if ($MailMode -eq 'real') {
    if (!$EnvFile) { $EnvFile = Join-Path $runtime 'local-mail.env' }
    $lineNumber = 0
    foreach ($line in Get-Content -LiteralPath $EnvFile -Encoding utf8) {
        $lineNumber++
        if ($line -match '^\s*(?:#.*)?$') { continue }
        if ($line -cnotmatch '^\s*(CS_MAIL_[A-Z_]+)\s*=(.*)$' -or $matches[1] -cnotin $mailKeys) {
            throw "Invalid mail setting at line $lineNumber. Use the local-mail.env.example format."
        }
        $name, $value = $matches[1], $matches[2].Trim()
        if ($value -match '^([''"])(.*)\1$') { $value = $matches[2] }
        if ($mailSettings.ContainsKey($name)) { throw "Duplicate mail setting at line $lineNumber." }
        $mailSettings[$name] = $value
    }
    if ($mailSettings.CS_MAIL_MODE -cnotin @('smtp','https')) { throw 'Real mode requires CS_MAIL_MODE=smtp or https.' }
} else {
    $mailSettings.CS_MAIL_MODE = 'capture'
}

if ($FrontendPort -eq $BackendPort) { throw 'Frontend and backend ports must differ.' }
foreach ($port in $FrontendPort, $BackendPort) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $port is already in use. Select a different port."
    }
}
$vite = Join-Path $frontend 'node_modules/vite/bin/vite.js'
if (!(Test-Path -LiteralPath $vite)) { throw 'Install the frontend dependencies with npm ci first.' }
$node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$jdk = @($env:CS_JAVA_HOME, 'C:/Program Files (x86)/jdk/jdk21', $env:JAVA_HOME) | Where-Object {
    $_ -and (Test-Path -LiteralPath (Join-Path $_ 'bin/javac.exe'))
} | Select-Object -First 1
if (!$jdk) { throw 'Set CS_JAVA_HOME to a JDK 21 installation.' }
$env:CS_JAVA_HOME = $jdk
$builder = (Get-Process -Id $PID).Path
[xml]$pom = Get-Content -LiteralPath (Join-Path $system 'backend/pom.xml') -Raw

function Start-PreviewProcess($program, $directory, $arguments, $settings) {
    $info = [Diagnostics.ProcessStartInfo]::new($program)
    $info.WorkingDirectory = $directory
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    foreach ($name in @($info.Environment.Keys)) {
        if ($name -match '^(CS_|SPRING_|SERVER_|JAVA_TOOL_OPTIONS$|JDK_JAVA_OPTIONS$|_JAVA_OPTIONS$)') {
            [void]$info.Environment.Remove($name)
        }
    }
    foreach ($setting in $settings.GetEnumerator()) { $info.Environment[$setting.Key] = $setting.Value }
    foreach ($argument in $arguments) { $info.ArgumentList.Add($argument) }
    [Diagnostics.Process]::Start($info)
}

$runName = 'email-preview-' + [Guid]::NewGuid().ToString('N')
$run = Join-Path $runtime $runName
$data = Join-Path $run 'db'
$build = Join-Path $run 'build'
$jar = Join-Path $build "$($pom.project.artifactId)-$($pom.project.version).jar"
$processes = @()
New-Item -ItemType Directory -Force -Path $runtime | Out-Null
if ((Get-Item -LiteralPath $runtime).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) {
    throw 'Email preview requires runtime to be a directory inside this workspace.'
}
New-Item -ItemType Directory -Path $run | Out-Null
try {
    & $builder -NoProfile -File (Join-Path $PSScriptRoot 'backend.ps1') package -SkipTests -BuildDirectory $build
    if ($LASTEXITCODE -ne 0) { throw 'Backend package failed.' }
    $password = 'Preview-' + [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(16))
    $settings = @{
        CS_FRONTEND_ORIGIN = $origin
        CS_BACKEND_PORT = "$BackendPort"
        CS_DATA_DIRECTORY = $data
        CS_PUBLIC = 'true'
        CS_RUNNER_MODE = 'docker_only'
        CS_RUNNER_ENABLED = 'false'
        CS_JWT_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
        CS_INITIAL_ADMIN_PASSWORD = $password
    } + $mailSettings
    $processes += Start-PreviewProcess (Join-Path $jdk 'bin/java.exe') $system @(
        '-jar', $jar, '--server.address=127.0.0.1',
        "--cs.mail.preview-capture=$($MailMode -eq 'capture')"
    ) $settings
    $processes += Start-PreviewProcess $node $frontend @(
        $vite, '--host', '127.0.0.1', '--port', "$FrontendPort", '--strictPort'
    ) @{CS_BACKEND_URL = $backend}

    $deadline = [DateTime]::UtcNow.AddSeconds(60)
    do {
        if ($processes.Where({$_.HasExited})) { throw 'An email preview process stopped during startup.' }
        try {
            $config = Invoke-RestMethod "$origin/api/v1/auth/config" -TimeoutSec 2
            if ($config.enabled) { break }
        } catch {
            Start-Sleep -Milliseconds 350
        }
    } while ([DateTime]::UtcNow -lt $deadline)
    if (!$config.enabled) { throw 'Email preview did not respond in time.' }

    Write-Host "Open $origin/register"
    Write-Host "Admin: $origin/admin/runners (admin / $password, this preview only)"
    if ($MailMode -eq 'capture') {
        $captureFile = Join-Path $data 'capture-mail.txt'
        Write-Host "After requesting a code, read the latest captured email in another terminal:"
        Write-Host "Get-Content -Encoding utf8 -LiteralPath '$($captureFile.Replace("'", "''"))'"
    }
    [void](Read-Host 'Press Enter to stop both services and delete this preview database')
} finally {
    foreach ($process in $processes) {
        if (!$process.HasExited) { $process.Kill($true); $process.WaitForExit() }
        $process.Dispose()
    }
    $absolute = (Resolve-Path -LiteralPath $run).Path
    $expected = Join-Path (Resolve-Path -LiteralPath $runtime).Path $runName
    if ($absolute -ne $expected -or (Get-Item -LiteralPath $absolute).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) {
        throw 'Preview cleanup path did not match the directory created by this session.'
    }
    $bytes = (Get-ChildItem -LiteralPath $absolute -File -Recurse | Measure-Object Length -Sum).Sum
    Write-Host "Removing $absolute ($bytes bytes)"
    Remove-Item -LiteralPath $absolute -Recurse -Force
}
