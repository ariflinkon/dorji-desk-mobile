<?php

namespace App\Http\Middleware;

use App\Exceptions\Refused;
use App\Services\Doors;
use App\Services\Hub;
use App\Support\Tenant;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Chooses the shop and the person of this request. Everything after it sees only that shop. */
class SignedIn
{
    public function __construct(private readonly Doors $doors, private readonly Hub $hub) {}

    public function handle(Request $request, Closure $next): Response
    {
        $login = $this->doors->find($request);
        if ($login === null) {
            throw new Refused('SIGNED_OUT', 'আবার ঢুকুন।', 'Please sign in again.', 401);
        }
        $request->attributes->set('login', $login);
        $this->hub->refresh(Tenant::shop());
        // For the list of customers in the admin of the shop.
        Tenant::shop()->active_at?->gt(now()->subHour()) || Tenant::shop()->forceFill(['active_at' => now()])->saveQuietly();
        // What a package that has ended still allows is decided entry by entry in App\Services\Sync.

        return $next($request);
    }

    public function terminate(): void
    {
        Tenant::use(null);
    }
}
