<?php

use App\Http\Controllers\ActivityController;
use App\Http\Controllers\Admin\AdminController;
use App\Http\Controllers\Admin\AnnouncementController as AdminAnnouncementController;
use App\Http\Controllers\Admin\BadgeSettingsController;
use App\Http\Controllers\Admin\CatalogController as AdminCatalogController;
use App\Http\Controllers\Admin\ContactMessageController;
use App\Http\Controllers\Admin\ContentHealthController;
use App\Http\Controllers\Admin\CouponController;
use App\Http\Controllers\Admin\EmailController as AdminEmailController;
use App\Http\Controllers\Admin\ManagedTestController;
use App\Http\Controllers\Admin\QuestionController;
use App\Http\Controllers\Admin\QuestionReviewController;
use App\Http\Controllers\Admin\QuestionTypeController;
use App\Http\Controllers\Admin\ReportController;
use App\Http\Controllers\Admin\RevenueController;
use App\Http\Controllers\Admin\ReviewLogController;
use App\Http\Controllers\Admin\StaffController;
use App\Http\Controllers\Admin\StaffRoleController;
use App\Http\Controllers\Admin\SubscriptionController as AdminSubscriptionController;
use App\Http\Controllers\Admin\SupportTicketController as AdminSupportTicketController;
use App\Http\Controllers\Admin\TestLogController;
use App\Http\Controllers\AnnouncementController;
use App\Http\Controllers\AttemptController;
use App\Http\Controllers\Auth\AuthController;
use App\Http\Controllers\Auth\EmailVerificationController;
use App\Http\Controllers\Auth\PasswordController;
use App\Http\Controllers\Auth\SectionHandoffController;
use App\Http\Controllers\Auth\TwoFactorController;
use App\Http\Controllers\BadgeController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\InsightsController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\OverallRankingController;
use App\Http\Controllers\ParentReportController;
use App\Http\Controllers\PracticeController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\ProfileCourseController;
use App\Http\Controllers\PublicCatalogController;
use App\Http\Controllers\PublishedTestController;
use App\Http\Controllers\PyqController;
use App\Http\Controllers\ReferralController;
use App\Http\Controllers\ResultController;
use App\Http\Controllers\SearchController;
use App\Http\Controllers\StreakController;
use App\Http\Controllers\SubscriptionController;
use App\Http\Controllers\SupportTicketController;
use App\Models\Question;
use App\Models\QuestionType;
use App\Services\Catalog\CatalogManagementService;
use App\Support\IdCipher;
use Illuminate\Support\Facades\Route;

/*
| API v1 — documented in /apis. All responses use the { data } / { message, code, errors } envelopes.
| Auth: Laravel Sanctum bearer tokens.
*/

Route::prefix('v1')->group(function () {
    // ---------------------------------------------------------------- plans (public pricing)
    Route::get('plans', [SubscriptionController::class, 'plans']);

    // ---------------------------------------------------------------- public catalog (marketing pages)
    Route::get('public/catalog', [PublicCatalogController::class, 'index']);
    Route::get('public/catalog/{category}/{slug}', [PublicCatalogController::class, 'show'])->whereIn('category', ['class', 'entrance'])->where('slug', '[a-z0-9-]+');
    Route::get('public/search', [SearchController::class, 'publicIndex'])->middleware('throttle:60,1');

    // ---------------------------------------------------------------- contact us (public)
    Route::get('public/contact', [ContactController::class, 'show']);
    Route::post('public/contact', [ContactController::class, 'store'])->middleware('throttle:contact');
    Route::get('public/captcha', [ContactController::class, 'captcha'])->middleware('throttle:30,1');
    // The progress-report PDF a parent opens from the WhatsApp message (random id, works for 7 days).
    Route::get('public/parent-report/{file}/{name}', [ParentReportController::class, 'pdf'])
        ->where(['file' => '[0-9a-f-]{36}', 'name' => '[A-Za-z0-9-]+\.pdf'])
        ->middleware('throttle:60,1')
        ->name('parent-report.pdf');

    // ---------------------------------------------------------------- auth (public, throttled)
    Route::prefix('auth')->middleware('throttle:auth')->group(function () {
        Route::match(['get', 'post'], 'check-email', [AuthController::class, 'checkEmail'])->withoutMiddleware('throttle:auth')->middleware('throttle:email-lookup')->name('auth.check_email');
        Route::post('email/send-otp', [EmailVerificationController::class, 'sendOtp'])->withoutMiddleware('throttle:auth')->middleware('throttle:otp-resend')->name('auth.email.send_otp');
        Route::post('email/verify-code', [EmailVerificationController::class, 'verifyCode'])->withoutMiddleware('throttle:auth')->middleware('throttle:otp-verify')->name('auth.email.verify_code');
        Route::post('signup', [AuthController::class, 'signup'])->name('auth.signup');
        Route::post('signin', [AuthController::class, 'signin'])->name('auth.signin');
        Route::post('email/verify', [EmailVerificationController::class, 'verify'])->name('auth.email.verify');
        Route::post('email/resend', [EmailVerificationController::class, 'resend'])->withoutMiddleware('throttle:auth')->middleware('throttle:otp-resend')->name('auth.email.resend');
        Route::post('password/forgot', [PasswordController::class, 'forgot'])->withoutMiddleware('throttle:auth')->middleware('throttle:otp-resend')->name('auth.password.forgot');
        Route::post('password/reset', [PasswordController::class, 'reset'])->name('auth.password.reset');
        Route::post('2fa/verify', [TwoFactorController::class, 'verify'])->name('auth.2fa.verify');
        // The Classes / Entrance site trades a one-time code from the main site for its own sign-in.
        Route::post('handoff/redeem', [SectionHandoffController::class, 'redeem'])->withoutMiddleware('throttle:auth')->middleware('throttle:handoff')->name('auth.handoff.redeem');
    });

    // Razorpay → server notification (signed with the webhook secret, no user token).
    // Journey tracking from the browser (guests too; signed-in users are read from the token).
    Route::post('track', [ActivityController::class, 'store'])->middleware('throttle:track');

    Route::post('payments/razorpay/webhook', [SubscriptionController::class, 'webhook'])->middleware('throttle:60,1');
    // Razorpay's redirect after paying (RAZORPAY_CALLBACK_URL): back to the website's return / cancel page.
    Route::post('payments/razorpay/callback', [SubscriptionController::class, 'callback'])->middleware('throttle:60,1')->name('payments.razorpay.callback');

    // view.as: an admin reading a student's own pages, read-only (App\Http\Middleware\ViewAsStudent).
    Route::middleware(['auth:sanctum', 'view.as'])->group(function () {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/signout', [AuthController::class, 'signout']);
        Route::post('auth/handoff', [SectionHandoffController::class, 'create'])->middleware('throttle:handoff');
        Route::put('auth/password', [PasswordController::class, 'change'])->middleware('throttle:auth');
        Route::post('auth/2fa/setup', [TwoFactorController::class, 'setup']);
        Route::post('auth/2fa/confirm', [TwoFactorController::class, 'confirm'])->middleware('throttle:auth');
        Route::post('auth/2fa/disable', [TwoFactorController::class, 'disable'])->middleware('throttle:auth');

        Route::middleware('verified.api')->group(function () {
            Route::get('search', [SearchController::class, 'index'])->middleware('throttle:60,1');
            Route::patch('profile', [ProfileController::class, 'update']);
            Route::get('profile/courses', [ProfileCourseController::class, 'index']);
            Route::put('profile/course', [ProfileCourseController::class, 'switch']);

            // ------------------------------------------------------------ catalog
            Route::prefix('catalog')->group(function () {
                Route::get('classes', [CatalogController::class, 'classes']);
                Route::get('boards', [CatalogController::class, 'boards']);
                Route::get('exams', [CatalogController::class, 'exams']);
                Route::get('subjects', [CatalogController::class, 'subjects']);
                Route::get('subjects/{subject}/topics', [CatalogController::class, 'topics']);
            });

            // ------------------------------------------------------------ testing
            Route::get('tests/config', [AttemptController::class, 'config']);
            Route::get('tests/modes', [AttemptController::class, 'modes']);
            Route::get('published-tests', [PublishedTestController::class, 'index']);
            Route::get('published-tests/{test}', [PublishedTestController::class, 'show'])->where('test', IdCipher::ROUTE_PATTERN);
            Route::post('published-tests/{test}/start', [PublishedTestController::class, 'start'])->where('test', IdCipher::ROUTE_PATTERN)->middleware('throttle:attempt-start');
            Route::get('published-tests/{test}/leaderboard', [PublishedTestController::class, 'leaderboard'])->where('test', IdCipher::ROUTE_PATTERN);
            Route::get('attempts', [AttemptController::class, 'index']);
            Route::get('attempts/active', [AttemptController::class, 'active']);
            Route::post('attempts', [AttemptController::class, 'store'])->middleware('throttle:attempt-start');
            Route::get('attempts/{attempt}', [AttemptController::class, 'show']);
            Route::put('attempts/{attempt}/answers/{question}', [AttemptController::class, 'saveAnswer'])->where('question', IdCipher::ROUTE_PATTERN)->middleware('throttle:autosave');
            Route::post('attempts/{attempt}/submit', [AttemptController::class, 'submit']);
            Route::post('attempts/{attempt}/continue-here', [AttemptController::class, 'continueHere']);
            Route::post('attempts/{attempt}/focus-lost', [AttemptController::class, 'focusLost'])->middleware('throttle:autosave');
            Route::post('attempts/{attempt}/events', [AttemptController::class, 'events'])->middleware('throttle:autosave');

            // ------------------------------------------------------------ practice extras
            Route::get('mistakes', [PracticeController::class, 'mistakes']);
            Route::get('leaderboard', [PracticeController::class, 'leaderboard']);
            Route::get('leaderboard/overall', [OverallRankingController::class, 'index']);

            // ------------------------------------------------------------ referrals (parent reports are in the admin panel)
            Route::get('referrals', [ReferralController::class, 'show']);
            Route::post('questions/{question}/report', [PracticeController::class, 'report'])->middleware('throttle:attempt-start');

            // ------------------------------------------------------------ announcements (read-only for students)
            Route::get('announcements', [AnnouncementController::class, 'index']);
            Route::get('announcements/unread-count', [AnnouncementController::class, 'unreadCount']);
            Route::post('announcements/read-all', [AnnouncementController::class, 'readAll'])->middleware('throttle:30,1');
            Route::get('announcements/{announcement}', [AnnouncementController::class, 'show'])->where('announcement', IdCipher::ROUTE_PATTERN);
            Route::post('announcements/{announcement}/read', [AnnouncementController::class, 'read'])->where('announcement', IdCipher::ROUTE_PATTERN)->middleware('throttle:120,1');

            // ------------------------------------------------------------ PYQ archive (year-wise)
            Route::get('pyqs', [PyqController::class, 'index']);

            Route::get('results/{attempt}', [ResultController::class, 'show']);
            Route::get('results/{attempt}/review', [ResultController::class, 'review']);
            Route::get('results/{attempt}/compare', [ResultController::class, 'compare']);

            // ------------------------------------------------------------ insights
            Route::get('dashboard', [InsightsController::class, 'dashboard']);
            Route::get('streak', [StreakController::class, 'show']);
            Route::get('badges', [BadgeController::class, 'show']);
            Route::post('badges/seen', [BadgeController::class, 'seen']);
            Route::get('skill-score', [InsightsController::class, 'skill']);
            Route::get('progress', [InsightsController::class, 'progress']);
            Route::get('progress/subjects/{subject}', [InsightsController::class, 'progressSubject'])->where('subject', IdCipher::ROUTE_PATTERN);
            Route::get('progress/topics/{topic}/mistakes', [InsightsController::class, 'topicMistakes'])->where('topic', IdCipher::ROUTE_PATTERN);

            // ------------------------------------------------------------ subscription (student)
            Route::get('subscription', [SubscriptionController::class, 'show']);
            Route::post('subscription/requests', [SubscriptionController::class, 'store'])->middleware('throttle:attempt-start');
            Route::post('subscription/checkout', [SubscriptionController::class, 'checkout'])->middleware('throttle:attempt-start');
            Route::post('subscription/checkout/verify', [SubscriptionController::class, 'verify'])->middleware('throttle:attempt-start');
            Route::post('subscription/checkout/cancel', [SubscriptionController::class, 'cancelCheckout'])->middleware('throttle:attempt-start');
            Route::post('subscription/coupon', [SubscriptionController::class, 'coupon'])->middleware('throttle:attempt-start');
            Route::post('subscription/cart', [SubscriptionController::class, 'cart'])->middleware('throttle:attempt-start');
            Route::get('subscription/receipts', [SubscriptionController::class, 'receipts']);
            Route::get('subscription/receipts/{subscription}', [SubscriptionController::class, 'receipt'])->where('subscription', IdCipher::ROUTE_PATTERN);

            // ------------------------------------------------------------ in-app messages (bell)
            Route::get('notifications', [NotificationController::class, 'index']);
            Route::post('notifications/read', [NotificationController::class, 'read']);

            // ------------------------------------------------------------ Messages: student support tickets
            Route::get('support/tickets', [SupportTicketController::class, 'index']);
            Route::post('support/tickets', [SupportTicketController::class, 'store'])->middleware('throttle:contact');
            Route::get('support/tickets/{ticket}', [SupportTicketController::class, 'show'])->where('ticket', IdCipher::ROUTE_PATTERN);
            Route::post('support/tickets/{ticket}/messages', [SupportTicketController::class, 'reply'])->where('ticket', IdCipher::ROUTE_PATTERN)->middleware('throttle:30,1');
            Route::post('support/tickets/{ticket}/close', [SupportTicketController::class, 'close'])->where('ticket', IdCipher::ROUTE_PATTERN);

            // ------------------------------------------------------------ admin (RBAC)
            Route::prefix('admin')->group(function () {
                Route::get('analytics', [AdminController::class, 'analytics'])->middleware('permission:dashboard');
                Route::get('overview', [AdminController::class, 'overview'])->middleware('permission:team');
                Route::get('students', [AdminController::class, 'students'])->middleware('permission:students');
                Route::get('courses', [AdminController::class, 'courses'])->middleware('permission:courses.view,students.view');
                Route::get('students/export', [ReportController::class, 'exportStudents'])->middleware(['permission:students.view', 'throttle:export']);
                Route::get('revenue', [RevenueController::class, 'summary'])->middleware('permission:revenue');
                Route::get('revenue/analytics', [RevenueController::class, 'analytics'])->middleware('permission:revenue.view');
                Route::get('revenue/payments', [RevenueController::class, 'payments'])->middleware('permission:revenue');
                Route::get('revenue/payments/{payment}', [RevenueController::class, 'show'])->where('payment', IdCipher::ROUTE_PATTERN)->middleware('permission:revenue');
                Route::post('revenue/sync', [RevenueController::class, 'sync'])->middleware('permission:revenue.update');
                Route::get('revenue/export', [RevenueController::class, 'export'])->middleware(['permission:revenue.view', 'throttle:export']);
                Route::get('activity', [ActivityController::class, 'index'])->middleware('permission:activity');
                Route::get('activity/dates', [ActivityController::class, 'dates'])->middleware('permission:activity');
                Route::get('activity/summary', [ActivityController::class, 'summary'])->middleware('permission:activity');
                Route::get('activity/students', [ActivityController::class, 'students'])->middleware('permission:activity');
                Route::get('test-logs/students', [TestLogController::class, 'students'])->middleware('permission:test_logs');
                Route::post('test-logs/review-flagged', [TestLogController::class, 'reviewFlagged'])->middleware('permission:test_logs.update');
                Route::get('test-logs', [TestLogController::class, 'index'])->middleware('permission:test_logs');
                Route::get('test-logs/{attempt}', [TestLogController::class, 'show'])->middleware('permission:test_logs');

                // Announcements to students: write, publish / schedule, take down, delete.
                // "permission:section" takes the action from the method (GET view, POST add, PUT update, DELETE delete).
                Route::get('announcements', [AdminAnnouncementController::class, 'index'])->middleware('permission:announcements');
                Route::post('announcements', [AdminAnnouncementController::class, 'store'])->middleware('permission:announcements');
                Route::get('announcements/audiences', [AdminAnnouncementController::class, 'audiences'])->middleware('permission:announcements');
                Route::get('announcements/{announcement}', [AdminAnnouncementController::class, 'show'])->where('announcement', IdCipher::ROUTE_PATTERN)->middleware('permission:announcements');
                Route::put('announcements/{announcement}', [AdminAnnouncementController::class, 'update'])->where('announcement', IdCipher::ROUTE_PATTERN)->middleware('permission:announcements');
                Route::post('announcements/{announcement}/image', [AdminAnnouncementController::class, 'uploadImage'])->where('announcement', IdCipher::ROUTE_PATTERN)->middleware(['permission:announcements.update,announcements.add', 'throttle:30,1']);
                Route::delete('announcements/{announcement}/image', [AdminAnnouncementController::class, 'deleteImage'])->where('announcement', IdCipher::ROUTE_PATTERN)->middleware('permission:announcements.update,announcements.add');
                Route::post('announcements/{announcement}/publish', [AdminAnnouncementController::class, 'publish'])->where('announcement', IdCipher::ROUTE_PATTERN)->middleware('permission:announcements.update');
                Route::post('announcements/{announcement}/unpublish', [AdminAnnouncementController::class, 'unpublish'])->where('announcement', IdCipher::ROUTE_PATTERN)->middleware('permission:announcements.update');
                Route::delete('announcements/{announcement}', [AdminAnnouncementController::class, 'destroy'])->where('announcement', IdCipher::ROUTE_PATTERN)->middleware('permission:announcements');

                // Questions students reported as wrong / unclear
                Route::middleware('permission:reports')->group(function () {
                    Route::get('question-reports', [ReportController::class, 'questionReports']);
                    Route::put('question-reports/{report}', [ReportController::class, 'updateQuestionReport']);
                });
                Route::middleware('permission:questions.update')->group(function () {
                    Route::post('questions/{question}/image', [QuestionController::class, 'uploadImage']);
                    Route::delete('questions/{question}/image', [QuestionController::class, 'deleteImage']);
                    Route::post('questions/{question}/options/{label}/image', [QuestionController::class, 'uploadOptionImage'])->whereIn('label', Question::OPTION_LABELS);
                    Route::delete('questions/{question}/options/{label}/image', [QuestionController::class, 'deleteOptionImage'])->whereIn('label', Question::OPTION_LABELS);
                });
                Route::put('students/{student}/status', [AdminController::class, 'updateStudentStatus'])->middleware('permission:students');
                Route::get('students/{student}/parent-report', [ParentReportController::class, 'show'])->middleware('permission:students');
                Route::post('students/{student}/parent-report/pdf', [ParentReportController::class, 'storePdf'])->middleware('permission:students.update');
                Route::put('students/{student}/parent', [ParentReportController::class, 'update'])->middleware('permission:students');

                // Messages: Queries (students' support tickets), Inquiries (Contact us from visitors) and the Contact page details
                Route::middleware('permission:messages')->group(function () {
                    Route::get('support-tickets', [AdminSupportTicketController::class, 'index']);
                    Route::get('support-tickets/{ticket}', [AdminSupportTicketController::class, 'show'])->where('ticket', IdCipher::ROUTE_PATTERN);
                    Route::post('support-tickets/{ticket}/messages', [AdminSupportTicketController::class, 'reply'])->where('ticket', IdCipher::ROUTE_PATTERN);
                    Route::put('support-tickets/{ticket}', [AdminSupportTicketController::class, 'update'])->where('ticket', IdCipher::ROUTE_PATTERN);
                    Route::delete('support-tickets/{ticket}', [AdminSupportTicketController::class, 'destroy'])->where('ticket', IdCipher::ROUTE_PATTERN);
                    Route::get('contact-messages', [ContactMessageController::class, 'index']);
                    Route::put('contact-messages/{message}', [ContactMessageController::class, 'update']);
                    Route::delete('contact-messages/{message}', [ContactMessageController::class, 'destroy']);
                    Route::get('contact-details', [ContactMessageController::class, 'details']);
                    Route::put('contact-details', [ContactMessageController::class, 'updateDetails']);
                });
                Route::get('results/attempts/{attempt}', [AdminController::class, 'attemptResult'])
                    ->middleware('permission:results,test_logs,students');
                Route::middleware('permission:results')->group(function () {
                    Route::get('results', [AdminController::class, 'results']);
                    Route::get('results/students', [AdminController::class, 'resultStudents']);
                    Route::get('results/students/{student}', [AdminController::class, 'studentResults'])->where('student', IdCipher::ROUTE_PATTERN);
                });

                // Subscriptions, plans and the free-test allowance
                Route::get('subscriptions', [AdminSubscriptionController::class, 'index'])->middleware('permission:subscriptions');
                Route::middleware('permission:subscriptions.update')->group(function () {
                    Route::post('subscriptions/{subscription}/approve', [AdminSubscriptionController::class, 'approve']);
                    Route::post('subscriptions/{subscription}/reject', [AdminSubscriptionController::class, 'reject']);
                    Route::post('subscriptions/{subscription}/cancel', [AdminSubscriptionController::class, 'cancel']);
                    Route::post('subscriptions/{subscription}/refund', [AdminSubscriptionController::class, 'refund']);
                });
                Route::middleware('permission:coupons')->group(function () {
                    Route::get('coupons', [CouponController::class, 'index']);
                    Route::post('coupons', [CouponController::class, 'store']);
                    Route::put('coupons/{coupon}', [CouponController::class, 'update']);
                    Route::put('coupons/{coupon}/status', [CouponController::class, 'updateStatus']);
                    Route::delete('coupons/{coupon}', [CouponController::class, 'destroy']);
                });
                // Plan list for super admin plan & subscription management.
                Route::get('plans', [AdminSubscriptionController::class, 'plans'])->middleware('permission:plans.view,subscriptions.view,students.view');
                Route::get('plans/meta', [AdminSubscriptionController::class, 'meta'])->middleware('permission:plans');
                Route::get('plans/reset-preview', [AdminSubscriptionController::class, 'resetPreview'])->middleware('permission:plans');
                Route::post('plans/reset-defaults', [AdminSubscriptionController::class, 'resetDefaults'])->middleware('permission:plans.update');
                Route::post('plans/batch-update', [AdminSubscriptionController::class, 'batchUpdate'])->middleware('permission:plans.update');
                Route::post('plans', [AdminSubscriptionController::class, 'storePlan'])->middleware('permission:plans');
                Route::put('plans/{plan}', [AdminSubscriptionController::class, 'updatePlan'])->middleware('permission:plans');
                Route::put('plans/{plan}/status', [AdminSubscriptionController::class, 'updatePlanStatus'])->middleware('permission:plans');
                Route::delete('plans/{plan}', [AdminSubscriptionController::class, 'destroyPlan'])->middleware('permission:plans');
                Route::put('free-tests', [AdminSubscriptionController::class, 'updateFreeTests'])->middleware('permission:plans');
                Route::get('catalog/tree', [AdminController::class, 'catalogTree'])->middleware('permission:catalog.view,courses.view,tests.view,test_settings.view');
                Route::get('content-health', ContentHealthController::class)->middleware('permission:content_health.view,questions.view');

                // Catalog management: classes, boards, exams, subjects, topics
                // Read access also for question editors (the question form is filled from it).
                Route::get('catalog', [AdminCatalogController::class, 'index'])->middleware('permission:catalog.view,questions.view,review.update,import.view,tests.view,test_settings.view');
                Route::middleware('permission:catalog')->group(function () {
                    Route::post('catalog/{type}', [AdminCatalogController::class, 'store'])->whereIn('type', CatalogManagementService::TYPES);
                    Route::put('catalog/{type}/{id}', [AdminCatalogController::class, 'update'])->whereIn('type', CatalogManagementService::TYPES)->where('id', IdCipher::ROUTE_PATTERN);
                    Route::put('catalog/{type}/{id}/status', [AdminCatalogController::class, 'updateStatus'])->whereIn('type', CatalogManagementService::TYPES)->where('id', IdCipher::ROUTE_PATTERN);
                    Route::delete('catalog/{type}/{id}', [AdminCatalogController::class, 'destroy'])->whereIn('type', CatalogManagementService::TYPES)->where('id', IdCipher::ROUTE_PATTERN);
                });

                // Test rules & centralized curated tests
                Route::get('test-rules', [AdminCatalogController::class, 'testRules'])->middleware('permission:test_settings.view,tests.view');
                Route::middleware('permission:test_settings')->group(function () {
                    Route::put('test-rules', [AdminCatalogController::class, 'updateTestRules']);
                    Route::put('test-rules/courses/{type}/{id}', [AdminCatalogController::class, 'updateCourseTestRules'])->whereIn('type', ['class', 'exam'])->where('id', IdCipher::ROUTE_PATTERN);
                });
                Route::middleware('permission:tests')->group(function () {
                    Route::get('managed-tests', [ManagedTestController::class, 'index']);
                    Route::get('managed-tests/meta', [ManagedTestController::class, 'meta']);
                    Route::post('managed-tests', [ManagedTestController::class, 'store']);
                    Route::get('managed-tests/{test}', [ManagedTestController::class, 'show'])->where('test', IdCipher::ROUTE_PATTERN);
                    Route::get('managed-tests/{test}/preview', [ManagedTestController::class, 'preview'])->where('test', IdCipher::ROUTE_PATTERN);
                    Route::put('managed-tests/{test}', [ManagedTestController::class, 'update'])->where('test', IdCipher::ROUTE_PATTERN);
                    Route::delete('managed-tests/{test}', [ManagedTestController::class, 'destroy'])->where('test', IdCipher::ROUTE_PATTERN);
                });
                Route::middleware('permission:tests.update')->group(function () {
                    Route::post('managed-tests/{test}/publish', [ManagedTestController::class, 'publish'])->where('test', IdCipher::ROUTE_PATTERN);
                    Route::post('managed-tests/{test}/unpublish', [ManagedTestController::class, 'unpublish'])->where('test', IdCipher::ROUTE_PATTERN);
                });

                // Settings → Email Templates: how each email looks and what it says; one template of each email is in use.
                Route::get('emails', [AdminEmailController::class, 'index'])->middleware('permission:emails.view');
                Route::post('emails/files', [AdminEmailController::class, 'upload'])->middleware(['permission:emails.add,emails.update', 'throttle:60,1']);
                Route::put('emails/logo', [AdminEmailController::class, 'logo'])->middleware('permission:emails.update');
                Route::prefix('emails/{email}')->whereIn('email', array_keys(config('emails.types')))->group(function () {
                    Route::get('templates', [AdminEmailController::class, 'templates'])->middleware('permission:emails.view');
                    Route::post('templates', [AdminEmailController::class, 'store'])->middleware('permission:emails.add');
                    Route::post('preview', [AdminEmailController::class, 'preview'])->middleware('permission:emails.add,emails.update');
                    Route::post('test', [AdminEmailController::class, 'test'])->middleware(['permission:emails.add,emails.update', 'throttle:6,1']);
                });
                Route::get('email-templates/{template}', [AdminEmailController::class, 'show'])->where('template', IdCipher::ROUTE_PATTERN)->middleware('permission:emails.view');
                Route::put('email-templates/{template}', [AdminEmailController::class, 'update'])->where('template', IdCipher::ROUTE_PATTERN)->middleware('permission:emails.update');
                Route::post('email-templates/{template}/use', [AdminEmailController::class, 'use'])->where('template', IdCipher::ROUTE_PATTERN)->middleware('permission:emails.update');
                Route::delete('email-templates/{template}', [AdminEmailController::class, 'destroy'])->where('template', IdCipher::ROUTE_PATTERN)->middleware('permission:emails.delete');

                // Question types (single / multiple correct): listed for the question editor too; the marking rule is set in Settings.
                Route::get('question-types', [QuestionTypeController::class, 'index'])->middleware('permission:question_types.view,questions.view,review.view,import.view');
                Route::put('question-types/{key}', [QuestionTypeController::class, 'update'])->whereIn('key', [QuestionType::SINGLE, QuestionType::MULTIPLE])->middleware('permission:question_types.update');

                // Images inside the editor's text: writers, and reviewers correcting a question.
                Route::post('questions/media', [QuestionController::class, 'uploadMedia'])->middleware(['permission:questions.add,questions.update,review.update', 'throttle:60,1']);
                Route::middleware('permission:questions')->group(function () {
                    Route::get('questions', [QuestionController::class, 'index']);
                    Route::post('questions', [QuestionController::class, 'store']);
                    Route::put('questions/{question}', [QuestionController::class, 'update']);
                    Route::put('questions/{question}/status', [QuestionController::class, 'updateStatus']);
                    Route::delete('questions/{question}', [QuestionController::class, 'destroy']);
                });
                Route::middleware('permission:import')->group(function () {
                    Route::post('questions/import/check', [QuestionController::class, 'checkImport'])->middleware('throttle:30,1');
                    Route::post('questions/import', [QuestionController::class, 'import'])->middleware('throttle:10,1');
                    Route::get('questions/import/template/{format}', [QuestionController::class, 'importTemplate'])->whereIn('format', ['csv', 'docx']);
                });

                // Review before publishing: reviewers (and the super admin) publish or send back with a reason.
                Route::get('review/dashboard', [QuestionReviewController::class, 'dashboard'])->middleware('permission:review_dashboard');
                Route::get('review/daily', [QuestionReviewController::class, 'daily'])->middleware('permission:review_dashboard');
                Route::post('review/questions/{question}/publish', [QuestionReviewController::class, 'publish'])->where('question', IdCipher::ROUTE_PATTERN)->middleware('permission:review.update');
                Route::post('review/questions/{question}/reject', [QuestionReviewController::class, 'reject'])->where('question', IdCipher::ROUTE_PATTERN)->middleware('permission:review.update');
                Route::middleware('permission:review')->group(function () {
                    Route::get('review/questions', [QuestionReviewController::class, 'index']);
                    // Correct / delete: only while the question has not been used in a test (409 question_in_use).
                    Route::get('review/questions/{question}', [QuestionReviewController::class, 'show'])->where('question', IdCipher::ROUTE_PATTERN);
                    Route::put('review/questions/{question}', [QuestionReviewController::class, 'update'])->where('question', IdCipher::ROUTE_PATTERN);
                    Route::delete('review/questions/{question}', [QuestionReviewController::class, 'destroy'])->where('question', IdCipher::ROUTE_PATTERN);
                });
                // What every reviewer did: published / not published (with reasons), corrected (before → after), deleted.
                Route::get('review/log', [ReviewLogController::class, 'index'])->middleware('permission:review_log');
                Route::get('review/summary', [QuestionReviewController::class, 'summary'])->middleware('permission:review.view,review_dashboard.view,questions.view');

                // The team: members and what each may do (super admin only — "team" is never given to a member).
                Route::middleware('permission:team')->group(function () {
                    Route::get('staff', [StaffController::class, 'index']);
                    Route::get('staff/meta', [StaffController::class, 'meta']);
                    Route::get('staff/roles', [StaffRoleController::class, 'index']);
                    Route::post('staff/roles', [StaffRoleController::class, 'store']);
                    Route::put('staff/roles/{role:key}', [StaffRoleController::class, 'update']);
                    Route::delete('staff/roles/{role:key}', [StaffRoleController::class, 'destroy']);
                    Route::get('staff/{user}', [StaffController::class, 'show'])->where('user', IdCipher::ROUTE_PATTERN);
                    Route::post('staff', [StaffController::class, 'store']);
                    Route::put('staff/{user}', [StaffController::class, 'update'])->where('user', IdCipher::ROUTE_PATTERN);
                });

                Route::middleware('permission:adaptive')->group(function () {
                    Route::get('adaptive/stats', [AdminController::class, 'adaptiveStats']);
                    Route::get('adaptive/config', [AdminController::class, 'adaptiveConfig']);
                    Route::put('adaptive/config', [AdminController::class, 'updateAdaptiveConfig']);
                });

                // Points & badges: who earns points, points per test, badge levels
                Route::middleware('permission:badges')->group(function () {
                    Route::get('badges', [BadgeSettingsController::class, 'show']);
                    Route::put('badges', [BadgeSettingsController::class, 'update']);
                });
                Route::middleware('permission:badges.update')->group(function () {
                    Route::post('badges/reset', [BadgeSettingsController::class, 'reset']);
                    Route::post('badges/recalculate', [BadgeSettingsController::class, 'recalculate'])->middleware('throttle:6,1');
                });
                // The skill score is no longer shown (students see the overall percentage), so it has no admin settings page.
            });
        });
    });
});
