# Catalog management (admin)

Manage the hierarchy students choose from in the test wizard:

```
classes ─┐                  ┌─ class_subject
exams ───┴── subjects ──────┴─ entrance_exam_subject
             └── topics └── subtopics
boards (class-wise tests)
```

Implementation: `Admin\CatalogController` → `App\Services\Catalog\CatalogManagementService`. Permission `catalog.manage` (admin, content_manager). Every write clears the catalog caches, so students see changes immediately.

## Overview

`GET /admin/catalog` → everything in one payload

```json
{
  "data": {
    "classes": [{ "id": "7", "level": 12, "name": "Class 12", "isActive": true, "subjectIds": ["1", "2", "3", "4"], "questionCount": 1105 }],
    "boards":  [{ "id": "1", "name": "CBSE", "description": "Central Board of Secondary Education", "isActive": true }],
    "exams":   [{ "id": "1", "name": "NEET UG", "shortName": "NEET", "conductedBy": "NTA", "description": "…", "isActive": true, "subjectIds": ["1", "2", "4"], "questionCount": 1001 }],
    "subjects": [{
      "id": "1", "name": "Physics", "icon": "atom", "questionCount": 1281,
      "topics": [{
        "id": "1", "name": "Kinematics", "sortOrder": 0, "questionCount": 280,
        "subtopics": [{ "id": "2", "name": "Projectile Motion", "sortOrder": 1, "questionCount": 105 }]
      }]
    }]
  }
}
```

## Create / update / delete

| Method | Path | Returns |
|---|---|---|
| POST | `/admin/catalog/{type}` | `201` + fresh overview |
| PUT | `/admin/catalog/{type}/{id}` | `200` + fresh overview |
| DELETE | `/admin/catalog/{type}/{id}` | `200` + fresh overview |

`{type}` is one of `classes`, `boards`, `exams`, `subjects`, `topics` or `subtopics`. Ids may be sent as numbers or numeric strings.

| type | Body | Rules |
|---|---|---|
| `classes` | `{ "name": "Class 9", "level": 9, "subjectIds": ["3", "5"], "isActive": true }` | `level` 1–12 and unique. `subjectIds` replaces the class's subject list. |
| `boards` | `{ "name": "IB", "description": "…", "isActive": true }` | `name` unique |
| `exams` | `{ "name": "NEET UG", "shortName": "NEET", "conductedBy": "NTA", "description": "…", "subjectIds": ["1"], "isActive": true }` | `shortName` unique |
| `subjects` | `{ "name": "Computer Science", "icon": "book" }` | `name` unique. `icon` is one of `atom`, `flask`, `sigma`, `dna`, `microscope` or `book`. |
| `topics` | create `{ "name": "Thermodynamics", "subjectId": "1" }` · update `{ "name": "…" }` | Name unique within its subject. The subject is fixed after creation. |
| `subtopics` | create `{ "name": "First Law", "topicId": "9" }` · update `{ "name": "…" }` | Name unique within its topic. The topic is fixed after creation. |

Slugs are generated from names automatically. New topics and subtopics are added at the end of their list.

**Visibility:** `isActive: false` hides a class, board or exam from the student wizard but keeps its history. Use it instead of deleting something that's in use.

**Delete protection:** an item referenced by any question (including soft-deleted ones) or any test can't be deleted.

```json
{ "message": "Can’t delete “Projectile Motion”: 105 questions and 3 tests still use it. Move or remove them first, or mark it inactive.", "code": "in_use" }
```

Deleting a subject also deletes its unused topics and subtopics, and deleting a topic deletes its unused subtopics.

## Read-only tree

`GET /admin/catalog/tree` returns a nested tree of classes and exams → subjects → topics → subtopics with question counts. Node ids are tree-local. It is cached for 2 minutes and cleared on every catalog write.

## Test rules

`GET /admin/test-rules` · `PUT /admin/test-rules` · permission `tests.configure` (admin)

```json
{ "totalQuestions": 50, "durationMinutes": 60, "marksPerQuestion": 4, "negativeMarks": 1 }
```

| Field | Range |
|---|---|
| `totalQuestions` | 10–100 |
| `durationMinutes` | 10–240 |
| `marksPerQuestion` | 1–10 |
| `negativeMarks` | 0 to `marksPerQuestion` |

Stored in `platform_settings.test_rules` and returned by `GET /tests/config`. Each new attempt's `tests` row snapshots the rules, so changing them never affects tests already running or already graded.

## Starter question bank

`php artisan db:seed --class=QuestionBankSeeder` loads `database/data/question-bank.json`: 774 original Physics, Chemistry, Mathematics and Biology questions with explanations. Each subtopic's questions are copied for every class and exam that offers the subject (about 7,300 rows with the default catalog). The seeder is idempotent and skips any subtopic and scope that already has questions. It runs as part of `php artisan migrate --seed`.
