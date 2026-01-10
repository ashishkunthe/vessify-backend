Vessify - Backend (Transaction Extraction API)

This is the backend service for the Vessify Internship Coding Assignment.
It provides secure authentication, organization-scoped data isolation, transaction extraction from raw bank statement text, and paginated transaction retrieval.

Core Idea

The backend exposes APIs that:

1>Authenticate users using JWT
2>Automatically create an organization per user
3>Parse unstructured bank statement text into structured transactions
4>Enforce strict multi-tenancy using organization-level isolation
5>Support scalable transaction fetching with pagination

Tech Stack

Runtime: Node.js
Framework: Express.js
Language: TypeScript
Database: PostgreSQL
ORM: Prisma
Auth: JWT (custom implementation)
Validation: Zod
Testing: Postman (manual)

Clone the repository
git clone <your-backend-repo-url>
cd backend

Install dependencies
npm install

Environment variables

Create a .env file in the root:

DATABASE_URL=postgresql://user:password@localhost:5432/vessify
JWT_SECRET=supersecretjwtkey
PORT=5000

Database setup

Generate Prisma client:

npx prisma generate

Run migrations:

npx prisma migrate dev

(Optional) Open Prisma Studio:

npx prisma studio

Start the server
npm run dev

Server runs on:

http://localhost:5000

Database Schema (High-Level)

User
id, email, password

Organization
id, name, userId (1 user = 1 organization)

Transaction
id, userId, organizationId
date, description, amount, currency
confidence, rawText, createdAt
All transactions are strictly scoped to an organization.

Authentication Flow
Register
POST /auth/register

Creates:
User
Organization linked to user
JWT containing userId and orgId

Login
POST /auth/login

Returns:

JWT with userId and orgId
Auth Middleware
Verifies JWT
Injects req.userId and req.orgId
Ensures organization-level isolation on all protected routes

📡 API Endpoints
🔑 Auth
Register
POST /auth/register

Body

{
"email": "user@example.com",
"password": "password123",
"username": "ash"
}

Login
POST /auth/login

Body

{
"email": "user@example.com",
"password": "password123"
}

Transactions
Extract Transaction
POST /transactions/extract

Headers

Authorization: <JWT_TOKEN>
Content-Type: application/json

Body

{
"text": "raw bank statement text"
}

What it does

Normalizes raw text
Extracts amount, date, description
Computes confidence score
Saves transaction under the authenticated organization
Supported Samples
Structured statements
Multi-line statements
Messy real-world bank messages

Get Transactions (Paginated)
GET /transactions?limit=10&cursor=<optional>

Headers

Authorization: <JWT_TOKEN>

Response

{
"transactions": [...],
"nextCursor": "transaction_id_or_null"
}

Data Isolation Strategy

Each user owns exactly one organization
Every transaction is stored with organizationId
All read/write queries filter by organizationId
No client-provided IDs are trusted
Isolation is enforced at the API layer
It is impossible for one user to access another user’s data.

Manual Testing (Postman)

All APIs were tested using Postman with:
Valid authentication
Invalid / missing tokens
All provided sample texts
Edge cases (missing amount, invalid input)
Postman test cases include:
Successful extraction
Unauthorized access
Invalid input rejection

Scalability Notes

Transactions are ordered by createdAt
Supports limit-based pagination
Cursor-based pagination implemented for scalable access
Indexed on (organizationId, createdAt)

Notes for Reviewers

Confidence score reflects parsing certainty
Architecture is intentionally simple but extensible
Cursor pagination avoids offset inefficiencies

Future Improvements (Optional)

Rate limiting per user
Row-Level Security at DB level
Full Jest test suite
Better Auth / Auth.js integration
Multi-user organizations

Author

Ashish | github.com/ashishkunthe
Backend implementation for Vessify Internship Assignment (2026)
