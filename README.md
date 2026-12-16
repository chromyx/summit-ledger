# Summit · Monthly spending

Run `npm ci`, then `npm start`. Set `SUMMIT_OPENING={"all":0,"eur":0}` in the ignored `.env.opening` file with your own opening balances. Open [the local preview](http://127.0.0.1:4193). Run `npm test` to verify the ledger and receipt parser.

- Log the 50,000 ALL Eda Dental and 40,000 ALL FREDI paychecks when received. The presets fill the form and wait for Save.
- Log expenses manually or scan a receipt photo. Review the suggested total and date before saving. Scanning uses local browser assets for Albanian and English. Only the confirmed entry goes to the ledger. EUR entries use the ALL equivalent you enter.
- Austria starts with your privately configured balance. From January 2027, up to 50,000 ALL of income logged per month counts toward Austria first. The ledger records the lock. Bank transfers are done separately. Both regular paychecks give a planned allowance of 40,000 ALL.
- After the month ends, review the balance and optionally add some of what is left to Austria. Add a note if you plan to spend the rest on travel. Closing freezes the month. Each month starts with its own allowance.

The local preview has its own `local.sqlite`. It can read the current tracker format if pointed at a **copy** of an existing database using `SUMMIT_SIMPLE_DB`. Prior income and expenses still appear. Old bank balances and savings allocations are excluded from the new starting balance.

For a private hosted instance, configure the existing Worker with a D1 binding named `DB`, the schema in `schema.sql`, `public` as the run-Worker-first `ASSETS` binding, and a `LEDGER_PASSWORD` secret. Set a `SUMMIT_OPENING` secret to a JSON object with the numeric `all` and `eur` opening balances. Run `npm ci` before packaging the assets. The revised Worker computes monthly locks from logged income and needs no scheduled job.
