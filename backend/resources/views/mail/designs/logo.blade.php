{{--
  The logo at the top, with or without the name next to it. From the design: $size (height), $radius, $nameStyle,
  $above (the name goes under the logo, everything centred).
--}}
@php
    $logo = $mail['logo'];
    $height = $logo['size'] ?? $size;
    $width = (int) round($height * $logo['ratio']);
    if ($width > 480) {
        [$width, $height] = [480, (int) round(480 / $logo['ratio'])];
    }
    $side = $logo['align'] ?? ($above ? 'center' : 'left');
    // The SkillSphere logo is drawn for a white square; your own logo is shown as it is.
    $corner = $logo['own'] ? '' : " border-radius: {$radius}px; background-color: #FFFFFF;";
@endphp
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="{{ $side }}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
<tr>
<td align="center"><img src="{{ $logo['src'] }}" width="{{ $width }}" height="{{ $height }}" alt="{{ $logo['name'] ? '' : 'SkillSphere' }}" style="display: block; border: 0; width: {{ $width }}px; max-width: 100%; height: {{ $logo['own'] ? 'auto' : $height.'px' }};{{ $corner }}"></td>
@if ($logo['name'])
@if ($above)
</tr>
<tr>
<td align="center" style="padding-top: 12px; {{ $nameStyle }}">SkillSphere</td>
@else
<td style="padding-left: 11px; {{ $nameStyle }}">SkillSphere</td>
@endif
@endif
</tr>
</table>
</td>
</tr>
</table>
