# Architecture

The backend follows a layered REST architecture:

HTTP routing -> controllers -> validators/services -> repositories -> MongoDB.

FastAPI routes establish supplier identity from JWT or a secure HTTP-only cookie. Controllers never accept supplier_id as a trust boundary. Repositories and business services must include the authenticated supplier_id in every business query and write.

The frontend uses standalone Angular components, feature folders, core services, route guards and reactive forms. API communication is isolated in Angular services.
