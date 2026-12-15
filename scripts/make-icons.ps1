# Генерирует PNG-иконки PWA в assets/icons/ средствами System.Drawing (без npm-зависимостей).
# Запуск:  powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'assets\icons'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$from = [System.Drawing.ColorTranslator]::FromHtml('#38bdf8')
$to = [System.Drawing.ColorTranslator]::FromHtml('#10b981')

function New-SpineUpIcon {
  param([int]$Size, [string]$OutPath, [bool]$Rounded)

  $bmp = [System.Drawing.Bitmap]::new($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)

  $rect = [System.Drawing.Rectangle]::new(0, 0, $Size, $Size)
  $grad = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect, $from, $to, [float]45)

  if ($Rounded) {
    $radius = [int]($Size * 0.22)
    $d = $radius * 2
    $shape = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $shape.AddArc(0, 0, $d, $d, 180, 90)
    $shape.AddArc($Size - $d, 0, $d, $d, 270, 90)
    $shape.AddArc($Size - $d, $Size - $d, $d, $d, 0, 90)
    $shape.AddArc(0, $Size - $d, $d, $d, 90, 90)
    $shape.CloseFigure()
    $g.FillPath($grad, $shape)
    $shape.Dispose()
  } else {
    $g.FillRectangle($grad, $rect)
  }

  # Стрелка вверх — тот же символ, что у бренда в шапке приложения
  $white = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(252, 255, 255, 255))
  $cx = [float]($Size / 2.0)

  $head = @(
    [System.Drawing.PointF]::new($cx, [float]($Size * 0.20)),
    [System.Drawing.PointF]::new([float]($cx - $Size * 0.21), [float]($Size * 0.50)),
    [System.Drawing.PointF]::new([float]($cx + $Size * 0.21), [float]($Size * 0.50))
  )
  $g.FillPolygon($white, [System.Drawing.PointF[]]$head)

  $shaftW = [float]($Size * 0.135)
  $shaftX = [float]($cx - $shaftW / 2)
  $g.FillRectangle($white, $shaftX, [float]($Size * 0.46), $shaftW, [float]($Size * 0.315))

  # Две «прорези» — намёк на позвонки
  $notch = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(46, 15, 23, 42))
  $notchH = [float]($Size * 0.028)
  foreach ($y in @(0.585, 0.665)) {
    $g.FillRectangle($notch, $shaftX, [float]($Size * $y), $shaftW, $notchH)
  }

  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)

  $notch.Dispose(); $white.Dispose(); $grad.Dispose(); $g.Dispose(); $bmp.Dispose()

  $kb = (Get-Item $OutPath).Length / 1KB
  Write-Output ("{0}: {1}x{1}, {2:N1} КБ" -f (Split-Path -Leaf $OutPath), $Size, $kb)
}

New-SpineUpIcon -Size 192 -OutPath (Join-Path $outDir 'icon-192.png') -Rounded $true
New-SpineUpIcon -Size 512 -OutPath (Join-Path $outDir 'icon-512.png') -Rounded $false
