<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Response;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;

final class UploadTest extends ApiTestCase
{
    /** Red, green, blue, white: top left, top right, bottom left, bottom right */
    private const CORNERS = [0xff0000, 0x00ff00, 0x0000ff, 0xffffff];
    private const PDF = "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF";

    public function testAProductPhotoIsSavedInFourSizesAndNeverEnlarged(): void
    {
        $staff = $this->staff(['catalog.edit']);
        foreach ([2000 => [320, 640, 960, 1600], 500 => [320, 500, 500, 500]] as $width => $expected) {
            $answer = $this->upload('PRODUCT_IMAGE', self::jpeg(self::picture($width, intdiv($width, 2))), $staff['cookies']);
            self::assertSame('200', self::code($answer), $answer->body);
            ['uploadId' => $id, 'url' => $url] = json_decode($answer->body, true);
            self::assertSame(1, preg_match("#^/media/product-image/\d{4}/\d{2}/$id\.webp$#", $url), $url);

            $widths = [];
            foreach ([320, 640, 960, 1600] as $name) {
                [$w, $h, $type] = getimagesize($this->folder . str_replace('.webp', "-$name.webp", $url));
                self::assertSame([intdiv($w, 2), IMAGETYPE_WEBP], [$h, $type]);
                $widths[] = $w;
            }
            self::assertSame($expected, $widths);

            $row = $this->db->one('SELECT * FROM uploads WHERE id = ?', [$id]);
            $largest = $this->folder . str_replace('.webp', '-1600.webp', $url);
            self::assertSame(
                ['TEMP', 0, 'image/webp', filesize($largest), hash_file('sha256', $largest), end($expected), 'my photo.jpg', $staff['id']],
                [$row['status'], $row['isPrivate'], $row['mimeType'], $row['sizeBytes'], $row['sha256'], $row['width'], $row['originalName'], $row['uploadedByStaffId']],
            );
            self::assertNotNull($row['expiresAt']);
        }
    }

    #[DataProvider('turns')]
    public function testAPhonePhotoEndsUpUprightAndWithoutItsPosition(int $orientation, callable $pixel): void
    {
        // the photo as the phone stores it: turned, with a note how to turn it back
        [$w, $h] = [60, 40];
        $upright = self::picture($w, $h);
        $stored = $orientation < 5 ? imagecreatetruecolor($w, $h) : imagecreatetruecolor($h, $w);
        for ($row = 0; $row < imagesy($stored); $row++) {
            for ($column = 0; $column < imagesx($stored); $column++) {
                [$x, $y] = $pixel($row, $column, $w - 1, $h - 1);
                imagesetpixel($stored, $column, $row, imagecolorat($upright, $x, $y));
            }
        }
        $jpeg = self::turned(self::jpeg($stored), $orientation);

        $answer = $this->upload('DELIVERY_PROOF', $jpeg, $this->staff(['orders.update_status'])['cookies']);
        self::assertSame('200', self::code($answer), $answer->body);
        $key = $this->db->value('SELECT storageKey FROM uploads WHERE id = ?', [json_decode($answer->body, true)['uploadId']]);
        $file = "$this->folder/storage/private/$key";
        $saved = imagecreatefromjpeg($file);
        self::assertSame([$w, $h], [imagesx($saved), imagesy($saved)]);
        self::assertSame(self::CORNERS, self::corners($saved));
        self::assertStringNotContainsString('Exif', (string) file_get_contents($file));
    }

    /** Which pixel of the upright picture is stored at (row, column): the meaning of the 8 EXIF values */
    public static function turns(): array
    {
        return [
            'upright' => [1, fn ($r, $c, $right, $bottom) => [$c, $r]],
            'mirrored' => [2, fn ($r, $c, $right, $bottom) => [$right - $c, $r]],
            'upside down' => [3, fn ($r, $c, $right, $bottom) => [$right - $c, $bottom - $r]],
            'upside down, mirrored' => [4, fn ($r, $c, $right, $bottom) => [$c, $bottom - $r]],
            'left, mirrored' => [5, fn ($r, $c, $right, $bottom) => [$r, $c]],
            'right' => [6, fn ($r, $c, $right, $bottom) => [$right - $r, $c]],
            'right, mirrored' => [7, fn ($r, $c, $right, $bottom) => [$right - $r, $bottom - $c]],
            'left' => [8, fn ($r, $c, $right, $bottom) => [$r, $bottom - $c]],
        ];
    }

    public function testALogoKeepsItsTransparentParts(): void
    {
        $logo = imagecreatetruecolor(40, 40);
        imagesavealpha($logo, true);
        imagefill($logo, 0, 0, imagecolorallocatealpha($logo, 0, 0, 0, 127));
        ob_start();
        imagepng($logo);
        $answer = $this->upload('COMPANY_LOGO', (string) ob_get_clean(), $this->staff(['settings.manage'])['cookies']);
        $saved = imagecreatefrompng($this->folder . json_decode($answer->body, true)['url']);
        self::assertSame(127, imagecolorat($saved, 5, 5) >> 24);
    }

    public function testPrivateDraftExpiresAndUsesTheVerifiedExtension(): void
    {
        $cookies = $this->staff(['purchases.manage', 'purchases.view'])['cookies'];
        $saved = $this->upload('PURCHASE_INVOICE', self::PDF, $cookies, "bill\u{202e}.exe");
        $id = json_decode($saved->body, true)['uploadId'];
        $url = "GET /crm/files/$id";
        $file = $this->send($url, cookies: $cookies);
        self::assertStringContainsString('filename="bill_.pdf"', $file->headers['Content-Disposition']);
        self::assertStringEndsWith("UTF-8''bill_.pdf", $file->headers['Content-Disposition']);
        $this->db->run("UPDATE uploads SET expiresAt = ? WHERE id = ?", [\App\Support\Clock::now(), $id]);
        self::assertSame('NOT_FOUND', self::code($this->send($url, cookies: $cookies)));
    }

    public function testOnlyTheRightKindsOfFileAreAccepted(): void
    {
        $cookies = $this->staff(['catalog.edit', 'purchases.manage'])['cookies'];
        $jpeg = self::jpeg(self::picture(20, 20));
        $wrong = [
            'a script called .jpg' => ['PRODUCT_IMAGE', '<?php echo 1;'],
            'SVG' => ['CATEGORY_IMAGE', '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>'],
            'HTML' => ['PURCHASE_INVOICE', '<!DOCTYPE html><html><body>x</body></html>'],
            'a photo where a PDF belongs' => ['PRODUCT_DATASHEET', $jpeg],
            'a PDF where a photo belongs' => ['PRODUCT_IMAGE', self::PDF],
            'only the start of a photo' => ['PRODUCT_IMAGE', substr($jpeg, 0, 30)],
            'nothing in it' => ['PRODUCT_IMAGE', ''],
        ];
        foreach ($wrong as $what => [$purpose, $content]) {
            self::assertSame('UNSUPPORTED_FILE_TYPE', self::code($this->upload($purpose, $content, $cookies)), $what);
        }
        // something added after a real photo doesn't survive the re-encoding
        $answer = $this->upload('CATEGORY_IMAGE', $jpeg . 'hidden text', $cookies);
        self::assertStringNotContainsString('hidden text', (string) file_get_contents($this->folder . json_decode($answer->body, true)['url']));
    }

    public function testTooLargeFilesAreRefusedWithTheLimit(): void
    {
        $cookies = $this->staff(['settings.manage', 'catalog.edit'])['cookies'];
        $large = self::jpeg(self::picture(20, 20)) . str_repeat("\0", 2 * 1024 * 1024);
        $answer = $this->upload('COMPANY_LOGO', $large, $cookies);
        self::assertSame(413, $answer->status);
        self::assertStringContainsString('The limit is 2 MB.', $answer->body);
        $answer = $this->upload('CATEGORY_IMAGE', $large . str_repeat("\0", 3 * 1024 * 1024), $cookies);
        self::assertStringContainsString('The limit is 5 MB.', $answer->body);

        // 30 megapixels, claimed in the header of a tiny file
        $header = 'IHDR' . pack('NN', 6000, 5000) . "\x08\x02\x00\x00\x00";
        $bomb = "\x89PNG\r\n\x1a\n" . pack('N', 13) . $header . pack('N', crc32($header));
        self::assertStringContainsString('25 megapixels', $this->upload('PRODUCT_IMAGE', $bomb, $cookies)->body);

        $none = $this->send('POST /crm/uploads', cookies: $cookies, form: ['purpose' => 'PRODUCT_IMAGE']);
        self::assertSame(['file' => 'Choose a file.'], json_decode($none->body, true)['error']['fields']);
        // PHP drops all fields of a request above post_max_size
        $dropped = ['content-type' => 'multipart/form-data; boundary=x', 'content-length' => '99999999'];
        self::assertSame(413, $this->send('POST /crm/uploads', headers: $dropped, cookies: $cookies)->status);
    }

    public function testWhoMayUploadAndOpenWhat(): void
    {
        $buyer = $this->staff(['purchases.manage', 'purchases.view'])['cookies'];
        $sales = $this->staff(['orders.view', 'catalog.edit'])['cookies'];

        self::assertSame('FORBIDDEN', self::code($this->upload('PURCHASE_INVOICE', self::PDF, $sales)));
        // made by sign-up and by the server, never from the CRM
        foreach (['RETAILER_DOCUMENT', 'INVOICE_PDF', 'BRAND_LOGO', 'SOMETHING'] as $purpose) {
            self::assertSame('VALIDATION_FAILED', self::code($this->upload($purpose, self::PDF, $buyer)), $purpose);
        }

        $answer = json_decode($this->upload('PURCHASE_INVOICE', self::PDF, $buyer, "bill \"3\"\r\n é.pdf")->body, true);
        self::assertSame(['uploadId'], array_keys($answer)); // a private file has no address
        $id = $answer['uploadId'];
        $file = $this->send("GET /crm/files/$id", cookies: $buyer);
        self::assertSame(self::PDF, file_get_contents($file->file));
        self::assertSame('application/pdf', $file->headers['Content-Type']);
        self::assertSame('private, no-store', $file->headers['Cache-Control']);
        self::assertStringStartsWith('inline; filename="bill _3___', $file->headers['Content-Disposition']);
        self::assertStringNotContainsString("\n", $file->headers['Content-Disposition']);
        $download = $this->send("GET /crm/files/$id?download=1", cookies: $buyer);
        self::assertStringStartsWith('attachment;', $download->headers['Content-Disposition']);

        self::assertSame('NOT_FOUND', self::code($this->send("GET /crm/files/$id", cookies: $sales)));
        self::assertSame('UNAUTHENTICATED', self::code($this->send("GET /crm/files/$id")));
        self::assertSame('UNAUTHENTICATED', self::code($this->send("GET /crm/files/$id", cookies: $this->buyer()['cookies'])));

        $public = json_decode($this->upload('CATEGORY_IMAGE', self::jpeg(self::picture(20, 20)), $sales)->body, true)['uploadId'];
        self::assertSame('NOT_FOUND', self::code($this->send("GET /crm/files/$public", cookies: $sales)));
        self::assertSame('NOT_FOUND', self::code($this->send('GET /crm/files/' . Uuid::v7(), cookies: $sales)));
        unlink($file->file);
        self::assertSame('NOT_FOUND', self::code($this->send("GET /crm/files/$id", cookies: $buyer)));
        $this->db->run("UPDATE uploads SET status = 'DELETED' WHERE id = ?", [$id]);
        self::assertSame('NOT_FOUND', self::code($this->send("GET /crm/files/$id", cookies: $buyer)));
    }

    /** Written out a second time on purpose: a slip here would publish somebody's PAN card. */
    public function testTheRightsOfEveryKindOfFile(): void
    {
        $kinds = [
            // purpose => [private, who may upload it in the CRM, who may open it there]
            'RETAILER_DOCUMENT' => [true, null, 'customers.view'],
            'PRODUCT_IMAGE' => [false, 'catalog.edit', null],
            'PRODUCT_DATASHEET' => [false, 'catalog.edit', null],
            'CATEGORY_IMAGE' => [false, 'catalog.edit', null],
            'PURCHASE_INVOICE' => [true, 'purchases.manage', 'purchases.view'],
            'DELIVERY_PROOF' => [true, 'orders.update_status', 'orders.view'],
            'INVOICE_PDF' => [true, null, 'orders.view'],
            'COMPANY_LOGO' => [false, 'settings.manage', null],
        ];
        preg_match_all("/'(\w+)'/", $this->db->value("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = 'sv_test' AND TABLE_NAME = 'uploads' AND COLUMN_NAME = 'purpose'"), $all);
        // the table still knows the logos from when the CRM had brands; nobody can add one
        self::assertEqualsCanonicalizing($all[1], [...array_keys($kinds), 'BRAND_LOGO']);

        $everything = array_column($this->db->all('SELECT `key` FROM permissions'), 'key');
        $without = fn (?string $right) => $this->staff(array_values(array_diff($everything, [$right])))['cookies'];
        $source = "$this->folder/source";
        foreach ($kinds as $purpose => [$private, $upload, $view]) {
            $content = in_array($purpose, ['PRODUCT_DATASHEET', 'INVOICE_PDF'], true) ? self::PDF : self::jpeg(self::picture(20, 20));
            if ($upload !== null) {
                self::assertSame('FORBIDDEN', self::code($this->upload($purpose, $content, $without($upload))), $purpose);
                self::assertSame('200', self::code($this->upload($purpose, $content, $this->staff([$upload])['cookies'])), $purpose);
            }
            file_put_contents($source, $content);
            $saved = $this->app->uploads()->receive($purpose, self::file($source, 'x'), ['uploadedByStaffId' => $this->staff()['id']]);
            self::assertSame($private, !isset($saved['url']), $purpose);
            $row = $this->db->one('SELECT isPrivate, storageKey FROM uploads WHERE id = ?', [$saved['uploadId']]);
            self::assertSame((int) $private, $row['isPrivate'], $purpose);
            if ($private) {
                self::assertFileExists("$this->folder/storage/private/{$row['storageKey']}");
                self::assertFileDoesNotExist("$this->folder/media/{$row['storageKey']}");
                $viewer = $this->staff([$view])['cookies'];
                $url = "GET /crm/files/{$saved['uploadId']}";
                self::assertSame('NOT_FOUND', self::code($this->send($url, cookies: $viewer)), $purpose);
                $this->db->run("UPDATE uploads SET status = 'ATTACHED', expiresAt = NULL WHERE id = ?", [$saved['uploadId']]);
                if ($purpose === 'RETAILER_DOCUMENT') {
                    self::assertSame('NOT_FOUND', self::code($this->send($url, cookies: $viewer))); // no application uses it
                    $profile = $this->db->value('SELECT id FROM retailer_profiles WHERE userId = ?', [$this->buyer('PENDING', false)['id']]);
                    $this->db->insert('retailer_documents', ['id' => Uuid::v7(), 'retailerProfileId' => $profile, 'kind' => 'PAN_CARD', 'uploadId' => $saved['uploadId']]);
                }
                self::assertSame('FORBIDDEN', self::code($this->send("GET /crm/files/{$saved['uploadId']}", cookies: $without($view))), $purpose);
                self::assertSame('200', self::code($this->send($url, cookies: $viewer)), $purpose);
            }
        }
    }

    public function testVeryLongPictures(): void
    {
        $cookies = $this->staff(['catalog.edit'])['cookies'];
        $png = function (int $width, int $height): string {
            ob_start();
            imagepng(imagecreatetruecolor($width, $height));

            return (string) ob_get_clean();
        };
        self::assertStringContainsString('16,383 pixels', $this->upload('PRODUCT_IMAGE', $png(1, 20000), $cookies)->body);
        $wide = $this->upload('PRODUCT_IMAGE', $png(16000, 2), $cookies);
        self::assertSame('200', self::code($wide), $wide->body);
        [$width, $height] = getimagesize($this->folder . str_replace('.webp', '-320.webp', json_decode($wide->body, true)['url']));
        self::assertSame([320, 1], [$width, $height]);
    }

    public function testNoFileStaysWithoutItsRow(): void
    {
        $source = "$this->folder/photo";
        file_put_contents($source, self::jpeg(self::picture(50, 50)));
        try {
            $this->app->uploads()->receive('PRODUCT_IMAGE', self::file($source, 'x.jpg'), ['uploadedByStaffId' => str_repeat('x', 40)]);
            self::fail('The row should not fit.');
        } catch (\PDOException) {
            self::assertSame([], glob("$this->folder/media/product-image/*/*/*"));
        }
    }

    private function upload(string $purpose, string $content, array $cookies, string $name = 'C:\photos\my photo.jpg'): Response
    {
        $source = "$this->folder/" . bin2hex(random_bytes(4));
        file_put_contents($source, $content);

        return $this->send('POST /crm/uploads', cookies: $cookies, form: ['purpose' => $purpose], file: self::file($source, $name));
    }

    /** As PHP puts it into $_FILES */
    private static function file(string $path, string $name): array
    {
        return ['tmp_name' => $path, 'name' => $name, 'error' => UPLOAD_ERR_OK, 'size' => filesize($path)];
    }

    /** Four coloured quarters, so a turn or a mirror shows */
    private static function picture(int $width, int $height): \GdImage
    {
        $image = imagecreatetruecolor($width, $height);
        [$x, $y] = [intdiv($width, 2), intdiv($height, 2)];
        foreach ([[0, 0], [$x, 0], [0, $y], [$x, $y]] as $i => [$left, $top]) {
            imagefilledrectangle($image, $left, $top, $left + $x, $top + $y, self::CORNERS[$i]);
        }

        return $image;
    }

    /** The colour in the middle of each quarter, rounded because JPEG changes it a little */
    private static function corners(\GdImage $image): array
    {
        [$w, $h] = [imagesx($image), imagesy($image)];
        $colours = [];
        foreach ([[1, 1], [3, 1], [1, 3], [3, 3]] as [$x, $y]) {
            $c = imagecolorsforindex($image, imagecolorat($image, intdiv($w * $x, 4), intdiv($h * $y, 4)));
            $colours[] = ($c['red'] > 127 ? 0xff0000 : 0) + ($c['green'] > 127 ? 0x00ff00 : 0) + ($c['blue'] > 127 ? 0x0000ff : 0);
        }

        return $colours;
    }

    private static function jpeg(\GdImage $image): string
    {
        ob_start();
        imagejpeg($image, null, 95);

        return (string) ob_get_clean();
    }
}
