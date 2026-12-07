# TOPIS Exam Portal — 2026/2027

## Included
- index.html: WAEC-inspired TOPIS landing page and candidate login.
- styles.css: responsive navy/amber design.
- app.js: Firebase callable login client, question-by-question UI, blue answered/red unanswered tracker, N/P/S shortcuts, confirmation prompt and timer display.
- functions/index.js: server-side student login verification and the encrypted Drive backup functions from the supplied starter.
- firestore.rules: deny-by-default rules for private exam data.

## IMPORTANT — NOT READY FOR LIVE EXAMS
The login function expects Firestore records described below. Before using real students, a trusted developer must add admin-only record provisioning, App Check setup, rate limiting, class/subject eligibility, secure exam start, server-side answer saving, one-attempt transaction, automatic submission and server-side marking. The current browser intentionally does NOT claim to submit or mark a real exam. The function currently checks whether an attempt exists but does not create the attempt record; complete the submission workflow before launch.

## Required Firestore data
students/{studentId}: displayName, normalizedName (lowercase, spaces collapsed), pinSalt, pinHash, feeStatus ('paid'), active (true), className.
exams/{subjectId}: subjectName, subjectCodeSalt, subjectCodeHash, active (true), durationMinutes, opensAt/closesAt Firestore timestamps, questions array of {text, options:{A,B,C,D}, correctAnswer}.
Generate hashes with Node: crypto.scryptSync(secret, salt, 64).toString('hex'). Store no plaintext PINs or subject codes. Duplicate normalized names are rejected. Never send correctAnswer to the browser.

## Setup outline
1. Upload index.html, styles.css and app.js together to your website hosting folder.
2. Put the school logo at assets/school-logo.png. The site still displays without it.
3. Put functions/index.js and functions/package.json in your Firebase project's functions folder, install dependencies, then have a developer review before deployment.
4. Configure Firebase App Check for the hosted domain before deploying the callable function because enforceAppCheck is enabled.
5. Keep Firestore rules restrictive. Do not use public read/write rules.
6. Keep service-account JSON, backup encryption keys, student PINs and subject codes private.
