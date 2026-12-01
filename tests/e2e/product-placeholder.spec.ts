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
