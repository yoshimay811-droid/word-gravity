# verify-tabbar-icons.ps1
# 校验 assets/tabbar 下 8 个图标是否到位、命名正确、是合法 PNG
$expected = @(
  'home.png','home-active.png',
  'book.png','book-active.png',
  'gravity.png','gravity-active.png',
  'stats.png','stats-active.png'
)
$dir = Join-Path $PSScriptRoot '..\miniprogram\assets\tabbar'

Write-Host '=== 目录现有文件 ==='
Get-ChildItem $dir -File | Select-Object Name, Length | Format-Table -AutoSize

Write-Host '=== 逐项校验 ==='
$allOk = $true
foreach ($f in $expected) {
  $p = Join-Path $dir $f
  if (-not (Test-Path $p)) {
    Write-Host "$f : 缺失"
    $allOk = $false
    continue
  }
  $bytes = [System.IO.File]::ReadAllBytes($p)
  $len = $bytes.Length
  $isPng = ($len -gt 8 -and $bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50 -and $bytes[2] -eq 0x4E -and $bytes[3] -eq 0x47)
  $w = 0; $h = 0
  if ($isPng -and $len -ge 24) {
    $w = ($bytes[16] -shl 24) -bor ($bytes[17] -shl 16) -bor ($bytes[18] -shl 8) -bor $bytes[19]
    $h = ($bytes[20] -shl 24) -bor ($bytes[21] -shl 16) -bor ($bytes[22] -shl 8) -bor $bytes[23]
  }
  if ($isPng) {
    Write-Host "$f : OK, ${w}x${h}, ${len} 字节"
  } else {
    $hex = '{0:X2} {1:X2} {2:X2} {3:X2}' -f $bytes[0], $bytes[1], $bytes[2], $bytes[3]
    Write-Host "$f : 警告 非PNG (首字节: $hex), $([math]::Round($len/1024,1)) KB"
    $allOk = $false
  }
}
if ($allOk) { Write-Host '=== 全部 8 个图标校验通过 ===' } else { Write-Host '=== 存在异常，请检查 ===' }
