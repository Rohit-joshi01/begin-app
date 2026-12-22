# Begin Backend Modular Monolith Architecture

## 1. Overview

The Begin backend is organized as a feature-based **Modular Monolith**. Related controllers, services, database queries and routes live together in one module per feature, while the whole application stays a single deployable unit.

It is written in TypeScript and run directly with `tsx`, so there is no build step. Data is stored in [Turso](https://turso.tech) (libSQL, a hosted SQLite) through Drizzle ORM.

---

## 2. Directory Structure

```text
begin-app/
├── src/
│   ├── modules/                       # One folder per feature
│   │   ├── auth/                      # Signup, login, Google sign-in, session
│   │   ├── onboarding/                # Role selection, profile setup, companion
│   │   ├── profiles/                  # Builder profiles, past work, privacy
│   │   ├── startups/                  # Ventures, team, open roles, milestones
│   │   ├── discovery/                 # Directory search, follow, shortlist, matches
│   │   ├── people/                    # People list and profiles for the web app
│   │   ├── posts/                     # Post creation page and post storage
│   │   └── home/                      # Root dashboard
│   │
│   ├── database/                      # Everything about Turso
│   │   ├── client.ts                  # Connecting, getDb(), check that tables exist
│   │   ├── run-query.ts               # Turns database errors into safe messages
│   │   ├── sql-helpers.ts             # Shared SQL for searching and JSON lists
│   │   ├── schema/                    # Table definitions and their relations
│   │   └── migrations/                # Generated SQL, applied by db:migrate
│   │
│   ├── infrastructure/                # External systems & technical plumbing
│   │   ├── database/seed.ts           # Sample campus accounts and startups
│   │   ├── email/                     # Resend email client
│   │   ├── external-services/         # Google OAuth API exchange
│   │   └── storage/                   # Multer file upload configs
│   │
│   ├── middleware/                    # Session, request validation, error handling
│   ├── config/env.ts                  # Validated environment variables
│   ├── shared/                        # Constants, errors, types, utils, helpers
│   ├── types/ambient.d.ts             # Type declarations for untyped packages
│   ├── app.ts                         # Express application setup
│   └── server.ts                      # Server lifecycle & graceful shutdown
│
├── shared/                            # Schemas and college list shared with web/
├── tests/                             # Automated test suites
├── views/                             # EJS pages
├── public/                            # Static assets & uploads
├── web/                               # React Router web app (own package.json)
├── controllers/, routes/, services/,  # Backward-compatibility proxies that only
│   middlewares/, utils/, server.ts    #   re-export files from src/
├── database/                          # Seed command and connection proxy
├── drizzle.config.ts                  # Settings for the db:* commands
└── index.ts                           # Root entrypoint, starts src/server.ts
```

---

## 3. Module Responsibilities

Each feature module is self-contained and adheres to strict responsibility boundaries:

### Routes (`<feature>.routes.ts`)
- Defines HTTP endpoints and attaches middleware (`requireAuth`, `validate`, uploads).
- Contains no business or query logic.

### Controllers (`<feature>.controller.ts`)
- Reads the request, calls the service, and answers with JSON or an EJS page.
- Contains no direct database queries.

### Services (`<feature>.service.ts`)
- Houses the business rules, such as startup ownership and stealth mode.
- Independent of Express `req` and `res` objects.

### Repositories (`<feature>.repository.ts`)
- The only place in a module that queries the database.
- Returns plain objects, and wraps every query in `runQuery`.

### Validation (`<feature>.validation.ts`)
- Zod schemas for request bodies and queries, applied by the `validate` middleware.

### Module Entrypoint (`index.ts`)
- Exports the router, the service functions, and the repositories other modules may use.

---

## 4. Database

### Tables

| Table | Contents |
| :--- | :--- |
| `users` | Email, password hash, Google id |
| `profiles` | Builder profile, one per user |
| `startups` | Ventures with their open roles, milestones and invitations |
| `startup_members` | Who belongs to which startup |
| `follows`, `shortlists`, `blocks` | Connections between users and startups |
| `posts` | Feed posts |

### Conventions

- **Ids** are 24-character hex strings made by `generateId()`. They are called `_id` in code and `id` in the database.
- **Small lists and settings**, such as `skills`, `openRoles` and `privacy`, are stored as JSON inside their row. Dates in these lists are ISO strings.
- **Change JSON lists inside the UPDATE** with `withItem` and `withoutItem`. Reading a list and writing it back loses an item when two requests overlap.
- **Wrap every query in `runQuery`.** Raw database errors contain the SQL and its values, and must never reach the browser.
- **Write several rows together with `db.batch()`**, which saves all of them or none. Don't use `db.transaction()`, because it blocks the in-memory test database.
- **Call `profileRepository.refresh(userId)` after changing a profile outside its repository, or a startup's team.** It updates the completion percentage, the builder badge and the People search keys.

### Changing a table

1. Edit the table in `src/database/schema/`. Put new tables in `schema/index.ts` too.
2. Run `npm run db:generate` and read the new SQL file in `src/database/migrations/`.
3. Run `npm run db:migrate` to apply it, and commit the SQL file with your change.

Never edit a migration that others have already applied. Add a new one instead.

`npm run db:studio` opens the database in the browser, and `npm run db:check` checks the migration files.

---

## 5. How to Add a New Feature Module

To add a new feature (for example, `comments`):

1. **Add its table**, as described in "Changing a table".
2. **Create `src/modules/<feature>/`** with the repository, service, validation, controller and routes files described in section 3.
3. **Export the public interface** in `src/modules/<feature>/index.ts`.
4. **Mount the route in `src/app.ts`:**
   ```typescript
   import commentRoutes from "./modules/comments/index.ts";
   app.use("/api/comments", commentRoutes);
   ```
5. **Add tests in `tests/`** and list the new file in `vitest.config.js`.

---

## 6. Tests

- `npm test` checks route registration, EJS pages, validation and a full database run-through.
- `npm run test:unit` runs the Vitest suites.

No database has to be running. `tests/helpers/testDb.ts` gives each test an empty in-memory database with every migration applied, and `tests/setup.ts` hides your real settings, so Vitest suites can never touch real data.

---

## 7. Application Initialization vs Server Startup

- **`src/app.ts`** only configures Express: middleware, static files, views, routes and error handling. It does not connect to the database or listen, so tests can import it directly.
- **`src/server.ts`** connects to Turso, stops with a clear message if the tables don't exist yet, starts listening, and closes everything on `SIGTERM` and `SIGINT`.
- **`index.ts`** sits at the project root and starts `src/server.ts`. `npm start` and `npm run dev` use it.
