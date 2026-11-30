-- AlterTable
ALTER TABLE `Journey` ADD COLUMN `etaSource` VARCHAR(16) NULL,
    ADD COLUMN `leaveBufferMin` INTEGER NOT NULL DEFAULT 10,
    ADD COLUMN `leaveReminderSentAt` DATETIME(3) NULL,
    ADD COLUMN `ownerTravelSeconds` INTEGER NULL,
    ADD COLUMN `ownerTravelSource` VARCHAR(16) NULL,
    ADD COLUMN `routeCheckedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `Checkpoint` (
    `id` VARCHAR(32) NOT NULL,
    `journeyId` VARCHAR(32) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `lat` DOUBLE NOT NULL,
    `lng` DOUBLE NOT NULL,
    `radiusM` INTEGER NOT NULL DEFAULT 1500,
    `reachedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Checkpoint_journeyId_idx`(`journeyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Checkpoint` ADD CONSTRAINT `Checkpoint_journeyId_fkey` FOREIGN KEY (`journeyId`) REFERENCES `Journey`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

