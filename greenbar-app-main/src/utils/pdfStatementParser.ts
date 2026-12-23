import type { Account, ImportTransactionRole, MerchantRule } from '../types/finance';
import {
  cleanRawMerchantName,
  inferCategoryFromMerchant,
  isCreditCardPaymentDescription,
  matchMerchantRule,
} from './financeEngine';

export interface PdfRawItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height?: number;
}

export interface ReconstructedPdfLine {
  y: number;
  text: string;
  items: PdfRawItem[];
}

export interface ParsedPdfTransaction {
  date: string; // YYYY-MM-DD
  rawDescription: string;
  cleanMerchant: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  matchedByRule: boolean;
  knownMerchant: boolean;
  isReimbursement?: boolean;
  reimbursementNote?: string;
  importRole: ImportTransactionRole;
}

export interface PdfStatementParseResult {
  transactions: ParsedPdfTransaction[];
  extractedLines: string[];
  detectedAccountType: 'credit' | 'bank';
  inferredPeriodEnd?: { year: number; month: number; day: number };
  errorKind?: 'password_protected' | 'scanned_image' | 'no_transactions';
  errorMessage?: string;
}

// ===== 1. Coordinate-Based Visual Row Reconstruction =====

export function reconstructLinesFromPdfItems(items: PdfRawItem[]): ReconstructedPdfLine[] {
  const clean = items.filter((it) => it && typeof it.str === 'string' && it.str.trim().length > 0);
  if (clean.length === 0) return [];

  // Sort top-to-bottom (descending Y), then left-to-right (ascending X)
  const sorted = [...clean].sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > 1) return dy;
    return a.x - b.x;
  });

  const groups: Array<{ y: number; avgH: number; items: PdfRawItem[] }> = [];
  for (const item of sorted) {
    const h = item.height && item.height > 0 ? item.height : 10;
    const tol = Math.max(3, Math.min(6, h * 0.5));
    const existing = groups.find((g) => Math.abs(g.y - item.y) <= Math.max(tol, g.avgH * 0.45));
    if (existing) {
      existing.items.push(item);
      existing.y =
        (existing.y * (existing.items.length - 1) + item.y) / existing.items.length;
    } else {
      groups.push({ y: item.y, avgH: h, items: [item] });
    }
  }

  return groups
    .sort((a, b) => b.y - a.y)
    .map((g) => {
      const rowItems = g.items.sort((a, b) => a.x - b.x);
      let text = '';
      for (let i = 0; i < rowItems.length; i++) {
        const cur = rowItems[i];
        if (i === 0) {
          text = cur.str.trim();
        } else {
          const prev = rowItems[i - 1];
          const prevEnd = prev.x + (prev.width || prev.str.length * 4.5);
          const gap = cur.x - prevEnd;
          if (gap > 12) {
            text += `\t${cur.str.trim()}`;
          } else if (gap > 1.2 || (!text.endsWith(' ') && !cur.str.startsWith(' '))) {
            text += ` ${cur.str.trim()}`;
          } else {
            text += cur.str;
          }
        }
      }
      return {
        y: g.y,
        text: text.replace(/[ \t]*\t[ \t]*/g, '\t').trim(),
        items: rowItems,
      };
    });
}

// ===== 2. Date Parsing & Statement Year Inference =====

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function expandTwoDigitYear(yy: number): number {
  return yy >= 70 ? 1900 + yy : 2000 + yy;
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export interface StatementPeriodHint {
  endYear: number;
  endMonth: number;
  endDay: number;
}

export function inferStatementPeriodFromLines(lines: string[]): StatementPeriodHint | null {
  const scanLines = lines.slice(0, 100);
  const fullText = scanLines.join(' ');

  // 1. "Closing Date 01/15/27" or "Statement Closing Date: 01/15/2027"
  const closingMatch =
    /(?:statement\s+)?(?:closing|ending|period\s+end(?:ing)?)\s*date[:\s]*(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/i.exec(
      fullText
    );
  if (closingMatch) {
    const m = parseInt(closingMatch[1], 10);
    const d = parseInt(closingMatch[2], 10);
    const rawY = parseInt(closingMatch[3], 10);
    const y = rawY < 100 ? expandTwoDigitYear(rawY) : rawY;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { endYear: y, endMonth: m, endDay: d };
    }
  }

  // 2. "Statement Period: 12/16/26 - 01/15/27" or "Opening/Closing Date 12/16/2026 - 01/15/2027"
  const rangeNumeric =
    /(?:statement\s+period|opening\/closing\s+date|billing\s+period)[:\s]*\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s*(?:[-–—]|to|through)\s*(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/i.exec(
      fullText
    );
  if (rangeNumeric) {
    const m = parseInt(rangeNumeric[1], 10);
    const d = parseInt(rangeNumeric[2], 10);
    const rawY = parseInt(rangeNumeric[3], 10);
    const y = rawY < 100 ? expandTwoDigitYear(rawY) : rawY;
    return { endYear: y, endMonth: m, endDay: d };
  }

  // 3. "Jan 2027 Statement" or "December 15, 2026 - January 14, 2027"
  const monthYearRange =
    /(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\s*(?:[-–—]|to|through)\s*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})/i.exec(
      fullText
    );
  if (monthYearRange) {
    const endM = MONTH_NAME_MAP[monthYearRange[3].toLowerCase()];
    const endD = parseInt(monthYearRange[4], 10);
    const endY = parseInt(monthYearRange[5], 10);
    if (endM) return { endYear: endY, endMonth: endM, endDay: endD };
  }

  const singleMonthYear =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{4})\b/i.exec(
      fullText
    );
  if (singleMonthYear) {
    const m = MONTH_NAME_MAP[singleMonthYear[1].toLowerCase()];
    const y = parseInt(singleMonthYear[2], 10);
    if (m) return { endYear: y, endMonth: m, endDay: 28 };
  }

  // 4. Fallback: find any full MM/DD/YYYY or MM/DD/YY date in header
  const anyFull = /\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/.exec(scanLines.slice(0, 20).join(' '));
  if (anyFull) {
    const m = parseInt(anyFull[1], 10);
    const d = parseInt(anyFull[2], 10);
    const rawY = parseInt(anyFull[3], 10);
    const y = rawY < 100 ? expandTwoDigitYear(rawY) : rawY;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { endYear: y, endMonth: m, endDay: d };
    }
  }

  return null;
}

function resolveYearForYearlessDate(
  month: number,
  hint: StatementPeriodHint | null
): number {
  if (!hint) {
    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth() + 1;
    // Handle Dec -> Jan rollover relative to today
    if (month > curM + 1) return curY - 1;
    return curY;
  }
  // If statement closes in Jan/Feb and transaction is Nov/Dec, it belongs to previous year!
  if (hint.endMonth <= 2 && month >= 11) {
    return hint.endYear - 1;
  }
  // If statement closes in Dec and transaction is Jan (rare), belong to next year
  if (hint.endMonth === 12 && month === 1) {
    return hint.endYear + 1;
  }
  if (month > hint.endMonth + 1) {
    return hint.endYear - 1;
  }
  return hint.endYear;
}

const LEADING_DATE_REGEXES: Array<{
  re: RegExp;
  parse: (m: RegExpExecArray, hint: StatementPeriodHint | null) => string | null;
}> = [
  // YYYY-MM-DD
  {
    re: /^(\d{4})-(\d{2})-(\d{2})\*?(?=[\s\t]|$)/,
    parse: (m) => toIsoDate(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)),
  },
  // MM/DD/YYYY or MM/DD/YY with optional trailing * (Amex!)
  {
    re: /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\*?(?=[\s\t]|$)/,
    parse: (m) => {
      const rawY = parseInt(m[3], 10);
      const y = rawY < 100 ? expandTwoDigitYear(rawY) : rawY;
      return toIsoDate(y, parseInt(m[1], 10), parseInt(m[2], 10));
    },
  },
  // DD MMM YYYY or DD-MMM-YY
  {
    re: /^(\d{1,2})[\s-](jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[\s-](\d{2,4})\*?(?=[\s\t]|$)/i,
    parse: (m) => {
      const mo = MONTH_NAME_MAP[m[2].toLowerCase()];
      const rawY = parseInt(m[3], 10);
      const y = rawY < 100 ? expandTwoDigitYear(rawY) : rawY;
      return mo ? toIsoDate(y, mo, parseInt(m[1], 10)) : null;
    },
  },
  // MMM DD, YYYY (e.g. Dec 12, 2026)
  {
    re: /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\*?(?=[\s\t]|$)/i,
    parse: (m) => {
      const mo = MONTH_NAME_MAP[m[1].toLowerCase()];
      return mo ? toIsoDate(parseInt(m[3], 10), mo, parseInt(m[2], 10)) : null;
    },
  },
  // MMM DD (Capital One, Discover, Apple Card)
  {
    re: /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\*?(?=[\s\t]|$)/i,
    parse: (m, hint) => {
      const mo = MONTH_NAME_MAP[m[1].toLowerCase()];
      if (!mo) return null;
      return toIsoDate(resolveYearForYearlessDate(mo, hint), mo, parseInt(m[2], 10));
    },
  },
  // MM/DD (Chase, BofA, Wells Fargo)
  {
    re: /^(\d{1,2})\/(\d{1,2})\*?(?=[\s\t]|$)/,
    parse: (m, hint) => {
      const mo = parseInt(m[1], 10);
      const d = parseInt(m[2], 10);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      return toIsoDate(resolveYearForYearlessDate(mo, hint), mo, d);
    },
  },
];

export function matchLeadingDate(
  rawText: string,
  hint: StatementPeriodHint | null
): { date: string; rest: string } | null {
  const trimmed = rawText.trim();
  for (const { re, parse } of LEADING_DATE_REGEXES) {
    const m = re.exec(trimmed);
    if (m) {
      const iso = parse(m, hint);
      if (iso) {
        let rest = trimmed.slice(m[0].length).replace(/^[\s\t]+/, '');
        // Check for optional second date (Post Date) and strip it cleanly
        for (const { re: re2, parse: parse2 } of LEADING_DATE_REGEXES) {
          const m2 = re2.exec(rest);
          if (m2 && parse2(m2, hint)) {
            rest = rest.slice(m2[0].length).replace(/^[\s\t]+/, '');
            break;
          }
        }
        return { date: iso, rest };
      }
    }
  }
  return null;
}

// ===== 3. Sign-Safe Currency Amount Extraction =====

export interface ExtractedAmountToken {
  raw: string;
  amount: number; // positive magnitude
  isNegative: boolean;
  isCr: boolean;
  index: number;
  endIndex: number;
}

const AMOUNT_TOKEN_RE =
  /(?:\(\s*\$?\s*[\d,]+\.\d{2}\s*\)|\$\s*\(\s*[\d,]+\.\d{2}\s*\)|[-+−]\s*\$\s*[\d,]+\.\d{2}|\$\s*[-+−]\s*[\d,]+\.\d{2}|[-+−]\s*[\d,]+\.\d{2}|\$\s*[\d,]+\.\d{2}\s*(?:CR|DR|-)?|(?<![\d.])[\d,]+\.\d{2}\s*(?:CR|DR|-)?(?![\d.]))/gi;

export function extractCurrencyAmounts(text: string): ExtractedAmountToken[] {
  const out: ExtractedAmountToken[] = [];
  AMOUNT_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = AMOUNT_TOKEN_RE.exec(text)) !== null) {
    const raw = m[0];
    const upper = raw.toUpperCase();
    const isCr = upper.includes('CR');
    const isParenNeg = raw.includes('(') && raw.includes(')');
    const isLeadingMinus = /^[-−]|\$\s*[-−]/.test(raw.trim());
    const isTrailingMinus = /-\s*$/.test(raw.trim());
    const isNegative = isParenNeg || isLeadingMinus || isTrailingMinus;
    const numericStr = raw.replace(/[^0-9.]/g, '');
    const amount = parseFloat(numericStr);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    out.push({
      raw,
      amount: Number(amount.toFixed(2)),
      isNegative,
      isCr,
      index: m.index,
      endIndex: m.index + raw.length,
    });
  }
  return out;
}

// ===== 4. Section Context & Boilerplate Filters =====

type SectionMode = 'neutral' | 'charges' | 'credits';

function detectSectionHeader(line: string): SectionMode | null {
  const clean = line.replace(/\t+/g, ' ').trim();
  if (clean.length > 90) return null;
  // Don't treat a transaction line with a dollar amount as a section header
  if (extractCurrencyAmounts(clean).length > 0 && !/^(payments|credits|new charges|purchases)/i.test(clean)) {
    return null;
  }
  if (/^(payments\s+and\s+(?:other\s+)?credits|payments\s*&\s*credits|payments|credits|refunds|returns|deposits\s+and\s+additions|other\s+credits)$/i.test(clean)) {
    return 'credits';
  }
  if (/^(new\s+charges|purchases|transactions|account\s+activity|fees|interest\s+charged|withdrawals\s+and\s+subtractions|checks\s+paid|debits|other\s+withdrawals)$/i.test(clean)) {
    return 'charges';
  }
  return null;
}

function isBoilerplateLine(line: string): boolean {
  const clean = line.replace(/\t+/g, ' ').trim();
  if (!clean) return true;
  if (
    /^(previous\s+balance|new\s+balance|beginning\s+balance|ending\s+balance|opening\s+balance|closing\s+balance|total\s+new\s+charges|total\s+payments|total\s+credits|total\s+fees|total\s+interest|total\s+deposits|total\s+withdrawals|total\s+purchases|minimum\s+payment\s+due|payment\s+due\s+date|credit\s+limit|available\s+credit|account\s+ending|page\s+\d+\s+of\s+\d+|statement\s+closing\s+date|year-to-date|summary\s+of\s+account\s+activity|fees\s+charged|interest\s+charge\s+calculation|daily\s+balance)/i.test(
      clean
    )
  ) {
    return true;
  }
  if (/^total\s+for\s+/i.test(clean)) return true;
  return false;
}

function isSecondaryDetailLine(line: string): boolean {
  const clean = line.replace(/\t+/g, ' ').trim();
  if (!clean) return true;
  // Phone numbers, city/state ZIP, reference lines, foreign currency lines
  if (/^\d{3}[-.\s]\d{3}[-.\s]\d{4}$/.test(clean)) return true;
  if (/^(ref|reference|order|roc|confirmation)\s*[:#]?\s*[a-z0-9-]+/i.test(clean)) return true;
  if (/^[A-Z\s]+,\s*[A-Z]{2}\s*\d{5}(-\d{4})?$/.test(clean)) return true;
  if (/^(foreign\s+spend|exchange\s+rate|currency\s+conversion|process\s+date|posted\s+date)/i.test(clean)) {
    return true;
  }
  return false;
}

// ===== 5. Universal Pure PDF Line Parser =====

export function parseUniversalPdfLines(
  rawLines: string[],
  options?: {
    accountType?: Account['type'];
    rules?: MerchantRule[];
    activeCategories?: string[];
  }
): PdfStatementParseResult {
  const lines = rawLines.map((l) => l.trim()).filter(Boolean);
  const rules = options?.rules ?? [];
  const activeCategories = options?.activeCategories ?? [];
  const periodHint = inferStatementPeriodFromLines(lines);

  const joinedUpper = lines.slice(0, 60).join(' ').toUpperCase();
  const isCreditCard =
    options?.accountType === 'credit' ||
    (options?.accountType !== 'cash' &&
      /\b(AMERICAN EXPRESS|AMEX|CHASE SAPPHIRE|CAPITAL ONE|CREDIT CARD|MINIMUM PAYMENT DUE|AVAILABLE CREDIT|CREDIT LIMIT|NEW CHARGES)\b/.test(
        joinedUpper
      ));

  let activeSection: SectionMode = 'neutral';

  // First pass: collect candidate rows (with multi-line stitching!)
  interface CandidateRow {
    date: string;
    description: string;
    amounts: ExtractedAmountToken[];
    section: SectionMode;
  }

  const candidates: CandidateRow[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check section header transitions
    const sec = detectSectionHeader(line);
    if (sec) {
      activeSection = sec;
      continue;
    }

    if (isBoilerplateLine(line)) continue;

    const dateMatch = matchLeadingDate(line, periodHint);
    if (!dateMatch) continue;

    let desc = dateMatch.rest.replace(/\t+/g, ' ').trim();
    if (isBoilerplateLine(desc)) continue;

    let amounts = extractCurrencyAmounts(dateMatch.rest);

    // Multi-line transaction stitching (look ahead up to 4 lines if no amount on date line)
    if (amounts.length === 0) {
      const descParts: string[] = desc ? [desc] : [];
      for (let look = 1; look <= 4 && i + look < lines.length; look++) {
        const nextLine = lines[i + look];
        if (detectSectionHeader(nextLine)) break;
        if (isBoilerplateLine(nextLine)) break;
        if (matchLeadingDate(nextLine, periodHint)) break;

        const nextAmounts = extractCurrencyAmounts(nextLine);
        if (nextAmounts.length > 0) {
          amounts = nextAmounts;
          // Append non-amount description portion of the amount line if present
          const stripped = nextLine
            .slice(0, nextAmounts[0].index)
            .replace(/\t+/g, ' ')
            .trim();
          if (stripped && !isSecondaryDetailLine(stripped)) {
            descParts.push(stripped);
          }
          i += look; // advance past stitched lines
          break;
        } else if (!isSecondaryDetailLine(nextLine)) {
          descParts.push(nextLine.replace(/\t+/g, ' ').trim());
        }
      }
      desc = descParts.join(' ').replace(/\s+/g, ' ').trim();
    } else {
      // Strip amount tokens from description cleanly
      desc = dateMatch.rest
        .slice(0, amounts[0].index)
        .replace(/\t+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    if (amounts.length === 0 || !desc) continue;
    if (isBoilerplateLine(desc)) continue;

    candidates.push({
      date: dateMatch.date,
      description: desc,
      amounts,
      section: activeSection,
    });
  }

  // Disambiguate 2+ amounts on a row (drop running Balance column!)
  // Heuristic: when rows have >=2 amounts, prefer the leftmost (transaction) amount
  // when checking/bank statement or when rightmost looks like a running balance.
  const transactions: ParsedPdfTransaction[] = [];

  for (const cand of candidates) {
    let chosen: ExtractedAmountToken;
    if (cand.amounts.length >= 2) {
      chosen = cand.amounts[0];
    } else {
      chosen = cand.amounts[0];
    }

    const cleanMerchant = cleanRawMerchantName(cand.description) || cand.description;
    const ruleHit = matchMerchantRule(cand.description, cleanMerchant, rules);
    const isCcPmt = isCreditCard && isCreditCardPaymentDescription(cand.description, cleanMerchant);

    let importRole: ImportTransactionRole;
    let type: 'expense' | 'income';
    let isReimbursement = false;
    let reimbursementNote: string | undefined;

    if (isCcPmt) {
      importRole = 'payment';
      type = 'income';
    } else if (isCreditCard) {
      const isCreditOrRefund =
        cand.section === 'credits' || chosen.isNegative || chosen.isCr;
      if (isCreditOrRefund) {
        importRole = 'refund';
        type = 'income';
        isReimbursement = true;
        reimbursementNote = 'Credit card refund / credit';
      } else {
        importRole = 'expense';
        type = 'expense';
      }
    } else {
      // Checking / Savings / Bank account
      if (cand.section === 'credits' || chosen.isCr) {
        importRole = 'income';
        type = 'income';
      } else if (chosen.isNegative) {
        importRole = 'expense';
        type = 'expense';
      } else {
        importRole = 'expense';
        type = 'expense';
      }
    }

    const category =
      importRole === 'payment'
        ? 'Transfer'
        : ruleHit?.category ||
          inferCategoryFromMerchant(
            cand.description,
            cleanMerchant,
            importRole === 'refund' ? 'expense' : type,
            activeCategories
          );

    transactions.push({
      date: cand.date,
      rawDescription: cand.description,
      cleanMerchant,
      amount: chosen.amount,
      type,
      category,
      matchedByRule: Boolean(ruleHit),
      knownMerchant: Boolean(ruleHit),
      isReimbursement: isReimbursement || undefined,
      reimbursementNote,
      importRole,
    });
  }

  return {
    transactions,
    extractedLines: lines,
    detectedAccountType: isCreditCard ? 'credit' : 'bank',
    inferredPeriodEnd: periodHint
      ? { year: periodHint.endYear, month: periodHint.endMonth, day: periodHint.endDay }
      : undefined,
    errorKind: transactions.length === 0 ? 'no_transactions' : undefined,
    errorMessage:
      transactions.length === 0
        ? 'No transactions were detected in this PDF layout. Expand "View Extracted PDF Lines" below to inspect what was read, or try exporting a CSV from your bank.'
        : undefined,
  };
}

// ===== 6. Browser pdfjs-dist Coordinate Extractor =====

export async function extractPdfStatementWithCoordinates(
  file: File,
  options?: {
    accountType?: Account['type'];
    rules?: MerchantRule[];
    activeCategories?: string[];
  }
): Promise<PdfStatementParseResult> {
  try {
    const pdfjs = await import('pdfjs-dist');
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
    const doc = await loadingTask.promise;

    const allLines: string[] = [];
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const items: PdfRawItem[] = [];
      for (const rawItem of textContent.items as Array<{
        str?: string;
        transform?: number[];
        width?: number;
        height?: number;
      }>) {
        if (typeof rawItem.str !== 'string' || !Array.isArray(rawItem.transform)) continue;
        items.push({
          str: rawItem.str,
          x: rawItem.transform[4] ?? 0,
          y: rawItem.transform[5] ?? 0,
          width: rawItem.width ?? 0,
          height: rawItem.height ?? 10,
        });
      }
      const reconstructed = reconstructLinesFromPdfItems(items);
      for (const line of reconstructed) {
        allLines.push(line.text);
      }
    }

    const totalChars = allLines.join('').replace(/\s+/g, '').length;
    if (totalChars < 40) {
      return {
        transactions: [],
        extractedLines: allLines,
        detectedAccountType: options?.accountType === 'credit' ? 'credit' : 'bank',
        errorKind: 'scanned_image',
        errorMessage:
          "This PDF appears to be a scanned image without selectable text. Download your bank's digital statement PDF or CSV export instead.",
      };
    }

    return parseUniversalPdfLines(allLines, options);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const name = err instanceof Error ? err.name : '';
    if (name === 'PasswordException' || /password/i.test(msg)) {
      return {
        transactions: [],
        extractedLines: [],
        detectedAccountType: options?.accountType === 'credit' ? 'credit' : 'bank',
        errorKind: 'password_protected',
        errorMessage:
          'This PDF is password-protected. Please unlock/remove the password or download a CSV statement export from your bank before importing.',
      };
    }
    return {
      transactions: [],
      extractedLines: [],
      detectedAccountType: options?.accountType === 'credit' ? 'credit' : 'bank',
      errorKind: 'no_transactions',
      errorMessage: `Could not read PDF file locally (${msg || 'unknown error'}). Try uploading a CSV export from your bank.`,
    };
  }
}
