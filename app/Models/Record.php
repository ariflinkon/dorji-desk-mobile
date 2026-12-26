<?php

namespace App\Models;

use App\Models\Concerns\BelongsToShop;
use Illuminate\Database\Eloquent\Model;

/** One thing a shop wrote down. It is changed only by App\Services\Sync. */
class Record extends Model
{
    use BelongsToShop;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = ['shop_id'];

    protected $casts = ['data' => 'array', 'removed' => 'boolean', 'seq' => 'integer'];

    public function get(string $key, mixed $else = null): mixed
    {
        return $this->data[$key] ?? $else;
    }
}
