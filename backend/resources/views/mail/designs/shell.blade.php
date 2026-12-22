{{-- The page around every design. $page: background colour. $faint: footer text colour. --}}
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>{{ $mail['subject'] }}</title>
<style>
td, th, p, h1, h2, h3, li { font-family: {!! $mail['font'] !!}; }
@media only screen and (max-width: 600px) {
.pad { padding-left: 22px !important; padding-right: 22px !important; }
.title { font-size: 24px !important; }
.code { font-size: 28px !important; letter-spacing: 6px !important; }
}
</style>
</head>
<body style="margin: 0; padding: 0; background-color: {{ $page }}; font-family: {{ $mail['font'] }}; -webkit-text-size-adjust: 100%;">
{{-- The grey line next to the subject in the inbox. --}}
<div style="display: none; max-height: 0; overflow: hidden; opacity: 0;">{{ $mail['heading']->text() }} · SkillSphere</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: {{ $page }};">
<tr>
<td align="center" style="padding: 28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; border-collapse: separate;">
@yield('card')
<tr>
<td align="center" style="padding: 22px 16px 4px; font-size: 12.5px; line-height: 1.6; color: {{ $faint }};">
© {{ date('Y') }} <a href="{{ config('app.frontend_url') }}" style="color: {{ $faint }}; text-decoration: underline;">SkillSphere</a>. All rights reserved.
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>
