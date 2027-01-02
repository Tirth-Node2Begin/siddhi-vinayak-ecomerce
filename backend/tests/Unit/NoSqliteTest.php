<?php

declare(strict_types=1);

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

/** One MySQL database holds everything (AGENTS.md). SQLite must not come back, not even in a script or a test. */
final class NoSqliteTest extends TestCase
{
    public function testNoSourceOrPackageListUsesSqlite(): void
    {
        $root = dirname(__DIR__, 3);
        $found = [];
        foreach (['backend/src', 'backend/database', 'backend/tests', 'backend/public', 'backend/public-website', 'frontend/src', 'frontend/tests', 'storefront/src', 'scripts'] as $folder) {
            foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator("$root/$folder", \FilesystemIterator::SKIP_DOTS)) as $file) {
                if (preg_match('/^(php|ts|tsx|js|mjs|cjs)$/', $file->getExtension()) && $file->getBasename() !== basename(__FILE__)) {
                    $found[] = $this->uses($file->getPathname());
                }
            }
        }
        foreach (['backend/composer.json', 'frontend/package.json', 'storefront/package.json'] as $list) {
            $found[] = $this->uses("$root/$list");
        }
        self::assertSame([], array_values(array_filter($found)));
    }

    private function uses(string $file): ?string
    {
        return preg_match('/node:sqlite|better-sqlite3|sql\.js|sqlite:|sqlite3|DatabaseSync|pdo_sqlite/i', (string) file_get_contents($file)) ? $file : null;
    }
}
