# ApplyFlow

ApplyFlow is a browser-local job application tracker built with Next.js App Router, TypeScript, Tailwind CSS, and Lucide React.

## Local setup

Install Node.js 20.9 or later and npm, then run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The workspace starts with fictional applications. No environment variables, authentication, or backend services are required.

## Milestone features

- Dashboard with summary cards, recent applications, and upcoming follow-ups.
- Searchable application table with status and work arrangement filters and date, company, and position sorting.
- Add, edit, and delete applications. The form warns about matching company and job ID combinations, or matching company and position when either record lacks a job ID. You can confirm and save intentional duplicates.
- Resume version labels with counts of associated applications, and a follow-up view with due and upcoming dates.
- System, light, and dark appearance settings.

Applications and appearance preferences are saved in browser local storage for the current site and browser profile. Clearing site data restores the fictional starter workspace on the next visit. Use fictional values in the contact fields. The Resume Library tracks version labels only.

## Validation

```sh
npm run lint
npm run typecheck
npm run build
```

After a successful build, run `npm start` to serve the production build locally.
