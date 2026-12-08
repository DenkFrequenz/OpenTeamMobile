param(
    [Parameter(Mandatory=$true)][string]$Adb,
    [string]$Serial='emulator-5556',
    [string]$OutputDirectory=(Join-Path $PSScriptRoot '../verification/startup-android'),
    [switch]$Offline,
    [switch]$SignedIn
)
$ErrorActionPreference='Stop'
function Android { $result=& $Adb -s $Serial @args; if($LASTEXITCODE -ne 0){throw "adb failed ($LASTEXITCODE): $($args -join ' ')"}; return $result }
if ((Android shell getprop ro.kernel.qemu).Trim() -ne '1') { throw 'This check requires a disposable emulator' }
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$OutputDirectory=(Resolve-Path $OutputDirectory).Path
$label=if($Offline){'offline'}elseif($SignedIn){'signed-in'}else{'online'}
$expected=if($SignedIn){'Übersicht|Deine Chats'}else{'Serveradresse'}
try {
    if($Offline){ Android shell svc wifi disable; Android shell svc data disable }
    Android logcat -c
    $timer=[Diagnostics.Stopwatch]::StartNew()
    Android shell am start -W -S -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n de.openteam.mobile.publicapp/de.openteam.mobile.MainActivity | Out-File (Join-Path $OutputDirectory "$label-launch.txt")
    $visible=$false
    do {
        Android shell uiautomator dump /sdcard/Download/launcher-check.xml | Out-Null
        Android pull /sdcard/Download/launcher-check.xml (Join-Path $OutputDirectory "$label-window.xml") | Out-Null
        $xml=Get-Content -LiteralPath (Join-Path $OutputDirectory "$label-window.xml") -Raw
        if($xml -match $expected){$visible=$true;break}
        Start-Sleep -Milliseconds 500
    } while($timer.Elapsed.TotalSeconds -lt 30)
    $timer.Stop()
    Android shell screencap -p /sdcard/Download/launcher-check.png
    Android pull /sdcard/Download/launcher-check.png (Join-Path $OutputDirectory "$label.png") | Out-Null
    if(!$visible){throw 'Ordinary launcher did not display the usable app within 30 seconds'}
    $result=@{scenario=$label;visible=$visible;secondsUntilUiObserved=[Math]::Round($timer.Elapsed.TotalSeconds,2);instrumentation=$false;javascriptInjection=$false;version=(Android shell dumpsys package de.openteam.mobile.publicapp | Select-String 'versionName=' | Select-Object -First 1).ToString().Trim()}
    $result | ConvertTo-Json | Set-Content (Join-Path $OutputDirectory "$label-result.json")
    $result | ConvertTo-Json
} finally {
    if($Offline){ Android shell svc wifi enable; Android shell svc data enable }
}
