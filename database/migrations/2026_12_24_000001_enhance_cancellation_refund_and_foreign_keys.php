<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::disableForeignKeyConstraints();

        try {
            Schema::table('events', function (Blueprint $table): void {
                $table->dropForeign(['organizer_id']);
                $table->foreign('organizer_id')
                    ->references('id')
                    ->on('users')
                    ->restrictOnDelete();
            });

            Schema::table('ticket_types', function (Blueprint $table): void {
                $table->boolean('is_active')->default(true)->after('max_per_order');
                $table->dropForeign(['event_id']);
                $table->foreign('event_id')
                    ->references('id')
                    ->on('events')
                    ->restrictOnDelete();
            });

            Schema::table('orders', function (Blueprint $table): void {
                $table->decimal('refunded_amount', 12, 0)->default(0)->after('total_amount');
                $table->dateTime('refunded_at')->nullable()->after('paid_at');
                $table->string('refund_reason', 500)->nullable()->after('refunded_at');

                $table->dropForeign(['user_id']);
                $table->foreign('user_id')
                    ->references('id')
                    ->on('users')
                    ->restrictOnDelete();
            });

            Schema::table('order_items', function (Blueprint $table): void {
                $table->dropForeign(['order_id']);
                $table->dropForeign(['ticket_type_id']);

                $table->foreign('order_id')
                    ->references('id')
                    ->on('orders')
                    ->restrictOnDelete();
                $table->foreign('ticket_type_id')
                    ->references('id')
                    ->on('ticket_types')
                    ->restrictOnDelete();
            });

            Schema::table('tickets', function (Blueprint $table): void {
                $table->dateTime('cancelled_at')->nullable()->after('checked_in_by');
                $table->foreignId('cancelled_by')
                    ->nullable()
                    ->after('cancelled_at')
                    ->constrained('users')
                    ->nullOnDelete();
                $table->string('cancel_reason', 500)->nullable()->after('cancelled_by');

                $table->dropForeign(['order_item_id']);
                $table->foreign('order_item_id')
                    ->references('id')
                    ->on('order_items')
                    ->restrictOnDelete();
            });
        } finally {
            Schema::enableForeignKeyConstraints();
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::disableForeignKeyConstraints();

        try {
            Schema::table('tickets', function (Blueprint $table): void {
                $table->dropForeign(['order_item_id']);
                $table->foreign('order_item_id')
                    ->references('id')
                    ->on('order_items')
                    ->cascadeOnDelete();

                $table->dropConstrainedForeignId('cancelled_by');
                $table->dropColumn(['cancelled_at', 'cancel_reason']);
            });

            Schema::table('order_items', function (Blueprint $table): void {
                $table->dropForeign(['order_id']);
                $table->dropForeign(['ticket_type_id']);

                $table->foreign('order_id')
                    ->references('id')
                    ->on('orders')
                    ->cascadeOnDelete();
                $table->foreign('ticket_type_id')
                    ->references('id')
                    ->on('ticket_types')
                    ->cascadeOnDelete();
            });

            Schema::table('orders', function (Blueprint $table): void {
                $table->dropForeign(['user_id']);
                $table->foreign('user_id')
                    ->references('id')
                    ->on('users')
                    ->cascadeOnDelete();

                $table->dropColumn(['refunded_amount', 'refunded_at', 'refund_reason']);
            });

            Schema::table('ticket_types', function (Blueprint $table): void {
                $table->dropForeign(['event_id']);
                $table->foreign('event_id')
                    ->references('id')
                    ->on('events')
                    ->cascadeOnDelete();

                $table->dropColumn('is_active');
            });

            Schema::table('events', function (Blueprint $table): void {
                $table->dropForeign(['organizer_id']);
                $table->foreign('organizer_id')
                    ->references('id')
                    ->on('users')
                    ->cascadeOnDelete();
            });
        } finally {
            Schema::enableForeignKeyConstraints();
        }
    }
};
