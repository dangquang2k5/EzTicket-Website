<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Event;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\TicketType;
use App\Models\User;
use App\Models\Venue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class OrganizerTicketTypeTest extends TestCase
{
    use RefreshDatabase;

    public function test_create_form_contains_zone_and_description_inputs(): void
    {
        $organizer = User::factory()->organizer()->create();
        $event = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);

        $response = $this->actingAs($organizer)
            ->get(route('organizer.events.ticket-types.create', $event));

        $response->assertOk();
        $response->assertSee('name="zone"', false);
        $response->assertSee('name="description"', false);
        $response->assertSee('Quyền lợi của loại vé');
    }

    public function test_organizer_can_store_zone_and_description(): void
    {
        $organizer = User::factory()->organizer()->create();
        $event = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);

        $response = $this->actingAs($organizer)->post(
            route('organizer.events.ticket-types.store', $event),
            [
                'name' => 'Vé VIP',
                'zone' => 'Khu A - Sát sân khấu',
                'description' => 'Bao gồm nước uống, quà tặng và gặp gỡ nghệ sĩ.',
                'price' => 500000,
                'quantity' => 100,
                'sale_start' => now()->subDay()->format('Y-m-d H:i:s'),
                'sale_end' => now()->addDays(10)->format('Y-m-d H:i:s'),
                'max_per_order' => 4,
            ],
        );

        $response->assertRedirect(route('organizer.events.show', $event));

        $this->assertDatabaseHas('ticket_types', [
            'event_id' => $event->id,
            'name' => 'Vé VIP',
            'zone' => 'Khu A - Sát sân khấu',
            'description' => 'Bao gồm nước uống, quà tặng và gặp gỡ nghệ sĩ.',
        ]);
    }

    public function test_event_page_displays_zone_and_description_of_each_ticket_type(): void
    {
        $organizer = User::factory()->organizer()->create();
        $event = Event::factory()->create(['organizer_id' => $organizer->id]);
        TicketType::factory()->create([
            'event_id' => $event->id,
            'name' => 'Vé Tiêu Chuẩn',
            'zone' => 'Khu B',
            'description' => 'Lối vào khu vực khán đài B.',
        ]);

        $response = $this->actingAs($organizer)->get(route('organizer.events.show', $event));

        $response->assertOk();
        $response->assertSee('Khu vực');
        $response->assertSee('Khu B');
        $response->assertSee('Lối vào khu vực khán đài B.');
    }

    public function test_edit_form_prefills_zone_and_description(): void
    {
        $organizer = User::factory()->organizer()->create();
        $event = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);
        $ticketType = TicketType::factory()->create([
            'event_id' => $event->id,
            'name' => 'Vé VIP',
            'zone' => 'Khu A - Sát sân khấu',
            'description' => 'Bao gồm nước uống, quà tặng và gặp gỡ nghệ sĩ.',
        ]);

        $response = $this->actingAs($organizer)
            ->get(route('organizer.ticket-types.edit', $ticketType));

        $response->assertOk();
        $response->assertSee('Khu A - Sát sân khấu');
        $response->assertSee('Bao gồm nước uống, quà tặng và gặp gỡ nghệ sĩ.');
    }

    public function test_organizer_can_update_and_clear_zone_and_description(): void
    {
        $organizer = User::factory()->organizer()->create();
        $event = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);
        $ticketType = TicketType::factory()->create([
            'event_id' => $event->id,
            'name' => 'Vé VIP',
            'zone' => 'Khu A',
            'description' => 'Quyền lợi cũ.',
            'price' => 500000,
            'quantity' => 50,
            'max_per_order' => 4,
        ]);

        $basePayload = [
            'name' => 'Vé VIP Nâng Cấp',
            'price' => 650000,
            'quantity' => 60,
            'sale_start' => now()->subDay()->format('Y-m-d H:i:s'),
            'sale_end' => now()->addDays(10)->format('Y-m-d H:i:s'),
            'max_per_order' => 4,
        ];

        $this->actingAs($organizer)
            ->put(route('organizer.ticket-types.update', $ticketType), [
                ...$basePayload,
                'zone' => 'Khu VVIP - Hàng đầu',
                'description' => 'Bao gồm check-in lối riêng và hậu trường.',
            ])
            ->assertRedirect(route('organizer.events.show', $event));

        $this->assertDatabaseHas('ticket_types', [
            'id' => $ticketType->id,
            'name' => 'Vé VIP Nâng Cấp',
            'zone' => 'Khu VVIP - Hàng đầu',
            'description' => 'Bao gồm check-in lối riêng và hậu trường.',
        ]);

        $this->actingAs($organizer)
            ->put(route('organizer.ticket-types.update', $ticketType), [
                ...$basePayload,
                'zone' => null,
                'description' => null,
            ])
            ->assertRedirect(route('organizer.events.show', $event));

        $this->assertDatabaseHas('ticket_types', [
            'id' => $ticketType->id,
            'zone' => null,
            'description' => null,
        ]);
    }

    public function test_validation_rejects_overlong_zone_and_description(): void
    {
        $organizer = User::factory()->organizer()->create();
        $event = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);

        $response = $this->actingAs($organizer)->post(
            route('organizer.events.ticket-types.store', $event),
            [
                'name' => 'Vé Quá Dài',
                'zone' => str_repeat('A', 101),
                'description' => str_repeat('B', 1001),
                'price' => 200000,
                'quantity' => 20,
                'sale_start' => now()->subDay()->format('Y-m-d H:i:s'),
                'sale_end' => now()->addDays(5)->format('Y-m-d H:i:s'),
                'max_per_order' => 2,
            ],
        );

        $response->assertSessionHasErrors(['zone', 'description']);
        $this->assertDatabaseMissing('ticket_types', [
            'event_id' => $event->id,
            'name' => 'Vé Quá Dài',
        ]);
    }

    public function test_another_organizer_cannot_update_ticket_type_zone_or_description(): void
    {
        $owner = User::factory()->organizer()->create();
        $intruder = User::factory()->organizer()->create();
        $event = Event::factory()->draft()->create(['organizer_id' => $owner->id]);
        $ticketType = TicketType::factory()->create([
            'event_id' => $event->id,
            'zone' => 'Khu Gốc',
            'description' => 'Quyền lợi gốc.',
        ]);

        $this->actingAs($intruder)
            ->put(route('organizer.ticket-types.update', $ticketType), [
                'name' => 'Vé Bị Sửa',
                'zone' => 'Khu Hacked',
                'description' => 'Bị thay đổi trái phép.',
                'price' => 100000,
                'quantity' => 10,
                'sale_start' => now()->subDay()->format('Y-m-d H:i:s'),
                'sale_end' => now()->addDays(5)->format('Y-m-d H:i:s'),
                'max_per_order' => 2,
            ])
            ->assertForbidden();

        $this->assertDatabaseHas('ticket_types', [
            'id' => $ticketType->id,
            'zone' => 'Khu Gốc',
            'description' => 'Quyền lợi gốc.',
        ]);
    }

    public function test_updating_ticket_type_with_zero_sold_rejects_zero_quantity(): void
    {
        $organizer = User::factory()->organizer()->create();
        $event = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);
        $ticketType = TicketType::factory()->create([
            'event_id' => $event->id,
            'quantity' => 50,
            'sold' => 0,
        ]);

        $this->actingAs($organizer)
            ->put(route('organizer.ticket-types.update', $ticketType), [
                'name' => $ticketType->name,
                'price' => 150000,
                'quantity' => 0,
                'sale_start' => now()->subDay()->format('Y-m-d H:i:s'),
                'sale_end' => now()->addDays(5)->format('Y-m-d H:i:s'),
                'max_per_order' => 4,
            ])
            ->assertSessionHasErrors('quantity');

        $this->assertSame(50, $ticketType->fresh()->quantity);
    }

    public function test_soft_deleting_draft_event_preserves_banner_until_force_delete(): void
    {
        Storage::fake('public');

        $organizer = User::factory()->organizer()->create();
        $category = Category::factory()->create();
        $venue = Venue::factory()->create();

        $bannerFile = extension_loaded('gd')
            ? UploadedFile::fake()->image('banner.jpg', 600, 400)
            : UploadedFile::fake()->createWithContent(
                'banner.png',
                (string) base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', true)
            );

        $this->actingAs($organizer)->post(route('organizer.events.store'), [
            'title' => 'Sự Kiện Có Banner Test',
            'category_id' => $category->id,
            'venue_id' => $venue->id,
            'start_time' => now()->addDays(5)->format('Y-m-d H:i:s'),
            'end_time' => now()->addDays(5)->addHours(3)->format('Y-m-d H:i:s'),
            'description' => 'Mô tả sự kiện test banner.',
            'banner' => $bannerFile,
        ])->assertRedirect();

        $event = Event::where('title', 'Sự Kiện Có Banner Test')->firstOrFail();
        $bannerPath = $event->banner_path;
        $this->assertNotNull($bannerPath);
        Storage::disk('public')->assertExists($bannerPath);

        $this->actingAs($organizer)
            ->delete(route('organizer.events.destroy', $event))
            ->assertRedirect(route('organizer.events.index'));

        $this->assertSoftDeleted('events', ['id' => $event->id]);
        Storage::disk('public')->assertExists($bannerPath);

        $event->forceDelete();
        Storage::disk('public')->assertMissing($bannerPath);
    }

    public function test_organizer_validations_enforce_venue_capacity_sale_window_schedule_overlap_and_withdraw(): void
    {
        $organizer = User::factory()->organizer()->create();
        $category = Category::factory()->create();
        $venue = Venue::factory()->create(['capacity' => 100]);

        $startTime = now()->addDays(10)->startOfHour();
        $endTime = $startTime->copy()->addHours(4);

        $event = Event::factory()->draft()->create([
            'organizer_id' => $organizer->id,
            'category_id' => $category->id,
            'venue_id' => $venue->id,
            'start_time' => $startTime,
            'end_time' => $endTime,
        ]);

        // 1. Reject ticket quantity exceeding venue capacity (120 > 100)
        $this->actingAs($organizer)->post(route('organizer.events.ticket-types.store', $event), [
            'name' => 'Vé Vượt Sức Chứa',
            'price' => 100000,
            'quantity' => 120,
            'sale_start' => now()->format('Y-m-d H:i:s'),
            'sale_end' => $startTime->format('Y-m-d H:i:s'),
            'max_per_order' => 4,
        ])->assertSessionHasErrors('quantity');

        // 2. Reject sale_end after event end_time
        $this->actingAs($organizer)->post(route('organizer.events.ticket-types.store', $event), [
            'name' => 'Vé Sai Lịch Bán',
            'price' => 100000,
            'quantity' => 50,
            'sale_start' => now()->format('Y-m-d H:i:s'),
            'sale_end' => $endTime->copy()->addDay()->format('Y-m-d H:i:s'),
            'max_per_order' => 4,
        ])->assertSessionHasErrors('sale_end');

        // 3. Valid ticket creation, submit to PENDING, check venue double-booking block, then withdraw back to DRAFT
        $this->actingAs($organizer)->post(route('organizer.events.ticket-types.store', $event), [
            'name' => 'Vé Hợp Lệ',
            'price' => 49500,
            'quantity' => 80,
            'sale_start' => now()->format('Y-m-d H:i:s'),
            'sale_end' => $startTime->format('Y-m-d H:i:s'),
            'max_per_order' => 4,
        ])->assertRedirect(route('organizer.events.show', $event));

        $this->actingAs($organizer)->post(route('organizer.events.submit', $event))->assertSessionHas('success');
        $this->assertTrue($event->fresh()->isPending());

        // Overlapping event at the same venue & time is rejected
        $this->actingAs($organizer)->post(route('organizer.events.store'), [
            'title' => 'Sự Kiện Đụng Lịch Địa Điểm',
            'category_id' => $category->id,
            'venue_id' => $venue->id,
            'start_time' => $startTime->copy()->addHour()->format('Y-m-d H:i:s'),
            'end_time' => $endTime->copy()->addHour()->format('Y-m-d H:i:s'),
            'description' => 'Trùng giờ hội trường.',
        ])->assertSessionHasErrors('venue_id');

        // Withdraw pending submission back to draft
        $this->actingAs($organizer)->post(route('organizer.events.withdraw', $event))->assertSessionHas('success');
        $this->assertTrue($event->fresh()->isDraft());
    }

    public function test_organizer_can_edit_sold_published_event_with_datetime_local_and_locks_core_fields(): void
    {
        $organizer = User::factory()->organizer()->create();
        $category = Category::factory()->create();
        $venue = Venue::factory()->create(['capacity' => 500]);

        $startWithSeconds = now()->addDays(10)->setHour(19)->setMinute(30)->setSecond(45);
        $endWithSeconds = $startWithSeconds->copy()->addHours(3);

        $event = Event::factory()->published()->create([
            'organizer_id' => $organizer->id,
            'category_id' => $category->id,
            'venue_id' => $venue->id,
            'start_time' => $startWithSeconds,
            'end_time' => $endWithSeconds,
        ]);

        $soldType = TicketType::factory()->create([
            'event_id' => $event->id,
            'name' => 'Vé VIP',
            'zone' => 'Khu A',
            'price' => 500000,
            'quantity' => 100,
            'sold' => 5,
            'sale_start' => now()->subDay(),
            'sale_end' => $startWithSeconds->copy()->subHour(),
        ]);

        // 1. Submitting HTML datetime-local (without :ss) succeeds when updating description
        $this->actingAs($organizer)->put(route('organizer.events.update', $event), [
            'title' => $event->title,
            'category_id' => $category->id,
            'venue_id' => $venue->id,
            'start_time' => $startWithSeconds->format('Y-m-d\TH:i'),
            'end_time' => $endWithSeconds->format('Y-m-d\TH:i'),
            'description' => 'Mô tả đã cập nhật thành công.',
        ])->assertRedirect(route('organizer.events.show', $event));

        $this->assertSame('Mô tả đã cập nhật thành công.', $event->fresh()->description);

        // 2. Shortening end_time on a sold published event is blocked
        $this->actingAs($organizer)->put(route('organizer.events.update', $event), [
            'title' => $event->title,
            'category_id' => $category->id,
            'venue_id' => $venue->id,
            'start_time' => $startWithSeconds->format('Y-m-d\TH:i'),
            'end_time' => $endWithSeconds->copy()->subHour()->format('Y-m-d\TH:i'),
            'description' => 'Cố tình rút ngắn giờ kết thúc.',
        ])->assertSessionHasErrors('end_time');

        // 3. Changing zone on a sold ticket type is blocked
        $this->actingAs($organizer)->put(route('organizer.ticket-types.update', $soldType), [
            'name' => 'Vé VIP',
            'zone' => 'Khán đài xa',
            'price' => 500000,
            'quantity' => 100,
            'sale_start' => $soldType->sale_start->format('Y-m-d H:i:s'),
            'sale_end' => $soldType->sale_end->format('Y-m-d H:i:s'),
            'max_per_order' => 10,
        ])->assertSessionHasErrors('zone');

        // 4. Deleting a ticket type with sold = 0 but historical cancelled OrderItem flashes friendly error instead of 403
        $cancelledHistoryType = TicketType::factory()->create([
            'event_id' => $event->id,
            'sold' => 0,
        ]);
        $cancelledOrder = Order::factory()->cancelled()->create();
        OrderItem::factory()->create([
            'order_id' => $cancelledOrder->id,
            'ticket_type_id' => $cancelledHistoryType->id,
            'quantity' => 1,
        ]);

        $this->actingAs($organizer)
            ->from(route('organizer.events.show', $event))
            ->delete(route('organizer.ticket-types.destroy', $cancelledHistoryType))
            ->assertRedirect(route('organizer.events.show', $event))
            ->assertSessionHas('error');
    }
}
