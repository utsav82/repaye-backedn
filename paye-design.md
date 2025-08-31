Paye — MVP System Design Document 

1) Problem & Scope
Paye is an expense-tracking app where a user creates an expense, assigns participants with per-person shares, and everyone can view their owed/paid amounts. A notification is generated per share (e.g., “Utsav added you to Expense X with ₹Y share”). For MVP, we avoid groups and advanced settlement graphs. Balances are derived from expense shares (optionally cached).
In-Scope (MVP)
Email/password auth with JWT.


Create expenses with multiple expense shares (per-user breakdown).


View all expenses created by a user.


View all expense shares where a user is a participant.


Per-share notifications; users can acknowledge (delete) notifications.


Basic dashboard views (recent expenses, shares, simple derived balance by counterparty).


Out-of-Scope (MVP)
Real money movement, payment gateways.


Friendships/Groups.


Optimized settlement DAG.


Push/WebSocket notifications (pull-only via API).



2) Core Concepts & Definitions
Expense: A bill created by an owner (the payer or recorder) with a total amount and metadata.


Expense Share: The per-user allocation within an expense (who owes how much). Sum of shares ideally equals the expense total (MVP enforces this).


Notification: A row representing an event addressed to a user (e.g., added to an expense share). In MVP, acknowledging removes it.


Derived Balance: For any two users A and B, balance is computed from the sum of shares where A owes B minus the reverse.



3) High-Level Architecture



Framework: Node.js + Express (or NestJS) + TypeScript.


DB: PostgreSQL for transactional integrity & relational modeling.


Cache: Redis for caching derived balances and hot list queries (optional).


Auth: JWT stateless auth; bcrypt password hashing.



4) Data Model (ERD & Tables)
4.1 Entity relationships
Users (1) ── Expenses (many)
Users (1) ── ExpenseShares (many)
Expenses (1) ── ExpenseShares (many)
Users (1) ── Notifications (many)

4.2 Tables & Columns
users
id UUID PK


name varchar(100) NOT NULL


email varchar(255) UNIQUE NOT NULL


password_hash varchar(255) NOT NULL


created_at timestamptz DEFAULT now()


Indexes: uniq_users_email (unique), optional idx_users_created_at for listing.


expenses
id UUID PK


owner_id UUID NOT NULL FK → users(id) (the creator/owner)


title varchar(120) NOT NULL


currency varchar(3) NOT NULL DEFAULT 'INR'


total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0)


note text NULL


created_at timestamptz DEFAULT now()


Indexes:


idx_expenses_owner_created_at (owner_id, created_at DESC) → dashboard owner’s expenses


idx_expenses_created_at (created_at DESC)


expense_share
id UUID PK


expense_id UUID NOT NULL FK → expenses(id) ON DELETE CASCADE


participant_id UUID NOT NULL FK → users(id) (who owes/assigned share)


owed_to_user_id UUID NOT NULL FK → users(id) (who this share is owed to; typically owner_id, but flexible)


amount numeric(12,2) NOT NULL CHECK (amount >= 0)


status enum('PENDING','ACKED','PAID') DEFAULT 'PENDING' (ACKED means user acknowledged share)


created_at timestamptz DEFAULT now()


Constraints:


(expense_id, participant_id) ideally unique to avoid duplicate shares per user per expense (unless split across multiple lines is allowed).


Sum of participants’ amount must equal expenses.total_amount (enforced at service layer or DB trigger for strictness).


Indexes:


idx_share_participant_created (participant_id, created_at DESC) → user’s shares


idx_share_expense (expense_id)


idx_share_owed_to (owed_to_user_id, created_at DESC)


notifications
id UUID PK


user_id UUID NOT NULL FK → users(id)


type varchar(40) NOT NULL // e.g., 'EXPENSE_SHARE_CREATED', 'EXPENSE_UPDATED'


title varchar(120) NOT NULL


message text NOT NULL


entity_type varchar(40) NULL // e.g., 'expense' or 'expense_share'


entity_id UUID NULL // linkage for deep-link in UI


created_at timestamptz DEFAULT now()


Indexes:


idx_notifications_user_created (user_id, created_at DESC)


Note: For MVP, acknowledging a notification = deletion. If you want audit later, add is_read boolean instead of delete.

5) Access Patterns & Key Queries
5.1 Dashboard (Owner)
List my created expenses:


SELECT * FROM expenses
WHERE owner_id = $me
ORDER BY created_at DESC
LIMIT $n OFFSET $k;

For each expense, fetch shares (N+1 issue: prefer a batched query):


SELECT s.*
FROM expense_share s
JOIN expenses e ON e.id = s.expense_id
WHERE e.owner_id = $me AND e.id = ANY($expenseIds);

5.2 User’s Participating Shares
SELECT s.*, e.title, e.owner_id, e.currency
FROM expense_share s
JOIN expenses e ON e.id = s.expense_id
WHERE s.participant_id = $me
ORDER BY s.created_at DESC
LIMIT $n OFFSET $k;

5.3 Derived Balance Between Two Users (on-demand)
Balance(A→B) = sum of shares where participant=A & owed_to=B minus reverse.


SELECT
  COALESCE(SUM(CASE WHEN s.participant_id = $A AND s.owed_to_user_id = $B THEN s.amount END), 0) -
  COALESCE(SUM(CASE WHEN s.participant_id = $B AND s.owed_to_user_id = $A THEN s.amount END), 0)
AS balance
FROM expense_share s
WHERE (s.participant_id = $A AND s.owed_to_user_id = $B)
   OR (s.participant_id = $B AND s.owed_to_user_id = $A);

5.4 Notifications Feed
SELECT id, type, title, message, entity_type, entity_id, created_at
FROM notifications
WHERE user_id = $me
ORDER BY created_at DESC
LIMIT $n OFFSET $k;

Acknowledge (delete):


DELETE FROM notifications WHERE id = $id AND user_id = $me;


6) API Design (REST)
Auth
POST /auth/signup → { name, email, password }


POST /auth/login → JWT


Expenses
POST /expenses


Body: { title, currency, totalAmount, note?, shares: [{ participantId, owedToUserId, amount }] }


Validations:


All users exist; amounts ≥ 0; sum(shares.amount) == totalAmount.


If owedToUserId omitted, default to owner_id.


Effects (transaction):


Insert expense


Insert shares (bulk)


Insert notifications for each participant (excluding owner optional)


GET /expenses?owner=me → list my expenses (paginated)


GET /expenses/:id → expense + shares (owner or any participant can view)


Expense Shares
GET /shares?participant=me → shares where I’m participant (paginated)


GET /expenses/:id/shares → list shares for an expense (owner only)


PATCH /shares/:id (optional MVP) → update status to ACKED/PAID (authorization rules apply)


Notifications
GET /notifications → my notifications


DELETE /notifications/:id → acknowledge (delete)


POST /notifications/poke → Create a poke notification for another user.

7) Application Layering & Patterns
Controllers: input validation, auth, call services; thin.


Services: business logic (atomic flows in DB transactions). E.g., ExpenseService.createExpenseWithShares().


Repositories: DB read/write; return domain objects.


Factories: NotificationFactory generates consistent titles/messages.


DTOs: Strongly-typed request/response shapes.


Singletons: DB pool, logger, Redis client.


Create Expense (Orchestrated in a single DB tx):
Validate input, compute sum.


Insert expense (return id).


Bulk insert shares.


Bulk insert notifications for each participant_id (and optionally owner).



8) Database Choice & Trade-offs
Why PostgreSQL
Strong relational modeling for expenses ↔ shares.


ACID transactions ensure atomic multi-row writes.


Extensions (triggers, partial indexes) if needed.


Alternatives
MySQL: similar capabilities; slightly different JSON features.


MongoDB: flexible docs but multi-document transactions add complexity for strict invariants (sum of shares).


Trade-offs
RDBMS ensures integrity at the cost of strict schema and migrations (good for financial data).


Document DBs simplify some reads but complicate cross-document invariants.



9) Indexing Strategy
users(email) unique → login lookups.


expenses(owner_id, created_at DESC) → owner dashboards.


expense_share(participant_id, created_at DESC) → participant feeds.


expense_share(expense_id) → join shares for expense detail.


expense_share(owed_to_user_id, created_at DESC) → who is owed by whom queries.


notifications(user_id, created_at DESC) → notification feed.


Notes
Use covering columns where helpful (e.g., include amount in an index only if profile indicates heavy read patterns and Postgres version supports INCLUDE). Start minimal and profile.



10) Caching Strategy (Redis)
What to Cache
Derived balances between two users: balance:{A}:{B}.


Optionally: first page of a user’s participant shares or owner expenses (keyed by user and page).


Invalidation
On write paths affecting balances (create expense or modify share), delete affected balance keys (A↔B pairs for all participants vs owed_to).


Prefer cache-aside pattern:


Read: check Redis → miss → compute via SQL → set TTL (e.g., 5–15 min).


Write: perform DB tx → invalidate keys → (optionally) recompute & set.


Trade-offs
Redis reduces repeated aggregation cost for hot pairs.


Adds invalidation complexity; keep keys simple.



11) Security & AuthN/Z
AuthN: JWT (access token short TTL + optional refresh token).


Password: bcrypt with strong cost factor.


AuthZ Rules:


Only owner can edit/delete an expense.


Only owner or participants can view an expense and its shares.


Only the addressed user can read/ack their notifications.


Only participant can change their share status (ACKED/PAID) if you enable it.


Input validation: Zod/Joi; server-side schema enforcement.


Rate limiting: Basic per-IP/user for write endpoints.



12) Observability & Ops
Structured logging (request id, user id, endpoint, latency, errors).


Metrics (optional): RPS, p95 latency for `POST /exp




