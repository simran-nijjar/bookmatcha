# bookmatcha

**bookmatcha** is a full-stack library application built with **React** and **Node.js/Express.js**, backed by a **MySQL** database. It integrates with the **Google Books API** to let users search for books, manage their personal library, write reviews, and discover new reads through personalized recommendations.

**Live App**: [https://bookmatcha.com/](https://bookmatcha.com/)

---

## Features

- **Book Search** — Search for books by title or author using the Google Books API
- **Personal Bookshelves** — Organize books into shelves: Want to Read, Reading, Read, and Did Not Finish
- **Ratings & Reviews** — Submit, edit, and browse ratings and reviews from other users
- **Friends** — Add friends by username to see each other's shelves, ratings, and reviews
- **Profile pictures** — Add a picture that only you and your friends can see
- **Live Average Ratings** — Average ratings update in real time as users add or change their scores
- **Recommendations** — Get book suggestions based on the authors and genres you rate highly and what similar readers liked, with a reason for each one
- **Email Verification** — Account verification via email before login is permitted
- **Password Reset** — Secure password reset flow via email link
- **Responsive Design** — Optimized for both desktop and mobile

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, JSX, CSS |
| Backend | Node.js, Express.js |
| Database | MySQL (TiDB Cloud in production) |
| External API | Google Books API |
| Auth | JWT (httpOnly cookies) |
| Email | Resend |
| Hosting | Vercel (frontend), Render (backend) |

---

## Security

- JWT access and refresh tokens stored in httpOnly cookies
- Password hashing with bcrypt (12 salt rounds)
- Email verification required before login
- Emails, names, and profile pictures are encrypted with a separate key for each user (DEK), which is itself encrypted with a main key (KEK) kept outside the database
- Two-factor login for every user, with one-time codes sent by email
- Backend input validation on all endpoints
- Parameterized SQL queries to prevent SQL injection
- User text is escaped by React when shown, including book descriptions, which are shown as plain text
- Vague authentication error messages to prevent user enumeration

---

## Getting Started

### Prerequisites

- Node.js and npm installed
- MySQL database set up
- A [Google Books API key](https://developers.google.com/books/docs/v1/using#APIKey)
- A [Resend account](https://resend.com/) with a verified sending domain

### 1. Clone the repository

```bash
git clone https://github.com/simran-nijjar/bookmatcha.git
cd bookmatcha
```

### 2. Install dependencies

Run this in both the `client` and `server` directories:

```bash
cd client && npm install
cd ../server && npm install
```

### 3. Configure environment variables

Copy the example files, then fill in the blank values in `server/.env`:

```bash
cp client/.env.example client/.env
cp server/.env.example server/.env
```

`ACCESS_SECRET`, `REFRESH_SECRET`, `DATA_KEK` and `EMAIL_INDEX_KEY` should be four different random values. Run this once for each:

```bash
openssl rand -hex 32
```

Never commit your `.env` files.

### 4. Set up the database

Run the provided CreateDB.sql script to initialize your database schema

### 5. Start the application

In one terminal, start the backend:

```bash
cd server
node server.js
```

In another terminal, start the frontend:

```bash
cd client
npm run dev
```

The app will be available at `http://localhost:3000`.

---

## Tests

Client tests and lint:

```bash
cd client
npm test
npm run lint
```

Server tests need a running MySQL server. They create a temporary database and delete it afterwards, so your own data is not touched.

```bash
cd server
TEST_MYSQL_PASSWORD=your_password npm test
```

`TEST_MYSQL_HOST`, `TEST_MYSQL_PORT` and `TEST_MYSQL_USER` are optional. They default to `127.0.0.1`, `3306` and `root`.

GitHub Actions runs all of these on every push to `main` and on pull requests.
