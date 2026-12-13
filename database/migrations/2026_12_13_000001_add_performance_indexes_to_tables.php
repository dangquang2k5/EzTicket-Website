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
        Schema::table('orders', function (Blueprint $table) {
            $table->index(['status', 'expires_at'], 'orders_status_expires_at_index');
        });

        Schema::table('venues', function (Blueprint $table) {
            $table->index('city', 'venues_city_index');
        });

        Schema::table('tickets', function (Blueprint $table) {
            $table->index('status', 'tickets_status_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex('orders_status_expires_at_index');
        });

        Schema::table('venues', function (Blueprint $table) {
            $table->dropIndex('venues_city_index');
        });

        Schema::table('tickets', function (Blueprint $table) {
            $table->dropIndex('tickets_status_index');
        });
    }
};
