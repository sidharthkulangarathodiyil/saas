/**
 * RFC 4180 CSV parser with no dependencies. Handles quoted fields, escaped
 * quotes (""), commas and newlines inside quotes, CRLF/LF, and a UTF-8 BOM.
 * Excel files are converted to CSV upstream (worker) before reaching this.
 */

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
  errors: { line: number; message: string }[];
}

export function parseCsvRecords(text: string, delimiter = ','): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === delimiter) {
      record.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (inQuotes) throw new Error('Unterminated quoted field');
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records.filter((r) => !(r.length === 1 && r[0]!.trim() === ''));
}

export function parseCsv(text: string, delimiter = ','): ParsedCsv {
  const records = parseCsvRecords(text, delimiter);
  if (records.length === 0) return { headers: [], rows: [], errors: [] };
  const headers = records[0]!.map((h) => h.trim());
  const errors: ParsedCsv['errors'] = [];
  const rows: Record<string, string>[] = [];
  records.slice(1).forEach((rec, idx) => {
    if (rec.length !== headers.length) {
      errors.push({ line: idx + 2, message: `Expected ${headers.length} fields, found ${rec.length}` });
    }
    const row: Record<string, string> = {};
    headers.forEach((h, i) => (row[h] = (rec[i] ?? '').trim()));
    rows.push(row);
  });
  return { headers, rows, errors };
}
