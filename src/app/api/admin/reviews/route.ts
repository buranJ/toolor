import { NextRequest } from "next/server";

import { adminGate, privateJson } from "@/features/admin/http";
import {
  applyReviewMutation,
  getReviewState,
  ReviewLimitError,
  ReviewNotFoundError,
  reviewMutationSchema,
  saveReviewState,
} from "@/features/admin/reviews-store";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const denied = adminGate(request);
  if (denied) return denied;
  try {
    return privateJson(await getReviewState());
  } catch {
    return privateJson({ error: "Не удалось загрузить отзывы" }, 503);
  }
}

export async function POST(request: NextRequest) {
  const denied = adminGate(request, true);
  if (denied) return denied;
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return privateJson({ error: "Ожидались данные JSON" }, 415);
  const body = await request.text();
  if (body.length > 100_000)
    return privateJson({ error: "Данные отзыва слишком большие" }, 413);
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return privateJson({ error: "Данные отзыва некорректны" }, 400);
  }
  const parsed = reviewMutationSchema.safeParse(raw);
  if (!parsed.success)
    return privateJson(
      { error: parsed.error.issues[0]?.message ?? "Проверьте поля отзыва" },
      400,
    );

  try {
    const current = await getReviewState();
    if (current.etag !== parsed.data.expectedEtag)
      return privateJson(
        { error: "Отзывы изменились. Обновите страницу." },
        409,
      );
    const next = applyReviewMutation(current.reviews, parsed.data.mutation);
    if (!(await saveReviewState(next.reviews, current.etag)))
      return privateJson(
        { error: "Отзывы изменились. Обновите страницу." },
        409,
      );
    return privateJson({
      ...(await getReviewState()),
      selectedId: next.selectedId,
    });
  } catch (error: unknown) {
    if (error instanceof ReviewNotFoundError)
      return privateJson({ error: error.message }, 404);
    if (error instanceof ReviewLimitError)
      return privateJson({ error: error.message }, 400);
    return privateJson({ error: "Не удалось сохранить отзывы" }, 503);
  }
}
