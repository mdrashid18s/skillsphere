{{--
  The text, code, details, button and note, the same in every design.
  $look: ink, muted, line, box (background of the code and details), accent and on (the button and its words), align, link, pill (button corners), codeInk.
--}}
{{ $mail['body']->html(['size' => 16, 'gap' => 16] + $look) }}
@if ($mail['code'])
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 8px 0 24px; border-collapse: separate;">
<tr>
<td align="center" style="padding: 22px 12px; background-color: {{ $look['box'] }}; border: {{ $look['border'] }}; border-radius: 16px;">
<span class="code" style="display: inline-block; padding-left: 10px; font-size: 36px; line-height: 1.2; font-weight: 800; letter-spacing: 10px; color: {{ $look['codeInk'] }};">{{ $mail['code'] }}</span>
</td>
</tr>
</table>
@endif
@if ($mail['details'])
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 8px 0 24px; border-collapse: separate; background-color: {{ $look['box'] }}; border-radius: 16px;">
@foreach ($mail['details'] as $label => $value)
<tr>
<td valign="top" width="36%" style="padding: 12px 8px 12px 18px; font-size: 14px; line-height: 1.5; color: {{ $look['muted'] }}; text-align: left;{{ $loop->last ? '' : ' border-bottom: 1px solid '.$look['line'].';' }}">{{ $label }}</td>
<td valign="top" style="padding: 12px 18px 12px 8px; font-size: 14px; line-height: 1.5; font-weight: 600; color: {{ $look['strong'] }}; text-align: left; word-break: break-word;{{ $loop->last ? '' : ' border-bottom: 1px solid '.$look['line'].';' }}">{!! nl2br(e($value), false) !!}</td>
</tr>
@endforeach
</table>
@endif
@if ($mail['button'])
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="{{ $look['align'] }}" style="margin: 4px {{ $look['align'] === 'center' ? 'auto' : '0' }} 26px; border-collapse: separate;">
<tr>
<td align="center" bgcolor="{{ $look['accent'] }}" style="border-radius: {{ $look['pill'] }}; background-color: {{ $look['accent'] }};">
<a href="{{ $mail['url'] }}" target="_blank" rel="noopener" style="display: inline-block; padding: 14px 30px; font-size: 15.5px; font-weight: 700; color: {{ $look['on'] }}; text-decoration: none;">{{ $mail['button'] }}</a>
</td>
</tr>
</table>
<div style="clear: both; font-size: 0; line-height: 0;">&nbsp;</div>
@endif
@if (! $mail['note']->isEmpty())
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td style="border-top: 1px solid {{ $look['line'] }}; padding-top: 18px;">
{{ $mail['note']->html(['size' => 13.5, 'gap' => 10, 'ink' => $look['muted']] + $look) }}
</td>
</tr>
</table>
@endif
