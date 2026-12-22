{{-- White, with a thin coloured line on top and a lot of space. --}}
@php
    $page = '#FFFFFF';
    $faint = '#69748A';
    $c = $mail['color'];
    $look = ['ink' => '#3A4458', 'strong' => '#18202F', 'muted' => '#69748A', 'line' => '#E4E8EF', 'box' => '#F6F7FA', 'border' => '1px solid #E4E8EF', 'codeInk' => '#18202F', 'accent' => $c['base'], 'on' => $c['on'], 'link' => $c['text'], 'align' => 'left', 'pill' => '8px'];
@endphp
@extends('mail.designs.shell')
@section('card')
<tr>
<td bgcolor="{{ $c['base'] }}" height="5" style="height: 5px; font-size: 0; line-height: 0; background-color: {{ $c['base'] }}; border-radius: 5px;">&nbsp;</td>
</tr>
<tr>
<td class="pad" style="padding: 30px 32px 22px;">
@include('mail.designs.logo', ['size' => 34, 'radius' => 9, 'above' => false, 'nameStyle' => 'font-size: 16px; font-weight: 800; color: #18202F;'])
@include('mail.designs.icon', ['square' => $c['base'], 'on' => $c['on'], 'titleColor' => '#18202F', 'titleSize' => 28, 'titleLine' => $mail['heading']->line($look), 'top' => 26, 'bottom' => 18])
@include('mail.designs.content')
</td>
</tr>
@endsection
