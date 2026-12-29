<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Config;
use App\Http\AppError;
use App\Http\Response;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Receives, checks and sends files (backend.md §7.10). */
final class UploadService
{
    private const MB = 1024 * 1024;
    private const MAX_PIXELS = 25_000_000;
    private const MAX_SIDE = 16_383; // what WebP can hold
    private const PRODUCT_WIDTHS = [320, 640, 960, 1600];
    private const EXTENSIONS = [
        'application/pdf' => 'pdf',
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    /** upload = permission to add one from the CRM (null: not from there); view = permission to open a private one */
    private const PURPOSES = [
        'RETAILER_DOCUMENT' => ['types' => ['pdf', 'jpg', 'png'], 'mb' => 5, 'private' => true, 'upload' => null, 'view' => 'customers.view'],
        'PRODUCT_IMAGE' => ['types' => ['jpg', 'png', 'webp'], 'mb' => 10, 'private' => false, 'upload' => 'catalog.edit'],
        'PRODUCT_DATASHEET' => ['types' => ['pdf'], 'mb' => 10, 'private' => false, 'upload' => 'catalog.edit'],
        'CATEGORY_IMAGE' => ['types' => ['jpg', 'png', 'webp'], 'mb' => 5, 'private' => false, 'upload' => 'catalog.edit'],
        'BRAND_LOGO' => ['types' => ['jpg', 'png', 'webp'], 'mb' => 5, 'private' => false, 'upload' => 'catalog.edit'],
        'PURCHASE_INVOICE' => ['types' => ['pdf', 'jpg', 'png'], 'mb' => 10, 'private' => true, 'upload' => 'purchases.manage', 'view' => 'purchases.view'],
        'DELIVERY_PROOF' => ['types' => ['jpg', 'png'], 'mb' => 10, 'private' => true, 'upload' => 'orders.update_status', 'view' => 'orders.view'],
        'INVOICE_PDF' => ['types' => ['pdf'], 'mb' => 10, 'private' => true, 'upload' => null, 'view' => 'orders.view'],
        'COMPANY_LOGO' => ['types' => ['jpg', 'png'], 'mb' => 2, 'private' => false, 'upload' => 'settings.manage'],
    ];

    /** What a staff member can choose in POST /crm/uploads */
    public const STAFF_PURPOSES = [
        'PRODUCT_IMAGE', 'PRODUCT_DATASHEET', 'CATEGORY_IMAGE', 'BRAND_LOGO', 'PURCHASE_INVOICE', 'DELIVERY_PROOF', 'COMPANY_LOGO',
    ];

    public function __construct(private readonly Db $db, private readonly Config $config)
    {
    }

    /**
     * @param array{tmp_name: string, name: string, error: int, size: int}|null $file
     * @return array{uploadId: string, url?: string}
     */
    public function receiveFromStaff(StaffActor $actor, string $purpose, ?array $file): array
    {
        $actor->assertCan(self::PURPOSES[$purpose]['upload'] ?? throw AppError::notFound());

        return $this->receive($purpose, $file, ['uploadedByStaffId' => $actor->id]);
    }

    /**
     * Saves the file as TEMP. It becomes ATTACHED when a record links it; otherwise the clean-up deletes it after a day.
     *
     * @param array{tmp_name: string, name: string, error: int, size: int}|null $file
     * @param array<string, string> $uploader uploadedByStaffId, uploadedByUserId or otpChallengeId
     * @return array{uploadId: string, url?: string}
     */
    public function receive(string $purpose, ?array $file, array $uploader): array
    {
        $rule = self::PURPOSES[$purpose];
        $source = $this->checkedSource($file, $rule['mb']);
        $type = (string) (new \finfo(FILEINFO_MIME_TYPE))->file($source);
        $extension = self::EXTENSIONS[$type] ?? null;
        if (!in_array($extension, $rule['types'], true) || ($extension === 'pdf' && !str_starts_with(self::firstBytes($source), '%PDF-'))) {
            throw new AppError('UNSUPPORTED_FILE_TYPE', 'Use a ' . self::names($rule['types']) . ' file.');
        }

        $id = Uuid::v7();
        $extension = $purpose === 'PRODUCT_IMAGE' ? 'webp' : $extension;
        $key = sprintf('%s/%s/%s.%s', strtolower(strtr($purpose, '_', '-')), Clock::now()->format('Y/m'), $id, $extension);
        $target = $this->path($key, $rule['private']);
        $folder = dirname($target);
        // another upload may make the same folder at this very moment
        if (!is_dir($folder) && !@mkdir($folder, $rule['private'] ? 0700 : 0755, true) && !is_dir($folder)) {
            throw new \RuntimeException("Could not make $folder");
        }

        $files = [$target];
        try {
            if ($extension === 'pdf') {
                copy($source, $target);
                [$width, $height] = [null, null];
            } else {
                $image = $this->decode($source, $type);
                if ($purpose === 'PRODUCT_IMAGE') {
                    $files = $this->saveProductSizes($image, $target);
                } else {
                    $this->encode($image, $extension, $target);
                }
                [$width, $height] = getimagesize(end($files));
            }
            $this->db->insert('uploads', [
                'id' => $id,
                'purpose' => $purpose,
                'status' => 'TEMP',
                'isPrivate' => $rule['private'],
                'storageKey' => $key,
                'originalName' => mb_substr(mb_scrub(basename(strtr($file['name'], '\\', '/'))), 0, 200),
                'mimeType' => array_search($extension, self::EXTENSIONS, true),
                'sizeBytes' => filesize(end($files)),
                'sha256' => hash_file('sha256', end($files)),
                'width' => $width,
                'height' => $height,
                ...$uploader,
                'expiresAt' => Clock::now()->modify('+24 hours'),
            ]);
        } catch (\Throwable $error) {
            // without its row nobody would ever find or delete the file
            array_map(fn (string $path) => is_file($path) && unlink($path), $files);
            throw $error;
        }

        return ['uploadId' => $id] + ($rule['private'] ? [] : ['url' => "/media/$key"]);
    }

    /** Sends a private file to a staff member who may see that kind. */
    public function open(StaffActor $actor, string $uploadId, bool $download): Response
    {
        $row = $this->db->one(
            // a retailer's document only as long as the application uses it
            "SELECT * FROM uploads u WHERE id = ? AND isPrivate = 1
                AND (status = 'ATTACHED' OR (status = 'TEMP' AND uploadedByStaffId = ? AND expiresAt > ?))
                AND (purpose <> 'RETAILER_DOCUMENT' OR (status = 'ATTACHED' AND (expiresAt IS NULL OR expiresAt > ?)
                    AND EXISTS (SELECT 1 FROM retailer_documents d WHERE d.uploadId = u.id AND d.supersededAt IS NULL)))",
            [$uploadId, $actor->id, Clock::now(), Clock::now()],
        );
        if ($row === null) {
            throw AppError::notFound();
        }
        $actor->assertCan(self::PURPOSES[$row['purpose']]['view']);

        $path = $this->path($row['storageKey'], true);
        if (!is_file($path)) {
            throw AppError::notFound();
        }

        // Only the verified type decides the extension in both filename variants.
        $type = $row['mimeType'];
        if (!isset(self::EXTENSIONS[$type])) {
            throw AppError::notFound();
        }
        $stem = pathinfo($row['originalName'], PATHINFO_FILENAME);
        $stem = trim(preg_replace('~[\p{C}<>:"/|?*\\\\]~u', '_', $stem) ?? '', ' .');
        $name = ($stem === '' ? 'file' : mb_strcut($stem, 0, 180)) . '.' . self::EXTENSIONS[$type];

        return Response::file($path, $type, $name, $download);
    }

    private function path(string $key, bool $private): string
    {
        return $private ? "{$this->config->get('STORAGE_DIR')}/private/$key" : "{$this->config->get('MEDIA_DIR')}/$key";
    }

    /** @param array{tmp_name: string, name: string, error: int, size: int}|null $file */
    private function checkedSource(?array $file, int $mb): string
    {
        $error = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if ($error === UPLOAD_ERR_NO_FILE) {
            throw AppError::fields(['file' => 'Choose a file.']);
        }
        if (in_array($error, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || $file['size'] > $mb * self::MB) {
            throw new AppError('PAYLOAD_TOO_LARGE', "This file is too large. The limit is $mb MB.");
        }
        if ($error !== UPLOAD_ERR_OK) {
            throw new \RuntimeException("Upload failed with PHP error $error");
        }

        return $file['tmp_name'];
    }

    /** Decoding and saving again removes everything that isn't the picture, such as the GPS position of a phone photo. */
    private function decode(string $source, string $type): \GdImage
    {
        $size = @getimagesize($source);
        if ($size !== false && $size[0] * $size[1] > self::MAX_PIXELS) {
            throw AppError::fields(['file' => 'This photo has too many pixels. Use one of up to 25 megapixels.']);
        }
        if ($size !== false && max($size[0], $size[1]) > self::MAX_SIDE) {
            throw AppError::fields(['file' => 'This picture is too long. Use one of up to 16,383 pixels on each side.']);
        }
        // a large PNG is in memory twice while it is read
        ini_set('memory_limit', '384M');
        // without a size nobody knows how much memory it would take, so it isn't opened
        $image = $size === false ? false : match ($type) {
            'image/jpeg' => @imagecreatefromjpeg($source),
            'image/png' => @imagecreatefrompng($source),
            'image/webp' => @imagecreatefromwebp($source),
        };
        if ($image === false) {
            throw new AppError('UNSUPPORTED_FILE_TYPE', 'This picture is damaged and can\'t be read. Try another file.');
        }
        imagepalettetotruecolor($image);

        return $type === 'image/jpeg' ? $this->upright($image, $source) : $image;
    }

    /** Phones save a photo sideways and note the turn in EXIF, which is about to be removed. */
    private function upright(\GdImage $image, string $source): \GdImage
    {
        $orientation = (int) ((@exif_read_data($source) ?: [])['Orientation'] ?? 1);
        if (in_array($orientation, [2, 4, 5, 7], true)) {
            imageflip($image, $orientation === 4 ? IMG_FLIP_VERTICAL : IMG_FLIP_HORIZONTAL);
        }
        $turn = [3 => 180, 5 => 90, 6 => 270, 7 => 270, 8 => 90][$orientation] ?? 0;

        return $turn === 0 ? $image : (imagerotate($image, $turn, 0) ?: $image);
    }

    /** @return list<string> the four files, largest last. A small photo is never enlarged. */
    private function saveProductSizes(\GdImage $image, string $target): array
    {
        $files = [];
        foreach (self::PRODUCT_WIDTHS as $width) {
            $files[] = $file = str_replace('.webp', "-$width.webp", $target);
            $height = max(1, intdiv(imagesy($image) * $width, imagesx($image))); // a very wide picture would get 0
            $sized = imagesx($image) <= $width ? $image : imagescale($image, $width, $height, IMG_BICUBIC);
            $this->encode($sized ?: $image, 'webp', $file);
        }

        return $files;
    }

    private function encode(\GdImage $image, string $extension, string $target): void
    {
        imagesavealpha($image, true);
        $saved = match ($extension) {
            'jpg' => imagejpeg($image, $target, 88),
            'png' => imagepng($image, $target, 6),
            'webp' => imagewebp($image, $target, 82),
        };
        if (!$saved) {
            throw new \RuntimeException("Could not write $target");
        }
    }

    private static function firstBytes(string $path): string
    {
        return (string) file_get_contents($path, length: 5);
    }

    /** @param list<string> $extensions */
    private static function names(array $extensions): string
    {
        $names = array_map(fn (string $e) => ['pdf' => 'PDF', 'jpg' => 'JPG', 'png' => 'PNG', 'webp' => 'WebP'][$e], $extensions);
        $last = array_pop($names);

        return $names === [] ? $last : implode(', ', $names) . " or $last";
    }
}
