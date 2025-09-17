import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV } from "@stacks/transactions";

const ERR_NOT_OWNER = 100;
const ERR_INVALID_VAULT_ID = 101;
const ERR_INVALID_AMOUNT = 102;
const ERR_INVALID_CATEGORY = 103;
const ERR_INVALID_NOTES = 104;
const ERR_INVALID_MONTH = 105;
const ERR_INVALID_YEAR = 106;
const ERR_VAULT_ALREADY_EXISTS = 107;
const ERR_INVALID_BUDGET_LIMIT = 108;
const ERR_CATEGORY_NOT_SET = 109;
const ERR_OVERSPEND = 110;
const ERR_MAX_VAULTS_EXCEEDED = 111;

interface Vault {
  owner: string;
  createdAt: number;
  active: boolean;
}

interface Budget {
  monthlyLimit: number;
  currentSpent: number;
  resetMonth: number;
  resetYear: number;
}

interface Expense {
  amount: number;
  category: number;
  notes: string;
  timestamp: number;
}

interface Summary {
  totalSpent: number;
  categories: { u1: number; u2: number; u3: number; u4: number };
  remaining: number;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class BudgetVaultMock {
  state: {
    nextVaultId: number;
    maxVaults: number;
    vaults: Map<number, Vault>;
    vaultBudgets: Map<string, Budget>;
    vaultExpenses: Map<string, Expense>;
    vaultExpenseCount: Map<number, number>;
  } = {
    nextVaultId: 0,
    maxVaults: 500,
    vaults: new Map(),
    vaultBudgets: new Map(),
    vaultExpenses: new Map(),
    vaultExpenseCount: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextVaultId: 0,
      maxVaults: 500,
      vaults: new Map(),
      vaultBudgets: new Map(),
      vaultExpenses: new Map(),
      vaultExpenseCount: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
  }

  initVault(): Result<number> {
    if (this.state.nextVaultId >= this.state.maxVaults) return { ok: false, value: ERR_MAX_VAULTS_EXCEEDED };
    
    const vaultKey = this.caller;
    const existingVault = Array.from(this.state.vaults.values()).find(v => v.owner === this.caller);
    if (existingVault) return { ok: false, value: ERR_VAULT_ALREADY_EXISTS };
    
    const id = this.state.nextVaultId;
    this.state.vaults.set(id, { owner: this.caller, createdAt: this.blockHeight, active: true });
    this.state.nextVaultId++;
    return { ok: true, value: id };
  }

  addExpense(vaultId: number, amount: number, category: number, notes: string): Result<number> {
    const vault = this.state.vaults.get(vaultId);
    if (!vault || vault.owner !== this.caller) return { ok: false, value: ERR_NOT_OWNER };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (![1, 2, 3, 4].includes(category)) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (notes.length > 256) return { ok: false, value: ERR_INVALID_NOTES };
    
    const budgetKey = `${vaultId}-${category}`;
    const budget = this.state.vaultBudgets.get(budgetKey) || { monthlyLimit: 0, currentSpent: 0, resetMonth: 0, resetYear: 0 };
    
    if (budget.monthlyLimit > 0 && (budget.currentSpent + amount) > budget.monthlyLimit) {
      return { ok: false, value: ERR_OVERSPEND };
    }
    
    const count = this.state.vaultExpenseCount.get(vaultId) || 0;
    const newCount = count + 1;
    const expenseKey = `${vaultId}-${count}`;
    
    this.state.vaultExpenses.set(expenseKey, { amount, category, notes, timestamp: this.blockHeight });
    this.state.vaultExpenseCount.set(vaultId, newCount);
    
    const updatedBudget = { ...budget, currentSpent: budget.currentSpent + amount };
    this.state.vaultBudgets.set(budgetKey, updatedBudget);
    
    return { ok: true, value: newCount };
  }

  setBudget(vaultId: number, category: number, monthlyLimit: number): Result<boolean> {
    const vault = this.state.vaults.get(vaultId);
    if (!vault || vault.owner !== this.caller) return { ok: false, value: ERR_NOT_OWNER };
    if (![1, 2, 3, 4].includes(category)) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (monthlyLimit <= 0) return { ok: false, value: ERR_INVALID_BUDGET_LIMIT };
    
    const budgetKey = `${vaultId}-${category}`;
    const currentBudget = this.state.vaultBudgets.get(budgetKey) || { monthlyLimit: 0, currentSpent: 0, resetMonth: 0, resetYear: 0 };
    this.state.vaultBudgets.set(budgetKey, { monthlyLimit, ...currentBudget });
    return { ok: true, value: true };
  }

  getMonthlySummary(vaultId: number, month: number, year: number): Result<Summary> {
    if (month < 1 || month > 12) return { ok: false, value: ERR_INVALID_MONTH };
    if (year < 2020) return { ok: false, value: ERR_INVALID_YEAR };
    
    let totalSpent = 0;
    const categories: { u1: number; u2: number; u3: number; u4: number } = { u1: 0, u2: 0, u3: 0, u4: 0 };
    
    const count = this.state.vaultExpenseCount.get(vaultId) || 0;
    for (let i = 0; i < count; i++) {
      const expenseKey = `${vaultId}-${i}`;
      const expense = this.state.vaultExpenses.get(expenseKey);
      if (expense) {
        totalSpent += expense.amount;
        if (expense.category === 1) categories.u1 += expense.amount;
        if (expense.category === 2) categories.u2 += expense.amount;
        if (expense.category === 3) categories.u3 += expense.amount;
        if (expense.category === 4) categories.u4 += expense.amount;
      }
    }
    
    const budgetKey1 = `${vaultId}-1`; 
    const b1 = this.state.vaultBudgets.get(budgetKey1)?.monthlyLimit || 0;
    const budgetKey2 = `${vaultId}-2`; 
    const b2 = this.state.vaultBudgets.get(budgetKey2)?.monthlyLimit || 0;
    const budgetKey3 = `${vaultId}-3`; 
    const b3 = this.state.vaultBudgets.get(budgetKey3)?.monthlyLimit || 0;
    const budgetKey4 = `${vaultId}-4`; 
    const b4 = this.state.vaultBudgets.get(budgetKey4)?.monthlyLimit || 0;
    
    const totalBudget = b1 + b2 + b3 + b4;
    const remaining = totalBudget > 0 ? totalBudget - totalSpent : 0;
    
    return { ok: true, value: { totalSpent, categories, remaining } };
  }

  deactivateVault(vaultId: number): Result<boolean> {
    const vault = this.state.vaults.get(vaultId);
    if (!vault || vault.owner !== this.caller) return { ok: false, value: ERR_NOT_OWNER };
    this.state.vaults.set(vaultId, { ...vault, active: false });
    return { ok: true, value: true };
  }

  getVault(id: number): Vault | null {
    return this.state.vaults.get(id) || null;
  }

  isVaultActive(id: number): boolean {
    const vault = this.getVault(id);
    return vault ? vault.active : false;
  }
}

describe("BudgetVault", () => {
  let contract: BudgetVaultMock;

  beforeEach(() => {
    contract = new BudgetVaultMock();
    contract.reset();
  });

  it("initializes a vault successfully", () => {
    const result = contract.initVault();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const vault = contract.getVault(0);
    expect(vault?.owner).toBe("ST1TEST");
    expect(vault?.active).toBe(true);
  });

  it("rejects duplicate vault initialization", () => {
    contract.initVault();
    const result = contract.initVault();
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_VAULT_ALREADY_EXISTS);
  });

  it("adds an expense successfully", () => {
    contract.initVault();
    const result = contract.addExpense(0, 50, 1, "Groceries");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
    const expense = contract.state.vaultExpenses.get("0-0");
    expect(expense?.amount).toBe(50);
    expect(expense?.category).toBe(1);
    expect(expense?.notes).toBe("Groceries");
  });

  it("rejects add expense for invalid vault id", () => {
    const result = contract.addExpense(99, 50, 1, "Groceries");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_OWNER);
  });

  it("rejects add expense with invalid amount", () => {
    contract.initVault();
    const result = contract.addExpense(0, 0, 1, "Groceries");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AMOUNT);
  });

  it("rejects add expense with invalid category", () => {
    contract.initVault();
    const result = contract.addExpense(0, 50, 5, "Groceries");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CATEGORY);
  });

  it("rejects set budget with invalid limit", () => {
    contract.initVault();
    const result = contract.setBudget(0, 1, 0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_BUDGET_LIMIT);
  });

  it("deactivates vault successfully", () => {
    contract.initVault();
    const result = contract.deactivateVault(0);
    expect(result.ok).toBe(true);
    expect(contract.isVaultActive(0)).toBe(false);
  });

  it("rejects deactivate for non-owner", () => {
    contract.initVault();
    contract.caller = "ST2TEST";
    const result = contract.deactivateVault(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_OWNER);
  });

  it("parses notes with Clarity ascii", () => {
    const cv = stringAsciiCV("Test notes");
    expect(cv.value).toBe("Test notes");
  });

  it("rejects invalid month in summary", () => {
    contract.initVault();
    const result = contract.getMonthlySummary(0, 13, 2025);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MONTH);
  });

  it("rejects max vaults exceeded", () => {
    contract.state.maxVaults = 1;
    contract.initVault();
    const result = contract.initVault();
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_VAULTS_EXCEEDED);
  });
});