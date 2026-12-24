# Renders the first page of a PDF with the PDF engine built into Windows: render.ps1 in.pdf out.png width
param([string]$In, [string]$Out, [int]$Width = 2400)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$ext = [System.WindowsRuntimeSystemExtensions].GetMethods()
$op = ($ext | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$act = ($ext | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
function Wait-Op($o, $t) { $k = $op.MakeGenericMethod($t).Invoke($null, @($o)); $k.Wait(); $k.Result }
$f = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path $In).Path)) ([Windows.Storage.StorageFile])
$d = Wait-Op ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($f)) ([Windows.Data.Pdf.PdfDocument])
"pages $($d.PageCount)"
$p = $d.GetPage(0); "size $($p.Size.Width) x $($p.Size.Height)"
$s = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
$o = New-Object Windows.Data.Pdf.PdfPageRenderOptions; $o.DestinationWidth = $Width
$k = $act.Invoke($null, @($p.RenderToStreamAsync($s, $o))); $k.Wait()
$r = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($s)
$w = [System.IO.File]::Create($Out); $r.CopyTo($w); $w.Close()
