# Aptus

Smart task allocation for teams. Managers create projects and tasks (with the skills and levels each task needs), and Aptus ranks the team by skill match, availability and workload balance. Employees see their own tasks, week and availability.

Built for my BSc Software Engineering dissertation (University of Mauritius).

**Stack:** Next.js (App Router), Clerk (sign-in), Prisma + Neon (PostgreSQL).

## Run it locally

1. Install: `npm install`
2. Create a `.env` file in the project root:

   ```
   DATABASE_URL="postgresql://..."            # Neon connection string
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_..."
   CLERK_SECRET_KEY="sk_..."
   BOOTSTRAP_MANAGER_EMAIL="you@example.com"  # first manager, created on first sign-in
   ```

3. Create the tables: `npx prisma migrate dev`
4. Start: `npm run dev` and open http://localhost:3000

## Where things are

| Folder | What it is |
| --- | --- |
| `app/(manager)/` | Manager side: Dashboard, Projects (with Smart Allocate), Schedule, Team (with Skills) |
| `app/(employee)/` | Employee side: My week, My tasks, Availability, My profile |
| `lib/allocation.ts` | The scoring algorithm (skill match, availability, workload balance) |
| `lib/auth.ts` | Role checks: managers and employees can't open each other's pages |
| `prisma/schema.prisma` | Database tables |
| `proxy.ts` | Redirects signed-out visitors to the sign-in page |
