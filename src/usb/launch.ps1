# AiUsb — uruchamia lokalne AI z pendrive'a (Windows)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$engine = Join-Path $root 'engine\windows-x64\llama-server.exe'
if (-not (Test-Path $engine)) {
  [System.Windows.Forms.MessageBox]::Show('Na tym pendrivie nie ma wersji dla Windowsa. Utwórz go ponownie w AiUsb z opcją Windows.', 'AiUsb') | Out-Null
  exit 1
}
function Test-Free($p) { try { $l = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $p); $l.Start(); $l.Stop(); $true } catch { $false } }
$port = 8765
while (-not (Test-Free $port)) { $port++ }
$url = "http://127.0.0.1:$port/"
$log = Join-Path $env:TEMP 'aiusb.log'

$proc = Start-Process -FilePath $engine -WorkingDirectory $root -WindowStyle Hidden -PassThru `
  -RedirectStandardError $log -RedirectStandardOutput (Join-Path $env:TEMP 'aiusb.out.log') `
  -ArgumentList @('--models-dir','models','--models-max','1','--path','ui','--host','127.0.0.1','--port',"$port",'-c','8192','--jinja')

$ni = New-Object System.Windows.Forms.NotifyIcon
$ni.Icon = New-Object System.Drawing.Icon (Join-Path $root 'icon.ico')
$ni.Text = 'AiUsb — uruchamianie…'
$ni.Visible = $true

$ok = $false
for ($i = 0; $i -lt 120; $i++) {
  if ($proc.HasExited) { break }
  try { Invoke-WebRequest -UseBasicParsing -Uri ($url + 'health') -TimeoutSec 1 | Out-Null; $ok = $true; break } catch { Start-Sleep -Milliseconds 500 }
}
if (-not $ok) {
  $ni.Visible = $false
  [System.Windows.Forms.MessageBox]::Show("Nie udało się uruchomić silnika AI.`nSzczegóły: $log", 'AiUsb', 'OK', 'Error') | Out-Null
  if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force }
  exit 1
}

Start-Process $url
$quit = {
  $ni.Visible = $false
  if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
  [System.Windows.Forms.Application]::Exit()
}
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$menu.Items.Add('Otwórz czat AiUsb').add_Click({ Start-Process $url }) | Out-Null
$menu.Items.Add('-') | Out-Null
$menu.Items.Add('Zamknij AiUsb').add_Click($quit) | Out-Null
$ni.ContextMenuStrip = $menu
$ni.Text = 'AiUsb — działa'
$ni.add_DoubleClick({ Start-Process $url })
$ni.ShowBalloonTip(4000, 'AiUsb działa', 'Czat otworzył się w przeglądarce. Ikona w zasobniku → Zamknij AiUsb.', 'Info')

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 2000
$timer.add_Tick({ if ($proc.HasExited) { & $quit } })
$timer.Start()
[System.Windows.Forms.Application]::Run()
