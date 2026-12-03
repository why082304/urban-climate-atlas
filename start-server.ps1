# Local static file server for the WebGIS project.
# Uses Windows PowerShell and .NET only; Python/Node.js are not required.

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$listener = $null
$port = 0

Write-Host ''
Write-Host '==============================================' -ForegroundColor DarkCyan
Write-Host '  China Urban Climate Atlas - Local Server' -ForegroundColor Cyan
Write-Host '==============================================' -ForegroundColor DarkCyan
Write-Host ''

# Try the default port, then a small range of alternatives if it is occupied.
for ($candidate = 8765; $candidate -le 8780; $candidate++) {
    $testListener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, [int]$candidate)
    try {
        $testListener.Start()
        $listener = $testListener
        $port = $candidate
        break
    }
    catch {
        try { $testListener.Stop() } catch {}
    }
}

if ($null -eq $listener) {
    Write-Host '[ERROR] Could not find a free local port between 8765 and 8780.' -ForegroundColor Red
    Write-Host 'Close another local web server and try again.' -ForegroundColor Yellow
    Read-Host 'Press Enter to exit'
    exit 1
}

$url = "http://127.0.0.1:$port/"
Write-Host "Project folder: $root" -ForegroundColor Gray
Write-Host "WebGIS address: $url" -ForegroundColor Green
Write-Host 'A browser tab will open automatically.' -ForegroundColor Gray
Write-Host 'Keep this window open while using the map.' -ForegroundColor Yellow
Write-Host 'Press Ctrl+C in this window to stop the server.' -ForegroundColor Gray
Write-Host ''

try {
    Start-Process $url
} catch {
    Write-Host "Could not open the browser automatically. Open this address manually: $url" -ForegroundColor Yellow
}

function Get-ContentType([string]$path) {
    $ext = [System.IO.Path]::GetExtension($path).ToLowerInvariant()
    switch ($ext) {
        '.html'    { return 'text/html; charset=utf-8' }
        '.htm'     { return 'text/html; charset=utf-8' }
        '.js'      { return 'text/javascript; charset=utf-8' }
        '.mjs'     { return 'text/javascript; charset=utf-8' }
        '.css'     { return 'text/css; charset=utf-8' }
        '.json'    { return 'application/json; charset=utf-8' }
        '.geojson' { return 'application/geo+json; charset=utf-8' }
        '.gz'      { return 'application/gzip' }
        '.png'     { return 'image/png' }
        '.jpg'     { return 'image/jpeg' }
        '.jpeg'    { return 'image/jpeg' }
        '.webp'    { return 'image/webp' }
        '.gif'     { return 'image/gif' }
        '.svg'     { return 'image/svg+xml' }
        '.xml'     { return 'application/xml; charset=utf-8' }
        '.txt'     { return 'text/plain; charset=utf-8' }
        '.md'      { return 'text/markdown; charset=utf-8' }
        '.ico'     { return 'image/x-icon' }
        default    { return 'application/octet-stream' }
    }
}

function Write-HttpResponse($stream, [int]$statusCode, [string]$reason, [string]$contentType, [byte[]]$body, [bool]$headOnly) {
    $headers = "HTTP/1.1 $statusCode $reason`r`n" +
               "Content-Type: $contentType`r`n" +
               "Content-Length: $($body.Length)`r`n" +
               "Cache-Control: no-cache`r`n" +
               "X-Content-Type-Options: nosniff`r`n" +
               "Connection: close`r`n`r`n"
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($headers)
    $stream.Write($headerBytes, 0, $headerBytes.Length)
    if (-not $headOnly -and $body.Length -gt 0) {
        $stream.Write($body, 0, $body.Length)
    }
    $stream.Flush()
}

$notFoundBody = [System.Text.Encoding]::UTF8.GetBytes('404 - File not found')
$badRequestBody = [System.Text.Encoding]::UTF8.GetBytes('400 - Bad request')
$forbiddenBody = [System.Text.Encoding]::UTF8.GetBytes('403 - Forbidden')
$methodBody = [System.Text.Encoding]::UTF8.GetBytes('405 - Method not allowed')
$rootPrefix = $root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar

try {
    while ($true) {
        $client = $null
        $reader = $null
        try {
            $client = $listener.AcceptTcpClient()
            $client.ReceiveTimeout = 10000
            $client.SendTimeout = 10000
            $stream = $client.GetStream()
            $stream.ReadTimeout = 10000

            $reader = [System.IO.StreamReader]::new($stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
            $requestLine = $reader.ReadLine()
            if ([string]::IsNullOrWhiteSpace($requestLine)) { continue }

            # Consume request headers. The server only needs GET and HEAD for static assets.
            while ($true) {
                $headerLine = $reader.ReadLine()
                if ($null -eq $headerLine -or $headerLine.Length -eq 0) { break }
            }

            $parts = $requestLine.Split(' ')
            if ($parts.Length -lt 2) {
                Write-HttpResponse $stream 400 'Bad Request' 'text/plain; charset=utf-8' $badRequestBody $false
                continue
            }

            $method = $parts[0].ToUpperInvariant()
            $headOnly = ($method -eq 'HEAD')
            if ($method -ne 'GET' -and -not $headOnly) {
                Write-HttpResponse $stream 405 'Method Not Allowed' 'text/plain; charset=utf-8' $methodBody $false
                continue
            }

            $rawPath = ($parts[1] -split '\?', 2)[0]
            try {
                $decodedPath = [System.Uri]::UnescapeDataString($rawPath)
            } catch {
                Write-HttpResponse $stream 400 'Bad Request' 'text/plain; charset=utf-8' $badRequestBody $headOnly
                continue
            }

            if ($decodedPath -eq '/') { $decodedPath = '/index.html' }
            $relativePath = $decodedPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)
            $filePath = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $relativePath))

            # Prevent requests from escaping the project directory.
            if (-not $filePath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
                Write-HttpResponse $stream 403 'Forbidden' 'text/plain; charset=utf-8' $forbiddenBody $headOnly
                continue
            }

            if (-not [System.IO.File]::Exists($filePath)) {
                Write-HttpResponse $stream 404 'Not Found' 'text/plain; charset=utf-8' $notFoundBody $headOnly
                continue
            }

            $body = [System.IO.File]::ReadAllBytes($filePath)
            $contentType = Get-ContentType $filePath
            Write-HttpResponse $stream 200 'OK' $contentType $body $headOnly
        }
        catch [System.IO.IOException] {
            # Browsers may close speculative connections; this is not fatal.
        }
        catch {
            Write-Host ("[WARN] Request failed: " + $_.Exception.Message) -ForegroundColor Yellow
        }
        finally {
            if ($null -ne $reader) { $reader.Dispose() }
            if ($null -ne $client) { $client.Close() }
        }
    }
}
finally {
    if ($null -ne $listener) { $listener.Stop() }
}
