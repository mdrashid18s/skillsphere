# Questions (admin)

Implementation: `Admin\QuestionController` → `App\Services\Testing\QuestionBankService`.

## List

`GET /admin/questions?subject_id=&difficulty=&status=&search=&page=&per_page=` (paginated, `per_page` max 100)

```json
{
  "data": [{
    "id": "311", "category": "class", "scope": "Class 12", "subject": "Physics", "topic": "Kinematics", "subtopic": "Projectile Motion",
    "difficulty": "easy", "text": "…", "options": { "A": "4 s", "B": "2 s", "C": "1 s", "D": "3 s" },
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
- Exactly four distinct options.
- `difficulty` is `easy`, `medium` or `hard`; `status` is `draft`, `active` or `retired`; `marks` is 1–20.

Only `active` questions are used in papers.

Ids may be numbers or numeric strings. The admin form (`components/admin/QuestionForm.tsx`) builds this payload from cascading dropdowns: class/exam → subject → topic → subtopic, using `GET /admin/catalog`. List items include `classId`, `examId`, `subjectId`, `topicId` and `subtopicId`, so the edit form can preselect them.

## Delete

`DELETE /admin/questions/{id}` → `204`. This is a soft delete: past attempts and reviews keep working.

## Bulk import

`POST /admin/questions/import` · `multipart/form-data` with `file` (CSV, ≤ 5 MB)

Columns:

```
category,scope,subject,topic,subtopic,difficulty,question,option_a,option_b,option_c,option_d,correct_option,explanation,marks
```

- `scope` is the class name (`Class 10`) or the exam short or full name (`NEET`).
- Subject, topic and subtopic are matched **by name**.
- Valid rows are saved as `draft` so they can be reviewed before going live.

```json
{ "data": { "imported": 118, "failed": 2, "errors": { "14": ["unknown topic/subtopic"], "37": ["correct_option must be A–D"] } } }
```

Error keys are CSV line numbers. The frontend validates the same columns for its preview (`utils/csv.ts`), and the server re-validates everything.
