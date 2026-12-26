<?php

namespace App\Models;

use App\Models\Concerns\BelongsToShop;
use Illuminate\Database\Eloquent\Model;

/** A photo, a signature or a voice note, locked with the key of the server. */
class File extends Model
{
    use BelongsToShop;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = ['shop_id'];

    public function path(): string
    {
        return "shops/$this->shop_id/$this->id";
    }
}
