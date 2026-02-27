# Healthy-Habits-Backend
# 🚀 Habit & Wellness Tracker API

A scalable, production-ready REST API for tracking habits, streaks, challenges, analytics, and user wellness — built with Node.js, Express, and Supabase.

# 🧠 Overview

The Habit & Wellness Tracker API allows users to:

* Create and manage habits

* Log daily progress

* Track streaks automatically

* View weekly analytics

* Participate in challenges

* Receive notifications for reminders and streak milestones

The backend is designed using a modular MVC architecture with secure authentication and row-level security.

# 🛠 Tech Stack

* Node.js

* Express.js

* Supabase (PostgreSQL + Auth + RLS)

* JWT Authentication

* node-cron (Scheduled jobs)

* Helmet & CORS (Security)

# 🏗 Architecture
Routes → Middleware → Controllers → Services → Supabase → Response

Folder Structure
backend/
│
├── controllers/
├── routes/
├── middleware/
├── services/
├── utils/
├── config/
├── server.js
└── .env

# 🔐 Authentication

* Users authenticate via Supabase

* Backend generates custom JWT

* All protected routes use middleware validation

* Supabase Row Level Security (RLS) ensures data isolation

# 📊 Core Features
# ✅ Habit Management

* Create habits

* Update & delete habits

* Daily logging (upsert logic)

* Automatic streak calculation

# 🔥 Streak System

* Calculates consecutive completion days

* Sends notification when streak ≥ 3

* Real-time streak value returned in API response

# 📈 Analytics

* Weekly summary

* Completion trends

* Aggregated habit performance

# 🏆 Challenges

* Join challenges

* Track participation

* Leaderboard-ready architecture

# 🔔 Notification System

* Daily reminders via cron

* Streak milestone alerts

* Database-driven notification storage

# ⏰ Scheduled Jobs

* Implemented using node-cron:

* Daily reminder check

* Automatic notification creation

* Cron jobs initialized once during server startup.

# 🗄 Database Schema Highlights
## Profiles

* Linked to Supabase Auth

* Stores user metadata

## Habits

* Linked to user_id

* Frequency & category support

## Habit Logs

* One entry per day per habit

* Upsert logic prevents duplicates

Used for streak calculation

## Challenges

* Multi-user participation

* Leaderboard-ready schema

# 🚦 API Endpoints (Sample)
## Auth
POST /api/auth/register
POST /api/auth/login

## Habits
GET    /api/habits
POST   /api/habits
POST   /api/habits/:habitId/log
DELETE /api/habits/:habitId

## Analytics
GET /api/analytics/weekly

# 🔐 Environment Variables
PORT=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
JWT_SECRET=

# 🧪 Running Locally
npm install
npm run dev

# 🌍 Production Considerations

* Cron jobs should run in a single instance

* Service role key must never be exposed to frontend

* RLS policies must be enforced in Supabase

* JWT expiration configured for security

* Indexes recommended for habit_logs.log_date

# 🎯 What Makes This Project Stand Out

* Clean MVC architecture

* Secure JWT + Supabase hybrid auth

* Proper relational joins

* Streak algorithm logic

* Scheduled background processing

* Scalable notification service

* Production-ready structure

# 📌 Future Improvements

* Push notification integration

* Real leaderboard scoring

* Graph-based analytics

* Edge function migration

* WebSocket real-time updates

# ⭐ Final Evaluation

This project demonstrates:

* Backend architecture knowledge

* Secure database design

* Understanding of relational queries

* Background job scheduling

* Scalable service patterns

It is suitable for:

* Portfolio showcase

* Internship applications

* Junior backend developer roles