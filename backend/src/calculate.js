import { categories } from "./categories.js";

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// === CALC_ENGINE_START (canonical VAT/TDS bill engine — keep in sync with index.html and mobile.html) ===
// Bangladesh government-bill model:
//   price P = contracted amount, VAT-exclusive;
//   VAT = vatRate% x P   (statutory VAT, charged on the price)
//   TDS = taxRate% x P   (income tax deducted at source, withheld from the price)
//   invoice total (gross) = P + VAT
//   total deduction       = VAT + TDS   (both remitted to NBR)
//   payable to the party  = P - TDS     = gross - total deduction
// - gross / category modes: input bill = price -> build the invoice
// - vendor mode: input bill = VAT-inclusive invoice total -> price = bill / (1 + VAT%)
// Money is rounded half-up to 2 decimals; vendor mode reconciles exactly so
// price + VAT === invoice total and payable + total deduction === gross.
function calcRound2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeBillCalculation(input) {
  const mode = ["gross", "vendor", "category"].includes(input?.mode) ? input.mode : "gross";
  const bill = calcRound2(Number(input?.bill));
  const vatRate = calcRound2(Number(input?.vatRate));
  const taxRate = calcRound2(Number(input?.taxRate));

  if (!Number.isFinite(bill) || bill <= 0) return null;
  if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100) return null;
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return null;

  let price;
  let vatAmount;
  let taxAmount;
  let grossAmount;

  if (mode === "vendor") {
    // The vendor bill already includes VAT; income tax is withheld from the price.
    price = calcRound2(bill / (1 + vatRate / 100));
    vatAmount = calcRound2(bill - price); // exact: price + VAT === bill
    taxAmount = calcRound2(price * taxRate / 100);
    grossAmount = bill;
  } else {
    price = bill;
    vatAmount = calcRound2(price * vatRate / 100);
    taxAmount = calcRound2(price * taxRate / 100);
    grossAmount = calcRound2(price + vatAmount);
  }

  const totalDeduction = calcRound2(vatAmount + taxAmount);
  const payableAmount = calcRound2(price - taxAmount);

  return {
    mode,
    bill,
    vatRate,
    taxRate,
    price,
    vatAmount,
    taxAmount,
    totalDeduction,
    grossAmount,
    payableAmount,
    categoryName: input?.categoryName || "",
    calculatedAt: new Date().toISOString()
  };
}
// === CALC_ENGINE_END ===

export function validateCalculationPayload(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid payload" };
  }

  const mode = payload.mode;
  if (!["gross", "vendor", "category"].includes(mode)) {
    return { ok: false, error: "mode must be gross, vendor, or category" };
  }

  const bill = Number(payload.bill);
  if (!Number.isFinite(bill) || bill <= 0 || bill > 10000000) {
    return { ok: false, error: "bill must be > 0 and <= 10000000" };
  }

  let vatRate = Number(payload.vatRate);
  let taxRate = Number(payload.taxRate);

  if (mode === "category") {
    const category = categories.find((item) => item.code === payload.categoryCode);
    if (!category) {
      return { ok: false, error: "categoryCode is required for category mode" };
    }
    vatRate = category.vatRate;
    taxRate = category.taxRate;
  }

  if (!Number.isFinite(vatRate) || !Number.isFinite(taxRate)) {
    return { ok: false, error: "vatRate and taxRate must be valid numbers" };
  }

  if (vatRate < 0 || vatRate > 100 || taxRate < 0 || taxRate > 100) {
    return { ok: false, error: "vatRate and taxRate must be between 0 and 100" };
  }

  return {
    ok: true,
    data: {
      mode,
      bill: round2(bill),
      vatRate: round2(vatRate),
      taxRate: round2(taxRate),
      categoryCode: payload.categoryCode || null
    }
  };
}

export function calculate(payload) {
  const result = computeBillCalculation(payload);
  if (!result) return null;
  return { ...result, categoryCode: payload.categoryCode || null };
}
