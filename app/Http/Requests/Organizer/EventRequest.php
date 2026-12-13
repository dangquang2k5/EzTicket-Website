<?php

namespace App\Http\Requests\Organizer;

use App\Models\Event;
use App\Models\Venue;
use Carbon\CarbonInterface;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Validator;

class EventRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        /** @var Event|null $event */
        $event = $this->route('event');
        $keepOngoingStartTime = $event instanceof Event
            && $event->isPublished()
            && $event->start_time !== null
            && $this->filled('start_time')
            && $this->isSameMinute($this->parseDateSafely((string) $this->input('start_time')), $event->start_time);

        $startTimeRules = ['required', 'date'];
        if (! $keepOngoingStartTime) {
            $startTimeRules[] = 'after:now';
        }

        return [
            'title' => ['required', 'string', 'max:255'],
            'category_id' => ['required', 'exists:categories,id'],
            'venue_id' => ['required', 'exists:venues,id'],
            'start_time' => $startTimeRules,
            'end_time' => ['required', 'date', 'after:start_time'],
            'description' => ['required', 'string'],
            'banner' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            /** @var Event|null $event */
            $event = $this->route('event');
            $venueId = (int) $this->input('venue_id');
            $startTime = Carbon::parse((string) $this->input('start_time'));
            $endTime = Carbon::parse((string) $this->input('end_time'));

            if ($event instanceof Event && $event->isPublished() && $event->hasSoldTickets()) {
                if ($venueId !== (int) $event->venue_id) {
                    $validator->errors()->add('venue_id', 'Không thể thay đổi địa điểm tổ chức khi sự kiện đã công khai và có khách đặt vé.');
                }

                if ($event->start_time !== null && ! $this->isSameMinute($startTime, $event->start_time)) {
                    $validator->errors()->add('start_time', 'Không thể thay đổi thời gian bắt đầu khi sự kiện đã công khai và có khách đặt vé.');
                }

                if ($event->end_time !== null && $endTime->format('Y-m-d H:i') < $event->end_time->format('Y-m-d H:i')) {
                    $validator->errors()->add('end_time', 'Không thể rút ngắn thời gian kết thúc khi sự kiện đã công khai và có khách đặt vé.');
                }
            }

            $conflict = Event::findVenueScheduleConflict($venueId, $startTime, $endTime, $event?->id);
            if ($conflict !== null) {
                $conflictRange = $conflict->start_time->format('H:i d/m/Y').' - '.$conflict->end_time->format('H:i d/m/Y');
                $validator->errors()->add(
                    'venue_id',
                    "Địa điểm này đã có sự kiện '{$conflict->title}' đăng ký trong khung giờ ({$conflictRange}). Vui lòng chọn khung giờ hoặc địa điểm khác."
                );
            }

            if ($event instanceof Event) {
                $totalTickets = (int) $event->ticketTypes()->sum('quantity');
                $venue = Venue::find($venueId);
                if ($venue && $totalTickets > $venue->capacity) {
                    $validator->errors()->add(
                        'venue_id',
                        "Tổng số lượng vé đã tạo ({$totalTickets} vé) vượt quá sức chứa của địa điểm '{$venue->name}' ({$venue->capacity} chỗ)."
                    );
                }

                $latestSaleEnd = $event->ticketTypes()->max('sale_end');
                if ($latestSaleEnd && Carbon::parse($latestSaleEnd)->gt($endTime)) {
                    $validator->errors()->add(
                        'end_time',
                        'Thời gian kết thúc sự kiện không được sớm hơn thời hạn đóng bán của các loại vé đã thiết lập.'
                    );
                }
            }
        });
    }

    public function attributes(): array
    {
        return [
            'title' => 'Tiêu đề sự kiện',
            'category_id' => 'Danh mục sự kiện',
            'venue_id' => 'Địa điểm tổ chức',
            'start_time' => 'Thời gian bắt đầu',
            'end_time' => 'Thời gian kết thúc',
            'description' => 'Mô tả sự kiện',
            'banner' => 'Ảnh banner sự kiện',
        ];
    }

    public function messages(): array
    {
        return [
            'title.required' => 'Vui lòng nhập tiêu đề sự kiện.',
            'category_id.required' => 'Vui lòng chọn danh mục sự kiện.',
            'category_id.exists' => 'Danh mục được chọn không hợp lệ.',
            'venue_id.required' => 'Vui lòng chọn địa điểm tổ chức.',
            'venue_id.exists' => 'Địa điểm được chọn không hợp lệ.',
            'start_time.required' => 'Vui lòng chọn thời gian bắt đầu.',
            'start_time.after' => 'Thời gian bắt đầu sự kiện phải ở thời điểm tương lai.',
            'end_time.required' => 'Vui lòng chọn thời gian kết thúc.',
            'end_time.after' => 'Thời gian kết thúc phải diễn ra sau thời gian bắt đầu.',
            'description.required' => 'Vui lòng nhập mô tả chi tiết cho sự kiện.',
            'banner.image' => 'File tải lên phải là hình ảnh hợp lệ.',
            'banner.mimes' => 'Banner chỉ chấp nhận các định dạng: jpg, jpeg, png, webp.',
            'banner.max' => 'Dung lượng ảnh banner không được vượt quá 2MB (2048 KB).',
        ];
    }

    private function parseDateSafely(string $value): ?CarbonInterface
    {
        try {
            return Carbon::parse($value);
        } catch (\Throwable) {
            return null;
        }
    }

    private function isSameMinute(?CarbonInterface $first, ?CarbonInterface $second): bool
    {
        if ($first === null || $second === null) {
            return false;
        }

        return $first->format('Y-m-d H:i') === $second->format('Y-m-d H:i');
    }
}
