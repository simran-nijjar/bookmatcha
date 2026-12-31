# bookmatcha

**bookmatcha** is a full-stack library application built with **React** and **Node.js/Express.js**, backed by a **MySQL** database. It integrates with the **Google Books API** to let users search for books, manage their personal library, write reviews, and discover new reads through personalized recommendations.

**Live App**: [https://bookmatcha.com/](https://bookmatcha.com/)

---

## Features

- **Book Search** — Search for books by title or author using the Google Books API
- **Personal Bookshelves** — Organize books into shelves: Want to Read, Reading, Read, and Did Not Finish
- **Ratings & Reviews** — Submit, edit, and browse ratings and reviews from other users
- **Friends** — Add friends by username to see each other's shelves, ratings, and reviews
- **Profile pictures** — Add a picture that shows next to your reviews
- **Live Average Ratings** — Average ratings update in real time as users add or change their scores
- **Recommendations** — Get book suggestions based on the authors and genres you rate highly and what similar readers liked, grouped by the reason, with the option to save them or hide books and authors you’re not interested in
- **Search-friendly pages** — Book pages are sent as complete HTML, with related books and a sitemap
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
| External APIs | Google Books API, Open Library Covers |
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

## License

Copyright © 2024–2026 Simran Nijjar. All rights reserved.

This code is public for viewing only. Please do not copy, change, or share it without permission.
