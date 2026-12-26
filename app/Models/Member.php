<?php

namespace App\Models;

use App\Models\Concerns\BelongsToShop;
use Illuminate\Database\Eloquent\Model;

/** A person who works in the shop. The owner comes with the GeckoX account, everybody else with a PIN on a known device. */
class Member extends Model
{
    use BelongsToShop;

    public const ROLES = ['owner', 'manager', 'cutter', 'karigar', 'cashier'];

    protected $guarded = ['id', 'shop_id'];

    protected $hidden = ['pin'];

    protected $casts = ['is_active' => 'boolean', 'pin_locked_until' => 'datetime'];

    public function hasRole(string ...$roles): bool
    {
        return in_array($this->role, $roles, true);
    }
}
