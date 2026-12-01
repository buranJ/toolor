"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import type { ProductEdit } from "@/features/admin/product-edit";
import type { Dictionary } from "@/i18n";
import type { ImportedProduct } from "@/lib/commerce/importers/toolor-product-schema";

type Copy = Dictionary["admin"];
type Scope = "draft" | "published";
type ProductResponse = {
  scope: Scope;
  version: string;
  product: ImportedProduct;
  images: { id: string; displayUrl: string | null }[];
};

async function responseData<T>(response: Response): Promise<T> {
  const value: unknown = await response.json();
  if (!response.ok) {
    const error = value && typeof value === "object" && "error" in value &&
      typeof value.error === "string" ? value.error : "Request failed";
    throw new Error(error);
  }
  return value as T;
}

function initialEdit(product: ImportedProduct): ProductEdit {
  return {
    name: product.name,
    description: product.description,
    productType: product.productType,
    categoryId: product.categoryId,
    gender: product.gender,
    collectionName: product.collectionName ?? "",
    material: product.material ?? "",
    care: product.care ?? "",
    modelInformation: product.modelInformation ?? "",
    imageIds: product.images.map((image) => image.id),
    newImageUrls: [],
    variants: product.variants.map((variant) => ({
      id: variant.id,
      title: variant.title,
      sku: variant.sku,
      size: variant.options.size ?? "",
      color: variant.options.color ?? "",
      priceStatus: variant.priceStatus,
      amount: variant.price.amount,
      discountAmount: variant.discountAmount?.amount ?? null,
    })),
  };
}

function fieldClass() {
  return "w-full rounded-xl border border-[#cbd3de] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1544b3] focus:ring-2 focus:ring-[#1544b3]/15";
}

export function AdminProductEditor({
  id,
  scope,
  copy: d,
  onClose,
  onSaved,
}: {
  id: string;
  scope: Scope;
  copy: Copy;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [loaded, setLoaded] = useState<ProductResponse | null>(null);
  const [edit, setEdit] = useState<ProductEdit | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/admin/catalog/products/${encodeURIComponent(id)}?scope=${scope}`, {
      cache: "no-store",
    })
      .then((response) => responseData<ProductResponse>(response))
      .then((data) => {
        if (cancelled) return;
        setLoaded(data);
        setEdit(initialEdit(data.product));
        headingRef.current?.focus();
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : d.requestFailed);
      });
    return () => { cancelled = true; };
  }, [id, scope, d.requestFailed]);

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="-1"]',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [busy, onClose]);

  function setField<K extends keyof ProductEdit>(key: K, value: ProductEdit[K]) {
    setEdit((current) => current ? { ...current, [key]: value } : current);
  }

  function setVariant(
    id: string,
    patch: Partial<ProductEdit["variants"][number]>,
  ) {
    setEdit((current) => current ? {
      ...current,
      variants: current.variants.map((variant) =>
        variant.id === id ? { ...variant, ...patch } : variant,
      ),
    } : current);
  }

  async function addPhoto(file: File) {
    if (!edit) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      const result = await responseData<{ url: string }>(await fetch(
        "/api/admin/catalog/photos", { method: "POST", body: form },
      ));
      setEdit((current) => current
        ? { ...current, newImageUrls: [...current.newImageUrls, result.url] }
        : current);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : d.requestFailed);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!loaded || !edit) return;
    if (scope === "published" && !window.confirm(d.productPublishedConfirm)) return;
    setBusy(true);
    setError("");
    try {
      await responseData(await fetch(
        `/api/admin/catalog/products/${encodeURIComponent(id)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope, version: loaded.version, edit }),
        },
      ));
      await onSaved();
      onClose();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : d.requestFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#111b2a]/60 p-3 sm:p-8" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section aria-labelledby="product-editor-title" aria-modal="true" className="mx-auto w-full max-w-4xl rounded-3xl bg-[#f7f9fc] p-5 shadow-2xl sm:p-8" ref={dialogRef} role="dialog">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-[0.15em] text-[#1544b3]">{scope === "draft" ? d.productDraftLabel : d.productPublishedLabel}</p>
            <h2 className="text-2xl font-semibold" id="product-editor-title" ref={headingRef} tabIndex={-1}>{d.productEditorTitle}</h2>
          </div>
          <button aria-label={d.productCancel} className="rounded-full border border-[#cbd3de] px-3 py-1.5 text-lg hover:bg-white" disabled={busy} onClick={onClose} type="button">×</button>
        </div>
        {error ? <p aria-live="assertive" className="mb-5 rounded-xl bg-[#fff1f2] p-3 text-sm text-[#821d2a]">{error}</p> : null}
        {!loaded || !edit ? <p>{d.loading}</p> : (
          <form className="space-y-7" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium sm:col-span-2">{d.productName}<input className={`${fieldClass()} mt-1`} maxLength={160} onChange={(event) => setField("name", event.target.value)} required value={edit.name} /></label>
              <label className="block text-sm font-medium sm:col-span-2">{d.productDescription}<textarea className={`${fieldClass()} mt-1 min-h-28`} maxLength={5000} onChange={(event) => setField("description", event.target.value)} value={edit.description} /></label>
              <label className="block text-sm font-medium">{d.productType}<input className={`${fieldClass()} mt-1`} maxLength={120} onChange={(event) => setField("productType", event.target.value)} required value={edit.productType} /></label>
              <label className="block text-sm font-medium">{d.productCollection}<input className={`${fieldClass()} mt-1`} maxLength={160} onChange={(event) => setField("collectionName", event.target.value)} value={edit.collectionName} /></label>
              <label className="block text-sm font-medium">{d.productCategory}<select className={`${fieldClass()} mt-1`} onChange={(event) => setField("categoryId", event.target.value as ProductEdit["categoryId"])} value={edit.categoryId}><option value="category-men">{d.productMen}</option><option value="category-women">{d.productWomen}</option><option value="category-unisex">{d.productUnisex}</option><option value="category-accessories">{d.productAccessories}</option></select></label>
              <label className="block text-sm font-medium">{d.productGender}<select className={`${fieldClass()} mt-1`} onChange={(event) => setField("gender", event.target.value as ProductEdit["gender"])} value={edit.gender}><option value="men">{d.productMen}</option><option value="women">{d.productWomen}</option><option value="unisex">{d.productUnisex}</option><option value="unknown">{d.productUnknown}</option></select></label>
              <label className="block text-sm font-medium">{d.productMaterial}<textarea className={`${fieldClass()} mt-1`} maxLength={1000} onChange={(event) => setField("material", event.target.value)} value={edit.material} /></label>
              <label className="block text-sm font-medium">{d.productCare}<textarea className={`${fieldClass()} mt-1`} maxLength={2000} onChange={(event) => setField("care", event.target.value)} value={edit.care} /></label>
              <label className="block text-sm font-medium sm:col-span-2">{d.productModelInformation}<textarea className={`${fieldClass()} mt-1`} maxLength={2000} onChange={(event) => setField("modelInformation", event.target.value)} value={edit.modelInformation} /></label>
            </div>

            <fieldset className="rounded-2xl border border-[#dce1e7] bg-white p-4">
              <legend className="px-2 text-lg font-semibold">{d.productVariantPrices}</legend>
              <p className="mb-4 text-sm text-[#647084]">{d.productVariantHint}</p>
              <div className="max-h-72 space-y-3 overflow-y-auto">
                {loaded.product.variants.map((variant) => {
                  const index = edit.variants.findIndex((item) => item.id === variant.id);
                  const value = edit.variants[index];
                  if (!value) return null;
                  return <div className="rounded-xl border border-[#e2e7ee] p-3" key={variant.id}>
                    <p className="mb-3 text-xs font-semibold text-[#647084]">{d.productVariantNumber} {index + 1}</p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <label className="text-xs font-medium">{d.productVariantTitle}<input className={`${fieldClass()} mt-1`} maxLength={160} onChange={(event) => setVariant(variant.id, { title: event.target.value })} required value={value.title} /></label>
                      <label className="text-xs font-medium">{d.productSku}<input className={`${fieldClass()} mt-1`} maxLength={100} onChange={(event) => setVariant(variant.id, { sku: event.target.value })} required value={value.sku} /></label>
                      <label className="text-xs font-medium">{d.productSize}<input className={`${fieldClass()} mt-1`} maxLength={80} onChange={(event) => setVariant(variant.id, { size: event.target.value })} value={value.size} /></label>
                      <label className="text-xs font-medium">{d.productColor}<input className={`${fieldClass()} mt-1`} maxLength={80} onChange={(event) => setVariant(variant.id, { color: event.target.value })} value={value.color} /></label>
                      <label className="text-xs font-medium">{d.productPrice}<input className={`${fieldClass()} mt-1`} disabled={value.priceStatus === "unknown"} min={1} onChange={(event) => setVariant(variant.id, { amount: Number(event.target.value), discountAmount: null })} required={value.priceStatus === "known"} step={1} type="number" value={value.priceStatus === "unknown" ? "" : value.amount || ""} /></label>
                      <label className="text-xs font-medium">{d.productDiscount}<input className={`${fieldClass()} mt-1`} disabled={value.priceStatus === "unknown"} min={0} onChange={(event) => setVariant(variant.id, { discountAmount: event.target.value === "" ? null : Number(event.target.value) })} step={1} type="number" value={value.discountAmount ?? ""} /></label>
                    </div>
                    <label className="mt-3 flex items-center gap-2 text-sm"><input checked={value.priceStatus === "unknown"} onChange={(event) => setVariant(variant.id, { priceStatus: event.target.checked ? "unknown" : "known", amount: event.target.checked ? 0 : value.amount, discountAmount: event.target.checked ? null : value.discountAmount })} type="checkbox" />{d.productPriceUnknown}</label>
                  </div>;
                })}
              </div>
            </fieldset>

            <fieldset className="rounded-2xl border border-[#dce1e7] bg-white p-4">
              <legend className="px-2 text-lg font-semibold">{d.productPhotos}</legend>
              <p className="mb-4 text-sm text-[#647084]">{d.productPhotosHint}</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {edit.imageIds.map((imageId, index) => {
                  const image = loaded.images.find((item) => item.id === imageId);
                  return <div className="overflow-hidden rounded-xl border border-[#dce1e7]" key={imageId}>
                    <div className="relative aspect-[3/4] bg-[#eef1f4]">{image?.displayUrl ? <Image alt="" className="object-cover" fill sizes="240px" src={image.displayUrl} /> : <span className="flex h-full items-center justify-center p-3 text-center text-xs text-[#647084]">{d.productPhotoPending}</span>}</div>
                    <div className="flex justify-between gap-1 p-2"><button className="rounded-lg border px-2 py-1 text-xs disabled:opacity-30" disabled={index === 0} onClick={() => { const next = [...edit.imageIds]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; setField("imageIds", next); }} type="button">{d.up}</button><button className="rounded-lg border px-2 py-1 text-xs disabled:opacity-30" disabled={index === edit.imageIds.length - 1} onClick={() => { const next = [...edit.imageIds]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; setField("imageIds", next); }} type="button">{d.down}</button><button className="rounded-lg border px-2 py-1 text-xs text-[#821d2a]" onClick={() => setField("imageIds", edit.imageIds.filter((id) => id !== imageId))} type="button">{d.productRemovePhoto}</button></div>
                  </div>;
                })}
                {edit.newImageUrls.map((url) => <div className="overflow-hidden rounded-xl border border-[#dce1e7]" key={url}><div className="relative aspect-[3/4] bg-[#eef1f4]"><Image alt="" className="object-cover" fill sizes="240px" src={url} /></div><button className="m-2 rounded-lg border px-2 py-1 text-xs text-[#821d2a]" onClick={() => setField("newImageUrls", edit.newImageUrls.filter((item) => item !== url))} type="button">{d.productRemovePhoto}</button></div>)}
              </div>
              <label className="mt-4 block text-sm font-medium" htmlFor="product-photo-upload">{d.productAddPhoto}</label>
              <input accept="image/jpeg,image/png,image/webp,image/avif" className="mt-2 block w-full rounded-xl border border-[#d5dce5] p-2 text-sm" disabled={busy || edit.imageIds.length + edit.newImageUrls.length >= 30} id="product-photo-upload" onChange={(event) => { const file = event.target.files?.[0]; if (file) void addPhoto(file); event.currentTarget.value = ""; }} type="file" />
            </fieldset>

            <div className="flex flex-wrap justify-end gap-3 border-t border-[#dce1e7] pt-5"><button className="rounded-xl border border-[#cbd3de] px-5 py-3 text-sm font-medium hover:bg-white" disabled={busy} onClick={onClose} type="button">{d.productCancel}</button><button className="rounded-xl bg-[#1544b3] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0d348e] disabled:opacity-50" disabled={busy} type="submit">{busy ? d.loading : d.productSave}</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
