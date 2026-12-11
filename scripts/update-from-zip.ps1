param(
  [Parameter(Mandatory = $true)]
  [string]$ZipPath,

  [string]$Message = ""
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $ZipPath)) {
  Write-Error "Khong tim thay file zip: $ZipPath"
  exit 1
}

$RepoRoot = Split-Path -Parent $PSScriptRoot
$TempDir = Join-Path $env:TEMP ("nu-troi-zip-" + [Guid]::NewGuid().ToString("N"))

try {
  Write-Host "1. Dang giai nen $ZipPath ..." -ForegroundColor Cyan
  Expand-Archive -LiteralPath $ZipPath -DestinationPath $TempDir -Force

  # Neu file zip duoc boc trong 1 thu muc goc (vd: update-folder/src/...), tu dong di vao ben trong
  $SourceRoot = $TempDir
  $TopItems = Get-ChildItem -LiteralPath $TempDir -Force
  if ($TopItems.Count -eq 1 -and $TopItems[0].PSIsContainer) {
    $Inner = $TopItems[0].FullName
    if (
      (Test-Path -LiteralPath (Join-Path $Inner "src")) -or
      (Test-Path -LiteralPath (Join-Path $Inner "package.json")) -or
      (Test-Path -LiteralPath (Join-Path $Inner "supabase"))
    ) {
      $SourceRoot = $Inner
    }
  }

  # Copy tung file vao repo, bo qua .git va .env*.local
  $Files = Get-ChildItem -LiteralPath $SourceRoot -Recurse -File
  $Copied = 0
  foreach ($f in $Files) {
    $Rel = $f.FullName.Substring($SourceRoot.Length).TrimStart('\', '/')
    if ($Rel -match '^\.git([\\/]|$)' -or $Rel -match '^\.env.*\.local$') {
      continue
    }
    if ($Rel -match '^(src[\\/]data[\\/](driveBooks|seed)\.ts|src[\\/]components[\\/]AuthGate\.tsx|next\.config\.ts)$') {
      Write-Warning "Luu y: File zip co ghi de $Rel (hay kiem tra lai bao mat / cau hinh GitHub Pages truoc khi dung)."
    }
    $Dest = Join-Path $RepoRoot $Rel
    $DestDir = Split-Path -Parent $Dest
    if (-not (Test-Path -LiteralPath $DestDir)) {
      New-Item -ItemType Directory -Path $DestDir -Force | Out-Null
    }
    Copy-Item -LiteralPath $f.FullName -Destination $Dest -Force
    $Copied++
  }

  Write-Host "   Da cap nhat $Copied file vao $RepoRoot." -ForegroundColor Green

  Push-Location -LiteralPath $RepoRoot
  try {
    Write-Host "2. Dang kiem tra loi TypeScript (tsc --noEmit)..." -ForegroundColor Cyan
    & npx.cmd tsc --noEmit
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Loi TypeScript! Da dung lai truoc khi push de tranh hong web."
      exit $LASTEXITCODE
    }

    $Changes = & git status --porcelain
    if (-not $Changes) {
      Write-Host "Khong co thay doi nao moi so voi ban hien tai." -ForegroundColor Yellow
      exit 0
    }

    $ZipName = Split-Path -Leaf $ZipPath
    if (-not $Message) {
      $Message = "update: apply $ZipName"
    }

    Write-Host "3. Dang commit va day len GitHub..." -ForegroundColor Cyan
    & git add -A
    & git commit -m $Message
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    & git push origin main
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "`nHoan tat! GitHub Actions se tu dong build & cap nhat web sau ~60 giay tai:" -ForegroundColor Green
    Write-Host "https://be060203-hub.github.io/nu-troi/" -ForegroundColor White
  } finally {
    Pop-Location
  }
} finally {
  if (Test-Path -LiteralPath $TempDir) {
    Remove-Item -LiteralPath $TempDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}
