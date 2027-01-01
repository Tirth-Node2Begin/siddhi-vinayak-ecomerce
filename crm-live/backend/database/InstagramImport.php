<?php

declare(strict_types=1);

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Services\AuditService;
use App\Services\ProductService;
use App\Support\Clock;
use App\Support\Db;
use App\Validators\Input;
use App\Validators\ProductCreateValidator;
use App\Validators\ProductSpecsValidator;

/**
 * Turns the confirmed rows of instagram/leads.csv into draft products (docs/instagram-catalogue.md).
 *
 * A row gives one product, once. product_sources keeps its key, and a key that is there is never touched again. So
 * staff can change, publish or archive the product, and this can run as often as anyone likes.
 */
final class InstagramImport
{
    public const COLUMNS = [
        'key', 'sourceUrl', 'checkedOn', 'confirmedOn', 'name', 'category', 'brand', 'model', 'unit', 'hsnCode',
        'gstPercent', 'sellingMode', 'leadTime', 'shortDescription', 'specs', 'toConfirm',
    ];
    /** A row waits until staff have filled these in. No post says them all, and this never guesses one. */
    private const NEEDED = ['confirmedOn', 'name', 'category', 'unit', 'hsnCode', 'gstPercent', 'sellingMode'];
    /** The fields of a product that have another name in the sheet. Its address comes from its name. */
    private const COLUMN_OF = ['categoryId' => 'category', 'brandId' => 'brand', 'modelNumber' => 'model', 'gstRateBp' => 'gstPercent', 'slug' => 'name'];

    private readonly ProductService $products;
    private readonly Context $ctx;
    /** @var array<string, true> the addresses a check would have used */
    private array $taken = [];

    public function __construct(private readonly Db $db)
    {
        $this->products = new ProductService($db, new AuditService($db));
        // one ID for the whole run, so its entries can be found together in the activity log
        $this->ctx = new Context('import_' . bin2hex(random_bytes(8)), '127.0.0.1', 'import-instagram.php');
    }

    /** The staff member who confirms the rows, with the permissions they have in the CRM now. */
    public static function actor(Db $db, string $email): StaffActor
    {
        $staff = $db->one(
            "SELECT s.id, s.name, s.mustChangePassword, s.roleId, r.name AS role, r.isSystem
             FROM staff s JOIN roles r ON r.id = s.roleId WHERE s.email = ? AND s.status = 'ACTIVE'",
            [strtolower($email)],
        ) ?? throw new RuntimeException('No active staff member has this email address.');
        $permissions = $db->all('SELECT permissionKey FROM role_permissions WHERE roleId = ?', [$staff['roleId']]);

        return new StaffActor(
            $staff['id'], '', $staff['name'], $staff['role'], (bool) $staff['mustChangePassword'],
            array_column($permissions, 'permissionKey'), $staff['roleId'], (bool) $staff['isSystem'],
        );
    }

    /**
     * @param bool $check true = do all the work and take it back, so the report is the one of a real run
     * @return list<array{key: string, state: 'imported'|'skipped'|'waiting'|'invalid'|'failed', text: string}>
     */
    public function run(string $file, StaffActor $actor, bool $check = false): array
    {
        $actor->assertCan('catalog.edit');
        if ($actor->mustChangePassword) {
            throw new RuntimeException('This staff member has to log in to the CRM and choose a password first.'); // as in the CRM
        }
        $rows = self::rows($file);
        if ($this->db->value("SELECT GET_LOCK(CONCAT(DATABASE(), '_import_instagram'), 0)") !== 1) {
            throw new RuntimeException('Another import-instagram.php is running on this database. Wait until it has finished.');
        }
        $this->taken = [];
        $times = array_count_values(array_column($rows, 'key'));
        $report = [];
        try {
            foreach ($rows as $number => $row) {
                $key = $row['key'] ?? '';
                try {
                    [$state, $text] = match (true) {
                        count($row) !== count(self::COLUMNS) => ['invalid', 'This row does not have ' . count(self::COLUMNS) . ' cells. Put a text with a comma between "quotes".'],
                        $times[$key] > 1 && $key !== '' => ['invalid', 'key: Another row has the same one.'],
                        default => $this->row($row, $actor, $check),
                    };
                } catch (Throwable $error) { // whoever runs this must still see what happened to the rows before it
                    [$state, $text] = ['failed', $error->getMessage()];
                }
                $report[] = ['key' => $key === '' ? "row $number" : $key, 'state' => $state, 'text' => $text];
            }
        } finally {
            try {
                $this->db->value("SELECT RELEASE_LOCK(CONCAT(DATABASE(), '_import_instagram'))");
            } catch (PDOException) {
                // the connection is gone, and its lock with it
            }
        }

        return $report;
    }

    /**
     * @param array<string, string> $row
     * @return array{string, string} the state, and what it is about
     */
    private function row(array $row, StaffActor $actor, bool $check): array
    {
        $errors = [];
        $missing = array_combine(self::NEEDED, self::NEEDED);
        $missing = array_filter($missing, fn (string $column) => $row[$column] === '');

        $sheet = new Input($row);
        $key = $sheet->slug('key', max: 80);
        if ($key !== null && $this->db->value('SELECT 1 FROM product_sources WHERE sourceKey = ?', [$key]) !== null) {
            return ['skipped', 'already imported'];
        }
        $url = $sheet->text('sourceUrl', 300);
        if ($url !== null && !preg_match('~^https://www\.instagram\.com/\S+$~D', $url)) {
            $sheet->fail('sourceUrl', 'Use the address of the post: https://www.instagram.com/…');
        }
        $today = Clock::toIst(Clock::now())->format('Y-m-d');
        $days = [];
        foreach (['checkedOn', 'confirmedOn'] as $column) {
            $days[$column] = $sheet->date($column, required: false);
            if (($days[$column] ?? '') > $today) {
                $sheet->fail($column, 'This day is still to come.');
            }
        }

        $categoryId = $row['category'] === '' ? null : $this->db->value('SELECT id FROM categories WHERE slug = ?', [$row['category']]);
        if ($row['category'] !== '' && $categoryId === null) {
            $missing['category'] = "category {$row['category']} in the CRM";
        }
        $brandId = $row['brand'] === '' ? null : $this->db->value('SELECT id FROM brands WHERE slug = ?', [$row['brand']]);
        if ($row['brand'] !== '' && $brandId === null) {
            $sheet->fail('brand', 'This brand is not in the CRM. Leave it empty and keep the word in the name.');
        }
        // 18 or 18%, as basis points
        $percent = preg_match('/^(\d{1,2})(?:\.(\d{1,2}))?\s*%?$/D', $row['gstPercent'], $part)
            ? 100 * (int) $part[1] + (int) str_pad($part[2] ?? '', 2, '0')
            : $row['gstPercent'];

        $product = new Input(['categoryId' => $categoryId, 'brandId' => $brandId, 'modelNumber' => $row['model'], 'gstRateBp' => $percent]
            + array_intersect_key($row, array_flip(['name', 'shortDescription', 'hsnCode', 'unit', 'sellingMode', 'leadTime'])));
        $fields = ProductCreateValidator::read($product);

        $pairs = [];
        foreach (array_filter(array_map(trim(...), explode(';', $row['specs'])), fn (string $pair) => $pair !== '') as $pair) {
            if (!str_contains($pair, '=')) {
                $sheet->fail('specs', 'Write each one as Name=Value, with ; between them.');
            }
            $pairs[] = array_combine(['name', 'value'], explode('=', $pair, 2) + [1 => '']);
        }
        $specs = new Input(['version' => 1, 'specs' => $pairs]);
        $specFields = ProductSpecsValidator::read($specs);

        foreach ([$sheet, $product, $specs] as $in) {
            try {
                $in->check();
            } catch (AppError $error) {
                $errors += self::byColumn($error);
            }
        }
        $errors = array_diff_key($errors, $missing); // an empty cell is not a mistake, it waits
        if ($errors !== []) {
            return ['invalid', self::list($errors)];
        }
        if ($missing !== []) {
            return ['waiting', implode(', ', $missing)];
        }

        try {
            $source = ['sourceKey' => $key, 'sourceUrl' => $url, 'confirmedOn' => $days['confirmedOn'], 'confirmedById' => $actor->id];
            $this->add($actor, $fields, $specFields['specs'], $source, $check);

            return ['imported', "draft \"{$fields['name']}\""];
        } catch (AppError $error) {
            return ['invalid', self::list(self::byColumn($error)) ?: $error->getMessage()];
        } catch (PDOException $error) {
            // the key is the only thing of ours that can be there already: ProductService handles the address itself
            return Db::isDuplicateKey($error) ? ['skipped', 'already imported'] : throw $error;
        }
    }

    /**
     * The product, its specifications and where it came from: all of it, or nothing.
     *
     * @param array<string, mixed> $fields
     * @param list<array{name: string, value: string}> $specs
     * @param array<string, string> $source
     */
    private function add(StaffActor $actor, array $fields, array $specs, array $source, bool $check): void
    {
        $takeBack = new DomainException();
        try {
            $this->db->transaction(function () use ($actor, $fields, $specs, $source, $check, $takeBack): void {
                $product = $this->products->create($actor, $this->ctx, $fields);
                if ($specs !== []) {
                    $this->products->saveSpecs($actor, $this->ctx, $product['id'], ['version' => $product['version'], 'specs' => $specs]);
                }
                $this->db->insert('product_sources', ['productId' => $product['id']] + $source + ['createdAt' => Clock::now()]);
                if ($check) {
                    // the row before this one was taken back too, so the database can't know that it uses this address
                    $slug = $this->db->value('SELECT slug FROM products WHERE id = ?', [$product['id']]);
                    if (isset($this->taken[$slug])) {
                        throw AppError::fields(['slug' => 'Another product already uses this address.']);
                    }
                    $this->taken[$slug] = true;
                    throw $takeBack;
                }
            });
        } catch (DomainException $error) {
            if ($error !== $takeBack) {
                throw $error;
            }
        }
    }

    /**
     * The sheet by column name. The index is the row number that Excel shows.
     *
     * @return array<int, array<string, string>> a row with too few or too many cells has only its key
     */
    private static function rows(string $file): array
    {
        $text = is_file($file) ? (string) file_get_contents($file) : throw new RuntimeException("$file does not exist.");
        if (!mb_check_encoding($text, 'UTF-8')) {
            throw new RuntimeException(basename($file) . ' is not in UTF-8. In Excel, save it as "CSV UTF-8". Nothing was imported.');
        }
        $text = str_starts_with($text, "\u{FEFF}") ? substr($text, 3) : $text; // Excel needs that mark for × and °
        $stream = fopen('php://temp', 'r+');
        fwrite($stream, $text);
        rewind($stream);
        // the same characters as Input, so a cell with only a space counts as empty here too
        $trim = fn (?string $cell): string => (string) preg_replace('/^[\s\p{Z}\x{FEFF}]+|[\s\p{Z}\x{FEFF}]+$/u', '', $cell ?? '');
        $next = fn (): array|false => fgetcsv($stream, null, ',', '"', '');

        $header = array_map($trim, $next() ?: []);
        $problems = array_filter([
            'unknown' => array_diff($header, self::COLUMNS),
            'missing' => array_diff(self::COLUMNS, $header),
            'there twice' => array_diff_assoc($header, array_unique($header)),
        ]);
        if ($problems !== []) {
            throw new RuntimeException(basename($file) . ' has the wrong columns. ' . implode('. ', array_map(
                fn (string $what, array $columns): string => ucfirst($what) . ': ' . implode(', ', $columns),
                array_keys($problems),
                $problems,
            )) . '. Nothing was imported.');
        }
        // fgetcsv reads on until a quote is closed, and would take the rows in between for one cell
        $cell = '(?:[ \t]*+"(?:[^"]++|"")*+"[ \t]*+|[^",\n]*+)';
        for ($number = 1, $at = 0; $at < strlen($text); $number++, $at += strlen($line[0])) {
            if (!preg_match("/$cell(?:,$cell)*+(?:\r?\n|\z)/A", $text, $line, 0, $at)) {
                throw new RuntimeException(basename($file) . " has a wrong \" in row $number. Close it at the end of its cell, or write \"\" for a quote"
                    . ' inside a text. Excel does both when it saves the file. Nothing was imported.');
            }
        }

        $rows = [];
        for ($number = 2; ($cells = $next()) !== false; $number++) {
            $cells = array_map($trim, $cells);
            if (implode('', $cells) !== '') {
                $rows[$number] = count($cells) === count($header)
                    ? array_combine($header, $cells)
                    : ['key' => $cells[array_search('key', $header, true)] ?? ''];
            }
        }

        // Excel writes 2027-01-31 back as 31-01-2027 on a PC in India. With slashes it could be the American order.
        foreach ($rows as &$row) {
            foreach (array_intersect_key($row, ['checkedOn' => 1, 'confirmedOn' => 1]) as $column => $day) {
                $row[$column] = preg_replace('/^(\d\d)-(\d\d)-(\d{4})$/D', '$3-$2-$1', $day);
            }
        }
        unset($row);

        return $rows;
    }

    /** @return array<string, string> column => what is wrong with it */
    private static function byColumn(AppError $error): array
    {
        $errors = [];
        foreach ($error->extra['fields'] ?? [] as $field => $message) {
            $field = explode('.', $field)[0]; // specs.0.value
            $errors += [self::COLUMN_OF[$field] ?? $field => $message];
        }

        return $errors;
    }

    /** @param array<string, string> $errors */
    private static function list(array $errors): string
    {
        return implode(' ', array_map(fn (string $column, string $message) => "$column: $message", array_keys($errors), $errors));
    }
}
