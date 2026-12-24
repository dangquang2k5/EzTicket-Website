<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class RefundOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isAdmin() ?? false;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->refund_reason)) {
            $this->merge([
                'refund_reason' => trim((string) preg_replace('/\s+/u', ' ', $this->refund_reason)),
            ]);
        }
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'refund_reason' => ['required', 'string', 'min:3', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'refund_reason.required' => 'Vui lòng nhập lý do hoàn tiền đơn hàng.',
            'refund_reason.min' => 'Lý do hoàn tiền phải có ít nhất :min ký tự.',
            'refund_reason.max' => 'Lý do hoàn tiền không được vượt quá :max ký tự.',
        ];
    }
}
