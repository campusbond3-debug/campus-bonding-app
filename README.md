# 🎓 Campus Bonding

A safe, verified **senior–junior–teacher bonding app** for university students in Bangladesh.

## ✨ Features (v1.0)

- ✅ **Verified Sign-Up** – UGC-approved university domain verification (155+ public & private universities)
- ✅ **Dynamic Academic Badges** – Freshers, Rising Junior, Rising Senior, Finalist, Super Senior, Alumni, TA / Senior Fellow, Teacher
- ✅ **Mentorship Matching** – Role-based discovery (Juniors find Seniors, Seniors find Juniors, Teachers browse all)
- ✅ **Connection Requests** – Send, Accept, Reject with real-time updates
- ✅ **Real-time Chat** – Text, image sharing, copy/edit/delete messages
- ✅ **Resources Hub** – Notes & Questions with faculty-based filtering and search
- ✅ **Q&A Board** – Ask questions, post answers, edit/delete own content
- ✅ **Campus Events** – Post & browse university events
- ✅ **Anti-Ragging Safety System** – In-chat reporting, moderation queue, suspend users
- ✅ **Two-Tier Admin System** – Super Admin (owner) + University-wise Moderators
- ✅ **Pending Approval Flow** – Teacher / TA accounts require admin verification

## 🛠️ Tech Stack

| Layer | Tool |
|---|---|
| Frontend | React Native (Expo) |
| Backend / DB | Supabase (Postgres, Auth, Storage, Realtime) |
| Navigation | React Navigation (native stack) |
| File Picker | expo-image-picker, expo-document-picker |
| Storage | Supabase Storage (`chat-images`, `resources-bucket`) |
| Version Control | GitHub |

## 🚀 Run Locally

```bash
git clone https://github.com/campusbond3-debug/campus-bonding-app.git
cd campus-bonding-app
npm install
cp .env.example .env
# Edit .env with your real Supabase URL and Publishable Key
npx expo start