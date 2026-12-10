# 🌿 نظام الطيبات للدكتور ضياء العوضي — الدليل التفاعلي الشامل (El-Taybat Guide)

A comprehensive, mobile-first Arabic (RTL) interactive guide and landing page presenting **Dr. Diaa El-Awady's El-Taybat Nutritional System**. Designed with a calm visual hierarchy to help users explore rules, filter foods by permission tier, search instantly, and browse daily meal examples.

---

## ✨ Key Features

- **📊 Dynamic 3-Tier Food Classification:** Interactive jump cards and real-time counters categorizing foods into:
  - **مسموح (Allowed Daily)**
  - **مرة بس / بشروط (Conditional / Limited)**
  - **مرفوض (Prohibited)**
- **🔍 Instant Search & Filtering:** Fast client-side search and category filtering across the entire food directory.
- **📖 Structured Educational Sections:** Dedicated sections for fasting & system rules (`#rules`), daily meal examples (`#meals`), and medical context/disclaimers (`#disclaimer`).
- **📱 Mobile-First RTL UI:** Smooth scrolling, collapsible mobile navigation drawer, and touch-friendly cards built specifically for Arabic typography.
- **⚡ Single-File Lightweight Architecture:** Fast-loading static web application hosted on Firebase Hosting with zero backend overhead.

---

## 🛠️ Tech Stack

- **Markup:** Semantic HTML5 (`dir="rtl"`, `lang="ar"`)
- **Styling:** Tailwind CSS (v3.4.17) + Custom Warm Color Palette (`#FAF8F3` & Emerald `#064E3B`)
- **Typography:** Google Fonts (**Cairo**)
- **Icons:** Lucide Icons (`v0.460.0`)
- **Logic:** Vanilla JavaScript (DOM manipulation, dynamic counters, search & filter engine)
- **Hosting:** Firebase Hosting

---

## 📂 Project Structure

```text
eltaybat-guide/
├── index.html       # Main interactive guide & landing page
├── 404.html         # Custom Firebase Hosting 404 page
├── firebase.json    # Firebase Hosting configuration
└── README.md        # Project documentation


👩‍💻 Author & Developer
Eng. Taghreed Hamdy — Founder of CodeCraft Egypt (Web & UI/UX Solutions)

© 2026 All Rights Reserved.