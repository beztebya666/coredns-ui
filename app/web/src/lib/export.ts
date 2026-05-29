export interface Column { key: string; label: string; }

function download(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(v: any): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function exportCSV(name: string, rows: any[], columns: Column[]) {
  const head = columns.map((c) => csvCell(c.label)).join(",");
  const body = (rows || []).map((r) => columns.map((c) => csvCell(r[c.key])).join(",")).join("\n");
  download(name + ".csv", head + "\n" + body, "text/csv;charset=utf-8");
}

export function exportJSON(name: string, data: any) {
  download(name + ".json", JSON.stringify(data, null, 2), "application/json");
}
