{{-- The icon beside the heading, on a rounded square: $square, $on, $titleColor, $titleSize, $titleLine, $top, $bottom. --}}
@php
    $align = $mail['heading']->align($look['align']);
    $outerAlign = str_replace('justify', 'left', $align);
@endphp
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="{{ $outerAlign }}" style="padding-top: {{ $top }}px;{{ $bottom ? " padding-bottom: {$bottom}px;" : '' }}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
<tr>
@if ($mail['icon'])
<td align="center" valign="middle" width="46" height="46" bgcolor="{{ $square }}" style="width: 46px; height: 46px; background-color: {{ $square }}; border-radius: 13px;"><img src="cid:{{ \App\Listeners\EmbedMailImages::icon($mail['icon'], $on === '#FFFFFF') }}" width="24" height="24" alt="" style="display: block; margin: 0 auto; border: 0; width: 24px; height: 24px;"></td>
@endif
<td valign="middle" style="{{ $mail['icon'] ? 'padding-left: 14px;' : '' }} text-align: {{ $align }};">
<h1 class="title" style="margin: 0; text-align: {{ $align }}; font-size: {{ $titleSize }}px; line-height: 1.2; font-weight: 800; letter-spacing: -0.5px; color: {{ $titleColor }};">{{ $titleLine }}</h1>
</td>
</tr>
</table>
</td>
</tr>
</table>
