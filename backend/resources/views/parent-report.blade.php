<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>{{ $title }} · SkillSphere</title>
    {{-- Link preview (WhatsApp, email apps): a large picture of the report under the message. --}}
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SkillSphere">
    <meta property="og:title" content="{{ $title }}">
    <meta property="og:description" content="{{ $live ? 'Tests, marks and topics to practise. Tap to open the full report (PDF).' : 'This report link has expired.' }}">
    <meta property="og:url" content="{{ url()->current() }}">
    @if ($imageUrl)
        <meta property="og:image" content="{{ $imageUrl }}">
        <meta property="og:image:type" content="image/jpeg">
        <meta property="og:image:width" content="1200">
        <meta property="og:image:height" content="630">
        <meta property="og:image:alt" content="{{ $title }}">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:image" content="{{ $imageUrl }}">
    @else
        <meta property="og:image" content="{{ asset('logo.png') }}">
    @endif
    <style>
        :root { --navy: #1C2541; --royal: #3E55C8; --ink: #18202F; --muted: #5b6478; --line: #E3E7F1; --bg: #F5F7FB; }
        * { box-sizing: border-box; }
        body { margin: 0; background: var(--bg); color: var(--ink); font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
        .wrap { max-width: 720px; margin: 0 auto; padding: 24px 16px 40px; }
        .brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 18px; color: var(--navy); text-decoration: none; }
        .brand img { width: 36px; height: 36px; border-radius: 10px; }
        .card { margin-top: 18px; background: #fff; border: 1px solid var(--line); border-radius: 20px; overflow: hidden; box-shadow: 0 12px 28px -18px rgba(28, 37, 65, .35); }
        .card img.report { display: block; width: 100%; height: auto; border-bottom: 1px solid var(--line); }
        .body { padding: 20px; }
        h1 { margin: 0; font-size: 22px; line-height: 1.25; }
        p { margin: 8px 0 0; color: var(--muted); font-size: 15px; line-height: 1.5; }
        .btn { display: block; margin-top: 18px; padding: 14px 18px; border-radius: 14px; background: var(--navy); color: #fff; font-weight: 700; font-size: 16px; text-align: center; text-decoration: none; }
        .btn:hover { background: var(--royal); }
        .note { margin-top: 12px; font-size: 13px; text-align: center; }
    </style>
</head>
<body>
<main class="wrap">
    <span class="brand"><img src="{{ asset('logo.png') }}" alt=""> SkillSphere</span>
    <div class="card">
        @if ($live)
            @if ($imageUrl)
                <img class="report" src="{{ $imageUrl }}" alt="{{ $title }}" width="1200" height="630">
            @endif
            <div class="body">
                <h1>{{ $title }}</h1>
                <p>Tests taken, marks, the overall percentage and the topics to practise next. Open the full report below.</p>
                <a class="btn" href="{{ $pdfUrl }}">Open full report (PDF)</a>
                <p class="note">This link works until {{ $expiresAt?->timezone('Asia/Kolkata')->format('j M Y') }}. Only study numbers are shared.</p>
            </div>
        @else
            <div class="body">
                <h1>This report link has expired</h1>
                <p>Report links work for {{ \App\Http\Controllers\ParentReportController::PDF_DAYS }} days. Please ask the school for a new one.</p>
            </div>
        @endif
    </div>
</main>
</body>
</html>
