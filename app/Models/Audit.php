<?php

namespace App\Models;

use App\Models\Concerns\BelongsToShop;
use Illuminate\Database\Eloquent\Model;

/** Who changed what, and how it was before. */
class Audit extends Model
{
    use BelongsToShop;

    public const UPDATED_AT = null;

    protected $guarded = ['id', 'shop_id'];

    protected $casts = ['was' => 'array', 'now' => 'array', 'created_at' => 'datetime'];
}
