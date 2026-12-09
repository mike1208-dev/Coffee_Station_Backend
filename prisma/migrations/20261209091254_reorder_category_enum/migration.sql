-- Reorder the Category values to match the tabs on the Menu page,
-- so ORDER BY category sorts the menu correctly.
-- Prisma does not detect a new order of enum values, so this is written by hand.
-- PostgreSQL cannot reorder enum values in place, so we create a new type.
ALTER TYPE "Category" RENAME TO "Category_old";

CREATE TYPE "Category" AS ENUM ('Coffee', 'Tea', 'Breakfast', 'Desserts', 'Combos');

ALTER TABLE "Product"
  ALTER COLUMN "category" TYPE "Category"
  USING ("category"::text::"Category");

DROP TYPE "Category_old";
