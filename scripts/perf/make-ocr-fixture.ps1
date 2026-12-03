# Regenerate the OCR test fixture PNG (white background, large black text).
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 900, 220
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$f = New-Object System.Drawing.Font('Arial', 42)
$g.DrawString('HELLO BLIP OFFLINE 2026', $f, [System.Drawing.Brushes]::Black, 15, 60)
$bmp.Save("$PSScriptRoot\ocr-fixture.png", [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output "fixture written: $PSScriptRoot\ocr-fixture.png"
