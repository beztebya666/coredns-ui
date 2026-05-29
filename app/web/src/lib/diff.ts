// A compact line-level diff (LCS) for comparing Corefile revisions.
export type DiffOp = { type: "eq" | "add" | "del"; text: string };

export function lineDiff(a: string, b: string): DiffOp[] {
  const x = a.split("\n");
  const y = b.split("\n");
  const n = x.length;
  const m = y.length;
  // LCS length table
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      ops.push({ type: "eq", text: x[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      ops.push({ type: "del", text: x[i] });
      i++;
    } else {
      ops.push({ type: "add", text: y[j] });
      j++;
    }
  }
  while (i < n) ops.push({ type: "del", text: x[i++] });
  while (j < m) ops.push({ type: "add", text: y[j++] });
  return ops;
}

export function diffStat(ops: DiffOp[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const o of ops) {
    if (o.type === "add") added++;
    else if (o.type === "del") removed++;
  }
  return { added, removed };
}
