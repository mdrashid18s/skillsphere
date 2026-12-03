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
<table cellpadding="0" cellspacing="0" border="0" style="width: 44px; height: 44px; border-radius: 12px; background: #0A0E17; border: 1px solid rgba(174,184,211,0.35); text-align: center;">
<tr>
<td align="center" valign="middle" style="padding: 4px;">
<img src="{{ $logoSrc }}" width="36" height="36" alt="SkillSphere" style="display: block; margin: 0 auto; border: 0; max-width: 36px; height: auto;" />
</td>
</tr>
</table>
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
