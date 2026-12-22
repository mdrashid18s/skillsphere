{{-- Light text on a night-blue card. --}}
@php
    $page = '#0B1120';
    $faint = '#94A3B8';
    $c = $mail['color'];
    $look = ['ink' => '#D5DCE8', 'strong' => '#FFFFFF', 'muted' => '#A3B0C5', 'line' => '#2C3854', 'box' => '#1F2A44', 'border' => '1px solid #3A486B', 'codeInk' => '#FFFFFF', 'accent' => $c['night'], 'on' => $c['nightOn'], 'link' => '#A9BAFF', 'align' => 'left', 'pill' => '12px'];
@endphp
@extends('mail.designs.shell')
@section('card')
<tr>
<td class="pad" bgcolor="#151E33" style="padding: 34px 40px 24px; background-color: #151E33; border-top: 4px solid {{ $c['night'] }}; border-radius: 22px;">
@include('mail.designs.logo', ['size' => 40, 'radius' => 11, 'above' => false, 'nameStyle' => 'font-size: 18px; font-weight: 800; color: #FFFFFF;'])
@include('mail.designs.icon', ['square' => $c['night'], 'on' => $c['nightOn'], 'titleColor' => '#FFFFFF', 'titleSize' => 30, 'titleLine' => $mail['heading']->line($look), 'top' => 26, 'bottom' => 18])
@include('mail.designs.content')
</td>
</tr>
@endsection
