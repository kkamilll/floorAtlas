/** Bezpieczny fragment nazwy pliku, np. „Piętro 1 - Łódź” → „pietro-1-lodz”. */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'plan';
}

export function fileName(floorName: string, extension: string): string {
  return `${slugify(floorName)}-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Natychmiastowe zwolnienie adresu przerywa pobieranie w części przeglądarek.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
