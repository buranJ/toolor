import { expect, test } from "@playwright/test";

test.skip(!process.env.ADMIN_PASSWORD, "Requires a local test admin password");

test("admin cover survives refresh and product deletion requires confirmation", async ({
  page,
}) => {
  let productIds = ["product-one", "product-two"];
  let customCover = false;
  const deleted: string[] = [];
  const catalog = () => ({
    active: { id: "version-one", publishedAt: "2026-12-01T00:00:00.000Z" },
    products: productIds.map((id) => ({
      id,
      name: id === "product-one" ? "Первый товар" : "Второй товар",
      slug: id,
      sku: id,
      image: null,
      price: 100,
      featured: false,
      collectionName: null,
    })),
    collections: [],
    priorities: { productIds, collectionIds: [] },
    categoryTiles: [
      {
        key: "splitMen",
        group: "split",
        label: "Мужчинам",
        image: customCover ? "/media/hero/hero-poster.webp" : null,
        custom: customCover,
      },
    ],
    draft: null,
  });

  await page.route("**/api/admin/catalog", (route) =>
    route.fulfill({ json: catalog() }),
  );
  await page.route("**/api/admin/category-images", async (route) => {
    customCover = route.request().method() === "POST";
    await route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/admin/catalog/products/*", async (route) => {
    const id = route.request().url().split("/").at(-1) ?? "";
    deleted.push(id);
    productIds = productIds.filter((item) => item !== id);
    await route.fulfill({ json: { ok: true } });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  await page.getByLabel("Пароль").fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Войти" }).click();

  const cover = page.getByRole("region", { name: "Обложки главной страницы" });
  await expect(
    cover.getByRole("heading", { name: "Мужчинам", exact: true }),
  ).toBeVisible();
  await cover.getByLabel("Выбрать фото").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4//8/AwAI/AL+X4tPXgAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await cover.getByRole("button", { name: "Сохранить обложку" }).click();
  await expect(cover.getByText("Загружено вручную")).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole("region", { name: "Обложки главной страницы" })
      .getByText("Загружено вручную"),
  ).toBeVisible();

  const deleteButton = page.getByRole("button", {
    name: "Удалить: Первый товар",
  });
  page.once("dialog", (dialog) => dialog.dismiss());
  await deleteButton.click();
  expect(deleted).toEqual([]);
  await expect(deleteButton).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await deleteButton.click();
  await expect(deleteButton).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Удалить: Второй товар" }),
  ).toBeVisible();
  expect(deleted).toEqual(["product-one"]);
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
    overflow: [...document.querySelectorAll("body *")]
      .filter(
        (element) =>
          element.getBoundingClientRect().right >
          document.documentElement.clientWidth + 1,
      )
      .slice(0, 10)
      .map((element) => ({
        tag: element.tagName,
        className: element.className,
        right: element.getBoundingClientRect().right,
      })),
  }));
  expect(
    dimensions.scroll,
    JSON.stringify(dimensions.overflow),
  ).toBeLessThanOrEqual(dimensions.width);
});
