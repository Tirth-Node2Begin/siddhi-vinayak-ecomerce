SET time_zone = '+00:00';

CREATE TABLE `users` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `type` ENUM('CUSTOMER', 'RETAILER') NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `mobile` VARCHAR(13) NULL,
    `mobileVerifiedAt` DATETIME(6) NULL,
    `email` VARCHAR(254) NOT NULL,
    `emailVerifiedAt` DATETIME(6) NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `passwordChangedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `status` ENUM('ACTIVE', 'DISABLED') NOT NULL DEFAULT 'ACTIVE',
    `failedLoginCount` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(6) NULL,
    `lastLoginAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `users_mobile_key`(`mobile`),
    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_type_createdAt_idx`(`type`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `retailer_profiles` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `businessName` VARCHAR(160) NOT NULL,
    `businessType` ENUM('RETAIL_SHOP', 'ELECTRICAL_CONTRACTOR', 'PANEL_BUILDER', 'OTHER') NOT NULL,
    `gstin` CHAR(15) COLLATE utf8mb4_bin NOT NULL,
    `pan` CHAR(10) COLLATE utf8mb4_bin NOT NULL,
    `addressLine1` VARCHAR(160) NOT NULL,
    `addressLine2` VARCHAR(160) NULL,
    `city` VARCHAR(80) NOT NULL,
    `stateCode` CHAR(2) NOT NULL,
    `pincode` CHAR(6) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'PENDING',
    `rejectionReason` VARCHAR(500) NULL,
    `submittedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `submissionCount` INTEGER NOT NULL DEFAULT 1,
    `reviewedAt` DATETIME(6) NULL,
    `reviewedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `retailer_profiles_userId_key`(`userId`),
    UNIQUE INDEX `retailer_profiles_gstin_key`(`gstin`),
    INDEX `retailer_profiles_status_submittedAt_idx`(`status`, `submittedAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `retailer_documents` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `retailerProfileId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `kind` ENUM('GST_CERTIFICATE', 'PAN_CARD', 'SHOP_PHOTO', 'UDYAM_OR_LICENCE') NOT NULL,
    `uploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `supersededAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `retailer_documents_uploadId_key`(`uploadId`),
    INDEX `retailer_documents_retailerProfileId_kind_idx`(`retailerProfileId`, `kind`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `retailer_review_events` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `retailerProfileId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `fromStatus` ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NULL,
    `toStatus` ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL,
    `reason` VARCHAR(500) NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `retailer_review_events_retailerProfileId_createdAt_idx`(`retailerProfileId`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `addresses` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `label` VARCHAR(40) NULL,
    `contactName` VARCHAR(120) NOT NULL,
    `mobile` VARCHAR(13) NOT NULL,
    `line1` VARCHAR(160) NOT NULL,
    `line2` VARCHAR(160) NULL,
    `landmark` VARCHAR(120) NULL,
    `city` VARCHAR(80) NOT NULL,
    `stateCode` CHAR(2) NOT NULL,
    `pincode` CHAR(6) NOT NULL,
    `isDefault` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    INDEX `addresses_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `user_sessions` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `scope` ENUM('FULL', 'RETAILER_APPLICATION') NOT NULL DEFAULT 'FULL',
    `tokenHash` CHAR(64) NOT NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `lastSeenAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `expiresAt` DATETIME(6) NOT NULL,
    `revokedAt` DATETIME(6) NULL,
    `ip` VARCHAR(45) NULL,
    `userAgent` VARCHAR(300) NULL,

    UNIQUE INDEX `user_sessions_tokenHash_key`(`tokenHash`),
    INDEX `user_sessions_userId_revokedAt_idx`(`userId`, `revokedAt`),
    INDEX `user_sessions_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `otp_challenges` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `mobile` VARCHAR(13) NOT NULL,
    `purpose` ENUM('SIGNUP', 'PASSWORD_RESET') NOT NULL,
    `codeHash` CHAR(64) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(6) NOT NULL,
    `verifiedAt` DATETIME(6) NULL,
    `verificationTokenHash` CHAR(64) NULL,
    `tokenExpiresAt` DATETIME(6) NULL,
    `tokenUsedAt` DATETIME(6) NULL,
    `ip` VARCHAR(45) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `otp_challenges_verificationTokenHash_key`(`verificationTokenHash`),
    INDEX `otp_challenges_mobile_purpose_createdAt_idx`(`mobile`, `purpose`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `uploads` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `purpose` ENUM('RETAILER_DOCUMENT', 'PRODUCT_IMAGE', 'PRODUCT_DATASHEET', 'CATEGORY_IMAGE', 'BRAND_LOGO', 'PURCHASE_INVOICE', 'DELIVERY_PROOF', 'INVOICE_PDF', 'COMPANY_LOGO') NOT NULL,
    `status` ENUM('TEMP', 'ATTACHED', 'DELETED') NOT NULL DEFAULT 'TEMP',
    `isPrivate` BOOLEAN NOT NULL,
    `storageKey` VARCHAR(300) NOT NULL,
    `originalName` VARCHAR(200) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `uploadedByStaffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `uploadedByUserId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `otpChallengeId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `expiresAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `uploads_storageKey_key`(`storageKey`),
    INDEX `uploads_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `categories` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `parentId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `description` VARCHAR(500) NULL,
    `imageUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `categories_slug_key`(`slug`),
    UNIQUE INDEX `categories_imageUploadId_key`(`imageUploadId`),
    INDEX `categories_parentId_sortOrder_idx`(`parentId`, `sortOrder`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `brands` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `logoUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `brands_name_key`(`name`),
    UNIQUE INDEX `brands_slug_key`(`slug`),
    UNIQUE INDEX `brands_logoUploadId_key`(`logoUploadId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `products` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `slug` VARCHAR(220) NOT NULL,
    `brandId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `categoryId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `modelNumber` VARCHAR(80) NULL,
    `shortDescription` VARCHAR(300) NULL,
    `description` TEXT NULL,
    `hsnCode` VARCHAR(8) NOT NULL,
    `gstRateBp` INTEGER NOT NULL,
    `unit` ENUM('PIECE', 'METRE', 'COIL', 'SET') NOT NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `publishedAt` DATETIME(6) NULL,
    `archivedAt` DATETIME(6) NULL,
    `datasheetUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `searchText` TEXT NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updatedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `products_slug_key`(`slug`),
    UNIQUE INDEX `products_datasheetUploadId_key`(`datasheetUploadId`),
    INDEX `products_categoryId_isPublished_idx`(`categoryId`, `isPublished`),
    INDEX `products_brandId_isPublished_idx`(`brandId`, `isPublished`),
    INDEX `products_isFeatured_isPublished_idx`(`isFeatured`, `isPublished`),
    FULLTEXT INDEX `products_searchText_idx`(`searchText`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_images` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `productId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `uploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `alt` VARCHAR(200) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `product_images_uploadId_key`(`uploadId`),
    INDEX `product_images_productId_sortOrder_idx`(`productId`, `sortOrder`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_specs` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `productId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `value` VARCHAR(200) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `product_specs_productId_sortOrder_idx`(`productId`, `sortOrder`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_variants` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `productId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `sku` VARCHAR(40) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `options` JSON NOT NULL,
    `mrpPaise` INTEGER NULL,
    `customerPricePaise` INTEGER NULL,
    `retailerPricePaise` INTEGER NULL,
    `costPricePaise` INTEGER NULL,
    `stockOnHand` INTEGER NOT NULL DEFAULT 0,
    `lowStockLevel` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `product_variants_sku_key`(`sku`),
    INDEX `product_variants_productId_sortOrder_idx`(`productId`, `sortOrder`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `slug_redirects` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `entity` ENUM('PRODUCT', 'CATEGORY', 'BRAND') NOT NULL,
    `oldSlug` VARCHAR(220) NOT NULL,
    `entityId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `slug_redirects_entity_oldSlug_key`(`entity`, `oldSlug`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `carts` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `carts_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `cart_items` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `cartId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `quantity` INTEGER NOT NULL,
    `seenUnitPricePaise` INTEGER NULL,
    `addedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `cart_items_cartId_variantId_key`(`cartId`, `variantId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `orders` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderNumber` VARCHAR(20) NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `buyerType` ENUM('CUSTOMER', 'RETAILER') NOT NULL,
    `status` ENUM('AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NOT NULL,
    `paymentMethod` ENUM('ONLINE', 'COD') NOT NULL,
    `paymentStatus` ENUM('UNPAID', 'PAID', 'REFUND_PENDING', 'REFUNDED') NOT NULL DEFAULT 'UNPAID',
    `paymentDueBy` DATETIME(6) NULL,
    `subtotalPaise` INTEGER NOT NULL,
    `deliveryChargePaise` INTEGER NOT NULL DEFAULT 0,
    `deliveryGstRateBp` INTEGER NOT NULL DEFAULT 0,
    `cgstPaise` INTEGER NOT NULL DEFAULT 0,
    `sgstPaise` INTEGER NOT NULL DEFAULT 0,
    `igstPaise` INTEGER NOT NULL DEFAULT 0,
    `roundOffPaise` INTEGER NOT NULL DEFAULT 0,
    `totalPaise` INTEGER NOT NULL,
    `taxType` ENUM('INTRA_STATE', 'INTER_STATE') NOT NULL,
    `placeOfSupplyStateCode` CHAR(2) NOT NULL,
    `shipName` VARCHAR(120) NOT NULL,
    `shipMobile` VARCHAR(13) NOT NULL,
    `shipLine1` VARCHAR(160) NOT NULL,
    `shipLine2` VARCHAR(160) NULL,
    `shipLandmark` VARCHAR(120) NULL,
    `shipCity` VARCHAR(80) NOT NULL,
    `shipStateCode` CHAR(2) NOT NULL,
    `shipPincode` CHAR(6) NOT NULL,
    `invoiceGstin` CHAR(15) NULL,
    `invoiceBusinessName` VARCHAR(160) NULL,
    `customerNote` VARCHAR(500) NULL,
    `placedAt` DATETIME(6) NULL,
    `confirmedAt` DATETIME(6) NULL,
    `packedAt` DATETIME(6) NULL,
    `dispatchedAt` DATETIME(6) NULL,
    `outForDeliveryAt` DATETIME(6) NULL,
    `deliveredAt` DATETIME(6) NULL,
    `cancelledAt` DATETIME(6) NULL,
    `cancelledBy` ENUM('USER', 'STAFF', 'SYSTEM') NULL,
    `cancelReason` VARCHAR(300) NULL,
    `deliveryMethod` ENUM('OWN_VEHICLE', 'COURIER', 'TRANSPORT') NULL,
    `carrierName` VARCHAR(80) NULL,
    `trackingNumber` VARCHAR(60) NULL,
    `vehicleNumber` VARCHAR(20) NULL,
    `ewayBillNumber` CHAR(12) NULL,
    `expectedDeliveryDate` DATE NULL,
    `receiverName` VARCHAR(120) NULL,
    `deliveryProofUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `orders_orderNumber_key`(`orderNumber`),
    UNIQUE INDEX `orders_deliveryProofUploadId_key`(`deliveryProofUploadId`),
    INDEX `orders_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `orders_createdAt_idx`(`createdAt`),
    INDEX `orders_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `orders_paymentStatus_createdAt_idx`(`paymentStatus`, `createdAt`),
    INDEX `orders_status_paymentDueBy_idx`(`status`, `paymentDueBy`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_items` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `productName` VARCHAR(200) NOT NULL,
    `variantLabel` VARCHAR(120) NOT NULL,
    `sku` VARCHAR(40) NOT NULL,
    `hsnCode` VARCHAR(8) NOT NULL,
    `unit` ENUM('PIECE', 'METRE', 'COIL', 'SET') NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unitPricePaise` INTEGER NOT NULL,
    `gstRateBp` INTEGER NOT NULL,
    `taxablePaise` INTEGER NOT NULL,
    `cgstPaise` INTEGER NOT NULL DEFAULT 0,
    `sgstPaise` INTEGER NOT NULL DEFAULT 0,
    `igstPaise` INTEGER NOT NULL DEFAULT 0,
    `totalPaise` INTEGER NOT NULL,
    `returnedQuantity` INTEGER NOT NULL DEFAULT 0,

    INDEX `order_items_orderId_idx`(`orderId`),
    INDEX `order_items_variantId_idx`(`variantId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_events` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `fromStatus` ENUM('AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NULL,
    `toStatus` ENUM('AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NULL,
    `kind` VARCHAR(30) NOT NULL,
    `note` VARCHAR(500) NULL,
    `data` JSON NULL,
    `visibleToBuyer` BOOLEAN NOT NULL DEFAULT true,
    `actorType` ENUM('USER', 'STAFF', 'SYSTEM') NOT NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `order_events_orderId_createdAt_idx`(`orderId`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payments` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `provider` ENUM('RAZORPAY', 'MANUAL') NOT NULL,
    `providerOrderId` VARCHAR(40) NULL,
    `providerPaymentId` VARCHAR(40) NULL,
    `amountPaise` INTEGER NOT NULL,
    `status` ENUM('CREATED', 'CAPTURED', 'FAILED') NOT NULL,
    `method` VARCHAR(20) NULL,
    `failureReason` VARCHAR(300) NULL,
    `capturedAt` DATETIME(6) NULL,
    `recordedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `reference` VARCHAR(80) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    INDEX `payments_providerOrderId_idx`(`providerOrderId`),
    UNIQUE INDEX `payments_providerPaymentId_key`(`providerPaymentId`),
    INDEX `payments_orderId_idx`(`orderId`),
    INDEX `payments_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `refunds` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `paymentId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `amountPaise` INTEGER NOT NULL,
    `gatewayRefundId` VARCHAR(40) NULL,
    `note` VARCHAR(300) NULL,
    `recordedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `refunds_gatewayRefundId_key`(`gatewayRefundId`),
    INDEX `refunds_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payment_webhook_events` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `provider` ENUM('RAZORPAY', 'MANUAL') NOT NULL,
    `eventId` VARCHAR(80) NOT NULL,
    `eventType` VARCHAR(60) NOT NULL,
    `payload` JSON NOT NULL,
    `receivedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `processedAt` DATETIME(6) NULL,
    `error` VARCHAR(500) NULL,

    UNIQUE INDEX `payment_webhook_events_eventId_key`(`eventId`),
    INDEX `payment_webhook_events_processedAt_idx`(`processedAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `invoices` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `invoiceNumber` VARCHAR(16) NOT NULL,
    `financialYear` CHAR(7) NOT NULL,
    `sequence` INTEGER NOT NULL,
    `invoiceDate` DATE NOT NULL,
    `companySnapshot` JSON NOT NULL,
    `pdfUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `invoices_orderId_key`(`orderId`),
    UNIQUE INDEX `invoices_invoiceNumber_key`(`invoiceNumber`),
    UNIQUE INDEX `invoices_pdfUploadId_key`(`pdfUploadId`),
    UNIQUE INDEX `invoices_financialYear_sequence_key`(`financialYear`, `sequence`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `document_sequences` (
    `key` VARCHAR(40) NOT NULL,
    `nextValue` INTEGER NOT NULL DEFAULT 1,
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `stock_movements` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `type` ENUM('PURCHASE_RECEIVED', 'ORDER_PLACED', 'ORDER_CANCELLED', 'RETURN', 'ADJUSTMENT') NOT NULL,
    `quantityChange` INTEGER NOT NULL,
    `stockAfter` INTEGER NOT NULL,
    `adjustmentReason` ENUM('DAMAGED', 'COUNT_CORRECTION', 'SAMPLE', 'OTHER') NULL,
    `note` VARCHAR(300) NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `purchaseId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `stock_movements_variantId_createdAt_idx`(`variantId`, `createdAt`),
    INDEX `stock_movements_orderId_idx`(`orderId`),
    INDEX `stock_movements_purchaseId_idx`(`purchaseId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `vendors` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `contactPerson` VARCHAR(120) NULL,
    `mobile` VARCHAR(13) NULL,
    `email` VARCHAR(254) NULL,
    `gstin` CHAR(15) NULL,
    `addressLine1` VARCHAR(160) NULL,
    `city` VARCHAR(80) NULL,
    `stateCode` CHAR(2) NULL,
    `pincode` CHAR(6) NULL,
    `notes` VARCHAR(500) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `vendors_gstin_key`(`gstin`),
    INDEX `vendors_name_idx`(`name`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `purchases` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `purchaseNumber` VARCHAR(20) NOT NULL,
    `vendorId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `vendorInvoiceNumber` VARCHAR(40) NOT NULL,
    `vendorInvoiceDate` DATE NOT NULL,
    `status` ENUM('DRAFT', 'RECEIVED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `subtotalPaise` INTEGER NOT NULL DEFAULT 0,
    `taxPaise` INTEGER NOT NULL DEFAULT 0,
    `totalPaise` INTEGER NOT NULL DEFAULT 0,
    `invoiceUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `notes` VARCHAR(500) NULL,
    `createdById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `receivedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `receivedAt` DATETIME(6) NULL,
    `cancelledAt` DATETIME(6) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `purchases_purchaseNumber_key`(`purchaseNumber`),
    UNIQUE INDEX `purchases_invoiceUploadId_key`(`invoiceUploadId`),
    INDEX `purchases_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `purchases_vendorId_createdAt_idx`(`vendorId`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `purchase_items` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `purchaseId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `quantity` INTEGER NOT NULL,
    `costPricePaise` INTEGER NOT NULL,
    `gstRateBp` INTEGER NOT NULL,
    `taxablePaise` INTEGER NOT NULL,
    `taxPaise` INTEGER NOT NULL,
    `totalPaise` INTEGER NOT NULL,

    INDEX `purchase_items_purchaseId_idx`(`purchaseId`),
    INDEX `purchase_items_variantId_idx`(`variantId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `staff` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `mobile` VARCHAR(13) NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `mustChangePassword` BOOLEAN NOT NULL DEFAULT true,
    `roleId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `status` ENUM('ACTIVE', 'DEACTIVATED') NOT NULL DEFAULT 'ACTIVE',
    `failedLoginCount` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(6) NULL,
    `lastLoginAt` DATETIME(6) NULL,
    `deactivatedAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `staff_email_key`(`email`),
    INDEX `staff_roleId_idx`(`roleId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `staff_sessions` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `lastSeenAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `expiresAt` DATETIME(6) NOT NULL,
    `revokedAt` DATETIME(6) NULL,
    `ip` VARCHAR(45) NULL,
    `userAgent` VARCHAR(300) NULL,

    UNIQUE INDEX `staff_sessions_tokenHash_key`(`tokenHash`),
    INDEX `staff_sessions_staffId_revokedAt_idx`(`staffId`, `revokedAt`),
    INDEX `staff_sessions_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `roles` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `description` VARCHAR(200) NULL,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `roles_name_key`(`name`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `permissions` (
    `key` VARCHAR(60) NOT NULL,
    `module` VARCHAR(40) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `description` VARCHAR(200) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `role_permissions` (
    `roleId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `permissionKey` VARCHAR(60) NOT NULL,

    PRIMARY KEY (`roleId`, `permissionKey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `audit_logs` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `actorType` ENUM('USER', 'STAFF', 'SYSTEM') NOT NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `action` VARCHAR(60) NOT NULL,
    `entityType` VARCHAR(40) NOT NULL,
    `entityId` VARCHAR(40) NOT NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `userAgent` VARCHAR(300) NULL,
    `requestId` VARCHAR(40) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `audit_logs_entityType_entityId_createdAt_idx`(`entityType`, `entityId`, `createdAt`),
    INDEX `audit_logs_staffId_createdAt_idx`(`staffId`, `createdAt`),
    INDEX `audit_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `notifications` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `channel` ENUM('EMAIL', 'SMS', 'WHATSAPP') NOT NULL,
    `template` VARCHAR(60) NOT NULL,
    `to` VARCHAR(254) NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `payload` JSON NOT NULL,
    `status` ENUM('QUEUED', 'SENT', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` VARCHAR(500) NULL,
    `sendAfter` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `sentAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `notifications_status_sendAfter_idx`(`status`, `sendAfter`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `idempotency_keys` (
    `scope` VARCHAR(120) NOT NULL,
    `key` VARCHAR(80) NOT NULL,
    `requestHash` CHAR(64) NOT NULL,
    `responseStatus` INTEGER NULL,
    `responseBody` JSON NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `expiresAt` DATETIME(6) NOT NULL,

    INDEX `idempotency_keys_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`scope`, `key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `settings` (
    `key` VARCHAR(60) NOT NULL,
    `value` JSON NOT NULL,
    `updatedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `rate_limits` (
    `key` VARCHAR(200) NOT NULL,
    `points` INTEGER NOT NULL,
    `expiresAt` DATETIME(6) NOT NULL,

    INDEX `rate_limits_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `retailer_profiles` ADD CONSTRAINT `retailer_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_profiles` ADD CONSTRAINT `retailer_profiles_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_documents` ADD CONSTRAINT `retailer_documents_retailerProfileId_fkey` FOREIGN KEY (`retailerProfileId`) REFERENCES `retailer_profiles`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_documents` ADD CONSTRAINT `retailer_documents_uploadId_fkey` FOREIGN KEY (`uploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_review_events` ADD CONSTRAINT `retailer_review_events_retailerProfileId_fkey` FOREIGN KEY (`retailerProfileId`) REFERENCES `retailer_profiles`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_review_events` ADD CONSTRAINT `retailer_review_events_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `addresses` ADD CONSTRAINT `addresses_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `user_sessions` ADD CONSTRAINT `user_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE;
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_uploadedByStaffId_fkey` FOREIGN KEY (`uploadedByStaffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_uploadedByUserId_fkey` FOREIGN KEY (`uploadedByUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_otpChallengeId_fkey` FOREIGN KEY (`otpChallengeId`) REFERENCES `otp_challenges`(`id`) ON DELETE SET NULL;
ALTER TABLE `categories` ADD CONSTRAINT `categories_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `categories`(`id`) ON DELETE RESTRICT;
ALTER TABLE `categories` ADD CONSTRAINT `categories_imageUploadId_fkey` FOREIGN KEY (`imageUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `brands` ADD CONSTRAINT `brands_logoUploadId_fkey` FOREIGN KEY (`logoUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `products` ADD CONSTRAINT `products_brandId_fkey` FOREIGN KEY (`brandId`) REFERENCES `brands`(`id`) ON DELETE RESTRICT;
ALTER TABLE `products` ADD CONSTRAINT `products_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE RESTRICT;
ALTER TABLE `products` ADD CONSTRAINT `products_datasheetUploadId_fkey` FOREIGN KEY (`datasheetUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `products` ADD CONSTRAINT `products_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `product_images` ADD CONSTRAINT `product_images_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE;
ALTER TABLE `product_images` ADD CONSTRAINT `product_images_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE SET NULL;
ALTER TABLE `product_images` ADD CONSTRAINT `product_images_uploadId_fkey` FOREIGN KEY (`uploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `product_specs` ADD CONSTRAINT `product_specs_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE;
ALTER TABLE `product_variants` ADD CONSTRAINT `product_variants_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE RESTRICT;
ALTER TABLE `carts` ADD CONSTRAINT `carts_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE;
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_cartId_fkey` FOREIGN KEY (`cartId`) REFERENCES `carts`(`id`) ON DELETE CASCADE;
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE CASCADE;
ALTER TABLE `orders` ADD CONSTRAINT `orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `orders` ADD CONSTRAINT `orders_deliveryProofUploadId_fkey` FOREIGN KEY (`deliveryProofUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_events` ADD CONSTRAINT `order_events_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_events` ADD CONSTRAINT `order_events_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_events` ADD CONSTRAINT `order_events_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `payments` ADD CONSTRAINT `payments_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `payments` ADD CONSTRAINT `payments_recordedById_fkey` FOREIGN KEY (`recordedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE RESTRICT;
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_recordedById_fkey` FOREIGN KEY (`recordedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_pdfUploadId_fkey` FOREIGN KEY (`pdfUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `purchases`(`id`) ON DELETE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_vendorId_fkey` FOREIGN KEY (`vendorId`) REFERENCES `vendors`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_invoiceUploadId_fkey` FOREIGN KEY (`invoiceUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_receivedById_fkey` FOREIGN KEY (`receivedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `purchases`(`id`) ON DELETE CASCADE;
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT;
ALTER TABLE `staff` ADD CONSTRAINT `staff_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE RESTRICT;
ALTER TABLE `staff_sessions` ADD CONSTRAINT `staff_sessions_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE CASCADE;
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE CASCADE;
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permissionKey_fkey` FOREIGN KEY (`permissionKey`) REFERENCES `permissions`(`key`) ON DELETE CASCADE;
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `settings` ADD CONSTRAINT `settings_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
