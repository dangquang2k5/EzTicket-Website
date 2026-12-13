<?php

namespace App\Http\Requests\Organizer;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CheckinRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'ticket_code' => ['required', 'string', 'max:2000'],
            'event_id' => [
                'nullable',
                'integer',
                Rule::exists('events', 'id')->where(fn ($query) => $query->where('organizer_id', $this->user()?->id)->whereNull('deleted_at')),
            ],
            'checkin_source' => ['nullable', 'string', 'in:manual,qr'],
            'allow_early_checkin' => ['nullable', 'boolean'],
        ];
    }

    public function attributes(): array
    {
        return [
            'ticket_code' => 'Mã vé điểm danh',
            'event_id' => 'Sự kiện soát vé',
        ];
    }

    public function messages(): array
    {
        return [
            'ticket_code.required' => 'Vui lòng nhập mã vé hoặc quét mã QR cần kiểm tra.',
            'ticket_code.max' => 'Dữ liệu quét được quá dài, vui lòng thử lại.',
            'event_id.exists' => 'Sự kiện được chọn để soát vé không tồn tại.',
        ];
    }
}
