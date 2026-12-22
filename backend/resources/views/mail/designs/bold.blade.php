{{-- A strong coloured header with the heading in it. --}}
@php
    $page = '#EDF0F6';
    $faint = '#69748A';
    $c = $mail['color'];
    $look = ['ink' => '#333F55', 'strong' => '#18202F', 'muted' => '#69748A', 'line' => '#E1E6EF', 'box' => $c['tint'], 'border' => '1px solid '.$c['tint'], 'codeInk' => $c['text'], 'accent' => $c['base'], 'on' => $c['on'], 'link' => $c['text'], 'align' => 'left', 'pill' => '12px'];
@endphp
@extends('mail.designs.shell')
@section('card')
<tr>
<td class="pad" bgcolor="{{ $c['base'] }}" style="padding: 30px 40px 34px; background-color: {{ $c['base'] }}; border-radius: 22px 22px 0 0;">
@include('mail.designs.logo', ['size' => 40, 'radius' => 11, 'above' => false, 'nameStyle' => "font-size: 18px; font-weight: 800; color: {$c['on']};"])
@include('mail.designs.icon', ['square' => $c['glow'], 'on' => $c['on'], 'titleColor' => $c['on'], 'titleSize' => 30, 'titleLine' => $mail['heading']->line(['link' => $c['on']] + $look), 'top' => 26, 'bottom' => 0])
</td>
</tr>
<tr>
<td class="pad" bgcolor="#FFFFFF" style="padding: 32px 40px 24px; background-color: #FFFFFF; border-radius: 0 0 22px 22px;">
@include('mail.designs.content')
</td>
</tr>
@endsection
