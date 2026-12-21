# Security boundaries

ApexLab is a single-user local portfolio demonstration, not a public multi-tenant service. The static preview performs simulation in the browser; it contains no API secrets. The full-stack Docker Compose app binds only to loopback (`127.0.0.1:8000`), and PostgreSQL is isolated on the Compose network.

## Controls implemented
- Run ingestion has a 2 MiB request-body cap enforced before JSON parsing for both declared Content-Length and streamed/chunked bodies. Invalid declared lengths return 400; oversized bodies return 413.
- Typed API contracts cap telemetry length, reject out-of-range/nonfinite values and require monotonic sample order. PostgreSQL uses parameterized statements, constraints, transactional writes and foreign-key integrity.
- PostgreSQL credentials come from environment configuration. The checked-in Compose password is a local-development placeholder and must not be reused for deployed services.
- No browser-side secrets, private preview credentials or actual patient, customer or team proprietary data are required.

## Known limits
There is no authentication, authorization, CSRF protection for an internet-facing app, per-user quota, connection rate limiting, production TLS strategy or comprehensive penetration test. Do not expose the full-stack API externally as written. Before a real deployment, implement an authenticated gateway, authorization, per-user ownership on runs, request time limits, rate limiting, encrypted connections, managed secrets, logging and dependency/security checks. The software model itself is not suitable for real-world vehicle or driver control.

Report a suspected issue privately to the repository owner. Do not post credentials or exploitable sensitive data in a public issue.
