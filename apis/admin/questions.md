# Questions (admin)

Implementation: `Admin\QuestionController` → `App\Services\Testing\QuestionBankService`.

## List

`GET /admin/questions?subject_id=&difficulty=&status=&type=&search=&page=&per_page=` (paginated, `per_page` max 100; `type` = `single_correct` | `multiple_correct`)

```json
{
  "data": [{
    "id": "311", "category": "class", "scope": "Class 12", "subject": "Physics", "topic": "Kinematics", "subtopic": "Projectile Motion",
    "difficulty": "easy", "text": "…", "options": { "A": "4 s", "B": "2 s", "C": "1 s", "D": "3 s" },
    "type": "single_correct", "multiple": false,
    "correctOption": "B", "explanation": "…", "marks": 4, "status": "active",
    "stats": { "attempts": 412, "correctRate": 0.731 }, "updatedAt": "…"
  }],
  "meta": { "page": 1, "perPage": 50, "total": 784 }
}
```

Admin responses include the answer key. These endpoints are never reachable by students.

## Create / update

`POST /admin/questions` → `201` · `PUT /admin/questions/{id}` → `200` (both return the item above)

```json
{
  "category": "entrance",
  "examId": 2,
  "subjectId": 1,
  "topicId": 4,
  "subtopicId": 7,
  "difficulty": "easy",
  "text": "A 2 A current flows through 5 Ω. Voltage?",
  "options": { "A": "10 V", "B": "2.5 V", "C": "7 V", "D": "3 V" },
  "correctOption": "A",
  "explanation": "V = IR = 10 V.",
  "marks": 4,
  "status": "active"
}
```

Rules:

- `category` is `class` (send `classId`) or `entrance` (send `examId`).
- Subject, topic and subtopic must form a consistent chain.
- 2 to 6 distinct options, keyed `A`, `B`, `C`… in order with no letter missing (`{A, B}` for True/False, up to `A`–`F`). On update, options left out are removed (`422 options` for a gap).
- A question already used in a test (in a paper or given to a student) keeps its number of options: changing it gives `422 options` ("…must keep its N options…"). The text of its options can still change. `GET /admin/questions?id=` returns `usage: { papers, attempts, locked }` for this.
- `difficulty` is `easy`, `medium` or `hard`; `status` is `draft`, `active` or `retired`; `marks` is 1–20.
- `type` (optional): `single_correct` (default) or `multiple_correct`. On update, leaving it out keeps the question's type.
- `correctOption`: one letter of the question's options for single correct (`"B"`); for multiple correct every correct letter, 2–4 of them (never more than the question has options), in any order (`"CA"` is stored and returned as `"AC"`). A switched-off type is refused.

Only `active` questions are used in papers.

## Question types

Table `question_types` (two rows): `single_correct` ("Multiple choice – single correct", 1 correct option) and `multiple_correct` ("Multiple choice – multiple correct", 2–4 correct options). `questions.question_type_id` points to it (default single correct).

`GET /admin/question-types` (permission `question_types.view`, or `questions` / `review` / `import` view — the editor needs it)

```json
{ "data": [
  { "value": "single_correct", "name": "Multiple choice – single correct", "shortName": "Single correct", "description": "…", "minCorrect": 1, "maxCorrect": 1, "multiple": false, "markingScheme": "standard", "active": true, "questions": 104079 },
  { "value": "multiple_correct", "name": "Multiple choice – multiple correct", "shortName": "Multiple correct", "description": "…", "minCorrect": 2, "maxCorrect": 4, "multiple": true, "markingScheme": "partial", "active": true, "questions": 0 }
] }
```

`PUT /admin/question-types/{single_correct|multiple_correct}` (permission `question_types.update`) `{ "markingScheme"?, "active"?, "description"? }` → the item.

- `markingScheme` (multiple correct only; single correct is always `standard`):
  - `partial` — JEE Advanced style: every correct option and no wrong one = full marks; some correct and no wrong one = +1 per correct option ticked (always below full marks); any wrong option = minus the negative marks.
  - `all_or_nothing` — exactly the correct options = full marks; anything else = minus the negative marks.
  - `all_or_nothing_no_negative` — exactly the correct options = full marks; anything else = 0.
- Single correct can't be switched off (`422 type_required`). A switched-off type takes no new questions (editor, import); questions already written still work in tests.
- Marking happens at submit (`App\Services\Scoring\AnswerMarker`), so a change applies to tests submitted afterwards.

During a test, a multiple-correct question has `"multiple": true` and the student saves every ticked key at once: `PUT /attempts/{id}/answers/{questionId}` `{ "selected_option": "AC" }`. More than one letter on a single-correct question → `422 single_answer`. The result has `partial` (partly right answers, also counted in `incorrect`), and each review item has `type`, `multiple`, `correctOption` (e.g. `"AC"`) and `score` (marks earned for that answer).

Ids may be numbers or numeric strings. The full-page editor (`components/admin/QuestionEditor.tsx`, routes `/super-admin/questions/new` and `/super-admin/questions/{id}/edit`) builds this payload from cascading dropdowns: class/exam → subject → topic, using `GET /admin/catalog`. List items include `classId`, `examId`, `subjectId` and `topicId`, so the editor can preselect them. `GET /admin/questions?id=` loads one question for editing.

### Rich text

The editor (Tiptap) also sends HTML:

```json
{
  "textHtml": "<p>A ball is thrown at <span data-type=\"math\" data-latex=\"45^\\circ\" data-display=\"false\"></span>.</p><img src=\"https://…/storage/questions/inline/abc.png\" width=\"320\" data-align=\"center\">",
  "optionsHtml": { "A": "<p>10 m</p>", "B": "<p>20 m</p>", "C": "<p>30 m</p>", "D": "<p><img src=\"…\"></p>" },
  "explanationHtml": null
}
```

- The server cleans the HTML to an allowlist (`App\Support\HtmlSanitizer`): formatting, headings, lists, tables, links (http/https/mailto), maths spans, alignment and font size. Images are kept only when they point to `questions/` on our public storage.
- `text`, `options` and `explanation` are then filled from the HTML as plain text (maths as `$latex$`), for search, CSV and PDFs.
- A question whose HTML has an image needs only a short text; an option needs text or an image. The explanation is optional.
- Saving with `textHtml` clears the older separate `imageUrl` / option images (the editor moves them into the HTML first).
- List items and student payloads (test, review, mistakes, PYQ) carry `textHtml`, option `html` / `optionsHtml` and `explanationHtml` (null for plain-text questions).

## Images inside rich text

`POST /admin/questions/media` · `multipart/form-data` with `image` (JPG, PNG, WebP or GIF, ≤ 4 MB) → `201`

```json
{ "data": { "url": "https://…/storage/questions/inline/abc.png" } }
```

The editor calls it when an image is inserted, pasted or dropped, and puts the address in the HTML.

## Delete

`DELETE /admin/questions/{id}` → `204`. This is a soft delete: past attempts and reviews keep working.

## Bulk import (CSV or Word) — all or nothing

Permission `questions.import`. The whole file is read and every question is checked first; if **any**
question has a problem, **nothing** is saved. Only single-correct MCQs (4 options, 1 answer) exist in the
bank, so other question types are reported as errors. Negative marks are checked but not stored per
question (negative marking is set per course in Test settings).

| Step | Endpoint |
|---|---|
| Template | `GET /admin/questions/import/template/{csv\|docx}` → `Question_Bank_Import_Template.csv` / `.docx`, with sample questions using this site's catalog names |
| Check | `POST /admin/questions/import/check` · multipart `file` (≤ 20 MB, ≤ 2,000 questions) → report, nothing saved |
| Import | `POST /admin/questions/import` · multipart `file`, `checksum` (from the check), `status` (`draft` default \| `active`) → `201 { "data": { "imported": 120 } }` |

**CSV** (UTF-8; Windows-1252 is converted with a warning; `,` or `;`; rows starting with `#` are notes):

```
question_type,question,option_a,option_b,option_c,option_d,option_e,option_f,correct_answer,course,subject,topic,chapter,
difficulty,marks,negative_marks,explanation,source,year,question_hi,option_a_hi,option_b_hi,option_c_hi,option_d_hi,option_e_hi,option_f_hi,explanation_hi
```

Required: question, option_a, option_b, correct_answer (a letter the question has), course (`Class 12`, `12`, `NEET`, `jee-main`…), subject,
topic (or chapter), difficulty, marks (1–20). option_c … option_f are optional: a question has 2 to 6 options, filled in
order (an empty option_c with a filled option_d is "Option C is missing"); the columns may be left out of the file. In Word,
write 2 to 6 lines `A)` … `F)`. Older names still work (`correct_option`, `scope`, `class`, `exam`).
`question_type`: `single_correct_mcq` (default) or `multiple_correct_mcq` (Word: `Type: Multiple correct MCQ`); for multiple
correct, correct_answer lists every correct letter: `A, C`, `A & C`, `A and C`, `A/C` or `AC`.
Cells can be plain text with `$LaTeX$` or simple HTML (`<b>`, `<sub>`, `<br>`…).

**Word (.docx)**: everything before the first question is skipped. Each question:

```
Q1. Question text (more paragraphs, tables and pictures allowed)
A) …   B) …   C) …   D) …          (one per line)
Type: Single correct MCQ
Answer: B
Course: Class 12
Subject: Physics
Topic: Kinematics
Difficulty: Medium
Marks: 4
Negative marks: 1
Explanation: … (until the next question)
```

Bold/italic/underline, super/subscript, tables, alignment, embedded pictures (PNG/JPG/GIF/WebP ≤ 4 MB, kept
in place) and Word equations (converted to LaTeX) are kept. `$LaTeX$` typed as text works too.

Check report:

```json
{ "data": {
  "format": "csv", "fileName": "q.csv", "fileSize": 48213, "checksum": "<sha256>",
  "ok": false, "total": 100, "valid": 99, "invalid": 1,
  "errors": [{ "question": 50, "location": "Row 51", "field": "Correct answer", "message": "\"E\" is not a valid answer.", "fix": "Write only the letter of the correct option: A, B, C or D." }],
  "warnings": [],
  "summary": { "types": [{ "name": "Single correct MCQ", "count": 100 }], "difficulty": { "easy": 30, "medium": 50, "hard": 20 },
               "courses": [...], "subjects": [...], "images": 0, "formulas": 42 },
  "preview": [{ "number": 1, "label": "Row 2", "text": "…", "course": "Class 12", "subject": "Physics", "topic": "Kinematics", "difficulty": "medium", "answer": "B", "images": 0, "valid": true }]
} }
```

A file-level problem (unsupported type, damaged file, missing columns) has `"question": null`.

Import errors (nothing is saved in any of them):

- `422 import_invalid` — the file has errors (`errors.file` lists the first 10); run the check to see them all.
- `422 import_changed` — the file differs from the one that was checked (`checksum` mismatch).
- `500 import_failed` — saving failed; the transaction was rolled back and stored pictures were deleted.

The import re-reads and re-checks the file, saves every question in one database transaction, and
confirms the saved count equals the number of questions before committing.

## Review before publishing

Nothing saved from the admin panel goes live by itself. `POST/PUT /admin/questions` and bulk import take
`status: draft | review` (`review` = send to the reviewer). Editing a live question sends it back to review,
and it is out of tests until published again.

Statuses: `draft` · `review` (waiting) · `rejected` (not published, see `review.note`) · `active` (published) · `retired` (Inactive).
Each question has `review: { needed, note, submittedAt, reviewedAt, reviewedBy, author }`.

`PUT /admin/questions/{id}/status` — `retired` takes it out of tests; `active` switches it back on only if a
reviewer published it and it is unchanged since (`review.needed: false`), otherwise `422 needs_review`;
`review` sends a draft / not-published question for review.

Reviewer endpoints (permission `questions.review`: role `reviewer` and the super admin):

| Endpoint | |
|---|---|
| `GET /admin/review/questions?state=pending\|rejected\|published&search=&subject_id=&page=` | the queue (pending oldest first) |
| `POST /admin/review/questions/{id}/publish` `{ note? }` (up to 1000 chars) | → `active`; the optional note is kept in the Reviewer Log. `409 not_in_review` if it is no longer waiting |
| `POST /admin/review/questions/{id}/reject` `{ reason }` (10–1000 chars) | → `rejected` with the reason |
| `GET /admin/review/summary` | `{ pending, rejected, publishedToday }` (also for `questions.manage`) |
| `GET /admin/review/questions/{id}` | one question for the reviewer's editor, with `usage { papers, attempts, locked }` |
| `PUT /admin/review/questions/{id}` (same body as `PUT /admin/questions/{id}`) | the reviewer corrects a question of any status; it **keeps its status** (live stays live). `409 question_in_use` once it has been used in a test |
| `DELETE /admin/review/questions/{id}` | the reviewer deletes a question, published or not (soft delete); `409 question_in_use` once it has been used in a test |
| `GET /admin/review/dashboard` | the reviewer dashboard: `totals { pending, sentToday, sentThisWeek, published, rejected, drafts, oldestWaitingAt }`, `decisions` (all reviewers, `today`/`week`) and `mine` (`today`/`week`/`all`) as `{ published, rejected }`, `daily` (14 days: `date, sent, published, rejected`), `waitingBySubject`, `problems` (latest sent back, with `reason`) |

Every publish / not-publish decision is also kept in `question_review_logs`, so the counts stay right after a question is fixed and reviewed again.
A reviewer's correction is logged with `changes` (only the fields that changed: `{ field, label, before, after }`;
question / options / explanation as `{ text, html }`), a delete with the question as it was. Saving without a change logs nothing.

| Endpoint | What it does |
|---|---|
| `GET /admin/review/log?reviewer_id=&action=published\|rejected\|edited\|deleted&question_id=&search=&from=&to=&page=` (section `review_log`) | the Reviewer Log, latest first: `{ id, action, reason, changes, createdAt, reviewer { id, name, role }, question { id, text, course, subject, topic, status, deleted } }`; `meta` adds `counts` per action (other filters applied) and `reviewers` `[{ id, name }]` |

Team (super admin): see [README.md](README.md#team-super-admin-section-team) — each member gets a role plus the
sections and actions (view / add / update / delete) chosen on Team → Add member. Reviewer routes use the `review`
section (`review.update` = publish / not publish / correct, `review.delete` = delete) and `review_dashboard`.