$root = $PSScriptRoot
$port = 8000
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()
Write-Host "Sirviendo $root en http://localhost:$port/"

$mimeTypes = @{
  ".html" = "text/html"; ".htm" = "text/html"
  ".json" = "application/json"
  ".jpg" = "image/jpeg"; ".jpeg" = "image/jpeg"
  ".png" = "image/png"
  ".avif" = "image/avif"
  ".css" = "text/css"
  ".js" = "application/javascript"
}

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $request = $context.Request
  $response = $context.Response
  $localPath = $request.Url.LocalPath

  if ($request.HttpMethod -eq "POST" -and $localPath -eq "/guardar-equipos") {
    try {
      $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
      $body = $reader.ReadToEnd()
      $reader.Close()
      $null = $body | ConvertFrom-Json -ErrorAction Stop
      $jsonPath = Join-Path $root "data\equipos.json"
      [System.IO.File]::WriteAllText($jsonPath, $body, [System.Text.Encoding]::UTF8)
      $response.ContentType = "application/json"
      $okBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
      $response.ContentLength64 = $okBytes.Length
      $response.OutputStream.Write($okBytes, 0, $okBytes.Length)
    } catch {
      $response.StatusCode = 400
      $errBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":false,"error":"JSON inválido"}')
      $response.ContentType = "application/json"
      $response.ContentLength64 = $errBytes.Length
      $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
    }
    $response.OutputStream.Close()
    continue
  }

  if ($localPath -eq "/") { $localPath = "/index.html" }
  $filePath = Join-Path $root ($localPath.TrimStart("/"))

  if (Test-Path $filePath -PathType Leaf) {
    $ext = [System.IO.Path]::GetExtension($filePath)
    $contentType = $mimeTypes[$ext]
    if (-not $contentType) { $contentType = "application/octet-stream" }
    $bytes = [System.IO.File]::ReadAllBytes($filePath)
    $response.ContentType = $contentType
    $response.ContentLength64 = $bytes.Length
    $response.OutputStream.Write($bytes, 0, $bytes.Length)
  } else {
    $response.StatusCode = 404
  }
  $response.OutputStream.Close()
}
