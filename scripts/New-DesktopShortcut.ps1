[CmdletBinding()]
param([switch]$Launch)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root 'Release'
$exe = Get-Item -LiteralPath (Join-Path $release 'Yikim.exe')
$icon = Get-Item -LiteralPath (Join-Path $release 'Yikim.ico')
$desktop = [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
if ([string]::IsNullOrWhiteSpace($desktop) -or -not (Test-Path -LiteralPath $desktop -PathType Container)) {
    throw 'The Windows desktop known folder is unavailable.'
}
$name = 'Y' + [char]0x0131 + 'k' + [char]0x0131 + 'm'
$shortcutPath = Join-Path $desktop ($name + '.lnk')
$wsh = New-Object -ComObject WScript.Shell
$link = $wsh.CreateShortcut($shortcutPath)
$link.TargetPath = $exe.FullName
$link.WorkingDirectory = $exe.DirectoryName
$link.IconLocation = $icon.FullName + ',0'
$link.Description = $name + ' ' + [char]0x2014 + ' The Art of Destruction'
$link.WindowStyle = 1
$link.Save()
$verified = $wsh.CreateShortcut($shortcutPath)
if ($verified.TargetPath -ne $exe.FullName -or $verified.WorkingDirectory -ne $exe.DirectoryName -or
    $verified.IconLocation -ne ($icon.FullName + ',0') -or -not (Test-Path -LiteralPath $shortcutPath -PathType Leaf)) {
    throw 'The saved shortcut does not match its release files.'
}
[pscustomobject]@{ Shortcut = $shortcutPath; Target = $verified.TargetPath; WorkingDirectory = $verified.WorkingDirectory; Icon = $verified.IconLocation }
if ($Launch) { Start-Process -FilePath $shortcutPath }
