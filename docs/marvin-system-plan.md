# Easy Budget App — System Planning
**Contributor:** Marvin | CSC330

## 1.1 Problem statement (proposed SRS text)
Students who balance employment and coursework need a straightforward way to track income and plan spending. Existing banking tools do not always make expected income and available budgeting information easy to understand, making it harder to make timely financial decisions.

## 1.2 Solution overview (proposed SRS text)
Easy Budget App provides a web-based dashboard where users can record income, remove incorrect income entries and set expected income. The planned application helps users create budgets across time frames and review weekly spending; those broader features are not present in the supplied code snapshot.

## 3. Functional and non-functional requirements (proposed)
| ID | Requirement | Current scope |
| --- | --- | --- |
| FR-01 | Registered users can authenticate and access a private dashboard. | Existing email/password authentication; SRS Google OAuth is not implemented. |
| FR-02 | Authenticated users can record positive income with a nonempty description. | Existing workflow; strengthened server validation. |
| FR-03 | The dashboard displays the user's entries, total recorded income and expected income. | Existing workflow; improved cent-based total calculation. |
| FR-04 | Users can remove their own income entries only. | Existing ownership filter; added ID validation. |
| FR-05 | Users can set expected income to a nonnegative dollar amount. | Existing workflow; reject blank and malformed values. |
| FR-06 | Users receive a helpful error for invalid input. | Existing messages and added generic server error handling. |
| NFR-01 | Page loads under 3 seconds; standard API responses under 500 ms. | SRS target, not measured. |
| NFR-02 | Validate input, protect private data and prevent common web vulnerabilities. | Partial; HTTPS, CSRF and full security verification remain open. |
| NFR-03 | Responsive UI and clear navigation and error messages. | SRS target, not verified across browsers. |

## 4.4 System architecture
Current implementation:

```text
Browser / HTML forms
        | HTTP requests
        v
Express application (app.js)
        |-- express-session / requireLogin
        |-- validation and income calculations (lib/budget-validation.js)
        |-- parameterized queries (pg)
        |       v
        |   PostgreSQL (users, income_entries)
        v
EJS templates -> HTML response -> Browser
```

The supplied application combines routing and controller logic in app.js. The new module separates validation and calculation from routing without rewriting the shared architecture. The SRS proposes MVC with Nginx, PM2, GCP and Passport/Google OAuth; the snapshot does not establish that these deployment/authentication components are working.

Request flow: browser submits a form; Express parses it; protected routes verify the session; validation rejects invalid input before writes; parameterized SQL uses the logged-in user ID; successful updates redirect to the dashboard; EJS renders refreshed results. Unexpected server errors return a generic response instead of internal details.

## 5. Implementation plan (Marvin's proposed scope)
| Sprint | Contribution | Deliverable |
| --- | --- | --- |
| 1 | Define goals, system flow, and responsibilities | System plan |
| 2 | Implement income validation and calculation logic | Reusable backend module |
| 3 | Integrate input checks and error handling with existing routes | Targeted app.js changes |
| 4 | Run unit tests and prepare integration/acceptance tests | Test file and test plan |

## Coordination boundaries
- Richard retains database design, visualizations and frontend styling.
- Ayden retains REST API, EJS templates and SQL; backend work overlaps, so coordinate changes to app.js before merging.
- No database schema, SQL query text, EJS templates, CSS, package dependencies, or authentication mechanism changed by this contribution.
- Confirm whether Google OAuth and session-duration requirements are still mandatory. They are not implemented here, and the SRS leaves core feature stories and section 5.2 task breakdown incomplete.
- Confirm the proposed validation rule (up to two decimal places, positive actual income and nonnegative expected income) with the team. It matches the supplied form steps and commented NUMERIC(12,2) schema, but the live schema was not inspected.
