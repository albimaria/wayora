-- AlterTable
ALTER TABLE `Journey` ADD COLUMN `originLabel` VARCHAR(120) NULL,
    ADD COLUMN `originLat` DOUBLE NULL,
    ADD COLUMN `originLng` DOUBLE NULL,
    MODIFY `travellerName` VARCHAR(100) NULL;

-- CreateTable
CREATE TABLE `PushSubscription` (
    `id` VARCHAR(32) NOT NULL,
    `userId` VARCHAR(32) NULL,
    `journeyId` VARCHAR(32) NULL,
    `endpoint` TEXT NOT NULL,
    `endpointHash` CHAR(64) NOT NULL,
    `p256dh` VARCHAR(255) NOT NULL,
    `auth` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSuccessAt` DATETIME(3) NULL,

    UNIQUE INDEX `PushSubscription_endpointHash_key`(`endpointHash`),
    INDEX `PushSubscription_userId_idx`(`userId`),
    INDEX `PushSubscription_journeyId_idx`(`journeyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LocationRequest` (
    `id` VARCHAR(32) NOT NULL,
    `journeyId` VARCHAR(32) NOT NULL,
    `channel` ENUM('PUSH', 'WHATSAPP') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `fulfilledAt` DATETIME(3) NULL,

    INDEX `LocationRequest_journeyId_createdAt_idx`(`journeyId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `PushSubscription` ADD CONSTRAINT `PushSubscription_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PushSubscription` ADD CONSTRAINT `PushSubscription_journeyId_fkey` FOREIGN KEY (`journeyId`) REFERENCES `Journey`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LocationRequest` ADD CONSTRAINT `LocationRequest_journeyId_fkey` FOREIGN KEY (`journeyId`) REFERENCES `Journey`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

