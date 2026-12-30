// Accepts https:// links and pictures shipped with the site ("/assets/...").
export function isDisplayableImageUrl(value) {
  if (typeof value !== 'string') return false;
  if (/^\/assets\//.test(value)) return true;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const isBlank = (value) => typeof value !== 'string' || !value.trim();

// Fill blank product pictures from the bundled defaults, matched by product id.
export function fillBlankProductImages(products, defaults) {
  return products.map((product) => {
    const image = defaults.find((item) => item.id === product.id)?.image;
    return isBlank(product.image) && image ? { ...product, image } : product;
  });
}

// Fill blank "...ImageUrl" fields of one page from the bundled defaults.
export function fillBlankPageImages(page, defaults) {
  const filled = { ...page };
  Object.keys(defaults).forEach((key) => {
    if (key.endsWith('ImageUrl') && isBlank(filled[key])) filled[key] = defaults[key];
    if (key === 'slideImageUrls') {
      filled[key] = defaults[key].map((url, i) => (isBlank(page[key]?.[i]) ? url : page[key][i]));
    }
  });
  return filled;
}
