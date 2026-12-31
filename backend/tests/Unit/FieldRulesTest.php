<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Http\AppError;
use App\Validators\Input;
use App\Validators\SettingRules;
use PHPUnit\Framework\TestCase;

final class FieldRulesTest extends TestCase
{
    /** The same examples run against Zod in frontend/tests/shared-examples.test.ts */
    public function testSharedExamples(): void
    {
        // fields of one form that have limits of their own; every other name is a method of Input
        $own = [
            'catalogueName' => fn (Input $in) => $in->text('field', 80),
            'catalogueSlug' => fn (Input $in) => $in->slug('field', max: 100),
            'categoryDescription' => fn (Input $in) => $in->multiline('field', 500, required: false),
            'sortOrder' => fn (Input $in) => $in->int('field', 0, 9999),
            'ifsc' => fn (Input $in) => SettingRules::ifsc($in, 'field'),
            'accountNumber' => fn (Input $in) => SettingRules::accountNumber($in, 'field'),
            'invoicePrefix' => fn (Input $in) => SettingRules::invoicePrefix($in, 'field'),
            'pincodePrefix' => fn (Input $in) => SettingRules::pincodePrefix($in, 'field'),
        ];
        $file = dirname(__DIR__, 3) . '/shared-tests/fields.json';
        foreach (json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR) as $rule => $examples) {
            foreach ($examples as [$typed, $stored]) {
                // the form sends sortOrder as a number, so the spaces around it are gone by then
                $in = new Input(['field' => $rule === 'sortOrder' ? trim($typed) : $typed]);
                self::assertSame($stored, isset($own[$rule]) ? $own[$rule]($in) : $in->$rule('field'), "$rule: $typed");
                self::assertSame($stored === null, self::mistakes($in) !== [], "$rule: $typed");
            }
        }
    }

    public function testAllMistakesAreReportedTogetherWithTheirPath(): void
    {
        $in = new Input(['name' => '  ', 'items' => [['quantity' => 2], ['quantity' => 0], 'nonsense'], 'delivery' => ['pincode' => '1']]);
        $in->text('name', 10);
        $in->list('items', fn (Input $item) => $item->int('quantity', 1, 9999));
        $in->object('delivery', fn (Input $delivery) => $delivery->pincode('pincode'));

        self::assertSame([
            'name' => 'Fill in this field.',
            'items.1.quantity' => 'Enter 1 or more.',
            'items.2.quantity' => 'Fill in this field.',
            'delivery.pincode' => 'Enter a 6-digit pincode.',
        ], self::mistakes($in));
    }

    public function testHiddenCharactersAreRefused(): void
    {
        foreach (["a\0b", "a\x1bb", "a\nb", "a\tb"] as $name) {
            $in = new Input(['name' => $name]);
            $in->text('name', 10);
            self::assertSame(['name' => 'Remove line breaks and hidden characters.'], self::mistakes($in));
        }
        self::assertSame('Müller & Söhne – ₹5', (new Input(['name' => ' Müller & Söhne – ₹5 ']))->text('name', 40));
    }

    public function testNumbersAreWholeNumbers(): void
    {
        $read = function (mixed $value): ?int {
            return (new Input(['n' => $value]))->int('n', -10, 100);
        };
        self::assertSame(7, $read(7));
        self::assertSame(7, $read('7')); // from a query
        self::assertSame(-7, $read('-7'));
        foreach ([1.5, '1.5', '7 ', '1e1', true, [], 101, '99999999999999999999'] as $wrong) {
            self::assertNull($read($wrong), json_encode($wrong));
        }
    }

    public function testLeftOutFieldsAreNullOnlyWhereThatIsAllowed(): void
    {
        $in = new Input(['email' => ' ', 'other' => null]);
        self::assertNull($in->email('email', required: false));
        self::assertNull($in->text('other', 5, required: false));
        self::assertNull($in->object('missing', fn (Input $o) => $o->text('x', 5), required: false));
        self::assertSame([], $in->list('none', fn (Input $o) => $o));
        self::assertSame([], self::mistakes($in));

        $in->list('few', fn (Input $o) => $o, min: 1);
        $in->bool('agreed');
        self::assertSame(['few', 'agreed'], array_keys(self::mistakes($in)));
    }

    /** @return array<string, string> */
    private static function mistakes(Input $in): array
    {
        try {
            $in->check();

            return [];
        } catch (AppError $error) {
            return $error->extra['fields'];
        }
    }
}
