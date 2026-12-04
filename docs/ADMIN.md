# TOOLOR admin on Netlify

The owner-only console is at `https://toolor.store/admin`. It is a separate,
non-indexed route; the store itself has no admin link. Its UI currently uses
Russian. Set `ADMIN_PASSWORD` as a production-only Netlify secret (at least 16
characters) and `CATALOG_STORAGE_DRIVER=netlify` for the production context.
Do not commit either value or send the password through source control. Changing
the password in Netlify and redeploying invalidates every existing 8-hour
session. The browser cookie is HttpOnly, Secure on HTTPS and SameSite=Strict;
write routes also check Origin. Admin API routes require the cookie.

The catalog is stored in a private, site-wide Netlify Blobs store,
`toolor-catalog-production`, separate from order records. No active blob means
the bundled, verified-by-import _mock_ catalog remains in use. The admin can
upload a marketplace `.xlsx` file up to 4 MB and 5,000 rows; the existing
importer's SKU/variant normalization is reused. Duplicate or rejected rows and
invalid links fail the upload rather than replacing part of the catalog.
The `Ассортимент` export is also accepted: `Артикул` groups a product,
`Артикул варианта` identifies its variants, and all rows are imported,
including `Активен: Нет`, as the owner requested. Its zero prices are treated
as unknown rather than free; a valid `Цена со скидкой` becomes the current
price. The preview shows the resulting product and variant counts.
Upload creates a private draft. Signed supplier photo URLs remain in that
private draft only. If a workbook matches the bundled source hash, existing
local optimized photos are reused. Otherwise the admin prepares photos in
batches of three: each source is restricted to known hosts, downloaded with a
size/time limit, converted to 2400px WebP quality 92 without upscaling, and
saved as a content-addressed blob. Successful photos are committed even when
another photo in the batch times out. The browser retries a failed batch twice,
then shows the affected product and offers another retry or an explicitly
confirmed skip of that one photo. Skipped photos are counted and omitted from
the published product. The owner can resume preparation from the saved count
without uploading the workbook again. The owner can also confirm publication
with unprocessed photos: those source URLs are omitted, while already prepared
photos remain. A product with no usable images receives the same lightweight,
localized placeholder in cards, its detail page, cart and checkout. The draft
stays available while photos remain pending, so more photos can be prepared and
published as a new immutable version later. The version record is written
first, then the active pointer changes. Old versions stay in the store, but **there is no
rollback button yet**. The published catalog has no supplier photo URLs.

The product priority list controls the default catalog order and the first six
homepage featured products. Collection priority controls filter order; source
collection names are retained. Price and availability are still pending
business verification, just as before. Uploading a workbook does not verify
inventory or turn purchase requests into paid orders.

Each product in the uploaded draft preview and the published priority list has
an individual editor. It changes the name, description, type, category, gender,
collection, material, care, model information, existing variant names, SKUs,
sizes, colors, prices and discounts, and the product photo order. A photo may
be removed or uploaded as a JPG, PNG, WebP or AVIF up to 4 MB; the server
optimizes it and stores it in private Blobs. Internal product and variant IDs
remain stable. Editing a
draft only updates the private draft; the owner still presses **Publish catalog**
to put those changes on the site. Editing an already published product asks for
confirmation and creates a new immutable catalog version immediately. Stale
editors are rejected so that one save cannot silently overwrite another.
While a workbook draft is pending, the published product editor is disabled;
the owner edits that draft to avoid losing changes when it is published.

Each product also has a **Delete** button with a browser confirmation. Cancelling
does nothing. Deleting from a draft changes only that draft until it is published;
deleting from the published catalog creates a new immutable version immediately.
The remaining product and collection priorities are reconciled automatically.
The storefront selects replacement products for homepage sections, hides sections
or category tiles with no matching product, and removes deleted product URLs from
navigation. Historical catalog versions and image blobs are retained for now.

The homepage cover editor in `/admin` contains 27 independent image slots:
desktop/mobile hero posters, six category tiles, men/women panels, seven
collection slides, six featured product placements, two editorial sections and
two app phone mockups. The hero animation remains its video; the poster slots
affect the still image shown while it loads or when motion is reduced. An owner
can preview, upload and replace each cover with a JPG, PNG, WebP or AVIF file up
to 4 MB, or return it to the current source image. The server checks the decoded
image, bounds it to 40 megapixels, and saves a 2400px WebP at quality 92 in the
same private Blobs store. Each slot points to its own content-addressed photo,
so replacing one does not affect the catalog or other slots. The homepage reads
the current pointers on each request. Uploaded photos persist across Netlify
deployments; older images are not pruned yet.

The homepage reviews section is also managed in `/admin`. The six existing
placeholder reviews remain editable and are marked as demonstrations. An owner
can add, edit, hide, delete and reorder up to 30 reviews, and choose a rating
from one to five. Each review has separate name, city, context and quote fields
for Russian, English and Kyrgyz. A new review starts as a draft; all fields in
all three languages must be filled before it can be shown. The first published
review gets the prominent card. Changes are stored in the same private Blobs
namespace under a separate key and persist across deployments. The editor
warns that the demonstration reviews need replacement with verified customer
testimonials and consent; toggling the demonstration marker does not itself
verify a testimonial.

The store is read by server-rendered catalog pages and by checkout's existing
commerce-provider contract. Admin changes persist across Netlify deployments.
Next navigation may keep an already-open client page in memory; refresh the
storefront after publishing. The 2,000-product / 2,000-photo cap is deliberate.
Netlify's 6 MB buffered request limit motivates the 4 MB workbook limit; a
large photo import can take minutes and requires the admin tab to remain open.
Photos that return HTTP 404 or 410 are counted in the draft and omitted from
the published product. Other source errors stop preparation after retries until
the owner retries or explicitly skips the affected photo. Storage errors are
never offered as a reason to skip a photo. Unprocessed photo URLs are omitted
only when the owner confirms a partial publication. Monitor Netlify Blobs and
Functions usage if the catalog grows.

This is an owner-only first release, not a multi-user CMS. It does not include
role management, an audit UI, image cropping, collection text editing or
automatic pruning of old blobs. Set a strong temporary password and rotate it
after acceptance testing; do not use the Telegram bot token as the password.
