# Admin API Notes

This file documents the admin endpoints added for managing users and retrieving statistics.

Base path: `/api/admin`

Endpoints:
- `GET /api/admin/stats` - Get simple stats: counts by role, trips totals, revenue. Requires admin token.
- `GET /api/admin/users` - List users. Query params: `page`, `limit`, `role`, `search`.
- `GET /api/admin/users/:id` - Get user details.
- `POST /api/admin/users` - Create user. Body: `{ name, phone, email, password, role }` (role can be `admin`, `driver`, `merchant`, `rider`).
- `PATCH /api/admin/users/:id` - Update user fields (include `password` to change password).
- `DELETE /api/admin/users/:id` - Soft disable user (sets `isActive=false`). Use `?hard=true` to permanently delete.

Authentication: All routes require JWT in `Authorization: Bearer <token>` header issued for an admin account.

Testing tips:
- Create an admin account manually in MongoDB or by registering a user and updating the role to `admin`.
- Use Postman or curl to call endpoints with the admin token.

How to create an admin quickly (Mongo):

1. Create a user through `/api/auth/register` with role `rider` (or any role).
2. Open MongoDB and update the user's role to `admin`:

```js
// in mongo shell
db.users.updateOne({ email: 'you@example.com' }, { $set: { role: 'admin' } });
```

3. Login with that user to get a token and call admin endpoints.

Example curl (get stats):

```bash
curl -H "Authorization: Bearer <ADMIN_TOKEN>" http://localhost:4000/api/admin/stats
```
