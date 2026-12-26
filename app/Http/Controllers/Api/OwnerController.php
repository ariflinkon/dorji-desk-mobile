<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\Refused;
use App\Http\Controllers\Controller;
use App\Models\Audit;
use App\Models\Device;
use App\Models\Login;
use App\Models\Member;
use App\Models\Record;
use App\Models\Shop;
use App\Services\Doors;
use App\Support\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

/** What only the owner does: people, their phones, the log of changes, the address of the shop page, and leaving. */
class OwnerController extends Controller
{
    public function people(): JsonResponse
    {
        return response()->json(['people' => Member::orderBy('id')->get()->map(fn (Member $m): array => $m->only('id', 'name', 'role', 'branch_id', 'worker_id', 'is_active') + ['has_pin' => $m->pin !== null]), 'devices' => Device::with('member')->orderByDesc('id')->get()
            ->map(fn (Device $d): array => ['id' => $d->id, 'name' => $d->name, 'member' => $d->member?->name, 'joined' => $d->token !== null, 'seen_at' => $d->seen_at?->toIso8601String()])]);
    }

    public function savePerson(Request $request, ?int $id = null): JsonResponse
    {
        $member = $id === null ? null : Member::findOrFail($id);
        $owner = $member?->role === 'owner';
        $data = $request->validate(['name' => 'required|string|max:80', 'role' => [$owner ? 'nullable' : 'required', Rule::in(array_diff(Member::ROLES, ['owner']))], 'branch_id' => 'nullable|uuid', 'worker_id' => 'nullable|uuid', 'pin' => 'nullable|digits_between:4,6', 'is_active' => 'boolean']);
        foreach (['branch_id' => 'branch', 'worker_id' => 'worker'] as $field => $kind) {
            filled($data[$field] ?? null) && Record::where('kind', $kind)->findOrFail($data[$field]);
        }
        if (! $owner && $data['role'] === 'karigar' && blank($data['worker_id'] ?? null)) {
            throw new Refused('WORKER', 'কোন কারিগর, সেটি বাছুন।', 'Choose which tailor this is.');
        }
        $most = Tenant::shop()->allows('max_users');
        $joins = $member === null || (! $member->is_active && ($data['is_active'] ?? true));
        if ($joins && $most !== null && Member::where('is_active', true)->count() >= (int) $most) {
            throw new Refused('LIMIT', 'আপনার প্যাকেজে আর লোক যোগ করা যায় না।', 'Your package does not allow more people.');
        }
        if ($member === null && blank($data['pin'] ?? null)) {
            throw new Refused('PIN', '৪ থেকে ৬ সংখ্যার পিন দিন।', 'Give a PIN of 4 to 6 digits.');
        }
        $set = ['name' => $data['name']] + ($owner ? [] : ['role' => $data['role'], 'branch_id' => $data['branch_id'] ?? null, 'worker_id' => $data['worker_id'] ?? null, 'is_active' => $data['is_active'] ?? true]) + (filled($data['pin'] ?? null) ? ['pin' => Hash::make($data['pin']), 'pin_misses' => 0, 'pin_locked_until' => null] : []);
        $member === null ? $member = Member::create($set) : $member->update($set);
        // A new role, PIN or branch counts at once.
        $owner || Login::where('member_id', $member->id)->delete();

        return $this->people();
    }

    /** A code that lets one phone in, for an hour. */
    public function invite(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => 'required|string|max:80', 'member_id' => 'nullable|integer']);
        filled($data['member_id'] ?? null) && Member::findOrFail($data['member_id']);
        $code = substr(str_shuffle('ABCDEFGHJKMNPQRSTUVWXYZ'), 0, 3).random_int(10000, 99999);
        Device::create(['name' => $data['name'], 'member_id' => $data['member_id'] ?? null, 'join_code' => Doors::hash($code), 'join_until' => now()->addHour()]);

        return response()->json(['code' => $code] + (array) $this->people()->getData(true));
    }

    /** A lost phone is shut out here. */
    public function dropDevice(int $id): JsonResponse
    {
        Login::where('device_id', $id)->delete();
        Device::findOrFail($id)->delete();

        return $this->people();
    }

    public function audits(Request $request): JsonResponse
    {
        $data = $request->validate(['before' => 'nullable|integer', 'record' => 'nullable|uuid']);

        return response()->json(['items' => Audit::when($data['before'] ?? null, fn ($q, $id) => $q->where('id', '<', $id))->when($data['record'] ?? null, fn ($q, $id) => $q->where('record_id', $id))->orderByDesc('id')->limit(60)->get()]);
    }

    public function slug(Request $request): JsonResponse
    {
        $slug = $request->validate(['slug' => ['required', 'string', 'between:3,40', 'regex:/^[a-z0-9]+(-[a-z0-9]+)*$/D']])['slug'];
        if (Shop::where('slug', $slug)->whereKeyNot(Tenant::id())->exists()) {
            throw new Refused('SLUG', 'এই ঠিকানা অন্য দোকান নিয়েছে।', 'Another shop has this address.');
        }
        Tenant::shop()->update(['slug' => $slug]);

        return response()->json(['ok' => true]);
    }

    /** The shop is deleted after seven days, so a mistake can be taken back. */
    public function goodbye(Request $request): JsonResponse
    {
        $data = $request->validate(['leave' => 'required|boolean', 'name' => 'nullable|string']);
        if ($data['leave'] && trim((string) ($data['name'] ?? '')) !== trim((string) (Record::where('kind', 'shop')->first()?->get('name')))) {
            throw new Refused('NAME', 'দোকানের নাম হুবহু লিখুন।', 'Type the name of the shop exactly.');
        }
        Tenant::shop()->update(['delete_at' => $data['leave'] ? now()->addDays(7) : null]);

        return response()->json(['delete_at' => Tenant::shop()->delete_at?->toIso8601String()]);
    }
}
