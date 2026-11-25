# Categories & catalog

Two categories (`categories.slug`): **`class`** (Class-wise, Classes 6–12 + board) and **`entrance`** (NEET, JEE Main, JEE Advanced, CUET, BITSAT).

Hierarchy: `class | entrance_exam` → `subject` (via `class_subject` / `entrance_exam_subject`) → `topic` → `subtopic`. Boards apply to class-wise tests.

All endpoints: bearer · verified · cached 10 min (Redis). Ids are strings.

| Endpoint | Response item |
|---|---|
| `GET /catalog/classes` | `{ "id": "7", "level": 12, "name": "Class 12", "description": "Senior secondary" }` |
| `GET /catalog/boards` | `{ "id": "1", "name": "CBSE", "description": "Central Board of Secondary Education" }` |
| `GET /catalog/exams` | `{ "id": "2", "name": "JEE Main", "shortName": "JEE Main", "conductedBy": "NTA", "description": "…" }` |
| `GET /catalog/subjects?category=class&scope=7` | `{ "id": "1", "name": "Physics", "icon": "atom", "topicCount": 4 }` |
| `GET /catalog/subjects/{subjectId}/topics` | `{ "id": "2", "name": "Kinematics", "subjectId": "1", "subtopicCount": 2 }` |
| `GET /catalog/topics/{topicId}/subtopics` | `{ "id": "6", "name": "Projectile Motion", "topicId": "2", "questionCount": 24 }` |

`scope` is the class id when `category=class` and the exam id when `category=entrance`.

`icon` is one of `atom | flask | sigma | dna | microscope | book` and maps to a Lucide icon in `components/test/ConfigWizard.tsx`.

`questionCount` counts **active** questions only.
