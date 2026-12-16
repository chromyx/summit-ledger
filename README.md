# Summit · Monthly spending

Run `npm ci`, then `npm start`. Set `SUMMIT_OPENING={"all":0,"eur":0}` in the ignored `.env.opening` file with your own opening balances. Open [the local preview](http://127.0.0.1:4193). Run `npm test` to verify the ledger and receipt parser.

- Log the 50,000 ALL Eda Dental and 40,000 ALL FREDI paychecks when received. The presets fill the form and wait for Save.
- Use **Add income** for paychecks and one-off money. The source starts on Other income; pick Eda Dental or FREDI (or use their presets), or choose a source under Bonus / winnings for prizes, bonuses and gifts. Bonus / winnings keep their own monthly total and increase the amount available to spend.
- Log expenses manually or scan a receipt photo. Review the suggested total and date before saving. Scanning uses local browser assets for Albanian and English. Only the confirmed entry goes to the ledger. EUR entries use the ALL equivalent you enter.
- Use **Move ALL** or **Move EUR** under Available to spend. Enter an amount and choose Austria or Travel/Fun. The rest stays available for spending. The monthly Austria goal is a guide.
- Use **+ / −** next to the ALL or EUR balance to add or remove an amount without retyping the whole balance. Each adjustment appears under **Expenses & income** with a green + or red −, and the month summary shows the net. Adjustments leave income, expense and category totals intact.
- Choose **Travel/Fun** as the payment source for an expense from that fund. Fund transfers show under Expenses & income and monthly totals. Travel/Fun balances carry into the next month.
- The €20,000 progress bar values ALL savings at Iliria 98’s dated EUR sell quote. The equivalent of spendable euros uses the EUR buy quote. Set `spendingAll` and `spendingEur` in `SUMMIT_OPENING` for the current unreserved balances. Set `balanceAfter` to the number of entries already included in those balances. Expenses remain in monthly history and the category breakdown.
- After the month ends, review the balance and record any extra amount you sent to Austria. Add a note if you plan to spend the rest on travel. Closing freezes the month. Each month starts with its own allowance.

The local preview has its own `local.sqlite`. It can read the current tracker format if pointed at a **copy** of an existing database using `SUMMIT_SIMPLE_DB`. Prior income and expenses still appear. Old bank balances and savings allocations are excluded from the new starting balance.

For a private hosted instance, configure the existing Worker with a D1 binding named `DB`, the schema in `schema.sql`, `public` as the run-Worker-first `ASSETS` binding, and a `LEDGER_PASSWORD` secret. Set a `SUMMIT_OPENING` secret to a JSON object with the numeric `all` and `eur` opening balances. Run `npm ci` before packaging the assets. The revised Worker computes monthly locks from logged income and needs no scheduled job.
