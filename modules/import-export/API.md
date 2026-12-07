# Move a course between schools

In **Import and export**, choose the source course and download its JSON file. In the destination school select that file, enter an unused course URL slug and import. The new course opens as a draft. Review it before publishing. Both operations require an administrator session.

Version 1 files contain `format: "tricktic-course"`, `version: 1`, `course`, `quizzes` and `media`. The curriculum and quiz fields follow the [Courses API](../courses/API.md). Section and lesson arrays preserve teaching order. Quizzes omit the source course ID and refer to a lesson by its file-local ID, or use null for a final quiz. Each media item contains a file-local UUID, name, MIME type and base64 data. Covers and lesson blocks reference these UUIDs. External video and link blocks retain their URLs.

The importer allocates fresh database IDs and rewrites references inside a single transaction. An unavailable slug, invalid file or broken reference leaves the destination unchanged. Access grants, people, purchase records and quiz attempts belong to the source school and are excluded. The upload limit for the JSON request is 64 MiB. Each embedded file follows the course editor's 4 MiB limit.
