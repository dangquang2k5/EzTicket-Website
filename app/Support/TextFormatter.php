<?php

namespace App\Support;

use Normalizer;

/**
 * Chuẩn hoá và trình bày phần mô tả sự kiện.
 *
 * Mục tiêu: chữ hiển thị đồng nhất một kiểu chữ, không còn ký tự "trang trí"
 * dạng Unicode (chữ đậm giả, chữ full-width, ký tự vô hình...) nhưng giữ
 * nguyên toàn bộ nội dung chữ của mô tả.
 */
class TextFormatter
{
    /**
     * Các từ viết tắt thường gặp mà dấu chấm không phải là kết thúc câu.
     */
    private const ABBREVIATIONS = [
        'tp', 'p', 'q', 'tt', 'ns', 'nsnd', 'nsut', 'mr', 'mrs', 'ms', 'dr', 'st', 'v.v',
    ];

    /**
     * Làm sạch văn bản nhưng giữ nguyên xuống dòng có chủ đích và nội dung:
     * - NFKC: chuyển chữ "đậm/nghiêng" Unicode (𝐇, 𝐀, 𝟐...) và ký tự full-width
     *   về chữ thường, đồng thời ghép dấu tiếng Việt về dạng dựng sẵn (HÀ, Người...).
     * - Bỏ ký tự vô hình (zero-width, BOM, soft hyphen, điều khiển hướng chữ).
     * - Giữ nguyên các dòng mới (\n) do Ban tổ chức nhập.
     */
    public static function clean(?string $text, bool $preserveNewlines = false): string
    {
        $text = (string) $text;

        if ($text === '') {
            return '';
        }

        $text = str_replace(["\r\n", "\r"], "\n", $text);

        if (class_exists(Normalizer::class)) {
            $normalized = Normalizer::normalize($text, Normalizer::FORM_KC);
            if ($normalized !== false) {
                $text = $normalized;
            }
        }

        // Ký tự vô hình không mang nội dung hiển thị.
        $text = (string) preg_replace('/[\x{00AD}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}-\x{206F}\x{FEFF}]/u', '', $text);

        // Các loại khoảng trắng đặc biệt (NBSP, en/em space, ideographic space...).
        $text = (string) preg_replace('/[\x{00A0}\x{1680}\x{2000}-\x{200A}\x{202F}\x{205F}\x{3000}]/u', ' ', $text);

        if ($preserveNewlines) {
            $lines = explode("\n", $text);
            $cleanedLines = array_map(
                static fn (string $line): string => trim((string) preg_replace('/[^\S\n]+/u', ' ', $line)),
                $lines
            );

            return trim(implode("\n", $cleanedLines));
        }

        $text = (string) preg_replace('/\s+/u', ' ', $text);

        return trim($text);
    }

    /**
     * Chia mô tả thành các đoạn dễ đọc mà vẫn tôn trọng bố cục xuống dòng,
     * gạch đầu dòng và emoji do Ban tổ chức soạn thảo.
     *
     * @return array<int, string>
     */
    public static function paragraphs(?string $text, int $sentencesPerParagraph = 3): array
    {
        $cleaned = self::clean($text, true);

        if ($cleaned === '') {
            return [];
        }

        $rawBlocks = preg_split('/\n{2,}/u', $cleaned) ?: [$cleaned];
        $result = [];

        foreach ($rawBlocks as $block) {
            $block = trim($block);
            if ($block === '') {
                continue;
            }

            // Nếu đoạn đã có xuống dòng chủ đích (danh sách gạch đầu dòng, lịch trình), giữ nguyên bố cục dòng.
            if (str_contains($block, "\n")) {
                $lines = array_values(array_filter(
                    array_map('trim', explode("\n", $block)),
                    static fn (string $line): bool => $line !== ''
                ));
                if ($lines !== []) {
                    $result[] = implode("\n", $lines);
                }

                continue;
            }

            // Với khối văn bản dài không có xuống dòng, tự động tách đoạn mỗi vài câu để dễ đọc.
            $sentences = preg_split('/(?<=[.!?…])\s+(?=\p{Lu})/u', $block) ?: [];
            if ($sentences === []) {
                $result[] = $block;

                continue;
            }

            $merged = [];
            foreach ($sentences as $sentence) {
                $previous = end($merged);
                if ($previous !== false && self::endsWithAbbreviation($previous)) {
                    $merged[array_key_last($merged)] = $previous.' '.$sentence;

                    continue;
                }
                $merged[] = $sentence;
            }

            $chunks = array_chunk($merged, max(1, $sentencesPerParagraph));
            foreach ($chunks as $chunk) {
                $result[] = implode(' ', $chunk);
            }
        }

        return $result;
    }

    private static function endsWithAbbreviation(string $sentence): bool
    {
        if (! preg_match('/(?:^|\s)([a-z.]+)\.$/iu', $sentence, $matches)) {
            return false;
        }

        return in_array(mb_strtolower($matches[1]), self::ABBREVIATIONS, true);
    }
}
