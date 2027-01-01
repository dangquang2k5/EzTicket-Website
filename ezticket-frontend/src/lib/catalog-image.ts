// Only rewrite public, versioned originals. Share one derivative across all catalog cards.
export function catalogImage(src: string): string {
  const original = /^(https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/)(v\d+\/[^?#]+\.(?:png|jpe?g|webp|avif))$/i;
  return src.replace(original, "$1c_limit,w_960,q_auto,f_auto/$2");
}
