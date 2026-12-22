<?php

/*
| Every email SkillSphere sends, and the looks they can have. The wording itself is in the
| email_templates table and is changed in the admin panel (Settings → Email Templates); `text` here is
| the starting wording, also used if an email has no chosen template. design, color and icon are its
| starting look: a different one for every email, so they are easy to tell apart.
|
| In a text here, {name} is replaced by the real value and **words** become bold. The code, the details,
| the link and any PDF are put in by the system, so no template can leave them out.
| `to`: student, parent or owner (the super admin).
*/

$code = "The code works for {minutes} minutes. Never share it with anyone, including people who say they are from SkillSphere.\n\n";
$settings = 'You can turn these emails off in Settings.';

return [

    'types' => [
        'verify_code' => [
            'design' => 'bold',
            'color' => '#3E55C8',
            'icon' => 'mail-check',
            'label' => 'Sign-up code',
            'when' => 'When someone signs up',
            'to' => 'student',
            'link' => false,
            'placeholders' => ['name' => 'First name', 'minutes' => 'Minutes the code works'],
            'text' => [
                'subject' => 'Your SkillSphere verification code',
                'heading' => 'Verify your email',
                'body' => "Hi {name},\n\nWelcome to SkillSphere! Enter this code to verify your email address:",
                'note' => $code."If you didn't sign up, you can ignore this email.",
                'button' => null,
            ],
            'sample' => ['values' => ['name' => 'Asha', 'minutes' => '10'], 'details' => [], 'code' => '482913'],
        ],
        'password_code' => [
            'design' => 'dark',
            'color' => '#C2410C',
            'icon' => 'key-round',
            'label' => 'Password reset code',
            'when' => 'When someone resets their password',
            'to' => 'student',
            'link' => false,
            'placeholders' => ['name' => 'First name', 'minutes' => 'Minutes the code works'],
            'text' => [
                'subject' => 'Reset your SkillSphere password',
                'heading' => 'Set a new password',
                'body' => "Hi {name},\n\nUse this code to set a new password:",
                'note' => $code."If you didn't ask to reset your password, you can ignore this email. Your password stays the same.",
                'button' => null,
            ],
            'sample' => ['values' => ['name' => 'Asha', 'minutes' => '10'], 'details' => [], 'code' => '482913'],
        ],
        'test_result' => [
            'design' => 'soft',
            'color' => '#047857',
            'icon' => 'trophy',
            'label' => 'Test result',
            'when' => 'After a student submits a test',
            'to' => 'student',
            'link' => true,
            'placeholders' => ['name' => 'First name', 'test' => 'Test name', 'score' => 'Score, e.g. 32 / 40', 'percent' => 'Percentage, e.g. 80%'],
            'text' => [
                'subject' => 'Your result: {test}',
                'heading' => 'Your result is ready',
                'body' => "Hi {name},\n\nYou scored **{score}** ({percent}) in **{test}**.",
                'note' => $settings,
                'button' => 'See full analysis',
            ],
            'sample' => [
                'values' => ['name' => 'Asha', 'test' => 'Physics: Motion', 'score' => '32 / 40', 'percent' => '80%'],
                'details' => ['Correct' => '17', 'Wrong' => '2', 'Skipped' => '1', 'Skill score' => '742 (+18)', 'Practise next' => 'Projectile motion, Friction'],
                'path' => '/results/sample',
            ],
        ],
        'weekly_digest' => [
            'design' => 'clean',
            'color' => '#2563EB',
            'icon' => 'calendar-days',
            'label' => 'Weekly progress',
            'when' => 'Monday morning, for a student who took tests',
            'to' => 'student',
            'link' => true,
            'placeholders' => ['name' => 'First name', 'tests' => 'Tests taken, e.g. 3 tests', 'average' => 'Average marks, e.g. 72%'],
            'text' => [
                'subject' => 'Your week on SkillSphere',
                'heading' => 'Your week in numbers',
                'body' => "Hi {name},\n\nThis week you took **{tests}**, averaging **{average}** of marks. Keep going!",
                'note' => 'You can turn this weekly email off in Settings.',
                'button' => 'Open my dashboard',
            ],
            'sample' => [
                'values' => ['name' => 'Asha', 'tests' => '3 tests', 'average' => '72%'],
                'details' => ['Tests this week' => '3', 'Average marks' => '72%', 'Overall percentage' => '68% (+2.5 points this week)', 'Topics to practise' => 'Thermodynamics, Optics'],
                'path' => '/dashboard',
            ],
        ],
        'weekly_no_tests' => [
            'design' => 'soft',
            'color' => '#7C3AED',
            'icon' => 'bell',
            'label' => 'Weekly reminder',
            'when' => 'Monday morning, for a student who took no test',
            'to' => 'student',
            'link' => true,
            'placeholders' => ['name' => 'First name'],
            'text' => [
                'subject' => 'Your week on SkillSphere',
                'heading' => 'We missed you this week',
                'body' => "Hi {name},\n\nYou did not take a test this week. One short test a week keeps your progress moving.",
                'note' => 'You can turn this weekly email off in Settings.',
                'button' => 'Take a test',
            ],
            'sample' => ['values' => ['name' => 'Asha'], 'details' => [], 'path' => '/test/start'],
        ],
        'streak_reminder' => [
            'design' => 'bold',
            'color' => '#DC2626',
            'icon' => 'sparkles',
            'label' => 'Streak reminder',
            'when' => 'When a practice streak is about to end',
            'to' => 'student',
            'link' => true,
            'placeholders' => ['name' => 'First name', 'streak' => 'Streak, e.g. 5-day', 'time' => 'Time left, e.g. about 6 hours'],
            'text' => [
                'subject' => 'Keep your {streak} streak alive on SkillSphere',
                'heading' => 'Save your {streak} streak',
                'body' => "Hi {name},\n\nYour **{streak} practice streak** has **{time}** left before it resets.\n\nComplete any short test now to extend your streak by another 30 hours.",
                'note' => 'You can turn streak reminder emails off in Settings.',
                'button' => 'Take a quick test',
            ],
            'sample' => ['values' => ['name' => 'Asha', 'streak' => '5-day', 'time' => 'about 6 hours'], 'details' => [], 'path' => '/test/start'],
        ],
        'parent_report' => [
            'design' => 'clean',
            'color' => '#0F766E',
            'icon' => 'book-open',
            'label' => 'Parent report',
            'when' => 'When you send a parent their child’s report',
            'to' => 'parent',
            'link' => true,
            'placeholders' => ['parent' => 'Parent’s name, or “there”', 'child' => 'Child’s first name'],
            'text' => [
                'subject' => "{child}'s progress report · SkillSphere",
                'heading' => "{child}'s progress report",
                'body' => "Hello {parent},\n\nHere is {child}'s latest progress report from SkillSphere. The full report is attached as a PDF.",
                'note' => 'Only study numbers are shared in this report.',
                'button' => 'Open the report',
            ],
            'sample' => [
                'values' => ['parent' => 'Sunita', 'child' => 'Asha'],
                'details' => ['Tests this week' => '3', 'Average marks' => '72%', 'Overall percentage' => '68% (+2.5 points this week)', 'Topics to practise' => 'Thermodynamics, Optics'],
                'path' => '/report/sample',
            ],
        ],
        'contact_message' => [
            'design' => 'clean',
            'color' => '#B45309',
            'icon' => 'message-circle-question',
            'label' => 'Contact us message',
            'when' => 'When someone writes on the Contact us page',
            'to' => 'owner',
            'link' => true,
            'placeholders' => ['name' => "Sender's full name", 'topic' => 'Topic'],
            'text' => [
                'subject' => 'New message: {topic} ({name})',
                'heading' => 'New Contact us message',
                'body' => '**{name}** sent a message from the website.',
                'note' => 'Reply to this email to answer {name} directly.',
                'button' => 'Open messages',
            ],
            'sample' => [
                'values' => ['name' => 'Ravi Kumar', 'topic' => 'Payment or package'],
                'details' => ['From' => 'Ravi Kumar', 'Email' => 'ravi@example.com', 'Mobile' => '+91 98765 43210', 'Topic' => 'Payment or package', 'Message' => "I paid for the yearly plan.\nIt still shows Free."],
                'path' => '/dashboard/messages',
            ],
        ],
        'support_ticket' => [
            'design' => 'dark',
            'color' => '#0284C7',
            'icon' => 'wrench',
            'label' => 'Student query',
            'when' => 'When a student raises a query or replies in one',
            'to' => 'owner',
            'link' => true,
            'placeholders' => ['kind' => '“query” or “reply”', 'number' => 'Query number', 'subject' => 'Subject of the query', 'name' => "Student's full name"],
            'text' => [
                'subject' => 'New {kind} #{number}: {subject}',
                'heading' => 'New {kind} from a student',
                'body' => '**{name}** wrote about **{subject}**.',
                'note' => 'Answer it in the admin panel so the student sees it on their account.',
                'button' => 'Open the query',
            ],
            'sample' => [
                'values' => ['kind' => 'query', 'number' => '1042', 'subject' => 'Result not showing', 'name' => 'Asha Patil'],
                'details' => ['Student' => 'Asha Patil', 'Email' => 'asha@example.com', 'Mobile' => '+91 98765 43210', 'Topic' => 'Technical problem', 'Message' => 'My last test result is not showing.'],
                'path' => '/dashboard/messages',
            ],
        ],
    ],

    // Each one is a view in resources/views/mail/designs.
    'designs' => [
        'bold' => ['label' => 'Bold'],
        'clean' => ['label' => 'Clean'],
        'soft' => ['label' => 'Soft'],
        'dark' => ['label' => 'Dark'],
    ],

    // Email programs can't load a font from the website: these are on (almost) every computer and phone, and each has a stand-in.
    'fonts' => [
        'system' => "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        'Arial' => 'Arial, Helvetica, sans-serif',
        'Calibri' => "Calibri, Carlito, 'Segoe UI', Arial, sans-serif",
        'Cambria' => 'Cambria, Georgia, serif',
        'Comic Sans MS' => "'Comic Sans MS', 'Comic Sans', cursive",
        'Courier New' => "'Courier New', Courier, monospace",
        'Garamond' => "Garamond, 'EB Garamond', Georgia, serif",
        'Georgia' => "Georgia, 'Times New Roman', serif",
        'Impact' => "Impact, 'Arial Narrow Bold', sans-serif",
        'Nirmala UI' => "'Nirmala UI', Mangal, 'Noto Sans Devanagari', sans-serif",
        'Segoe UI' => "'Segoe UI', Roboto, Arial, sans-serif",
        'Tahoma' => 'Tahoma, Verdana, sans-serif',
        'Times New Roman' => "'Times New Roman', Times, serif",
        'Trebuchet MS' => "'Trebuchet MS', Tahoma, sans-serif",
        'Verdana' => 'Verdana, Geneva, sans-serif',
    ],

    // To choose from; any other colour works too. App\Services\Email\Palette makes the lighter and darker ones from it.
    'colors' => [
        '#1C2541' => 'Navy', '#18181B' => 'Black', '#475569' => 'Grey', '#2563EB' => 'Blue', '#3E55C8' => 'Indigo', '#0284C7' => 'Sky', '#0E7490' => 'Cyan',
        '#0F766E' => 'Teal', '#047857' => 'Green', '#4D7C0F' => 'Olive', '#EAB308' => 'Yellow', '#B45309' => 'Amber', '#C2410C' => 'Orange', '#DC2626' => 'Red',
        '#7F1D1D' => 'Maroon', '#DB2777' => 'Pink', '#A21CAF' => 'Magenta', '#5A40AA' => 'Violet', '#7C3AED' => 'Purple', '#78350F' => 'Brown',
    ],

    // Shown above the heading: resources/images/mail-icons/{key}-light.png and -dark.png.
    'icons' => [
        'mail-check' => 'Email', 'key-round' => 'Key', 'at-sign' => 'At sign', 'shield-alert' => 'Shield', 'graduation-cap' => 'Graduation cap', 'message-circle-question' => 'Question', 'star' => 'Star',
        'badge-check' => 'Done', 'bell' => 'Bell', 'gift' => 'Gift', 'book-open' => 'Book', 'calendar-days' => 'Calendar', 'trophy' => 'Trophy', 'rocket' => 'Rocket',
        'heart' => 'Heart', 'megaphone' => 'News', 'indian-rupee' => 'Rupee', 'wrench' => 'Tools', 'sparkles' => 'Sparkles', 'party-popper' => 'Party',
    ],

    // Uploaded pictures and PDFs that no template uses are deleted after this many days.
    'keep_unused_files_days' => 7,
];
