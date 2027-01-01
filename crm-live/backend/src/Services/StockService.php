<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/**
 * The only place that changes product_variants.stockOnHand (backend.md §7.9). Every change adds its movement in the same
 * transaction, and leaves the variant's version alone, so it never disturbs someone who is editing the product.
 */
final class StockService
{
    /** Below the limit of the column */
    private const MAX_STOCK = 2_000_000_000;

    public function __construct(private readonly Db $db, private readonly AuditService $audit)
    {
    }

    /**
     * @param array{variantId: string, quantityChange: int, reason: string, note: ?string} $body
     * @return array{variantId: string, stockAfter: int}
     */
    public function adjust(StaffActor $actor, Context $ctx, array $body): array
    {
        $actor->assertCan('stock.adjust');

        return $this->db->transaction(function () use ($actor, $ctx, $body): array {
            $variantId = $body['variantId'];
            $change = $body['quantityChange'];
            $before = $this->lock($variantId)['stockOnHand'];
            $after = $before + $change;
            if ($after < 0) {
                $message = "Only $before on hand.";
                throw new AppError('OUT_OF_STOCK', $message, [
                    'fields' => ['quantityChange' => $message],
                    'items' => [['variantId' => $variantId, 'available' => $before]],
                ]);
            }
            if ($after > self::MAX_STOCK) {
                $message = 'This is more than the stock can hold.';
                throw new AppError('CONFLICT', $message, ['fields' => ['quantityChange' => $message]]);
            }
            $this->db->run('UPDATE product_variants SET stockOnHand = ? WHERE id = ?', [$after, $variantId]);
            $this->addMovement($actor, $variantId, $change, $after, [
                'type' => 'ADJUSTMENT', 'adjustmentReason' => $body['reason'], 'note' => $body['note'],
            ]);
            $this->audit->write($actor, $ctx, 'stock.adjusted', 'product_variant', $variantId, ['stockOnHand' => $before], [
                'stockOnHand' => $after, 'quantityChange' => $change, 'reason' => $body['reason'], 'note' => $body['note'],
            ]);

            return ['variantId' => $variantId, 'stockAfter' => $after];
        });
    }

    /**
     * Adds what a purchase brought and saves its cost as the latest one. PurchaseService calls it once, inside the
     * transaction that marks the purchase as received, and writes the audit row.
     *
     * @param list<array{variantId: string, quantity: int, costPricePaise: int, ...}> $lines each variant once
     */
    public function receive(StaffActor $actor, string $purchaseId, array $lines): void
    {
        $actor->assertCan('purchases.manage');
        if (!$this->db->inTransaction()) {
            throw new \LogicException('Stock must be received in the transaction that receives the purchase.');
        }
        // everyone locks variants in this order, so two receipts can't wait for each other
        usort($lines, fn (array $a, array $b) => strcmp($a['variantId'], $b['variantId']));
        foreach ($lines as $line) {
            $variant = $this->lock($line['variantId']);
            $after = $variant['stockOnHand'] + $line['quantity'];
            if ($after > self::MAX_STOCK) {
                throw new AppError('CONFLICT', "{$variant['sku']}: this is more than the stock can hold.");
            }
            $this->db->run(
                'UPDATE product_variants SET stockOnHand = ?, costPricePaise = ? WHERE id = ?',
                [$after, $line['costPricePaise'], $line['variantId']],
            );
            $this->addMovement($actor, $line['variantId'], $line['quantity'], $after, ['type' => 'PURCHASE_RECEIVED', 'purchaseId' => $purchaseId]);
        }
    }

    /** @return array{sku: string, stockOnHand: int} nobody else can change this stock until the transaction ends */
    private function lock(string $variantId): array
    {
        return $this->db->one('SELECT sku, stockOnHand FROM product_variants WHERE id = ? FOR UPDATE', [$variantId]) ?? throw AppError::notFound();
    }

    /**
     * Call it after lock(): the time and ID are then in the order of the balances.
     *
     * @param array<string, mixed> $source
     */
    private function addMovement(StaffActor $actor, string $variantId, int $change, int $after, array $source): void
    {
        $this->db->insert('stock_movements', $source + [
            'id' => Uuid::v7(), 'variantId' => $variantId, 'quantityChange' => $change, 'stockAfter' => $after,
            'staffId' => $actor->id, 'createdAt' => Clock::now(),
        ]);
    }
}
