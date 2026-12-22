<?php

/*
| Admin panel access: sections × actions.
|
| Every admin page is a "section". Each section lists the actions that make sense for it
| (view / add / update / delete). A team member's access is a map { section: [actions] }:
|   - saved per member in users.permissions (chosen by the super admin on Team → Add member);
|   - when that is empty, the starting access of the member's role (staff_roles.access) is used.
| Roles: reviewer and content_manager are built in; the super admin adds more (App\Models\StaffRole).
| Any action includes view. The super admin always has everything, and only the super admin
| manages the team (the "team" section is never given to a member).
|
| Enforced by App\Http\Middleware\EnsurePermission (route middleware "permission:section[.action]").
| The frontend reads the signed-in member's map from the session (user.access).
*/

return [
    'actions' => ['view', 'add', 'update', 'delete'],

    /** In the order of the admin sidebar (components/admin/AdminShell.tsx NAV). */
    'sections' => [
        'dashboard' => ['group' => 'Overview', 'label' => 'Dashboard', 'description' => 'Platform numbers: questions, students, subscribers, tests, revenue graph.', 'actions' => ['view']],

        'students' => ['group' => 'Student management', 'label' => 'Students', 'description' => 'Student list, profiles, parent details; update = suspend / edit parent details.', 'actions' => ['view', 'update']],
        'results' => ['group' => 'Student management', 'label' => 'Results', 'description' => 'Every submitted test and each student\'s results.', 'actions' => ['view']],
        'messages' => ['group' => 'Student management', 'label' => 'Messages', 'description' => 'Student queries and contact-us messages; add = reply.', 'actions' => ['view', 'add', 'update', 'delete']],
        'announcements' => ['group' => 'Student management', 'label' => 'Announcements', 'description' => 'Messages to every student; update = edit / publish / schedule / unpublish.', 'actions' => ['view', 'add', 'update', 'delete']],

        'subscriptions' => ['group' => 'Payments', 'label' => 'Subscriptions', 'description' => 'Plan requests; add = give a plan, update = approve / reject / cancel / refund.', 'actions' => ['view', 'add', 'update']],
        'revenue' => ['group' => 'Payments', 'label' => 'Revenue', 'description' => 'Payments and revenue reports; update = sync with Razorpay.', 'actions' => ['view', 'update']],
        'plans' => ['group' => 'Payments', 'label' => 'Plans', 'description' => 'Subscription plans and prices.', 'actions' => ['view', 'add', 'update', 'delete']],
        'coupons' => ['group' => 'Payments', 'label' => 'Coupons', 'description' => 'Discount coupons.', 'actions' => ['view', 'add', 'update', 'delete']],

        'courses' => ['group' => 'Courses', 'label' => 'All Courses', 'description' => 'Courses with their students and tests.', 'actions' => ['view']],
        'catalog' => ['group' => 'Courses', 'label' => 'Catalog', 'description' => 'Classes, exams, subjects, topics.', 'actions' => ['view', 'add', 'update', 'delete']],
        'content_health' => ['group' => 'Courses', 'label' => 'Content Health', 'description' => 'Topics that are short of questions.', 'actions' => ['view']],

        'tests' => ['group' => 'Test management', 'label' => 'Manage Tests', 'description' => 'Ready-made tests; update includes publish / unpublish.', 'actions' => ['view', 'add', 'update', 'delete']],
        'questions' => ['group' => 'Question management', 'label' => 'Summary & Manage Questions', 'description' => 'The question summary and the full list: write and edit questions (they go live only after review).', 'actions' => ['view', 'add', 'update', 'delete']],
        'import' => ['group' => 'Question management', 'label' => 'Bulk Import', 'description' => 'Templates (view) and importing CSV / Word files (add).', 'actions' => ['view', 'add']],
        'reports' => ['group' => 'Question management', 'label' => 'Reported Questions', 'description' => 'Questions students reported; update = resolve / dismiss.', 'actions' => ['view', 'update']],

        'test_logs' => ['group' => 'Logs', 'label' => 'Test Logs', 'description' => 'What happened in each test; update = mark flagged tests as reviewed.', 'actions' => ['view', 'update']],
        'activity' => ['group' => 'Logs', 'label' => 'Activity', 'description' => 'What students did on the site.', 'actions' => ['view']],
        'review_log' => ['group' => 'Logs', 'label' => 'Reviewer Log', 'description' => 'What each reviewer did: published / not published (with reasons), corrected (before and after) and deleted questions.', 'actions' => ['view']],

        'test_settings' => ['group' => 'Settings', 'label' => 'Test Settings', 'description' => 'Time, marks and negative marking per course.', 'actions' => ['view', 'update']],
        'adaptive' => ['group' => 'Settings', 'label' => 'Adaptive Engine', 'description' => 'How tests adapt to each student.', 'actions' => ['view', 'update']],
        'badges' => ['group' => 'Settings', 'label' => 'Points & Badges', 'description' => 'Points per test and badge levels.', 'actions' => ['view', 'update']],
        'question_types' => ['group' => 'Settings', 'label' => 'Question Types', 'description' => 'Single / multiple correct; update = how multiple-correct answers are marked, switch a type on or off.', 'actions' => ['view', 'update']],
        'emails' => ['group' => 'Settings', 'label' => 'Email Templates', 'description' => 'How each email looks and what it says; update = change a template, choose the one in use, the logo.', 'actions' => ['view', 'add', 'update', 'delete']],

        'review_dashboard' => ['group' => 'Question Review', 'label' => 'Review Dashboard', 'description' => 'Questions that came in, were published, are waiting or were sent back.', 'actions' => ['view']],
        'review' => ['group' => 'Question Review', 'label' => 'Review Questions', 'description' => 'Publish or send back questions; update = publish / not publish / correct.', 'actions' => ['view', 'update', 'delete']],
    ],
];
