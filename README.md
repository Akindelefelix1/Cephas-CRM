# Cephas CRM UI

A responsive, TypeScript-first React UI based on the Cephas CRM software requirements document. Email account creation, sign-in, session restoration, and sign-out use Neon Managed Better Auth. Contacts load from and save to the deployed NestJS CRM API. Campaign, audit, and other preview areas remain browser-session data.

## Run locally

PS C:\Users\akind\Desktop\CRM PROJECT\CRM-BE> 
access the BE from herefoor all end to end wiring

audit the recent implementation for any gap, error and inconsistency and fix  them neatly

Audit the last implementationand check for any gap, error or inconsistency and fix them neatly

audit all the today's implementation for any gap, error or inconistency with the existing features and the newly implementated features and fix them neatly to be production ready


```sh
npm install
npm run dev
```

Create a production build with `npm run build`.

The frontend uses `https://cephas-crm-api.onrender.com` by default. Set `VITE_API_BASE_URL` to override it. Set `VITE_NEON_AUTH_URL` to the branch's Neon Auth Base URL locally and in the hosting provider's build environment. These are public client URLs; do not put `DATABASE_URL` or other server credentials in the Vite environment.

## Deploy to Render

This project is configured as a Render Static Site in `render.yaml`.

1. Push this project to a GitHub or GitLab repository. Include `package-lock.json` and `render.yaml`.
2. In Render, choose **New → Blueprint** and connect the repository.
3. Render reads `render.yaml`, runs `npm ci && npm run build`, and publishes `dist`.
4. When the deploy finishes, open the generated `onrender.com` URL. Render will redeploy when you push changes to the connected branch.

To configure the site manually instead, create a **Static Site** and use build command `npm ci && npm run build` and publish directory `dist`. Add a rewrite rule with source `/*` and destination `/index.html` for client-side navigation fallback.

When the API responds, its contact list replaces the illustrative sample contacts, and contact creation and edits persist through the API. If it is unreachable, the UI keeps sample data and displays an error notification. Audience and campaign data may still be preview data held in the browser session. Audit events and retention preferences are stored by the CRM API for the signed-in account.

## Included UI areas

- Dashboard with sample contact, campaign, delivery and engagement indicators
- Contacts with search, category and consent-status filters, sorting, selection, CSV export and add-contact flow
- CSV import with email validation, duplicate skipping and pending-by-default consent handling
- Static groups from selected contacts and dynamic audience drafts with editable filter conditions
- Email and SMS campaign lists, saved local drafts and submit-for-approval preview state
- Templates, scheduled campaigns and delivery/reporting views
- Settings for general workspace details, roles, consent/suppression and provider setup
- Scheduled campaign list/calendar views with cancel state shared with campaign lists
- Searchable CRM API audit log with actor details, CSV export, and expandable full event details
- Per-account automatic audit retention, set to 15 days by default and adjustable from 10 to 30 days in Security & privacy settings
- Lead management roadmap placeholder, matching the PRD's later-release scope

The displayed numbers, people and initial activity entries are illustrative sample data. UI actions are held in memory for the current session. Excel import, the drag-and-drop email editor, provider connections, real consent enforcement, server-side permissions and persistent audit events require backend implementation.
