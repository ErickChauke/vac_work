# Stock Management System

## Prerequisites

Software:

- Docker (options: Docker Desktop, Rancher Desktop, Podman)
- Node - version 24 or newer (check with `node --version`)

## Setup

Install dependencies:

```bash
npm install
```

Run the above command from the project root as well as in the frontend and backend directories.

Generate API client:

This will generate a json schema for the APIs in the back-end folder and generate a client in the front-end that will make use of these APIs based on the schema.

```bash
npm run api:gen
```

Start database:

```bash
npm run db:start
```

Wait for it to start, then setup Prisma:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed       # Add example inventory products and users
npm run prisma:studio     # Open database GUI
```

You should be able to check prisma studio for the database tables to have been created and populated.

## Start the application

Run the following command from the project root, this will run both the back-end and front-end development servers.

```bash
npm run dev
```

Access points:

- [Frontend: http://localhost:3001](http://localhost:3001)
- [Backend: http://localhost:3000](http://localhost:3000)

## Developer Onboarding (Manual Setup)

If the application displays a message stating you need to be onboarded or assigned a role, follow these steps in **Prisma Studio** (`npm run prisma:studio`):

1. **Assign an Office**:
   - Open the **Office** model to view available IDs.
   - Open the **User** model, find your entry (generally the last entry), and assign a valid `officeId`.
2. **Identify Role IDs**:
   - Open the **UserTypeEnum** model and note the IDs for `USER_MANAGER`, `PROCURER`, and `PACKER`.
3. **Update Your Primary Role**:
   - Open the **UserRole** model and locate the entry for your `userId` (this entry should currently have a `userTypeId` corresponding to `PENDING`).
   - Change that `userTypeId` to the ID for **USER_MANAGER**.
4. **Add Additional Roles**:
   - In the **UserRole** model, create **two new entries** using your `userId`.
   - Set the `userTypeId` for these two new entries to the IDs for **PROCURER** and **PACKER**.
   - Save changes. You are now fully onboarded.

### Managing Roles via the UI

Once you have assigned yourself the **USER_MANAGER** role using the steps above, you can manage roles for yourself or others directly within the application:

1. Navigate to the **All Assigned Users** page.
2. Locate the specific user entry you wish to modify.
3. Click the **Edit** (pencil) button.
4. Select or deselect roles from the dropdown menu as required.
5. Save the changes to update the user's permissions.

## Database Commands

```bash
npm run db:start     # Start PostgreSQL
npm run db:stop      # Stop PostgreSQL
npm run db:logs      # View database logs
npm run db:reset     # Delete all data and restart
```

## Prisma Commands

```bash
npm run prisma:generate   # Generate Prisma Client
npm run prisma:migrate    # Run migrations
npm run prisma:seed       # Seed database data
npm run prisma:studio     # Open database GUI
```
