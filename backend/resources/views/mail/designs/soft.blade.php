{{-- Round and friendly: everything centred on a pale background. --}}
@php
    $c = $mail['color'];
    $page = $c['tint'];
    $faint = '#69748A';
    $look = ['ink' => '#3A4458', 'strong' => '#18202F', 'muted' => '#69748A', 'line' => '#E4E8EF', 'box' => $c['tint'], 'border' => '2px dashed '.$c['text'], 'codeInk' => $c['text'], 'accent' => $c['base'], 'on' => $c['on'], 'link' => $c['text'], 'align' => 'center', 'pill' => '40px'];
@endphp
@extends('mail.designs.shell')
@section('card')
<tr>
<td class="pad" align="center" bgcolor="#FFFFFF" style="padding: 40px 44px 26px; background-color: #FFFFFF; border-radius: 32px;">
@include('mail.designs.logo', ['size' => 48, 'radius' => 15, 'above' => true, 'nameStyle' => "font-size: 14px; font-weight: 700; color: {$c['text']};"])
@include('mail.designs.icon', ['square' => $c['base'], 'on' => $c['on'], 'titleColor' => '#18202F', 'titleSize' => 28, 'titleLine' => $mail['heading']->line($look), 'top' => 22, 'bottom' => 18])
@include('mail.designs.content')
</td>
</tr>
@endsection
