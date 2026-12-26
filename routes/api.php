<?php

use App\Http\Controllers\Api\OwnerController;
use App\Http\Controllers\Api\PublicController;
use App\Http\Controllers\Api\SessionController;
use App\Http\Controllers\Api\SyncController;
use Illuminate\Support\Facades\Route;

Route::controller(SessionController::class)->group(function (): void {
    Route::get('door', 'door')->middleware('throttle:120,1');
    Route::post('join', 'join')->middleware('throttle:10,1');
    Route::post('pin', 'pin')->middleware('throttle:20,1');
    Route::post('enter', 'enter')->middleware('throttle:20,1');
});

Route::middleware('signed-in')->group(function (): void {
    Route::post('leave', [SessionController::class, 'leave']);
    Route::get('boot', [SessionController::class, 'boot']);
    Route::post('sync', [SyncController::class, 'sync']);
    Route::post('files/{id}', [SyncController::class, 'upload']);
    Route::get('files/{id}', [SyncController::class, 'file'])->whereUuid('id');
    Route::middleware('role:owner')->controller(OwnerController::class)->group(function (): void {
        Route::get('people', 'people');
        Route::post('people/{id?}', 'savePerson')->whereNumber('id');
        Route::post('devices', 'invite');
        Route::delete('devices/{id}', 'dropDevice')->whereNumber('id');
        Route::get('audits', 'audits');
        Route::post('slug', 'slug');
        Route::post('goodbye', 'goodbye');
    });
});

/** Without signing in: a customer follows an order, or looks at the showroom of a shop. */
Route::controller(PublicController::class)->prefix('p')->middleware('throttle:120,1')->group(function (): void {
    Route::get('track/{token}', 'track');
    Route::post('track/{token}', 'answer')->middleware('throttle:10,1');
    Route::get('shop/{slug}', 'showroom');
    Route::post('shop/{slug}', 'book')->middleware('throttle:6,1');
    Route::get('file/{id}', 'file')->whereUuid('id');
});
