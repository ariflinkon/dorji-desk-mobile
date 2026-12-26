<?php

namespace App\Models;

use App\Models\Concerns\BelongsToShop;
use Illuminate\Database\Eloquent\Model;

/** A phone or browser that writes memos, with the letters its numbers begin with. */
class Phone extends Model
{
    use BelongsToShop;

    public $timestamps = false;

    protected $guarded = ['id', 'shop_id'];

    protected $casts = ['seen_at' => 'datetime'];

    /** A, B … Z, AA … Never used twice in a shop. */
    public static function letters(int $n): string
    {
        $text = '';
        for ($n++; $n > 0; $n = intdiv($n - 1, 26)) {
            $text = chr(65 + ($n - 1) % 26).$text;
        }

        return $text;
    }
}
