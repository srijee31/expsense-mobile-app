import { parseDateKey, type ExpenseRecord } from "./expense-domain";

export type ExpenseImportPlan = {
  rowsToAdd: ExpenseRecord[];
  nextExpenses: ExpenseRecord[];
  skippedExistingIds: number;
  exactMatches: number;
  skippedExactMatches: number;
};

function parseCsvRows(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  const finishRow = () => {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
    row = [];
    cell = "";
  };

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
      continue;
    }

    if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      finishRow();
      if (character === "\r" && source[index + 1] === "\n") index += 1;
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error("The CSV contains an unfinished quoted field.");
  if (cell.length > 0 || row.length > 0) finishRow();
  return rows;
}

function headerIndex(headers: string[], accepted: string[]): number {
  return headers.findIndex((header) => accepted.includes(header.trim().toLocaleLowerCase().replace(/\s+/g, " ")));
}

function hashText(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function fingerprint(expense: Pick<ExpenseRecord, "date" | "category" | "amount" | "note">): string {
  const category = expense.category.normalize("NFKC").trim().toLocaleLowerCase();
  const note = (expense.note ?? "").normalize("NFKC").trim().toLocaleLowerCase();
  return `${expense.date}\u001f${category}\u001f${Math.round(expense.amount * 100)}\u001f${note}`;
}

export function parseExpenseImportCsv(text: string, createdAt = Date.now()): ExpenseRecord[] {
  const csvRows = parseCsvRows(text);
  if (csvRows.length < 2) throw new Error("Choose a CSV with a header and at least one expense row.");

  const headers = csvRows[0].map((value) => value.trim().replace(/^\uFEFF/, "").toLocaleLowerCase().replace(/\s+/g, " "));
  const dateColumn = headerIndex(headers, ["date"]);
  const categoryColumn = headerIndex(headers, ["category"]);
  const amountColumn = headerIndex(headers, ["amount", "amount (inr)", "amount inr"]);
  const noteColumn = headerIndex(headers, ["note", "notes", "description"]);
  const idColumn = headerIndex(headers, ["import id", "id"]);

  if (dateColumn < 0 || categoryColumn < 0 || amountColumn < 0) {
    throw new Error("CSV headers must include Date, Category, and Amount (INR).");
  }

  const imported: ExpenseRecord[] = [];
  const usedIds = new Set<string>();
  const generatedOccurrences = new Map<string, number>();

  csvRows.slice(1).forEach((values, index) => {
    const rowNumber = index + 2;
    if (values.length > headers.length) {
      throw new Error(`CSV row ${rowNumber} has more columns than its header.`);
    }
    const valueAt = (column: number) => column < 0 ? "" : (values[column] ?? "").trim();
    const date = valueAt(dateColumn);
    const category = valueAt(categoryColumn);
    const amountText = valueAt(amountColumn).replace(/[₹,\s]/g, "");
    const note = valueAt(noteColumn) || undefined;
    const rawAmount = Number(amountText);

    if (!date || !parseDateKey(date)) throw new Error(`CSV row ${rowNumber} has an invalid date; use YYYY-MM-DD.`);
    if (!category || category.length > 64) throw new Error(`CSV row ${rowNumber} has an empty or overlong category.`);
    if (!amountText || !Number.isFinite(rawAmount) || rawAmount <= 0) {
      throw new Error(`CSV row ${rowNumber} must have a positive numeric amount.`);
    }
    if (note && note.length > 1000) throw new Error(`CSV row ${rowNumber} has a note longer than 1,000 characters.`);

    const expenseBase = { date, category, amount: rawAmount, note };
    let id = valueAt(idColumn);
    if (!id) {
      const rowFingerprint = fingerprint({ ...expenseBase, note });
      const occurrence = (generatedOccurrences.get(rowFingerprint) ?? 0) + 1;
      generatedOccurrences.set(rowFingerprint, occurrence);
      id = `imp_csv_${hashText(rowFingerprint)}_${occurrence}`;
    }
    if (id.length > 128) throw new Error(`CSV row ${rowNumber} has an import ID longer than 128 characters.`);
    if (usedIds.has(id)) throw new Error(`CSV row ${rowNumber} repeats an import ID already used in this file.`);
    usedIds.add(id);
    imported.push({ id, ...expenseBase, createdAt });
  });

  if (!imported.length) throw new Error("No expense rows were found in the selected CSV.");
  return imported;
}

export function planExpenseImport(
  existing: ExpenseRecord[],
  incoming: ExpenseRecord[],
  options: { skipExactMatches?: boolean } = {},
): ExpenseImportPlan {
  const existingIds = new Set(existing.map((expense) => expense.id));
  const existingFingerprints = new Set(existing.map(fingerprint));
  const seenIncomingIds = new Set<string>();
  const rowsToAdd: ExpenseRecord[] = [];
  let skippedExistingIds = 0;
  let exactMatches = 0;
  let skippedExactMatches = 0;

  for (const expense of incoming) {
    if (seenIncomingIds.has(expense.id) || existingIds.has(expense.id)) {
      skippedExistingIds += 1;
      continue;
    }
    seenIncomingIds.add(expense.id);

    const isExactMatch = existingFingerprints.has(fingerprint(expense));
    if (isExactMatch) {
      exactMatches += 1;
      if (options.skipExactMatches) {
        skippedExactMatches += 1;
        continue;
      }
    }
    rowsToAdd.push(expense);
  }

  return { rowsToAdd, nextExpenses: [...existing, ...rowsToAdd], skippedExistingIds, exactMatches, skippedExactMatches };
}
