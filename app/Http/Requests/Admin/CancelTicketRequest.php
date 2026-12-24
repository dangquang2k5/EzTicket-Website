<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class CancelTicketRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isAdmin() ?? false;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->cancel_reason)) {
            $this->merge([
                'cancel_reason' => trim((string) preg_replace('/\s+/u', ' ', $this->cancel_reason)),
            ]);
        }
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'cancel_reason' => ['required', 'string', 'min:3', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'cancel_reason.required' => 'Vui lòng nhập lý do hủy vé điện tử.',
            'cancel_reason.min' => 'Lý do hủy vé phải có ít nhất :min ký tự.',
            'cancel_reason.max' => 'Lý do hủy vé không được vượt quá :max ký tự.',
        ];
    }
}
