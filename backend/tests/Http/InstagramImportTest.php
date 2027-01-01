<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;
use InstagramImport;
use Tests\TestDatabase;

require_once dirname(__DIR__, 2) . '/database/InstagramImport.php';

/** leads.csv to draft products, with made-up rows in a file of its own. Each test uses keys and names of its own. */
final class InstagramImportTest extends CatalogueTestCase
{
    private const TABLES = ['products', 'product_specs', 'product_sources', 'audit_logs', 'slug_redirects'];

    public function testAConfirmedRowBecomesADraftOnceAndKeepsWhatStaffDoWithIt(): void
    {
        $file = $this->sheet([$this->lead()]);
        self::assertSame([["lamp-$this->tag", 'imported', "draft \"Lamp $this->tag\""]], $this->import($file));

        $product = $this->imported();
        self::assertSame(
            ["lamp-$this->tag", 'PIECE', 'BUY_ONLINE', '940542', 1800, 0, null, null, 'For a shop.', $this->manager['id']],
            [$product['slug'], $product['unit'], $product['sellingMode'], $product['hsnCode'], $product['gstRateBp'], $product['isPublished'],
                $product['publishedAt'], $product['brandId'], $product['shortDescription'], $product['updatedById']],
        );
        self::assertSame($this->db->value("SELECT id FROM categories WHERE slug = 'flood-lights'"), $product['categoryId']);
        self::assertStringContainsString("lamp $this->tag flood lights lighting", $product['searchText']); // staff can find it
        self::assertSame(
            [['name' => 'Protection', 'value' => 'IP66'], ['name' => 'Beam angle', 'value' => '120° = wide']],
            $this->db->all('SELECT name, value FROM product_specs WHERE productId = ? ORDER BY sortOrder', [$product['id']]),
        );
        self::assertSame(
            ['sourceKey' => "lamp-$this->tag", 'sourceUrl' => 'https://www.instagram.com/p/test/', 'confirmedOn' => '2026-12-31', 'confirmedById' => $this->manager['id']],
            $this->db->one('SELECT sourceKey, sourceUrl, confirmedOn, confirmedById FROM product_sources WHERE productId = ?', [$product['id']]),
        );
        $log = $this->audit($product['id']);
        self::assertSame(['product.created', 'product.updated'], array_column($log, 'action'));
        self::assertSame([$this->manager['id']], array_values(array_unique(array_column($log, 'staffId'))));

        // not for visitors, and where it came from never gets out
        $answer = $this->send('GET /store/catalogue', (require dirname(__DIR__, 2) . '/src/website-routes.php')($this->app));
        self::assertSame(200, $answer->status);
        self::assertStringNotContainsString($this->tag, $answer->body);

        // the sheet says something else now, and staff changed the product: both are left alone
        $before = $this->counts();
        $this->ok('PATCH', "/crm/products/{$product['id']}", ['version' => 2, 'name' => "Renamed $this->tag"]);
        $this->ok('POST', "/crm/products/{$product['id']}/archive", ['version' => 3]);
        $edited = $this->imported();
        $changed = $this->sheet([$this->lead(['name' => "Other $this->tag", 'hsnCode' => 'wrong'])]);
        self::assertSame([["lamp-$this->tag", 'skipped', 'already imported']], $this->import($changed));
        self::assertSame($edited, $this->imported());
        self::assertSame(['products' => 0, 'product_specs' => 0, 'product_sources' => 0, 'audit_logs' => 2, 'slug_redirects' => 0], $this->added($before)); // the two steps of staff
    }

    public function testAPublishedProductShowsNothingOfItsSource(): void
    {
        $this->import($this->sheet([$this->lead(['sellingMode' => 'REQUEST_QUOTE', 'sourceUrl' => "https://www.instagram.com/p/$this->tag/"])]));
        $id = $this->imported()['id'];
        $this->ok('POST', "/crm/products/$id/variants", ['sku' => strtoupper("P-$this->tag"), 'label' => 'One', 'options' => [], 'lowStockLevel' => 1]);
        $this->ok('PUT', "/crm/products/$id/images", ['version' => 2, 'images' => [['uploadId' => $this->file('PRODUCT_IMAGE'), 'alt' => null, 'variantId' => null]]]);
        $this->ok('POST', "/crm/products/$id/publish", ['version' => 3]);

        $answer = $this->send('GET /store/catalogue', (require dirname(__DIR__, 2) . '/src/website-routes.php')($this->app))->body;
        self::assertStringContainsString("Lamp $this->tag", $answer);
        foreach (["instagram.com/p/$this->tag", 'sourceUrl', 'sourceKey', 'confirmedBy', $this->manager['id']] as $private) {
            self::assertStringNotContainsString($private, str_replace('\/', '/', $answer));
        }
    }

    public function testRowsWaitUntilStaffHaveFilledThemIn(): void
    {
        $before = $this->counts();
        $file = $this->sheet([
            $this->lead(['confirmedOn' => '', 'hsnCode' => '', 'gstPercent' => ''], 'a'),
            $this->lead(['unit' => "\u{A0}", 'sellingMode' => ''], 'b'), // a space that came along from a website
            $this->lead(['category' => 'pumps'], 'c'),
            array_fill_keys(InstagramImport::COLUMNS, ''),
        ]);
        self::assertSame([
            ["lamp-$this->tag-a", 'waiting', 'confirmedOn, hsnCode, gstPercent'],
            ["lamp-$this->tag-b", 'waiting', 'unit, sellingMode'],
            ["lamp-$this->tag-c", 'waiting', 'category pumps in the CRM'],
        ], $this->import($file));
        self::assertSame($before, $this->counts());
    }

    public function testAWrongRowIsReportedAndDoesNotStopTheOthers(): void
    {
        $tomorrow = Clock::toIst(Clock::now())->modify('+1 day')->format('Y-m-d');
        $wrong = [
            'url' => [['sourceUrl' => 'https://example.com/www.instagram.com/p/x/'], 'sourceUrl: Use the address of the post'],
            'script' => [['sourceUrl' => 'javascript:alert(1)'], 'sourceUrl: Use the address of the post'],
            'nourl' => [['sourceUrl' => ''], 'sourceUrl: Fill in this field.'],
            'future' => [['confirmedOn' => $tomorrow], 'confirmedOn: This day is still to come.'],
            'slashes' => [['confirmedOn' => '01/02/2027'], 'confirmedOn: Enter a date.'],
            'hsn' => [['hsnCode' => '12'], 'hsnCode: Enter an HSN code'],
            'gst' => [['gstPercent' => '17'], 'gstPercent: Choose one from the list.'], // only the service knows the rates
            'percent' => [['gstPercent' => 'about 18'], 'gstPercent: Enter a whole number.'],
            'unit' => [['unit' => 'BOX'], 'unit: Choose one from the list.'],
            'mode' => [['sellingMode' => 'QUOTE', 'confirmedOn' => ''], 'sellingMode: Choose one from the list.'], // wrong goes before waiting
            'brand' => [['brand' => 'solavin'], 'brand: This brand is not in the CRM.'],
            'specs' => [['specs' => 'Protection IP66'], 'specs: Write each one as Name=Value'],
            'double' => [['specs' => 'A=1; a=2'], 'specs: This name is already in the list.'],
            'long' => [['shortDescription' => str_repeat('x', 301)], 'shortDescription: Use at most 300 characters.'],
        ];
        $rows = array_map(fn (string $end) => $this->lead($wrong[$end][0], $end), array_keys($wrong));
        $report = $this->import($this->sheet([...$rows, $this->lead(['key' => 'Not A Key']), $this->lead()]));

        foreach (array_values($wrong) as $i => [, $message]) {
            self::assertSame('invalid', $report[$i][1], $report[$i][0]);
            self::assertStringStartsWith($message, $report[$i][2], $report[$i][0]);
        }
        self::assertSame(['Not A Key', 'invalid'], array_slice($report[count($wrong)], 0, 2));
        self::assertSame(["lamp-$this->tag", 'imported', "draft \"Lamp $this->tag\""], end($report));
        self::assertSame(1, $this->db->value('SELECT COUNT(*) FROM products WHERE name LIKE ?', ["%$this->tag%"]));
    }

    public function testEverySpellingThatExcelMakesIsUnderstood(): void
    {
        $this->import($this->sheet([$this->lead(['confirmedOn' => '31-12-2026', 'checkedOn' => '30-12-2026', 'gstPercent' => '18%', 'brand' => 'philips', 'model' => 'X-1'])]));
        $product = $this->imported();
        self::assertSame([1800, 'X-1'], [$product['gstRateBp'], $product['modelNumber']]);
        self::assertSame($this->db->value("SELECT id FROM brands WHERE slug = 'philips'"), $product['brandId']);
        self::assertSame('2026-12-31', $this->db->value('SELECT confirmedOn FROM product_sources WHERE productId = ?', [$product['id']]));
    }

    public function testTheSameKeyOrNameTwice(): void
    {
        $file = $this->sheet([
            $this->lead(), $this->lead(['name' => "Second $this->tag"]),
            $this->lead(['name' => "Same $this->tag"], 'a'), $this->lead(['name' => "Same $this->tag"], 'b'),
        ]);
        $expected = [
            ["lamp-$this->tag", 'invalid', 'key: Another row has the same one.'],
            ["lamp-$this->tag", 'invalid', 'key: Another row has the same one.'],
            ["lamp-$this->tag-a", 'imported', "draft \"Same $this->tag\""],
            ["lamp-$this->tag-b", 'invalid', 'name: Another product already uses this address.'],
        ];
        self::assertSame($expected, $this->import($file, check: true));
        self::assertSame($expected, $this->import($file));
    }

    public function testAWrongFileIsRefusedAsAWhole(): void
    {
        $before = $this->counts();
        $cells = implode(',', $this->lead());
        foreach ([
            'Unknown: price' => implode(',', InstagramImport::COLUMNS) . ",price\n$cells,10\n",
            'Missing: toConfirm' => implode(',', array_slice(InstagramImport::COLUMNS, 0, -1)) . "\n",
            'There twice: name' => implode(',', InstagramImport::COLUMNS) . ",name\n",
            'not in UTF-8' => implode(',', InstagramImport::COLUMNS) . "\n\xB0$cells\n",
            'wrong columns' => '',
        ] as $message => $text) {
            file_put_contents("$this->folder/wrong.csv", $text);
            try {
                $this->import("$this->folder/wrong.csv");
                self::fail("It should have said: $message");
            } catch (\RuntimeException $error) {
                self::assertStringContainsString($message, $error->getMessage());
            }
        }
        // a quote that is not closed would take the rows after it along, without a word
        foreach (['"ask the supplier' => 2, 'IP66, 5" wide' => 2, '"ask" the supplier' => 2] as $note => $row) {
            $sheet = file_get_contents($this->sheet([$this->lead(['toConfirm' => 'NOTE'], 'a'), $this->lead(['shortDescription' => 'One, "two"'], 'b'), $this->lead([], 'c')]));
            file_put_contents("$this->folder/wrong.csv", str_replace('NOTE', $note, $sheet));
            try {
                $this->import("$this->folder/wrong.csv");
                self::fail("It should have refused $note");
            } catch (\RuntimeException $error) {
                self::assertStringContainsString("wrong \" in row $row.", $error->getMessage());
            }
        }
        // a comma without quotes moves every cell after it
        file_put_contents("$this->folder/wrong.csv", implode(',', InstagramImport::COLUMNS) . "\n$cells,one more\n");
        self::assertSame(["lamp-$this->tag", 'invalid'], array_slice($this->import("$this->folder/wrong.csv")[0], 0, 2));
        self::assertSame($before, $this->counts());
    }

    public function testOnlyActiveStaffWhoMayEditTheCatalogue(): void
    {
        $file = $this->sheet([$this->lead()]);
        $before = $this->counts();
        foreach ([
            "You don't have access to this" => $this->staff(['catalog.view', 'prices.edit']),
            'choose a password first' => $this->staff(['catalog.edit'], ['mustChangePassword' => true]),
            'No active staff member' => $this->staff(['catalog.edit'], ['status' => 'DEACTIVATED']),
        ] as $message => $staff) {
            try {
                $this->import($file, staff: $staff);
                self::fail("It should have said: $message");
            } catch (\RuntimeException $error) {
                self::assertStringContainsString($message, $error->getMessage());
            }
        }
        self::assertSame($before, $this->counts());
    }

    public function testACheckReportsTheSameAndWritesNothing(): void
    {
        $file = $this->sheet([$this->lead(), $this->lead(['hsnCode' => ''], 'a'), $this->lead(['gstPercent' => '17'], 'b')]);
        $before = $this->counts();
        $report = $this->import($file, check: true);
        self::assertSame($before, $this->counts());
        self::assertSame(['imported', 'waiting', 'invalid'], array_column($report, 1));
        self::assertSame($report, $this->import($file));
    }

    public function testARowThatFailsHalfwayLeavesNothingBehind(): void
    {
        $file = $this->sheet([$this->lead([], 'a'), $this->lead([], 'b')]);
        $before = $this->counts();
        $owner = TestDatabase::owner();
        // the last step of row a goes wrong, when its product and specifications are already written
        $owner->run("CREATE TRIGGER zz_sources BEFORE INSERT ON product_sources FOR EACH ROW
            IF NEW.sourceKey = 'lamp-$this->tag-a' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'zz stopped'; END IF");
        try {
            $report = $this->import($file);
        } finally {
            $owner->run('DROP TRIGGER zz_sources');
        }
        self::assertSame(['failed', 'imported'], array_column($report, 1));
        self::assertStringContainsString('zz stopped', $report[0][2]);
        self::assertSame(['products' => 1, 'product_specs' => 2, 'product_sources' => 1, 'audit_logs' => 2, 'slug_redirects' => 0], $this->added($before));

        self::assertSame(['imported', 'skipped'], array_column($this->import($file), 1)); // the next run makes up for it
    }

    public function testALostConnectionStillReportsTheRowsBeforeIt(): void
    {
        $file = $this->sheet([$this->lead([], 'a'), $this->lead([], 'b'), $this->lead([], 'c')]);
        $before = $this->counts();
        $db = Db::connect(TestDatabase::config());
        $actor = InstagramImport::actor($db, $this->db->value('SELECT email FROM staff WHERE id = ?', [$this->manager['id']]));
        $owner = TestDatabase::owner();
        $owner->run("CREATE TRIGGER zz_kill BEFORE INSERT ON product_sources FOR EACH ROW
            IF NEW.sourceKey = 'lamp-$this->tag-b' THEN KILL {$db->value('SELECT CONNECTION_ID()')}; END IF");
        try {
            $report = (new InstagramImport($db))->run($file, $actor);
        } finally {
            $owner->run('DROP TRIGGER zz_kill');
        }
        self::assertSame(['imported', 'failed', 'failed'], array_column($report, 'state'));
        self::assertSame(1, $this->added($before)['products']); // row b took its product back
        self::assertSame(['skipped', 'imported', 'imported'], array_column($this->import($file), 1)); // and the lock is free
    }

    /** What the website's database user may read is a list in scripts/local.mjs, and this table is never in it. */
    public function testTheWebsiteCannotReadWhereAProductCameFrom(): void
    {
        $script = str_replace("\r", '', file_get_contents(dirname(__DIR__, 3) . '/scripts/local.mjs'));
        self::assertSame(1, preg_match('/^const STORE_RIGHTS = \{$(.+?)^\};$/ms', $script, $list));
        preg_match_all('/^  ([\w"*.]+):/m', $list[1], $tables);
        self::assertContains('products', $tables[1]);
        self::assertSame([], array_diff($tables[1], array_column($this->db->all('SHOW TABLES'), 'Tables_in_sv_test'))); // no * either
        self::assertStringNotContainsString('product_sources', $list[1]);
        self::assertSame(1, preg_match_all('/GRANT (?!USAGE )[^;]*? TO sv_store\b/', $script)); // and no right comes from anywhere else
    }

    public function testTwoRunsAtOnce(): void
    {
        $other = TestDatabase::owner();
        self::assertSame(1, $other->value("SELECT GET_LOCK('sv_test_import_instagram', 0)"));
        $this->expectExceptionMessage('Another import-instagram.php is running');
        $this->import($this->sheet([$this->lead()]));
    }

    public function testEveryRowOfTheRealSheetWaits(): void
    {
        $email = $this->db->value('SELECT email FROM staff WHERE id = ?', [$this->manager['id']]);
        $before = $this->counts();
        $output = TestDatabase::script('import-instagram.php', "--staff=$email"); // throws unless it ends with 0
        self::assertSame($before, $this->counts());
        self::assertSame(11, substr_count($output, ': waiting: confirmedOn, '));
        self::assertStringContainsString('Total: 0 imported, 0 skipped, 11 waiting, 0 invalid, 0 failed.', $output);
        self::assertStringContainsString('only a check', TestDatabase::script('import-instagram.php', "--staff=$email", '--check'));
    }

    public function testAMisspelledOptionImportsNothing(): void
    {
        $this->expectExceptionMessage('Usage: php backend/database/import-instagram.php');
        TestDatabase::script('import-instagram.php', '--staff=owner@example.com', '--chek');
    }

    /** @return array<string, string> a row that is complete; $end makes its key and name different from the others */
    private function lead(array $changes = [], string $end = ''): array
    {
        $tag = $this->tag . ($end === '' ? '' : "-$end");

        return array_replace(array_fill_keys(InstagramImport::COLUMNS, ''), [
            'key' => "lamp-$tag", 'sourceUrl' => 'https://www.instagram.com/p/test/', 'checkedOn' => '2026-12-30', 'confirmedOn' => '2026-12-31',
            'name' => "Lamp $tag", 'category' => 'flood-lights', 'unit' => 'PIECE', 'hsnCode' => '940542', 'gstPercent' => '18', 'sellingMode' => 'BUY_ONLINE',
            'shortDescription' => 'For a shop.', 'specs' => 'Protection=IP66; Beam angle=120° = wide;', 'toConfirm' => 'Nothing',
        ], $changes);
    }

    /** @param list<array<string, string>> $rows */
    private function sheet(array $rows): string
    {
        $file = fopen("$this->folder/leads.csv", 'w');
        fwrite($file, "\u{FEFF}");
        foreach ([InstagramImport::COLUMNS, ...$rows] as $row) {
            fputcsv($file, $row, ',', '"', '');
        }
        fclose($file);

        return "$this->folder/leads.csv";
    }

    /** @return list<array{string, string, string}> key, state and text of each row */
    private function import(string $file, bool $check = false, ?array $staff = null): array
    {
        $actor = InstagramImport::actor($this->db, $this->db->value('SELECT email FROM staff WHERE id = ?', [($staff ?? $this->manager)['id']]));

        return array_map(array_values(...), (new InstagramImport($this->db))->run($file, $actor, $check));
    }

    /** @return array<string, mixed> the product of this test */
    private function imported(): array
    {
        return $this->db->one('SELECT p.* FROM products p JOIN product_sources s ON s.productId = p.id WHERE s.sourceKey = ?', ["lamp-$this->tag"]);
    }

    /** @return array<string, int> how many rows each table has */
    private function counts(): array
    {
        return array_combine(self::TABLES, array_map(fn (string $table): int => $this->db->value("SELECT COUNT(*) FROM $table"), self::TABLES));
    }

    /**
     * @param array<string, int> $before
     * @return array<string, int> how many rows each table has more than before
     */
    private function added(array $before): array
    {
        return array_combine(self::TABLES, array_map(fn (int $now, int $then): int => $now - $then, $this->counts(), $before));
    }
}
