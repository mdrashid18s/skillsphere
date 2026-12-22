{{-- The same email without pictures and colours, for programs that show only text. --}}
{!! $mail['heading']->text() !!}

{!! $mail['body']->text() !!}

@if ($mail['code'])
{{ $mail['code'] }}

@endif
@foreach ($mail['details'] as $label => $value)
{!! $label !!}: {!! $value !!}
@endforeach

@if ($mail['button'])
{!! $mail['button'] !!}: {!! $mail['url'] !!}

@endif
{!! $mail['note']->text() !!}

© {{ date('Y') }} SkillSphere
