"use client";

import { useEffect, useState } from "react";

import type { ReviewContent, ReviewRecord } from "@/data/reviews";
import type {
  ReviewInput,
  ReviewMutation,
} from "@/features/admin/reviews-store";
import type { Dictionary, Locale } from "@/i18n";

type Copy = Dictionary["admin"];
type ReviewState = { reviews: ReviewRecord[]; etag: string | null };
const locales = ["ru", "en", "ky"] as const;

function blankCopy(): ReviewContent {
  return { name: "", city: "", context: "", quote: "" };
}

function blankReview(): ReviewInput {
  return {
    rating: 5,
    published: false,
    demo: false,
    translations: { ru: blankCopy(), en: blankCopy(), ky: blankCopy() },
  };
}

function editable(review: ReviewRecord): ReviewInput {
  return {
    rating: review.rating,
    published: review.published,
    demo: review.demo,
    translations: {
      ru: { ...review.translations.ru },
      en: { ...review.translations.en },
      ky: { ...review.translations.ky },
    },
  };
}

async function readResponse<T>(response: Response): Promise<T> {
  const value: unknown = await response.json();
  if (!response.ok) {
    const error =
      value &&
      typeof value === "object" &&
      "error" in value &&
      typeof value.error === "string"
        ? value.error
        : "Request failed";
    throw new Error(error);
  }
  return value as T;
}

export function AdminReviews({ copy: d }: { copy: Copy }) {
  const [state, setState] = useState<ReviewState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ReviewInput | null>(null);
  const [locale, setLocale] = useState<Locale>("ru");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    void fetch("/api/admin/reviews", { cache: "no-store" })
      .then((response) => readResponse<ReviewState>(response))
      .then(setState)
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : d.requestFailed),
      );
  }, [d.requestFailed]);

  function select(review: ReviewRecord) {
    setEditingId(review.id);
    setDraft(editable(review));
    setLocale("ru");
    setError("");
    setMessage("");
  }

  function setCopy(field: keyof ReviewContent, value: string) {
    setDraft((current) =>
      current
        ? {
            ...current,
            translations: {
              ...current.translations,
              [locale]: { ...current.translations[locale], [field]: value },
            },
          }
        : null,
    );
  }

  async function mutate(mutation: ReviewMutation, success: string) {
    if (!state) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const next = await readResponse<
        ReviewState & { selectedId: string | null }
      >(
        await fetch("/api/admin/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedEtag: state.etag, mutation }),
        }),
      );
      setState({ reviews: next.reviews, etag: next.etag });
      const selected = next.reviews.find(
        (review) => review.id === next.selectedId,
      );
      setEditingId(selected?.id ?? null);
      setDraft(selected ? editable(selected) : null);
      setMessage(success);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : d.requestFailed);
    } finally {
      setBusy(false);
    }
  }

  const complete = draft
    ? locales.every((language) =>
        (["name", "city", "context", "quote"] as const).every((field) =>
          Boolean(draft.translations[language][field].trim()),
        ),
      )
    : false;
  const canSave =
    draft &&
    draft.translations.ru.name.trim() &&
    draft.translations.ru.quote.trim() &&
    (!draft.published || complete);
  const languageLabels = { ru: d.reviewRu, en: d.reviewEn, ky: d.reviewKy };

  return (
    <section
      className="mb-8 rounded-3xl bg-white p-6 shadow-sm sm:p-8"
      aria-labelledby="admin-reviews-title"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold" id="admin-reviews-title">
            {d.reviewsTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-[#647084]">
            {d.reviewsHint}
          </p>
        </div>
        <button
          className="rounded-xl bg-[#1544b3] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0d348e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1544b3] disabled:opacity-50"
          disabled={busy || !state}
          onClick={() => {
            setDraft(blankReview());
            setEditingId(null);
            setLocale("ru");
            setError("");
            setMessage("");
          }}
          type="button"
        >
          {d.reviewAdd}
        </button>
      </div>

      {state?.reviews.some((review) => review.demo) ? (
        <p className="mb-5 rounded-xl border border-[#e9d5a7] bg-[#fff9ed] p-3 text-sm text-[#71531d]">
          {d.reviewsDemoWarning}
        </p>
      ) : null}
      {error ? (
        <p
          aria-live="assertive"
          className="mb-4 rounded-xl bg-[#fff1f2] p-3 text-sm text-[#821d2a]"
        >
          {error}
        </p>
      ) : null}
      {message ? (
        <p
          aria-live="polite"
          className="mb-4 rounded-xl bg-[#effaf2] p-3 text-sm text-[#144f30]"
        >
          {message}
        </p>
      ) : null}

      {!state ? (
        <p className="text-sm text-[#647084]">{d.loading}</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.2fr)]">
          <div className="min-w-0">
            {state.reviews.length === 0 ? (
              <p className="text-sm text-[#647084]">{d.reviewEmpty}</p>
            ) : null}
            <ol className="space-y-2">
              {state.reviews.map((review, index) => (
                <li
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e2e7ee] p-3"
                  key={review.id}
                >
                  <span className="w-6 shrink-0 text-sm text-[#647084]">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1 basis-[9rem]">
                    <p className="truncate text-sm font-semibold">
                      {review.translations.ru.name || d.reviewNew}
                    </p>
                    <p className="text-xs text-[#647084]">
                      {review.published ? d.reviewPublished : d.reviewDraft}
                      {review.demo ? ` · ${d.reviewDemo}` : ""}
                    </p>
                  </div>
                  <button
                    aria-label={`${d.up}: ${review.translations.ru.name}`}
                    className="rounded-lg border border-[#dce1e7] px-2 py-1 text-sm disabled:opacity-30"
                    disabled={busy || index === 0}
                    onClick={() =>
                      void mutate(
                        { action: "move", id: review.id, direction: "up" },
                        d.reviewMoved,
                      )
                    }
                    type="button"
                  >
                    ↑
                  </button>
                  <button
                    aria-label={`${d.down}: ${review.translations.ru.name}`}
                    className="rounded-lg border border-[#dce1e7] px-2 py-1 text-sm disabled:opacity-30"
                    disabled={busy || index === state.reviews.length - 1}
                    onClick={() =>
                      void mutate(
                        { action: "move", id: review.id, direction: "down" },
                        d.reviewMoved,
                      )
                    }
                    type="button"
                  >
                    ↓
                  </button>
                  <button
                    className="rounded-lg border border-[#c8d0dc] px-3 py-1.5 text-xs font-medium hover:bg-[#eef2ff]"
                    disabled={busy}
                    onClick={() => select(review)}
                    type="button"
                  >
                    {d.reviewEdit}
                  </button>
                </li>
              ))}
            </ol>
          </div>

          {draft ? (
            <div className="rounded-2xl border border-[#dce1e7] p-4 sm:p-6">
              <div className="mb-5 flex items-start justify-between gap-3">
                <h3 className="text-lg font-semibold">
                  {editingId
                    ? draft.translations.ru.name || d.reviewNew
                    : d.reviewNew}
                </h3>
                <button
                  className="text-sm text-[#647084] underline underline-offset-2 hover:text-[#1544b3]"
                  onClick={() => {
                    setDraft(null);
                    setEditingId(null);
                  }}
                  type="button"
                >
                  {d.reviewCancel}
                </button>
              </div>
              <div
                className="mb-5 flex flex-wrap gap-2"
                aria-label={d.reviewsTitle}
              >
                {locales.map((language) => (
                  <button
                    aria-pressed={locale === language}
                    className={`rounded-full border px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1544b3] ${locale === language ? "border-[#1544b3] bg-[#eef2ff] text-[#1544b3]" : "border-[#dce1e7] hover:bg-[#f5f7fa]"}`}
                    key={language}
                    onClick={() => setLocale(language)}
                    type="button"
                  >
                    {languageLabels[language]}
                  </button>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  {d.reviewName}
                  <input
                    className="mt-2 w-full rounded-xl border border-[#cbd3de] px-3 py-2 outline-none focus:border-[#1544b3]"
                    maxLength={80}
                    onChange={(event) => setCopy("name", event.target.value)}
                    type="text"
                    value={draft.translations[locale].name}
                  />
                </label>
                <label className="block text-sm font-medium">
                  {d.reviewCity}
                  <input
                    className="mt-2 w-full rounded-xl border border-[#cbd3de] px-3 py-2 outline-none focus:border-[#1544b3]"
                    maxLength={80}
                    onChange={(event) => setCopy("city", event.target.value)}
                    type="text"
                    value={draft.translations[locale].city}
                  />
                </label>
                <label className="block text-sm font-medium sm:col-span-2">
                  {d.reviewContext}
                  <input
                    className="mt-2 w-full rounded-xl border border-[#cbd3de] px-3 py-2 outline-none focus:border-[#1544b3]"
                    maxLength={80}
                    onChange={(event) => setCopy("context", event.target.value)}
                    type="text"
                    value={draft.translations[locale].context}
                  />
                </label>
                <label className="block text-sm font-medium sm:col-span-2">
                  {d.reviewQuote}
                  <textarea
                    className="mt-2 min-h-28 w-full rounded-xl border border-[#cbd3de] px-3 py-2 outline-none focus:border-[#1544b3]"
                    maxLength={600}
                    onChange={(event) => setCopy("quote", event.target.value)}
                    value={draft.translations[locale].quote}
                  />
                </label>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-5">
                <label className="text-sm font-medium">
                  {d.reviewRating}
                  <select
                    className="ml-2 rounded-lg border border-[#cbd3de] bg-white px-2 py-1"
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, rating: Number(event.target.value) }
                          : null,
                      )
                    }
                    value={draft.rating}
                  >
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <option key={rating} value={rating}>
                        {rating}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    checked={draft.published}
                    className="accent-[#1544b3]"
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, published: event.target.checked }
                          : null,
                      )
                    }
                    type="checkbox"
                  />
                  {d.reviewShow}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    checked={draft.demo}
                    className="accent-[#1544b3]"
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, demo: event.target.checked }
                          : null,
                      )
                    }
                    type="checkbox"
                  />
                  {d.reviewDemoToggle}
                </label>
              </div>
              {draft.published && !complete ? (
                <p className="mt-3 text-sm text-[#821d2a]">
                  {d.reviewTranslationsRequired}
                </p>
              ) : null}
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  className="rounded-xl bg-[#1544b3] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0d348e] disabled:opacity-50"
                  disabled={busy || !canSave}
                  onClick={() =>
                    void mutate(
                      editingId
                        ? { action: "update", id: editingId, review: draft }
                        : { action: "create", review: draft },
                      d.reviewSaved,
                    )
                  }
                  type="button"
                >
                  {busy ? d.loading : d.reviewSave}
                </button>
                {editingId ? (
                  <button
                    className="rounded-xl border border-[#c8d0dc] px-5 py-3 text-sm font-medium text-[#821d2a] hover:bg-[#fff1f2] disabled:opacity-50"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(d.reviewDeleteConfirm))
                        void mutate(
                          { action: "delete", id: editingId },
                          d.reviewDeleted,
                        );
                    }}
                    type="button"
                  >
                    {d.reviewDelete}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
