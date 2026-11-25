# Students & results (admin)

## Students

`GET /admin/students` · `students.manage` (latest 1000)

```json
{ "data": [{ "id": "12", "name": "Aarav Sharma", "email": "aarav@example.com", "mobile": "9876543210", "verified": true, "testsTaken": 9, "skillScore": 651, "lastActiveAt": "…", "status": "active" }] }
```

`status` is `active` or `suspended`. Suspended users can't sign in, and their existing tokens are refused by the `verified.api` middleware. A suspend/unsuspend endpoint is not implemented yet.

## Results

`GET /admin/results` · `results.view` (latest 500)

```json
{ "data": [{ "attemptId": "8b0e…", "student": "Aarav Sharma", "title": "…", "score": 132, "maxScore": 200, "accuracy": 74.4, "status": "submitted", "submittedAt": "…" }] }
```

`status` is `auto_submitted` when the time limit triggered the submission.
