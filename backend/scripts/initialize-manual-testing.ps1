$ErrorActionPreference = 'Stop'
$encoding = [Text.UTF8Encoding]::new($false)
$OutputEncoding = $encoding

$first = $null
$second = $null
$firstBuffer = [IntPtr]::Zero
$secondBuffer = [IntPtr]::Zero
try {
  Write-Host 'NexStyle UAT-1 | admin@nexstyle-manual.test'
  Write-Host 'Enter a new synthetic password (12-72 UTF-8 bytes, with uppercase, lowercase, and a number).'
  $first = Read-Host 'New manual-testing administrator password' -AsSecureString
  $second = Read-Host 'Confirm the new password' -AsSecureString
  $firstBuffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($first)
  $secondBuffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($second)
  $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($firstBuffer)
  if ($password -cne [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secondBuffer)) {
    throw 'Passwords did not match. No changes were made.'
  }
  @{ administratorPassword = $password } | ConvertTo-Json -Compress |
    & node (Join-Path $PSScriptRoot 'manual-testing.mjs') provision
  if ($LASTEXITCODE -ne 0) { throw 'Manual-testing provisioning stopped. Review the status above.' }
} finally {
  if ($firstBuffer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($firstBuffer) }
  if ($secondBuffer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secondBuffer) }
  if ($first) { $first.Dispose() }
  if ($second) { $second.Dispose() }
  Remove-Variable password -ErrorAction SilentlyContinue
}
