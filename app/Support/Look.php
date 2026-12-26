<?php

namespace App\Support;

/** What a super admin can choose for the look of the product: ready pairs of colours, and letters for headings and for text apart. */
class Look
{
    public const TEXT = 'google-sans';

    public const HEAD = 'baloo-da-2';

    /** White words stand on the main colour, dark ones on the accent. */
    public const THEMES = [
        ['name' => 'Peacock', 'main' => '#00585E', 'accent' => '#F5B700'], ['name' => 'Indigo cloth', 'main' => '#24407A', 'accent' => '#F5B700'], ['name' => 'Jamdani', 'main' => '#7A2E68', 'accent' => '#F2C14E'],
        ['name' => 'Bottle green', 'main' => '#1F5A3A', 'accent' => '#F2B632'], ['name' => 'Brick', 'main' => '#8C3A1E', 'accent' => '#F5C542'], ['name' => 'Charcoal', 'main' => '#2C3A40', 'accent' => '#F5B700'],
    ];

    /** @return array<string, array{name: string, head_only?: bool, weights: list<int>}> the one list of fonts, shared with the app */
    public static function fonts(): array
    {
        static $fonts;

        return $fonts ??= json_decode((string) file_get_contents(resource_path('fonts.json')), true);
    }

    /** @return array<string, string> key and name, for a list to choose from */
    public static function names(bool $heads): array
    {
        return array_map(fn (array $f): string => $f['name'], array_filter(self::fonts(), fn (array $f): bool => $heads || ! ($f['head_only'] ?? false)));
    }

    /** @return array<string, string> key and address, for the preview */
    public static function files(): array
    {
        $files = [];
        foreach (self::fonts() as $key => $f) {
            $files[$key] = url("brand-fonts/$key-bengali-".max($f['weights']).'.woff2');
        }

        return $files;
    }

    /** How well one colour is read on another, as WCAG counts it: from 1 to 21, and words need 4.5. */
    public static function contrast(string $a, string $b): float
    {
        $light = function (string $colour): float {
            $parts = array_map(function (string $part): float {
                $c = hexdec($part) / 255;

                return $c <= 0.04045 ? $c / 12.92 : (($c + 0.055) / 1.055) ** 2.4;
            }, str_split(ltrim($colour, '#'), 2));

            return 0.2126 * $parts[0] + 0.7152 * $parts[1] + 0.0722 * $parts[2];
        };
        [$x, $y] = [$light($a), $light($b)];

        return (max($x, $y) + 0.05) / (min($x, $y) + 0.05);
    }
}
