# Easy Budget App — Input and Output Testing
**Contributor:** Marvin | CSC330

## Automated unit tests
Run from the project root using Node.js 22 (or another supported Node version with node:test):

```sh
node --check app.js
node --test test/budget-validation.test.js
```

Actual results in the supplied project copy, Node v22.16.0: syntax check passed; 9 tests passed, 0 failed. No external packages or database are required for these unit tests. They test the exported functions, not HTTP routes or database writes.

| Test group | Expected output | Actual |
| --- | --- | --- |
| Valid money including minimum and maximum | Parsed numeric amount | Pass |
| Invalid money, arrays, overflow, negative and sub-cent values | null | Pass |
| Expected income zero and missing input | Explicit zero accepted; blanks rejected | Pass |
| Valid income description | Trimmed description and amount | Pass |
| Invalid descriptions and amounts | null | Pass |
| Registration normalization | Trimmed name, lowercased email, unchanged password | Pass |
| Invalid registration fields | valid=false | Pass |
| Invalid and valid deletion IDs | Correct boolean result | Pass |
| Empty and decimal income totals | 0, 0.30 and 176.00 | Pass |

## Manual integration and acceptance tests (not yet executed)
Prerequisites: install the project's dependencies (`npm ci`), configure a local test PostgreSQL database and SESSION_SECRET in .env, ask the database owner to initialize the schema, and run `npm start`. Do not use production data. Open http://localhost:3000 and use fresh test accounts A and B. Use an HTTP client or browser developer tools to submit invalid values that HTML validation normally blocks. Verify database state with the database owner or through dashboard refreshes.

| ID | Input / action | Expected output | Actual |
| --- | --- | --- | --- |
| IT-01 | Register A with valid name/email/password | Redirect to profile, session established | Not run |
| IT-02 | Register with blank name, malformed email or short password | HTTP 400, helpful error, no new user | Not run |
| IT-03 | Register duplicate email | HTTP 409, existing account unchanged | Not run |
| IT-04 | Incorrect login password | HTTP 401, no authenticated session | Not run |
| IT-05 | Add Paycheck 100.25, Gift 50.75 | Both entries visible, total $151.00 | Not run |
| IT-06 | Add income with blank description, zero, -5, abc, or 0.001 | HTTP 400, existing entries and total unchanged | Not run |
| IT-07 | Set expected income to 250.50, then 0 | Dashboard displays $250.50, then $0.00 | Not run |
| IT-08 | Submit blank expected income after setting 250.50 | HTTP 400, prior estimate preserved | Not run |
| IT-09 | Delete Gift from A | Remaining total $100.25 | Not run |
| IT-10 | Delete with ID abc or 2147483648 | HTTP 400, no deletion | Not run |
| IT-11 | Sign in as B; submit deletion using A's entry ID | HTTP 404, A's entry unchanged; B sees only own data | Not run |
| IT-12 | Sign out and request / or POST /income | Redirect to /signin; no write | Not run |
| IT-13 | Submit description containing HTML tags | Display literal text, no script execution | Not run |
| IT-14 | Simulate database failure in a disposable test environment | Generic HTTP 500, no stack trace in response | Not run |
| IT-15 | Test the workflow in Chrome, Firefox, Safari and mobile viewport | Usable layout and correct form output | Not run |
| IT-16 | Measure page and standard query response times | SRS targets: <3 s pages, <500 ms standard API responses | Not run |

SRS-specific checks for Google OAuth, seven-day session persistence, 30-day inactivity expiry and deployed HTTPS are pending team implementation/verification. Broader weekly spending and time-frame budgeting workflows require agreed feature requirements before acceptance testing. No integration, browser, performance or production-deployment test is claimed as passed.
