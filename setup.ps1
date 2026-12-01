# 실습 작업 공간을 만든다 (Windows PowerShell): .\setup.ps1 [만들 위치, 기본 $HOME\ev-workspace]
param([string]$Dest = "$HOME\ev-workspace")
$ErrorActionPreference = 'Stop'
$v = [version](node -p "process.versions.node")
if ($v -lt [version]'22.18.0') { Write-Host "Node.js 22.18 이상이 필요합니다 (지금 $v)."; exit 1 }
if (Test-Path $Dest) { Write-Host "$Dest 가 이미 있습니다. 지우거나 다른 위치를 지정해 주세요."; exit 1 }
Copy-Item -Recurse "$PSScriptRoot\workspace-template" $Dest
Push-Location "$Dest\api"; npm run --silent seed; Pop-Location
foreach ($r in 'api','web','worker') {
  Push-Location "$Dest\$r"
  git init -q -b main; git add -A; git -c user.name=ev-practice -c user.email=practice@example.com commit -q -m "초기 코드"
  Pop-Location
}
$CH = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { "$HOME\.codex" }
New-Item -ItemType Directory -Force $CH | Out-Null
Copy-Item "$PSScriptRoot\codex-profile\ev-practice.config.toml" "$CH\ev-practice.config.toml" -Force
Write-Host "완료: $Dest"
Write-Host "  API 서버:  cd $Dest\api; npm start"
Write-Host "  웹 화면:   cd $Dest\web; npm start"
Write-Host "  Codex:     cd $Dest; codex -p ev-practice"
