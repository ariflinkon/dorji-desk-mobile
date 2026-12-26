<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\Refused;
use App\Http\Controllers\Controller;
use App\Models\File;
use App\Services\See;
use App\Services\Sync;
use App\Support\Kinds;
use App\Support\Picture;
use App\Support\Tenant;
use finfo;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** The way every record and picture comes in and goes out. */
class SyncController extends Controller
{
    private const VOICE = ['audio/webm', 'video/webm', 'audio/ogg', 'application/ogg', 'audio/mp4', 'video/mp4', 'audio/x-m4a', 'audio/aac', 'audio/mpeg'];

    /** First what the device wrote, then what is new since it last asked. */
    public function sync(Request $request, Sync $sync): JsonResponse
    {
        $data = $request->validate(['cursor' => 'required|integer|min:0', 'ops' => 'array|max:200']);
        $member = Tenant::member();
        $results = array_map(fn ($op): array => $sync->take($member, (array) $op), array_values($data['ops'] ?? []));

        return response()->json(['results' => $results] + ($member->role === 'karigar' ? ['mine' => See::mine($member)] : See::since($member, $data['cursor'])));
    }

    public function upload(Request $request, string $id): JsonResponse
    {
        abort_unless(Kinds::isId($id), 404);
        $request->validate(['file' => 'required|file|max:12288']);
        $known = File::withoutGlobalScopes()->find($id);
        if ($known !== null) {
            abort_unless($known->shop_id === Tenant::id(), 404);

            return response()->json(['ok' => true]);
        }
        $shop = Tenant::shop();
        $bytes = (string) $request->file('file')->get();
        $most = $shop->allows('storage_gb');
        if ($most !== null && DB::table('files')->where('shop_id', $shop->id)->sum('bytes') + strlen($bytes) > $most * 1073741824) {
            throw new Refused('ROOM', 'ছবি রাখার জায়গা শেষ। পুরনো ছবি বাদ দিন বা বড় প্যাকেজ নিন।', 'There is no room for more pictures. Take a bigger package.', 413);
        }
        $file = new File(['id' => $id, 'member_id' => Tenant::member()->id, 'mime' => 'image/jpeg', 'bytes' => 0]);
        $file->shop_id = $shop->id;
        $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        if (in_array($mime, self::VOICE, true)) {
            if (strlen($bytes) > 3 * 1024 * 1024) {
                throw new Refused('LONG', 'ভয়েস নোটটি বেশি লম্বা।', 'The voice note is too long.');
            }
            Storage::disk('local')->put($file->path(), Crypt::encryptString($bytes));
            $file->fill(['mime' => str_replace('video/', 'audio/', str_replace('application/', 'audio/', $mime)), 'bytes' => (int) ceil(strlen($bytes) * 1.8)]);
        } else {
            $file->bytes = Picture::lock($bytes, $file->path());
        }
        $file->save();

        return response()->json(['ok' => true]);
    }

    public function file(string $id): Response
    {
        $file = File::findOrFail($id);
        abort_unless(See::mayOpen(Tenant::member(), $id), 404);

        return self::show($file);
    }

    public static function show(File $file, bool $public = false): Response
    {
        return response(Crypt::decryptString(Storage::disk('local')->get($file->path()) ?? abort(404)), 200, ['Content-Type' => $file->mime, 'Cache-Control' => ($public ? 'public' : 'private').', max-age=31536000, immutable', 'X-Content-Type-Options' => 'nosniff', 'Content-Security-Policy' => "default-src 'none'; sandbox"]);
    }
}
