export type Cell = string | number;
function download(name: string, type: string, parts: BlobPart[]) {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csvCell = (value: Cell) => {
  const text = String(value);
  const plain = typeof value === "string" && /^\s*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + plain.replaceAll('"', '""') + '"';
};
export function exportCsv(name: string, headers: string[], rows: Cell[][]) {
  download(name + ".csv", "text/csv;charset=utf-8", [
    "\uFEFF" + [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n"),
  ]);
}
const xml = (v: Cell) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
const encoder = new TextEncoder();
function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const b of data) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function header(size: number) {
  const bytes = new Uint8Array(size);
  return { bytes, view: new DataView(bytes.buffer) };
}
function join(parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((n, b) => n + b.length, 0));
  let offset = 0;
  for (const p of parts) {
    result.set(p, offset);
    offset += p.length;
  }
  return result;
}
function zip(files: Record<string, string>) {
  const local: Uint8Array[] = [],
    central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const filename = encoder.encode(name),
      data = encoder.encode(content),
      crc = crc32(data);
    const a = header(30);
    a.view.setUint32(0, 0x04034b50, true);
    a.view.setUint16(4, 20, true);
    a.view.setUint32(14, crc, true);
    a.view.setUint32(18, data.length, true);
    a.view.setUint32(22, data.length, true);
    a.view.setUint16(26, filename.length, true);
    const chunk = join([a.bytes, filename, data]);
    local.push(chunk);
    const c = header(46);
    c.view.setUint32(0, 0x02014b50, true);
    c.view.setUint16(4, 20, true);
    c.view.setUint16(6, 20, true);
    c.view.setUint32(16, crc, true);
    c.view.setUint32(20, data.length, true);
    c.view.setUint32(24, data.length, true);
    c.view.setUint16(28, filename.length, true);
    c.view.setUint32(42, offset, true);
    central.push(join([c.bytes, filename]));
    offset += chunk.length;
  }
  const directory = join(central);
  const end = header(22);
  end.view.setUint32(0, 0x06054b50, true);
  end.view.setUint16(8, central.length, true);
  end.view.setUint16(10, central.length, true);
  end.view.setUint32(12, directory.length, true);
  end.view.setUint32(16, offset, true);
  return join([...local, directory, end.bytes]);
}
function colName(n: number) {
  let s = "";
  for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
export function exportXlsx(name: string, headers: string[], rows: Cell[][]) {
  const sheetRows = [headers, ...rows]
    .map(
      (r, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        r
          .map((v, j) => {
            const ref = colName(j) + (i + 1);
            return typeof v === "number" && Number.isFinite(v)
              ? '<c r="' + ref + '"><v>' + v + "</v></c>"
              : '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xml(v) + "</t></is></c>";
          })
          .join("") +
        "</row>",
    )
    .join("");
  const files: Record<string, string> = {
    "[Content_Types].xml":
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
      '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Laporan" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":
      '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      sheetRows +
      "</sheetData></worksheet>",
  };
  const data = zip(files);
  download(name + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", [
    data.buffer as ArrayBuffer,
  ]);
}
export function printTable(title: string, subtitle: string, headers: string[], rows: Cell[][]) {
  const win = window.open("", "_blank", "width=1100,height=750");
  if (!win) return false;
  win.document.write(
    '<!doctype html><html lang="id"><head><meta charset="utf-8"><title>' +
      xml(title) +
      "</title><style>body{font:13px Arial;color:#171717;padding:28px}h1{font-size:22px;margin:0 0 8px}p{color:#666;margin:0 0 20px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #ddd;text-align:left;padding:7px}th{background:#f1f3f5}tr{break-inside:avoid}@page{size:landscape;margin:12mm}</style></head><body><h1>" +
      xml(title) +
      "</h1><p>" +
      xml(subtitle) +
      "</p><table><thead><tr>" +
      headers.map((x) => "<th>" + xml(x) + "</th>").join("") +
      "</tr></thead><tbody>" +
      rows.map((r) => "<tr>" + r.map((x) => "<td>" + xml(x) + "</td>").join("") + "</tr>").join("") +
      "</tbody></table></body></html>",
  );
  win.document.close();
  win.focus();
  win.setTimeout(() => win.print(), 200);
  return true;
}
