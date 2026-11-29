import { expect, test } from "@playwright/test";

test.skip(!process.env.ADMIN_PASSWORD, "Requires a local test admin password");

test("admin creates a translated review, then edits it", async ({ page }) => {
  await page.route("**/api/admin/catalog", (route) =>
    route.fulfill({
      json: {
        active: null,
        products: [],
        collections: [],
        priorities: { productIds: [], collectionIds: [] },
        categoryTiles: [],
        draft: null,
      },
    }),
  );

  type Translation = {
    name: string;
    city: string;
    context: string;
    quote: string;
  };
  type Review = {
    id: string;
    rating: number;
    published: boolean;
    demo: boolean;
    translations: Record<"ru" | "en" | "ky", Translation>;
  };
  let reviews: Review[] = [];
  let etag: string | null = null;
  await page.route("**/api/admin/reviews", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { reviews, etag } });
      return;
    }
    const body = route.request().postDataJSON() as {
      expectedEtag: string | null;
      mutation: {
        action: "create" | "update";
        id?: string;
        review: Omit<Review, "id">;
      };
    };
    expect(body.expectedEtag).toBe(etag);
    const id = body.mutation.id ?? "review-1";
    if (body.mutation.action === "create") {
      reviews = [{ id, ...body.mutation.review }];
    } else {
      reviews = reviews.map((review) =>
        review.id === id ? { id, ...body.mutation.review } : review,
      );
    }
    etag = `version-${reviews[0].rating}`;
    await route.fulfill({ json: { reviews, etag, selectedId: id } });
  });

  await page.goto("/admin");
  await page.getByLabel("Пароль").fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Войти" }).click();

  const section = page.getByRole("region", { name: "Отзывы на главной" });
  await expect(
    section.getByRole("button", { name: "Добавить отзыв" }),
  ).toBeVisible();
  await section.getByRole("button", { name: "Добавить отзыв" }).click();
  await section.getByRole("checkbox", { name: "Показывать на сайте" }).check();
  const save = section.getByRole("button", { name: "Сохранить отзыв" });
  await expect(save).toBeDisabled();

  for (const language of ["Русский", "English", "Кыргызча"]) {
    await section.getByRole("button", { name: language }).click();
    await section
      .getByRole("textbox", { name: "Имя автора" })
      .fill(`${language} Name`);
    await section.getByRole("textbox", { name: "Город" }).fill("Бишкек");
    await section.getByRole("textbox", { name: "Тема отзыва" }).fill("Куртка");
    await section
      .getByRole("textbox", { name: "Текст отзыва" })
      .fill(`${language} review`);
  }
  await expect(save).toBeEnabled();
  await save.click();
  await expect(
    section.getByText("Отзыв сохранён.", { exact: false }),
  ).toBeVisible();
  expect(reviews[0].translations.en.quote).toBe("English review");
  expect(reviews[0].translations.ky.quote).toBe("Кыргызча review");

  await section.getByRole("combobox", { name: "Оценка" }).selectOption("4");
  await save.click();
  expect(reviews[0].rating).toBe(4);
});
