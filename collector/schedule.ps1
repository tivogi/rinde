# Registers the daily run for the current user. Remove it with: .\schedule.ps1 -Remove
param([switch]$Remove)
# The task keeps the first name of the project, so nobody ends up with two of them.
$name = 'Ticket Largo price collector'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; return }
$python = Join-Path $PSScriptRoot '.venv\Scripts\pythonw.exe'
if (-not (Test-Path $python)) { throw 'Run "uv sync" in this folder first.' }
$action = New-ScheduledTaskAction -Execute $python -Argument '-m collector' -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -Daily -At 19:00
# StartWhenAvailable runs a missed day as soon as the computer is on again.
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 3) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Force `
    -Description 'Saves the supermarket prices published by SEPA before they are overwritten each week.' | Out-Null
Get-ScheduledTask -TaskName $name | Select-Object TaskName, State
