param(
  [Parameter(Mandatory=$true)][string]$Thumbprint,
  [Parameter(Mandatory=$true)][uri]$TimestampServer
)
$ErrorActionPreference = 'Stop'
if ($Thumbprint -notmatch '^[a-fA-F0-9]{40,64}$' -or $TimestampServer.Scheme -ne 'https') { throw 'Provide a signing certificate thumbprint and HTTPS timestamp server' }
$rivyttCertificate = Get-Item -LiteralPath ('Cert:\CurrentUser\My\' + $Thumbprint)
if (-not $rivyttCertificate.HasPrivateKey -or $rivyttCertificate.NotAfter -le (Get-Date)) { throw 'A valid certificate with its private key is required' }
$rivyttInstaller = Join-Path $PSScriptRoot '../dist/Install-Rivytt.ps1'
$rivyttSignature = Set-AuthenticodeSignature -LiteralPath $rivyttInstaller -Certificate $rivyttCertificate -HashAlgorithm SHA256 -TimestampServer $TimestampServer.AbsoluteUri
if ($rivyttSignature.Status -ne 'Valid') { throw ('Signing failed: ' + $rivyttSignature.StatusMessage) }
Write-Output 'Release installer signature verified.'
