<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>{{ $brand['title'] }}</title>
<style>
body { margin: 0; min-height: 100vh; display: grid; place-content: center; justify-items: center; gap: 20px; padding: 24px; box-sizing: border-box; background: {{ $brand['colours']['ground'] }}; color: {{ $brand['colours']['ink'] }}; font: 17px/1.6 "Google Sans", "Noto Sans Bengali", sans-serif; text-align: center; }
a { display: block; background: {{ $brand['colours']['accent'] }}; color: #14262b; font-weight: 700; padding: 14px 28px; border-radius: 6px; text-decoration: none; }
</style>
</head>
<body>
<img src="{{ $brand['pictures']['icon'] ?? $brand['pictures']['mark'] }}" width="72" height="72" alt="">
<p>{{ str_contains($to, 'code=') ? 'হয়ে গেছে। এখন অ্যাপে ফিরে যান।' : 'ঢোকা যায়নি। অ্যাপে ফিরে আবার চেষ্টা করুন।' }}</p>
<a href="{{ $to }}">অ্যাপ খুলুন</a>
<script>location.href = @json($to)</script>
</body>
</html>
