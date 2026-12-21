<?php

/*
|--------------------------------------------------------------------------
| Classes and Entrance sites
|--------------------------------------------------------------------------
|
| The website runs as two sites on their own addresses (sub-domains): one for school classes and
| one for entrance exams, both using this API and database (see SUBDOMAIN_SETUP.md). The API knows
| which site a request comes from by the browser's Origin header (App\Support\Section).
| Host names only, comma-separated, no scheme or port. Any other origin (localhost, the main domain)
| is the main site, which shows both, as before.
|
*/

return [
    'class_hosts' => array_values(array_filter(array_map('trim', explode(',', (string) env('SECTION_CLASS_HOSTS', 'class.skillsphere.test'))))),
    'entrance_hosts' => array_values(array_filter(array_map('trim', explode(',', (string) env('SECTION_ENTRANCE_HOSTS', 'entrance.skillsphere.test'))))),
    // How long a sign-in handoff code (main site → a section site) works, in seconds.
    'handoff_ttl' => (int) env('SECTION_HANDOFF_TTL', 120),
];
