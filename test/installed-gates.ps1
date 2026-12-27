param([Parameter(Mandatory)][string]$Executable,[string[]]$Cases=@('vite','http','date','split','positive','recovery','125','150','200'))
$ErrorActionPreference='Stop'
$env:RIVYTT_WORKSPACE_SMOKE='1'
$env:RIVYTT_CHECK_DOCKER='1'
$previousNode=$null
foreach($case in $Cases){
  $options=@('--force-device-scale-factor=1')
  switch -Regex ($case){
    '^(125|150|200)$' {
      $qa=node test/p02-setup.mjs (Join-Path '.desktop' ('scale-'+$case+'-'+[guid]::NewGuid().ToString('N')))
      $options=@('--force-device-scale-factor='+(([double]$case/100).ToString([cultureinfo]::InvariantCulture)))
    }
    '^(positive|recovery)$' { $qa=node test/check-setup.mjs "--$case" }
    '^node-filter$' {
      if(!$previousNode){throw 'Run node and node-filter together'}
      $qa=node test/date-setup.mjs node-filter $previousNode
    }
    '^(date|visual|lead|split|vite|http|workbench|node)$' { $qa=node test/date-setup.mjs $case }
    default { throw 'Unknown fixture' }
  }
  if($LASTEXITCODE){throw 'Setup failed'}
  Write-Output "$case $qa"
  if($case -eq 'vite'){
    $cache=New-Item -ItemType Directory -Path (Join-Path $qa 'smoke-user-data/projects') -Force
    Get-ChildItem .desktop/template-cache -Directory -Filter 'vite-*' | Copy-Item -Destination $cache.FullName -Recurse
  }
  $env:RIVYTT_DESKTOP_SMOKE=Join-Path $qa 'result.json'
  $env:RIVYTT_DESKTOP_SETUP_FIXTURE=Join-Path $qa 'setup.json'
  $proc=Start-Process -FilePath $Executable -ArgumentList $options -PassThru -WindowStyle Hidden
  $deadline=if($case -eq 'lead'){300000}else{120000}
  if(!$proc.WaitForExit($deadline)){throw 'Fixture deadline exceeded'}
  $result=Get-Content $env:RIVYTT_DESKTOP_SMOKE -Raw|ConvertFrom-Json
  if(!$result.passed -or !$result.packaged){throw "Fixture failed $($result.error)"}
  if($case -in 'vite','http','node','node-filter'){
    $env:RIVYTT_S2_BASE=if($case -eq 'node-filter'){$previousNode}else{$null}
    if($case -eq 'node'){$previousNode=Split-Path $qa -Leaf}
    $env:RIVYTT_TEMPLATE_DEMO=Split-Path $qa -Leaf
    node --test --test-name-pattern='publish' test/templates.test.mjs
    if($LASTEXITCODE){throw 'Restore failed'}
  }
  Write-Output "Passed $case"
}
