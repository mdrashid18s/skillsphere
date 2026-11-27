@props(['url'])
@php
    // Attached inline when the email is sent (App\Listeners\EmbedMailLogo), so it shows without loading a remote image.
    $logoSrc = 'cid:' . \App\Listeners\EmbedMailLogo::CID;
@endphp
<tr>
<td class="header" style="padding: 28px 0 20px; text-align: center;">
<a href="{{ $url }}" style="display: inline-block; text-decoration: none;">
<table cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto;">
<tr>
<td style="vertical-align: middle; padding-right: 12px;">
<img src="{{ $logoSrc }}" width="48" height="48" alt="SkillSphere" style="display: block; border-radius: 12px; border: 0; background: #000000;" />
</td>
<td style="vertical-align: middle; text-align: left;">
<span style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 22px; font-weight: 800; line-height: 1.2; letter-spacing: -0.5px; text-decoration: none;">
<span style="color: #18202F;">Skill</span><span style="color: #C9A24D;">Sphere</span>
</span>
</td>
</tr>
</table>
</a>
</td>
</tr>
