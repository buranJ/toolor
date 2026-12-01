import { expect, test } from "@playwright/test";

test("product without source photos shows the branded placeholder", async ({
  page,
}, testInfo) => {
  await page.goto("/ru/product/toolor-tw-305-1");
  const placeholder = page.getByRole("img", { name: "Фото скоро появятся" });
  await expect(placeholder).toBeVisible();
  expect(
    await placeholder.evaluate(
      (element) => getComputedStyle(element).backgroundImage,
    ),
  ).toContain("product-photo-pending.webp");
  await expect(page.locator(".brand-preloader")).toBeHidden();
  await page.screenshot({
    path: testInfo.outputPath("product-placeholder.png"),
  });
});

test("catalog card placeholder fills the entire photo area", async ({
  page,
}, testInfo) => {
  await page.goto("/ru/search?q=Ветровка-полузамок");
  const placeholder = page.getByRole("img", { name: "Фото скоро появится" });
  await expect(placeholder).toBeVisible();
  const dimensions = await placeholder.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const parent = element.parentElement?.getBoundingClientRect();
    return {
      position: getComputedStyle(element).position,
      height: box.height,
      parentHeight: parent?.height ?? 0,
    };
  });
  expect(dimensions.position).toBe("absolute");
  expect(dimensions.height).toBeGreaterThan(dimensions.parentHeight * 0.95);
  await expect(page.locator(".brand-preloader")).toBeHidden();
  await page.screenshot({
    path: testInfo.outputPath("catalog-placeholder.png"),
  });
});
