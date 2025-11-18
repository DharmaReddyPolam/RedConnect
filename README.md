

🩸 RedConnect – Full-Stack and ML-Enabled Centralized Blood Request System
A full-stack blood donation management system powered by Machine Learning–based urgency prediction, enabling faster and smarter handling of emergency blood requests.

![111](https://github.com/user-attachments/assets/6f729817-11b1-48b0-97fe-37c9484b8e81)
![222](https://github.com/user-attachments/assets/d976a524-3c4d-495b-b735-84d4a64a1ebc)


RedConnect is a centralized platform designed to manage:
🔴 Blood requests
🟢 Donor registrations
🟠 Admin monitoring

<img width="1024" height="1024" alt="workflow" src="https://github.com/user-attachments/assets/99ebf9d7-ffe2-4b04-b7e3-dc4fd3f5dbdd" />


🧠 ML-based urgency prediction
This project uses a 2500+ row synthetic dataset and a lightweight KNN-inspired ML model to classify blood request urgency as:
Critical
High
Medium
Low

✨ Key Features
👥 User Module
-> Register / Login
-> Add donor details
-> Request blood
-> Track personal requests
-> Automatically receive donor match notifications

🛡️ Admin Module
-> View all donors & requests
-> Track activity logs
-> Analyze blood type distribution
-> Manage users
-> View ML urgency score for each request

⚙️ System Features

✔ Real-time similarity-based donor matching
✔ Fuzzy matching using Levenshtein distance
✔ ML-powered urgency prediction
✔ Email notifications (Nodemailer + Gmail SMTP)
✔ Analytics dashboard (blood units per type)
✔ Fully responsive UI (HTML/CSS/JS)
✔ JSON-based lightweight database

🤖 Machine Learning Component
A synthetic dataset (ml_dataset_2500.json) containing 2500 rows was generated with factors like:
City tier (Metro / Tier-2 / Tier-3 / Village)
Units required
Matching donors found
A custom KNN-style nearest-neighbor ML model computes urgency using weighted similarity across these features.
Urgency Level →
🔴 Critical (80–100)
🟠 High (60–79)
🟡 Medium (40–59)
🟢 Low (0–39)
This helps admins quickly prioritize emergencies.

🛠️ Tech Stack
Frontend:
HTML
CSS
JavaScript

Backend:
Node.js
Express.js
Machine Learning

Custom JS-based KNN urgency predictor:
Synthetic dataset (2500 rows)
Database
JSON data store (db.json)

Email Service:
Nodemailer (Gmail SMTP)

🤝 Team Members:
👤 DHARMA REDDY POLAM
👤 SATHVIKA NELLUTLA
👤 SAIRAM REDDY AILENI
👤 VAISHNAVI PINGILI

❤️ Special Thanks
A huge thank you to Rajchandar K SRU for guidance throughout the project.

📬 Contact
If you'd like to see a live demo or collaborate, feel free to connect!
⭐ Give this repo a star if you found it helpful!
