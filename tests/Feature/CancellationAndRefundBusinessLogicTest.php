<?php

namespace Tests\Feature;

use App\Enums\EventStatus;
use App\Enums\OrderStatus;
use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use App\Mail\EventCancelledMail;
use App\Models\Event;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Ticket;
use App\Models\TicketType;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class CancellationAndRefundBusinessLogicTest extends TestCase
{
    use RefreshDatabase;

    public function test_draft_event_without_orders_allows_soft_delete_but_event_with_orders_or_ended_blocks_delete_and_cancel(): void
    {
        $admin = User::factory()->admin()->create();
        $organizer = User::factory()->organizer()->create();

        // 1. Draft event without orders can be soft-deleted by Organizer and Admin
        $draftByOrg = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);
        $this->actingAs($organizer)
            ->delete(route('organizer.events.destroy', $draftByOrg))
            ->assertRedirect(route('organizer.events.index'))
            ->assertSessionHas('success');
        $this->assertSoftDeleted('events', ['id' => $draftByOrg->id]);

        $draftByAdmin = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);
        $this->actingAs($admin)
            ->delete(route('admin.events.destroy', $draftByAdmin))
            ->assertRedirect(route('admin.events.index'))
            ->assertSessionHas('success');
        $this->assertSoftDeleted('events', ['id' => $draftByAdmin->id]);

        // 2. Event with order history (even if back in DRAFT) blocks soft-delete and forceDelete
        $orderedDraft = Event::factory()->draft()->create(['organizer_id' => $organizer->id]);
        $orderedType = TicketType::factory()->create(['event_id' => $orderedDraft->id, 'sold' => 1]);
        $order = Order::factory()->paid()->create();
        OrderItem::factory()->create([
            'order_id' => $order->id,
            'ticket_type_id' => $orderedType->id,
            'quantity' => 1,
        ]);

        $this->actingAs($organizer)
            ->from(route('organizer.events.show', $orderedDraft))
            ->delete(route('organizer.events.destroy', $orderedDraft))
            ->assertRedirect(route('organizer.events.show', $orderedDraft))
            ->assertSessionHas('error');
        $this->assertNotSoftDeleted('events', ['id' => $orderedDraft->id]);

        $this->actingAs($admin)
            ->from(route('admin.events.show', $orderedDraft))
            ->delete(route('admin.events.destroy', $orderedDraft))
            ->assertRedirect(route('admin.events.show', $orderedDraft))
            ->assertSessionHas('error');
        $this->assertNotSoftDeleted('events', ['id' => $orderedDraft->id]);

        // 3. Ended event blocks soft-delete, cancel, and force-delete
        $endedDraft = Event::factory()->draft()->create([
            'organizer_id' => $organizer->id,
            'start_time' => now()->subDays(3),
            'end_time' => now()->subDays(2),
        ]);
        $this->actingAs($organizer)
            ->from(route('organizer.events.index'))
            ->delete(route('organizer.events.destroy', $endedDraft))
            ->assertSessionHas('error');
        $this->assertNotSoftDeleted('events', ['id' => $endedDraft->id]);

        $endedPublished = Event::factory()->published()->create([
            'organizer_id' => $organizer->id,
            'start_time' => now()->subDays(2),
            'end_time' => now()->subHour(),
        ]);
        $this->actingAs($admin)
            ->post(route('admin.events.cancel', $endedPublished))
            ->assertForbidden();
        $this->assertSame(EventStatus::PUBLISHED, $endedPublished->fresh()->status);

        $this->expectException(BusinessException::class);
        $endedPublished->forceDelete();
    }

    public function test_ticket_type_stop_and_reopen_sale_protects_ordered_types_and_preserves_purchased_tickets(): void
    {
        $organizer = User::factory()->organizer()->create();
        $customer1 = User::factory()->customer()->create();
        $customer2 = User::factory()->customer()->create();

        $event = Event::factory()->published()->create([
            'organizer_id' => $organizer->id,
            'start_time' => now()->addHours(2),
            'end_time' => now()->addHours(5),
        ]);

        $unusedType = TicketType::factory()->create([
            'event_id' => $event->id,
            'name' => 'Vé Chưa Ai Đặt',
            'sold' => 0,
        ]);
        $orderedType = TicketType::factory()->create([
            'event_id' => $event->id,
            'name' => 'Vé Đã Bán',
            'price' => 300000,
            'quantity' => 20,
            'sold' => 1,
            'sale_start' => now()->subDay(),
            'sale_end' => now()->addHours(1),
        ]);

        $paidOrder = Order::factory()->paid()->create(['user_id' => $customer1->id]);
        $paidItem = OrderItem::factory()->create([
            'order_id' => $paidOrder->id,
            'ticket_type_id' => $orderedType->id,
            'quantity' => 1,
            'unit_price' => 300000,
            'subtotal' => 300000,
        ]);
        $existingTicket = Ticket::factory()->valid()->create([
            'order_item_id' => $paidItem->id,
            'ticket_code' => 'TKT-STILLVALID',
        ]);

        // Unused ticket type can be deleted
        $this->actingAs($organizer)
            ->delete(route('organizer.ticket-types.destroy', $unusedType))
            ->assertSessionHas('success');
        $this->assertDatabaseMissing('ticket_types', ['id' => $unusedType->id]);

        // Ordered ticket type CANNOT be deleted
        $this->actingAs($organizer)
            ->from(route('organizer.events.show', $event))
            ->delete(route('organizer.ticket-types.destroy', $orderedType))
            ->assertSessionHas('error');
        $this->assertDatabaseHas('ticket_types', ['id' => $orderedType->id]);

        // Stop sale succeeds
        $this->actingAs($organizer)
            ->post(route('organizer.ticket-types.stop-sale', $orderedType))
            ->assertSessionHas('success');
        $this->assertFalse($orderedType->fresh()->is_active);

        // Customer 2 cannot order stopped ticket type, and storefront displays "Ngừng bán"
        $this->get(route('events.show', $event->slug))
            ->assertOk()
            ->assertSee('Ngừng bán');

        $this->actingAs($customer2)
            ->post(route('checkout.store', $event->slug), [
                'tickets' => [$orderedType->id => 1],
                'customer_name' => $customer2->name,
                'customer_email' => $customer2->email,
            ])
            ->assertSessionHas('error');

        // Customer 1's previously purchased ticket STILL works for PDF download and QR check-in!
        $this->actingAs($customer1)
            ->get(route('tickets.pdf', $existingTicket))
            ->assertOk();

        $this->actingAs($organizer)
            ->post(route('organizer.checkin.store'), [
                'ticket_code' => $existingTicket->qr_payload,
            ])
            ->assertSessionHas('success');
        $this->assertSame(TicketStatus::USED, $existingTicket->fresh()->status);

        // Reopen sale fails when sold out or sale_end expired, and succeeds when conditions are met
        $orderedType->update(['sold' => 20]);
        $this->actingAs($organizer)
            ->post(route('organizer.ticket-types.reopen-sale', $orderedType))
            ->assertSessionHas('error');
        $this->assertFalse($orderedType->fresh()->is_active);

        $orderedType->update(['sold' => 1, 'sale_end' => now()->subMinute()]);
        $this->actingAs($organizer)
            ->post(route('organizer.ticket-types.reopen-sale', $orderedType))
            ->assertSessionHas('error');
        $this->assertFalse($orderedType->fresh()->is_active);

        $orderedType->update(['sale_end' => now()->addHours(1)]);
        $this->actingAs($organizer)
            ->post(route('organizer.ticket-types.reopen-sale', $orderedType))
            ->assertSessionHas('success');
        $this->assertTrue($orderedType->fresh()->is_active);

        // Customer 2 can now order again after reopening
        $this->actingAs($customer2)
            ->post(route('checkout.store', $event->slug), [
                'tickets' => [$orderedType->id => 1],
                'customer_name' => $customer2->name,
                'customer_email' => $customer2->email,
            ])
            ->assertSessionHas('success');
    }

    public function test_admin_can_cancel_single_ticket_in_multi_ticket_order_with_audit_qr_invalidation_partial_refund_and_used_protection(): void
    {
        $admin = User::factory()->admin()->create(['name' => 'Quản Trị Viên Hệ Thống']);
        $organizer = User::factory()->organizer()->create();
        $customer = User::factory()->customer()->create();

        $event = Event::factory()->published()->create([
            'organizer_id' => $organizer->id,
            'start_time' => now()->addHours(3),
            'end_time' => now()->addHours(6),
        ]);
        $ticketType = TicketType::factory()->create([
            'event_id' => $event->id,
            'price' => 200000,
            'quantity' => 50,
            'sold' => 3,
            'max_per_order' => 3,
            'sale_start' => now()->subDay(),
            'sale_end' => now()->addHours(2),
        ]);

        $order = Order::factory()->paid()->create([
            'user_id' => $customer->id,
            'total_amount' => 600000,
            'refunded_amount' => 0,
        ]);
        $item = OrderItem::factory()->create([
            'order_id' => $order->id,
            'ticket_type_id' => $ticketType->id,
            'quantity' => 3,
            'unit_price' => 200000,
            'subtotal' => 600000,
        ]);

        $ticketToCancel = Ticket::factory()->valid()->create([
            'order_item_id' => $item->id,
            'ticket_code' => 'TKT-SINGLE001',
        ]);
        $oldQrPayload = $ticketToCancel->qr_payload;

        $siblingValidTicket = Ticket::factory()->valid()->create([
            'order_item_id' => $item->id,
            'ticket_code' => 'TKT-SIBLING02',
        ]);

        $checkedInAt = now()->subMinutes(20)->startOfSecond();
        $usedTicket = Ticket::factory()->used()->create([
            'order_item_id' => $item->id,
            'ticket_code' => 'TKT-USED00003',
            'checked_in_at' => $checkedInAt,
            'checked_in_by' => $organizer->id,
        ]);

        // Organizer and Customer are forbidden from cancelling issued e-tickets
        $this->actingAs($organizer)
            ->post(route('admin.tickets.cancel', $ticketToCancel), ['cancel_reason' => 'Trái phép'])
            ->assertForbidden();
        $this->actingAs($customer)
            ->post(route('admin.tickets.cancel', $ticketToCancel), ['cancel_reason' => 'Trái phép'])
            ->assertForbidden();

        // Missing cancel_reason fails validation
        $this->actingAs($admin)
            ->post(route('admin.tickets.cancel', $ticketToCancel), ['cancel_reason' => ''])
            ->assertSessionHasErrors('cancel_reason');

        // Admin cancels single unused ticket
        $this->actingAs($admin)
            ->post(route('admin.tickets.cancel', $ticketToCancel), [
                'cancel_reason' => 'Khách yêu cầu hủy bớt 01 vé cá nhân.',
            ])
            ->assertRedirect(route('admin.orders.show', $order->order_code))
            ->assertSessionHas('success');

        $freshCancelled = $ticketToCancel->fresh();
        $this->assertSame(TicketStatus::CANCELLED, $freshCancelled->status);
        $this->assertNull($freshCancelled->qr_payload);
        $this->assertNull($freshCancelled->qr_signature);
        $this->assertFalse($freshCancelled->hasValidQrSignature());
        $this->assertSame($admin->id, $freshCancelled->cancelled_by);
        $this->assertNotNull($freshCancelled->cancelled_at);
        $this->assertSame('Khách yêu cầu hủy bớt 01 vé cá nhân.', $freshCancelled->cancel_reason);

        // Stock decremented by 1 (3 -> 2), order partially refunded (200k / 600k), status remains PAID
        $this->assertSame(2, $ticketType->fresh()->sold);
        $freshOrder = $order->fresh();
        $this->assertSame(OrderStatus::PAID, $freshOrder->status);
        $this->assertTrue($freshOrder->isPartiallyRefunded());
        $this->assertSame(200000, (int) $freshOrder->refunded_amount);
        $this->assertSame(400000, $freshOrder->netAmount());

        // Old screenshotted QR of cancelled ticket is rejected at check-in gate
        $this->actingAs($organizer)
            ->post(route('organizer.checkin.store'), ['ticket_code' => $oldQrPayload])
            ->assertSessionHas('error');

        // Sibling VALID ticket in the same order is unaffected: PDF & check-in still work!
        $this->actingAs($customer)
            ->get(route('tickets.pdf', $siblingValidTicket))
            ->assertOk();
        $this->actingAs($organizer)
            ->post(route('organizer.checkin.store'), ['ticket_code' => $siblingValidTicket->qr_payload])
            ->assertSessionHas('success');
        $this->assertSame(TicketStatus::USED, $siblingValidTicket->fresh()->status);

        // Attempting to cancel USED ticket is blocked and preserves check-in history
        $this->actingAs($admin)
            ->from(route('admin.orders.show', $order->order_code))
            ->post(route('admin.tickets.cancel', $usedTicket), [
                'cancel_reason' => 'Thử hủy vé đã check-in.',
            ])
            ->assertSessionHas('error');

        $freshUsed = $usedTicket->fresh();
        $this->assertSame(TicketStatus::USED, $freshUsed->status);
        $this->assertSame($organizer->id, $freshUsed->checked_in_by);
        $this->assertTrue($checkedInAt->equalTo($freshUsed->checked_in_at));

        // Dashboards reflect accurate net revenue (400,000) and sold tickets (2)
        $adminDashboard = $this->actingAs($admin)->get(route('admin.dashboard'));
        $adminDashboard->assertOk();
        $this->assertSame(400000, (int) $adminDashboard->viewData('totalRevenue'));

        $orgDashboard = $this->actingAs($organizer)->get(route('organizer.dashboard'));
        $orgDashboard->assertOk();
        $this->assertSame(2, (int) $orgDashboard->viewData('totalTicketsSold'));
        $this->assertSame(400000, (int) $orgDashboard->viewData('totalRevenue'));
    }

    public function test_admin_order_management_supports_pending_cancel_full_refund_partial_refund_and_forbids_physical_delete(): void
    {
        $admin = User::factory()->admin()->create();
        $organizer = User::factory()->organizer()->create();
        $customer = User::factory()->customer()->create();

        $event = Event::factory()->published()->create(['organizer_id' => $organizer->id]);
        $ticketType = TicketType::factory()->create([
            'event_id' => $event->id,
            'price' => 250000,
            'quantity' => 50,
            'sold' => 7,
        ]);

        // 1. Admin cancels PENDING order -> restores stock (7 -> 5)
        $pendingOrder = Order::factory()->pending()->create(['user_id' => $customer->id]);
        OrderItem::factory()->create([
            'order_id' => $pendingOrder->id,
            'ticket_type_id' => $ticketType->id,
            'quantity' => 2,
            'unit_price' => 250000,
            'subtotal' => 500000,
        ]);

        $this->actingAs($admin)
            ->post(route('admin.orders.cancel', $pendingOrder->order_code))
            ->assertSessionHas('success');
        $this->assertSame(OrderStatus::CANCELLED, $pendingOrder->fresh()->status);
        $this->assertSame(5, $ticketType->fresh()->sold);

        // 2. Full refund on paid order with 2 unused tickets -> status REFUNDED, refunded_amount = 500,000, sold 5 -> 3
        $fullRefundOrder = Order::factory()->paid()->create([
            'user_id' => $customer->id,
            'total_amount' => 500000,
        ]);
        $fullItem = OrderItem::factory()->create([
            'order_id' => $fullRefundOrder->id,
            'ticket_type_id' => $ticketType->id,
            'quantity' => 2,
            'unit_price' => 250000,
            'subtotal' => 500000,
        ]);
        $fullTickets = Ticket::factory()->count(2)->valid()->create(['order_item_id' => $fullItem->id]);

        $this->actingAs($admin)
            ->post(route('admin.orders.refund', $fullRefundOrder->order_code), [
                'refund_reason' => 'Hoàn tiền toàn phần theo yêu cầu khách hàng.',
            ])
            ->assertSessionHas('success');

        $freshFullOrder = $fullRefundOrder->fresh();
        $this->assertSame(OrderStatus::REFUNDED, $freshFullOrder->status);
        $this->assertSame(500000, (int) $freshFullOrder->refunded_amount);
        $this->assertSame(0, $freshFullOrder->netAmount());
        $this->assertSame(3, $ticketType->fresh()->sold);
        foreach ($fullTickets as $ft) {
            $this->assertSame(TicketStatus::CANCELLED, $ft->fresh()->status);
            $this->assertNull($ft->fresh()->qr_signature);
            $this->assertSame($admin->id, $ft->fresh()->cancelled_by);
        }

        // 3. Partial refund on order with 1 USED + 2 VALID tickets -> 2 cancelled, 1 USED kept, refunded_amount = 500,000, net = 250,000, sold 3 -> 1
        $mixedOrder = Order::factory()->paid()->create([
            'user_id' => $customer->id,
            'total_amount' => 750000,
        ]);
        $mixedItem = OrderItem::factory()->create([
            'order_id' => $mixedOrder->id,
            'ticket_type_id' => $ticketType->id,
            'quantity' => 3,
            'unit_price' => 250000,
            'subtotal' => 750000,
        ]);
        $mixedUsed = Ticket::factory()->used()->create([
            'order_item_id' => $mixedItem->id,
            'checked_in_by' => $organizer->id,
        ]);
        Ticket::factory()->count(2)->valid()->create(['order_item_id' => $mixedItem->id]);

        $this->actingAs($admin)
            ->post(route('admin.orders.refund', $mixedOrder->order_code), [
                'refund_reason' => 'Hoàn tiền 2 vé chưa check-in.',
            ])
            ->assertSessionHas('success');

        $freshMixed = $mixedOrder->fresh();
        $this->assertSame(OrderStatus::PAID, $freshMixed->status);
        $this->assertTrue($freshMixed->isPartiallyRefunded());
        $this->assertSame(500000, (int) $freshMixed->refunded_amount);
        $this->assertSame(250000, $freshMixed->netAmount());
        $this->assertSame(1, $ticketType->fresh()->sold);
        $this->assertSame(TicketStatus::USED, $mixedUsed->fresh()->status);

        // Second refund attempt when only USED ticket remains is rejected (no duplicate refund!)
        $this->actingAs($admin)
            ->from(route('admin.orders.show', $mixedOrder->order_code))
            ->post(route('admin.orders.refund', $mixedOrder->order_code), [
                'refund_reason' => 'Hoàn tiền trùng lặp.',
            ])
            ->assertSessionHas('error');
        $this->assertSame(500000, (int) $mixedOrder->fresh()->refunded_amount);

        // 4. Physical deletion of Order, OrderItem, Ticket, and DB RESTRICT foreign keys are enforced
        try {
            $mixedOrder->delete();
            $this->fail('Expected BusinessException when physically deleting Order.');
        } catch (BusinessException) {
            $this->assertDatabaseHas('orders', ['id' => $mixedOrder->id]);
        }

        try {
            $mixedUsed->delete();
            $this->fail('Expected BusinessException when physically deleting Ticket.');
        } catch (BusinessException) {
            $this->assertDatabaseHas('tickets', ['id' => $mixedUsed->id]);
        }

        // Direct SQL DELETE bypassing Eloquent is also blocked by ON DELETE RESTRICT foreign keys
        $this->expectException(QueryException::class);
        DB::table('orders')->where('id', $mixedOrder->id)->delete();
    }

    public function test_event_cancel_records_ticket_audit_metadata_and_accurate_partial_refund_when_some_tickets_were_used(): void
    {
        Mail::fake();

        $admin = User::factory()->admin()->create();
        $organizer = User::factory()->organizer()->create();
        $event = Event::factory()->published()->create(['organizer_id' => $organizer->id]);
        $ticketType = TicketType::factory()->create([
            'event_id' => $event->id,
            'price' => 300000,
            'quantity' => 20,
            'sold' => 3,
        ]);

        $order = Order::factory()->paid()->create(['total_amount' => 900000]);
        $item = OrderItem::factory()->create([
            'order_id' => $order->id,
            'ticket_type_id' => $ticketType->id,
            'quantity' => 3,
            'unit_price' => 300000,
            'subtotal' => 900000,
        ]);
        $usedTicket = Ticket::factory()->used()->create(['order_item_id' => $item->id]);
        $validTickets = Ticket::factory()->count(2)->valid()->create(['order_item_id' => $item->id]);

        $this->actingAs($admin)
            ->post(route('admin.events.cancel', $event), [
                'cancel_reason' => 'Thời tiết xấu buộc phải hủy chương trình.',
            ])
            ->assertSessionHas('success');

        $freshOrder = $order->fresh();
        $this->assertSame(OrderStatus::REFUNDED, $freshOrder->status);
        $this->assertSame(600000, (int) $freshOrder->refunded_amount);
        $this->assertSame(300000, $freshOrder->netAmount());
        $this->assertSame('Thời tiết xấu buộc phải hủy chương trình.', $freshOrder->refund_reason);

        foreach ($validTickets as $vt) {
            $freshVt = $vt->fresh();
            $this->assertSame(TicketStatus::CANCELLED, $freshVt->status);
            $this->assertNull($freshVt->qr_payload);
            $this->assertNull($freshVt->qr_signature);
            $this->assertSame($admin->id, $freshVt->cancelled_by);
            $this->assertNotNull($freshVt->cancelled_at);
            $this->assertSame('Thời tiết xấu buộc phải hủy chương trình.', $freshVt->cancel_reason);
        }

        $this->assertSame(TicketStatus::USED, $usedTicket->fresh()->status);
        Mail::assertSent(EventCancelledMail::class);
    }
}
