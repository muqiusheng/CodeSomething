# 码起步本地环境体检。退出码：0 = 全部通过，1 = 有问题或无法核实。
$ErrorActionPreference = 'Stop'
$failures = 0
$javaDocs = 'https://adoptium.net/installation/'
$mavenDocs = 'https://maven.apache.org/install.html'
$settingsDocs = 'https://maven.apache.org/settings.html#simple-values'
$mysqlDocs = 'https://dev.mysql.com/doc/refman/en/starting-server.html'
$portDocs = 'https://docs.spring.io/spring-boot/how-to/webserver.html'

function Report($passed, $name, $detail, $suggestion = '') {
    if ($passed) {
        Write-Host "[通过] $name · $detail" -ForegroundColor Green
    } else {
        $script:failures++
        Write-Host "[检查] $name · $detail" -ForegroundColor Red
        Write-Host "       $suggestion"
    }
}

function Read-Version($file, $argument) {
    if (-not $file) { return '' }
    # Windows PowerShell can turn normal version output on stderr into an error record.
    $ErrorActionPreference = 'Continue'
    $output = (& $file $argument 2>&1 | ForEach-Object { $_.ToString() }) -join [Environment]::NewLine
    if ($LASTEXITCODE -eq 0) { return $output }
    return ''
}

function Read-LocalRepository($file) {
    if (-not (Test-Path -LiteralPath $file)) { return '' }
    $options = New-Object System.Xml.XmlReaderSettings
    $options.DtdProcessing = 'Prohibit'
    $options.XmlResolver = $null
    $reader = [System.Xml.XmlReader]::Create($file, $options)
    try {
        while ($reader.Read()) {
            if ($reader.Depth -eq 1 -and $reader.NodeType -eq 'Element' -and $reader.LocalName -eq 'localRepository') {
                return $reader.ReadElementContentAsString().Trim()
            }
        }
    } finally { $reader.Dispose() }
    return ''
}

function Test-RepositoryAccess($path) {
    $parent = $path
    while (-not (Test-Path -LiteralPath $parent -PathType Container)) {
        if (Test-Path -LiteralPath $parent) { return $false }
        $parent = Split-Path -Path $parent -Parent
        if (-not $parent) { return $false }
    }
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    $identities = @($identity.User.Value) + @($identity.Groups | ForEach-Object { $_.Value })
    # Check the right to add files and directories, or to create the missing parent tree.
    $required = [int][Security.AccessControl.FileSystemRights]::CreateDirectories
    if ($parent -eq $path) { $required = $required -bor [int][Security.AccessControl.FileSystemRights]::CreateFiles }
    $allowed = 0
    $rules = (Get-Acl -LiteralPath $parent).GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])
    foreach ($rule in $rules) {
        if ($rule.IdentityReference.Value -notin $identities -or ($rule.PropagationFlags -band [Security.AccessControl.PropagationFlags]::InheritOnly)) { continue }
        $rights = [int]$rule.FileSystemRights
        if ($rule.AccessControlType -eq 'Deny' -and ($rights -band $required)) { return $false }
        if ($rule.AccessControlType -eq 'Allow' -and ($rule.IdentityReference -eq $identity.User -or $principal.IsInRole($rule.IdentityReference))) { $allowed = $allowed -bor $rights }
    }
    return (($allowed -band $required) -eq $required)
}

function Test-LoopbackPort($address, $port) {
    $client = New-Object System.Net.Sockets.TcpClient($address.AddressFamily)
    try {
        $pending = $client.ConnectAsync($address, $port)
        return ($pending.Wait(750) -and $client.Connected)
    } catch { return $false }
    finally { $client.Dispose() }
}

Write-Host '码起步 · 本地环境体检'

$tools = @{}
foreach ($tool in 'java','javac','mvn','git') {
    $tools[$tool] = (Get-Command $tool -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
}
$configuredRepository = [regex]::Match(
    "$env:MAVEN_OPTS $env:MAVEN_ARGS $env:JDK_JAVA_OPTIONS $env:JAVA_TOOL_OPTIONS ${env:_JAVA_OPTIONS}",
    '-Dmaven\.repo\.local=(?:"([^"]+)"|([^\s"]+))'
)

# Keep version commands away from project configuration and launcher hooks.
$versionOptions = @{
    MAVEN_SKIP_RC = '1'
    MAVEN_OPTS = $null
    MAVEN_ARGS = $null
    MAVEN_BASEDIR = $null
    MAVEN_PROJECTBASEDIR = $null
    JAVA_TOOL_OPTIONS = $null
    JDK_JAVA_OPTIONS = $null
    _JAVA_OPTIONS = $null
}
$savedOptions = @{}
Push-Location -LiteralPath ([IO.Path]::GetPathRoot($PSHOME))
try {
    foreach ($name in $versionOptions.Keys) {
        $savedOptions[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
        [Environment]::SetEnvironmentVariable($name, $versionOptions[$name], 'Process')
    }
    $java = Read-Version $tools.java '-version'
    $javac = Read-Version $tools.javac '-version'
    $maven = Read-Version $tools.mvn '--version'
    $gitVersion = Read-Version $tools.git '--version'
    $homeJava = ''
    if ($env:JAVA_HOME -and [IO.Path]::IsPathRooted($env:JAVA_HOME)) {
        $homeCompiler = [IO.Path]::Combine($env:JAVA_HOME, 'bin/javac.exe')
        $homeRuntime = [IO.Path]::Combine($env:JAVA_HOME, 'bin/java.exe')
        if ([IO.File]::Exists($homeCompiler) -and [IO.File]::Exists($homeRuntime)) { $homeJava = Read-Version $homeCompiler '-version' }
    }
} finally {
    foreach ($name in $savedOptions.Keys) { [Environment]::SetEnvironmentVariable($name, $savedOptions[$name], 'Process') }
    Pop-Location
}

$pathJdk = [regex]::Match($javac, '(?m)^javac\s+(\S+)').Groups[1].Value
$homeJdk = [regex]::Match($homeJava, '(?m)^javac\s+(\S+)').Groups[1].Value
$runtimeVersion = [regex]::Match($java, '(?m)^(?:openjdk|java) version "([^"]+)"').Groups[1].Value
$jdkDetail = "终端 java $(if ($runtimeVersion) { $runtimeVersion } else { '不可用' }) / javac $(if ($pathJdk) { $pathJdk } else { '不可用' })"
Report ($pathJdk -match '^(17|18|19|20|21)(\D|$)' -and $pathJdk -eq $runtimeVersion) 'JDK' $jdkDetail "选择 JDK 17–21，将同一套 JDK 的 bin 优先加入 PATH，重开终端运行 java -version、javac -version。$javaDocs"
Report ($homeJdk -match '^(17|18|19|20|21)(\D|$)') 'JAVA_HOME' $(if ($homeJdk) { "指向 JDK $homeJdk" } else { '未设置或目录中没有可用的 javac' }) "将 JAVA_HOME 指向 JDK 根目录，重开终端运行 `$env:JAVA_HOME。$javaDocs"

$mavenVersion = [regex]::Match($maven, 'Apache Maven (\d+\.\d+\.\d+)').Groups[1].Value
Report ($mavenVersion -and [version]$mavenVersion -ge [version]'3.6.3') 'Maven' $(if ($mavenVersion) { "Apache Maven $mavenVersion" } else { 'mvn 不可用，请一并核对 JAVA_HOME' }) "配置 Maven 3.6.3 或更新版本，重开终端运行 mvn -v。$mavenDocs"

try {
    $repository = Join-Path $HOME '.m2/repository'
    $mavenHome = [regex]::Match($maven, '(?m)^Maven home: ([^\r\n\x1b]+)').Groups[1].Value.Trim()
    if ($configuredRepository.Success) {
        $repository = $configuredRepository.Groups[1].Value + $configuredRepository.Groups[2].Value
    } else {
        $setting = Read-LocalRepository (Join-Path $HOME '.m2/settings.xml')
        if (-not $setting -and $mavenHome) { $setting = Read-LocalRepository (Join-Path $mavenHome 'conf/settings.xml') }
        if ($setting) { $repository = $setting.Replace('${user.home}', $HOME) }
    }
    if ($repository.Contains('"') -or $repository.Contains('${') -or $repository -notmatch '^(?:[A-Za-z]:[\\/]|\\\\)') {
        throw 'Invalid repository path'
    }
    $repository = [IO.Path]::GetFullPath($repository)
    if (-not (Test-RepositoryAccess $repository)) { throw 'Unconfirmed access' }
    Report $true 'Maven 仓库权限' '按目录访问规则初步判断可写，未写入测试文件'
} catch {
    Report $false 'Maven 仓库权限' '默认或配置的仓库路径无法确认可写' "核对 settings.xml 的 localRepository，填写可写的绝对路径，且不要在 XML 标签内给路径加引号。$settingsDocs"
}

$mysqlServices = @(Get-Service | Where-Object { $_.Name -match 'mysql' -or $_.DisplayName -match 'mysql' })
$serviceStatus = if ($mysqlServices | Where-Object Status -eq Running) { 'MySQL 服务运行中' }
                 elseif ($mysqlServices) { '检测到的 MySQL 服务未运行' }
                 else { '没有注册为 Windows 服务，可核对 Docker 或手动启动的实例' }
$mysqlReachable = (Test-LoopbackPort ([Net.IPAddress]::Loopback) 3306) -or (Test-LoopbackPort ([Net.IPAddress]::IPv6Loopback) 3306)
Report $mysqlReachable 'MySQL 3306' $(if ($mysqlReachable) { "回环端口可连通，未验证数据库登录；$serviceStatus" } else { "回环端口不可达；$serviceStatus" }) "打开 services.msc 核对 MySQL 服务，或用 docker ps 查看容器。若使用其他端口，以 JDBC 地址为准。$mysqlDocs"

try {
    $listeners = @(Get-NetTCPConnection -State Listen -ErrorAction Stop)
    $netstat = $null
    $portsKnown = $true
} catch {
    $listeners = @()
    $netstat = & netstat.exe -ano -p TCP 2>$null
    $portsKnown = $LASTEXITCODE -eq 0
}
foreach ($port in 8080,5178,5188) {
    $busy = ($listeners.LocalPort -contains $port) -or ($netstat -match "^\s*TCP\s+\S+:${port}\s+\S+\s+LISTENING\s+\d+\s*$")
    $detail = if (-not $portsKnown) { '无法读取监听状态' } elseif ($busy) { '有进程正在监听' } else { '未发现监听' }
    Report ($portsKnown -and -not $busy) "端口 $port" $detail "运行 netstat -ano | findstr :$port 核对进程。若是自己启动的旧实例，可到原终端停止；Boot 换端口见 $portDocs"
}

Report ($gitVersion -match 'git version') 'Git' $(if ($gitVersion) { $gitVersion.Trim() } else { '终端找不到可用的 Git' }) '安装 Git 后重开终端，运行 git --version。https://git-scm.com/install/'
Write-Host "体检完成 · $failures 项待处理（退出码：0 全部通过，1 有待处理项）"
exit [int]($failures -gt 0)
