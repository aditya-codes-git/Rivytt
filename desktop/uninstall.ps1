[CmdletBinding(SupportsShouldProcess=$true,ConfirmImpact='High')]
param([Parameter(Mandatory)][string]$InstallDirectory)
$ErrorActionPreference='Stop'
$expected='__RIVYTT_MANIFEST_SHA256__'
$root=Get-Item -LiteralPath $InstallDirectory -Force
if(!$root.PSIsContainer -or $expected -notmatch '^[a-f0-9]{64}$'){throw 'Use a generated uninstaller and installed version directory'}
for($folder=$root;$null -ne $folder;$folder=$folder.Parent){
  if($folder.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Refusing linked install path'}
}
$manifest=Join-Path $root.FullName 'release.json'
if((Get-FileHash -LiteralPath $manifest -Algorithm SHA256).Hash -ne $expected){throw 'Wrong or changed release manifest'}
$release=Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
$version=$release.version -replace '[^a-zA-Z0-9.-]', '_'
if($release.name -ne 'rivytt' -or $root.Name -notmatch ('^'+[regex]::Escape($version)+'-[a-f0-9]{8}$')){throw 'Not a versioned Rivytt installation'}
$exe=Join-Path $root.FullName 'Rivytt.exe'
if(Get-Process -Name Rivytt -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe}){throw 'Quit this version of Rivytt first'}
$files=@{}
$files[$manifest]=$expected
$directories=@{}
foreach($file in $release.files){
  $path=[IO.Path]::GetFullPath((Join-Path $root.FullName $file.path))
  if(!$path.StartsWith($root.FullName+'\',[StringComparison]::OrdinalIgnoreCase) -or $files.ContainsKey($path)){throw 'Invalid inventory'}
  $files[$path]=$file.sha256
  for($parent=[IO.Path]::GetDirectoryName($path);$parent -ne $root.FullName;$parent=[IO.Path]::GetDirectoryName($parent)){
    $directories[$parent]=$true
  }
}
function Test-RivyttContents([string]$Folder){
  foreach($item in Get-ChildItem -LiteralPath $Folder -Force){
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Refusing linked entry'}
    if($item.PSIsContainer){
      if(!$directories.ContainsKey($item.FullName)){throw 'Unexpected directory. Preserve the installation for review.'}
      Test-RivyttContents $item.FullName
    }elseif(!$files.ContainsKey($item.FullName)){throw 'Unexpected file. Preserve the installation for review.'}
  }
}
Test-RivyttContents $root.FullName
foreach($path in $files.Keys){
  if((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $files[$path]){throw 'Changed file. Preserve the installation for review.'}
}
if(!$PSCmdlet.ShouldProcess($root.FullName,'Remove this verified Rivytt version and its own shortcuts, retaining all user data')){return}
$shell=New-Object -ComObject WScript.Shell
foreach($place in 'Programs','Desktop'){
  $shortcut=Join-Path ([Environment]::GetFolderPath($place)) 'Rivytt.lnk'
  if((Test-Path -LiteralPath $shortcut) -and $shell.CreateShortcut($shortcut).TargetPath -eq $exe){Remove-Item -LiteralPath $shortcut}
}
foreach($path in $files.Keys){if($path -ne $manifest){[IO.File]::Delete($path)}}
foreach($folder in ($directories.Keys | Sort-Object Length -Descending)){[IO.Directory]::Delete($folder,$false)}
[IO.File]::Delete($manifest)
[IO.Directory]::Delete($root.FullName,$false)
Write-Output 'Rivytt version removed. Projects, accounts and history retained.'
