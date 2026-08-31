# LocalBizOS — Product Gap & Execution Matrix

Goal: beat category incumbents through privacy-first AI, speed, UX, and deeper workflows—not by copying UI.

## Current competitive baseline (Aug 2026)
Incumbents already cover GST/non-GST billing, inventory, barcode, batch/expiry, serial/IMEI, godowns, receivables/payables, ledgers, GST reports, returns, recurring billing, POS, Tally export, online stores, staff/payroll, audit/activity tracking and purchase OCR.

## P0 — must be excellent
- Billing: GST/non-GST, quotations, proforma, challans, PO, returns, credit/debit notes, thermal/A4 themes.
- Inventory: variants, barcode, batch/expiry, serial/IMEI, stock adjustments/transfers, godowns, valuation modes.
- Parties: customer/supplier ledger, ageing, opening balances, payment-in/out discounts.
- Money: cash/bank/UPI accounts, transfers, reconciliation-ready ledger, daily closing.
- Reports: P&L, stock valuation/movement, ageing, party/item profitability, GST preparation, CSV/PDF/Tally export.
- Reliability: audit trail, backups/export, role permissions, immutable transaction history where appropriate.

## Differentiators
1. Private LocalBiz AI: WebGPU model runs in-browser; business data need not leave device for model inference.
2. AI Command Center: ask in Bengali/Banglish/English; explain numbers with source cards.
3. Confirm-before-write AI actions: draft invoice, purchase, reminder, stock adjustment; preview diff then owner confirms.
4. Predictive cockpit: low-stock risk, unusual expense, collection priority, cash pressure, margin warnings.
5. Smart purchase inbox: local OCR where feasible + review screen + one-tap purchase/stock update.
6. Business-specific memory: preferences, frequent customers/items and workflows stored locally and editable/resettable.
7. Premium adaptive workspace: compact/comfortable density, dashboard widget customization, command palette, keyboard/mobile quick actions.
8. Offline-first queue: core billing and lookup remain usable through connectivity interruptions; sync architecture can be added separately.

## P1
- Barcode label designer with saved sizes/fields.
- Invoice/thermal designer with saved templates.
- Multiple godowns + transfer history.
- Batch/expiry + serial/IMEI lifecycle.
- Payment-in discount without mutating original invoice.
- Stock valuation: purchase/sale price × with/without tax.
- Receivable/payable ageing and collection priority.
- Bulk item edit/import/export.
- Recurring invoices and reminders.
- User roles + activity timeline.

## P2
- POS mode and fast barcode checkout.
- Staff/attendance/payroll.
- Loyalty/rewards.
- Optional storefront.
- Multi-business/multi-branch sync architecture.
- Official e-Invoice/e-Way/GST submission only after compliant provider/API integration; never label preparation data as filed.

## AI safety/accounting contract
AI may read authorized business context and prepare drafts. Any operation that changes accounting, tax, payment, inventory or party balances must show a preview and require explicit confirmation. The model must never invent business facts or claim a filing/payment/action succeeded without application confirmation.
