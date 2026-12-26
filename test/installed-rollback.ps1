param([Parameter(Mandatory)][string]$Previous,[Parameter(Mandatory)][string]$Current)
$ErrorActionPreference='Stop'
$qa=node test/check-setup.mjs
if($LASTEXITCODE){throw 'Setup failed'}
$env:RIVYTT_CHECK_DOCKER='0'
$env:RIVYTT_WORKSPACE_SMOKE='1'
$env:RIVYTT_DESKTOP_SETUP_FIXTURE=Join-Path $qa 'setup.json'
$archive=Join-Path $qa 'smoke-user-data/conversations-v1.json'
$task=(Get-Content $archive -Raw|ConvertFrom-Json).conversations[0].id
if(!$task){throw 'Missing test task'}
$step=0
foreach($exe in @($Previous,$Current,$Previous)){
  $step++
  $env:RIVYTT_DESKTOP_SMOKE=Join-Path $qa "rollback-$step.json"
  $proc=Start-Process -FilePath $exe -PassThru -WindowStyle Hidden
  if(!$proc.WaitForExit(45000)){throw 'Rollback smoke timed out'}
  $result=Get-Content $env:RIVYTT_DESKTOP_SMOKE -Raw|ConvertFrom-Json
  if(!$result.passed -or !$result.restricted -or !$result.packaged){throw "Step $step failed $($result.error)"}
  if((Get-Content $archive -Raw|ConvertFrom-Json).conversations[0].id -ne $task){throw 'Lost original task'}
}
Write-Output "Previous, current and previous opened same task in restricted mode under $qa"
