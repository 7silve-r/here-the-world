param(
    [string]$OutputDirectory = "",
    [switch]$SkipTests
)

$ErrorActionPreference = "Stop"
$releaseRoot = Split-Path -Parent $PSScriptRoot
$releaseName = "htw-release-" + (Get-Date -Format "yyyyMMdd")
if (-not $OutputDirectory) {
    $OutputDirectory = Join-Path $releaseRoot (".reference/deploy-" + (Get-Date -Format "yyyyMMdd"))
}
$OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
$packageDirectory = Join-Path $OutputDirectory $releaseName
$zipPath = Join-Path $OutputDirectory ($releaseName + ".zip")
if ((Test-Path -LiteralPath $packageDirectory) -or (Test-Path -LiteralPath $zipPath)) {
    throw "Release output already exists; choose another -OutputDirectory."
}
if (-not $OutputDirectory.StartsWith($releaseRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Release output must stay inside this repository."
}

Push-Location $releaseRoot
try {
    $dirty = & git status --porcelain --untracked-files=normal
    if ($LASTEXITCODE -ne 0) { throw "Cannot inspect Git status." }
    if ($dirty) { throw "Commit the release source before packaging." }
    if ($SkipTests) {
        & .\backend\mvnw.cmd -f backend/pom.xml package -DskipTests
    } else {
        & .\backend\mvnw.cmd -f backend/pom.xml verify
    }
    if ($LASTEXITCODE -ne 0) { throw "Backend build failed." }
    Push-Location frontend
    try {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw "Frontend dependency installation failed." }
        if (-not $SkipTests) {
            & npm.cmd test
            if ($LASTEXITCODE -ne 0) { throw "Frontend tests failed." }
        }
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
    } finally { Pop-Location }

    New-Item -ItemType Directory -Path $packageDirectory -Force | Out-Null
    Copy-Item -LiteralPath backend/app/target/app-0.0.1-SNAPSHOT.jar -Destination (Join-Path $packageDirectory "app.jar")
    Copy-Item -LiteralPath frontend/dist -Destination (Join-Path $packageDirectory "frontend") -Recurse
    $deployDirectory = Join-Path $packageDirectory "deploy"
    New-Item -ItemType Directory -Path $deployDirectory | Out-Null
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    foreach ($name in @("backend.env.example", "backend.service", "nginx.conf", "nginx-http.conf", "nginx-site.conf", "nginx-proxy.conf", "renew-nginx.sh", "install-files.sh", "upgrade.sh")) {
        $contents = [IO.File]::ReadAllText((Join-Path $releaseRoot ("deploy/" + $name)))
        [IO.File]::WriteAllText((Join-Path $deployDirectory $name), $contents.Replace("`r`n", "`n"), $utf8)
    }
    $guide = [IO.File]::ReadAllText((Join-Path $releaseRoot "docs/deploy/upgrade.md"))
    [IO.File]::WriteAllText((Join-Path $packageDirectory "DEPLOY.md"), $guide.Replace("htw-release-20261209", $releaseName).Replace("`r`n", "`n"), $utf8)
    $firstLaunch = [IO.File]::ReadAllText((Join-Path $releaseRoot "docs/deploy/first-launch.md"))
    [IO.File]::WriteAllText((Join-Path $packageDirectory "FIRST-INSTALL.md"), $firstLaunch.Replace("htw-release-20261208", $releaseName).Replace("`r`n", "`n"), $utf8)
    $commit = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0) { throw "Cannot determine release commit." }
    $metadata = [ordered]@{
        commit = $commit
        builtAt = (Get-Date).ToString("o")
        domain = "heretheworld.cn"
        java = 17
        frontendMode = "production"
        testsExecuted = -not [bool]$SkipTests
    }
    [IO.File]::WriteAllText((Join-Path $packageDirectory "release.json"), ($metadata | ConvertTo-Json) + "`n", $utf8)
    $checksums = foreach ($file in (Get-ChildItem -LiteralPath $packageDirectory -File -Recurse | Sort-Object FullName)) {
        $relative = $file.FullName.Substring($packageDirectory.Length + 1).Replace("\", "/")
        (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant() + "  " + $relative
    }
    [IO.File]::WriteAllText((Join-Path $packageDirectory "SHA256SUMS"), ($checksums -join "`n") + "`n", $utf8)
    Compress-Archive -Path (Join-Path $packageDirectory "*") -DestinationPath $zipPath -CompressionLevel Optimal
    Write-Output ("Release: " + $zipPath)
    Write-Output ("SHA256: " + (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant())
} finally { Pop-Location }
