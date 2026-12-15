// The starting chart of accounts every new shop gets. Used by prisma/seed-accounts.ts too.

// [code, name, type, isSystem] — system accounts are posted to automatically.
export const ACCOUNTS: [string, string, "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE", boolean][] = [
  ["1000", "Cash in Hand", "ASSET", true],
  ["1010", "bKash", "ASSET", true],
  ["1020", "Nagad", "ASSET", true],
  ["1030", "Rocket", "ASSET", true],
  ["1040", "Card / Bank", "ASSET", true],
  ["1100", "Accounts Receivable (Customer Due)", "ASSET", true],
  ["1200", "Inventory", "ASSET", true],
  ["2000", "Accounts Payable (Supplier Due)", "LIABILITY", true],
  ["3000", "Owner's Equity", "EQUITY", false],
  ["4000", "Sales Revenue", "INCOME", true],
  ["4100", "Other Income", "INCOME", false],
  ["5000", "Cost of Goods Sold", "EXPENSE", true],
  ["5100", "Shop Rent", "EXPENSE", false],
  ["5200", "Salary & Wages", "EXPENSE", false],
  ["5300", "Electricity & Utilities", "EXPENSE", false],
  ["5400", "Transport & Delivery", "EXPENSE", false],
  ["5500", "Marketing & Advertising", "EXPENSE", false],
  ["5600", "Mobile & Internet", "EXPENSE", false],
  ["5700", "Repair & Maintenance", "EXPENSE", false],
  ["5900", "Other Expense", "EXPENSE", false],
];
