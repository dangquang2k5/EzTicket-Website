<?php

namespace App\Http\Requests\Organizer;

use App\Models\Event;
use App\Models\TicketType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Validator;

class TicketTypeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        /** @var TicketType|null $ticketType */
        $ticketType = $this->route('ticket_type');
        $minQuantity = max(1, (int) ($ticketType?->sold ?? 1));

        return [
            'name' => ['required', 'string', 'max:255'],
            'zone' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:1000'],
            'price' => ['required', 'integer', 'min:0', 'max:999999999999'],
            'quantity' => ['required', 'integer', "min:{$minQuantity}"],
            'sale_start' => ['required', 'date'],
            'sale_end' => ['required', 'date', 'after:sale_start'],
            'max_per_order' => ['required', 'integer', 'min:1', 'max:50', 'lte:quantity'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            /** @var TicketType|null $ticketType */
            $ticketType = $this->route('ticket_type');
            /** @var Event|null $event */
            $event = $this->route('event') ?? $ticketType?->event;

            if (! $event instanceof Event) {
                return;
            }

            $event->loadMissing('venue');

            $saleStart = Carbon::parse((string) $this->input('sale_start'));
            $saleEnd = Carbon::parse((string) $this->input('sale_end'));

            if ($event->end_time && $saleStart->gte($event->end_time)) {
                $validator->errors()->add(
                    'sale_start',
                    'Thời gian mở bán vé phải diễn ra trước khi sự kiện kết thúc ('.$event->end_time->format('H:i d/m/Y').').'
                );
            }

            if ($event->end_time && $saleEnd->gt($event->end_time)) {
                $validator->errors()->add(
                    'sale_end',
                    'Thời gian kết thúc bán vé không được vượt quá thời điểm kết thúc sự kiện ('.$event->end_time->format('H:i d/m/Y').').'
                );
            }

            if ($event->venue) {
                $otherQuantity = (int) $event->ticketTypes()
                    ->when($ticketType, fn ($q) => $q->where('id', '!=', $ticketType->id))
                    ->sum('quantity');
                $requestedQuantity = (int) $this->input('quantity');
                $newTotal = $otherQuantity + $requestedQuantity;

                if ($newTotal > $event->venue->capacity) {
                    $remainingCapacity = max(0, $event->venue->capacity - $otherQuantity);
                    $validator->errors()->add(
                        'quantity',
                        "Tổng số lượng vé phát hành của sự kiện ({$newTotal} vé) vượt quá sức chứa tối đa của địa điểm '{$event->venue->name}' ({$event->venue->capacity} chỗ, còn có thể thêm tối đa {$remainingCapacity} vé)."
                    );
                }
            }

            if ($ticketType instanceof TicketType && $ticketType->sold > 0) {
                if ((int) $this->input('price') !== (int) $ticketType->price) {
                    $validator->errors()->add('price', 'Không thể thay đổi giá vé khi loại vé này đã có khách đặt mua.');
                }
                if (trim((string) $this->input('name')) !== $ticketType->name) {
                    $validator->errors()->add('name', 'Không thể đổi tên loại vé khi đã có khách đặt mua.');
                }
                if (trim((string) $this->input('zone', '')) !== trim((string) ($ticketType->zone ?? ''))) {
                    $validator->errors()->add('zone', 'Không thể thay đổi khu vực chỗ ngồi khi loại vé này đã có khách đặt mua.');
                }
            }
        });
    }

    public function attributes(): array
    {
        return [
            'name' => 'Tên loại vé',
            'zone' => 'Khu vực chỗ ngồi',
            'description' => 'Mô tả quyền lợi',
            'price' => 'Giá vé',
            'quantity' => 'Số lượng vé phát hành',
            'sale_start' => 'Thời gian mở bán',
            'sale_end' => 'Thời gian kết thúc bán',
            'max_per_order' => 'Số vé tối đa mỗi tài khoản',
        ];
    }

    public function messages(): array
    {
        $ticketType = $this->route('ticket_type');

        return [
            'name.required' => 'Vui lòng nhập tên loại vé.',
            'price.required' => 'Vui lòng nhập giá vé.',
            'price.integer' => 'Giá vé phải là số nguyên (VNĐ).',
            'price.min' => 'Giá vé không được âm.',
            'price.max' => 'Giá vé vượt quá giới hạn lưu trữ cho phép.',
            'quantity.required' => 'Vui lòng nhập số lượng vé.',
            'quantity.min' => $ticketType && $ticketType->sold > 0
                ? 'Số lượng vé không được nhỏ hơn số vé đã bán ra (:min vé).'
                : 'Số lượng vé phát hành phải ít nhất là :min vé.',
            'sale_start.required' => 'Vui lòng chọn thời gian mở bán.',
            'sale_end.required' => 'Vui lòng chọn thời gian kết thúc bán.',
            'sale_end.after' => 'Thời gian kết thúc bán phải sau thời gian mở bán.',
            'max_per_order.required' => 'Vui lòng nhập giới hạn số vé tối đa mỗi tài khoản.',
            'max_per_order.min' => 'Số vé tối đa mỗi tài khoản phải ít nhất là 1.',
            'max_per_order.lte' => 'Số vé tối đa mỗi tài khoản không được vượt quá tổng số lượng vé phát hành.',
        ];
    }
}
