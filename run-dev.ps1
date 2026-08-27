$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Dtinsure\Documents\ChatGPT'
$projDir = (Get-ChildItem $root -Directory).Where{ $_.Name -like '*流程图*' }.FullName
Write-Host "PROJECT_ROOT=$projDir"
Write-Host "BACKEND=$projDir\backend"
Write-Host "EDITOR=$projDir\editor-prototype"
