param([switch]$UsePreparedLocalInput)
$ErrorActionPreference='Stop'
$backend=Split-Path $PSScriptRoot -Parent
$keys=@('ADMIN_SEED_PASSWORD','STAFF_ORDERS_SEED_PASSWORD','STAFF_SUPPORT_SEED_PASSWORD')
$privateInput=Join-Path $backend 'commerce-baseline\.runtime\final-testing-step8b-20261202\passwords.dpapi.private.json'
try {
  if($UsePreparedLocalInput){
    if(-not(Test-Path -LiteralPath $privateInput)){throw 'Complete the local masked password window first. Do not send passwords in chat.'}
    $encrypted=Get-Content -Raw -LiteralPath $privateInput | ConvertFrom-Json
  }
  foreach($key in $keys){
    if($UsePreparedLocalInput){$secure=ConvertTo-SecureString $encrypted.$key}
    else{$secure=Read-Host "NEW private password for $key (12-72 UTF-8 bytes, distinct; no former seed password)" -AsSecureString}
    $buffer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try{[Environment]::SetEnvironmentVariable($key,[Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer),'Process')}
    finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer);$secure.Dispose()}
  }
  & node (Join-Path $PSScriptRoot 'final-testing.mjs') seed-foundation --apply=nexstyle_final_testing
  if($LASTEXITCODE -ne 0){throw 'Initialization stopped. Existing records were not overwritten; inspect the guarded validation.'}
  if($UsePreparedLocalInput){Remove-Item -LiteralPath $privateInput}
} finally {
  foreach($key in $keys){[Environment]::SetEnvironmentVariable($key,$null,'Process')}
}
