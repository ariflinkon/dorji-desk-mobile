<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="{{ $brand['colours']['main'] }}">
<meta name="robots" content="noindex">
<title>{{ $brand['title'] }}</title>
<link rel="icon" href="{{ $brand['pictures']['icon'] ?? $brand['pictures']['mark'] }}">
@if ($brand['pictures']['app'])<link rel="apple-touch-icon" href="{{ $brand['pictures']['app'] }}">
@endif
<link rel="manifest" href="{{ url('manifest.webmanifest') }}">
@foreach ($files['css'] ?? [] as $css)
<link rel="stylesheet" href="{{ asset("build/$css") }}">
@endforeach
</head>
<body>
<div id="app"></div>
<noscript>এই পাতা চালাতে JavaScript চালু করুন।</noscript>
<script type="application/json" id="given">@json(['base' => rtrim(url('/'), '/'), 'brand' => $brand], JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)</script>
<script type="module" src="{{ asset('build/'.$files['file']) }}"></script>
</body>
</html>
