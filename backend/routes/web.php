<?php

use App\Http\Controllers\ParentReportController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

// The page a parent opens from the WhatsApp message (report picture + PDF button), and its preview picture.
Route::get('/report/{file}', [ParentReportController::class, 'page'])
    ->where('file', '[0-9a-f-]{36}')
    ->middleware('throttle:60,1')
    ->name('parent-report.page');
Route::get('/report/{file}/preview.jpg', [ParentReportController::class, 'preview'])
    ->where('file', '[0-9a-f-]{36}')
    ->middleware('throttle:120,1')
    ->name('parent-report.preview');
