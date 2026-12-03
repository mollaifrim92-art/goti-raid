export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
  }, 1500);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

export function downloadJsonFile(filename: string, data: unknown) {
  const json = JSON.stringify(data, null, 2);
  downloadTextFile(filename, json, 'application/json;charset=utf-8');
}

function escapeCsvCell(value: string | number | boolean | undefined | null): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  let str = value === undefined || value === null ? '' : String(value);
  if (/^[\s\uFEFF\xA0]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | undefined | null>>
) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // Prepend UTF-8 BOM (\uFEFF) so Bangla Unicode text displays properly in Excel
  const csvWithBom = `\uFEFF${lines.join('\r\n')}`;
  downloadTextFile(filename, csvWithBom, 'text/csv;charset=utf-8');
}

export async function downloadPublicAsset(urlPath: string, downloadName: string) {
  const response = await fetch(urlPath);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${urlPath}`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = downloadName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
  }, 1500);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}
