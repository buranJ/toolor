import { expect, test } from "@playwright/test";

test.skip(!process.env.ADMIN_PASSWORD, "Requires a local test admin password");

test("admin keeps photo progress and can explicitly skip one failed image", async ({
  page,
}) => {
  let preparedCount = 0;
  let skippedCount = 0;
  let attempts = 0;
  const key = "a".repeat(64);

  await page.route("**/api/admin/catalog", (route) =>
    route.fulfill({
      json: {
        active: null,
        products: [],
        collections: [],
        priorities: { productIds: [], collectionIds: [] },
        categoryTiles: [],
        draft: {
          id: "draft-1",
          createdAt: "2026-11-30T00:00:00.000Z",
          workbook: "assortment.xlsx",
          productCount: 2,
          variantCount: 2,
          imageCount: 3,
          preparedCount,
          skippedCount,
          sample: ["Куртка"],
          preview: [],
        },
      },
    }),
  );
  await page.route("**/api/admin/catalog/prepare", (route) => {
    attempts++;
    if (skippedCount === 0) {
      preparedCount = 1;
      return route.fulfill({
        json: {
          done: false,
          prepared: preparedCount,
          skipped: skippedCount,
          total: 3,
          failed: { key, products: ["Куртка"] },
        },
      });
    }
    preparedCount = 3;
    return route.fulfill({
      json: {
        done: true,
        prepared: preparedCount,
        skipped: skippedCount,
        total: 3,
      },
    });
  });
  await page.route("**/api/admin/catalog/prepare/skip", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ key });
    skippedCount = 1;
    preparedCount = 2;
    await route.fulfill({ json: { ok: true } });
  });

  await page.goto("/admin");
  await page.getByLabel("Пароль").fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Войти" }).click();
  await page.getByRole("button", { name: "Подготовить фотографии" }).click();

  const skip = page.getByRole("button", { name: "Пропустить это фото" });
  await expect(skip).toBeVisible();
  expect(attempts).toBe(3);
  await expect(
    page.getByText("Фото для товара «Куртка»", { exact: false }).first(),
  ).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await skip.click();
  await expect(skip).toBeHidden();
  await page.getByRole("button", { name: "Подготовить фотографии" }).click();
  await expect(
    page.getByRole("button", { name: "Опубликовать каталог" }),
  ).toBeEnabled();
  expect(preparedCount).toBe(3);
  expect(skippedCount).toBe(1);
});

test("admin can confirm publishing a catalog with unprocessed photos", async ({
  page,
}) => {
  let publishCalls = 0;
  await page.route("**/api/admin/catalog", (route) =>
    route.fulfill({
      json: {
        active: null,
        products: [],
        collections: [],
        priorities: { productIds: [], collectionIds: [] },
        categoryTiles: [],
        draft: {
          id: "draft-1",
          createdAt: "2026-11-30T00:00:00.000Z",
          workbook: "assortment.xlsx",
          productCount: 136,
          variantCount: 906,
          imageCount: 833,
          preparedCount: 699,
          skippedCount: 11,
          sample: [],
          preview: [],
        },
      },
    }),
  );
  await page.route("**/api/admin/catalog/publish", (route) => {
    publishCalls++;
    return route.fulfill({
      json: {
        ok: true,
        productCount: 136,
        unpreparedPhotos: 134,
        omittedPhotos: 145,
      },
    });
  });

  await page.goto("/admin");
  await page.getByLabel("Пароль").fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Войти" }).click();
  const publish = page.getByRole("button", { name: "Опубликовать каталог" });
  await expect(publish).toBeEnabled();
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("145 фотографий");
    await dialog.accept();
  });
  await publish.click();
  await expect(
    page.getByText("Каталог опубликован. 145 фотографий", { exact: false }),
  ).toBeVisible();
  expect(publishCalls).toBe(1);
});
