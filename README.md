# 💰 Decentralized Budgeting Ledger

Welcome to a secure, transparent way to manage your personal finances on the blockchain! This Web3 project builds a decentralized budgeting app on the Stacks blockchain using Clarity smart contracts. Track expenses, set budgets, and maintain immutable records of your spending—all without centralized servers or privacy risks.

## ✨ Features

📊 **Immutable Expense Tracking** - Log every transaction with timestamps and categories for tamper-proof history  
💳 **Budget Categories** - Define and enforce budgets for groceries, entertainment, utilities, and more  
⚠️ **Over-Spend Alerts** - Get on-chain notifications when approaching or exceeding limits  
👥 **Shared Family Budgets** - Collaborate on household finances with multi-user approvals  
📈 **Spending Analytics** - Query historical data for insights and reports  
🔒 **Privacy Controls** - Owner-only access with optional public summaries  
💸 **Expense Splitting** - Divide shared costs among contributors fairly  

## 🛠 How It Works

**For Users**  
- Deploy your personal budgeting vault and initialize categories  
- Log expenses via `add-expense` with amount, category, and optional notes  
- Set monthly budgets with `update-budget` to define spending limits  
- View analytics using read-only functions like `get-category-summary`  

**For Shared Budgets**  
- Create a family vault with multiple approvers  
- Submit expenses for group approval via `propose-shared-expense`  
- Settle splits automatically with `execute-split` after consensus  

All data stays on-chain for full transparency and auditability. No more "lost receipts" or disputed spending!