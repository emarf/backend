-- RenameIndex
ALTER INDEX "orders_created_at_idx" RENAME TO "orders_pending_created_at_idx";

-- CreateIndex
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");
