<?php

use App\Http\Controllers\ActivityController;
use App\Http\Controllers\Admin\AdminController;
use App\Http\Controllers\Admin\CatalogController as AdminCatalogController;
use App\Http\Controllers\Admin\ContactMessageController;
use App\Http\Controllers\Admin\ContentHealthController;
use App\Http\Controllers\Admin\CouponController;
use App\Http\Controllers\Admin\NoteController as AdminNoteController;
use App\Http\Controllers\Admin\QuestionController;
use App\Http\Controllers\Admin\ReportController;
use App\Http\Controllers\Admin\SubscriptionController as AdminSubscriptionController;
use App\Http\Controllers\Admin\TestLogController;
use App\Http\Controllers\AttemptController;
use App\Http\Controllers\Auth\AuthController;
use App\Http\Controllers\Auth\EmailVerificationController;
use App\Http\Controllers\Auth\PasswordController;
use App\Http\Controllers\Auth\TwoFactorController;
use App\Http\Controllers\BookmarkController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\InsightsController;
use App\Http\Controllers\NoteController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ParentReportController;
use App\Http\Controllers\PracticeController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\ProfileCourseController;
use App\Http\Controllers\PublicCatalogController;
use App\Http\Controllers\ReferralController;
use App\Http\Controllers\ResultController;
use App\Http\Controllers\StreakController;
use App\Http\Controllers\SubscriptionController;
use App\Services\Catalog\CatalogManagementService;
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
    });

    // Razorpay → server notification (signed with the webhook secret, no user token).
    // Journey tracking from the browser (guests too; signed-in users are read from the token).
    Route::post('track', [ActivityController::class, 'store'])->middleware('throttle:track');

    Route::post('payments/razorpay/webhook', [SubscriptionController::class, 'webhook'])->middleware('throttle:60,1');

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/signout', [AuthController::class, 'signout']);
        Route::put('auth/password', [PasswordController::class, 'change'])->middleware('throttle:auth');
        Route::post('auth/2fa/setup', [TwoFactorController::class, 'setup']);
        Route::post('auth/2fa/confirm', [TwoFactorController::class, 'confirm'])->middleware('throttle:auth');
        Route::post('auth/2fa/disable', [TwoFactorController::class, 'disable'])->middleware('throttle:auth');

        Route::middleware('verified.api')->group(function () {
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
            Route::get('attempts', [AttemptController::class, 'index']);
            Route::get('attempts/active', [AttemptController::class, 'active']);
            Route::post('attempts', [AttemptController::class, 'store'])->middleware('throttle:attempt-start');
            Route::get('attempts/{attempt}', [AttemptController::class, 'show']);
            Route::put('attempts/{attempt}/answers/{question}', [AttemptController::class, 'saveAnswer'])->whereNumber('question')->middleware('throttle:autosave');
            Route::post('attempts/{attempt}/submit', [AttemptController::class, 'submit']);
            Route::post('attempts/{attempt}/continue-here', [AttemptController::class, 'continueHere']);
            Route::post('attempts/{attempt}/focus-lost', [AttemptController::class, 'focusLost'])->middleware('throttle:autosave');
            Route::post('attempts/{attempt}/events', [AttemptController::class, 'events'])->middleware('throttle:autosave');

            // ------------------------------------------------------------ practice extras
            Route::get('mistakes', [PracticeController::class, 'mistakes']);
            Route::get('leaderboard', [PracticeController::class, 'leaderboard']);
            Route::get('bookmarks', [BookmarkController::class, 'index']);
            Route::get('bookmarks/ids', [BookmarkController::class, 'ids']);
            Route::post('bookmarks/{question}', [BookmarkController::class, 'store'])->whereNumber('question')->middleware('throttle:autosave');
            Route::delete('bookmarks/{question}', [BookmarkController::class, 'destroy'])->whereNumber('question');

            // ------------------------------------------------------------ referrals (parent reports are in the admin panel)
            Route::get('referrals', [ReferralController::class, 'show']);
            Route::post('questions/{question}/report', [PracticeController::class, 'report'])->middleware('throttle:attempt-start');

            // ------------------------------------------------------------ notes
            Route::get('notes', [NoteController::class, 'index']);
            Route::get('notes/{note}', [NoteController::class, 'show']);
            Route::get('notes/{note}/file', [NoteController::class, 'file']);

            Route::get('results/{attempt}', [ResultController::class, 'show']);
            Route::get('results/{attempt}/review', [ResultController::class, 'review']);
            Route::get('results/{attempt}/compare', [ResultController::class, 'compare']);

            // ------------------------------------------------------------ insights
            Route::get('dashboard', [InsightsController::class, 'dashboard']);
            Route::get('streak', [StreakController::class, 'show']);
            Route::get('skill-score', [InsightsController::class, 'skill']);
            Route::get('progress', [InsightsController::class, 'progress']);
            Route::get('progress/subjects/{subject}', [InsightsController::class, 'progressSubject'])->whereNumber('subject');
            Route::get('progress/topics/{topic}/mistakes', [InsightsController::class, 'topicMistakes'])->whereNumber('topic');

            // ------------------------------------------------------------ subscription (student)
            Route::get('subscription', [SubscriptionController::class, 'show']);
            Route::post('subscription/requests', [SubscriptionController::class, 'store'])->middleware('throttle:attempt-start');
            Route::post('subscription/checkout', [SubscriptionController::class, 'checkout'])->middleware('throttle:attempt-start');
            Route::post('subscription/checkout/verify', [SubscriptionController::class, 'verify'])->middleware('throttle:attempt-start');
            Route::post('subscription/checkout/cancel', [SubscriptionController::class, 'cancelCheckout'])->middleware('throttle:attempt-start');
            Route::post('subscription/coupon', [SubscriptionController::class, 'coupon'])->middleware('throttle:attempt-start');
            Route::post('subscription/cart', [SubscriptionController::class, 'cart'])->middleware('throttle:attempt-start');
            Route::get('subscription/receipts', [SubscriptionController::class, 'receipts']);
            Route::get('subscription/receipts/{subscription}', [SubscriptionController::class, 'receipt'])->whereNumber('subscription');

            // ------------------------------------------------------------ in-app messages (bell)
            Route::get('notifications', [NotificationController::class, 'index']);
            Route::post('notifications/read', [NotificationController::class, 'read']);

            // ------------------------------------------------------------ admin (RBAC)
            Route::prefix('admin')->group(function () {
                Route::get('analytics', [AdminController::class, 'analytics'])->middleware('permission:analytics.view');
                Route::get('students', [AdminController::class, 'students'])->middleware('permission:students.manage');
                Route::get('students/export', [ReportController::class, 'exportStudents'])->middleware(['permission:students.manage', 'throttle:export']);
                Route::get('revenue', [ReportController::class, 'revenue'])->middleware('permission:subscriptions.manage');
                Route::get('activity', [ActivityController::class, 'index'])->middleware('permission:students.manage');
                Route::get('activity/summary', [ActivityController::class, 'summary'])->middleware('permission:students.manage');
                Route::get('activity/students', [ActivityController::class, 'students'])->middleware('permission:students.manage');
                Route::get('test-logs/students', [TestLogController::class, 'students'])->middleware('permission:results.view');
                Route::get('test-logs', [TestLogController::class, 'index'])->middleware('permission:results.view');
                Route::get('test-logs/{attempt}', [TestLogController::class, 'show'])->middleware('permission:results.view');

                // Study notes (text and/or PDF) per class / exam
                Route::middleware('permission:catalog.manage')->group(function () {
                    Route::get('notes', [AdminNoteController::class, 'index']);
                    Route::post('notes', [AdminNoteController::class, 'store']);
                    Route::post('notes/{note}', [AdminNoteController::class, 'update']);
                    Route::put('notes/{note}/status', [AdminNoteController::class, 'updateStatus']);
                    Route::delete('notes/{note}', [AdminNoteController::class, 'destroy']);
                });

                // Questions students reported as wrong / unclear
                Route::middleware('permission:questions.manage')->group(function () {
                    Route::get('question-reports', [ReportController::class, 'questionReports']);
                    Route::put('question-reports/{report}', [ReportController::class, 'updateQuestionReport']);
                    Route::post('questions/{question}/image', [QuestionController::class, 'uploadImage']);
                    Route::delete('questions/{question}/image', [QuestionController::class, 'deleteImage']);
                    Route::post('questions/{question}/options/{label}/image', [QuestionController::class, 'uploadOptionImage'])->whereIn('label', ['A', 'B', 'C', 'D']);
                    Route::delete('questions/{question}/options/{label}/image', [QuestionController::class, 'deleteOptionImage'])->whereIn('label', ['A', 'B', 'C', 'D']);
                });
                Route::put('students/{student}/status', [AdminController::class, 'updateStudentStatus'])->middleware('permission:students.manage');
                Route::get('students/{student}/parent-report', [ParentReportController::class, 'show'])->middleware('permission:students.manage');
                Route::post('students/{student}/parent-report/pdf', [ParentReportController::class, 'storePdf'])->middleware('permission:students.manage');
                Route::put('students/{student}/parent', [ParentReportController::class, 'update'])->middleware('permission:students.manage');

                // Contact us messages and the details shown on the Contact page
                Route::middleware('permission:students.manage')->group(function () {
                    Route::get('contact-messages', [ContactMessageController::class, 'index']);
                    Route::put('contact-messages/{message}', [ContactMessageController::class, 'update']);
                    Route::get('contact-details', [ContactMessageController::class, 'details']);
                    Route::put('contact-details', [ContactMessageController::class, 'updateDetails']);
                });
                Route::middleware('permission:results.view')->group(function () {
                    Route::get('results', [AdminController::class, 'results']);
                    Route::get('results/students', [AdminController::class, 'resultStudents']);
                    Route::get('results/students/{student}', [AdminController::class, 'studentResults'])->whereNumber('student');
                });

                // Subscriptions, plans and the free-test allowance
                Route::middleware('permission:subscriptions.manage')->group(function () {
                    Route::get('subscriptions', [AdminSubscriptionController::class, 'index']);
                    Route::post('subscriptions/{subscription}/approve', [AdminSubscriptionController::class, 'approve']);
                    Route::post('subscriptions/{subscription}/reject', [AdminSubscriptionController::class, 'reject']);
                    Route::post('subscriptions/{subscription}/cancel', [AdminSubscriptionController::class, 'cancel']);
                    Route::post('subscriptions/{subscription}/refund', [AdminSubscriptionController::class, 'refund']);
                    Route::get('coupons', [CouponController::class, 'index']);
                    Route::post('coupons', [CouponController::class, 'store']);
                    Route::put('coupons/{coupon}', [CouponController::class, 'update']);
                    Route::put('coupons/{coupon}/status', [CouponController::class, 'updateStatus']);
                    Route::delete('coupons/{coupon}', [CouponController::class, 'destroy']);
                    Route::post('students/{student}/subscriptions', [AdminSubscriptionController::class, 'grant']);
                    Route::get('plans', [AdminSubscriptionController::class, 'plans']);
                    Route::get('plans/meta', [AdminSubscriptionController::class, 'meta']);
                    Route::post('plans/reset-defaults', [AdminSubscriptionController::class, 'resetDefaults']);
                    Route::post('plans/batch-update', [AdminSubscriptionController::class, 'batchUpdate']);
                    Route::post('plans', [AdminSubscriptionController::class, 'storePlan']);
                    Route::put('plans/{plan}', [AdminSubscriptionController::class, 'updatePlan']);
                    Route::put('plans/{plan}/status', [AdminSubscriptionController::class, 'updatePlanStatus']);
                    Route::delete('plans/{plan}', [AdminSubscriptionController::class, 'destroyPlan']);
                    Route::put('free-tests', [AdminSubscriptionController::class, 'updateFreeTests']);
                });
                Route::get('catalog/tree', [AdminController::class, 'catalogTree'])->middleware('permission:catalog.manage');
                Route::get('content-health', ContentHealthController::class)->middleware('permission:catalog.manage,questions.manage');

                // Catalog management: classes, boards, exams, subjects, topics
                // Read access also for question editors (the question form is filled from it).
                Route::get('catalog', [AdminCatalogController::class, 'index'])->middleware('permission:catalog.manage,questions.manage');
                Route::middleware('permission:catalog.manage')->group(function () {
                    Route::post('catalog/{type}', [AdminCatalogController::class, 'store'])->whereIn('type', CatalogManagementService::TYPES);
                    Route::put('catalog/{type}/{id}', [AdminCatalogController::class, 'update'])->whereIn('type', CatalogManagementService::TYPES)->whereNumber('id');
                    Route::delete('catalog/{type}/{id}', [AdminCatalogController::class, 'destroy'])->whereIn('type', CatalogManagementService::TYPES)->whereNumber('id');
                });

                // Test rules: question count, duration, marking
                Route::middleware('permission:tests.configure')->group(function () {
                    Route::get('test-rules', [AdminCatalogController::class, 'testRules']);
                    Route::put('test-rules', [AdminCatalogController::class, 'updateTestRules']);
                    Route::put('test-rules/courses/{type}/{id}', [AdminCatalogController::class, 'updateCourseTestRules'])->whereIn('type', ['class', 'exam'])->whereNumber('id');
                });

                Route::middleware('permission:questions.manage')->group(function () {
                    Route::get('questions', [QuestionController::class, 'index']);
                    Route::post('questions', [QuestionController::class, 'store']);
                    Route::put('questions/{question}', [QuestionController::class, 'update']);
                    Route::put('questions/{question}/status', [QuestionController::class, 'updateStatus']);
                    Route::delete('questions/{question}', [QuestionController::class, 'destroy']);
                });
                Route::post('questions/import', [QuestionController::class, 'import'])->middleware('permission:questions.import');

                Route::middleware('permission:adaptive.manage')->group(function () {
                    Route::get('adaptive/stats', [AdminController::class, 'adaptiveStats']);
                    Route::get('adaptive/config', [AdminController::class, 'adaptiveConfig']);
                    Route::put('adaptive/config', [AdminController::class, 'updateAdaptiveConfig']);
                });
                // The skill score is no longer shown (students see the overall percentage), so it has no admin settings page.
            });
        });
    });
});
