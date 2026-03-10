# DMS — Document Management System

Ứng dụng quản lý bản vẽ kỹ thuật (Shop Drawing) full-stack được xây dựng bằng **Next.js 16 + PostgreSQL (Prisma 7) + JWT + Local File Storage**.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend + API | Next.js 16 (App Router, TypeScript) |
| Styling | Tailwind CSS |
| Database | PostgreSQL + Prisma ORM v7 |
| Auth | JWT (jose) + bcrypt |
| File Storage | Local filesystem |
| PDF Compare | pdfjs-dist (client-side canvas pixel diff) |
| ZIP download | archiver |

---

## Setup & Installation

### 1. Prerequisites
- Node.js ≥ 20
- PostgreSQL running locally (default port 5432)

### 2. Configure environment
Edit `.env`:
```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/dms_db?schema=public"
JWT_SECRET="your-long-random-secret-here"
STORAGE_ROOT="./storage"
```

### 3. Install dependencies
```bash
npm install
```

### 4. Create database & run migrations
```bash
# Create the database (run once)
createdb dms_db

# Run migrations (creates all tables)
npx prisma migrate dev --name init
```

### 5. Run development server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── auth/             login / logout / me / register
│   │   ├── files/            Protected PDF serving
│   │   ├── projects/         CRUD + Members + Drawings
│   │   └── users/search/     Find user by email
│   ├── login/                Sign in page
│   ├── register/             Register page
│   └── projects/
│       ├── page.tsx          Projects list
│       └── [id]/page.tsx     Dashboard + Submit + Compare + Members
├── components/
│   ├── DrawingTable.tsx      Dashboard table
│   ├── Navbar.tsx
│   ├── ProtectedRoute.tsx
│   ├── SubmitForm.tsx        Smart submit form
│   └── Toast.tsx
├── context/AuthContext.tsx   Auth state
└── lib/
    ├── apiResponse.ts        API helpers
    ├── auth.ts               JWT utilities
    ├── fileStorage.ts        File path logic
    ├── prisma.ts             DB client
    └── projectAuth.ts        Role checks
```

---

## File Storage Structure

```
storage/projects/{id}/Internal/Shop Drawing/
  Elevation/            {name}_RevA_IFA.pdf
  Marking Plan/{level}/ {name}_RevA_IFC.pdf
  Panel/{level}/
  Column/{level}/
  Connection Detail/{level}/
```

---

## API Reference

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/api/auth/register` | — | Register |
| POST | `/api/auth/login` | — | Login → JWT cookie |
| GET | `/api/auth/me` | User | Current user |
| GET | `/api/projects` | User | List projects |
| POST | `/api/projects` | User | Create + auto-admin |
| GET | `/api/projects/:id/drawings` | Member | Dashboard |
| **POST** | `/api/projects/:id/drawings/submit` | Editor+ | **Submit drawing** |
| GET | `/api/projects/:id/drawings/:name/history` | Member | Revisions |
| GET | `/api/projects/:id/drawings/download-all` | Member | ZIP download |
| POST | `/api/projects/:id/members` | Admin | Add member |
| PUT | `/api/projects/:id/members/:uid` | Admin | Change role |

---

## Roles

| Action | viewer | editor | admin |
|---|---|---|---|
| View & download | ✅ | ✅ | ✅ |
| Submit drawings | ❌ | ✅ | ✅ |
| Manage members | ❌ | ❌ | ✅ |
| Delete project | ❌ | ❌ | ✅ |

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
