<?php

namespace App\Http\Requests\Admin;

use App\Enums\EventStatus;
use App\Models\Venue;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class VenueRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => is_string($this->name) ? trim((string) preg_replace('/\s+/u', ' ', $this->name)) : $this->name,
            'address' => is_string($this->address) ? trim((string) preg_replace('/\s+/u', ' ', $this->address)) : $this->address,
            'city' => is_string($this->city) ? trim((string) preg_replace('/\s+/u', ' ', $this->city)) : $this->city,
        ]);
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'address' => ['required', 'string', 'max:255'],
            'city' => ['required', 'string', 'max:100'],
            'capacity' => ['required', 'integer', 'min:1'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            /** @var Venue|null $venue */
            $venue = $this->route('venue');
            if (! $venue instanceof Venue) {
                return;
            }

            $newCapacity = (int) $this->input('capacity');
            $activeEvents = $venue->events()
                ->whereIn('status', [EventStatus::DRAFT, EventStatus::PENDING, EventStatus::PUBLISHED])
                ->withSum('ticketTypes as total_tickets', 'quantity')
                ->get();

            foreach ($activeEvents as $activeEvent) {
                $issued = (int) ($activeEvent->total_tickets ?? 0);
                if ($issued > $newCapacity) {
                    $validator->errors()->add(
                        'capacity',
                        "Không thể giảm sức chứa xuống {$newCapacity} chỗ vì sự kiện '{$activeEvent->title}' tại địa điểm này đang phát hành {$issued} vé."
                    );
                    break;
                }
            }
        });
    }

    public function attributes(): array
    {
        return [
            'name' => 'Tên địa điểm',
            'address' => 'Địa chỉ chi tiết',
            'city' => 'Tỉnh/Thành phố',
            'capacity' => 'Sức chứa tối đa',
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Vui lòng nhập tên địa điểm.',
            'address.required' => 'Vui lòng nhập địa chỉ chi tiết của địa điểm.',
            'city.required' => 'Vui lòng nhập tỉnh/thành phố.',
            'capacity.required' => 'Vui lòng nhập sức chứa.',
            'capacity.min' => 'Sức chứa phải lớn hơn 0.',
        ];
    }
}
