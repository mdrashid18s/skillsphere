<?php

/*
| Role → permission map. Mirrored (for UI only) in frontend/utils/rbac.ts.
| Enforced by App\Http\Middleware\EnsurePermission.
|
| super_admin:     runs the whole platform — students, results, subscriptions, content and engine
| content_manager: catalog and question bank only
| student:         takes tests
*/

return [
    'roles' => [
        'student' => [],
        'content_manager' => [
            'analytics.view', 'catalog.manage', 'questions.manage', 'questions.import',
        ],
        'super_admin' => [
            'analytics.view', 'students.manage', 'results.view', 'subscriptions.manage',
            'catalog.manage', 'questions.manage', 'questions.import',
            'adaptive.manage', 'skill.configure', 'tests.configure', 'audit.view',
        ],
    ],
];
