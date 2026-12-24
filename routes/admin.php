<?php

use App\Http\Controllers\Admin\CategoryController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\EventController;
use App\Http\Controllers\Admin\OrderController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\Admin\VenueController;
use App\Http\Controllers\Organizer\TicketTypeController;
use Illuminate\Support\Facades\Route;

Route::prefix('admin')
    ->name('admin.')
    ->middleware(['auth', 'active', 'role:admin'])
    ->group(function () {
        // Dashboard
        Route::get('/', [DashboardController::class, 'index'])->name('dashboard');

        // Categories CRUD (except show)
        Route::resource('categories', CategoryController::class)->except(['show']);

        // Venues CRUD (except show)
        Route::resource('venues', VenueController::class)->except(['show']);

        // Users Management
        Route::get('users', [UserController::class, 'index'])->name('users.index');
        Route::get('users/{user}/edit', [UserController::class, 'edit'])->name('users.edit');
        Route::put('users/{user}', [UserController::class, 'update'])->name('users.update');
        Route::post('users/{user}/toggle', [UserController::class, 'toggle'])->name('users.toggle');

        // Events Approval, Trash & Management
        Route::get('events', [EventController::class, 'index'])->name('events.index');
        Route::delete('events-trash/empty', [EventController::class, 'emptyTrash'])->name('events.empty-trash');
        Route::get('events/{event}', [EventController::class, 'show'])->name('events.show');
        Route::delete('events/{event}', [EventController::class, 'destroy'])->name('events.destroy');
        Route::post('events/{event}/approve', [EventController::class, 'approve'])->name('events.approve');
        Route::post('events/{event}/reject', [EventController::class, 'reject'])->name('events.reject');
        Route::post('events/{event}/cancel', [EventController::class, 'cancel'])->name('events.cancel');
        Route::post('events/{id}/restore', [EventController::class, 'restore'])->name('events.restore');
        Route::delete('events/{id}/force-delete', [EventController::class, 'forceDestroy'])->name('events.force-destroy');

        // Ticket Types Sale Control
        Route::post('ticket-types/{ticket_type}/stop-sale', [TicketTypeController::class, 'stopSale'])->name('ticket-types.stop-sale');
        Route::post('ticket-types/{ticket_type}/reopen-sale', [TicketTypeController::class, 'reopenSale'])->name('ticket-types.reopen-sale');

        // Orders & Tickets Management
        Route::get('orders', [OrderController::class, 'index'])->name('orders.index');
        Route::get('orders/{order:order_code}', [OrderController::class, 'show'])->name('orders.show');
        Route::post('orders/{order:order_code}/cancel', [OrderController::class, 'cancel'])->name('orders.cancel');
        Route::post('orders/{order:order_code}/refund', [OrderController::class, 'refund'])->name('orders.refund');
        Route::post('tickets/{ticket:ticket_code}/cancel', [OrderController::class, 'cancelTicket'])->name('tickets.cancel');
    });
